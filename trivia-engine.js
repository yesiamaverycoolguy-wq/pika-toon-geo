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

const MAIN_CATEGORY_IDS = [
  'movies', 'food', 'logos', 'geo',
  'art', 'greek_myth', 'euro_history', 'ww2',
  'us_history', 'indian_history', 'animals', 'birds',
  'dinosaurs', 'english_vocab', 'world_gods'
];

class TriviaEngine {
  constructor() {
    this.playerDecks = new Map();
    this.byId = new Map();
    this.reload();
  }

  reload() {
    this.byId.clear();
    this.geo = loadGeoData();

    this.logos = (loadJsonSafe('logos.json', { questions: [] }).questions) || [];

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

    const artData = loadJsonSafe('art.json', { questions: { identify: [], artist: [], country: [], museum: [] } });
    this.art = {
      identify: (artData.questions && artData.questions.identify) || [],
      artist: (artData.questions && artData.questions.artist) || [],
      country: (artData.questions && artData.questions.country) || [],
      museum: (artData.questions && artData.questions.museum) || []
    };

    this.simplePools = {
      greek_myth:     (loadJsonSafe('greek_myth.json', { questions: [] }).questions) || [],
      euro_history:   (loadJsonSafe('euro_history.json', { questions: [] }).questions) || [],
      ww2:            (loadJsonSafe('ww2.json', { questions: [] }).questions) || [],
      us_history:     (loadJsonSafe('us_history.json', { questions: [] }).questions) || [],
      indian_history: (loadJsonSafe('indian_history.json', { questions: [] }).questions) || [],
      animals:        (loadJsonSafe('animals.json', { questions: [] }).questions) || [],
      birds:          (loadJsonSafe('birds.json', { questions: [] }).questions) || [],
      dinosaurs:      (loadJsonSafe('dinosaurs.json', { questions: [] }).questions) || [],
      english_vocab:  (loadJsonSafe('english_vocab.json', { questions: [] }).questions) || [],
      world_gods:     (loadJsonSafe('world_gods.json', { questions: [] }).questions) || []
    };

    const allGroups = [
      this.geo.capitals, this.geo.flags, this.geo.landmarks,
      this.logos,
      this.food.identify, this.food.origin, this.food.ingredient,
      this.movies.actor, this.movies.actress, this.movies.scene, this.movies.dialogue,
      this.art.identify, this.art.artist, this.art.country, this.art.museum,
      ...Object.values(this.simplePools)
    ];
    for (const grp of allGroups) {
      for (const q of grp) {
        if (q && q.id) this.byId.set(q.id, q);
      }
    }

    this.categories = {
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

      art: {
        id: 'art',
        group: 'art',
        emoji: '🎨',
        name: 'Paintings & Sculptures',
        shortName: 'Art Trivia',
        description: 'Identify the Work, Artist, Country & Museum (10 Qs)',
        color: 0xF59E0B,
        quizSize: 10,
        buckets: [
          { key: 'art_id', label: '🖼️ Identify the Work', pool: this.art.identify, take: 3 },
          { key: 'art_ar', label: '🎨 Painter or Sculptor', pool: this.art.artist, take: 3 },
          { key: 'art_co', label: '🌍 Artist Country', pool: this.art.country, take: 2 },
          { key: 'art_mu', label: '🏛️ Which Museum?', pool: this.art.museum, take: 2 }
        ]
      },
      art_identify: {
        id: 'art_identify',
        group: 'art',
        emoji: '🖼️',
        name: 'Paintings & Sculptures — Work',
        shortName: 'Identify Artwork',
        description: 'Identify famous paintings and sculptures (10 Qs)',
        color: 0xF59E0B,
        quizSize: 10,
        buckets: [{ key: 'art_id', label: '🖼️ Identify the Work', pool: this.art.identify, take: 10 }]
      },
      art_artist: {
        id: 'art_artist',
        group: 'art',
        emoji: '🎨',
        name: 'Paintings & Sculptures — Artist',
        shortName: 'Art Creators',
        description: 'Guess the painter or sculptor behind each work (10 Qs)',
        color: 0xD97706,
        quizSize: 10,
        buckets: [{ key: 'art_ar', label: '🎨 Painter or Sculptor', pool: this.art.artist, take: 10 }]
      },
      art_country: {
        id: 'art_country',
        group: 'art',
        emoji: '🌍',
        name: 'Paintings & Sculptures — Country',
        shortName: 'Artist Origins',
        description: 'Guess which country each famous artist is from (10 Qs)',
        color: 0xB45309,
        quizSize: 10,
        buckets: [{ key: 'art_co', label: '🌍 Artist Country', pool: this.art.country, take: 10 }]
      },
      art_museum: {
        id: 'art_museum',
        group: 'art',
        emoji: '🏛️',
        name: 'Paintings & Sculptures — Museum',
        shortName: 'Art Museums',
        description: 'Guess which museum currently houses each masterpiece (10 Qs)',
        color: 0x92400E,
        quizSize: 10,
        buckets: [{ key: 'art_mu', label: '🏛️ Which Museum?', pool: this.art.museum, take: 10 }]
      },

      greek_myth: {
        id: 'greek_myth',
        group: 'greek_myth',
        emoji: '⚡',
        name: 'Greek Mythology',
        shortName: 'Greek Myth',
        description: 'Gods, Heroes, Monsters & Epic Legends (10 Qs)',
        color: 0x38BDF8,
        quizSize: 10,
        buckets: [{ key: 'myth_all', label: '⚡ Greek Mythology', pool: this.simplePools.greek_myth, take: 10 }]
      },
      euro_history: {
        id: 'euro_history',
        group: 'euro_history',
        emoji: '🏰',
        name: 'European History',
        shortName: 'Euro History',
        description: 'Empires, Monarchs, Renaissance & Revolutions (10 Qs)',
        color: 0xA855F7,
        quizSize: 10,
        buckets: [{ key: 'euro_all', label: '🏰 European History', pool: this.simplePools.euro_history, take: 10 }]
      },
      ww2: {
        id: 'ww2',
        group: 'ww2',
        emoji: '🪖',
        name: 'Second World War',
        shortName: 'WW2 Trivia',
        description: 'Battles, Operations, Leaders & Turning Points (10 Qs)',
        color: 0x65A30D,
        quizSize: 10,
        buckets: [{ key: 'ww2_all', label: '🪖 Second World War', pool: this.simplePools.ww2, take: 10 }]
      },
      us_history: {
        id: 'us_history',
        group: 'us_history',
        emoji: '🦅',
        name: 'US History',
        shortName: 'US History',
        description: 'Founding, Presidents, Civil Rights & Milestones (10 Qs)',
        color: 0xDC2626,
        quizSize: 10,
        buckets: [{ key: 'ush_all', label: '🦅 US History', pool: this.simplePools.us_history, take: 10 }]
      },
      indian_history: {
        id: 'indian_history',
        group: 'indian_history',
        emoji: '🕌',
        name: 'Indian History',
        shortName: 'Indian History',
        description: 'Indus Valley, Empires, Mughals & Freedom Struggle (10 Qs)',
        color: 0xEA580C,
        quizSize: 10,
        buckets: [{ key: 'ind_all', label: '🕌 Indian History', pool: this.simplePools.indian_history, take: 10 }]
      },
      animals: {
        id: 'animals',
        group: 'animals',
        emoji: '🦁',
        name: 'Animals',
        shortName: 'Animals',
        description: 'Mammals, Ocean Life, Reptiles & Wildlife Facts (10 Qs)',
        color: 0x10B981,
        quizSize: 10,
        buckets: [{ key: 'ani_all', label: '🦁 Animals', pool: this.simplePools.animals, take: 10 }]
      },
      birds: {
        id: 'birds',
        group: 'birds',
        emoji: '🦜',
        name: 'Birds',
        shortName: 'Birds',
        description: 'Raptors, Parrots, Songbirds, Penguins & Seabirds (10 Qs)',
        color: 0x06B6D4,
        quizSize: 10,
        buckets: [{ key: 'brd_all', label: '🦜 Birds', pool: this.simplePools.birds, take: 10 }]
      },
      dinosaurs: {
        id: 'dinosaurs',
        group: 'dinosaurs',
        emoji: '🦖',
        name: 'Dinosaurs',
        shortName: 'Dinosaurs',
        description: 'Triassic, Jurassic & Cretaceous Prehistoric Giants (10 Qs)',
        color: 0xD97706,
        quizSize: 10,
        buckets: [{ key: 'dino_all', label: '🦖 Dinosaurs', pool: this.simplePools.dinosaurs, take: 10 }]
      },
      english_vocab: {
        id: 'english_vocab',
        group: 'english_vocab',
        emoji: '📖',
        name: 'English Vocabulary',
        shortName: 'English Vocab',
        description: 'Definitions, Synonyms, Antonyms & Context Clues (10 Qs)',
        color: 0x3B82F6,
        quizSize: 10,
        buckets: [{ key: 'voc_all', label: '📖 English Vocabulary', pool: this.simplePools.english_vocab, take: 10 }]
      },
      world_gods: {
        id: 'world_gods',
        group: 'world_gods',
        emoji: '🔱',
        name: 'World Gods & Mythology',
        shortName: 'World Gods',
        description: 'Greek, Norse, Indian, Roman, Aztec, Egyptian & More (10 Qs)',
        color: 0xEAB308,
        quizSize: 10,
        buckets: [{ key: 'god_all', label: '🔱 World Gods & Mythology', pool: this.simplePools.world_gods, take: 10 }]
      }
    };
  }

  getMainCategories() {
    return MAIN_CATEGORY_IDS.map(id => this.categories[id]).filter(Boolean);
  }

  getQuestionById(id) {
    return this.byId.get(id) || null;
  }

  getCategory(categoryId) {
    return this.categories[categoryId] || this.categories.movies;
  }

  filterPool(arr, mode) {
    if (!arr || !arr.length) return [];
    let filtered = arr;
    if (mode === 'easy') filtered = arr.filter(q => (q.lvl || 1) <= 2);
    else if (mode === 'hard') filtered = arr.filter(q => (q.lvl || 1) >= 2);
    return filtered.length >= 10 ? filtered : arr;
  }

  getStats() {
    const out = {};
    let total = 0;
    for (const id of MAIN_CATEGORY_IDS) {
      const cat = this.categories[id];
      const count = cat ? cat.buckets.reduce((s, b) => s + b.pool.length, 0) : 0;
      out[id] = count;
      total += count;
    }
    return { total, byCategory: out };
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
    for (const bucket of cat.buckets) {
      const pool = this.filterPool(bucket.pool, cleanMode);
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
          const lbl = (cat.buckets.length === 1 && q.sub && !['identify', 'artist', 'country', 'museum', 'actor', 'actress', 'scene', 'dialogue', 'origin', 'ingredient'].includes(q.sub))
            ? `${cat.emoji} ${cat.shortName} · ${q.sub}`
            : bucket.label;
          questions.push({ ...q, roundLabel: lbl });
        }
      }
    }

    return {
      category: cat,
      mode: cleanMode,
      questions
    };
  }
}

module.exports = { TriviaEngine, MAIN_CATEGORY_IDS };
