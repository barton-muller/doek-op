import { storeFromUrl, type Store } from 'git-as-backend/store';
import type { SyncBase } from 'git-as-backend/merge';
import { BRAND } from './brand';
import { freshAccess, type ProviderId } from './auth';
import type { State } from './model.ts';
import { syncState as run, type SyncOutcome } from './syncCore.ts';

// Test builds only (VITE_ALLOW_LOCAL_HOST=1, see playwright.host.config.ts): allow a local http Gitea/Forgejo. Never set in production.
const LOCAL = import.meta.env.VITE_ALLOW_LOCAL_HOST === '1';
const local = (url: string) => (LOCAL && /^http:/.test(url) ? { allowInsecureLocal: true, kind: 'forgejo' as const } : {});

// provider is set when connected by sign-in; token is set for a pasted access token; server is the host's origin, unset for GitHub.
export interface SyncConfig { repo: string; branch: string; token?: string; provider?: ProviderId; server?: string }

export const configured = (c: SyncConfig | null): c is SyncConfig =>
  !!c && (!!c.token || !!c.provider) && /^[^/\s]+(\/[^/\s]+)+$/.test(c.repo);

// Checks the repo and the token and returns the connection to save. The errors say what is wrong.
export async function connectWithToken(url: string, token: string, branch: string): Promise<SyncConfig> {
  const store = await storeFromUrl(url, { token: token.trim() || undefined, branch: branch.trim() || undefined, ...local(url) });
  const info = await store.repoInfo();
  if (info.canWrite === false) throw new Error('The token can read this repo but not write to it. Give it write access.');
  const address = new URL(url.trim());
  const repo = address.pathname.replace(/\/+$/, '').replace(/\.git$/, '').replace(/^\//, '');
  const github = address.hostname === 'github.com' || address.hostname === 'www.github.com';
  const secret = token.trim() || decodeURIComponent(address.password || address.username);
  return { token: secret, repo, server: github ? undefined : address.origin, branch: store.branch ?? info.defaultBranch };
}

const stores = new Map<string, Promise<Store>>();
function storeFor(c: SyncConfig): Promise<Store> {
  const key = `${c.server ?? ''}\n${c.repo}\n${c.branch}\n${c.token ?? ''}\n${c.provider ?? ''}`;
  let s = stores.get(key);
  if (!s) {
    const provider = c.provider;
    const token = provider
      ? async () => {
          const t = await freshAccess(provider);
          if (!t) throw new Error('Sign-in expired. Sign in again in Settings.');
          return t;
        }
      : c.token;
    const url = `${c.server ?? 'https://github.com'}/${c.repo}`;
    s = storeFromUrl(url, { token, branch: c.branch || undefined, folder: BRAND.folder, ...local(url) });
    stores.set(key, s);
    s.catch(() => stores.delete(key));
  }
  return s;
}

export const syncNow = async (c: SyncConfig, local: State, base: SyncBase | null): Promise<SyncOutcome> => run(await storeFor(c), local, base);
