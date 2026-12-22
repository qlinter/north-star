import { createHash } from 'node:crypto';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:net';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';

const host = '127.0.0.1';
export const defaultPort = 3000;
const lastPort = 3099;

export function launcherOrigin(port = defaultPort) {
  return `http://${host}:${port}`;
}

export function serverArgs(port) {
  return ['start', '--hostname', host, '--port', String(port)];
}

// Test the exact bind Next will use, without sending requests to another service.
function canListen(port) {
  return new Promise((resolve, reject) => {
    const probe = createServer((socket) => socket.destroy());
    probe.once('error', (error) => {
      if (error.code === 'EADDRINUSE' || error.code === 'EACCES') resolve(false);
      else reject(error);
    });
    probe.listen({ host, port, exclusive: true }, () => probe.close(() => resolve(true)));
  });
}

export async function findLauncherPort(available = canListen) {
  for (let port = defaultPort; port <= lastPort; port++) {
    if (await available(port)) return port;
  }
  throw new Error(
    `No available port on ${host} (${defaultPort}-${lastPort}). Free a port and try again. No service was stopped.`,
  );
}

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
  const files = [];
  async function visit(relative, entry) {
    const absolute = path.resolve(root, relative);
    if (absolute !== root && !absolute.startsWith(root + path.sep))
      throw new Error('Invalid input path');
    // Directory entries already include the file type. Only top-level inputs need a stat.
    const info =
      entry ??
      (await lstat(absolute).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
        return null;
      }));
    if (!info) {
      files.push({ prefix: `${relative}:missing\0` });
      return;
    }
    if (info.isSymbolicLink()) throw new Error('Symbolic links in build inputs are not supported');
    if (info.isFile()) {
      files.push({ prefix: relative.replaceAll(path.sep, '/') + '\0', absolute });
      return;
    }
    if (!info.isDirectory()) throw new Error('Unsupported build input');
    const entries = await readdir(absolute, { withFileTypes: true });
    for (const child of entries.sort((a, b) => a.name.localeCompare(b.name, 'en')))
      await visit(path.join(relative, child.name), child);
  }
  for (const input of [...inputs].sort()) await visit(input);

  // Bound open files and keep the original hash order regardless of read completion order.
  const hash = createHash('sha256');
  const batchSize = 8;
  for (let offset = 0; offset < files.length; offset += batchSize) {
    const batch = files.slice(offset, offset + batchSize);
    const contents = await Promise.all(
      batch.map(({ absolute }) => (absolute ? readFile(absolute) : null)),
    );
    for (const [index, { prefix }] of batch.entries()) {
      hash.update(prefix);
      if (contents[index] !== null) hash.update(contents[index]).update('\0');
    }
  }
  return hash.digest('hex');
}

const normalizePath = (value) =>
  typeof value === 'string' ? path.win32.normalize(value).toLowerCase() : '';
export function ownsProcess(state, observed, root, entry, executable) {
  if (!state || !observed || !Number.isSafeInteger(state.pid) || state.pid <= 0) return false;
  if (
    state.version !== 1 ||
    !Number.isInteger(state.port) ||
    state.port < defaultPort ||
    state.port > lastPort ||
    !/^[a-f0-9-]{36}$/.test(state.run_id ?? '')
  )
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
    command.trimEnd().endsWith(` ${serverArgs(state.port).join(' ')}`)
  );
}
