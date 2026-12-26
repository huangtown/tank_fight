import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import puppeteer from 'file:///D:/Cache/npm_Data/npm_cache/_npx/052544e23f86e336/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';

const home = dirname(fileURLToPath(import.meta.url));
const root = resolve(home, '..');
const version = process.argv[2];
if (!/^[\w-]+$/.test(version || '')) throw new Error('Provide a fresh output directory name.');
const shots = [
  // id, frame at 24 fps, caption, focus X/Y, width of the crop in world units
  ['hub', 220, '枢纽全景', 480, 288, 960],
  ['alley', 109, '街巷全景', 384, 256, 768],
  ['canyon', 762, '峡谷全景', 640, 384, 1280],
  ['charge', 232, '冲锋', 586, 410, 320],
  ['shock', 262, '震荡冲击', 538, 423, 536],
  ['mirror', 299, '镜面反射', 530, 338, 268],
  ['arc', 124, '奥术爆裂', 363, 433, 361],
  ['ice', 169, '冰霜领域', 230, 372, 496],
  ['repair', 341, '战地维修', 475, 461, 265],
  ['reload', 369, '快速装填', 339, 472, 286],
  ['rewind', 407, '时光回溯', 432, 458, 410],
  ['drive', 449, '超频引擎', 528, 390, 341],
  ['volley', 474, '扇形齐射', 500, 449, 298],
  ['emp', 516, '电磁脉冲', 480, 288, 960],
  ['rail', 554, '电磁贯穿', 595, 409, 430],
  ['phase', 584, '相位跃迁', 493, 449, 304],
  ['shield', 623, '协同护盾', 460, 334, 336],
  ['laser', 662, '折射激光', 450, 451, 580],
  ['gatling', 686, '加特林', 364, 429, 304],
  ['missile', 705, '追踪导弹', 230, 418, 305],
  ['burst', 710, '导弹爆破', 223, 382, 370],
  ['frag', 749, '遥爆弹片', 301, 237, 425],
  ['portal', 773, '传送弹道', 1160, 157, 320],
  ['fire', 807, '熔火反应炉', 370, 107, 324],
  ['acid', 831, '腐蚀毒池', 240, 663, 308],
];
const directory = resolve(home, version);
const temp = 'D:/tmp/hftank';
const profile = resolve(temp, 'cyber-visual-profile');
await mkdir(directory);
await mkdir(profile, { recursive: true });
const port = 43718;
const origin = 'http://127.0.0.1:' + port;
const env = { ...process.env, PORT: String(port), TEMP: temp, TMP: temp, LOCALAPPDATA: profile, APPDATA: profile, USERPROFILE: profile };
const server = spawn(process.execPath, ['scripts/dev-server.mjs'], { cwd: root, env, stdio: 'pipe', windowsHide: true });
let browser;
try {
  await new Promise((ok, fail) => {
    server.stdout.once('data', ok);
    server.once('exit', code => fail(new Error('Preview exited with ' + code)));
    server.once('error', fail);
  });
  browser = await puppeteer.launch({
    executablePath: process.env.HYPERFRAMES_BROWSER_PATH || 'C:/Users/huang/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe',
    headless: 'shell', env, userDataDir: profile, timeout: 20000,
    args: ['--disable-gpu', '--disable-background-networking', '--no-first-run', '--disable-extensions', '--disable-crash-reporter', '--disable-breakpad', '--disable-component-update'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e); });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  await page.setRequestInterception(true);
  const sceneCode = await readFile(resolve(root, 'promo/scene.mjs'), 'utf8');
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    if (path === '/promo/scene.mjs') return req.respond({ contentType: 'text/javascript', body:
      sceneCode + '\nwindow.readScene = () => ({ game, target: targetFor(game), index: currentShot });\n' });
    if (path === '/promo/items.png') return req.continue({ url: origin + '/items.png' });
    return req.continue();
  });
  await page.goto(origin + '/promo/scene.html', { waitUntil: 'load' });
  await page.evaluate(async () => {
    const old = await import('/visual-comparison-cyberpunk/baseline.mjs');
    const current = await import('/src/render/canvas-renderer.mjs');
    const surfaces = [old, current].map(mod => {
      const canvas = document.createElement('canvas');
      const engine = mod.create(canvas);
      canvas.style.position = 'absolute';
      canvas.style.visibility = 'hidden';
      document.body.append(canvas);
      return { canvas, engine };
    });
    const asset = new Image();
    asset.src = '/items.png';
    await asset.decode();
    await document.fonts.ready;
    const out = document.createElement('canvas');
    const pen = out.getContext('2d', { alpha: false });
    window.capturePair = ([id, frame, name, cx, cy, width], preview) => {
      window.seek(frame / 24);
      const { game, target, index } = window.readScene();
      const ui = { hasAim: true, aimX: target?.x ?? game.player.x + 240, aimY: target?.y ?? game.player.y - 160 };
      const overview = width === game.width;
      const height = overview ? game.height : width * 9 / 16;
      const x = Math.max(0, Math.min(game.width - width, cx - width / 2));
      const y = Math.max(0, Math.min(game.height - height, cy - height / 2));
      out.width = preview ? 960 : 1920;
      out.height = Math.round(out.width * height / width);
      const metadata = { id, frame, name, seed: 417 + index * 97, map: game.mapId, x, y, width, height,
        effects: game.effects.map(e => e.type), projectiles: game.bullets.map(b => b.type), player: [game.player.x, game.player.y] };
      const urls = surfaces.map(({ canvas, engine }) => {
        canvas.style.width = game.width * 2 + 'px';
        canvas.style.height = game.height * 2 + 'px';
        engine.render(game, ui);
        if (game.width * 2 !== canvas.width || game.height * 2 !== canvas.height) throw new Error('Incorrect canvas size');
        pen.drawImage(canvas, x * 2, y * 2, width * 2, height * 2, 0, 0, out.width, out.height);
        return out.toDataURL('image/png').split(',')[1];
      });
      return { metadata, urls };
    };
  });
  const manifest = [];
  const selected = process.argv.slice(3);
  for (const shot of shots.filter(([id]) => !selected.length || selected.includes(id)).sort((a,b) => a[1] - b[1])) {
    const { metadata, urls } = await page.evaluate((s, preview) => window.capturePair(s, preview), shot, !!selected.length);
    manifest.push(metadata);
    for (const [i, side] of ['before', 'after'].entries()) {
      const bytes = Buffer.from(urls[i], 'base64');
      if (bytes.readUInt32BE(16) !== (selected.length ? 960 : 1920)) throw new Error('Output size mismatch');
      await writeFile(resolve(directory, shot[0] + '-' + side + '.png'), bytes, { flag: 'wx' });
    }
    console.log(shot[0], metadata.effects.join(','), metadata.projectiles.join(','));
  }
  await page.goto(origin, { waitUntil: 'load' });
  await page.click('#start-button');
  await page.waitForSelector('body[data-screen="live"]', {timeout: 5000});
  await page.mouse.move(840, 620);
  await page.mouse.down();
  await page.keyboard.press('KeyE');
  await delay(350);
  await page.mouse.up();
  await page.screenshot({path: resolve(directory, 'game.png')});
  if (errors.length) throw new Error(errors.join('\n'));
  await writeFile(resolve(directory, 'scenes.json'), JSON.stringify(manifest, null, 2), {flag: 'wx'});
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null) server.kill();
}
