const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer, WebSocket } = require('ws');

const page = fs.readFileSync(path.join(__dirname, 'index.html'));
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(page);
});

const rooms = new Map();
let nextId = 1;
const wss = new WebSocketServer({ server, maxPayload: 1024 });

function broadcast(clients) {
  const peers = [...clients].map(c => ({ id: c.id, presence: c.presence }));
  for (const c of clients)
    if (c.readyState === WebSocket.OPEN) c.send(JSON.stringify({ you: c.id, peers }));
}

wss.on('connection', (ws, req) => {
  const name = new URL(req.url, 'http://x').searchParams.get('room') || '';
  if (!/^stairs-\d{4}$/.test(name)) return ws.close();
  if (!rooms.has(name)) rooms.set(name, new Set());
  const clients = rooms.get(name);
  ws.id = nextId++;
  ws.presence = {};
  ws.alive = true;
  clients.add(ws);
  broadcast(clients);

  ws.on('pong', () => (ws.alive = true));
  ws.on('error', () => {});
  ws.on('message', data => {
    try { Object.assign(ws.presence, JSON.parse(data)); } catch { return; }
    broadcast(clients);
  });
  ws.on('close', () => {
    clients.delete(ws);
    if (clients.size) broadcast(clients);
    else rooms.delete(name);
  });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 30000);

server.listen(process.env.PORT || 3000, () => console.log('ready'));
