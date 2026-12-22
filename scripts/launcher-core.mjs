import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';

export function supportedNode(version) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return Boolean(match && Number(match[1]) === 24 && Number(match[2]) >= 14);
}

export function shouldRetryBuild(exitCode, output) {
  if (exitCode !== 1) return false;
  const details = stripVTControlCharacters(output);
  if (/error TS\d+|Type error:|Failed to (?:compile|type check)/i.test(details)) return false;
  // A route table is normally the last output from a successful build. Never
  // accept it in place of a zero exit code: request a fresh build instead.
  return (
    /TurbopackInternalError|unexpected Turbopack error/i.test(details) ||
    /^\s*Route \(app\)\s*$/m.test(details)
  );
}

export async function fingerprint(root, inputs) {
  const hash = createHash('sha256');
  async function visit(relative) {
    const absolute = path.resolve(root, relative);
    if (absolute !== root && !absolute.startsWith(root + path.sep))
      throw new Error('Invalid input path');
    let entries;
    try {
      entries = await readdir(absolute, { withFileTypes: true });
    } catch (error) {
      if (error.code === 'ENOENT') {
        hash.update(`${relative}:missing\0`);
        return;
      }
      if (error.code !== 'ENOTDIR') throw error;
      hash.update(relative.replaceAll(path.sep, '/') + '\0');
      hash.update(await readFile(absolute));
      hash.update('\0');
      return;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      if (entry.isSymbolicLink())
        throw new Error('Symbolic links in build inputs are not supported');
      await visit(path.join(relative, entry.name));
    }
  }
  for (const input of [...inputs].sort()) await visit(input);
  return hash.digest('hex');
}

const normalizePath = (value) =>
  typeof value === 'string' ? path.win32.normalize(value).toLowerCase() : '';
export function ownsProcess(state, observed, root, entry, executable) {
  if (!state || !observed || !Number.isSafeInteger(state.pid) || state.pid <= 0) return false;
  if (state.version !== 1 || state.port !== 3000 || !/^[a-f0-9-]{36}$/.test(state.run_id ?? ''))
    return false;
  if (
    normalizePath(state.root) !== normalizePath(root) ||
    normalizePath(state.entry) !== normalizePath(entry)
  )
    return false;
  if (state.pid !== observed.pid || state.started_at !== observed.started_at) return false;
  if (!state.started_at || normalizePath(observed.executable) !== normalizePath(executable))
    return false;
  const escaped = entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const command = observed.command_line ?? '';
  return (
    new RegExp(`(?:^|[\\s"])${escaped}(?=[\\s"]|$)`, 'i').test(command) &&
    command.includes(`--title=northstar-${state.run_id}`) &&
    /\bstart --hostname 127\.0\.0\.1 --port 3000(?:\s|$)/.test(command)
  );
}
