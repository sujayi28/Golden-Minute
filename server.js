/* ==========================================================================
   GOLDEN MINUTE 2.0 – Shared Local Real-Time Sync Server
   Zero external dependencies (built-in Node.js http/fs/path only).
   Enables real-time synchronization across separate browser windows or
   devices on the same local network for the simulated hackathon demo.
   Run: node server.js
   ========================================================================== */

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

// Centralized in-memory shared demo state (no database / no real hospital API)
let sharedState = {
  requests: [],
  lastEvent: null,
  updatedAt: new Date().toISOString(),
};

const sseClients = new Set();

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function broadcastEvent(payload) {
  const frame = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(reqPath, res) {
  const cleanPath = decodeURIComponent(reqPath.split('?')[0]);
  const relative = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
  const resolved = path.resolve(ROOT_DIR, relative);

  // Prevent path traversal outside workspace root
  if (!resolved.startsWith(ROOT_DIR + path.sep) && resolved !== ROOT_DIR) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(resolved, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-cache' });
    fs.createReadStream(resolved).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  // Health check
  if (req.method === 'GET' && urlPath === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      mode: 'sse-demo-backend',
      connectedClients: sseClients.size,
      requestCount: sharedState.requests.length,
    });
    return;
  }

  // Read shared hospital request queue
  if (req.method === 'GET' && urlPath === '/api/state') {
    sendJson(res, 200, sharedState);
    return;
  }

  // Server-Sent Events stream for real-time cross-window / cross-device sync
  if (req.method === 'GET' && urlPath === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(': connected\n\n');
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
    return;
  }

  // Push a synchronized request update (from Control Center or Hospital Console)
  if (req.method === 'POST' && urlPath === '/api/sync') {
    try {
      const body = await readJsonBody(req);
      if (Array.isArray(body.requests)) {
        sharedState.requests = body.requests;
      }
      if (body.event) {
        sharedState.lastEvent = body.event;
      }
      sharedState.updatedAt = new Date().toISOString();

      const outbound = {
        event: body.event || { type: 'STATE_SYNC', nonce: Date.now() },
        requests: sharedState.requests,
        updatedAt: sharedState.updatedAt,
      };
      broadcastEvent(outbound);
      sendJson(res, 200, { ok: true, requestCount: sharedState.requests.length });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  // Reset shared demonstration state across all connected clients
  if (req.method === 'POST' && urlPath === '/api/reset') {
    const resetEvent = {
      type: 'STATE_RESET',
      timestamp: new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }),
      nonce: Date.now(),
    };
    sharedState = {
      requests: [],
      lastEvent: resetEvent,
      updatedAt: new Date().toISOString(),
    };
    broadcastEvent({ event: resetEvent, requests: [], updatedAt: sharedState.updatedAt });
    sendJson(res, 200, { ok: true });
    return;
  }

  // Serve static frontend files
  if (req.method === 'GET' || req.method === 'HEAD') {
    serveStatic(urlPath, res);
    return;
  }

  sendJson(res, 405, { ok: false, error: 'Method not allowed' });
});

server.listen(PORT, HOST, () => {
  console.log(`Golden Minute 2.0 demo server running:`);
  console.log(`  Control Center:   http://localhost:${PORT}/index.html`);
  console.log(`  Hospital Console: http://localhost:${PORT}/hospital.html`);
  console.log(`  Sync API / SSE:   http://localhost:${PORT}/api/events`);
});
