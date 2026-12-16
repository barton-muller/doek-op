// Mode 2 proof: an owner shares some of their data with other people, via git-as-backend-central (gacb).
// Pieces live here:
//   - ShareCard: the owner's "Share with link" card in Settings — lists links already created, each
//     revocable, and a dialog to build a new one (which kinds, what they may do to each, who may join).
//   - SharedListStep: what Settings shows once this device is running on a joined share, instead of the
//     normal account/repo/sync steps (there is no account or repo of our own to choose).
//   - JoinShareDialog: the invitee's path when a join link is opened on a fresh device.
// Scope note: the owner's own device keeps syncing direct to their repo (unchanged), not through gacb —
// the design doc's "single token refresher" rule (appdev/projects/gacb-design.md) matters once gacb and
// the owner's own device could race to refresh the same token; with one owner device that race can't
// happen yet, so this demo defers it rather than building the owner-side proxy session too.
import { useEffect, useState } from 'react';
import './gacb.css';
import { Dialog } from '../../Dialog';
import { freshAccess } from '../../auth';
import { icon } from '../../icons';
import { createShares, revokeShare, GACB_ENDPOINT, type KindGrant, type ShareInfo, type ShareScope } from '../../gacb';
import { configured, type GacbConfig, type GacbShareRef } from '../../sync';
import { useStore } from '../../store';
import { get, set } from '../../storage';
import { GACB_KINDS } from '../../gacbKinds.ts';
import { KINDS, type Kind } from '../../model.ts';
import { Step } from '../connect/ConnectSteps';

// Which checkboxes make sense for each kind — tick only applies where model.ts has a boolean toggle field
// (Task.done); every kind can offer create/delete, since every kind is a plain record map with a
// deleted-tombstone convention (model.ts's own rule, never a literal key removal).

// One link the owner has created: one gacb share per granted kind, bundled together. Stored locally (this
// device only — gacb itself has no "list my shares" endpoint) so they can be shown and revoked later.
interface OwnedShare { id: string; name: string; createdAt: number; scope: ShareScope; grants: KindGrant[]; shares: ShareInfo[] }
const SHARES_KEY = 'gacb-owned-shares';
const loadOwned = () => get<OwnedShare[]>(SHARES_KEY).then((v) => v ?? []);
const saveOwned = (v: OwnedShare[]) => set(SHARES_KEY, v);

function shareUrl(shares: ShareInfo[], grants: KindGrant[], scope: ShareScope): string {
  const refs: GacbShareRef[] = shares.map((s, i) => ({ shareId: s.shareId, secret: s.secret, grant: grants[i]! }));
  const payload = btoa(encodeURIComponent(JSON.stringify({ scope, refs })));
  const u = new URL(location.href);
  u.hash = `#/join?g=${payload}`;
  return u.toString();
}
function parseShareUrl(hash: string): { scope: ShareScope; refs: GacbShareRef[] } | null {
  if (!hash.startsWith('#/join?g=')) return null;
  try {
    const v = JSON.parse(decodeURIComponent(atob(hash.slice('#/join?g='.length))));
    if (v && (v.scope === 'verified' || v.scope === 'anyone') && Array.isArray(v.refs) && v.refs.length) return v;
  } catch { /* malformed link */ }
  return null;
}

// A join link opened while signed out can't be finished until sign-in returns — and signing in rewrites
// the address to #/settings (auth.ts's cleanUrl), which would otherwise lose the pending share entirely.
// Kept outside the URL so it survives that rewrite; cleared once joined or cancelled.
const PENDING_KEY = 'gacb-pending-join';
interface PendingJoin { scope: ShareScope; refs: GacbShareRef[] }
const savePending = (p: PendingJoin) => { try { localStorage.setItem(PENDING_KEY, JSON.stringify(p)); } catch { /* ignore */ } };
const loadPending = (): PendingJoin | null => { try { const v = localStorage.getItem(PENDING_KEY); return v ? JSON.parse(v) : null; } catch { return null; } };
const clearPending = () => { try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ } };

const emptyGrant = (kind: Kind): KindGrant => ({ kind, tick: false, create: false, delete: false });
const hasGrant = (g: KindGrant) => !!(g.tick || g.create || g.delete);

// The create-link dialog: pick a scope, then for each kind pick what an invitee may do to it. At least one
// box in one kind must be checked — an empty permission is rejected by gacb (permission.js's validatePermission).
function CreateShareDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (s: OwnedShare) => void }) {
  const { cfg, auth } = useStore();
  const [scope, setScope] = useState<ShareScope>('verified');
  const [grants, setGrants] = useState<Record<Kind, KindGrant>>(() => Object.fromEntries(KINDS.map((k) => [k, emptyGrant(k)])) as Record<Kind, KindGrant>);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const toggle = (kind: Kind, field: 'tick' | 'create' | 'delete') =>
    setGrants((g) => ({ ...g, [kind]: { ...g[kind], [field]: !g[kind][field] } }));

  const picked = KINDS.map((k) => grants[k]).filter(hasGrant);
  const canCreate = picked.length > 0 && !busy;

  const create = async () => {
    if (!configured(cfg) || cfg.kind === 'gacb' || !cfg.provider || !auth) return;
    setBusy(true); setErr('');
    try {
      const token = await freshAccess(cfg.provider);
      if (!token) throw new Error('Sign-in expired. Sign in again above.');
      const server = cfg.server ?? 'https://github.com';
      const shares = await createShares(`${server}/${cfg.repo}`, token, auth.login || auth.provider, scope, picked);
      const owned: OwnedShare = {
        id: Math.random().toString(36).slice(2),
        name: name.trim() || picked.map((g) => GACB_KINDS[g.kind].label).join(', '),
        createdAt: Date.now(),
        scope, grants: picked, shares,
      };
      try { await navigator.clipboard.writeText(shareUrl(shares, picked, scope)); } catch { /* clipboard permission denied — the link is still in the list, with its own copy button */ }
      onCreated(owned);
      onClose();
    } catch (e: any) { setErr(e.message ?? String(e)); }
    setBusy(false);
  };

  return (
    <Dialog open title="Create link" onClose={onClose}
      actions={<>
        <m-button variant="text" onClick={onClose}>Cancel</m-button>
        <m-button variant="filled" disabled={!canCreate || undefined} onClick={() => void create()}>{busy ? 'Creating...' : 'Create'}</m-button>
      </>}>
      <m-textfield label="Name (optional)" variant="outlined" value={name} onInput={(e: any) => setName(e.target.value)} />
      <p className="line sub">Who can join</p>
      <m-radios value={scope} onChange={(e: any) => setScope(e.target.value)}>
        <m-radio value="verified">They sign in with their own account</m-radio>
        <m-radio value="anyone">Anyone with the link (no sign-in, not verified)</m-radio>
      </m-radios>
      <p className="line sub">What they can do</p>
      {KINDS.map((k) => (
        <div className="grant-kind" key={k}>
          <p className="line grant-kind-label">{GACB_KINDS[k].label}</p>
          <div className="grant-kind-boxes">
            {GACB_KINDS[k].tick && <m-checkbox checked={grants[k].tick} onChange={() => toggle(k, 'tick')}>Tick off</m-checkbox>}
            <m-checkbox checked={grants[k].create} onChange={() => toggle(k, 'create')}>Add new</m-checkbox>
            <m-checkbox checked={grants[k].delete} onChange={() => toggle(k, 'delete')}>Delete</m-checkbox>
          </div>
        </div>
      ))}
      {err && <p className="line err">{err}</p>}
    </Dialog>
  );
}

function OwnedShareRow({ s, onRevoked }: { s: OwnedShare; onRevoked: () => void }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = shareUrl(s.shares, s.grants, s.scope);
  const copy = async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const share = async () => {
    try { await navigator.share({ url: link, title: s.name }); }
    catch { /* cancelled, or unavailable — copy button still works */ }
  };
  const revoke = async () => {
    setBusy(true);
    try {
      await Promise.all(s.shares.map((sh) => revokeShare(sh.shareId, sh.secret)));
    } finally {
      onRevoked();
      setBusy(false);
    }
  };
  return (
    <div className="owned-share">
      <div className="owned-share-info">
        <p className="line">{s.name}</p>
        <p className="line sub">{new Date(s.createdAt).toLocaleDateString()} · {s.scope === 'verified' ? 'Verified' : 'Anyone with the link'}</p>
      </div>
      <div className="owned-share-actions">
        <m-icon-button aria-label="Copy link" icon={icon(copied ? 'check' : 'content_copy')} onClick={() => void copy()} />
        {typeof navigator.share === 'function' && <m-icon-button aria-label="Share link" icon={icon('share')} onClick={() => void share()} />}
        <m-icon-button aria-label={`Revoke ${s.name}`} icon={icon('delete')} disabled={busy || undefined} onClick={() => void revoke()} />
      </div>
    </div>
  );
}

// Owner side: appears in Settings once signed in to a real repo (not a gacb share itself — you can't
// re-share a share in this demo). Lists links already created, each revocable, and a button to make a new one.
export function ShareCard() {
  const { cfg, auth } = useStore();
  const [owned, setOwned] = useState<OwnedShare[]>([]);
  const [creating, setCreating] = useState(false);
  const [justCreated, setJustCreated] = useState(false);
  useEffect(() => { void loadOwned().then(setOwned); }, []);
  if (!configured(cfg) || cfg.kind === 'gacb' || !cfg.provider || !auth) return null;

  const add = (s: OwnedShare) => {
    const next = [...owned, s]; setOwned(next); void saveOwned(next);
    setJustCreated(true); setTimeout(() => setJustCreated(false), 2500);
  };
  const remove = (id: string) => { const next = owned.filter((s) => s.id !== id); setOwned(next); void saveOwned(next); };

  return (
    <>
      <p className="line">Let other people access and make controlled changes to your data in this repo. You can revoke each link any time.</p>
      {owned.length > 0 && <div className="owned-shares">{owned.map((s) => <OwnedShareRow key={s.id} s={s} onRevoked={() => remove(s.id)} />)}</div>}
      <m-button variant="outlined" icon={icon('add')} onClick={() => setCreating(true)}>Create new link</m-button>
      {justCreated && <p className="line sub">Link copied to clipboard.</p>}
      {creating && <CreateShareDialog onClose={() => setCreating(false)} onCreated={add} />}
    </>
  );
}

// Invitee side, once joined: Settings shows this instead of account/repo steps, since there is neither to choose.
export function SharedListStep() {
  const { cfg, setCfg, status, message } = useStore();
  const name = cfg?.kind === 'gacb' ? cfg.callerId : undefined;
  const kinds = cfg?.kind === 'gacb' ? cfg.shares.map((s) => GACB_KINDS[s.grant.kind].label).join(', ') : '';
  return (
    <ol className="steps">
      <Step n={1} title="Shared list" done body={
        <p className="line">You're syncing someone else's {kinds || 'data'}{name ? ` as ${name}` : ''}. You can only do what they allowed — nothing else about their data can change from here.</p>
      } />
      {status === 'error' && <Step n={2} title="Sync" done={false} body={<p className="line err">Sync failed: {message}</p>} />}
      <Step n={status === 'error' ? 3 : 2} title="Leave" done={false} body={<m-button variant="outlined" onClick={() => setCfg(null)}>Stop following this list</m-button>} />
    </ol>
  );
}

// Invitee side, first open of a link: #/join?g=.... Shown as a dialog over whatever view is active. A
// 'verified' share needs the invitee's own sign-in first — if they're signed out, the link is kept pending
// (see savePending above) and they're sent to sign in rather than dead-ended. An 'anyone' share needs only
// a name they choose themselves (self-asserted, not checked) — one name used for every bundled share.
export function JoinShareDialog({ scope, refs, onClose }: { scope: ShareScope; refs: GacbShareRef[]; onClose: () => void }) {
  const { auth, setCfg } = useStore();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // Not onClose(): that also clears the pending join and resets the hash to #/tasks (its normal
  // cancel/done behavior), which would erase the very thing we're about to save and fight the redirect below.
  const signInFirst = () => { savePending({ scope, refs }); location.hash = '#/settings'; };

  const joinAll = async (body: (shareId: string) => unknown) => {
    for (const r of refs) {
      await fetch(`${GACB_ENDPOINT}/shares/${r.shareId}/join`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body(r.shareId)),
      }).then(async (res) => { if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Could not join this link.'); });
    }
  };

  const joinVerified = async () => {
    if (!auth) return;
    setBusy(true); setErr('');
    try {
      const token = await freshAccess(auth.provider);
      // storeFor's own join-on-first-proxy-call does the real verification; this call just confirms the
      // link works before saving it, so a bad link doesn't silently sit in Settings.
      await joinAll((shareId) => ({ secret: refs.find((r) => r.shareId === shareId)!.secret, token }));
      clearPending();
      setCfg({ kind: 'gacb', shares: refs, provider: auth.provider } as GacbConfig);
      onClose();
    } catch (e: any) { setErr(e.message ?? String(e)); }
    setBusy(false);
  };

  const joinAnyone = async () => {
    if (!name.trim()) return;
    setBusy(true); setErr('');
    try {
      const callerId = name.trim();
      await joinAll((shareId) => ({ secret: refs.find((r) => r.shareId === shareId)!.secret, callerId }));
      clearPending();
      setCfg({ kind: 'gacb', shares: refs, callerId } as GacbConfig);
      onClose();
    } catch (e: any) { setErr(e.message ?? String(e)); }
    setBusy(false);
  };

  const needsSignIn = scope === 'verified' && !auth;
  const canJoin = scope === 'verified' ? !!auth : !!name.trim();
  const kinds = refs.map((r) => GACB_KINDS[r.grant.kind].label).join(', ');
  return (
    <Dialog open title="Join shared list" onClose={onClose}
      actions={<>
        <m-button variant="text" onClick={onClose}>Cancel</m-button>
        {needsSignIn
          ? <m-button variant="filled" onClick={signInFirst}>Sign in</m-button>
          : <m-button variant="filled" disabled={busy || !canJoin || undefined} onClick={() => void (scope === 'verified' ? joinVerified() : joinAnyone())}>{busy ? 'Joining...' : 'Join'}</m-button>}
      </>}>
      {needsSignIn && <p className="line">This link needs you to sign in first, so the owner knows who's changing their data. We'll bring you right back here.</p>}
      {scope === 'verified' && auth && <p className="line">Join as {auth.login || auth.provider}? You'll get access to their {kinds}, within what they allowed.</p>}
      {scope === 'anyone' && (
        <>
          <p className="line">What should we call you? Anyone with this link can join under any name, so this is just for display.</p>
          <m-textfield label="Your name" variant="outlined" value={name} onInput={(e: any) => setName(e.target.value)} onKeyDown={(e: any) => e.key === 'Enter' && canJoin && void joinAnyone()} />
        </>
      )}
      {err && <p className="line err">{err}</p>}
    </Dialog>
  );
}

export { loadPending, clearPending, parseShareUrl, type PendingJoin };
