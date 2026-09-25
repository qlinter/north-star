import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { setGlobalProxyFromEnv } from 'node:http';

const exec = promisify(execFile);

// Respect explicit environment settings; otherwise match the user's Windows proxy.
export function proxyEnvironment(environment, settings) {
  if (['https_proxy', 'HTTPS_PROXY', 'http_proxy', 'HTTP_PROXY'].some((key) => environment[key]))
    return environment;
  if (settings?.ProxyEnable !== 1 || !settings.ProxyServer) return environment;
  const server = settings.ProxyServer.trim();
  const entries = Object.fromEntries(
    server
      .split(';')
      .filter((part) => part.includes('='))
      .map((part) => {
        const split = part.indexOf('=');
        return [part.slice(0, split).trim().toLowerCase(), part.slice(split + 1).trim()];
      }),
  );
  const normalize = (value) => {
    if (!value) return undefined;
    const url = new URL(value.includes('://') ? value : `http://${value}`);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported proxy protocol');
    return url.href;
  };
  return {
    ...environment,
    HTTP_PROXY: normalize(server.includes('=') ? entries.http : server),
    HTTPS_PROXY: normalize(server.includes('=') ? entries.https : server),
    NO_PROXY: environment.no_proxy || environment.NO_PROXY || 'localhost,127.0.0.1,::1',
  };
}

export async function configureNetworkProxy() {
  let settings;
  if (
    process.platform === 'win32' &&
    !['https_proxy', 'HTTPS_PROXY', 'http_proxy', 'HTTP_PROXY'].some((key) => process.env[key])
  ) {
    const executable = path.join(
      process.env.SystemRoot || 'C:\\Windows',
      'System32',
      'WindowsPowerShell',
      'v1.0',
      'powershell.exe',
    );
    const { stdout } = await exec(
      executable,
      [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "$p=Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'; [pscustomobject]@{ProxyEnable=$p.ProxyEnable;ProxyServer=$p.ProxyServer} | ConvertTo-Json -Compress",
      ],
      { windowsHide: true, timeout: 5000, encoding: 'utf8' },
    );
    settings = JSON.parse(stdout.replace(/^\uFEFF/, '').trim());
  }
  setGlobalProxyFromEnv(proxyEnvironment(process.env, settings));
}
