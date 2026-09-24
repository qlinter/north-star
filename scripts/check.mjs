import { spawnSync } from 'node:child_process';

// Invoke executables through Node to preserve exit codes on Windows without cmd quoting.
for (const [name, args] of [
  ['documentation', ['scripts/check-docs.mjs']],
  ['guide sources', ['scripts/guide-source-audit.mjs', 'check']],
  ['types', ['node_modules/next/dist/bin/next', 'typegen']],
  ['typecheck', ['node_modules/typescript/bin/tsc', '--noEmit']],
  [
    'lint',
    ['node_modules/eslint/bin/eslint.js', 'src', 'tests', 'scripts/*.mjs', '--max-warnings', '0'],
  ],
  ['tests', ['--conditions=react-server', '--test', 'tests/*.test.mjs']],
]) {
  console.log(`Checking ${name}…`);
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (result.error || result.status !== 0) process.exit(result.status || 1);
}
