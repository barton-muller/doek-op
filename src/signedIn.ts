import { BRAND } from './brand';

// The page the browser shows after sign-in, served by the loopback listener (see auth.ts). Standalone HTML: it cannot use the
// app's theme tokens, so the colours here mirror the forest theme and follow the system light or dark setting.
export const signedInPage = (): string => `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Signed in</title>
<style>
  :root { color-scheme: light dark; --bg: #fbfaf3; --card: #f0eee2; --ink: #1b1c17; --mute: #5c5f52; --accent: #3f4f2f; --on: #fbfaf3; }
  @media (prefers-color-scheme: dark) { :root { --bg: #12140f; --card: #1d2018; --ink: #e4e3d8; --mute: #a9ac9c; --accent: #b9cf9e; --on: #1f2b12; } }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 16px; background: var(--bg); color: var(--ink); font: 16px/1.5 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
  main { width: min(100%, 26rem); padding: 40px 28px; border-radius: 28px; background: var(--card); text-align: center; }
  .mark { width: 72px; height: 72px; margin: 0 auto 20px; border-radius: 50%; display: grid; place-items: center; background: var(--accent); color: var(--on); }
  .mark svg { width: 38px; height: 38px; }
  h1 { margin: 0 0 8px; font-size: 1.5rem; font-weight: 600; }
  p { margin: 0; color: var(--mute); }
</style>
<main>
  <div class="mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
  <h1>You are signed in</h1>
  <p>Go back to ${BRAND.name}. You can close this tab.</p>
</main>`;
