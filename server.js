'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID || '';
const DISCORD_CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET || '';
const DISCORD_PUBLIC_KEY = process.env.DISCORD_PUBLIC_KEY || '';

// In-memory Railway server leaderboard (seeded with fun Pika TOON rivals)
const leaderboard = [
  { name: 'PikaScout', score: 15, pts: 1950, pct: 100, source: 'discord', at: Date.now() - 3600000 },
  { name: 'VoltExplorer', score: 13, pts: 1580, pct: 87, source: 'discord', at: Date.now() - 2400000 },
  { name: 'AtlasSpark', score: 11, pts: 1240, pct: 73, source: 'web', at: Date.now() - 1200000 }
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(body);
}

function readBody(req, maxBytes = 65536) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// Ed25519 signature verification for Discord Interactions Endpoint (/api/interactions)
function verifyDiscordSignature(rawBody, signatureHex, timestamp) {
  if (!DISCORD_PUBLIC_KEY || !signatureHex || !timestamp) return false;
  try {
    const pubDer = Buffer.concat([
      Buffer.from('302a300506032b6570032100', 'hex'),
      Buffer.from(DISCORD_PUBLIC_KEY, 'hex')
    ]);
    const key = crypto.createPublicKey({ key: pubDer, format: 'der', type: 'spki' });
    const message = Buffer.concat([Buffer.from(timestamp, 'utf8'), rawBody]);
    return crypto.verify(null, message, key, Buffer.from(signatureHex, 'hex'));
  } catch (_) {
    return false;
  }
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return;
  }

  // Railway Healthcheck
  if (pathname === '/health') {
    sendJson(res, 200, { ok: true, app: 'Pika TOON Geo', uptime: Math.round(process.uptime()) });
    return;
  }

  // Public Discord Activity config (Client ID only — never secret!)
  if (pathname === '/api/config' && req.method === 'GET') {
    sendJson(res, 200, {
      appName: 'Pika TOON Geo',
      discordClientId: DISCORD_CLIENT_ID || null,
      discordConfigured: Boolean(DISCORD_CLIENT_ID && DISCORD_CLIENT_SECRET)
    });
    return;
  }

  // Discord Embedded App SDK OAuth2 token exchange
  if (pathname === '/api/token' && req.method === 'POST') {
    if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET) {
      sendJson(res, 503, { error: 'Set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET in Railway variables to enable Discord OAuth2.' });
      return;
    }
    try {
      const raw = await readBody(req);
      const { code } = JSON.parse(raw.toString('utf8') || '{}');
      if (!code) {
        sendJson(res, 400, { error: 'Missing OAuth2 code' });
        return;
      }
      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: DISCORD_CLIENT_ID,
          client_secret: DISCORD_CLIENT_SECRET,
          grant_type: 'authorization_code',
          code
        })
      });
      const data = await tokenRes.json();
      if (!tokenRes.ok) {
        sendJson(res, tokenRes.status, { error: data.error_description || 'Discord token exchange failed' });
        return;
      }
      sendJson(res, 200, { access_token: data.access_token });
    } catch (err) {
      sendJson(res, 500, { error: 'Token exchange error' });
    }
    return;
  }

  // Optional Discord Interactions HTTP Webhook (/api/interactions)
  if (pathname === '/api/interactions' && req.method === 'POST') {
    try {
      const raw = await readBody(req);
      const sig = req.headers['x-signature-ed25519'];
      const ts = req.headers['x-signature-timestamp'];
      if (!verifyDiscordSignature(raw, sig, ts)) {
        res.writeHead(401, { 'Content-Type': 'text/plain' });
        res.end('Invalid request signature');
        return;
      }
      const interaction = JSON.parse(raw.toString('utf8'));
      // Type 1 = Discord PING verification
      if (interaction.type === 1) {
        sendJson(res, 200, { type: 1 });
        return;
      }
      // Type 2 = Application Command (e.g. /pikaquiz) -> Type 12 launches the Embedded Activity!
      if (interaction.type === 2) {
        sendJson(res, 200, {
          type: 4,
          data: {
            content: '⚡ **Pika TOON Geo** — 15-Question World Quiz (5 Capitals · 5 Flags · 5 Landmarks)!\nClick **Launch Activity** in your Discord channel or play directly at your Railway URL!'
          }
        });
        return;
      }
      sendJson(res, 200, { type: 1 });
    } catch (_) {
      sendJson(res, 400, { error: 'Malformed interaction payload' });
    }
    return;
  }

  // Shared Leaderboard API
  if (pathname === '/api/scores' && req.method === 'GET') {
    const top = leaderboard.slice().sort((a, b) => b.pts - a.pts || b.score - a.score).slice(0, 10);
    sendJson(res, 200, { scores: top });
    return;
  }

  if (pathname === '/api/scores' && req.method === 'POST') {
    try {
      const raw = await readBody(req);
      const payload = JSON.parse(raw.toString('utf8') || '{}');
      const name = String(payload.name || 'Pika Explorer').trim().slice(0, 24) || 'Pika Explorer';
      const score = Math.max(0, Math.min(15, Number(payload.score) || 0));
      const pts = Math.max(0, Math.min(5000, Number(payload.pts) || 0));
      const pct = Math.round((score / 15) * 100);
      const source = payload.source === 'discord' ? 'discord' : 'web';
      leaderboard.push({ name, score, pts, pct, source, at: Date.now() });
      leaderboard.sort((a, b) => b.pts - a.pts || b.score - a.score);
      if (leaderboard.length > 50) leaderboard.length = 50;
      sendJson(res, 201, { ok: true, scores: leaderboard.slice(0, 10) });
    } catch (_) {
      sendJson(res, 400, { error: 'Invalid score payload' });
    }
    return;
  }

  // Static File Serving (with Discord Activity iframe headers)
  let relPath = pathname === '/' ? '/index.html' : pathname;
  // Normalize safely inside PUBLIC_DIR
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': ext === '.jpg' || ext === '.png' ? 'public, max-age=86400' : 'no-cache',
      'Content-Security-Policy': "frame-ancestors 'self' https://discord.com https://*.discord.com https://*.discordsays.com;"
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`⚡ Pika TOON Geo running on http://0.0.0.0:${PORT}`);
});
