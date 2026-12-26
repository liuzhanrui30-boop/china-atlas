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

const localSource = /(?:^|\/)modules\/atlas-(?:apple-sign-in|backup|store-kit|store-review)\/|(?:^|[\/\s])(?:Atlas(?:AppleSignIn|Backup|StoreKit|StoreReview)Module|AppleSignInView|GoogleAuthorization)\.swift:/;
const localTarget = /in target 'Atlas(?:AppleSignIn|Backup|StoreKit|StoreReview)'/;
export function diagnostic(line) {
  const match = /(?:^|: )(warning|error|fatal error): /.exec(line);
  // Another target can mention one of our files in its diagnostic message.
  if (!match || !(localSource.test(line.slice(0, match.index + 1)) || localTarget.test(line))) return;
  return match[1] === 'warning' ? 'warning' : 'error';
}

// Only the unsigned guest app runs here. Do not retain shell exports, account
// identifiers, credentials or arbitrary request parameters in diagnostic output.
export function cleanLine(line) {
  if (/(?:^|[\s"'])(?:export\s+\w+|[A-Z_][A-Z_0-9]*)\s*=/.test(line)) return '[environment omitted]';
  if (/\b(?:authorization|cookie|password|secret|(?:access|refresh|id|auth)?[_-]?token|api[_-]?key|crashReporterKey|deviceIdentifierForVendor|environmentVariables)\b["']?\s*[:=]/i.test(line)) return '[private field omitted]';
  return line.replace(/\/Users\/[^/\s]+/g, '~')
    .replace(/(https?:\/\/[^\s?]+)\?[^\s]+/g, '$1?[omitted]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email]')
    .replace(/\b(?:gh[pousr]_|github_pat_)[\w-]+|\bBearer\s+\S+|\beyJ[\w-]+\.[\w-]+\.[\w-]+/gi, '[credential]');
}

export function escapeAnnotation(text) {
  return text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A').replaceAll('::', '%3A%3A');
}

const launches = ['en-light', 'zh-light', 'en-dark', 'zh-dark'];
const screens = ['en-light', 'zh-dark'].flatMap(run =>
  ['beijing', ...(run === 'en-light' ? ['beijing-scrolled', 'badaling'] : ['disneyland']), 'plan', 'trip', 'account'].map(screen => run + '-' + screen));

function annotate(warnings, errors, passed) {
  for (const [kind, lines] of [['warning', warnings], ['error', errors]]) {
    for (const line of [...lines].slice(0, 10)) {
      // Keep Swift source locations, without the runner's checkout path.
      const message = line.replace(/^~\/.*?\/(?=[^/ ]+\.swift:)/, '').replace(/~\/\S+/g, '[path]');
      console.log('::' + kind + '::' + escapeAnnotation(message));
    }
  }
  // A cancelled or failed run may have reached only part of the matrix.
  const results = names => {
    const done = names.filter(name => passed.has(name));
    return done.length + '/' + names.length + (done.length ? ' (' + done.join(', ') + ')' : '');
  };
  console.log('::notice::Local Swift warnings ' + warnings.size + ', errors ' + errors.size +
    '. Launches passed ' + results(launches) + '. Screens passed ' + results(screens) + '.');
}

async function report({RUNNER_TEMP, HOME, GITHUB_STEP_SUMMARY}) {
  const work = join(RUNNER_TEMP, 'atlas-ios');
  const output = join(RUNNER_TEMP, 'atlas-results');
  mkdirSync(output, {recursive: true});
  const value = key => existsSync(join(work, key)) ? readFileSync(join(work, key), 'utf8').trim() : '';
  const warnings = new Set(), errors = new Set(), buildErrors = new Set();
  async function collect(file, name, build = false) {
    const lines = createInterface({input: createReadStream(file), crlfDelay: Infinity});
    await pipeline(lines, async function* (input) {
      for await (const raw of input) {
        const line = cleanLine(HOME ? raw.replaceAll(HOME, '~') : raw);
        if (build) {
          const kind = diagnostic(raw);
          if (kind === 'warning') warnings.add(line);
          if (kind === 'error') errors.add(line);
          if (!kind && buildErrors.size < 5 && /(?:^|: )(?:fatal )?error: |^\[!\]|^CommandError:/.test(raw))
            buildErrors.add(line.slice(0, 400));
        }
        yield line + '\n';
      }
    }, createWriteStream(join(output, name)));
  }
  const build = join(work, 'build.log');
  if (existsSync(build)) await collect(build, 'build.log', true);
  annotate(warnings, errors, new Set(value('passed-screens').split(/\r?\n/)));
  const note = ['## iPhone simulator', '', 'Local Swift warnings (' + warnings.size + ')', ''];
  for (const warning of warnings) note.push('    ' + warning);
  if (errors.size) note.push('', 'Local Swift errors', '', ...[...errors].map(line => '    ' + line));
  if (!existsSync(build)) note.push('Xcode did not produce a build log.');
  if (!existsSync(join(work, 'passed'))) {
    note.push('', 'The simulator checks did not finish successfully.');
    if (buildErrors.size) note.push('', 'Other build errors', '', ...[...buildErrors].map(line => '    ' + line));
    if (existsSync(work)) {
      for (const file of readdirSync(work).filter(f => /^app-[a-z-]+\.log$/.test(f))) {
        await collect(join(work, file), file);
      }
    }
    const failed = value('failed-screens').split('\n').filter(name =>
      launches.includes(name) || screens.includes(name));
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
    'Beijing, planning, the saved trip and settings passed in English light and Chinese dark.',
    'Badaling passed in English light and Shanghai Disneyland in Chinese dark.');
  appendFileSync(GITHUB_STEP_SUMMARY, note.join('\n') + '\n');
  if (errors.size) {
    console.error('Local Swift compilation failed');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === 'device') console.log(simulator(JSON.parse(readFileSync(0, 'utf8'))).join(' '));
  else if (process.argv[2] === 'report') await report(process.env);
  else throw Error('Expected device or report');
}
