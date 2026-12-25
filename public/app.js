/* Pika TOON Geo — 15-Question World Geography Discord App */
(function () {
  'use strict';

  const DATA = window.PIKA_GEO_DATA;
  let audioCtx = null;

  const state = {
    view: 'lobby', // lobby | quiz | result
    playerName: '',
    soundOn: true,
    discord: { inDiscord: false, connected: false, username: '', source: 'web' },
    leaderboard: [],
    playCount: 0,

    questions: [],
    idx: 0,
    answers: {},
    revealed: false,
    pts: 0,
    streak: 0,
    bestStreak: 0
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  function playTone(type) {
    if (!state.soundOn) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const beep = (f, s, d, v) => {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, now + s);
        g.gain.setValueAtTime(v, now + s);
        g.gain.exponentialRampToValueAtTime(0.001, now + s + d);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(now + s); o.stop(now + s + d);
      };
      if (type === 'ok') { beep(587.3, 0, 0.1, 0.12); beep(880, 0.08, 0.16, 0.12); }
      else if (type === 'bad') { beep(240, 0, 0.16, 0.1); beep(185, 0.1, 0.18, 0.09); }
      else if (type === 'win') { beep(523.25, 0, 0.11, 0.13); beep(659.25, 0.09, 0.11, 0.13); beep(783.99, 0.18, 0.12, 0.13); beep(1046.5, 0.28, 0.28, 0.14); }
    } catch (_) {}
  }

  const DECK_KEY = 'pika_toon_geo_deck_v3';

  function shuffleIds(arr) {
    const c = arr.slice();
    for (let i = c.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = c[i]; c[i] = c[j]; c[j] = t;
    }
    return c;
  }

  function loadDeck() {
    try {
      const raw = localStorage.getItem(DECK_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && Array.isArray(p.capitals) && Array.isArray(p.flags) && Array.isArray(p.landmarks)) return p;
      }
    } catch (_) {}
    return { capitals: [], flags: [], landmarks: [], seen: [] };
  }

  function saveDeck(deck) {
    try { localStorage.setItem(DECK_KEY, JSON.stringify(deck)); } catch (_) {}
  }

  function build15Questions() {
    const deck = loadDeck();
    const seenSet = new Set(deck.seen || []);
    const draw5 = (cat) => {
      const pool = DATA[cat];
      const byId = new Map(pool.map(q => [q.id, q]));
      const out = [];
      const picked = new Set();
      while (out.length < 5) {
        if (!deck[cat] || deck[cat].length === 0) {
          deck[cat] = shuffleIds(pool.map(q => q.id)).filter(id => !picked.has(id));
        }
        const id = deck[cat].shift();
        if (id && !picked.has(id) && byId.has(id)) {
          picked.add(id);
          seenSet.add(id);
          out.push(byId.get(id));
        }
      }
      return out;
    };
    const qs = [].concat(draw5('capitals'), draw5('flags'), draw5('landmarks'));
    deck.seen = Array.from(seenSet);
    saveDeck(deck);
    return qs;
  }

  async function fetchLeaderboard() {
    try {
      const res = await fetch('/api/scores');
      if (res.ok) {
        const json = await res.json();
        state.leaderboard = json.scores || [];
        render();
      }
    } catch (_) {}
  }

  async function submitScore(score, pts) {
    const entry = {
      name: state.playerName || 'Pika Explorer',
      score,
      pts,
      pct: Math.round((score / 15) * 100),
      source: state.discord.source,
      at: Date.now()
    };
    state.leaderboard = state.leaderboard.concat([entry]).sort((a, b) => b.pts - a.pts || b.score - a.score).slice(0, 10);
    render();
    try {
      const res = await fetch('/api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry)
      });
      if (res.ok) {
        const json = await res.json();
        if (json.scores) {
          state.leaderboard = json.scores;
          render();
        }
      }
    } catch (_) {}
  }

  function renderTopbar() {
    return `
      <header class="topbar">
        <div class="topbar-inner">
          <button class="brand-btn" data-action="go-lobby" id="btn-brand">
            <img src="assets/pika-icon.jpg" alt="Pika TOON Geo icon" class="brand-icon-img" />
            <div>
              <div class="brand-name">Pika TOON Geo</div>
              <div class="brand-sub">15-Question World Quiz · Discord App</div>
            </div>
          </button>
          <div class="topbar-right">
            <span class="pill ${state.discord.connected ? 'pill-discord' : 'pill-sky'}">
              ${state.discord.connected ? `🎮 Discord: ${esc(state.discord.username)}` : (state.discord.inDiscord ? '🎮 Discord Activity' : '🌐 Discord & Web Ready')}
            </span>
            <button class="icon-btn" data-action="toggle-sound" id="btn-sound">
              ${state.soundOn ? '🔊 Sound' : '🔇 Muted'}
            </button>
          </div>
        </div>
      </header>
    `;
  }

  function renderLobby() {
    const explored = (loadDeck().seen || []).length;
    return `
      ${renderTopbar()}
      <main class="stage">
        <section class="toon-card lobby-hero">
          <div class="hero-icon-wrap">
            <img src="assets/pika-icon.jpg" alt="Pika TOON Geo mascot icon" />
          </div>
          <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
            <span class="pill pill-gold">⚡ 450-QUESTION WORLD DECK</span>
            <span class="pill pill-leaf mono">🌍 Explored: ${explored} / 450</span>
          </div>
          <h1 class="lobby-title">Pika TOON Geo!</h1>
          <p style="color:var(--ink-2); font-size:1rem; max-width:500px; margin:0 auto;">
            Every game deals <strong>15 fresh unseen questions</strong> from a 450-question world vocabulary (150 Capitals, 150 Flags, 150 Landmarks) — 30 full games with zero repeats!
          </p>

          <div class="round-chips">
            <div class="round-chip">
              <div class="round-chip-emoji">🏛️</div>
              <div class="round-chip-num">5 Capitals</div>
              <div class="round-chip-sub">From 150 World Capitals</div>
            </div>
            <div class="round-chip">
              <div class="round-chip-emoji">🚩</div>
              <div class="round-chip-num">5 Flags</div>
              <div class="round-chip-sub">From 150 World Flags</div>
            </div>
            <div class="round-chip">
              <div class="round-chip-emoji">🖼️</div>
              <div class="round-chip-num">5 Landmarks</div>
              <div class="round-chip-sub">From 150 World Wonders</div>
            </div>
          </div>

          <div class="name-input-row">
            <input id="input-name" class="toon-input" type="text" maxlength="24"
              placeholder="Your Discord / Explorer name..." value="${esc(state.playerName)}" />
            <button class="btn btn-gold btn-lg" data-action="start-quiz" id="btn-start-quiz">⚡ Play 15 Qs!</button>
          </div>

          ${state.leaderboard.length > 0 ? `
            <div style="text-align:left; margin-top:22px; padding-top:16px; border-top:2px dashed var(--border);">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <h2 style="font-size:1.1rem;">🏆 Pika TOON Leaderboard</h2>
                <span class="pill pill-leaf mono">Live on Railway</span>
              </div>
              <div class="lb-list">
                ${state.leaderboard.slice(0, 5).map((r, i) => `
                  <div class="lb-row ${r.name === state.playerName && state.playerName ? 'me' : ''}">
                    <span>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`} ${esc(r.name)}</span>
                    <span class="mono" style="color:var(--pika-sky-dark);">${r.score}/15 · ${r.pts} ⚡</span>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </section>
      </main>
    `;
  }

  function renderQuiz() {
    const q = state.questions[state.idx];
    const picked = state.answers[state.idx];
    const roundMeta = q.round === 'capitals'
      ? { label: '🏛️ Round 1 · World Capitals', cls: 'pill-sky' }
      : q.round === 'flags'
        ? { label: '🚩 Round 2 · World Flags', cls: 'pill-red' }
        : { label: '🖼️ Round 3 · Landmark Pictures', cls: 'pill-leaf' };

    const mult = state.streak >= 5 ? 3 : (state.streak >= 3 ? 2 : 1);

    let visualHtml = '';
    if (q.flag) {
      visualHtml = `
        <div class="visual-stage">
          <div class="flag-frame"><img src="assets/cards/flag-${esc(q.flag)}.png" alt="World flag" class="flag-svg" /></div>
          <div style="font-size:0.8rem; font-weight:800; color:var(--ink-3); margin-top:8px;">Spot the country that flies this flag!</div>
        </div>
      `;
    } else if (q.pic) {
      visualHtml = `
        <div class="visual-stage">
          <div class="postcard-frame">
            <span class="postcard-stamp">PIKA POSTCARD</span>
            <img src="assets/cards/pic-${esc(q.pic)}.png" alt="Famous world landmark" class="postcard-svg" />
          </div>
          <div style="font-size:0.8rem; font-weight:800; color:var(--ink-3); margin-top:8px;">Where in the world is this famous landmark?</div>
        </div>
      `;
    }

    return `
      ${renderTopbar()}
      <main class="stage">
        <div class="bolt-track" aria-label="15-question progress">
          ${state.questions.map((item, i) => {
            let cls = '';
            if (i < state.idx || (i === state.idx && state.revealed)) {
              cls = state.answers[i] === item.ans ? 'ok' : 'bad';
            } else if (i === state.idx) {
              cls = 'current';
            }
            return `<div class="bolt-dot ${cls}" title="Question ${i + 1}"></div>`;
          }).join('')}
        </div>

        <section class="toon-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
            <span class="pill ${roundMeta.cls}">${roundMeta.label}</span>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <span class="pill pill-gold mono">⚡ ${state.pts} pts ${mult > 1 ? `(${mult}×)` : ''}</span>
              <span class="pill pill-sky mono">Q ${state.idx + 1} / 15</span>
            </div>
          </div>

          ${visualHtml}

          <h1 class="q-prompt">${esc(q.q)}</h1>

          <div class="options-grid">
            ${q.opts.map((opt, idx) => {
              let cls = '';
              if (state.revealed) {
                if (idx === q.ans) cls = 'correct';
                else if (idx === picked) cls = 'wrong';
              }
              return `
                <button class="opt-btn ${cls}" ${state.revealed ? 'disabled' : ''} data-action="pick-opt" data-idx="${idx}">
                  <span class="opt-key">${'ABCD'[idx]}</span>
                  <span>${esc(opt)}</span>
                </button>
              `;
            }).join('')}
          </div>

          ${state.revealed ? `
            <div class="verdict-box ${picked === q.ans ? 'ok' : 'bad'}">
              <div style="font-family:var(--font-display); font-size:1.08rem; font-weight:700; margin-bottom:4px;">
                ${picked === q.ans ? '⚡ Pika-Perfect! Nice zap!' : `💡 Good try! Correct answer: ${'ABCD'[q.ans]} — ${esc(q.opts[q.ans])}`}
              </div>
              <p style="font-size:0.92rem; color:var(--ink);">${esc(q.exp)}</p>
            </div>
            <div style="display:flex; justify-content:flex-end; margin-top:16px;">
              <button class="btn btn-red" data-action="next-q" id="btn-next-q">
                ${state.idx + 1 < 15 ? 'Next Question →' : 'See My Pika Trophy! 🏆'}
              </button>
            </div>
          ` : ''}
        </section>
      </main>
    `;
  }

  function renderResult() {
    const capOk = state.questions.slice(0, 5).filter((q, i) => state.answers[i] === q.ans).length;
    const flgOk = state.questions.slice(5, 10).filter((q, i) => state.answers[i + 5] === q.ans).length;
    const picOk = state.questions.slice(10, 15).filter((q, i) => state.answers[i + 10] === q.ans).length;
    const totalOk = capOk + flgOk + picOk;
    const pct = Math.round((totalOk / 15) * 100);

    const rankTitle = totalOk >= 13 ? '👑 Pika Geo Master!'
      : totalOk >= 10 ? '⚡ Volt Navigator!'
      : totalOk >= 7 ? '🧭 Thunder Scout!'
      : '🌟 Pika Spark Explorer!';

    const emojiGrid = (start, end) => state.questions.slice(start, end).map((q, k) => state.answers[start + k] === q.ans ? '🟩' : '🟥').join('');

    return `
      ${renderTopbar()}
      <main class="stage">
        <section class="toon-card toon-card-navy" style="text-align:center; margin-bottom:16px;">
          <div class="hero-icon-wrap" style="width:92px; height:92px; margin-bottom:10px;">
            <img src="assets/pika-icon.jpg" alt="Pika TOON Geo trophy icon" />
          </div>
          <span class="pill pill-gold" style="margin-bottom:8px;">${rankTitle}</span>
          <h1 style="font-size:2.35rem; color:#FFF; margin-bottom:4px;">${totalOk} / 15 Correct (${pct}%)</h1>
          <p style="color:#C8DCF0; font-weight:700;">
            ${esc(state.playerName || 'Pika Explorer')} · <span class="mono">${state.pts} ⚡ Volt Points</span> · Best Streak: ${state.bestStreak}×
          </p>

          <div class="score-splits">
            <div class="split-box">
              <div style="font-size:1.3rem;">🏛️</div>
              <div class="mono" style="font-size:1.15rem; font-weight:700;">${capOk} / 5</div>
              <div style="font-size:0.78rem; color:#C8DCF0;">Capitals</div>
              <div style="margin-top:4px; font-size:0.85rem;">${emojiGrid(0, 5)}</div>
            </div>
            <div class="split-box">
              <div style="font-size:1.3rem;">🚩</div>
              <div class="mono" style="font-size:1.15rem; font-weight:700;">${flgOk} / 5</div>
              <div style="font-size:0.78rem; color:#C8DCF0;">World Flags</div>
              <div style="margin-top:4px; font-size:0.85rem;">${emojiGrid(5, 10)}</div>
            </div>
            <div class="split-box">
              <div style="font-size:1.3rem;">🖼️</div>
              <div class="mono" style="font-size:1.15rem; font-weight:700;">${picOk} / 5</div>
              <div style="font-size:0.78rem; color:#C8DCF0;">Landmarks</div>
              <div style="margin-top:4px; font-size:0.85rem;">${emojiGrid(10, 15)}</div>
            </div>
          </div>

          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
            <button class="btn btn-gold" data-action="copy-discord-card" id="btn-copy-discord">📋 Copy Discord Score Card</button>
            <button class="btn btn-red" data-action="replay-fresh" id="btn-replay-fresh">⚡ Play Fresh 15 Qs</button>
            <button class="btn btn-outline" data-action="go-lobby">🏠 Lobby</button>
          </div>
        </section>

        <section class="toon-card">
          <h2 style="font-size:1.2rem; margin-bottom:4px;">🏆 Live Server Leaderboard</h2>
          <div class="lb-list">
            ${state.leaderboard.slice(0, 8).map((r, i) => `
              <div class="lb-row ${r.name === state.playerName ? 'me' : ''}">
                <span>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`} ${esc(r.name)}</span>
                <span class="mono" style="color:var(--pika-sky-dark);">${r.score}/15 · ${r.pts} ⚡</span>
              </div>
            `).join('')}
          </div>
        </section>
      </main>
    `;
  }

  function render() {
    const root = document.getElementById('app');
    if (state.view === 'quiz') root.innerHTML = renderQuiz();
    else if (state.view === 'result') root.innerHTML = renderResult();
    else root.innerHTML = renderLobby();
  }

  function startQuiz(shuffle) {
    const inp = document.getElementById('input-name');
    if (inp && inp.value.trim()) state.playerName = inp.value.trim();
    if (!state.playerName) state.playerName = state.discord.username || 'Pika Explorer';
    state.questions = build15Questions(shuffle);
    state.idx = 0;
    state.answers = {};
    state.revealed = false;
    state.pts = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.playCount += 1;
    state.view = 'quiz';
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const act = btn.dataset.action;

    if (act === 'toggle-sound') {
      state.soundOn = !state.soundOn;
      render();
    } else if (act === 'go-lobby') {
      state.view = 'lobby';
      render();
    } else if (act === 'start-quiz') {
      startQuiz(state.playCount > 0);
    } else if (act === 'replay-fresh') {
      startQuiz(true);
    } else if (act === 'pick-opt') {
      if (state.revealed) return;
      const idx = Number(btn.dataset.idx);
      const q = state.questions[state.idx];
      state.answers[state.idx] = idx;
      state.revealed = true;
      if (idx === q.ans) {
        state.streak += 1;
        if (state.streak > state.bestStreak) state.bestStreak = state.streak;
        const mult = state.streak >= 5 ? 3 : (state.streak >= 3 ? 2 : 1);
        state.pts += 100 * mult;
        playTone('ok');
      } else {
        state.streak = 0;
        playTone('bad');
      }
      render();
    } else if (act === 'next-q') {
      if (state.idx + 1 < 15) {
        state.idx += 1;
        state.revealed = false;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        const totalOk = state.questions.filter((q, i) => state.answers[i] === q.ans).length;
        state.view = 'result';
        playTone('win');
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        submitScore(totalOk, state.pts);
      }
    } else if (act === 'copy-discord-card') {
      const g = (s, end) => state.questions.slice(s, end).map((q, k) => state.answers[s + k] === q.ans ? '🟩' : '🟥').join('');
      const totalOk = state.questions.filter((q, i) => state.answers[i] === q.ans).length;
      const card = [
        `⚡ **Pika TOON Geo** — ${state.playerName}: **${totalOk}/15** (${state.pts} ⚡ pts!)`,
        `🏛️ Capitals: ${g(0, 5)}`,
        `🚩 Flags: ${g(5, 10)}`,
        `🖼️ Landmarks: ${g(10, 15)}`
      ].join('\n');
      if (navigator.clipboard) navigator.clipboard.writeText(card).catch(() => {});
      showToast('📋 Discord Score Card copied — paste it right in chat!');
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'input-name') state.playerName = e.target.value;
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') {
      if (e.key === 'Enter' && state.view === 'lobby') startQuiz(false);
      return;
    }
    const km = { a: 0, b: 1, c: 2, d: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
    const k = e.key.toLowerCase();
    if (k in km) {
      const opts = document.querySelectorAll('.opt-btn:not(:disabled)');
      if (opts[km[k]]) opts[km[k]].click();
    } else if (e.key === 'Enter') {
      const nextBtn = document.getElementById('btn-next-q');
      if (nextBtn) nextBtn.click();
    }
  });

  // Boot!
  render();
  fetchLeaderboard();
  if (window.PIKA_DISCORD) {
    window.PIKA_DISCORD.init().then((info) => {
      state.discord = info;
      if (info.username && !state.playerName) state.playerName = info.username;
      render();
    });
  }
})();
