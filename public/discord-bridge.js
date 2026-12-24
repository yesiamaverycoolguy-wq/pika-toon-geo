// Discord Embedded App SDK Bridge for Pika TOON Geo
// Works seamlessly inside Discord Activities (iframe) AND standalone in any web browser!
window.PIKA_DISCORD = (function () {
  const params = new URLSearchParams(window.location.search);
  const inDiscordIframe = Boolean(params.get('frame_id') && params.get('instance_id'));

  const info = {
    inDiscord: inDiscordIframe,
    connected: false,
    username: '',
    avatarUrl: '',
    source: inDiscordIframe ? 'discord' : 'web'
  };

  async function init() {
    if (!inDiscordIframe) return info;

    try {
      const cfgRes = await fetch('/api/config');
      const cfg = await cfgRes.json();
      if (!cfg.discordClientId) {
        return info;
      }

      // Dynamically load Discord Embedded App SDK inside Discord Activity iframe
      const mod = await import('https://esm.sh/@discord/embedded-app-sdk@1.9.0');
      const discordSdk = new mod.DiscordSDK(cfg.discordClientId);
      await discordSdk.ready();

      const { code } = await discordSdk.commands.authorize({
        client_id: cfg.discordClientId,
        response_type: 'code',
        state: '',
        prompt: 'none',
        scope: ['identify']
      });

      const tokenRes = await fetch('/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      });
      const { access_token } = await tokenRes.json();
      if (!access_token) return info;

      const auth = await discordSdk.commands.authenticate({ access_token });
      if (auth && auth.user) {
        info.connected = true;
        info.username = auth.user.global_name || auth.user.username || 'Discord Explorer';
        if (auth.user.avatar) {
          info.avatarUrl = `https://cdn.discordapp.com/avatars/${auth.user.id}/${auth.user.avatar}.png?size=64`;
        }
      }
    } catch (_) {
      // Graceful fallback so the quiz always remains playable even before OAuth2 env vars are added
    }
    return info;
  }

  return { init, info };
})();
