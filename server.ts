import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface ClientSocket extends WebSocket {
  isAlive?: boolean;
  role?: 'host' | 'viewer';
  roomCode?: string;
  viewerId?: string;
}

interface Room {
  code: string;
  host: ClientSocket;
  viewers: Map<string, ClientSocket>;
  createdAt: number;
}

const rooms = new Map<string, Room>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const code = crypto.randomInt(100000, 1000000).toString();
    if (!rooms.has(code)) {
      return code;
    }
  }
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function sendJson(socket: WebSocket | undefined, data: Record<string, unknown>): void {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(data));
  }
}

function cleanupClient(ws: ClientSocket): void {
  const { role, roomCode, viewerId } = ws;
  if (!roomCode) return;

  const room = rooms.get(roomCode);
  if (!room) {
    ws.roomCode = undefined;
    ws.role = undefined;
    ws.viewerId = undefined;
    return;
  }

  if (role === 'host' && room.host === ws) {
    for (const viewer of room.viewers.values()) {
      sendJson(viewer, { type: 'host-left' });
      viewer.roomCode = undefined;
      viewer.role = undefined;
      viewer.viewerId = undefined;
    }
    room.viewers.clear();
    rooms.delete(roomCode);
  } else if (role === 'viewer' && viewerId) {
    if (room.viewers.delete(viewerId)) {
      sendJson(room.host, {
        type: 'viewer-left',
        viewerId,
        viewerCount: room.viewers.size,
      });
    }
  }

  ws.roomCode = undefined;
  ws.role = undefined;
  ws.viewerId = undefined;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 64 * 1024,
  });

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
    if (url.pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (IS_PROD) {
      socket.destroy();
    }
  });

  wss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as ClientSocket;
    ws.isAlive = true;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (type === 'ping') {
        ws.isAlive = true;
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (type === 'create-room') {
        cleanupClient(ws);
        const code = generateRoomCode();
        rooms.set(code, {
          code,
          host: ws,
          viewers: new Map(),
          createdAt: Date.now(),
        });
        ws.role = 'host';
        ws.roomCode = code;
        sendJson(ws, { type: 'room-created', code });
        return;
      }

      if (type === 'join-room') {
        const rawCode = typeof msg.code === 'string' ? msg.code.trim() : '';
        if (!/^\d{6}$/.test(rawCode)) {
          sendJson(ws, {
            type: 'error',
            reason: 'invalid-code',
            message: 'Please enter a valid 6-digit room code. (6 hindson ka sahi code daalein.)',
          });
          return;
        }

        const room = rooms.get(rawCode);
        if (!room || room.host.readyState !== WebSocket.OPEN) {
          sendJson(ws, {
            type: 'error',
            reason: 'room-not-found',
            message: 'Room code not found or sharing stopped. (Yeh code nahi mila ya sharing band ho gayi hai.)',
          });
          return;
        }

        cleanupClient(ws);
        const viewerId = crypto.randomUUID();
        room.viewers.set(viewerId, ws);
        ws.role = 'viewer';
        ws.roomCode = rawCode;
        ws.viewerId = viewerId;

        sendJson(ws, { type: 'room-joined', code: rawCode, viewerId });
        sendJson(room.host, {
          type: 'viewer-joined',
          viewerId,
          viewerCount: room.viewers.size,
        });
        return;
      }

      if (type === 'signal') {
        if (!ws.roomCode) return;
        const room = rooms.get(ws.roomCode);
        if (!room) return;

        const payload = msg.payload;
        if (!payload || typeof payload !== 'object') return;

        if (ws.role === 'host') {
          const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
          const viewer = room.viewers.get(targetId);
          sendJson(viewer, {
            type: 'signal',
            fromId: 'host',
            payload,
          });
        } else if (ws.role === 'viewer' && ws.viewerId) {
          sendJson(room.host, {
            type: 'signal',
            fromId: ws.viewerId,
            payload,
          });
        }
        return;
      }

      if (type === 'leave-room') {
        cleanupClient(ws);
      }
    });

    ws.on('close', () => {
      cleanupClient(ws);
    });

    ws.on('error', () => {
      cleanupClient(ws);
    });
  });

  // Keep WebSocket connections alive across mobile NAT / reverse proxies
  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      const ws = client as ClientSocket;
      if (ws.isAlive === false) {
        cleanupClient(ws);
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true' ? { server } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ScreenBridge server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
