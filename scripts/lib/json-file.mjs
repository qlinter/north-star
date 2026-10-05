import { mkdir, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Replace reports only after a complete write; concurrent runs use distinct temporary files.
export async function writeJsonAtomic(filename, value) {
  const json = JSON.stringify(value, null, 2) + '\n';
  await mkdir(path.dirname(filename), { recursive: true });
  const temporary = `${filename}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, json, { flag: 'wx' });
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(temporary, filename);
        break;
      } catch (error) {
        // Windows scanners and concurrent writers can briefly hold the destination.
        if (attempt >= 6 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
        await delay(25 * 2 ** attempt);
      }
    }
  } finally {
    await unlink(temporary).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}
