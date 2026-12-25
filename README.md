# ⚡ Pika TOON Geo — Discord Server App & Railway Quiz

A cartoon **15-question World Geography Discord App** ready to deploy on **Railway** and add straight to your **`toon`** Discord server!

Works **TWO ways inside Discord**:
1. **Interactive `/pikageoquiz` & `/pikaleaderboard` Slash Commands** right in Discord text channels — complete with Pikachu-gold embeds, crisp PNG flag & landmark images, clickable **A / B / C / D** buttons, Volt Streak multipliers, and a shared server leaderboard!
2. **Embedded Discord Activity** (full visual Pikachu explorer background, sound effects, and animations inside any Discord voice/text channel) + standalone web app!

## Deploy to Your Discord Server (`toon`) in 3 Steps

### Step 1: Deploy to Railway
1. Open [railway.com/new](https://railway.com/new) → **Deploy from GitHub repo** → choose **`yesiamaverycoolguy-wq/pika-toon-geo`**.
2. Go to **Settings → Networking → Generate Domain** to get your live HTTPS URL (e.g., `https://pika-toon-geo-production.up.railway.app`).

### Step 2: Create Your Discord App & Copy 4 Keys into Railway
1. Open [discord.com/developers/applications](https://discord.com/developers/applications) → **New Application** → name it **`Pika TOON Geo`**.
2. Upload **`public/assets/pika-icon.jpg`** as the **App Icon**.
3. Copy these into **Railway → Variables** (Railway auto-restarts and registers `/pikageoquiz` & `/pikaleaderboard` automatically!):
   - `DISCORD_CLIENT_ID` (*General Information → Application ID*)
   - `DISCORD_PUBLIC_KEY` (*General Information → Public Key*)
   - `DISCORD_BOT_TOKEN` (*Bot → Reset Token*)
   - `DISCORD_CLIENT_SECRET` (*OAuth2 → Client Secret*)
   - *(Optional)* `DISCORD_GUILD_ID` (Right-click your **`toon`** server in Discord with Developer Mode on → *Copy Server ID* for instant command updates!)

### Step 3: Paste Your Railway URL & Invite to `toon`
1. Visit **`https://<your-railway-domain>/setup`** — it checks all your env vars and gives you a **1-click "➕ Add Pika TOON Geo to Server (toon)"** invite button!
2. In Discord Developer Portal → **General Information → Interactions Endpoint URL**, paste:
   ```
   https://<your-railway-domain>/api/interactions
   ```
   and click **Save Changes** (Discord immediately verifies our Ed25519 signature!).
3. *(Optional for Full-Screen Activity)* Under **Activities → URL Mappings**, map Prefix `/` to `<your-railway-domain>` (without `https://`) and enable Activities.
4. Head to your **`toon`** Discord server and type **`/pikageoquiz`**! ⚡
