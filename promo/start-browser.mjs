import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const browserPath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profilePath = new URL('./edge-profile/', import.meta.url).pathname.replace(/^\//, '').replaceAll('/', '\\');
const browser = spawn(browserPath, [
  '--headless=new',
  '--disable-gpu',
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--remote-debugging-port=9224',
  '--remote-allow-origins=*',
  `--user-data-dir=${profilePath}`,
  '--window-size=1920,1080',
  'about:blank',
], { detached: true, stdio: 'ignore', windowsHide: true });

browser.unref();

for (let attempt = 0; attempt < 30; attempt += 1) {
  try {
    const response = await fetch('http://127.0.0.1:9224/json/version');
    if (response.ok) {
      const info = await response.json();
      process.stdout.write(`${info.Browser}\n`);
      process.exit(0);
    }
  } catch {
    await delay(250);
  }
}

throw new Error('Edge did not open its local debugging port.');
