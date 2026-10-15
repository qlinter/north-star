import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export function resolveUiBrowser(env = process.env) {
  if (env.NORTHSTAR_BROWSER_PATH !== undefined) {
    const value = env.NORTHSTAR_BROWSER_PATH.trim();
    if (!value || !existsSync(value) || !statSync(value).isFile())
      throw new Error(
        'NORTHSTAR_BROWSER_PATH must point to an existing Chrome, Edge or Chromium executable.',
      );
    return path.resolve(value);
  }
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    ...(env.LOCALAPPDATA
      ? [path.join(env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe')]
      : []),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    path.join(os.homedir(), 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  const executable = candidates.find(
    (candidate) => existsSync(candidate) && statSync(candidate).isFile(),
  );
  if (!executable)
    throw new Error(
      'No local Chromium browser found. Set NORTHSTAR_BROWSER_PATH to an installed Chrome, Edge or Chromium executable.',
    );
  return executable;
}
