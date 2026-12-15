import { get, set, del } from 'idb-keyval';
import { createAuth, type ProviderId } from 'git-as-backend/auth';
import { BRAND } from './brand';

// Sign in with GitHub, GitLab or Codeberg through git-as-backend: PKCE, the relay swap for GitHub, token renewal.
// This file wires it to this app's storage and address. After sign-in the app talks to the host directly with the user's token.

export type { ProviderId };
export interface AuthState { provider: ProviderId; login: string }
export interface RepoChoice { id: string; full: string; branch: string; provider: ProviderId }

const KEY = 'gh-auth-v1';
const HOME = 'https://barton-muller.github.io/'; // the one redirect registered for GitLab and Codeberg; its home page forwards back here

const auth = createAuth({
  name: 'gh-auth',
  github: {
    clientId: BRAND.auth.clientId, relay: BRAND.auth.relay, appSlug: BRAND.auth.appSlug,
    storage: { get: async () => (await get(KEY)) ?? null, set: (a: unknown) => set(KEY, a), del: () => del(KEY) },
    cleanUrl: () => `${location.pathname}#/settings`,
  },
  gitlab: BRAND.auth.gitlab ? { clientId: BRAND.auth.gitlab } : undefined,
  codeberg: BRAND.auth.codeberg ? { clientId: BRAND.auth.codeberg } : undefined,
  redirectUri: location.origin === new URL(HOME).origin ? HOME : undefined,
  cleanUrl: () => `${location.pathname}#/settings`,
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
