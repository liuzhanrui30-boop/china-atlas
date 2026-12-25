import {appendFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {pipeline} from 'node:stream/promises';
import {pathToFileURL} from 'node:url';

export function simulator({devicetypes, runtimes}) {
  const phones = ['iPhone 17', 'iPhone 17 Pro', 'iPhone 17 Pro Max', 'iPhone Air'];
  const installed = runtimes.filter(r => r.isAvailable && /^iOS 26\./.test(r.name))
    .sort((a, b) => b.version.localeCompare(a.version, 'en', {numeric: true}));
  for (const runtime of installed) {
    const types = runtime.supportedDeviceTypes ?? devicetypes;
    for (const name of phones) {
      const phone = types.find(type => type.name === name);
      if (phone) return [phone.identifier, runtime.identifier];
    }
  }
  throw Error('No available iOS 26 runtime with a compatible iPhone');
}

const local = /modules\/atlas-(?:apple-sign-in|backup|store-kit|store-review)\/|(?:Atlas(?:AppleSignIn|Backup|StoreKit|StoreReview)Module|AppleSignInView|GoogleAuthorization)\.swift:|in target 'Atlas(?:AppleSignIn|Backup|StoreKit|StoreReview)'/;
export function diagnostic(line) {
  if (!local.test(line)) return;
  const kind = line.match(/(?:^|: )(warning|error|fatal error): /)?.[1];
  if (kind) return kind === 'warning' ? 'warning' : 'error';
}

// Only the unsigned guest app runs here. Do not retain shell exports, account
// identifiers, credentials or arbitrary request parameters in diagnostic output.
export function cleanLine(line) {
  if (/^\s*(?:export\s+)?[A-Z_][A-Z_0-9]*=/.test(line)) return '[environment omitted]';
  if (/\b(?:authorization|cookie|password|secret|access_token|refresh_token|id_token|crashReporterKey|deviceIdentifierForVendor|environmentVariables)\b["']?\s*[:=]/i.test(line)) return '[private field omitted]';
  return line.replace(/\/Users\/[^/\s]+/g, '/Users/runner')
    .replace(/(https?:\/\/[^\s?]+)\?[^\s]+/g, '$1?[omitted]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email]')
    .replace(/\b(?:gh[pousr]_|github_pat_)[\w-]+/g, '[credential]');
}

async function report({RUNNER_TEMP, HOME, GITHUB_STEP_SUMMARY}) {
  const work = join(RUNNER_TEMP, 'atlas-ios');
  const output = join(RUNNER_TEMP, 'atlas-results');
  mkdirSync(output, {recursive: true});
  const warnings = new Set(), errors = new Set(), buildErrors = new Set();
  async function collect(file, name, build = false) {
    const lines = createInterface({input: createReadStream(file), crlfDelay: Infinity});
    await pipeline(lines, async function* (input) {
      for await (const raw of input) {
        const line = cleanLine(raw);
        if (build) {
          const kind = diagnostic(raw);
          if (kind === 'warning') warnings.add(line);
          if (kind === 'error') errors.add(line);
          if (buildErrors.size < 5 && /(?:^|: )(?:fatal )?error: |^\[!\]|^CommandError:/.test(raw))
            buildErrors.add(line.slice(0, 400));
        }
        yield line + '\n';
      }
    }, createWriteStream(join(output, name)));
  }
  const build = join(work, 'build.log');
  if (existsSync(build)) await collect(build, 'build.log', true);
  const note = ['## iPhone simulator', '', 'Local Swift warnings (' + warnings.size + ')', ''];
  for (const warning of warnings) note.push('    ' + warning);
  if (errors.size) note.push('', 'Local Swift errors', '', ...[...errors].map(line => '    ' + line));
  if (!existsSync(build)) note.push('Xcode did not produce a build log.');
  if (!existsSync(join(work, 'passed'))) {
    note.push('', 'The simulator checks did not finish successfully.');
    for (const message of buildErrors) console.error('  ' + message);
    if (existsSync(work)) {
      for (const file of readdirSync(work).filter(f => /^app-[a-z-]+\.log$/.test(f))) {
        await collect(join(work, file), file);
      }
    }
    const value = key => existsSync(join(work, key)) ? readFileSync(join(work, key), 'utf8').trim() : '';
    const failed = value('failed-screens').split('\n').filter(name =>
      /^(en|zh)-(light|dark)(-(beijing|plan|trip|account))?$/.test(name));
    if (failed.length) note.push('', 'Failed screens', '', ...failed.map(name => '- ' + name));
    const app = value('executable'), device = value('device');
    if (app && device) {
      const roots = [join(HOME, 'Library/Logs/DiagnosticReports'),
        join(HOME, 'Library/Developer/CoreSimulator/Devices', device, 'data/Library/Logs/CrashReporter')];
      for (const dir of roots.filter(existsSync)) {
        for (const file of readdirSync(dir)) {
          if ((file.startsWith(app + '-') || file.startsWith(app + '_')) && /\.(ips|crash)$/.test(file))
            await collect(join(dir, file), file);
        }
      }
    }
  } else note.push('', 'English and Chinese passed in light and dark appearance.',
    'Beijing, planning, the saved trip and settings passed in English light and Chinese dark.');
  console.log('Local Swift warnings: %d, errors: %d', warnings.size, errors.size);
  appendFileSync(GITHUB_STEP_SUMMARY, note.join('\n') + '\n');
  if (errors.size) throw Error('Local Swift compilation failed');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === 'device') console.log(simulator(JSON.parse(readFileSync(0, 'utf8'))).join(' '));
  else if (process.argv[2] === 'report') await report(process.env);
  else throw Error('Expected device or report');
}
