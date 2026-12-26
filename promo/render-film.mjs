import { spawn } from 'node:child_process';
import { access, mkdir, stat } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { dirname, resolve } from 'node:path';

const [outputDirectory, scorePath, outputName = '走位吧坦克_宣传片.mp4'] = process.argv.slice(2);
if (!outputDirectory || !scorePath) {
  throw new Error('Usage: node promo/render-film.mjs <output-directory> <score.wav> [output-name.mp4]');
}

const outputRoot = resolve(outputDirectory);
const score = resolve(scorePath);
const videoPath = resolve(outputRoot, outputName);
await access(score);
await mkdir(dirname(videoPath), { recursive: true });
try {
  await access(videoPath);
  throw new Error(`Output already exists. Choose a new directory: ${videoPath}`);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const targetResponse = await fetch('http://127.0.0.1:9224/json/new?about:blank', { method: 'PUT' });
if (!targetResponse.ok) throw new Error(`Could not create a browser page: ${targetResponse.status}`);
const target = await targetResponse.json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolveOpen, reject) => {
  socket.addEventListener('open', resolveOpen, { once: true });
  socket.addEventListener('error', reject, { once: true });
});

let nextId = 0;
const pending = new Map();
const pageErrors = [];
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown') pageErrors.push(message.params.exceptionDetails.text);
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    pageErrors.push(message.params.args.map(argument => argument.value ?? argument.description).join(' '));
  }
  if (!message.id) return;
  const request = pending.get(message.id);
  if (!request) return;
  pending.delete(message.id);
  if (message.error) request.reject(new Error(message.error.message));
  else request.resolve(message.result);
});

function command(method, params = {}) {
  const id = ++nextId;
  return new Promise((resolveCommand, reject) => {
    pending.set(id, { resolve: resolveCommand, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

function evaluate(expression) {
  return command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
}

await command('Page.enable');
await command('Runtime.enable');
await command('Emulation.setDeviceMetricsOverride', {
  width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false,
});
await command('Page.navigate', { url: 'http://127.0.0.1:4173/promo/scene.html' });

let ready = false;
for (let attempt = 0; attempt < 120; attempt += 1) {
  const result = await evaluate('typeof window.seek === "function"');
  if (result.result?.value) {
    ready = true;
    break;
  }
  await delay(100);
}
if (!ready) throw new Error('The promo scene did not finish loading.');

const ffmpegPath = 'D:\\Computation\\ffmpeg\\bin\\ffmpeg.exe';
const ffmpeg = spawn(ffmpegPath, [
  '-hide_banner', '-loglevel', 'error', '-y',
  '-f', 'image2pipe', '-vcodec', 'png', '-framerate', '24', '-i', 'pipe:0',
  '-i', score, '-shortest', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
  '-pix_fmt', 'yuv420p', '-r', '24', '-c:a', 'aac', '-b:a', '192k',
  '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-movflags', '+faststart', videoPath,
], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });

let ffmpegError = '';
ffmpeg.stderr.setEncoding('utf8');
ffmpeg.stderr.on('data', chunk => { ffmpegError += chunk; });
const ffmpegExit = new Promise((resolveExit, reject) => {
  ffmpeg.once('error', reject);
  ffmpeg.once('close', code => code === 0 ? resolveExit() : reject(new Error(ffmpegError || `ffmpeg exited with ${code}`)));
});

const fps = 24;
const durationResult = await evaluate('window.duration');
const duration = Number(durationResult.result?.value);
if (!Number.isFinite(duration) || duration <= 0) throw new Error('The promo scene reported an invalid duration.');
const totalFrames = Math.round(duration * fps);
for (let frame = 0; frame < totalFrames; frame += 1) {
  const time = frame / fps;
  const seekResult = await evaluate(`window.seek(${time})`);
  if (seekResult.exceptionDetails) throw new Error(seekResult.exceptionDetails.text);
  const screenshot = await command('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: false, fromSurface: true,
  });
  const image = Buffer.from(screenshot.data, 'base64');
  if (!ffmpeg.stdin.write(image)) await new Promise(resolveDrain => ffmpeg.stdin.once('drain', resolveDrain));

  if ((frame + 1) % 72 === 0 || frame + 1 === totalFrames) {
    process.stdout.write(`Rendered ${frame + 1}/${totalFrames} frames (${((frame + 1) / fps).toFixed(1)} s).\n`);
  }
}

ffmpeg.stdin.end();
await ffmpegExit;
if (pageErrors.length) throw new Error(`Browser reported errors: ${pageErrors.join('; ')}`);
const outputInfo = await stat(videoPath);
await command('Browser.close').catch(() => {});
socket.close();
process.stdout.write(`Video ready: ${videoPath}\nSize: ${(outputInfo.size / 1_000_000).toFixed(1)} MB\n`);
