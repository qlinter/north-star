import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeAudit, collectDependencyReport } from '../scripts/dependency-report.mjs';

function audit(vulnerabilities = {}) {
  const counts = {
    info: 0,
    low: 0,
    moderate: 0,
    high: 0,
    critical: 0,
    total: Object.keys(vulnerabilities).length,
  };
  for (const entry of Object.values(vulnerabilities)) counts[entry.severity]++;
  return {
    status: counts.total ? 1 : 0,
    stdout: JSON.stringify({ metadata: { vulnerabilities: counts }, vulnerabilities }),
  };
}

test('dependency audit keeps affected-package counts separate from unique advisories and omits raw metadata', () => {
  const via = {
    url: 'https://github.com/advisories/GHSA-vfj7-8cjw-p6xm',
    title: 'Test advisory',
    severity: 'high',
  };
  const result = summarizeAudit(
    audit({
      braces: { severity: 'high', via: [via], raw: 'private-token', nodes: ['private-path'] },
      micromatch: { severity: 'high', via: [via], fixAvailable: { version: 'unsafe-downgrade' } },
    }),
  );
  assert.equal(result.status, 'completed');
  assert.equal(result.counts.total, 2);
  assert.equal(result.advisory_count, 1);
  assert.equal(result.packages.length, 2);
  assert.ok(!JSON.stringify(result).includes('private-'));
  assert.ok(!JSON.stringify(result).includes('unsafe-downgrade'));
});

test('unavailable, inconsistent or failed registry audits cannot be reported clean', () => {
  const mismatched = JSON.parse(audit({ braces: { severity: 'high' } }).stdout);
  mismatched.metadata.vulnerabilities.high = 0;
  mismatched.metadata.vulnerabilities.low = 1;
  for (const result of [
    { status: 0, stdout: '{}' },
    { status: null, stdout: 'private-network-error' },
    { status: 1, stdout: audit().stdout },
    { status: 0, stdout: JSON.stringify({ error: { message: 'private-error' } }) },
    { status: 1, stdout: JSON.stringify(mismatched) },
  ]) {
    const report = summarizeAudit(result);
    assert.equal(report.status, 'unavailable');
    assert.equal(report.counts, null);
    assert.ok(!JSON.stringify(report).includes('private-'));
  }
});

test('combined dependency report records incomplete registry checks and installed peer failures separately', async () => {
  const run = async (args) => {
    if (args[0] === 'audit') return audit();
    if (args[0] === 'ls')
      return {
        status: 1,
        stdout: JSON.stringify({ error: { code: 'ELSPROBLEMS' }, problems: ['private-path'] }),
      };
    return { status: null, stdout: 'private-network-error' };
  };
  const report = await collectDependencyReport(run);
  assert.equal(report.status, 'incomplete');
  assert.equal(report.production.status, 'completed');
  assert.equal(report.installed_tree, 'invalid');
  assert.ok(report.findings.includes('CHECK_UNAVAILABLE'));
  assert.ok(report.findings.includes('INSTALLED_TREE_INVALID'));
  assert.match(report.lock_sha256, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(report).includes('private-'));
});
