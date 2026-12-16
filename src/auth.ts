import { get, set, del } from 'idb-keyval';
import { createAuth, type ProviderId } from 'git-as-backend/auth';
import { BRAND } from './brand';
import { signedInPage } from './signedIn';

// Sign in with GitHub, GitLab or Codeberg through git-as-backend: PKCE, the relay swap for GitHub, token renewal.
// This file wires it to this app's storage and address. After sign-in the app talks to the host directly with the user's token.

export type { ProviderId };
export interface AuthState { provider: ProviderId; login: string }
export interface RepoChoice { id: string; full: string; branch: string; provider: ProviderId }

const KEY = 'gh-auth-v1';
const HOME = 'https://barton-muller.github.io/'; // the one redirect registered for GitLab and Codeberg; its home page forwards back here

// Inside Tauri the window is not a web page the host can send people back to. Open the sign-in in the system browser instead and
// catch the redirect on a loopback address (RFC 8252). The address must be a callback URL of the GitHub App / GitLab / Codeberg app,
// and the relay must list http://127.0.0.1 in ALLOWED_ORIGINS. Needs git-as-backend with `redirectUri` as a function and `handleReturn(search)`.
const tauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
async function loopback(): Promise<string> {
  const { start, onUrl, cancel } = await import('@fabianlars/tauri-plugin-oauth');
  const port = await start({ response: signedInPage() });
  const stop = await onUrl(async (url) => {
    stop();
    await cancel(port).catch(() => {});
    try { await auth.handleReturn(new URL(url).search); } catch (e) { console.error(e); }
    location.hash = '#/settings';
    location.reload(); // the app picks up the stored sign-in on start, as after a normal redirect
  });
  return `http://127.0.0.1:${port}/`;
}
const browser = tauri
  ? { navigate: (u: string) => void import('@tauri-apps/plugin-opener').then((m) => m.openUrl(u)), session: localStorage, redirectUri: loopback }
  : {};

const auth = createAuth({
  name: 'gh-auth',
  github: {
    clientId: BRAND.auth.clientId, relay: BRAND.auth.relay, appSlug: BRAND.auth.appSlug,
    storage: { get: async () => (await get(KEY)) ?? null, set: (a: unknown) => set(KEY, a), del: () => del(KEY) },
    cleanUrl: () => `${location.pathname}#/settings`,
    ...(tauri ? { redirectUri: loopback } : {}),
  },
  gitlab: BRAND.auth.gitlab ? { clientId: BRAND.auth.gitlab } : undefined,
  codeberg: BRAND.auth.codeberg ? { clientId: BRAND.auth.codeberg } : undefined,
  redirectUri: location.origin === new URL(HOME).origin ? HOME : undefined,
  cleanUrl: () => `${location.pathname}#/settings`,
  ...browser,
});

export const authApi = auth;
export const rememberReturn = () => {
  try { localStorage.setItem('gh-auth-return', `${location.origin}${location.pathname}`); } catch { /* ignore */ }
};
export async function loadAuth(): Promise<AuthState | null> {
  const provider = await auth.active();
  return provider ? { provider, login: (await auth.login().catch(() => null)) ?? '' } : null;
}
export const freshAccess = (provider: ProviderId) => auth.client(provider)?.token() ?? Promise.resolve(null);

// Called on every start: finishes a sign-in the address carries. Returns the sign-in, null when there was nothing to finish.
export async function finishSignIn(): Promise<AuthState | null> {
  const q = new URLSearchParams(location.search);
  const returning = q.has('code') || q.has('error') || q.has('installation_id');
  if (!(await auth.handleReturn()) || !returning) return null;
  return loadAuth();
}
