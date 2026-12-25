'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const DISCORD_CLIENT_ID = (process.env.DISCORD_CLIENT_ID || '').trim();
const DISCORD_CLIENT_SECRET = (process.env.DISCORD_CLIENT_SECRET || '').trim();
const DISCORD_PUBLIC_KEY = (process.env.DISCORD_PUBLIC_KEY || '').trim();
const DISCORD_BOT_TOKEN = (process.env.DISCORD_BOT_TOKEN || '').trim();
const DISCORD_GUILD_ID = (process.env.DISCORD_GUILD_ID || '').trim();

// Load shared quiz question bank from public/data.js so Web + Discord Bot stay 100% in sync!
const dataCtx = { window: {} };
vm.createContext(dataCtx);
vm.runInContext(fs.readFileSync(path.join(PUBLIC_DIR, 'data.js'), 'utf8'), dataCtx, { filename: 'data.js' });
const QUIZ_DATA = dataCtx.window.PIKA_GEO_DATA;

// Preload all 300 pre-rendered flag & landmark PNG cards (~2.6 MB total) into RAM so
// Discord interaction responses can attach them directly (zero external proxy failures!)
const CARDS_DIR = path.join(PUBLIC_DIR, 'assets', 'cards');
const cardBuffers = new Map();
try {
  for (const fname of fs.readdirSync(CARDS_DIR)) {
    if (fname.endsWith('.png')) {
      cardBuffers.set(fname, fs.readFileSync(path.join(CARDS_DIR, fname)));
    }
  }
} catch (err) {
  console.warn('⚠️ Could not preload card PNGs:', err.message);
}

// Active Discord chat quiz sessions keyed by sessionId (auto-pruned after 2 hours)
const discordSessions = new Map();
// Per-player non-repeating decks keyed by `${userId}:${mode}` so players cycle through all 450 questions without repeats!
const playerDecks = new Map();

// Shared Railway Server Leaderboard (Web + Discord /pikageoquiz)
const leaderboard = [
  { name: 'PikaScout', score: 15, pts: 1950, pct: 100, source: 'discord', at: Date.now() - 3600000 },
  { name: 'VoltExplorer', score: 13, pts: 1580, pct: 87, source: 'discord', at: Date.now() - 2400000 },
  { name: 'AtlasSpark', score: 11, pts: 1240, pct: 73, source: 'web', at: Date.now() - 1200000 }
];

const SLASH_COMMANDS = [
  {
    name: 'pikageoquiz',
    description: '⚡ Play a 15-question world geo quiz from 450 questions (5 Capitals, 5 Flags, 5 Landmarks)!',
    options: [
      {
        name: 'mode',
        description: 'Pick a difficulty deck (all modes cycle with zero repeats!)',
        type: 3, // STRING
        required: false,
        choices: [
          { name: 'All 450 World Mix (30 Fresh Games)', value: 'fresh' },
          { name: 'Starter Mix (Easy–Medium)', value: 'easy' },
          { name: 'Bee Pro Mix (Hard–Champion)', value: 'hard' }
        ]
      }
    ]
  },
  {
    name: 'pikaleaderboard',
    description: '🏆 View the top Pika TOON Geo explorers in this server!'
  }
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

function getPublicBaseUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  const proto = (req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function sendJson(res, status, data) {
  const body = Buffer.from(JSON.stringify(data), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(body);
}

function sendDiscordResponse(res, payload, attachment) {
  if (!attachment || !attachment.buffer) {
    sendJson(res, 200, payload);
    return;
  }
  const boundary = `----PikaToonGeo${crypto.randomBytes(8).toString('hex')}`;
  const jsonPart = Buffer.from(
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="payload_json"\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${JSON.stringify(payload)}\r\n`,
    'utf8'
  );
  const fileHeader = Buffer.from(
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="files[0]"; filename="${attachment.filename}"\r\n` +
    `Content-Type: ${attachment.contentType || 'image/png'}\r\n\r\n`,
    'utf8'
  );
  const closing = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  const body = Buffer.concat([jsonPart, fileHeader, attachment.buffer, closing]);
  res.writeHead(200, {
    'Content-Type': `multipart/form-data; boundary=${boundary}`,
    'Content-Length': body.length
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

// Ed25519 signature verification required by Discord Interactions HTTP Endpoint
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

function shuffleArray(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function filterPool(arr, mode) {
  if (mode === 'easy') return arr.filter(q => (q.lvl || 1) <= 2);
  if (mode === 'hard') return arr.filter(q => (q.lvl || 1) >= 3);
  return arr;
}

function deal15ForPlayer(userId, mode) {
  const cleanMode = (mode === 'easy' || mode === 'hard') ? mode : 'fresh';
  const key = `${userId || 'global'}:${cleanMode}`;
  let deck = playerDecks.get(key);
  if (!deck) {
    deck = { capitals: [], flags: [], landmarks: [], seenIds: new Set() };
    playerDecks.set(key, deck);
  }

  const draw5 = (catName) => {
    const pool = filterPool(QUIZ_DATA[catName], cleanMode);
    const byId = new Map(pool.map(q => [q.id, q]));
    const picked = [];
    const pickedIds = new Set();

    while (picked.length < 5) {
      if (deck[catName].length === 0) {
        // Refill with a freshly shuffled copy of the full pool, excluding already picked in this hand
        deck[catName] = shuffleArray(pool.map(q => q.id)).filter(id => !pickedIds.has(id));
      }
      const nextId = deck[catName].shift();
      if (nextId && !pickedIds.has(nextId) && byId.has(nextId)) {
        pickedIds.add(nextId);
        deck.seenIds.add(nextId);
        picked.push(byId.get(nextId));
      }
    }
    return picked;
  };

  const questions = [].concat(draw5('capitals'), draw5('flags'), draw5('landmarks'));
  const totalPoolSize =
    filterPool(QUIZ_DATA.capitals, cleanMode).length +
    filterPool(QUIZ_DATA.flags, cleanMode).length +
    filterPool(QUIZ_DATA.landmarks, cleanMode).length;

  return {
    questions,
    mode: cleanMode,
    explored: deck.seenIds.size,
    totalPoolSize
  };
}

function addLeaderboardScore(name, score, pts, source) {
  const cleanName = String(name || 'Pika Explorer').trim().slice(0, 24) || 'Pika Explorer';
  const cleanScore = Math.max(0, Math.min(15, Number(score) || 0));
  const cleanPts = Math.max(0, Math.min(5000, Number(pts) || 0));
  leaderboard.push({
    name: cleanName,
    score: cleanScore,
    pts: cleanPts,
    pct: Math.round((cleanScore / 15) * 100),
    source: source === 'discord' ? 'discord' : 'web',
    at: Date.now()
  });
  leaderboard.sort((a, b) => b.pts - a.pts || b.score - a.score);
  if (leaderboard.length > 50) leaderboard.length = 50;
  return leaderboard.slice(0, 10);
}

function pruneSessions() {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [sid, sess] of discordSessions.entries()) {
    if (sess.updatedAt < cutoff) discordSessions.delete(sid);
  }
}

function createDiscordSession(userId, username, mode) {
  pruneSessions();
  const sid = crypto.randomBytes(6).toString('hex');
  const dealt = deal15ForPlayer(userId, mode);
  const session = {
    id: sid,
    userId: String(userId || 'anon'),
    username: String(username || 'Pika Explorer'),
    mode: dealt.mode,
    explored: dealt.explored,
    totalPoolSize: dealt.totalPoolSize,
    questions: dealt.questions,
    idx: 0,
    answers: {},
    pts: 0,
    streak: 0,
    bestStreak: 0,
    finished: false,
    updatedAt: Date.now()
  };
  discordSessions.set(sid, session);
  return session;
}

function buildQuestionMessage(session, baseUrl, revealedIdx) {
  const q = session.questions[session.idx];
  const revealed = revealedIdx !== undefined && revealedIdx !== null;
  const roundInfo = q.round === 'capitals'
    ? { label: '🏛️ Round 1 · World Capitals', color: 0x2579C2 }
    : q.round === 'flags'
      ? { label: '🚩 Round 2 · World Flags', color: 0xE94F37 }
      : { label: '🖼️ Round 3 · Famous Landmarks', color: 0x298A5B };

  const progress = session.questions.map((item, i) => {
    if (i < session.idx || (i === session.idx && revealed)) {
      return session.answers[i] === item.ans ? '🟩' : '🟥';
    }
    return i === session.idx ? '🟨' : '⬜';
  }).join('');

  const letters = ['A', 'B', 'C', 'D'];
  let desc = `${progress}\n\n**${q.q}**\n\n` + q.opts.map((o, i) => `**${letters[i]}.** ${o}`).join('\n');

  if (revealed) {
    const ok = revealedIdx === q.ans;
    desc += `\n\n${ok ? '⚡ **Pika-Perfect! Nice zap!**' : `💡 **Not quite — Correct answer: ${letters[q.ans]}. ${q.opts[q.ans]}**`}\n_${q.exp}_`;
  }

  const embed = {
    author: {
      name: `Pika TOON Geo · ${roundInfo.label}`,
      icon_url: `${baseUrl}/assets/pika-icon.jpg`
    },
    title: `Question ${session.idx + 1} of 15`,
    description: desc,
    color: revealed ? (revealedIdx === q.ans ? 0x298A5B : 0xE94F37) : roundInfo.color,
    thumbnail: { url: `${baseUrl}/assets/pika-icon.jpg` },
    footer: {
      text: `Player: ${session.username} · ⚡ ${session.pts} Volt Pts · Streak: ${session.streak}×`
    }
  };

  let attachment = null;
  const cardKey = q.flag ? `flag-${q.flag}.png` : (q.pic ? `pic-${q.pic}.png` : null);
  if (cardKey) {
    const buf = cardBuffers.get(cardKey);
    if (buf && buf.length < 120000) {
      // Spoiler-free, unique filename per question/reveal so Discord never serves a stale or dropped proxy image!
      const uploadName = `pika-card-q${session.idx + 1}-${revealed ? 'rev' : 'ask'}.png`;
      embed.image = { url: `attachment://${uploadName}` };
      attachment = { filename: uploadName, contentType: 'image/png', buffer: buf };
    } else {
      embed.image = { url: `${baseUrl}/assets/cards/${cardKey}` };
    }
  }

  const optButtons = q.opts.map((opt, i) => {
    let style = 2; // Secondary gray
    if (revealed) {
      if (i === q.ans) style = 3; // Success green
      else if (i === revealedIdx) style = 4; // Danger red
    } else {
      style = 1; // Primary blurple
    }
    return {
      type: 2,
      style,
      label: `${letters[i]}: ${opt}`.slice(0, 80),
      custom_id: `pika:ans:${session.id}:${session.idx}:${i}`,
      disabled: revealed
    };
  });

  const components = [{ type: 1, components: optButtons }];

  if (revealed) {
    components.push({
      type: 1,
      components: [
        {
          type: 2,
          style: 3,
          label: session.idx + 1 < 15 ? 'Next Question →' : '🏆 See My Pika Trophy!',
          custom_id: `pika:next:${session.id}:${session.idx}`
        },
        {
          type: 2,
          style: 5,
          label: '🌐 Play Full Visual App',
          url: baseUrl
        }
      ]
    });
  }

  const data = {
    embeds: [embed],
    components,
    attachments: attachment ? [{ id: 0, filename: attachment.filename }] : []
  };
  return { data, attachment };
}

function buildResultMessage(session, baseUrl) {
  const capOk = session.questions.slice(0, 5).filter((q, i) => session.answers[i] === q.ans).length;
  const flgOk = session.questions.slice(5, 10).filter((q, i) => session.answers[i + 5] === q.ans).length;
  const picOk = session.questions.slice(10, 15).filter((q, i) => session.answers[i + 10] === q.ans).length;
  const totalOk = capOk + flgOk + picOk;
  const pct = Math.round((totalOk / 15) * 100);

  const rank = totalOk >= 13 ? '👑 Pika Geo Master!'
    : totalOk >= 10 ? '⚡ Volt Navigator!'
    : totalOk >= 7 ? '🧭 Thunder Scout!'
    : '🌟 Pika Spark Explorer!';

  const grid = (s, e) => session.questions.slice(s, e).map((q, k) => session.answers[s + k] === q.ans ? '🟩' : '🟥').join('');
  const top5 = leaderboard.slice(0, 5).map((r, i) => {
    const m = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `**#${i + 1}**`;
    return `${m} **${r.name}** — ${r.score}/15 (${r.pts} ⚡)`;
  }).join('\n');

  return {
    embeds: [{
      author: { name: 'Pika TOON Geo · Final Trophy Card', icon_url: `${baseUrl}/assets/pika-icon.jpg` },
      title: `${rank} — ${totalOk}/15 (${pct}%)`,
      description: `Way to go, **${session.username}**! You earned **${session.pts} ⚡ Volt Points** (Best Streak: **${session.bestStreak}×**) · Atlas Explored: **${session.explored}/${session.totalPoolSize} unique questions**!`,
      color: 0xF6C324,
      thumbnail: { url: `${baseUrl}/assets/pika-icon.jpg` },
      image: { url: `${baseUrl}/assets/pika-bg.jpg` },
      fields: [
        { name: `🏛️ Capitals (${capOk}/5)`, value: grid(0, 5), inline: true },
        { name: `🚩 Flags (${flgOk}/5)`, value: grid(5, 10), inline: true },
        { name: `🖼️ Landmarks (${picOk}/5)`, value: grid(10, 15), inline: true },
        { name: '🏆 Server Leaderboard', value: top5 || 'No scores yet!', inline: false }
      ]
    }],
    attachments: [],
    components: [{
      type: 1,
      components: [
        { type: 2, style: 1, label: '⚡ Play Next 15 Fresh Qs', custom_id: `pika:new:${session.mode || 'fresh'}` },
        { type: 2, style: 5, label: '🎮 Open Full Visual App', url: baseUrl }
      ]
    }]
  };
}

function buildLeaderboardMessage(baseUrl) {
  const rows = leaderboard.slice(0, 10).map((r, i) => {
    const m = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `**#${i + 1}**`;
    return `${m} **${r.name}** — ${r.score}/15 (${r.pct}%) · **${r.pts} ⚡**`;
  }).join('\n');

  return {
    embeds: [{
      author: { name: 'Pika TOON Geo · Server Standings', icon_url: `${baseUrl}/assets/pika-icon.jpg` },
      title: '🏆 Top World Geography Explorers',
      description: rows || 'No scores yet — run `/pikageoquiz` to set the first high score!',
      color: 0xF6C324,
      thumbnail: { url: `${baseUrl}/assets/pika-icon.jpg` }
    }],
    components: [{
      type: 1,
      components: [
        { type: 2, style: 1, label: '⚡ Start Fresh 15-Question Quiz', custom_id: 'pika:new:fresh' },
        { type: 2, style: 5, label: '🌐 Play in Browser', url: baseUrl }
      ]
    }]
  };
}

async function registerDiscordCommands() {
  if (!DISCORD_BOT_TOKEN || !DISCORD_CLIENT_ID) {
    console.log('ℹ️  Skipping Discord slash-command auto-registration (set DISCORD_BOT_TOKEN & DISCORD_CLIENT_ID in Railway Variables).');
    return;
  }
  const headers = {
    Authorization: `Bot ${DISCORD_BOT_TOKEN}`,
    'Content-Type': 'application/json'
  };
  try {
    // Instant guild registration for user's Discord server (e.g., "toon") if DISCORD_GUILD_ID is set
    if (DISCORD_GUILD_ID) {
      const gRes = await fetch(`https://discord.com/api/v10/applications/${DISCORD_CLIENT_ID}/guilds/${DISCORD_GUILD_ID}/commands`, {
        method: 'PUT', headers, body: JSON.stringify(SLASH_COMMANDS)
      });
      console.log(gRes.ok ? `✅ Registered /pikageoquiz & /pikaleaderboard instantly in guild ${DISCORD_GUILD_ID}` : `⚠️ Guild command registration status: ${gRes.status}`);
    }
    // Global command registration (works in any server where the app is installed)
    const res = await fetch(`https://discord.com/api/v10/applications/${DISCORD_CLIENT_ID}/commands`, {
      method: 'PUT', headers, body: JSON.stringify(SLASH_COMMANDS)
    });
    console.log(res.ok ? '✅ Registered global /pikageoquiz & /pikaleaderboard Discord commands!' : `⚠️ Global command registration status: ${res.status}`);
  } catch (err) {
    console.error('⚠️ Command registration error:', err.message);
  }
}

function renderSetupHtml(req) {
  const baseUrl = getPublicBaseUrl(req);
  const domainOnly = baseUrl.replace(/^https?:\/\//, '');
  const inviteUrl = DISCORD_CLIENT_ID
    ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(DISCORD_CLIENT_ID)}&scope=bot%20applications.commands&permissions=2048`
    : '';
  const check = (ok, name, hint) => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-radius:12px;background:${ok ? '#DFF4E9' : '#FFF5CC'};border:1.5px solid ${ok ? '#298A5B' : '#E5B93A'};margin-bottom:8px;">
      <div><strong>${ok ? '✅' : '⬜'} ${name}</strong><div style="font-size:12px;color:#4A5D6E;">${hint}</div></div>
      <span style="font-weight:800;font-size:12px;color:${ok ? '#1B6340' : '#7C5100'};">${ok ? 'CONFIGURED' : 'MISSING'}</span>
    </div>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <title>Pika TOON Geo — Discord Server Setup</title>
  <link rel="icon" type="image/jpeg" href="/assets/pika-icon.jpg"/>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#F2F8FD;color:#1E2B37;margin:0;padding:24px;}
    .box{max-width:700px;margin:0 auto;background:#FFFDF6;border:2px solid #DFD5BC;border-radius:24px;padding:28px;box-shadow:0 12px 30px rgba(26,43,66,0.1);}
    code{background:#EEF3F8;padding:3px 8px;border-radius:8px;font-family:ui-monospace,monospace;font-size:13px;}
    .btn{display:inline-block;padding:12px 22px;border-radius:999px;font-weight:800;text-decoration:none;margin-right:8px;margin-top:8px;}
    .btn-discord{background:#5865F2;color:#FFF;}
    .btn-gold{background:#F6C324;color:#2C1D00;}
  </style>
</head>
<body>
  <div class="box">
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;">
      <img src="/assets/pika-icon.jpg" alt="icon" style="width:58px;height:58px;border-radius:16px;border:2px solid #C88C06;"/>
      <div>
        <h1 style="margin:0;font-size:24px;">⚡ Pika TOON Geo — Discord Setup</h1>
        <p style="margin:4px 0 0;color:#4A5D6E;">Connect your Railway deployment to your <strong>toon</strong> Discord server</p>
      </div>
    </div>

    <h3>1. Railway Environment Variables Status</h3>
    ${check(Boolean(DISCORD_CLIENT_ID), 'DISCORD_CLIENT_ID', 'Discord Portal → General Information → Application ID')}
    ${check(Boolean(DISCORD_PUBLIC_KEY), 'DISCORD_PUBLIC_KEY', 'Discord Portal → General Information → Public Key (required for /pikageoquiz)')}
    ${check(Boolean(DISCORD_BOT_TOKEN), 'DISCORD_BOT_TOKEN', 'Discord Portal → Bot → Token (auto-registers /pikageoquiz & /pikaleaderboard)')}
    ${check(Boolean(DISCORD_CLIENT_SECRET), 'DISCORD_CLIENT_SECRET', 'Discord Portal → OAuth2 → Client Secret (for embedded Discord Activity login)')}
    ${check(Boolean(DISCORD_GUILD_ID), 'DISCORD_GUILD_ID (Optional)', 'Your "toon" Server ID for instant slash-command updates')}

    <h3>2. Paste These URLs into Discord Developer Portal</h3>
    <p><strong>Interactions Endpoint URL</strong> (<em>General Information</em>):<br/><code>${baseUrl}/api/interactions</code></p>
    <p><strong>Activity URL Mapping</strong> (<em>Activities → URL Mappings → Prefix /</em>):<br/><code>${domainOnly}</code></p>

    <h3>3. Invite to Your Discord Server (toon)</h3>
    ${inviteUrl
      ? `<a class="btn btn-discord" href="${inviteUrl}" target="_blank" rel="noopener">➕ Add Pika TOON Geo to Server (toon)</a>`
      : `<p style="color:#BA321D;font-weight:700;">Add <code>DISCORD_CLIENT_ID</code> in Railway Variables, then refresh this page for your 1-click Invite button!</p>`}
    <a class="btn btn-gold" href="/">🎮 Play Pika TOON Geo Now</a>
  </div>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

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
  if (pathname === '/health' || pathname === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      app: 'Pika TOON Geo',
      questions: QUIZ_DATA.capitals.length + QUIZ_DATA.flags.length + QUIZ_DATA.landmarks.length,
      cardsLoaded: cardBuffers.size,
      uptime: Math.round(process.uptime())
    });
    return;
  }

  // Interactive Discord Server Setup & 1-Click Invite Helper
  if (pathname === '/setup' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderSetupHtml(req));
    return;
  }

  // Public Discord Activity config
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
      sendJson(res, 503, { error: 'Set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET in Railway variables.' });
      return;
    }
    try {
      const raw = await readBody(req);
      const { code } = JSON.parse(raw.toString('utf8') || '{}');
      if (!code) { sendJson(res, 400, { error: 'Missing OAuth2 code' }); return; }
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
      if (!tokenRes.ok) { sendJson(res, tokenRes.status, { error: data.error_description || 'Token exchange failed' }); return; }
      sendJson(res, 200, { access_token: data.access_token });
    } catch (_) {
      sendJson(res, 500, { error: 'Token exchange error' });
    }
    return;
  }

  // Discord Interactions Webhook (/api/interactions) — Slash Commands + Clickable A/B/C/D Buttons!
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
      const baseUrl = getPublicBaseUrl(req);
      const userObj = (interaction.member && interaction.member.user) || interaction.user || {};
      const username = (interaction.member && interaction.member.nick) || userObj.global_name || userObj.username || 'Pika Explorer';

      // Type 1: Discord PING
      if (interaction.type === 1) {
        sendJson(res, 200, { type: 1 });
        return;
      }

      // Type 2: Slash Command (/pikageoquiz, /pikaleaderboard)
      if (interaction.type === 2) {
        const cmdName = interaction.data && interaction.data.name;
        if (cmdName === 'pikaleaderboard') {
          sendJson(res, 200, { type: 4, data: buildLeaderboardMessage(baseUrl) });
          return;
        }
        const modeOpt = (interaction.data && interaction.data.options || []).find(o => o.name === 'mode');
        const mode = (modeOpt && modeOpt.value) || 'fresh';
        const session = createDiscordSession(userObj.id, username, mode);
        const msg = buildQuestionMessage(session, baseUrl, null);
        sendDiscordResponse(res, { type: 4, data: msg.data }, msg.attachment);
        return;
      }

      // Type 3: Button Click (A/B/C/D answer, Next Question, or New Quiz)
      if (interaction.type === 3) {
        const cid = (interaction.data && interaction.data.custom_id) || '';
        const parts = cid.split(':');

        if (parts[0] === 'pika' && parts[1] === 'new') {
          const session = createDiscordSession(userObj.id, username, parts[2] || 'fresh');
          const msg = buildQuestionMessage(session, baseUrl, null);
          sendDiscordResponse(res, { type: 4, data: msg.data }, msg.attachment);
          return;
        }

        if (parts[0] === 'pika' && parts[1] === 'ans') {
          const [, , sid, qIdxStr, optIdxStr] = parts;
          const session = discordSessions.get(sid);
          const qIdx = Number(qIdxStr);
          const optIdx = Number(optIdxStr);
          if (!session) {
            sendJson(res, 200, { type: 4, data: { flags: 64, content: '⚡ That quiz session expired! Run `/pikageoquiz` to start a fresh 15-question game!' } });
            return;
          }
          if (userObj.id && session.userId !== String(userObj.id)) {
            sendJson(res, 200, { type: 4, data: { flags: 64, content: `⚡ This quiz belongs to **${session.username}**! Type \`/pikageoquiz\` to start your own 15-question game!` } });
            return;
          }
          if (session.answers[qIdx] === undefined && qIdx === session.idx) {
            const q = session.questions[qIdx];
            session.answers[qIdx] = optIdx;
            if (optIdx === q.ans) {
              session.streak += 1;
              if (session.streak > session.bestStreak) session.bestStreak = session.streak;
              const mult = session.streak >= 5 ? 3 : (session.streak >= 3 ? 2 : 1);
              session.pts += 100 * mult;
            } else {
              session.streak = 0;
            }
            session.updatedAt = Date.now();
          }
          const msg = buildQuestionMessage(session, baseUrl, session.answers[qIdx]);
          sendDiscordResponse(res, { type: 7, data: msg.data }, msg.attachment);
          return;
        }

        if (parts[0] === 'pika' && parts[1] === 'next') {
          const [, , sid] = parts;
          const session = discordSessions.get(sid);
          if (!session) {
            sendJson(res, 200, { type: 4, data: { flags: 64, content: '⚡ Session expired! Run `/pikageoquiz` to start a new game!' } });
            return;
          }
          if (userObj.id && session.userId !== String(userObj.id)) {
            sendJson(res, 200, { type: 4, data: { flags: 64, content: `⚡ Only **${session.username}** can advance this quiz — run \`/pikageoquiz\` to play your own!` } });
            return;
          }
          if (session.idx + 1 < 15) {
            session.idx += 1;
            session.updatedAt = Date.now();
            const msg = buildQuestionMessage(session, baseUrl, null);
            sendDiscordResponse(res, { type: 7, data: msg.data }, msg.attachment);
          } else {
            if (!session.finished) {
              session.finished = true;
              const totalOk = session.questions.filter((q, i) => session.answers[i] === q.ans).length;
              addLeaderboardScore(session.username, totalOk, session.pts, 'discord');
            }
            sendJson(res, 200, { type: 7, data: buildResultMessage(session, baseUrl) });
          }
          return;
        }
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
      const top = addLeaderboardScore(payload.name, payload.score, payload.pts, payload.source);
      sendJson(res, 201, { ok: true, scores: top });
    } catch (_) {
      sendJson(res, 400, { error: 'Invalid score payload' });
    }
    return;
  }

  // Fast RAM-backed serving for pre-rendered flag & landmark PNG cards (supports GET and HEAD)
  if (pathname.startsWith('/assets/cards/') && (req.method === 'GET' || req.method === 'HEAD')) {
    const cardName = path.basename(pathname);
    const buf = cardBuffers.get(cardName);
    if (buf) {
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Content-Length': buf.length,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=604800, immutable',
        'Access-Control-Allow-Origin': '*'
      });
      if (req.method === 'HEAD') res.end();
      else res.end(buf);
      return;
    }
  }

  // Static File Serving (with Discord Activity iframe headers + proper HEAD & Content-Length)
  const relPath = pathname === '/' ? '/index.html' : pathname;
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
      'Content-Length': stats.size,
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': (ext === '.jpg' || ext === '.png') ? 'public, max-age=86400' : 'no-cache',
      'Content-Security-Policy': "frame-ancestors 'self' https://discord.com https://*.discord.com https://*.discordsays.com;"
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`⚡ Pika TOON Geo running on http://0.0.0.0:${PORT} (${cardBuffers.size} PNG cards cached in RAM)`);
  registerDiscordCommands();
});
