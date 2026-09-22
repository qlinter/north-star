import { spawnSync } from 'node:child_process';

// Invoke executables through Node to preserve exit codes on Windows without cmd quoting.
for (const [name, args] of [
  ['types', ['node_modules/next/dist/bin/next', 'typegen']],
  ['typecheck', ['node_modules/typescript/bin/tsc', '--noEmit']],
  [
    'lint',
    [
      'node_modules/eslint/bin/eslint.js',
      'src',
      'tests',
      'scripts/check.mjs',
      'scripts/smoke.mjs',
      'scripts/launcher*.mjs',
      'scripts/data-worker.mjs',
      'scripts/verify-live.mjs',
      '--max-warnings',
      '0',
    ],
  ],
  [
    'tests',
    [
      '--conditions=react-server',
      '--test',
      'tests/*.test.mjs',
      'scripts/feasibility/deepseek.test.mjs',
    ],
  ],
]) {
  console.log(`Checking ${name}…`);
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (result.error || result.status !== 0) process.exit(result.status || 1);
}
