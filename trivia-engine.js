'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');

function loadJsonSafe(filename, fallback) {
  const full = path.join(DATA_DIR, filename);
  if (!fs.existsSync(full)) return fallback;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function loadGeoData() {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(PUBLIC_DIR, 'data.js'), 'utf8'), ctx, { filename: 'data.js' });
  const raw = ctx.window.PIKA_GEO_DATA || { capitals: [], flags: [], landmarks: [] };
  const tag = (arr, sub) => (arr || []).map(q => ({ ...q, cat: 'geo', sub }));
  return {
    capitals: tag(raw.capitals, 'capitals'),
    flags: tag(raw.flags, 'flags'),
    landmarks: tag(raw.landmarks, 'landmarks')
  };
}

function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class TriviaEngine {
  constructor() {
    this.playerDecks = new Map();
    this.byId = new Map();
    this.reload();
  }

  reload() {
    this.byId.clear();
    this.geo = loadGeoData();

    const logosData = loadJsonSafe('logos.json', { questions: [] });
    this.logos = logosData.questions || [];

    const foodData = loadJsonSafe('food.json', { questions: { identify: [], origin: [], ingredient: [] } });
    this.food = {
      identify: (foodData.questions && foodData.questions.identify) || [],
      origin: (foodData.questions && foodData.questions.origin) || [],
      ingredient: (foodData.questions && foodData.questions.ingredient) || []
    };

    const movCast = loadJsonSafe('movies_cast.json', { actor: [], actress: [] });
    const movScenes = loadJsonSafe('movies_scenes.json', { scene: [], dialogue: [] });
    this.movies = {
      actor: movCast.actor || [],
      actress: movCast.actress || [],
      scene: movScenes.scene || [],
      dialogue: movScenes.dialogue || []
    };

    const allGroups = [
      this.geo.capitals, this.geo.flags, this.geo.landmarks,
      this.logos,
      this.food.identify, this.food.origin, this.food.ingredient,
      this.movies.actor, this.movies.actress, this.movies.scene, this.movies.dialogue
    ];
    for (const grp of allGroups) {
      for (const q of grp) {
        if (q && q.id) this.byId.set(q.id, q);
      }
    }

    this.categories = {
      geo: {
        id: 'geo',
        group: 'geo',
        emoji: '🌍',
        name: 'Geo Trivia',
        shortName: 'Geo Trivia',
        description: 'Capitals, Flags & Famous Landmarks (15 Qs)',
        color: 0x2579C2,
        quizSize: 15,
        buckets: [
          { key: 'geo_cap', label: '🏛️ World Capitals', pool: this.geo.capitals, take: 5 },
          { key: 'geo_flg', label: '🚩 World Flags', pool: this.geo.flags, take: 5 },
          { key: 'geo_pic', label: '🖼️ Famous Landmarks', pool: this.geo.landmarks, take: 5 }
        ]
      },
      movies: {
        id: 'movies',
        group: 'movies',
        emoji: '🎬',
        name: 'Movie Trivia',
        shortName: 'Movie Trivia',
        description: 'Actor, Actress, Iconic Scenes & Famous Dialogue (10 Qs)',
        color: 0x8B5CF6,
        quizSize: 10,
        buckets: [
          { key: 'mov_act', label: '🎭 Guess the Actor', pool: this.movies.actor, take: 3 },
          { key: 'mov_acs', label: '🌟 Guess the Actress', pool: this.movies.actress, take: 3 },
          { key: 'mov_scn', label: '🎞️ Iconic Scene', pool: this.movies.scene, take: 2 },
          { key: 'mov_dlg', label: '💬 Famous Dialogue', pool: this.movies.dialogue, take: 2 }
        ]
      },
      movies_actor: {
        id: 'movies_actor',
        group: 'movies',
        emoji: '🎭',
        name: 'Movie Trivia — Actor',
        shortName: 'Movie Actors',
        description: 'Guess the actor in post-1980 movies (10 Qs)',
        color: 0xF59E0B,
        quizSize: 10,
        buckets: [{ key: 'mov_act', label: '🎭 Guess the Actor', pool: this.movies.actor, take: 10 }]
      },
      movies_actress: {
        id: 'movies_actress',
        group: 'movies',
        emoji: '🌟',
        name: 'Movie Trivia — Actress',
        shortName: 'Movie Actresses',
        description: 'Guess the actress in post-1980 movies (10 Qs)',
        color: 0xEC4899,
        quizSize: 10,
        buckets: [{ key: 'mov_acs', label: '🌟 Guess the Actress', pool: this.movies.actress, take: 10 }]
      },
      movies_scene: {
        id: 'movies_scene',
        group: 'movies',
        emoji: '🎞️',
        name: 'Movie Trivia — Scenes',
        shortName: 'Movie Scenes',
        description: 'Identify post-1980 movies from iconic scenes (10 Qs)',
        color: 0x0EA5E9,
        quizSize: 10,
        buckets: [{ key: 'mov_scn', label: '🎞️ Iconic Scene', pool: this.movies.scene, take: 10 }]
      },
      movies_dialogue: {
        id: 'movies_dialogue',
        group: 'movies',
        emoji: '💬',
        name: 'Movie Trivia — Dialogue',
        shortName: 'Movie Quotes',
        description: 'Identify post-1980 movies from famous quotes (10 Qs)',
        color: 0xA855F7,
        quizSize: 10,
        buckets: [{ key: 'mov_dlg', label: '💬 Famous Dialogue', pool: this.movies.dialogue, take: 10 }]
      },
      logos: {
        id: 'logos',
        group: 'logos',
        emoji: '🏷️',
        name: 'Logo Trivia',
        shortName: 'Logo Trivia',
        description: 'Identify famous brand logos (10 Qs)',
        color: 0x10B981,
        quizSize: 10,
        buckets: [{ key: 'logos_all', label: '🏷️ Logo Trivia', pool: this.logos, take: 10 }]
      },
      food: {
        id: 'food',
        group: 'food',
        emoji: '🍜',
        name: 'Food Trivia',
        shortName: 'Food Trivia',
        description: 'Identify the Dish, Origin & Key Ingredient (10 Qs)',
        color: 0xF97316,
        quizSize: 10,
        buckets: [
          { key: 'food_id', label: '🍽️ Identify the Food', pool: this.food.identify, take: 4 },
          { key: 'food_or', label: '🗺️ Where It Originated', pool: this.food.origin, take: 3 },
          { key: 'food_in', label: '🧂 Key Ingredient', pool: this.food.ingredient, take: 3 }
        ]
      },
      food_identify: {
        id: 'food_identify',
        group: 'food',
        emoji: '🍽️',
        name: 'Food Trivia — Identify Dish',
        shortName: 'Identify Food',
        description: 'Guess popular dishes from culinary clues (10 Qs)',
        color: 0xEA580C,
        quizSize: 10,
        buckets: [{ key: 'food_id', label: '🍽️ Identify the Food', pool: this.food.identify, take: 10 }]
      },
      food_origin: {
        id: 'food_origin',
        group: 'food',
        emoji: '🗺️',
        name: 'Food Trivia — Origin',
        shortName: 'Food Origins',
        description: 'Guess where popular foods originated (10 Qs)',
        color: 0xD97706,
        quizSize: 10,
        buckets: [{ key: 'food_or', label: '🗺️ Where It Originated', pool: this.food.origin, take: 10 }]
      },
      food_ingredient: {
        id: 'food_ingredient',
        group: 'food',
        emoji: '🧂',
        name: 'Food Trivia — Key Ingredient',
        shortName: 'Key Ingredients',
        description: 'Guess the most important ingredient in each dish (10 Qs)',
        color: 0xDC2626,
        quizSize: 10,
        buckets: [{ key: 'food_in', label: '🧂 Key Ingredient', pool: this.food.ingredient, take: 10 }]
      }
    };
  }

  getQuestionById(id) {
    return this.byId.get(id) || null;
  }

  getCategory(categoryId) {
    return this.categories[categoryId] || this.categories.geo;
  }

  filterPool(arr, mode) {
    if (!arr || !arr.length) return [];
    let filtered = arr;
    if (mode === 'easy') filtered = arr.filter(q => (q.lvl || 1) <= 2);
    else if (mode === 'hard') filtered = arr.filter(q => (q.lvl || 1) >= 2);
    return filtered.length >= 10 ? filtered : arr;
  }

  getStats() {
    const geo = this.geo.capitals.length + this.geo.flags.length + this.geo.landmarks.length;
    const movies = this.movies.actor.length + this.movies.actress.length + this.movies.scene.length + this.movies.dialogue.length;
    const logos = this.logos.length;
    const food = this.food.identify.length + this.food.origin.length + this.food.ingredient.length;
    return {
      total: geo + movies + logos + food,
      geo,
      movies,
      moviesBreakdown: {
        actor: this.movies.actor.length,
        actress: this.movies.actress.length,
        scene: this.movies.scene.length,
        dialogue: this.movies.dialogue.length
      },
      logos,
      food,
      foodBreakdown: {
        identify: this.food.identify.length,
        origin: this.food.origin.length,
        ingredient: this.food.ingredient.length
      }
    };
  }

  getCatalog(playerId) {
    const stats = this.getStats();
    const list = Object.values(this.categories).map(cat => {
      const poolSize = cat.buckets.reduce((acc, b) => acc + b.pool.length, 0);
      const deckKey = `${playerId || 'global'}:${cat.id}:fresh`;
      const deck = this.playerDecks.get(deckKey);
      return {
        id: cat.id,
        group: cat.group,
        emoji: cat.emoji,
        name: cat.name,
        shortName: cat.shortName,
        description: cat.description,
        quizSize: cat.quizSize,
        poolSize,
        explored: deck ? deck.seenIds.size : 0
      };
    });
    return { stats, categories: list };
  }

  dealQuizForPlayer(userId, categoryId, mode) {
    const cat = this.getCategory(categoryId);
    const cleanMode = (mode === 'easy' || mode === 'hard') ? mode : 'fresh';
    const deckKey = `${userId || 'global'}:${cat.id}:${cleanMode}`;
    let deck = this.playerDecks.get(deckKey);
    if (!deck) {
      deck = { queues: {}, seenIds: new Set() };
      this.playerDecks.set(deckKey, deck);
    }

    const questions = [];
    let totalPoolSize = 0;

    for (const bucket of cat.buckets) {
      const pool = this.filterPool(bucket.pool, cleanMode);
      totalPoolSize += pool.length;
      if (pool.length === 0) continue;

      const byId = new Map(pool.map(q => [q.id, q]));
      if (!deck.queues[bucket.key]) deck.queues[bucket.key] = [];

      const pickedIds = new Set();
      const target = Math.min(bucket.take, pool.length);

      while (pickedIds.size < target) {
        if (deck.queues[bucket.key].length === 0) {
          deck.queues[bucket.key] = shuffleArray(pool.map(q => q.id)).filter(id => !pickedIds.has(id));
        }
        const nextId = deck.queues[bucket.key].shift();
        if (nextId && !pickedIds.has(nextId) && byId.has(nextId)) {
          pickedIds.add(nextId);
          deck.seenIds.add(nextId);
          const q = byId.get(nextId);
          questions.push({ ...q, roundLabel: bucket.label });
        }
      }
    }

    return {
      category: cat,
      mode: cleanMode,
      questions,
      explored: deck.seenIds.size,
      totalPoolSize
    };
  }
}

module.exports = { TriviaEngine };
