# ⚡ Pika TOON Geo — Discord App & Railway Quiz

A bright, cartoon **15-question World Geography Discord Activity & Web App** ready for 1-click deployment on **Railway**!

- **15 Questions Every Game**: 5 World Capitals (`Q1–Q5`) · 5 World Flags (`Q6–Q10`) · 5 Famous Landmark Pictures (`Q11–Q15`) — plus a 30-question pool for fresh replays.
- **Custom Pikachu Explorer Artwork**: Full-bleed cartoon Pikachu explorer background (`public/assets/pika-bg.jpg`) and glossy globe icon (`public/assets/pika-icon.jpg`).
- **Zero-Dependency Node.js 18+ Server**: Fast Railway builds, built-in `/health` check, live `/api/scores` leaderboard, Discord OAuth2 `/api/token` endpoint, and optional Ed25519 `/api/interactions` slash-command webhook.

## 1. Deploy to Railway (2 Minutes)
1. Open [railway.com/new](https://railway.com/new) and select **Deploy from GitHub repo** → choose **`pika-toon-geo`**.
2. Railway automatically detects `package.json` + `railway.json`, runs `node server.js`, and verifies `/health`.
3. Under your Railway service → **Settings → Networking → Generate Domain** to get your live HTTPS URL (e.g. `https://pika-toon-geo-production.up.railway.app`).

## 2. Connect as a Discord App (Activity)
1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) → **New Application** → name it **`Pika TOON Geo`**.
2. Upload **`public/assets/pika-icon.jpg`** as the **App Icon** under *General Information*.
3. Copy **Application ID** (`DISCORD_CLIENT_ID`), **Public Key** (`DISCORD_PUBLIC_KEY`), and under *OAuth2* copy **Client Secret** (`DISCORD_CLIENT_SECRET`), then add them in **Railway → Variables**.
4. In Discord Developer Portal → **Activities → URL Mappings**:
   - Prefix `/` → Target: `<your-railway-domain>` (without `https://`, e.g., `pika-toon-geo-production.up.railway.app`).
5. Enable **Activities** under *Activities → Settings*, then launch **Pika TOON Geo** inside any Discord voice or text channel!
