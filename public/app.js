/* Pika TOON Trivia — 14-Category Discord Activity & Web Arcade */
(function () {
  'use strict';

  let audioCtx = null;

  function getOrCreatePlayerId() {
    const key = 'pika_toon_player_id_v1';
    try {
      let id = localStorage.getItem(key);
      if (!id) {
        id = 'web_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
        localStorage.setItem(key, id);
      }
      return id;
    } catch (_) {
      return 'web_guest';
    }
  }

  function loadClan() {
    try { return localStorage.getItem('pika_toon_clan_v1') || 'TOON'; } catch (_) { return 'TOON'; }
  }

  function saveClan(c) {
    try { localStorage.setItem('pika_toon_clan_v1', c); } catch (_) {}
  }

  const MAIN_CATEGORIES = [
    { id: 'movies',         emoji: '🎬', title: 'Movie Trivia',           sub: 'Actor · Actress · Scenes · Dialogue', quizSize: 10 },
    { id: 'food',           emoji: '🍜', title: 'Food Trivia',            sub: 'Dish · Origin · Key Ingredient',      quizSize: 10 },
    { id: 'logos',          emoji: '🏷️', title: 'Logo Trivia',            sub: 'Identify Famous Brand Logos',         quizSize: 10 },
    { id: 'geo',            emoji: '🌍', title: 'Geo Trivia',             sub: 'Capitals · Flags · Landmarks',        quizSize: 15 },
    { id: 'art',            emoji: '🎨', title: 'Paintings & Sculptures', sub: 'Work · Artist · Country · Museum',    quizSize: 10 },
    { id: 'greek_myth',     emoji: '⚡', title: 'Greek Mythology',        sub: 'Gods · Heroes · Monsters · Myths',    quizSize: 10 },
    { id: 'euro_history',   emoji: '🏰', title: 'European History',       sub: 'Empires · Renaissance · Revolutions', quizSize: 10 },
    { id: 'ww2',            emoji: '🪖', title: 'Second World War',       sub: 'Battles · Operations · Leaders',      quizSize: 10 },
    { id: 'us_history',     emoji: '🦅', title: 'US History',             sub: 'Founding · Presidents · Milestones',  quizSize: 10 },
    { id: 'indian_history', emoji: '🕌', title: 'Indian History',         sub: 'Indus · Empires · Freedom Struggle',  quizSize: 10 },
    { id: 'animals',        emoji: '🦁', title: 'Animals',                sub: 'Mammals · Marine · Reptiles · Wild',  quizSize: 10 },
    { id: 'birds',          emoji: '🦜', title: 'Birds',                  sub: 'Raptors · Parrots · Seabirds',        quizSize: 10 },
    { id: 'dinosaurs',      emoji: '🦖', title: 'Dinosaurs',              sub: 'Triassic · Jurassic · Cretaceous',    quizSize: 10 },
    { id: 'english_vocab',  emoji: '📖', title: 'English Vocabulary',     sub: 'Definitions · Synonyms · Context',    quizSize: 10 },
    { id: 'world_gods',     emoji: '🔱', title: 'World Gods & Mythology', sub: 'Greek · Norse · Indian · Roman · Aztec', quizSize: 10 }
  ];

  const CAT_BY_ID = Object.fromEntries(MAIN_CATEGORIES.map(c => [c.id, c]));

  const GROUP_SUBS = {
    movies: [
      { id: 'movies', label: '🎬 All Mix' },
      { id: 'movies_actor', label: '🎭 Actor' },
      { id: 'movies_actress', label: '🌟 Actress' },
      { id: 'movies_scene', label: '🎞️ Scenes' },
      { id: 'movies_dialogue', label: '💬 Dialogue' }
    ],
    food: [
      { id: 'food', label: '🍜 All Mix' },
      { id: 'food_identify', label: '🍽️ Identify Dish' },
      { id: 'food_origin', label: '🗺️ Origin' },
      { id: 'food_ingredient', label: '🧂 Key Ingredient' }
    ],
    art: [
      { id: 'art', label: '🎨 All Mix' },
      { id: 'art_identify', label: '🖼️ Identify Work' },
      { id: 'art_artist', label: '🎨 Painter / Sculptor' },
      { id: 'art_country', label: '🌍 Artist Country' },
      { id: 'art_museum', label: '🏛️ Museum' }
    ]
  };

  const state = {
    view: 'lobby', // lobby | quiz | result
    playerId: getOrCreatePlayerId(),
    playerName: '',
    clanName: loadClan(),
    soundOn: true,
    discord: { inDiscord: false, connected: false, username: '', guildId: '', source: 'web' },
    selectedGroup: 'movies',
    selectedCategory: 'movies',
    selectedMode: 'fresh',
    loading: false,

    lbScope: 'clan', // clan | global
    lbCategory: 'movies',
    leaderboard: [],

    activeCategory: null,
    questions: [],
    idx: 0,
    answers: {},
    revealed: false,
    pts: 0,
    streak: 0,
    bestStreak: 0
  };

  function currentGuildId() {
    if (state.discord.guildId) return state.discord.guildId;
    const clean = (state.clanName || 'TOON').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    return clean ? `clan:${clean}` : 'clan:toon';
  }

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

  async function fetchLeaderboard() {
    try {
      const qs = new URLSearchParams({
        scope: state.lbScope,
        category: state.lbCategory,
        guildId: currentGuildId()
      });
      const res = await fetch(`/api/scores?${qs.toString()}`);
      if (res.ok) {
        const json = await res.json();
        state.leaderboard = json.scores || [];
        render();
      }
    } catch (_) {}
  }

  async function submitScore(score, total, pts) {
    const catGroup = (state.activeCategory && state.activeCategory.group) || 'geo';
    state.lbCategory = catGroup;
    const entry = {
      userId: state.playerId,
      name: state.playerName || 'Pika Explorer',
      guildId: currentGuildId(),
      clanName: state.clanName || 'TOON',
      category: catGroup,
      score,
      total,
      pts,
      pct: Math.round((score / total) * 100),
      scope: state.lbScope,
      source: state.discord.source
    };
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

  async function startQuiz(categoryId) {
    const inp = document.getElementById('input-name');
    if (inp && inp.value.trim()) state.playerName = inp.value.trim();
    const cinp = document.getElementById('input-clan');
    if (cinp && cinp.value.trim()) {
      state.clanName = cinp.value.trim();
      saveClan(state.clanName);
    }
    if (!state.playerName) state.playerName = state.discord.username || 'Pika Explorer';

    const targetCat = categoryId || state.selectedCategory || 'movies';
    state.loading = true;
    render();
    try {
      const res = await fetch('/api/quiz/deal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: state.playerId,
          category: targetCat,
          mode: state.selectedMode
        })
      });
      if (!res.ok) throw new Error('Could not start quiz');
      const data = await res.json();
      state.activeCategory = data.category;
      state.questions = data.questions || [];
      state.idx = 0;
      state.answers = {};
      state.revealed = false;
      state.pts = 0;
      state.streak = 0;
      state.bestStreak = 0;
      state.loading = false;
      state.view = 'quiz';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (_) {
      state.loading = false;
      render();
      showToast('⚠️ Could not load questions — please try again!');
    }
  }

  function renderTopbar() {
    return `
      <header class="topbar">
        <div class="topbar-inner">
          <button class="brand-btn" data-action="go-lobby" id="btn-brand">
            <img src="assets/pika-icon.jpg" alt="Pika TOON Trivia icon" class="brand-icon-img" />
            <div>
              <div class="brand-name">Pika TOON Trivia</div>
              <div class="brand-sub">14 Interactive Trivia Categories</div>
            </div>
          </button>
          <div class="topbar-right">
            <span class="pill ${state.discord.connected ? 'pill-discord' : 'pill-sky'}">
              ${state.discord.connected ? `🎮 Discord: ${esc(state.discord.username)}` : '⚡ /pikatrivia Ready'}
            </span>
            <button class="icon-btn" data-action="toggle-sound" id="btn-sound">
              ${state.soundOn ? '🔊 Sound' : '🔇 Muted'}
            </button>
          </div>
        </div>
      </header>
    `;
  }

  function renderLeaderboardPanel() {
    const activeCat = CAT_BY_ID[state.lbCategory] || MAIN_CATEGORIES[0];
    const scopeLabel = state.lbScope === 'clan'
      ? `🏰 Clan (${esc(state.clanName || 'TOON')})`
      : '🌐 Global';

    return `
      <div style="text-align:left; margin-top:20px; padding-top:16px; border-top:2px dashed var(--border);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <h2 style="font-size:1.05rem;">🏆 ${scopeLabel} · ${activeCat.emoji} ${esc(activeCat.title)}</h2>
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            <button class="sub-pill ${state.lbScope === 'clan' ? 'active' : ''}" data-action="lb-scope" data-scope="clan">🏰 Clan</button>
            <button class="sub-pill ${state.lbScope === 'global' ? 'active' : ''}" data-action="lb-scope" data-scope="global">🌐 Global</button>
            <select id="lb-cat-select" class="toon-input" style="padding:6px 12px; font-size:0.84rem; max-width:210px;">
              ${MAIN_CATEGORIES.map(c => `<option value="${c.id}" ${state.lbCategory === c.id ? 'selected' : ''}>${c.emoji} ${esc(c.title)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="lb-list">
          ${state.leaderboard.length > 0 ? state.leaderboard.slice(0, 6).map((r, i) => `
            <div class="lb-row ${r.name === state.playerName && state.playerName ? 'me' : ''}">
              <span>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`} ${esc(r.name)}</span>
              <span class="mono" style="color:var(--pika-sky-dark);">${r.score}/${r.total || 10} (${r.pct}%) · ${r.pts} ⚡</span>
            </div>
          `).join('') : `
            <div class="lb-row" style="justify-content:center; color:var(--ink-3);">
              No ${state.lbScope === 'clan' ? 'clan' : 'global'} scores yet for ${esc(activeCat.title)} — be the first!
            </div>
          `}
        </div>
      </div>
    `;
  }

  function renderLobby() {
    const subs = GROUP_SUBS[state.selectedGroup] || [];
    const selectedObj = CAT_BY_ID[state.selectedGroup] || MAIN_CATEGORIES[0];
    const quizCount = selectedObj.quizSize || 10;

    return `
      ${renderTopbar()}
      <main class="stage">
        <section class="toon-card lobby-hero" style="max-width:740px;">
          <div class="hero-icon-wrap">
            <img src="assets/pika-icon.jpg" alt="Pika TOON Trivia mascot icon" />
          </div>
          <h1 class="lobby-title">Pika TOON Trivia!</h1>
          <p style="color:var(--ink-2); font-size:0.95rem; max-width:540px; margin:0 auto;">
            Choose any category below to play — or type <strong>/pikatrivia</strong> in Discord!
          </p>

          <div class="round-chips">
            ${MAIN_CATEGORIES.map(g => `
              <button class="cat-card ${state.selectedGroup === g.id ? 'active' : ''}" data-action="select-group" data-group="${g.id}" id="cat-${g.id}">
                <span class="cat-emoji">${g.emoji}</span>
                <div>
                  <div class="cat-title">${esc(g.title)}</div>
                  <div class="cat-meta">${esc(g.sub)}</div>
                </div>
              </button>
            `).join('')}
          </div>

          ${subs.length > 1 ? `
            <div class="sub-pills">
              ${subs.map(s => `
                <button class="sub-pill ${state.selectedCategory === s.id ? 'active' : ''}" data-action="select-cat" data-cat="${s.id}">${s.label}</button>
              `).join('')}
            </div>
          ` : ''}

          <div class="mode-row">
            ${[
              { id: 'fresh', label: '✨ Fresh Mix' },
              { id: 'easy', label: '🌱 Starter' },
              { id: 'hard', label: '🔥 Pro' }
            ].map(m => `
              <button class="sub-pill ${state.selectedMode === m.id ? 'active' : ''}" data-action="select-mode" data-mode="${m.id}">${m.label}</button>
            `).join('')}
          </div>

          <div class="name-input-row">
            <input id="input-name" class="toon-input" type="text" maxlength="24"
              placeholder="Your name..." value="${esc(state.playerName)}" />
            <input id="input-clan" class="toon-input" type="text" maxlength="16" style="max-width:130px;"
              placeholder="Clan (TOON)" value="${esc(state.clanName)}" />
            <button class="btn btn-gold btn-lg" data-action="start-quiz" id="btn-start-quiz" ${state.loading ? 'disabled' : ''}>
              ${state.loading ? '⏳ Loading...' : `⚡ Play ${quizCount} Qs!`}
            </button>
          </div>

          ${renderLeaderboardPanel()}
        </section>
      </main>
    `;
  }

  function renderQuiz() {
    const q = state.questions[state.idx];
    const totalQ = state.questions.length;
    const picked = state.answers[state.idx];
    const mult = state.streak >= 5 ? 3 : (state.streak >= 3 ? 2 : 1);

    let visualHtml = '';
    if (q.cardUrl) {
      if (q.cat === 'geo' && q.sub === 'flags') {
        visualHtml = `<div class="visual-stage"><div class="flag-frame"><img src="${esc(q.cardUrl)}" alt="World flag" class="flag-svg" /></div></div>`;
      } else if (q.cat === 'geo' && q.sub === 'landmarks') {
        visualHtml = `<div class="visual-stage"><div class="postcard-frame"><span class="postcard-stamp">PIKA POSTCARD</span><img src="${esc(q.cardUrl)}" alt="Famous world landmark" class="postcard-svg" /></div></div>`;
      } else {
        visualHtml = `<div class="visual-stage"><div class="trivia-card-frame"><img src="${esc(q.cardUrl)}" alt="Trivia challenge card" class="trivia-card-img" /></div></div>`;
      }
    }

    return `
      ${renderTopbar()}
      <main class="stage">
        <div class="bolt-track" style="--q-count:${totalQ};" aria-label="${totalQ}-question progress">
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
            <span class="pill pill-sky">${esc(q.roundLabel || (state.activeCategory && state.activeCategory.name) || 'Trivia')}</span>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <span class="pill pill-gold mono">⚡ ${state.pts} pts ${mult > 1 ? `(${mult}×)` : ''}</span>
              <span class="pill pill-leaf mono">Q ${state.idx + 1} / ${totalQ}</span>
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
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-top:16px; flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" data-action="go-lobby">🎯 Switch Trivia</button>
              <button class="btn btn-red" data-action="next-q" id="btn-next-q">
                ${state.idx + 1 < totalQ ? 'Next Question →' : 'See My Pika Trophy! 🏆'}
              </button>
            </div>
          ` : ''}
        </section>
      </main>
    `;
  }

  function renderResult() {
    const totalQ = state.questions.length;
    const totalOk = state.questions.filter((q, i) => state.answers[i] === q.ans).length;
    const pct = Math.round((totalOk / totalQ) * 100);
    const cat = state.activeCategory || { emoji: '⚡', name: 'Pika TOON Trivia', shortName: 'Trivia' };

    const rankTitle = pct >= 85 ? '👑 Pika Trivia Master!'
      : pct >= 65 ? '⚡ Volt Champion!'
      : pct >= 45 ? '🧭 Thunder Challenger!'
      : '🌟 Pika Spark Explorer!';

    const grid = state.questions.map((q, i) => state.answers[i] === q.ans ? '🟩' : '🟥').join('');

    return `
      ${renderTopbar()}
      <main class="stage">
        <section class="toon-card toon-card-navy" style="text-align:center; margin-bottom:16px;">
          <div class="hero-icon-wrap" style="width:92px; height:92px; margin-bottom:10px;">
            <img src="assets/pika-icon.jpg" alt="Pika TOON Trivia trophy icon" />
          </div>
          <span class="pill pill-gold" style="margin-bottom:8px;">${rankTitle}</span>
          <h1 style="font-size:2.2rem; color:#FFF; margin-bottom:4px;">${totalOk} / ${totalQ} Correct (${pct}%)</h1>
          <p style="color:#C8DCF0; font-weight:700;">
            ${esc(cat.emoji)} ${esc(cat.name)} · <span class="mono">${state.pts} ⚡ Pts</span> · Streak: ${state.bestStreak}×
          </p>
          <div style="margin:14px 0 18px; font-size:1.15rem; letter-spacing:2px;">${grid}</div>

          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
            <button class="btn btn-gold" data-action="copy-discord-card" id="btn-copy-discord">📋 Copy Score Card</button>
            <button class="btn btn-red" data-action="replay-fresh" id="btn-replay-fresh">⚡ Play Again</button>
            <button class="btn btn-outline" data-action="go-lobby">🎯 Switch Trivia</button>
          </div>
        </section>

        <section class="toon-card">
          ${renderLeaderboardPanel()}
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
      fetchLeaderboard();
    } else if (act === 'select-group') {
      state.selectedGroup = btn.dataset.group;
      state.selectedCategory = btn.dataset.group;
      state.lbCategory = btn.dataset.group;
      render();
      fetchLeaderboard();
    } else if (act === 'select-cat') {
      state.selectedCategory = btn.dataset.cat;
      render();
    } else if (act === 'select-mode') {
      state.selectedMode = btn.dataset.mode;
      render();
    } else if (act === 'lb-scope') {
      state.lbScope = btn.dataset.scope;
      render();
      fetchLeaderboard();
    } else if (act === 'start-quiz') {
      startQuiz(state.selectedCategory);
    } else if (act === 'replay-fresh') {
      startQuiz((state.activeCategory && state.activeCategory.id) || state.selectedCategory);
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
      if (state.idx + 1 < state.questions.length) {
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
        submitScore(totalOk, state.questions.length, state.pts);
      }
    } else if (act === 'copy-discord-card') {
      const totalQ = state.questions.length;
      const totalOk = state.questions.filter((q, i) => state.answers[i] === q.ans).length;
      const grid = state.questions.map((q, i) => state.answers[i] === q.ans ? '🟩' : '🟥').join('');
      const catName = (state.activeCategory && state.activeCategory.name) || 'Pika TOON Trivia';
      const card = `⚡ **Pika TOON Trivia (${catName})** — ${state.playerName}: **${totalOk}/${totalQ}** (${state.pts} ⚡ pts!)\n${grid}`;
      if (navigator.clipboard) navigator.clipboard.writeText(card).catch(() => {});
      showToast('📋 Score Card copied — paste it right in Discord!');
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.id === 'lb-cat-select') {
      state.lbCategory = e.target.value;
      fetchLeaderboard();
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'input-name') state.playerName = e.target.value;
    if (e.target.id === 'input-clan') {
      state.clanName = e.target.value;
      saveClan(state.clanName);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') {
      if (e.key === 'Enter' && state.view === 'lobby') startQuiz(state.selectedCategory);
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
      fetchLeaderboard();
    });
  }
})();
