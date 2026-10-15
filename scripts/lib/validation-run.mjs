import { mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { writeJsonAtomic } from './json-file.mjs';

// One immutable directory per attempt. Only the small latest indexes are replaced.
export async function beginValidationRun(base, identity, now = new Date()) {
  if (!/^\d+\.\d+\.\d+$/.test(identity.version) || !/^[\w-]+$/.test(identity.build_id))
    throw new Error('Invalid validation identity');
  const started = now.toISOString();
  const id = `${started.replace(/[:.]/g, '-')}-${identity.build_id.slice(0, 40)}-${randomUUID().slice(0, 8)}`;
  const parent = path.resolve(base, 'runs');
  const directory = path.join(parent, id);
  await mkdir(parent, { recursive: true });
  await mkdir(directory);
  const initial = { format_version: 1, run_id: id, ...identity, started_at: started };
  await writeJsonAtomic(path.join(directory, 'run.json'), { ...initial, status: 'running' });
  let completed = false;
  return {
    id,
    directory,
    async complete(status, report = null) {
      if (completed || !['passed', 'failed'].includes(status))
        throw new Error('Invalid validation completion');
      if (report !== null && path.basename(report) !== report)
        throw new Error('Invalid validation report name');
      const result = { ...initial, status, finished_at: new Date().toISOString(), report };
      await writeJsonAtomic(path.join(directory, 'run.json'), result);
      await writeJsonAtomic(
        path.join(base, status === 'passed' ? 'latest.json' : 'latest-failed.json'),
        {
          ...result,
          directory: `runs/${id}`,
          report: report ? `runs/${id}/${report}` : null,
        },
      );
      completed = true;
      return result;
    },
  };
}
