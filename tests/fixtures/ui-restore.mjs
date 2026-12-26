// Only invoked for a disposable browser run. Server modules require the
// react-server condition, which the browser test driver does not use.
import assert from 'node:assert/strict';
import path from 'node:path';
import { readdir, writeFile } from 'node:fs/promises';
import { verifyStorageBackup } from '../../scripts/storage-backup.mjs';
import Database from 'better-sqlite3';

const root = path.resolve('.local/validation/guide-ui');
const dataDir = path.resolve(process.argv[2]);
const output = path.dirname(dataDir);
const parent = path.dirname(output);
assert.ok([path.join(root, 'runs'), path.join(root, 'settings', 'runs')].includes(parent));
assert.ok(path.basename(dataDir).startsWith('data-'));
const backups = path.join(dataDir, 'backups');
const entries = (await readdir(backups)).filter((name) => name.startsWith('manual-'));
assert.equal(entries.length, 1);
const copy = path.join(backups, entries[0], 'northstar.sqlite');
const { directory, report } = await verifyStorageBackup(copy, path.join(output, 'restore-checks'));
assert.equal(report.status, 'passed');
assert.equal(report.active_data_directory_switched, false);
assert.equal(report.source_modified, false);
assert.equal(report.records_preserved, true);
assert.equal(report.compatibility.market_readable, true);
if (process.argv[3] === 'with-journal') {
  assert.equal(report.note_evidence, 'verified');
  assert.equal(report.fixed_evidence, 'verified');
  assert.equal(report.compatibility.note_revisions, 3);
  assert.equal(report.compatibility.referenced_observations, 2);
  const notes = (filename) => {
    const db = new Database(filename, { readonly: true, fileMustExist: true });
    try {
      return db
        .prepare(
          `
       SELECT n.content AS note, s.content AS snapshot, o.value, o.revision
       FROM research_notes n JOIN research_snapshots s ON s.id=n.snapshot_id
       JOIN research_snapshot_observations r ON r.snapshot_id=s.id
       JOIN feed_observations o ON o.id=r.observation_id ORDER BY n.note_id,n.revision
      `,
        )
        .all();
    } finally {
      db.close();
    }
  };
  const restored = notes(path.join(directory, 'northstar.sqlite'));
  assert.deepEqual(restored, notes(copy));
  assert.deepEqual(restored, notes(path.join(dataDir, 'northstar.sqlite')));
  assert.deepEqual(
    restored.map((row) => JSON.parse(row.note).long_term_facts),
    ['固定观测与复盘记录', '第二版固定观测与复盘记录', '复盘第三版'],
  );
  assert.equal(restored[0].value, '12345.6789');
  assert.notEqual(
    JSON.parse(restored[2].note).snapshot_id,
    JSON.parse(restored[0].note).snapshot_id,
  );
} else {
  assert.equal(report.note_evidence, 'no_records');
}
await writeFile(path.join(output, 'restore-report.json'), JSON.stringify(report, null, 2) + '\n', {
  flag: 'wx',
});
