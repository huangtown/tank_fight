const response = await fetch('http://127.0.0.1:9224/json/version');
if (!response.ok) process.exit(0);
const browserInfo = await response.json();
const socket = new WebSocket(browserInfo.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
socket.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
socket.close();
