import { useEffect, useRef, useState, type RefObject } from 'react';
import type { RepoChoice } from 'git-as-backend/connect-ui';
import { BRAND } from '../../brand';
import { Dialog } from '../../Dialog';
import { icon } from '../../icons';
import { providerIcon } from '../../providerIcons';
import { Ico } from '../../ui';
import { useStore } from '../../store';
import { configured, connectWithToken } from '../../sync';
import type { Connect } from './useConnect';

export const NAMES: Record<string, string> = { github: 'GitHub', gitlab: 'GitLab', codeberg: 'Codeberg' };
const ago = (t: number | null) => (t ? new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'never');

// Custom element events are not wired by React: listen on the element.
export function useEvent(ref: RefObject<HTMLElement | null>, name: string, fn: (e: any) => void) {
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const h = (e: Event) => f.current(e);
    el.addEventListener(name, h);
    return () => el.removeEventListener(name, h);
  });
}

export function useChoose(_c: Connect) {
  const { setCfg } = useStore();
  return (r: RepoChoice) => setCfg({ repo: r.full, branch: r.branch, provider: r.provider });
}

export function useSyncLine() {
  const { cfg, status, message, lastSynced } = useStore();
  if (!configured(cfg)) return { text: 'Choose a repo to start syncing', error: false };
  if (status === 'syncing') return { text: 'Syncing...', error: false };
  if (status === 'error') return { text: `Sync failed: ${message}`, error: true };
  return { text: `Synced ${ago(lastSynced)}`, error: false };
}

// The sync status as an icon; pressing it syncs.
export function SyncButton() {
  const { cfg, status, sync } = useStore();
  const [name, label] = !configured(cfg)
    ? ['cloud_off', 'Choose a repo first']
    : ({ off: ['cloud_off', 'Not synced'], idle: ['cloud_done', 'Synced'], syncing: ['sync', 'Syncing'], error: ['sync_problem', 'Sync failed'] } as const)[status];
  return <m-icon-button class={`syncbtn ${status}`} variant="tonal" aria-label={`${label}. Sync now`} icon={icon(name)} disabled={!configured(cfg) || undefined} onClick={() => void sync()} />;
}

// Signed in as <name> (provider), with sign out as an icon.
export function Account({ c }: { c: Connect }) {
  const { setCfg } = useStore();
  const { provider, login } = c.state;
  return (
    <div className="acct">
      <span className="avatar" aria-hidden="true" dangerouslySetInnerHTML={{ __html: providerIcon(provider ?? '') }} />
      <span className="item-text">
        <span className="item-name">{login || 'Signed in'}</span>
        <span className="item-note">{NAMES[provider ?? ''] ?? provider}</span>
      </span>
      <m-icon-button aria-label="Sign out" icon={icon('logout')} onClick={() => { setCfg(null); void c.model.signOut(); }} />
    </div>
  );
}

// Signed out: one button per host, and the access-token form for any other git host.
export function SignedOut({ c }: { c: Connect }) {
  const { cfg, setCfg } = useStore();
  const [token, setToken] = useState(false);
  const [f, setF] = useState({ url: '', token: '', branch: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setErr('');
    try { setCfg(await connectWithToken(f.url, f.token, f.branch)); setToken(false); } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  if (configured(cfg) && cfg.kind !== 'gacb' && !cfg.provider) {
    return (
      <div className="acct">
        <span className="avatar"><Ico n="key" /></span>
        <span className="item-text"><span className="item-name">{cfg.repo}</span><span className="item-note">Access token</span></span>
        <m-icon-button aria-label="Disconnect" icon={icon('logout')} onClick={() => setCfg(null)} />
      </div>
    );
  }
  return (
    <>
      <p className="line">Sign in to keep your data in your own git repo.</p>
      <div className="actgrid">
        {c.state.providers.map((p) => (
          <m-button key={p} variant="filled" icon={providerIcon(p)} disabled={c.state.busy === 'signin' || undefined} onClick={() => void c.model.signIn(p)}>{NAMES[p] ?? p}</m-button>
        ))}
        <m-button variant="filled" icon={icon('key')} onClick={() => setToken(true)}>Access token</m-button>
      </div>
      {c.state.error && <p className="line err">{c.state.error}</p>}
      <Dialog open={token} title="Connect with an access token" onClose={() => setToken(false)}
        actions={<><m-button variant="text" onClick={() => setToken(false)}>Cancel</m-button><m-button variant="filled" disabled={!f.url.trim() || busy || undefined} onClick={() => void save()}>{busy ? 'Checking...' : 'Connect'}</m-button></>}>
        <m-textfield label="Repo address" variant="outlined" placeholder="https://github.com/you/data.git" value={f.url} onInput={(e: any) => setF({ ...f, url: e.target.value })} />
        <m-textfield label="Access token" variant="outlined" type="password" value={f.token} onInput={(e: any) => setF({ ...f, token: e.target.value })} />
        <m-textfield label="Branch (optional)" variant="outlined" value={f.branch} onInput={(e: any) => setF({ ...f, branch: e.target.value })} />
        {err && <p className="line err">{err}</p>}
        <p className="line"><a href={BRAND.tokenGuide} target="_blank" rel="noreferrer">How to make a token</a></p>
      </Dialog>
    </>
  );
}

// Create a private repo (or reuse one with that name) and select it.
export function NewRepoDialog({ c, open, onClose }: { c: Connect; open: boolean; onClose: () => void }) {
  const [name, setName] = useState('app-data');
  const choose = useChoose(c);
  const go = async () => {
    const r = await c.model.create(name);
    if (r) { choose(r.repo); onClose(); }
  };
  const busy = c.state.busy === 'create';
  return (
    <Dialog open={open} title="New repo" onClose={onClose}
      actions={<><m-button variant="text" onClick={onClose}>Cancel</m-button><m-button variant="filled" disabled={!name.trim() || busy || undefined} onClick={() => void go()}>{busy ? 'Creating...' : 'Create'}</m-button></>}>
      <m-textfield label="Repo name" variant="outlined" supporting-text="A private repo in your account" value={name} onInput={(e: any) => setName(e.target.value)} />
      {c.state.error && <p className="line err">{c.state.error}</p>}
    </Dialog>
  );
}

export const addExisting = (c: Connect) => { const u = c.model.install(); if (u) location.href = u; };
