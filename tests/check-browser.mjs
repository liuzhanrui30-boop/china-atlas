import { spawnSync } from 'node:child_process';

const suites = [
  'test:browser',
  'test:plan',
  'test:day',
  'test:helper-trip',
  'test:team',
  'test:hosting',
  'test:offline',
  'test:conversation',
  'test:visits',
  'test:preview',
  'test:assistant',
  'test:daily',
  'test:reservations',
  'test:regions',
];

function run(script) {
  const start = performance.now();
  // Windows needs cmd.exe for pnpm.cmd. Only fixed script names enter the shell.
  const result = spawnSync(`pnpm run ${script}`, {
    shell: true,
    stdio: 'inherit',
    env: { ...process.env, EXPO_PUBLIC_PAGES_BASE: '/china-atlas' },
  });
  const seconds = ((performance.now() - start) / 1000).toFixed(2);
  const passed = !result.error && !result.signal && result.status === 0;
  if (!passed) {
    console.error(script, result.error?.message ?? result.signal ?? `exit ${result.status}`);
  }
  return { script, passed, seconds };
}

if (!run('export:pages').passed) {
  process.exitCode = 1;
} else {
  const results = suites.map(run);
  console.log('\nBrowser suites / 浏览器测试');
  for (const { script, passed, seconds } of results) {
    console.log(`${passed ? 'PASS 通过' : 'FAIL 失败'}  ${script}  ${seconds}s`);
  }
  if (results.some(result => !result.passed)) process.exitCode = 1;
}
