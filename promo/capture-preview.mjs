import { writeFile } from 'node:fs/promises';

const targetResponse = await fetch('http://127.0.0.1:9224/json/new?about:blank', { method: 'PUT' });
if (!targetResponse.ok) throw new Error(`Could not create a browser page: ${targetResponse.status}`);
const target = await targetResponse.json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});

let nextId = 0;
const pending = new Map();
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data);
  if (!message.id) return;
  const request = pending.get(message.id);
  if (!request) return;
  pending.delete(message.id);
  if (message.error) request.reject(new Error(message.error.message));
  else request.resolve(message.result);
});

function command(method, params = {}) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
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

for (let attempt = 0; attempt < 100; attempt += 1) {
  const state = await evaluate('({ready: typeof window.seek === "function", error: document.body.innerText})');
  if (state.result?.value?.ready) break;
  if (attempt === 99) throw new Error(`Scene did not load: ${JSON.stringify(state.result?.value)}`);
  await new Promise(resolve => setTimeout(resolve, 100));
}

const errors = [];
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    errors.push(message.params.args.map(argument => argument.value ?? argument.description).join(' '));
  }
});

const frames = [];
for (const time of [0.8, 6, 11, 16, 21, 26, 30.9, 31.9, 33.4]) {
  await evaluate(`window.seek(${time})`);
  const image = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const path = new URL(`./preview-${String(time).replace('.', '-')}.png`, import.meta.url);
  await writeFile(path, Buffer.from(image.data, 'base64'));
  frames.push(path.pathname);
}

const summary = await evaluate('({time: document.querySelector("#stage").dataset.time, shot: document.querySelector("#stage").dataset.shot, player: document.querySelector("#battle").width})');
socket.close();
process.stdout.write(JSON.stringify({ frames, summary: summary.result?.value, errors }, null, 2));
