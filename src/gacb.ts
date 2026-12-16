// Client for git-as-backend-central (gacb): Mode 2 (peer sharing), letting the owner of this app's data
// hand an invitee a scoped share — which kinds, and what they may do to each — without ever giving the
// invitee the owner's real git token. See appdev/projects/gacb-design.md for the design.
//
// gacb's own permission object is one path (file) with one ops list (see git-as-backend-central/src/
// permission.js) — a share can't mix rules for two files. This app lets the owner grant several kinds
// (tasks/items/inbox) in one link by creating one gacb share PER kind behind the scenes and bundling their
// shareId+secret pairs into a single link (see createGrant/parseGrantLink below, and the composite Store
// multiShareStore builds to make that bundle look like one store to the rest of the sync code).
import { Conflict, type Store } from 'git-as-backend/store';
import { BRAND } from './brand.ts';
import { GACB_KINDS } from './gacbKinds.ts';
import { FILE, KINDS, type Kind } from './model.ts';
import type { ProviderId } from './auth.ts';

export const GACB_ENDPOINT = (import.meta.env?.VITE_GACB_ENDPOINT as string | undefined) || 'https://git-as-backend-central.barton-fna.workers.dev';

export interface ShareInfo { shareId: string; secret: string }

export type ShareScope = 'verified' | 'anyone';

// What the owner grants for one kind. `tick` only makes sense for tasks (the only kind with a boolean
// toggle field, model.ts's Task.done) — offered generically so another app built from this starter can
// wire its own boolean field in the same spot. `create`/`delete` apply to any kind: delete is a setField on
// the `deleted` tombstone flag (model.ts's convention), never a literal key removal (gacb's removeRecord
// op kind is unused here for that reason — this app never removes a key, only tombstones it).
export interface KindGrant { kind: Kind; tick?: boolean; create?: boolean; delete?: boolean }

// The first kind with a tick field: what the check script and the tick-only helpers share. Per-kind details are in gacbKinds.ts (app-owned).
const TICK_KIND = KINDS.find((k) => GACB_KINDS[k].tick);

// One gacb object permission per granted kind. 'verified': gacb checks the invitee's identity against the
// host itself before they can join. 'anyone': whoever has the link can join as a self-chosen name, no
// sign-in check — convenient for a small trusted group, but not a real security boundary (anyone with the
// link can claim any name).
export function kindPermission(grant: KindGrant, scope: ShareScope) {
  const ops: Record<string, unknown>[] = [];
  const tickField = GACB_KINDS[grant.kind].tick;
  if (grant.tick && tickField) ops.push({ kind: 'setField', field: tickField, valueType: 'boolean', scope: 'any' });
  // No allowOverwrite: append-only (gacb's permission.js) — an invitee with `create` can add a new record
  // but never edit an existing one, including one of their own. Fine for the demo's own kinds, none of
  // which have a separate edit op; the UI (Items.tsx) blocks opening an existing item for edit under a
  // gacb config outright, rather than letting a save attempt fail with a bare sync error.
  if (grant.create) ops.push({ kind: 'addRecord', scope: 'any', fields: GACB_KINDS[grant.kind].fields });
  if (grant.delete) ops.push({ kind: 'setField', field: 'deleted', valueType: 'boolean', scope: 'any' });
  return {
    path: { kind: 'file', name: FILE(grant.kind) },
    itemsKey: null,
    identity: scope === 'verified' ? 'verified' : 'self-asserted',
    ops,
  } as const;
}

// Back-compat default used by the gacb check script and any caller not yet updated for the full builder.
export function tickOnlyPermission(scope: ShareScope) {
  return kindPermission({ kind: TICK_KIND!, tick: true }, scope);
}

// gacb's own fixed error vocabulary (git-as-backend-central/src/index.js's `known` list) translated to
// something an invitee or owner can actually act on, rather than the bare code leaking into the UI as-is.
const ERROR_TEXT: Record<string, string> = {
  share_not_found: 'This link has been revoked or no longer exists.',
  member_revoked: 'Your access to this link has been revoked.',
  not_permitted: "This isn't something this link allows.",
  unauthorized: 'Your sign-in has expired. Sign in again.',
  bad_permission: 'This link is set up incorrectly.',
  bad_request: 'This link is set up incorrectly.',
  unknown_op: 'This link is set up incorrectly.',
};

async function call<T>(endpoint: string, path: string, body: unknown): Promise<T> {
  const res = await fetch(`${endpoint}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    if (data.error === 'conflict') throw new Conflict();
    throw new Error(data.error ? (ERROR_TEXT[data.error] ?? data.error) : `gacb ${path} failed: ${res.status}`);
  }
  return data;
}

// Owner side: one gacb share per granted kind. `hostToken` is the owner's own fresh access token for the
// repo's host — gacb holds it from here on; the owner's own device keeps syncing by proxying through gacb
// too (same store as the invitee, see multiShareStore below), not direct.
export async function createShares(repoUrl: string, hostToken: string, ownerId: string, scope: ShareScope, grants: KindGrant[], endpoint = GACB_ENDPOINT): Promise<ShareInfo[]> {
  return Promise.all(grants.map((g) =>
    call<ShareInfo>(endpoint, '/shares', { repoUrl, folder: BRAND.folder, hostToken, ownerId, mode: 'peer', permission: kindPermission(g, scope) })
  ));
}

export async function createTickOnlyShare(repoUrl: string, hostToken: string, ownerId: string, scope: ShareScope, endpoint = GACB_ENDPOINT): Promise<ShareInfo> {
  const [share] = await createShares(repoUrl, hostToken, ownerId, scope, [{ kind: TICK_KIND!, tick: true }], endpoint);
  return share!;
}

export async function revokeShare(shareId: string, secret: string, endpoint = GACB_ENDPOINT): Promise<void> {
  await call(endpoint, `/shares/${shareId}/revoke`, { secret });
}

export interface GacbJoinIdentity { token?: string | (() => string | Promise<string>); callerId?: string }

// A Store backed by a gacb share: fetch/read/commit all proxy through gacb instead of talking to the git
// host directly. `identity` supplies either a fresh host token (verified shares — never cached beyond one
// join call, gacb itself checks it against the host's /user API) or a self-chosen callerId (anyone-with-
// the-link shares — trusted at face value, pinned for the session at join time).
export function gacbStore(shareId: string, secret: string, identity: GacbJoinIdentity, endpoint = GACB_ENDPOINT): Store {
  let sessionToken: Promise<string> | undefined;
  let pathById = new Map<string, string>();

  async function join(): Promise<string> {
    const token = typeof identity.token === 'function' ? await identity.token() : identity.token;
    const { sessionToken: t } = await call<{ sessionToken: string }>(endpoint, `/shares/${shareId}/join`, { secret, token, callerId: identity.callerId });
    return t;
  }

  async function proxy<T>(op: string, opArgs?: unknown): Promise<T> {
    sessionToken ??= join();
    let token = await sessionToken;
    try {
      return await call<T>(endpoint, `/shares/${shareId}/proxy`, { sessionToken: token, secret, op, opArgs });
    } catch (e) {
      if (e instanceof Error && e.message.includes('unauthorized')) {
        sessionToken = join();
        token = await sessionToken;
        return call<T>(endpoint, `/shares/${shareId}/proxy`, { sessionToken: token, secret, op, opArgs });
      }
      throw e;
    }
  }

  return {
    host: 'gacb',
    capabilities: { createOnEmpty: false, concurrency: 'branch' as const },
    async repoInfo() {
      return { defaultBranch: 'main', canWrite: true };
    },
    async ensureBranch() {
      return false; // gacb proxies to an existing repo/branch the owner already set up
    },
    async fetch() {
      const snap = await proxy<{ revision: string | null; files: Record<string, string> }>('read');
      pathById = new Map(Object.entries(snap.files).map(([path, id]) => [id, path]));
      return snap;
    },
    async read(id: string) {
      const path = pathById.get(id);
      if (!path) throw new Error(`gacb read: unknown content id ${id}`);
      const { files } = await proxy<{ files: Record<string, string> }>('readFiles', { paths: [path] });
      const text = files[path];
      if (text === undefined) throw new Error(`gacb read: ${path} no longer exists`);
      return text;
    },
    async commit(expected: string | null, changes: Record<string, string | null>, message?: string) {
      return proxy<string>('write', { changes, message, expectedRevision: expected });
    },
  };
}

export interface JoinedShare { shareId: string; secret: string }

// A gacb link can bundle several shares (one per granted kind, see createShares). syncFiles (git-as-
// backend/merge) only ever talks to one Store with one opaque revision and one id-namespace — this wraps N
// gacbStores as one Store, routing each file to whichever underlying share's own fetch() actually reports
// it (a share only ever reports the one file its permission's path rule matches), and composing their
// revisions/ids so each stays wholly on its own side: a conflict or write on one share can never touch
// another's revision, since syncFiles only ever compares/round-trips these strings, never parses them.
export function multiShareStore(shares: JoinedShare[], identity: GacbJoinIdentity, endpoint = GACB_ENDPOINT): Store {
  const stores = shares.map((s) => gacbStore(s.shareId, s.secret, identity, endpoint));
  let storeByPath = new Map<string, Store>();

  return {
    host: 'gacb',
    capabilities: { createOnEmpty: false, concurrency: 'branch' as const },
    async repoInfo() {
      return { defaultBranch: 'main', canWrite: true };
    },
    async ensureBranch() {
      return false;
    },
    async fetch() {
      const snaps = await Promise.all(stores.map((s) => s.fetch()));
      const files: Record<string, string> = {};
      const revisions: Record<string, string | null> = {};
      storeByPath = new Map();
      snaps.forEach((snap, i) => {
        revisions[shares[i]!.shareId] = snap.revision;
        for (const [path, id] of Object.entries(snap.files)) {
          files[path] = `${i}:${id}`;
          storeByPath.set(path, stores[i]!);
        }
      });
      return { revision: JSON.stringify(revisions), files };
    },
    async read(id: string) {
      const [i, ...rest] = id.split(':');
      const store = stores[Number(i)];
      if (!store) throw new Error(`gacb read: unknown share index ${i}`);
      return store.read(rest.join(':'));
    },
    async commit(expected: string | null, changes: Record<string, string | null>, message?: string) {
      const revisions = expected ? (JSON.parse(expected) as Record<string, string | null>) : {};
      const byStore = new Map<Store, Record<string, string | null>>();
      for (const [path, text] of Object.entries(changes)) {
        const store = storeByPath.get(path);
        if (!store) throw new Error(`gacb commit: ${path} is not covered by any joined share`);
        (byStore.get(store) ?? byStore.set(store, {}).get(store)!)[path] = text;
      }
      const results = await Promise.all(stores.map(async (store, i) => {
        const own = byStore.get(store);
        if (!own) return revisions[shares[i]!.shareId] ?? null;
        return store.commit(revisions[shares[i]!.shareId] ?? null, own, message);
      }));
      const next = Object.fromEntries(stores.map((_, i) => [shares[i]!.shareId, results[i] ?? null]));
      return JSON.stringify(next);
    },
  };
}

// ---- sync.ts integration ----
// Kept here, not inlined in sync.ts, so sync.ts (a starter-managed file, see starter.json) only ever needs
// one import and one small branch per hook — removing gacb from an app built on this starter is: delete
// this file, delete views/gacb/, delete scripts/check-gacb.mjs, and remove the few `cfg.kind === 'gacb'`
// branches sync.ts/views still carry (none of which import anything from here once this file is gone).

// One joined share per granted kind (see createShares/KindGrant above), bundled under one link. `grant` is
// what this share actually allows — known at share-creation time, carried in the link so this device
// doesn't need an extra round trip to ask gacb what each share is for before it can scope its own sync to
// it, or decide which UI controls (add/delete/tick) the grant can actually back.
export interface GacbShareRef extends JoinedShare { grant: KindGrant }
// A share received from someone else via gacb: no repo/token of our own, just the joined shares. `provider`
// (verified shares) is this device's own sign-in, used to prove our identity to gacb on join; `callerId`
// (anyone-with-the-link shares) is the self-chosen name used instead.
export interface GacbConfig { kind: 'gacb'; shares: GacbShareRef[]; provider?: ProviderId; callerId?: string }

export const gacbConfigured = (c: GacbConfig) => c.shares.length > 0 && !!(c.provider || c.callerId);

// sync.ts's storeFor, for a GacbConfig: one multiShareStore per distinct set of joined shares, cached like
// every other store there (see sync.ts's own `stores` map for the direct-repo case).
const gacbStores = new Map<string, Promise<Store>>();
export function gacbStoreFor(c: GacbConfig, freshToken: (p: ProviderId) => () => Promise<string>): Promise<Store> {
  const key = `gacb\n${c.shares.map((s) => `${s.shareId}:${s.secret}`).join(',')}`;
  let s = gacbStores.get(key);
  if (!s) {
    const identity = c.provider ? { token: freshToken(c.provider) } : { callerId: c.callerId };
    s = Promise.resolve(multiShareStore(c.shares, identity));
    gacbStores.set(key, s);
  }
  return s;
}

// sync.ts's syncNow, for a GacbConfig: only ever syncs the kinds its joined shares were granted — never
// README.md or any other kind, which no joined share's permission has an op for and would reject.
export const gacbOnly = (c: GacbConfig) => c.shares.map((s) => FILE(s.grant.kind));
