'use strict';

const fs = require('fs');
const path = require('path');
const { Resvg } = require('@resvg/resvg-js');
const si = require('simple-icons');

const FONTS_DIR = path.join(__dirname, 'fonts');
const FONT_FILES = [
  path.join(FONTS_DIR, 'DejaVuSans.ttf'),
  path.join(FONTS_DIR, 'DejaVuSans-Bold.ttf')
].filter(f => fs.existsSync(f));

const RESVG_FONT_OPTS = FONT_FILES.length > 0
  ? { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: 'DejaVu Sans' }
  : { loadSystemFonts: true, defaultFontFamily: 'sans-serif' };

// Simple bounded LRU cache for dynamically rendered PNG cards (keeps RAM under ~6 MB)
const pngCache = new Map();
const MAX_CACHE = 450;

function cacheGet(key) {
  if (!pngCache.has(key)) return null;
  const val = pngCache.get(key);
  pngCache.delete(key);
  pngCache.set(key, val);
  return val;
}

function cacheSet(key, buf) {
  if (pngCache.size >= MAX_CACHE) {
    const oldest = pngCache.keys().next().value;
    pngCache.delete(oldest);
  }
  pngCache.set(key, buf);
}

function escXml(str) {
  return String(str || '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .trim();
}

function wrapText(text, maxChars, maxLines) {
  const clean = String(text || '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length + 2) {
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, Math.max(4, maxChars - 3)) + '...';
  }
  return lines;
}

function hexLuminance(hex) {
  const h = String(hex || '3B82F6').replace(/^#/, '').padEnd(6, '0');
  const r = parseInt(h.slice(0, 2), 16) || 0;
  const g = parseInt(h.slice(2, 4), 16) || 0;
  const b = parseInt(h.slice(4, 6), 16) || 0;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function renderSvgToPng(svg, width) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: RESVG_FONT_OPTS
  });
  return Buffer.from(resvg.render().asPng());
}

function renderLogoCardPng(q) {
  const cacheKey = `logo:${q.id}`;
  const hit = cacheGet(cacheKey);
  if (hit) return hit;

  const icon = si[q.siKey];
  if (!icon || !icon.path) return null;

  const hex = (q.hex || icon.hex || '3B82F6').replace(/^#/, '');
  const lum = hexLuminance(hex);
  // Ensure crisp contrast: bright logos sit on a deep navy stage; dark/mid logos sit on a pure white stage
  const useDarkStage = lum > 0.72;
  const stageFill = useDarkStage ? '#0F172A' : '#FFFFFF';
  const stageStroke = useDarkStage ? '#334155' : '#E2E8F0';
  const logoFill = `#${hex}`;
  const glowColor = lum < 0.15 ? '#F6C324' : `#${hex}`;
  const industryLabel = escXml((q.sub || 'GLOBAL BRAND').toUpperCase());

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="280" viewBox="0 0 520 280">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0B1226"/>
        <stop offset="100%" stop-color="#1E1B4B"/>
      </linearGradient>
      <radialGradient id="halo" cx="50%" cy="48%" r="45%">
        <stop offset="0%" stop-color="${glowColor}" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="${glowColor}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="520" height="280" rx="20" fill="url(#bg)"/>
    <rect width="520" height="280" rx="20" fill="url(#halo)"/>
    <rect x="10" y="10" width="500" height="260" rx="14" fill="none" stroke="#F6C324" stroke-opacity="0.28" stroke-width="1.5"/>

    <text x="260" y="34" text-anchor="middle" font-family="DejaVu Sans" font-weight="700" font-size="12" fill="#FDE047" letter-spacing="2">PIKA TOON TRIVIA  ·  IDENTIFY THE LOGO</text>

    <rect x="176" y="54" width="168" height="156" rx="28" fill="${stageFill}" stroke="${stageStroke}" stroke-width="3"/>
    <g transform="translate(206, 78) scale(4.5)">
      <path fill="${logoFill}" d="${icon.path}"/>
    </g>

    <rect x="145" y="226" width="230" height="30" rx="15" fill="#1E293B" stroke="#F6C324" stroke-opacity="0.45" stroke-width="1.2"/>
    <text x="260" y="245" text-anchor="middle" font-family="DejaVu Sans" font-weight="700" font-size="11.5" fill="#F8FAFC" letter-spacing="1.2">${industryLabel}</text>
  </svg>`;

  const buf = renderSvgToPng(svg, 520);
  cacheSet(cacheKey, buf);
  return buf;
}

function renderMovieCardPng(q) {
  const cacheKey = `movie:${q.id}`;
  const hit = cacheGet(cacheKey);
  if (hit) return hit;

  const subMeta = {
    actor: { label: 'GUESS THE ACTOR', accent: '#F59E0B', bg1: '#1A1025', bg2: '#31103B' },
    actress: { label: 'GUESS THE ACTRESS', accent: '#EC4899', bg1: '#230E24', bg2: '#4A1238' },
    scene: { label: 'ICONIC MOVIE SCENE', accent: '#38BDF8', bg1: '#0A192F', bg2: '#172554' },
    dialogue: { label: 'FAMOUS MOVIE DIALOGUE', accent: '#A78BFA', bg1: '#15102E', bg2: '#2E1065' }
  }[q.sub] || { label: 'POST-1980 CINEMA', accent: '#F6C324', bg1: '#0F172A', bg2: '#1E293B' };

  // Filmstrip sprockets top & bottom
  let sprockets = '';
  for (let x = 20; x <= 500; x += 28) {
    sprockets += `<rect x="${x}" y="12" width="16" height="10" rx="2.5" fill="#FFFFFF" fill-opacity="0.16"/>`;
    sprockets += `<rect x="${x}" y="248" width="16" height="10" rx="2.5" fill="#FFFFFF" fill-opacity="0.16"/>`;
  }

  // Left vector emblem tailored to sub-category
  let emblem = '';
  if (q.sub === 'dialogue') {
    emblem = `
      <circle cx="88" cy="136" r="50" fill="${subMeta.accent}" fill-opacity="0.18" stroke="${subMeta.accent}" stroke-width="2.5"/>
      <path d="M58 118 h60 a10 10 0 0 1 10 10 v28 a10 10 0 0 1 -10 10 h-32 l-16 14 v-14 h-12 a10 10 0 0 1 -10 -10 v-28 a10 10 0 0 1 10 -10 z" fill="${subMeta.accent}"/>
      <circle cx="74" cy="142" r="4.5" fill="#0F172A"/>
      <circle cx="88" cy="142" r="4.5" fill="#0F172A"/>
      <circle cx="102" cy="142" r="4.5" fill="#0F172A"/>`;
  } else if (q.sub === 'scene') {
    emblem = `
      <circle cx="88" cy="136" r="50" fill="${subMeta.accent}" fill-opacity="0.18" stroke="${subMeta.accent}" stroke-width="2.5"/>
      <rect x="56" y="114" width="64" height="46" rx="6" fill="#F8FAFC"/>
      <rect x="56" y="114" width="64" height="14" rx="4" fill="${subMeta.accent}"/>
      <path d="M64 114 l8 14 M80 114 l8 14 M96 114 l8 14 M110 114 l6 11" stroke="#0F172A" stroke-width="3"/>
      <polygon points="82,135 82,153 98,144" fill="#0F172A"/>`;
  } else {
    emblem = `
      <circle cx="88" cy="136" r="50" fill="${subMeta.accent}" fill-opacity="0.18" stroke="${subMeta.accent}" stroke-width="2.5"/>
      <polygon points="88,96 98,122 126,124 104,141 111,168 88,153 65,168 72,141 50,124 78,122" fill="${subMeta.accent}"/>
      <circle cx="88" cy="136" r="10" fill="#0F172A"/>`;
  }

  const titleLines = wrapText(q.cardTitle || 'Post-1980 Movie Trivia', 26, 2);
  const maxSubLines = titleLines.length >= 2 ? 2 : 3;
  const subLines = wrapText(q.cardSub || `${q.genre || 'Cinema'} · ${q.year || 'Post-1980'}`, 34, maxSubLines);
  const badgeText = escXml(`${(q.genre || 'CINEMA').toUpperCase()}  ·  ${q.year || 'POST-1980'}`);

  const titleSvg = titleLines.map((ln, i) =>
    `<text x="162" y="${102 + i * 26}" font-family="DejaVu Sans" font-weight="700" font-size="21" fill="#FFFFFF">${escXml(ln)}</text>`
  ).join('');

  const subStartY = 102 + titleLines.length * 26 + 8;
  const subSvg = subLines.map((ln, i) =>
    `<text x="162" y="${subStartY + i * 20}" font-family="DejaVu Sans" font-size="14" fill="#CBD5E1">${escXml(ln)}</text>`
  ).join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="270" viewBox="0 0 540 270">
    <defs>
      <linearGradient id="mbg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${subMeta.bg1}"/>
        <stop offset="100%" stop-color="${subMeta.bg2}"/>
      </linearGradient>
    </defs>
    <rect width="540" height="270" rx="18" fill="url(#mbg)"/>
    <rect x="0" y="0" width="540" height="32" fill="#000000" fill-opacity="0.38"/>
    <rect x="0" y="238" width="540" height="32" fill="#000000" fill-opacity="0.38"/>
    ${sprockets}

    ${emblem}

    <rect x="162" y="44" width="340" height="24" rx="12" fill="${subMeta.accent}" fill-opacity="0.22" stroke="${subMeta.accent}" stroke-width="1"/>
    <text x="176" y="60" font-family="DejaVu Sans" font-weight="700" font-size="11" fill="${subMeta.accent}" letter-spacing="1.2">POST-1980  ·  ${subMeta.label}</text>

    ${titleSvg}
    ${subSvg}

    <rect x="162" y="202" width="236" height="25" rx="12.5" fill="#0F172A" fill-opacity="0.72" stroke="#FFFFFF" stroke-opacity="0.2"/>
    <text x="176" y="219" font-family="DejaVu Sans" font-weight="700" font-size="11.5" fill="#FDE047" letter-spacing="1">${badgeText}</text>
  </svg>`;

  const buf = renderSvgToPng(svg, 540);
  cacheSet(cacheKey, buf);
  return buf;
}

function foodDishIconSvg(dishType, accent) {
  const c = accent || '#F59E0B';
  switch (dishType) {
    case 'noodle':
    case 'soup':
    case 'stew':
    case 'rice':
      return `
        <path d="M50 132 h76 a36 34 0 0 1 -76 0 z" fill="#F8FAFC"/>
        <rect x="66" y="164" width="44" height="7" rx="3.5" fill="#CBD5E1"/>
        <path d="M54 130 q34 -18 68 0 z" fill="${c}"/>
        <path d="M72 104 q4 -10 0 -18 M88 100 q4 -10 0 -18 M104 104 q4 -10 0 -18" stroke="#FDE047" stroke-width="3" fill="none" stroke-linecap="round"/>
        <line x1="94" y1="126" x2="128" y2="96" stroke="#F59E0B" stroke-width="3.5" stroke-linecap="round"/>
        <line x1="100" y1="128" x2="132" y2="106" stroke="#F59E0B" stroke-width="3.5" stroke-linecap="round"/>`;
    case 'pastry':
    case 'dessert':
      return `
        <rect x="56" y="128" width="64" height="36" rx="6" fill="#FEF3C7"/>
        <rect x="56" y="124" width="64" height="14" rx="5" fill="${c}"/>
        <rect x="56" y="144" width="64" height="6" fill="${c}" fill-opacity="0.5"/>
        <circle cx="88" cy="112" r="10" fill="#EF4444"/>
        <path d="M88 102 q6 -10 14 -8" stroke="#22C55E" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'drink':
      return `
        <path d="M62 110 h52 l-7 54 h-38 z" fill="#F8FAFC"/>
        <path d="M66 122 h44 l-5 36 h-34 z" fill="${c}"/>
        <path d="M114 118 h10 a10 12 0 0 1 0 24 h-12" fill="none" stroke="#F8FAFC" stroke-width="5"/>
        <path d="M76 98 q4 -8 0 -14 M92 96 q4 -8 0 -14" stroke="#FDE047" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'seafood':
      return `
        <ellipse cx="86" cy="136" rx="34" ry="18" fill="${c}"/>
        <polygon points="116,136 132,120 132,152" fill="${c}"/>
        <circle cx="68" cy="132" r="4" fill="#0F172A"/>
        <path d="M52 162 q12 -6 24 0 t24 0 t24 0" stroke="#38BDF8" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    case 'cheese':
      return `
        <polygon points="50,158 126,158 126,116 50,136" fill="#FACC15"/>
        <polygon points="50,136 126,116 98,104" fill="#FEF08A"/>
        <circle cx="80" cy="144" r="6" fill="#CA8A04"/>
        <circle cx="106" cy="136" r="7" fill="#CA8A04"/>
        <circle cx="96" cy="150" r="4" fill="#CA8A04"/>`;
    case 'bread':
    case 'street':
    case 'dumpling':
      return `
        <path d="M50 146 a38 30 0 0 1 76 0 z" fill="${c}"/>
        <rect x="48" y="146" width="80" height="12" rx="6" fill="#FEF3C7"/>
        <path d="M68 124 l6 12 M86 120 l4 14 M104 124 l-4 12" stroke="#FEF3C7" stroke-width="3" stroke-linecap="round"/>`;
    default:
      return `
        <circle cx="88" cy="136" r="38" fill="#F8FAFC"/>
        <circle cx="88" cy="136" r="28" fill="${c}" fill-opacity="0.88"/>
        <circle cx="78" cy="128" r="7" fill="#FEF08A"/>
        <circle cx="98" cy="140" r="6" fill="#22C55E"/>
        <circle cx="84" cy="146" r="5" fill="#F97316"/>`;
  }
}

function renderFoodCardPng(q) {
  const cacheKey = `food:${q.id}`;
  const hit = cacheGet(cacheKey);
  if (hit) return hit;

  const accent = q.accent || '#F97316';
  const subLabel = {
    identify: 'IDENTIFY THE DISH',
    origin: 'COUNTRY OF ORIGIN',
    ingredient: 'KEY INGREDIENT'
  }[q.sub] || 'WORLD FOOD TRIVIA';

  const titleLines = wrapText(q.cardTitle || 'World Dish Challenge', 24, 2);
  const subLines = wrapText(q.cardSub || 'Taste the globe with Pika TOON!', 34, 3);
  const dishBadge = escXml(`CATEGORY: ${(q.dishType || 'CUISINE').toUpperCase()}`);

  const titleSvg = titleLines.map((ln, i) =>
    `<text x="164" y="${108 + i * 28}" font-family="DejaVu Sans" font-weight="700" font-size="22" fill="#FFFFFF">${escXml(ln)}</text>`
  ).join('');

  const subStartY = 108 + titleLines.length * 28 + 10;
  const subSvg = subLines.map((ln, i) =>
    `<text x="164" y="${subStartY + i * 21}" font-family="DejaVu Sans" font-size="14.5" fill="#FED7AA">${escXml(ln)}</text>`
  ).join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="270" viewBox="0 0 540 270">
    <defs>
      <linearGradient id="fbg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#27140B"/>
        <stop offset="100%" stop-color="#431407"/>
      </linearGradient>
      <radialGradient id="fglow" cx="18%" cy="50%" r="40%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="540" height="270" rx="18" fill="url(#fbg)"/>
    <rect width="540" height="270" rx="18" fill="url(#fglow)"/>
    <rect x="10" y="10" width="520" height="250" rx="13" fill="none" stroke="${accent}" stroke-opacity="0.4" stroke-width="1.5"/>

    <circle cx="88" cy="136" r="54" fill="#1C1917" stroke="${accent}" stroke-width="2.5"/>
    ${foodDishIconSvg(q.dishType, accent)}

    <rect x="164" y="42" width="268" height="25" rx="12.5" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="1"/>
    <text x="178" y="59" font-family="DejaVu Sans" font-weight="700" font-size="11" fill="#FDE047" letter-spacing="1.2">FOOD TRIVIA  ·  ${subLabel}</text>

    ${titleSvg}
    ${subSvg}

    <rect x="164" y="206" width="210" height="26" rx="13" fill="#1C1917" fill-opacity="0.82" stroke="#FDBA74" stroke-opacity="0.35"/>
    <text x="178" y="223" font-family="DejaVu Sans" font-weight="700" font-size="11" fill="#FDBA74" letter-spacing="1">${dishBadge}</text>
  </svg>`;

  const buf = renderSvgToPng(svg, 540);
  cacheSet(cacheKey, buf);
  return buf;
}

const THEMED_STYLES = {
  art:            { header: 'PAINTINGS & SCULPTURES', accent: '#F59E0B', bg1: '#1F1612', bg2: '#3B2314', subColor: '#FDE68A' },
  greek_myth:     { header: 'GREEK MYTHOLOGY',        accent: '#38BDF8', bg1: '#0C1E35', bg2: '#1E3A5F', subColor: '#BAE6FD' },
  euro_history:   { header: 'EUROPEAN HISTORY',       accent: '#C084FC', bg1: '#1E102B', bg2: '#3B185F', subColor: '#E9D5FF' },
  ww2:            { header: 'SECOND WORLD WAR',       accent: '#A3E635', bg1: '#151D17', bg2: '#27382B', subColor: '#D9F99D' },
  us_history:     { header: 'US HISTORY',             accent: '#F87171', bg1: '#111B33', bg2: '#2B1D3D', subColor: '#FECACA' },
  indian_history: { header: 'INDIAN HISTORY',         accent: '#FB923C', bg1: '#2A1409', bg2: '#4A1F0D', subColor: '#FED7AA' },
  animals:        { header: 'ANIMALS TRIVIA',         accent: '#34D399', bg1: '#0B221A', bg2: '#134031', subColor: '#A7F3D0' },
  birds:          { header: 'BIRDS TRIVIA',           accent: '#22D3EE', bg1: '#0A1E2E', bg2: '#133C55', subColor: '#A5F3FC' },
  dinosaurs:      { header: 'DINOSAURS TRIVIA',       accent: '#FBBF24', bg1: '#23170B', bg2: '#3F2811', subColor: '#FDE68A' },
  english_vocab:  { header: 'ENGLISH VOCABULARY',     accent: '#60A5FA', bg1: '#0E172A', bg2: '#1E294B', subColor: '#BFDBFE' },
  world_gods:     { header: 'WORLD GODS & MYTHS',     accent: '#FACC15', bg1: '#1E1136', bg2: '#3B1C63', subColor: '#FEF08A' }
};

function themedEmblemSvg(cat, accent) {
  switch (cat) {
    case 'art':
      return `
        <rect x="52" y="102" width="72" height="66" rx="6" fill="#78350F" stroke="${accent}" stroke-width="3.5"/>
        <rect x="60" y="110" width="56" height="50" rx="3" fill="#FEF3C7"/>
        <circle cx="76" cy="126" r="7" fill="#F59E0B"/>
        <polygon points="62,158 82,132 98,158" fill="#0EA5E9"/>
        <polygon points="84,158 100,138 114,158" fill="#10B981"/>`;
    case 'greek_myth':
      return `
        <polygon points="50,116 88,96 126,116" fill="${accent}"/>
        <rect x="54" y="116" width="68" height="6" fill="#E0F2FE"/>
        <rect x="60" y="122" width="9" height="36" fill="#F8FAFC"/>
        <rect x="76" y="122" width="9" height="36" fill="#F8FAFC"/>
        <rect x="92" y="122" width="9" height="36" fill="#F8FAFC"/>
        <rect x="108" y="122" width="9" height="36" fill="#F8FAFC"/>
        <rect x="52" y="158" width="72" height="8" rx="2" fill="#E0F2FE"/>`;
    case 'euro_history':
      return `
        <path d="M54 152 l6 -34 l16 14 l12 -24 l12 24 l16 -14 l6 34 z" fill="${accent}"/>
        <rect x="54" y="154" width="68" height="10" rx="4" fill="#FDE047"/>
        <circle cx="88" cy="105" r="4" fill="#FDE047"/>
        <circle cx="60" cy="115" r="3.5" fill="#FDE047"/>
        <circle cx="116" cy="115" r="3.5" fill="#FDE047"/>`;
    case 'ww2':
      return `
        <circle cx="88" cy="136" r="36" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="6 4"/>
        <polygon points="88,104 96,126 120,126 101,140 108,162 88,149 68,162 75,140 56,126 80,126" fill="${accent}"/>
        <circle cx="88" cy="136" r="7" fill="#151D17"/>`;
    case 'us_history':
      return `
        <rect x="54" y="106" width="68" height="58" rx="8" fill="#1E3A8A" stroke="#F8FAFC" stroke-width="2.5"/>
        <rect x="54" y="138" width="68" height="8" fill="#EF4444"/>
        <rect x="54" y="152" width="68" height="8" fill="#EF4444"/>
        <polygon points="88,112 92,123 104,123 94,130 98,141 88,134 78,141 82,130 72,123 84,123" fill="#FDE047"/>`;
    case 'indian_history':
      return `
        <path d="M88 100 C98 118 110 132 88 156 C66 132 78 118 88 100 Z" fill="${accent}"/>
        <path d="M88 156 C64 148 52 132 56 116 C70 122 80 136 88 156 Z" fill="#FDE047"/>
        <path d="M88 156 C112 148 124 132 120 116 C106 122 96 136 88 156 Z" fill="#FDE047"/>
        <rect x="58" y="158" width="60" height="7" rx="3.5" fill="#22C55E"/>`;
    case 'animals':
      return `
        <ellipse cx="88" cy="146" rx="22" ry="17" fill="${accent}"/>
        <circle cx="64" cy="126" r="8" fill="${accent}"/>
        <circle cx="79" cy="114" r="8.5" fill="${accent}"/>
        <circle cx="97" cy="114" r="8.5" fill="${accent}"/>
        <circle cx="112" cy="126" r="8" fill="${accent}"/>`;
    case 'birds':
      return `
        <path d="M52 148 C62 114 96 102 126 112 C110 124 106 138 92 148 C104 150 112 156 116 164 C94 162 72 158 52 148 Z" fill="${accent}"/>
        <circle cx="102" cy="120" r="3.5" fill="#0A1E2E"/>
        <polygon points="124,112 136,118 122,122" fill="#FDE047"/>`;
    case 'dinosaurs':
      return `
        <path d="M58 162 L66 138 C68 120 82 106 102 106 L120 106 L120 120 L106 120 L106 126 L116 126 L112 136 L96 136 L94 162 L84 162 L84 146 L74 146 L70 162 Z" fill="${accent}"/>
        <circle cx="106" cy="113" r="3" fill="#23170B"/>`;
    case 'english_vocab':
      return `
        <path d="M52 112 Q70 104 88 114 Q106 104 124 112 L124 158 Q106 150 88 160 Q70 150 52 158 Z" fill="#F8FAFC" stroke="${accent}" stroke-width="3"/>
        <line x1="88" y1="114" x2="88" y2="160" stroke="${accent}" stroke-width="2.5"/>
        <line x1="60" y1="126" x2="80" y2="128" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="60" y1="138" x2="80" y2="140" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="96" y1="128" x2="116" y2="126" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="96" y1="140" x2="116" y2="138" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"/>`;
    case 'world_gods':
      return `
        <circle cx="88" cy="136" r="30" fill="none" stroke="${accent}" stroke-width="3.5"/>
        <polygon points="88,98 96,124 124,124 101,140 110,166 88,150 66,166 75,140 52,124 80,124" fill="${accent}"/>
        <circle cx="88" cy="136" r="10" fill="#1E1136"/>
        <circle cx="88" cy="136" r="5" fill="#FEF08A"/>`;
    default:
      return `<circle cx="88" cy="136" r="28" fill="${accent}"/>`;
  }
}

function renderThemedCardPng(q) {
  const cacheKey = `themed:${q.id}`;
  const hit = cacheGet(cacheKey);
  if (hit) return hit;

  const st = THEMED_STYLES[q.cat] || { header: 'PIKA TOON TRIVIA', accent: '#F6C324', bg1: '#0F172A', bg2: '#1E293B', subColor: '#CBD5E1' };
  const titleLines = wrapText(q.cardTitle || st.header, 25, 2);
  const maxSub = titleLines.length >= 2 ? 2 : 3;
  const subLines = wrapText(q.cardSub || q.sub || 'Pika TOON Trivia', 34, maxSub);
  const badgeText = escXml((q.badge || q.sub || st.header).toUpperCase().slice(0, 26));

  const titleSvg = titleLines.map((ln, i) =>
    `<text x="164" y="${102 + i * 26}" font-family="DejaVu Sans" font-weight="700" font-size="21" fill="#FFFFFF">${escXml(ln)}</text>`
  ).join('');
  const subStartY = 102 + titleLines.length * 26 + 9;
  const subSvg = subLines.map((ln, i) =>
    `<text x="164" y="${subStartY + i * 20}" font-family="DejaVu Sans" font-size="14" fill="${st.subColor}">${escXml(ln)}</text>`
  ).join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="270" viewBox="0 0 540 270">
    <defs>
      <linearGradient id="tbg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${st.bg1}"/>
        <stop offset="100%" stop-color="${st.bg2}"/>
      </linearGradient>
      <radialGradient id="tglow" cx="18%" cy="50%" r="42%">
        <stop offset="0%" stop-color="${st.accent}" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="${st.accent}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="540" height="270" rx="18" fill="url(#tbg)"/>
    <rect width="540" height="270" rx="18" fill="url(#tglow)"/>
    <rect x="10" y="10" width="520" height="250" rx="13" fill="none" stroke="${st.accent}" stroke-opacity="0.4" stroke-width="1.5"/>

    <circle cx="88" cy="136" r="54" fill="#0F172A" fill-opacity="0.72" stroke="${st.accent}" stroke-width="2.5"/>
    ${themedEmblemSvg(q.cat, st.accent)}

    <rect x="164" y="42" width="336" height="25" rx="12.5" fill="${st.accent}" fill-opacity="0.2" stroke="${st.accent}" stroke-width="1"/>
    <text x="178" y="59" font-family="DejaVu Sans" font-weight="700" font-size="11" fill="${st.accent}" letter-spacing="1.2">PIKA TOON  ·  ${escXml(st.header)}</text>

    ${titleSvg}
    ${subSvg}

    <rect x="164" y="204" width="250" height="26" rx="13" fill="#0F172A" fill-opacity="0.78" stroke="${st.accent}" stroke-opacity="0.4"/>
    <text x="178" y="221" font-family="DejaVu Sans" font-weight="700" font-size="11" fill="#FDE047" letter-spacing="1">${badgeText}</text>
  </svg>`;

  const buf = renderSvgToPng(svg, 540);
  cacheSet(cacheKey, buf);
  return buf;
}

function renderCardForQuestion(q) {
  if (!q) return null;
  if (q.cat === 'logos') return renderLogoCardPng(q);
  if (q.cat === 'movies') return renderMovieCardPng(q);
  if (q.cat === 'food') return renderFoodCardPng(q);
  if (THEMED_STYLES[q.cat]) return renderThemedCardPng(q);
  return null;
}

module.exports = {
  renderLogoCardPng,
  renderMovieCardPng,
  renderFoodCardPng,
  renderThemedCardPng,
  renderCardForQuestion
};
