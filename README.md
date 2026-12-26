# ⚡ Pika TOON Trivia — Multi-Category Discord & Web App

A fun, Pikachu-themed interactive trivia app built for **Discord Slash Commands**, **Discord Activities**, and **Web** — ready to deploy on **Railway**!

## 🎯 Trivia Categories

- **🎬 Movie Trivia** — Actor, Actress, Iconic Scenes & Famous Dialogue (post-1980 films)
- **🍜 Food Trivia** — Identify the Dish, Where It Originated & Key Ingredient
- **🏷️ Logo Trivia** — Identify famous global brand logos
- **🌍 Geo Trivia** — Capitals, Flags & Famous Landmarks

## 🎮 Discord Commands

- **`/pikatrivia`** — Opens the interactive Trivia Menu to choose any category
- **`/pikamoviequiz`** — Start Movie Trivia directly (All Mix, Actor, Actress, Scenes, or Dialogue)
- **`/pikafoodquiz`** — Start Food Trivia directly (All Mix, Identify Dish, Origin, or Key Ingredient)
- **`/pikalogoquiz`** — Start Logo Trivia directly
- **`/pikageoquiz`** — Start Geo Trivia directly
- **`/pikaleaderboard`** — View **Clan (Server)** & **Global** leaderboards for Movie Trivia, Food Trivia, Logo Trivia, and Geo Trivia

All visual cards (Flags, Landmarks, Brand Logos, Movies, Food) are attached directly inside Discord interaction responses via `multipart/form-data` (`attachment://`) with spoiler-free filenames so images render instantly with zero proxy failures.

## 🚀 Local Run & Railway Deployment

```bash
npm install
npm start
```

Set these Railway environment variables:
- `DISCORD_CLIENT_ID`
- `DISCORD_CLIENT_SECRET`
- `DISCORD_PUBLIC_KEY`
- `DISCORD_BOT_TOKEN`
- `DISCORD_GUILD_ID` *(optional, for instant guild slash-command sync)*

Visit `/setup` on your deployed Railway domain for a live variable checklist and 1-click Discord invite link.
