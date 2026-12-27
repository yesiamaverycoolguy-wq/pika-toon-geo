'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { TriviaEngine, MAIN_CATEGORY_IDS } = require('./trivia-engine');
const { renderCardForQuestion } = require('./card-renderer');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const DISCORD_CLIENT_ID = (process.env.DISCORD_CLIENT_ID || '').trim();
const DISCORD_CLIENT_SECRET = (process.env.DISCORD_CLIENT_SECRET || '').trim();
const DISCORD_PUBLIC_KEY = (process.env.DISCORD_PUBLIC_KEY || '').trim();
const DISCORD_BOT_TOKEN = (process.env.DISCORD_BOT_TOKEN || '').trim();
const DISCORD_GUILD_ID = (process.env.DISCORD_GUILD_ID || '').trim();
const DISCORD_API_BASE = (process.env.DISCORD_API_BASE || 'https://discord.com/api/v10').replace(/\/$/, '');

const engine = new TriviaEngine();

// Preload all pre-rendered Geo flag & landmark PNG cards into RAM
const CARDS_DIR = path.join(PUBLIC_DIR, 'assets', 'cards');
const geoCardBuffers = new Map();
try {
  for (const fname of fs.readdirSync(CARDS_DIR)) {
    if (fname.endsWith('.png')) {
      geoCardBuffers.set(fname, fs.readFileSync(path.join(CARDS_DIR, fname)));
    }
  }
} catch (err) {
  console.warn('⚠️ Could not preload Geo card PNGs:', err.message);
}

// Active Discord chat quiz sessions keyed by sessionId (auto-pruned after 2 hours)
const discordSessions = new Map();

// Clean display metadata for all 14 main trivia categories (never displays bank counts!)
const CAT_META = {};
for (const id of MAIN_CATEGORY_IDS) {
  const c = engine.categories[id];
  if (c) CAT_META[id] = { id: c.id, emoji: c.emoji, name: c.name, shortName: c.shortName, description: c.description, quizSize: c.quizSize };
}

// Persistent Clan (per-Discord-server) & Global Leaderboard for each of the 14 trivia categories
const LB_FILE = process.env.LEADERBOARD_FILE || path.join(__dirname, 'data', 'leaderboard-state.json');
let leaderboardEntries = [
  { key: 'seed:geo:global:PikaScout', userId: 'seed1', name: 'PikaScout', guildId: 'global', clanName: 'Global', category: 'geo', score: 15, total: 15, pts: 1950, totalPts: 1950, pct: 100, games: 1, source: 'discord', at: Date.now() - 3600000 },
  { key: 'seed:movies:global:CinemaVolt', userId: 'seed2', name: 'CinemaVolt', guildId: 'global', clanName: 'Global', category: 'movies', score: 9, total: 10, pts: 1300, totalPts: 1300, pct: 90, games: 1, source: 'discord', at: Date.now() - 2400000 },
  { key: 'seed:logos:global:LogoSpark', userId: 'seed3', name: 'LogoSpark', guildId: 'global', clanName: 'Global', category: 'logos', score: 8, total: 10, pts: 1100, totalPts: 1100, pct: 80, games: 1, source: 'web', at: Date.now() - 1800000 },
  { key: 'seed:food:global:ChefPika', userId: 'seed4', name: 'ChefPika', guildId: 'global', clanName: 'Global', category: 'food', score: 9, total: 10, pts: 1200, totalPts: 1200, pct: 90, games: 1, source: 'discord', at: Date.now() - 1200000 }
];

try {
  if (fs.existsSync(LB_FILE)) {
    const saved = JSON.parse(fs.readFileSync(LB_FILE, 'utf8'));
    if (Array.isArray(saved) && saved.length > 0) leaderboardEntries = saved;
  }
} catch (_) {}

function saveLeaderboard() {
  try {
    fs.mkdirSync(path.dirname(LB_FILE), { recursive: true });
    fs.writeFileSync(LB_FILE, JSON.stringify(leaderboardEntries));
  } catch (_) {}
}

function recordScore({ userId, name, guildId, clanName, category, score, total, pts, source }) {
  const cleanName = String(name || 'Pika Explorer').trim().slice(0, 24) || 'Pika Explorer';
  const cleanTotal = Math.max(1, Math.min(20, Number(total) || 10));
  const cleanScore = Math.max(0, Math.min(cleanTotal, Number(score) || 0));
  const cleanPts = Math.max(0, Math.min(8000, Number(pts) || 0));
  const cleanPct = Math.round((cleanScore / cleanTotal) * 100);
  const cleanCat = engine.categories[category]
    ? engine.categories[category].group
    : (CAT_META[category] ? category : 'geo');
  const cleanGuild = String(guildId || 'global').trim() || 'global';
  const cleanClanName = String(clanName || (cleanGuild === 'global' ? 'Global' : 'Clan')).trim().slice(0, 28);
  const cleanUser = String(userId || cleanName.toLowerCase()).trim();

  const key = `${cleanCat}:${cleanGuild}:${cleanUser}`;
  const existing = leaderboardEntries.find(e => e.key === key);
  if (existing) {
    existing.name = cleanName;
    if (cleanClanName && cleanClanName !== 'Clan') existing.clanName = cleanClanName;
    existing.games = (existing.games || 1) + 1;
    existing.totalPts = (existing.totalPts || existing.pts || 0) + cleanPts;
    if (cleanPts > existing.pts || (cleanPts === existing.pts && cleanPct > existing.pct)) {
      existing.score = cleanScore;
      existing.total = cleanTotal;
      existing.pts = cleanPts;
      existing.pct = cleanPct;
    }
    existing.at = Date.now();
  } else {
    leaderboardEntries.push({
      key,
      userId: cleanUser,
      name: cleanName,
      guildId: cleanGuild,
      clanName: cleanClanName,
      category: cleanCat,
      score: cleanScore,
      total: cleanTotal,
      pts: cleanPts,
      totalPts: cleanPts,
      pct: cleanPct,
      games: 1,
      source: source === 'discord' ? 'discord' : 'web',
      at: Date.now()
    });
  }

  if (leaderboardEntries.length > 1000) {
    leaderboardEntries.sort((a, b) => b.pts - a.pts || b.totalPts - a.totalPts);
    leaderboardEntries.length = 1000;
  }
  saveLeaderboard();
}

function queryLeaderboard({ scope, guildId, category, limit }) {
  const cleanScope = scope === 'clan' ? 'clan' : 'global';
  const cleanCat = (category && category !== 'all' && CAT_META[category]) ? category : null;
  const maxRows = Math.max(1, Math.min(25, Number(limit) || 10));

  let rows = leaderboardEntries.slice();
  if (cleanCat) rows = rows.filter(r => r.category === cleanCat);
  if (cleanScope === 'clan') {
    const targetGuild = String(guildId || '').trim();
    rows = targetGuild ? rows.filter(r => r.guildId === targetGuild) : [];
  }

  if (cleanScope === 'global') {
    const bestByPlayer = new Map();
    for (const r of rows) {
      const k = cleanCat ? `${r.userId}` : `${r.userId}:${r.category}`;
      const prev = bestByPlayer.get(k);
      if (!prev || r.pts > prev.pts || (r.pts === prev.pts && r.pct > prev.pct)) {
        bestByPlayer.set(k, r);
      }
    }
    rows = Array.from(bestByPlayer.values());
  }

  rows.sort((a, b) => b.pts - a.pts || b.pct - a.pct || (b.totalPts || 0) - (a.totalPts || 0));
  return rows.slice(0, maxRows);
}

const MODE_OPTION = {
  name: 'mode',
  description: 'Difficulty mix',
  type: 3, // STRING
  required: false,
  choices: [
    { name: 'Fresh Mix (No Repeats)', value: 'fresh' },
    { name: 'Starter Mix', value: 'easy' },
    { name: 'Pro Challenge', value: 'hard' }
  ]
};

// Map dedicated slash command names -> default category ID
const DIRECT_CMD_MAP = {
  pikamoviequiz:  'movies',
  pikafoodquiz:   'food',
  pikalogoquiz:   'logos',
  pikageoquiz:    'geo',
  pikaartquiz:    'art',
  pikamythquiz:   'greek_myth',
  pikaeuroquiz:   'euro_history',
  pikaww2quiz:    'ww2',
  pikausquiz:     'us_history',
  pikaindiaquiz:  'indian_history',
  pikaanimalquiz: 'animals',
  pikabirdquiz:   'birds',
  pikadinoquiz:   'dinosaurs',
  pikavocabquiz:  'english_vocab',
  pikagodsquiz:   'world_gods'
};

const SLASH_COMMANDS = [
  {
    name: 'pikatrivia',
    description: '⚡ Open the Pika TOON Trivia menu or launch any of our 15 trivia categories!',
    options: [
      {
        name: 'category',
        description: 'Pick a trivia category (or leave blank for the interactive menu!)',
        type: 3,
        required: false,
        choices: MAIN_CATEGORY_IDS.map(id => ({
          name: `${CAT_META[id].emoji} ${CAT_META[id].name}`,
          value: id
        }))
      },
      MODE_OPTION
    ]
  },
  {
    name: 'pikamoviequiz',
    description: '🎬 Play Movie Trivia (Actor, Actress, Iconic Scenes & Famous Dialogue)!',
    options: [
      {
        name: 'type',
        description: 'Pick All Mix or a specific Movie Trivia round',
        type: 3,
        required: false,
        choices: [
          { name: '🎬 All Mix (Actor, Actress, Scenes & Dialogue)', value: 'movies' },
          { name: '🎭 Guess the Actor', value: 'movies_actor' },
          { name: '🌟 Guess the Actress', value: 'movies_actress' },
          { name: '🎞️ Iconic Scenes', value: 'movies_scene' },
          { name: '💬 Famous Dialogue', value: 'movies_dialogue' }
        ]
      },
      MODE_OPTION
    ]
  },
  {
    name: 'pikafoodquiz',
    description: '🍜 Play Food Trivia (Identify Dish, Origin & Key Ingredient)!',
    options: [
      {
        name: 'type',
        description: 'Pick All Mix or a specific Food Trivia round',
        type: 3,
        required: false,
        choices: [
          { name: '🍜 All Mix (Dish, Origin & Key Ingredient)', value: 'food' },
          { name: '🍽️ Identify the Dish', value: 'food_identify' },
          { name: '🗺️ Where It Originated', value: 'food_origin' },
          { name: '🧂 Key Ingredient', value: 'food_ingredient' }
        ]
      },
      MODE_OPTION
    ]
  },
  {
    name: 'pikalogoquiz',
    description: '🏷️ Play Logo Trivia — identify famous brand logos!',
    options: [MODE_OPTION]
  },
  {
    name: 'pikageoquiz',
    description: '🌍 Play Geo Trivia (Capitals, Flags & Famous Landmarks)!',
    options: [MODE_OPTION]
  },
  {
    name: 'pikaartquiz',
    description: '🎨 Play Paintings & Sculptures Trivia (Work, Artist, Country & Museum)!',
    options: [
      {
        name: 'type',
        description: 'Pick All Mix or a specific Art Trivia round',
        type: 3,
        required: false,
        choices: [
          { name: '🎨 All Mix (Work, Artist, Country & Museum)', value: 'art' },
          { name: '🖼️ Identify the Work', value: 'art_identify' },
          { name: '🎨 Painter or Sculptor', value: 'art_artist' },
          { name: '🌍 Artist Country', value: 'art_country' },
          { name: '🏛️ Which Museum?', value: 'art_museum' }
        ]
      },
      MODE_OPTION
    ]
  },
  {
    name: 'pikamythquiz',
    description: '⚡ Play Greek Mythology Trivia (Gods, Heroes, Monsters & Legends)!',
    options: [MODE_OPTION]
  },
  {
    name: 'pikaeuroquiz',
    description: '🏰 Play European History Trivia!',
    options: [MODE_OPTION]
  },
  {
    name: 'pikaww2quiz',
    description: '🪖 Play Second World War Trivia!',
    options: [MODE_OPTION]
  },
  {
    name: 'pikausquiz',
    description: '🦅 Play US History Trivia!',
    options: [MODE_OPTION]
  },
  {
    name: 'pikaindiaquiz',
    description: '🕌 Play Indian History Trivia!',
    options: [MODE_OPTION]
  },
  {
    name: 'pikaanimalquiz',
    description: '🦁 Play Animals Trivia!',
    options: [MODE_OPTION]
  },
  {
    name: 'pikabirdquiz',
    description: '🦜 Play Birds Trivia!',
    options: [MODE_OPTION]
  },
  {
    name: 'pikadinoquiz',
    description: '🦖 Play Dinosaurs Trivia!',
    options: [MODE_OPTION]
  },
  {
    name: 'pikavocabquiz',
    description: '📖 Test your English Vocabulary!',
    options: [MODE_OPTION]
  },
  {
    name: 'pikagodsquiz',
    description: '🔱 Play World Gods & Mythology (Greek, Norse, Indian, Roman, Aztec & more)!',
    options: [MODE_OPTION]
  },
  {
    name: 'pikaleaderboard',
    description: '🏆 View Clan & Global leaderboards for every trivia category!',
    options: [
      {
        name: 'category',
        description: 'Pick a trivia category',
        type: 3,
        required: false,
        choices: [
          { name: '🏆 All Trivia', value: 'all' },
          ...MAIN_CATEGORY_IDS.map(id => ({
            name: `${CAT_META[id].emoji} ${CAT_META[id].name}`,
            value: id
          }))
        ]
      },
      {
        name: 'scope',
        description: 'Clan (this server) or Global leaderboard',
        type: 3,
        required: false,
        choices: [
          { name: '🏰 Clan Leaderboard (This Server)', value: 'clan' },
          { name: '🌐 Global Leaderboard', value: 'global' }
        ]
      }
    ]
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

async function editOriginalInteraction(interaction, msg, baseUrl) {
  const appId = (interaction && interaction.application_id) || DISCORD_CLIENT_ID;
  const token = interaction && interaction.token;
  if (!appId || !token) {
    console.error('❌ Missing application_id or interaction.token for deferred PATCH');
    return;
  }
  const url = `${DISCORD_API_BASE}/webhooks/${appId}/${token}/messages/@original`;

  try {
    let res;
    if (msg.attachment && msg.attachment.buffer) {
      const form = new FormData();
      form.append('payload_json', JSON.stringify(msg.data));
      const blob = new Blob([msg.attachment.buffer], { type: msg.attachment.contentType || 'image/png' });
      form.append('files[0]', blob, msg.attachment.filename);
      res = await fetch(url, { method: 'PATCH', body: form });
    } else {
      res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(msg.data)
      });
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error(`⚠️ Discord PATCH @original failed (${res.status}): ${errText}`);
      if (msg.attachment && msg.fallbackCardUrl) {
        const fallbackData = JSON.parse(JSON.stringify(msg.data));
        fallbackData.attachments = [];
        if (fallbackData.embeds && fallbackData.embeds[0]) {
          fallbackData.embeds[0].image = { url: `${baseUrl}${msg.fallbackCardUrl}` };
        }
        const retryRes = await fetch(url, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(fallbackData)
        });
        if (!retryRes.ok) {
          console.error(`❌ Discord fallback PATCH failed (${retryRes.status}):`, await retryRes.text().catch(() => ''));
        }
      }
    }
  } catch (err) {
    console.error('❌ editOriginalInteraction error:', err);
  }
}

function sendDiscordResponse(res, interaction, responseType, msg, baseUrl) {
  if (msg && msg.attachment && msg.attachment.buffer && interaction && interaction.token) {
    const deferType = responseType === 7 ? 6 : 5;
    sendJson(res, 200, { type: deferType });
    setImmediate(() => editOriginalInteraction(interaction, msg, baseUrl));
    return;
  }

  const data = Object.assign({}, msg && msg.data ? msg.data : msg);
  if (responseType === 4) {
    delete data.attachments;
  }
  sendJson(res, 200, { type: responseType, data });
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

function verifyDiscordSignature(rawBody, signatureHex, timestamp) {
  if (!DISCORD_PUBLIC_KEY || !signatureHex || !timestamp) return false;
  try {
    const pubBytes = Buffer.from(DISCORD_PUBLIC_KEY, 'hex');
    const sigBytes = Buffer.from(signatureHex, 'hex');
    if (pubBytes.length !== 32 || sigBytes.length !== 64) return false;
    const spkiPrefix = Buffer.from('302a300506032b6570032100', 'hex');
    const keyObj = crypto.createPublicKey({
      key: Buffer.concat([spkiPrefix, pubBytes]),
      format: 'der',
      type: 'spki'
    });
    const message = Buffer.concat([Buffer.from(String(timestamp), 'utf8'), rawBody]);
    return crypto.verify(null, message, keyObj, sigBytes);
  } catch (_) {
    return false;
  }
}

function getCardBufferForQuestion(q) {
  if (!q) return null;
  try {
    if (q.cat === 'geo') {
      if (q.flag) return geoCardBuffers.get(`flag-${q.flag}.png`) || null;
      if (q.pic) return geoCardBuffers.get(`pic-${q.pic}.png`) || null;
      return null;
    }
    return renderCardForQuestion(q);
  } catch (err) {
    console.error(`⚠️ Card render failed for ${q.id}:`, err.message);
    return null;
  }
}

function getCardUrlForQuestion(q) {
  if (!q) return null;
  if (q.cat === 'geo') {
    if (q.flag) return `/assets/cards/flag-${q.flag}.png`;
    if (q.pic) return `/assets/cards/pic-${q.pic}.png`;
    return null;
  }
  return `/api/card/${encodeURIComponent(q.id)}.png`;
}

function pruneSessions() {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [sid, sess] of discordSessions.entries()) {
    if (sess.updatedAt < cutoff) discordSessions.delete(sid);
  }
}

function createDiscordSession(userId, username, guildId, categoryId, mode) {
  pruneSessions();
  const sid = crypto.randomBytes(6).toString('hex');
  const dealt = engine.dealQuizForPlayer(userId, categoryId || 'movies', mode || 'fresh');
  const session = {
    id: sid,
    userId: String(userId || 'anon'),
    username: String(username || 'Pika Explorer'),
    guildId: String(guildId || 'global'),
    categoryId: dealt.category.id,
    category: dealt.category,
    mode: dealt.mode,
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

function buildCategoryHubMessage(baseUrl) {
  const mainCats = engine.getMainCategories();
  const selectOptions = mainCats.map(cat => ({
    label: `${cat.emoji} ${cat.name}`.slice(0, 100),
    value: cat.id,
    description: cat.description.slice(0, 100)
  }));

  const lines = mainCats.map(c => `${c.emoji} **${c.name}**`).join(' · ');

  return {
    embeds: [{
      author: { name: 'Pika TOON Trivia', icon_url: `${baseUrl}/assets/pika-icon.jpg` },
      title: '⚡ Choose Your Trivia Quiz!',
      description:
        `Pick any category from the dropdown below — fresh non-repeating questions every round!\n\n${lines}`,
      color: 0xF6C324,
      thumbnail: { url: `${baseUrl}/assets/pika-icon.jpg` },
      footer: { text: 'Use /pikaleaderboard anytime for Clan & Global rankings!' }
    }],
    attachments: [],
    components: [
      {
        type: 1,
        components: [{
          type: 3, // STRING SELECT (14 main categories)
          custom_id: 'pika:pick',
          placeholder: '🎯 Pick a Trivia Category...',
          options: selectOptions
        }]
      },
      {
        type: 1,
        components: [
          { type: 2, style: 1, label: '🎬 Movie Trivia', custom_id: 'pika:new:movies:fresh' },
          { type: 2, style: 4, label: '🍜 Food Trivia', custom_id: 'pika:new:food:fresh' },
          { type: 2, style: 3, label: '🏷️ Logo Trivia', custom_id: 'pika:new:logos:fresh' },
          { type: 2, style: 2, label: '🌍 Geo Trivia', custom_id: 'pika:new:geo:fresh' },
          { type: 2, style: 2, label: '🏆 Leaderboards', custom_id: 'pika:lb:clan:all' }
        ]
      }
    ]
  };
}

function buildQuestionMessage(session, baseUrl, revealedIdx) {
  const q = session.questions[session.idx];
  const totalQ = session.questions.length;
  const revealed = revealedIdx !== undefined && revealedIdx !== null;
  const roundLabel = q.roundLabel || `${session.category.emoji} ${session.category.name}`;
  const color = revealed
    ? (revealedIdx === q.ans ? 0x298A5B : 0xE94F37)
    : (session.category.color || 0x2579C2);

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
      name: `Pika TOON Trivia · ${roundLabel}`,
      icon_url: `${baseUrl}/assets/pika-icon.jpg`
    },
    title: `Question ${session.idx + 1} of ${totalQ}`,
    description: desc,
    color,
    thumbnail: { url: `${baseUrl}/assets/pika-icon.jpg` },
    footer: {
      text: `${session.category.shortName} · Player: ${session.username} · ⚡ ${session.pts} Pts · Streak: ${session.streak}×`
    }
  };

  let attachment = null;
  const fallbackCardUrl = getCardUrlForQuestion(q);
  const buf = getCardBufferForQuestion(q);
  if (buf && buf.length < 500000) {
    const uploadName = `pika-card-q${session.idx + 1}-${revealed ? 'rev' : 'ask'}.png`;
    embed.image = { url: `attachment://${uploadName}` };
    attachment = { filename: uploadName, contentType: 'image/png', buffer: buf };
  } else if (fallbackCardUrl) {
    embed.image = { url: `${baseUrl}${fallbackCardUrl}` };
  }

  const optButtons = q.opts.map((opt, i) => {
    let style = 2;
    if (revealed) {
      if (i === q.ans) style = 3;
      else if (i === revealedIdx) style = 4;
    } else {
      style = 1;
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
          label: session.idx + 1 < totalQ ? 'Next Question →' : '🏆 See My Pika Trophy!',
          custom_id: `pika:next:${session.id}:${session.idx}`
        },
        {
          type: 2,
          style: 2,
          label: '🎯 Switch Trivia',
          custom_id: 'pika:hub'
        },
        {
          type: 2,
          style: 5,
          label: '🌐 Web App',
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
  return { data, attachment, fallbackCardUrl };
}

function formatLeaderboardRows(rows, includeCatTag) {
  if (!rows || rows.length === 0) return null;
  return rows.map((r, i) => {
    const m = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `**#${i + 1}**`;
    const meta = CAT_META[r.category];
    const tag = includeCatTag && meta ? ` (${meta.emoji} ${meta.name})` : '';
    return `${m} **${r.name}**${tag} — ${r.score}/${r.total || 10} (${r.pct}%) · **${r.pts} ⚡**`;
  }).join('\n');
}

function buildResultMessage(session, baseUrl) {
  const totalQ = session.questions.length;
  const totalOk = session.questions.filter((q, i) => session.answers[i] === q.ans).length;
  const pct = Math.round((totalOk / totalQ) * 100);

  const rank = pct >= 85 ? '👑 Pika Trivia Master!'
    : pct >= 65 ? '⚡ Volt Champion!'
    : pct >= 45 ? '🧭 Thunder Challenger!'
    : '🌟 Pika Spark Explorer!';

  const groupStats = new Map();
  session.questions.forEach((q, i) => {
    const lbl = q.roundLabel || session.category.shortName;
    if (!groupStats.has(lbl)) groupStats.set(lbl, { ok: 0, total: 0, icons: '' });
    const g = groupStats.get(lbl);
    const hit = session.answers[i] === q.ans;
    g.total += 1;
    if (hit) g.ok += 1;
    g.icons += hit ? '🟩' : '🟥';
  });

  const fields = [];
  if (groupStats.size <= 4) {
    for (const [lbl, g] of groupStats.entries()) {
      fields.push({ name: `${lbl} (${g.ok}/${g.total})`, value: g.icons, inline: true });
    }
  } else {
    const grid = session.questions.map((q, i) => session.answers[i] === q.ans ? '🟩' : '🟥').join('');
    fields.push({ name: `${session.category.emoji} Round Summary`, value: grid, inline: false });
  }

  const catGroup = session.category.group;
  const meta = CAT_META[catGroup] || CAT_META.movies;

  const clanTop = queryLeaderboard({ scope: 'clan', guildId: session.guildId, category: catGroup, limit: 3 });
  const globalTop = queryLeaderboard({ scope: 'global', category: catGroup, limit: 3 });

  fields.push({
    name: `🏰 Clan Top 3 · ${meta.name}`,
    value: formatLeaderboardRows(clanTop, false) || 'First clan score on the board!',
    inline: false
  });
  fields.push({
    name: `🌐 Global Top 3 · ${meta.name}`,
    value: formatLeaderboardRows(globalTop, false) || 'First global score on the board!',
    inline: false
  });

  return {
    embeds: [{
      author: { name: `Pika TOON Trivia · ${session.category.name}`, icon_url: `${baseUrl}/assets/pika-icon.jpg` },
      title: `${rank} — ${totalOk}/${totalQ} (${pct}%)`,
      description: `Way to go, **${session.username}**! You earned **${session.pts} ⚡ Volt Points** (Best Streak: **${session.bestStreak}×**)!`,
      color: 0xF6C324,
      thumbnail: { url: `${baseUrl}/assets/pika-icon.jpg` },
      image: { url: `${baseUrl}/assets/pika-bg.jpg` },
      fields
    }],
    attachments: [],
    components: [{
      type: 1,
      components: [
        { type: 2, style: 1, label: `⚡ Play Again (${totalQ} Qs)`, custom_id: `pika:new:${session.categoryId}:${session.mode || 'fresh'}` },
        { type: 2, style: 3, label: '🏆 Leaderboards', custom_id: `pika:lb:clan:${catGroup}` },
        { type: 2, style: 2, label: '🎯 Switch Trivia', custom_id: 'pika:hub' }
      ]
    }]
  };
}

function buildLeaderboardMessage(baseUrl, scope, filterCat, guildId) {
  const cleanScope = scope === 'clan' ? 'clan' : 'global';
  const cleanCat = (filterCat && filterCat !== 'all' && CAT_META[filterCat]) ? filterCat : 'all';
  const rows = queryLeaderboard({
    scope: cleanScope,
    guildId,
    category: cleanCat === 'all' ? null : cleanCat,
    limit: 10
  });

  const scopeBadge = cleanScope === 'clan' ? '🏰 Clan Leaderboard' : '🌐 Global Leaderboard';
  const catLabel = cleanCat === 'all' ? 'All Trivia' : `${CAT_META[cleanCat].emoji} ${CAT_META[cleanCat].name}`;
  const formatted = formatLeaderboardRows(rows, cleanCat === 'all');

  const lbSelectOptions = [
    { label: '🏆 All Trivia', value: 'all', default: cleanCat === 'all' },
    ...MAIN_CATEGORY_IDS.map(id => ({
      label: `${CAT_META[id].emoji} ${CAT_META[id].name}`.slice(0, 100),
      value: id,
      default: cleanCat === id
    }))
  ];

  return {
    embeds: [{
      author: { name: `Pika TOON Trivia · ${scopeBadge}`, icon_url: `${baseUrl}/assets/pika-icon.jpg` },
      title: `🏆 ${scopeBadge} — ${catLabel}`,
      description: formatted || (cleanScope === 'clan'
        ? `No clan scores yet for **${catLabel}** — run \`/pikatrivia\` to set the #1 score in your server!`
        : `No global scores yet for **${catLabel}** — run \`/pikatrivia\` to claim #1!`),
      color: cleanScope === 'clan' ? 0x5865F2 : 0xF6C324,
      thumbnail: { url: `${baseUrl}/assets/pika-icon.jpg` },
      footer: { text: 'Toggle Clan vs Global or choose any trivia category below!' }
    }],
    attachments: [],
    components: [
      {
        type: 1,
        components: [
          { type: 2, style: cleanScope === 'clan' ? 1 : 2, label: '🏰 Clan', custom_id: `pika:lb:clan:${cleanCat}` },
          { type: 2, style: cleanScope === 'global' ? 1 : 2, label: '🌐 Global', custom_id: `pika:lb:global:${cleanCat}` },
          { type: 2, style: 3, label: '🎯 Play Trivia', custom_id: 'pika:hub' }
        ]
      },
      {
        type: 1,
        components: [{
          type: 3, // STRING SELECT covering All Trivia + all 14 categories
          custom_id: `pika:lbpick:${cleanScope}`,
          placeholder: '📊 Filter Leaderboard by Category...',
          options: lbSelectOptions
        }]
      }
    ]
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
    if (DISCORD_GUILD_ID) {
      const gRes = await fetch(`${DISCORD_API_BASE}/applications/${DISCORD_CLIENT_ID}/guilds/${DISCORD_GUILD_ID}/commands`, {
        method: 'PUT', headers, body: JSON.stringify(SLASH_COMMANDS)
      });
      console.log(gRes.ok ? `✅ Registered ${SLASH_COMMANDS.length} slash commands in guild ${DISCORD_GUILD_ID}` : `⚠️ Guild command registration status: ${gRes.status}`);
    }
    const res = await fetch(`${DISCORD_API_BASE}/applications/${DISCORD_CLIENT_ID}/commands`, {
      method: 'PUT', headers, body: JSON.stringify(SLASH_COMMANDS)
    });
    if (res.ok) {
      console.log(`✅ Registered ${SLASH_COMMANDS.length} global Discord slash commands!`);
    } else {
      console.error(`⚠️ Global command registration status: ${res.status}`, await res.text().catch(() => ''));
    }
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

  const cmdListHtml = SLASH_COMMANDS.map(c => `<p style="margin:6px 0;"><code>/${c.name}</code> — ${c.description}</p>`).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <title>Pika TOON Trivia — Discord Server Setup</title>
  <link rel="icon" type="image/jpeg" href="/assets/pika-icon.jpg"/>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#F2F8FD;color:#1E2B37;margin:0;padding:24px;}
    .box{max-width:740px;margin:0 auto;background:#FFFDF6;border:2px solid #DFD5BC;border-radius:24px;padding:28px;box-shadow:0 12px 30px rgba(26,43,66,0.1);}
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
        <h1 style="margin:0;font-size:24px;">⚡ Pika TOON Trivia — Discord Setup</h1>
        <p style="margin:4px 0 0;color:#4A5D6E;">14 Trivia Categories · Clan &amp; Global Leaderboards</p>
      </div>
    </div>

    <h3>1. Railway Environment Variables Status</h3>
    ${check(Boolean(DISCORD_CLIENT_ID), 'DISCORD_CLIENT_ID', 'Discord Portal → General Information → Application ID')}
    ${check(Boolean(DISCORD_PUBLIC_KEY), 'DISCORD_PUBLIC_KEY', 'Discord Portal → General Information → Public Key (required for slash commands)')}
    ${check(Boolean(DISCORD_BOT_TOKEN), 'DISCORD_BOT_TOKEN', 'Discord Portal → Bot → Token (auto-registers all Pika TOON Trivia slash commands)')}
    ${check(Boolean(DISCORD_CLIENT_SECRET), 'DISCORD_CLIENT_SECRET', 'Discord Portal → OAuth2 → Client Secret (for embedded Discord Activity login)')}
    ${check(Boolean(DISCORD_GUILD_ID), 'DISCORD_GUILD_ID (Optional)', 'Your Server ID for instant slash-command updates')}

    <h3>2. Paste These URLs into Discord Developer Portal</h3>
    <p><strong>Interactions Endpoint URL</strong> (<em>General Information</em>):<br/><code>${baseUrl}/api/interactions</code></p>
    <p><strong>Activity URL Mapping</strong> (<em>Activities → URL Mappings → Prefix /</em>):<br/><code>${domainOnly}</code></p>

    <h3>3. Slash Commands Available (${SLASH_COMMANDS.length})</h3>
    ${cmdListHtml}

    ${inviteUrl
      ? `<a class="btn btn-discord" href="${inviteUrl}" target="_blank" rel="noopener">➕ Add Pika TOON Trivia to Server</a>`
      : `<p style="color:#BA321D;font-weight:700;">Add <code>DISCORD_CLIENT_ID</code> in Railway Variables, then refresh this page for your 1-click Invite button!</p>`}
    <a class="btn btn-gold" href="/">🎮 Play Pika TOON Trivia Now</a>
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
      app: 'Pika TOON Trivia',
      categories: MAIN_CATEGORY_IDS.length,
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
      appName: 'Pika TOON Trivia',
      discordClientId: DISCORD_CLIENT_ID || null,
      discordConfigured: Boolean(DISCORD_CLIENT_ID && DISCORD_CLIENT_SECRET)
    });
    return;
  }

  // Multi-Category Trivia Catalog API (clean metadata — never exposes bank counts)
  if (pathname === '/api/catalog' && req.method === 'GET') {
    const categories = engine.getMainCategories().map(cat => ({
      id: cat.id,
      group: cat.group,
      emoji: cat.emoji,
      name: cat.name,
      shortName: cat.shortName,
      description: cat.description,
      quizSize: cat.quizSize
    }));
    sendJson(res, 200, { categories });
    return;
  }

  // Deal Fresh Non-Repeating Quiz Hand for Web App / Discord Activity
  if (pathname === '/api/quiz/deal' && req.method === 'POST') {
    try {
      const raw = await readBody(req);
      const body = JSON.parse(raw.toString('utf8') || '{}');
      const dealt = engine.dealQuizForPlayer(body.playerId || 'web-guest', body.category || 'movies', body.mode || 'fresh');
      const clientQuestions = dealt.questions.map(q => ({
        id: q.id,
        cat: q.cat,
        sub: q.sub,
        roundLabel: q.roundLabel,
        lvl: q.lvl || 1,
        q: q.q,
        opts: q.opts,
        ans: q.ans,
        exp: q.exp,
        cardUrl: getCardUrlForQuestion(q)
      }));
      sendJson(res, 200, {
        category: {
          id: dealt.category.id,
          group: dealt.category.group,
          emoji: dealt.category.emoji,
          name: dealt.category.name,
          shortName: dealt.category.shortName,
          quizSize: dealt.questions.length
        },
        mode: dealt.mode,
        questions: clientQuestions
      });
    } catch (err) {
      sendJson(res, 400, { error: 'Could not deal quiz: ' + err.message });
    }
    return;
  }

  // Dynamic On-The-Fly PNG Card Endpoint (/api/card/<questionId>.png)
  if (pathname.startsWith('/api/card/') && (req.method === 'GET' || req.method === 'HEAD')) {
    const rawId = decodeURIComponent(path.basename(pathname)).replace(/\.png$/i, '');
    const q = engine.getQuestionById(rawId);
    const buf = getCardBufferForQuestion(q);
    if (!buf) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Card not found');
      return;
    }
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

  // Discord Interactions Webhook (/api/interactions)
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
      const guildId = interaction.guild_id || 'dm';

      // Type 1: Discord PING
      if (interaction.type === 1) {
        sendJson(res, 200, { type: 1 });
        return;
      }

      // Type 2: Slash Commands (all 16 commands!)
      if (interaction.type === 2) {
        const cmdName = interaction.data && interaction.data.name;
        const opts = (interaction.data && interaction.data.options) || [];
        const optVal = (name) => {
          const found = opts.find(o => o.name === name);
          return found ? found.value : null;
        };
        console.log(`⚡ Discord slash /${cmdName} by ${username} (guild=${guildId})`);

        if (cmdName === 'pikaleaderboard') {
          const scope = optVal('scope') || (interaction.guild_id ? 'clan' : 'global');
          const cat = optVal('category') || 'all';
          sendDiscordResponse(res, interaction, 4, { data: buildLeaderboardMessage(baseUrl, scope, cat, guildId), attachment: null }, baseUrl);
          return;
        }

        const mode = optVal('mode') || 'fresh';

        if (DIRECT_CMD_MAP[cmdName]) {
          const catId = optVal('type') || DIRECT_CMD_MAP[cmdName];
          const session = createDiscordSession(userObj.id, username, guildId, catId, mode);
          const msg = buildQuestionMessage(session, baseUrl, null);
          sendDiscordResponse(res, interaction, 4, msg, baseUrl);
          return;
        }

        // /pikatrivia
        const catChoice = optVal('category');
        if (!catChoice) {
          sendDiscordResponse(res, interaction, 4, { data: buildCategoryHubMessage(baseUrl), attachment: null }, baseUrl);
          return;
        }
        const session = createDiscordSession(userObj.id, username, guildId, catChoice, mode);
        const msg = buildQuestionMessage(session, baseUrl, null);
        sendDiscordResponse(res, interaction, 4, msg, baseUrl);
        return;
      }

      // Type 3: Message Components (Select Menus, Buttons, Leaderboard Filters)
      if (interaction.type === 3) {
        const cid = (interaction.data && interaction.data.custom_id) || '';
        const parts = cid.split(':');

        if (cid === 'pika:hub') {
          sendDiscordResponse(res, interaction, 7, { data: buildCategoryHubMessage(baseUrl), attachment: null }, baseUrl);
          return;
        }

        // Leaderboard Scope Button: pika:lb:<scope>:<cat>
        if (parts[0] === 'pika' && parts[1] === 'lb') {
          const scope = parts[2] || 'clan';
          const cat = parts[3] || 'all';
          sendDiscordResponse(res, interaction, 7, { data: buildLeaderboardMessage(baseUrl, scope, cat, guildId), attachment: null }, baseUrl);
          return;
        }

        // Leaderboard Category Select Menu: pika:lbpick:<scope>
        if (parts[0] === 'pika' && parts[1] === 'lbpick') {
          const scope = parts[2] || 'clan';
          const pickedCat = (interaction.data && interaction.data.values && interaction.data.values[0]) || 'all';
          sendDiscordResponse(res, interaction, 7, { data: buildLeaderboardMessage(baseUrl, scope, pickedCat, guildId), attachment: null }, baseUrl);
          return;
        }

        // Trivia Category Select Menu pick
        if (cid === 'pika:pick') {
          const pickedCat = (interaction.data && interaction.data.values && interaction.data.values[0]) || 'movies';
          const session = createDiscordSession(userObj.id, username, guildId, pickedCat, 'fresh');
          const msg = buildQuestionMessage(session, baseUrl, null);
          sendDiscordResponse(res, interaction, 7, msg, baseUrl);
          return;
        }

        // Start new quiz in category
        if (parts[0] === 'pika' && parts[1] === 'new') {
          const isLegacy = parts.length === 3 && ['fresh', 'easy', 'hard'].includes(parts[2]);
          const catId = isLegacy ? 'geo' : (parts[2] || 'movies');
          const mode = isLegacy ? parts[2] : (parts[3] || 'fresh');
          const session = createDiscordSession(userObj.id, username, guildId, catId, mode);
          const msg = buildQuestionMessage(session, baseUrl, null);
          sendDiscordResponse(res, interaction, 7, msg, baseUrl);
          return;
        }

        if (parts[0] === 'pika' && parts[1] === 'ans') {
          const [, , sid, qIdxStr, optIdxStr] = parts;
          const session = discordSessions.get(sid);
          const qIdx = Number(qIdxStr);
          const optIdx = Number(optIdxStr);
          if (!session) {
            sendJson(res, 200, { type: 4, data: { flags: 64, content: '⚡ That quiz session expired! Run `/pikatrivia` to start a fresh game!' } });
            return;
          }
          if (userObj.id && session.userId !== String(userObj.id)) {
            sendJson(res, 200, { type: 4, data: { flags: 64, content: `⚡ This quiz belongs to **${session.username}**! Type \`/pikatrivia\` to start your own game!` } });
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
          sendDiscordResponse(res, interaction, 7, msg, baseUrl);
          return;
        }

        if (parts[0] === 'pika' && parts[1] === 'next') {
          const [, , sid] = parts;
          const session = discordSessions.get(sid);
          if (!session) {
            sendJson(res, 200, { type: 4, data: { flags: 64, content: '⚡ Session expired! Run `/pikatrivia` to start a new game!' } });
            return;
          }
          if (userObj.id && session.userId !== String(userObj.id)) {
            sendJson(res, 200, { type: 4, data: { flags: 64, content: `⚡ Only **${session.username}** can advance this quiz — run \`/pikatrivia\` to play your own!` } });
            return;
          }
          if (session.idx + 1 < session.questions.length) {
            session.idx += 1;
            session.updatedAt = Date.now();
            const msg = buildQuestionMessage(session, baseUrl, null);
            sendDiscordResponse(res, interaction, 7, msg, baseUrl);
          } else {
            if (!session.finished) {
              session.finished = true;
              const totalOk = session.questions.filter((q, i) => session.answers[i] === q.ans).length;
              recordScore({
                userId: session.userId,
                name: session.username,
                guildId: session.guildId,
                category: session.categoryId,
                score: totalOk,
                total: session.questions.length,
                pts: session.pts,
                source: 'discord'
              });
            }
            sendDiscordResponse(res, interaction, 7, { data: buildResultMessage(session, baseUrl), attachment: null }, baseUrl);
          }
          return;
        }
      }

      sendJson(res, 200, { type: 1 });
    } catch (err) {
      console.error('❌ /api/interactions error:', err);
      sendJson(res, 200, { type: 4, data: { flags: 64, content: '⚠️ Pika hit a quick spark — please try that command again!' } });
    }
    return;
  }

  // Clan & Global Leaderboard API (/api/scores?scope=clan|global&guildId=...&category=<cat>|all)
  if (pathname === '/api/scores' && req.method === 'GET') {
    const scope = urlObj.searchParams.get('scope') || 'global';
    const guildId = urlObj.searchParams.get('guildId') || '';
    const category = urlObj.searchParams.get('category') || 'all';
    const scores = queryLeaderboard({ scope, guildId, category, limit: 10 });
    sendJson(res, 200, { scope, category, scores });
    return;
  }

  if (pathname === '/api/scores' && req.method === 'POST') {
    try {
      const raw = await readBody(req);
      const payload = JSON.parse(raw.toString('utf8') || '{}');
      recordScore({
        userId: payload.userId || payload.playerId || payload.name,
        name: payload.name,
        guildId: payload.guildId || payload.clan || 'global',
        clanName: payload.clanName || payload.clan || 'Global',
        category: payload.category || 'geo',
        score: payload.score,
        total: payload.total || 10,
        pts: payload.pts,
        source: payload.source || 'web'
      });
      const scope = payload.scope || (payload.guildId ? 'clan' : 'global');
      const scores = queryLeaderboard({
        scope,
        guildId: payload.guildId || payload.clan || '',
        category: payload.category || 'all',
        limit: 10
      });
      sendJson(res, 201, { ok: true, scores });
    } catch (_) {
      sendJson(res, 400, { error: 'Invalid score payload' });
    }
    return;
  }

  // Fast RAM-backed serving for pre-rendered Geo flag & landmark PNG cards (GET & HEAD)
  if (pathname.startsWith('/assets/cards/') && (req.method === 'GET' || req.method === 'HEAD')) {
    const cardName = path.basename(pathname);
    const buf = geoCardBuffers.get(cardName);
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
  console.log(`⚡ Pika TOON Trivia running on http://0.0.0.0:${PORT} (${MAIN_CATEGORY_IDS.length} trivia categories)`);
  registerDiscordCommands();
});
