import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeJsonAtomic } from './lib/json-file.mjs';

const exec = promisify(execFile);
const severities = ['info', 'low', 'moderate', 'high', 'critical', 'total'];
const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const parse = (text) => JSON.parse(text.replace(/^\uFEFF/, ''));

export function summarizeAudit(result) {
  try {
    const value = parse(result.stdout);
    const counts = value.metadata?.vulnerabilities;
    if (
      ![0, 1].includes(result.status) ||
      value.error ||
      !counts ||
      severities.some((key) => !Number.isSafeInteger(counts[key]) || counts[key] < 0) ||
      severities.slice(0, 5).reduce((sum, key) => sum + counts[key], 0) !== counts.total ||
      !value.vulnerabilities ||
      Object.keys(value.vulnerabilities).length !== counts.total ||
      (result.status === 0 && counts.total !== 0) ||
      (result.status === 1 && counts.total === 0)
    )
      throw new Error('Incomplete audit');
    const packages = Object.entries(value.vulnerabilities).map(([name, entry]) => {
      if (
        !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(name) ||
        !severities.slice(0, 5).includes(entry.severity)
      )
        throw new Error('Invalid package');
      return { name, severity: entry.severity, direct: entry.isDirect === true };
    });
    if (
      severities
        .slice(0, 5)
        .some(
          (severity) =>
            packages.filter((entry) => entry.severity === severity).length !== counts[severity],
        )
    )
      throw new Error('Inconsistent severity counts');
    const advisories = new Map();
    for (const entry of Object.values(value.vulnerabilities)) {
      for (const via of entry.via ?? []) {
        if (typeof via !== 'object' || !via) continue;
        const url = new URL(via.url);
        if (
          url.protocol !== 'https:' ||
          url.username ||
          url.password ||
          url.hostname !== 'github.com' ||
          !/^\/advisories\/GHSA-[a-z0-9-]+$/i.test(url.pathname)
        )
          continue;
        advisories.set(url.origin + url.pathname, {
          url: url.origin + url.pathname,
          severity: via.severity,
          title: String(via.title ?? '').slice(0, 300),
        });
      }
    }
    return {
      status: 'completed',
      counts: Object.fromEntries(severities.map((key) => [key, counts[key]])),
      packages,
      advisories: [...advisories.values()],
      advisory_count: advisories.size,
    };
  } catch {
    return {
      status: 'unavailable',
      counts: null,
      packages: [],
      advisories: [],
      advisory_count: null,
    };
  }
}

export async function collectDependencyReport(run) {
  const lockBytes = await readFile(path.join(root, 'package-lock.json'));
  const lock = parse(lockBytes.toString('utf8'));
  const packageInfo = parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const local = (name) =>
    (name === 'eslint-plugin-react'
      ? lock.packages?.[`node_modules/eslint-config-next/node_modules/${name}`]
      : null) ?? lock.packages?.[`node_modules/${name}`];
  const results = await Promise.all([
    run(['audit', '--omit=dev', '--json']),
    run(['audit', '--json']),
    run(['ls', 'eslint', 'eslint-plugin-react', 'next', 'eslint-config-next', '--json']),
    ...['eslint', 'eslint-plugin-react', 'braces'].map((name) =>
      run(['view', name, 'version', 'peerDependencies', '--json']),
    ),
  ]);
  const production = summarizeAudit(results[0]);
  const all = summarizeAudit(results[1]);
  let tree = 'unavailable';
  try {
    const value = parse(results[2].stdout);
    if (!value.error && value.dependencies && results[2].status === 0) tree = 'valid';
    else if (value.error?.code === 'ELSPROBLEMS' || value.problems?.length) tree = 'invalid';
  } catch {
    /* Keep an unavailable check distinct from a valid tree. */
  }
  const registry = Object.fromEntries(
    ['eslint', 'eslint-plugin-react', 'braces'].map((name, index) => {
      try {
        const result = results[index + 3];
        const value = parse(result.stdout);
        const version = typeof value === 'string' ? value : value.version;
        if (result.status !== 0 || !/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i.test(version))
          throw new Error('Invalid metadata');
        return [
          name,
          {
            status: 'completed',
            version,
            ...(typeof value.peerDependencies?.eslint === 'string'
              ? { eslint_peer: value.peerDependencies.eslint }
              : {}),
          },
        ];
      } catch {
        return [name, { status: 'unavailable' }];
      }
    }),
  );
  const aligned =
    Boolean(local('next')?.version) &&
    local('next')?.version === local('eslint-config-next')?.version;
  const unavailable =
    production.status === 'unavailable' ||
    all.status === 'unavailable' ||
    tree === 'unavailable' ||
    Object.values(registry).some((entry) => entry.status === 'unavailable');
  const findings = [
    ...(unavailable ? ['CHECK_UNAVAILABLE'] : []),
    ...(production.counts?.total ? ['PRODUCTION_AUDIT_FINDINGS'] : []),
    ...(all.counts?.total ? ['FULL_AUDIT_FINDINGS'] : []),
    ...(tree === 'invalid' ? ['INSTALLED_TREE_INVALID'] : []),
    ...(!aligned ? ['NEXT_CONFIG_VERSION_MISMATCH'] : []),
  ];
  return {
    format_version: 1,
    checked_at: new Date().toISOString(),
    app_version: packageInfo.version,
    node_version: process.versions.node,
    lock_sha256: createHash('sha256').update(lockBytes).digest('hex'),
    status: unavailable ? 'incomplete' : findings.length ? 'attention_required' : 'passed',
    findings,
    production,
    all,
    installed_tree: tree,
    tooling: {
      eslint: local('eslint')?.version ?? null,
      react_plugin: local('eslint-plugin-react')?.version ?? null,
      react_plugin_eslint_peer: local('eslint-plugin-react')?.peerDependencies?.eslint ?? null,
      next: local('next')?.version ?? null,
      next_config: local('eslint-config-next')?.version ?? null,
      next_config_aligned: aligned,
      registry,
    },
    meaning:
      'Registry checks are time-bound evidence. Package findings and unique advisories are separate counts. Latest versions and peer declarations require review; this command does not install, override, downgrade or repair dependencies.',
  };
}

async function main() {
  const npmCli = process.env.npm_execpath;
  if (!npmCli || path.basename(npmCli) !== 'npm-cli.js')
    throw new Error('Run through npm run deps:report.');
  const run = async (args) => {
    try {
      const result = await exec(process.execPath, [npmCli, ...args], {
        cwd: root,
        windowsHide: true,
        timeout: 60000,
        maxBuffer: 16 * 1024 * 1024,
      });
      return { status: 0, stdout: result.stdout };
    } catch (error) {
      return {
        status: typeof error.code === 'number' ? error.code : null,
        stdout: error.stdout ?? '',
      };
    }
  };
  const report = await collectDependencyReport(run);
  const output = path.join(root, '.local/validation/dependency-report.json');
  await writeJsonAtomic(output, report);
  console.log(
    `Dependency review ${report.status}: production ${report.production.counts?.total ?? 'unavailable'} package findings; all ${report.all.counts?.total ?? 'unavailable'}, unique advisories ${report.all.advisory_count ?? 'unavailable'}; installed tree ${report.installed_tree}. Report: ${output}`,
  );
  process.exitCode =
    report.status === 'incomplete' ? 2 : report.status === 'attention_required' ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch(() => {
    console.error(
      '[Northstar] Dependency report unavailable; run through npm and check registry access.',
    );
    process.exitCode = 2;
  });
