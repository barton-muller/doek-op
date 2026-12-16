// Mode 2 proof: an owner's tasks.json shared tick-only through git-as-backend-central (gacb), end to end
// through this app's own client code (src/gacb.ts's gacbStore, src/sync.ts's SyncConfig dispatch), against
// the real gacb Worker handler (not a reimplementation of it) and a fake GitLab server (git-as-backend/
// testing). No network: global fetch is stubbed for the gacb endpoint only, routing straight into the
// Worker's own fetch(request, env) — the same function a real HTTP request would hit.
//
// Not part of `npm test`/CI: this needs git-as-backend-central checked out as a sibling folder (it is not
// a package dependency of this starter — most apps built from it have nothing to do with gacb), so run
// `npm install git-as-backend-central@file:../git-as-backend-central --no-save` once before `npm run test:gacb`.
import assert from 'node:assert/strict';
import { fakes } from 'git-as-backend/testing';
import worker from 'git-as-backend-central';
import { fakeKV } from 'git-as-backend-central/test/fake-kv.mjs';
import { gacbStore, multiShareStore, createShares, revokeShare, tickOnlyPermission } from '../src/gacb.ts';
import { syncState } from '../src/syncCore.ts';
import { emptyState } from '../src/model.ts';

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
let failed = 0;

const ENDPOINT = 'https://gacb.test';
const ORIGIN = 'https://app.test';

// Routes fetch(ENDPOINT + path) into the real Worker handler; routes everything else (the fake GitLab
// server's own URLs, and the host's /user endpoint for identity verification) to `hostFetch`.
function stubFetch(kv, hostFetch) {
  const env = { SHARES: kv, SESSION_SIGNING_SECRET: 'test-signing-secret', ALLOWED_ORIGINS: ORIGIN, fetch: hostFetch };
  const real = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (!url.startsWith(ENDPOINT)) return real(input, init);
    const req = new Request(url.replace(ENDPOINT, 'https://relay.test'), { ...init, headers: { ...init?.headers, Origin: ORIGIN } });
    return worker.fetch(req, env);
  };
  return () => { globalThis.fetch = real; };
}

// A fake fetch answering GitLab's /user (identity verification) on top of the fake server's own git-data routes.
function withUser(server, users) {
  return async (url, init) => {
    const u = new URL(url);
    if (u.pathname === '/api/v4/user') {
      const auth = (init?.headers?.Authorization || '').replace(/^Bearer /, '');
      const user = users[auth];
      return user ? new Response(JSON.stringify(user), { status: 200 }) : new Response(JSON.stringify({}), { status: 401 });
    }
    return server.fetch(url, init);
  };
}

test('Mode 2 demo: invitee can tick a task through gacbStore, but cannot add, rename or delete one', async () => {
  const kv = fakeKV();
  const server = fakes.gitlab();
  server.seed({ 'tasks.json': JSON.stringify({ milk: { id: 'milk', updatedAt: 1, text: 'Buy milk', done: false } }) });
  const hostFetch = withUser(server, { 'owner-token': { id: 1, username: 'owner' }, 'friend-token': { id: 2, username: 'friend' } });
  const unstub = stubFetch(kv, hostFetch);
  try {
    const createRes = await fetch(`${ENDPOINT}/shares`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoUrl: `${server.origin}/${server.repo}.git`, hostToken: 'owner-token', ownerId: 'owner', mode: 'peer', permission: tickOnlyPermission('verified') }),
    });
    const { shareId, secret } = await createRes.json();
    assert.ok(shareId && secret);

    const store = gacbStore(shareId, secret, { token: () => 'friend-token' }, ENDPOINT);
    const only = ['tasks.json'];
    const out1 = await syncState(store, emptyState(), null, only);
    assert.equal(out1.state.tasks.milk.done, false, 'starts untouched');

    // Tick it off, as the invitee would via Tasks.tsx's checkbox.
    const local2 = { ...out1.state, tasks: { ...out1.state.tasks, milk: { ...out1.state.tasks.milk, done: true, updatedAt: Date.now() } } };
    const out2 = await syncState(store, local2, out1.base, only);
    assert.equal(out2.state.tasks.milk.done, true, 'tick is accepted');

    // Try to rename it (setField on a field the permission never granted) — rejected, task unchanged on the host.
    const local3 = { ...out2.state, tasks: { ...out2.state.tasks, milk: { ...out2.state.tasks.milk, text: 'Buy oat milk', updatedAt: Date.now() } } };
    await assert.rejects(() => syncState(store, local3, out2.base, only));

    // Try to add a new task (addRecord, never granted) — also rejected.
    const local4 = { ...out2.state, tasks: { ...out2.state.tasks, bread: { id: 'bread', updatedAt: Date.now(), text: 'Buy bread', done: false } } };
    await assert.rejects(() => syncState(store, local4, out2.base, only));

    // Try to delete it (removeRecord, never granted) — also rejected.
    const local5 = { ...out2.state, tasks: { ...out2.state.tasks, milk: { ...out2.state.tasks.milk, deleted: true, updatedAt: Date.now() } } };
    await assert.rejects(() => syncState(store, local5, out2.base, only));

    // The host itself still only has the tick, none of the rejected writes landed.
    const final = JSON.parse(server.files()['tasks.json']);
    assert.equal(final.milk.done, true);
    assert.equal(final.milk.text, 'Buy milk');
    assert.equal(Object.keys(final).length, 1);
  } finally {
    unstub();
  }
});

test('Mode 2 demo: an unverified token (host rejects it) cannot join the share at all', async () => {
  const kv = fakeKV();
  const server = fakes.gitlab();
  server.seed({ 'tasks.json': '{}' });
  const hostFetch = withUser(server, { 'owner-token': { id: 1, username: 'owner' } });
  const unstub = stubFetch(kv, hostFetch);
  try {
    const createRes = await fetch(`${ENDPOINT}/shares`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoUrl: `${server.origin}/${server.repo}.git`, hostToken: 'owner-token', ownerId: 'owner', mode: 'peer', permission: tickOnlyPermission('verified') }),
    });
    const { shareId, secret } = await createRes.json();
    const store = gacbStore(shareId, secret, { token: () => 'not-a-real-token' }, ENDPOINT);
    await assert.rejects(() => syncState(store, emptyState(), null, ['tasks.json']));
  } finally {
    unstub();
  }
});

test('Mode 2 demo, anyone-with-the-link scope: joins with a self-chosen name, no sign-in needed', async () => {
  const kv = fakeKV();
  const server = fakes.gitlab();
  server.seed({ 'tasks.json': JSON.stringify({ milk: { id: 'milk', updatedAt: 1, text: 'Buy milk', done: false } }) });
  const unstub = stubFetch(kv, server.fetch);
  try {
    const createRes = await fetch(`${ENDPOINT}/shares`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoUrl: `${server.origin}/${server.repo}.git`, hostToken: 'owner-token', ownerId: 'owner', mode: 'peer', permission: tickOnlyPermission('anyone') }),
    });
    const { shareId, secret } = await createRes.json();
    const store = gacbStore(shareId, secret, { callerId: 'flatmate' }, ENDPOINT);
    const only = ['tasks.json'];
    const out1 = await syncState(store, emptyState(), null, only);
    const local2 = { ...out1.state, tasks: { ...out1.state.tasks, milk: { ...out1.state.tasks.milk, done: true, updatedAt: Date.now() } } };
    const out2 = await syncState(store, local2, out1.base, only);
    assert.equal(out2.state.tasks.milk.done, true);
  } finally {
    unstub();
  }
});

test('Mode 2 demo: share is folder-scoped, matching where this app keeps its real data (BRAND.folder)', async () => {
  const kv = fakeKV();
  const server = fakes.gitlab();
  // The real app's own direct sync writes under BRAND.folder (src/sync.ts), not the repo root — a share
  // that forgets to pass `folder` through would read/write the wrong, nonexistent file and fail.
  server.seed({ 'md3-starter/tasks.json': JSON.stringify({ milk: { id: 'milk', updatedAt: 1, text: 'Buy milk', done: false } }) });
  const hostFetch = withUser(server, { 'owner-token': { id: 1, username: 'owner' }, 'friend-token': { id: 2, username: 'friend' } });
  const unstub = stubFetch(kv, hostFetch);
  try {
    const createRes = await fetch(`${ENDPOINT}/shares`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoUrl: `${server.origin}/${server.repo}.git`, folder: 'md3-starter', hostToken: 'owner-token', ownerId: 'owner', mode: 'peer', permission: tickOnlyPermission('verified') }),
    });
    const { shareId, secret } = await createRes.json();
    assert.ok(shareId && secret);

    const store = gacbStore(shareId, secret, { token: () => 'friend-token' }, ENDPOINT);
    const only = ['tasks.json'];
    const out1 = await syncState(store, emptyState(), null, only);
    assert.equal(out1.state.tasks.milk.done, false, 'reads the real, folder-scoped file');

    const local2 = { ...out1.state, tasks: { ...out1.state.tasks, milk: { ...out1.state.tasks.milk, done: true, updatedAt: Date.now() } } };
    await syncState(store, local2, out1.base, only);

    const final = JSON.parse(server.files()['md3-starter/tasks.json']);
    assert.equal(final.milk.done, true, 'write lands in the folder-scoped file, not the repo root');
  } finally {
    unstub();
  }
});

test('Mode 2 demo: one link bundles two kinds (tasks tick, items create) as one multiShareStore', async () => {
  const kv = fakeKV();
  const server = fakes.gitlab();
  server.seed({
    'md3-starter/tasks.json': JSON.stringify({ milk: { id: 'milk', updatedAt: 1, text: 'Buy milk', done: false } }),
    'md3-starter/items.json': '{}',
  });
  const hostFetch = withUser(server, { 'owner-token': { id: 1, username: 'owner' }, 'friend-token': { id: 2, username: 'friend' } });
  const unstub = stubFetch(kv, hostFetch);
  try {
    const shares = await createShares(`${server.origin}/${server.repo}.git`, 'owner-token', 'owner', 'verified',
      [{ kind: 'tasks', tick: true }, { kind: 'items', create: true }], ENDPOINT);
    assert.equal(shares.length, 2);

    const store = multiShareStore(shares, { token: () => 'friend-token' }, ENDPOINT);
    const only = ['tasks.json', 'items.json'];
    const out1 = await syncState(store, emptyState(), null, only);
    assert.equal(out1.state.tasks.milk.done, false);

    // Tick the task (granted) and add an item (granted) in the same sync.
    const local2 = {
      ...out1.state,
      tasks: { ...out1.state.tasks, milk: { ...out1.state.tasks.milk, done: true, updatedAt: Date.now() } },
      items: { ...out1.state.items, soap: { id: 'soap', updatedAt: Date.now(), name: 'Soap', note: '', icon: 'home' } },
    };
    const out2 = await syncState(store, local2, out1.base, only);
    assert.equal(out2.state.tasks.milk.done, true, 'tick on the tasks share lands');
    assert.equal(out2.state.items.soap.name, 'Soap', 'add on the items share lands');

    // Try to rename the task (never granted on the tasks share) — rejected; the earlier successful writes stand.
    const local3 = { ...out2.state, tasks: { ...out2.state.tasks, milk: { ...out2.state.tasks.milk, text: 'Buy oat milk', updatedAt: Date.now() } } };
    await assert.rejects(() => syncState(store, local3, out2.base, only));

    const finalTasks = JSON.parse(server.files()['md3-starter/tasks.json']);
    const finalItems = JSON.parse(server.files()['md3-starter/items.json']);
    assert.equal(finalTasks.milk.done, true);
    assert.equal(finalTasks.milk.text, 'Buy milk');
    assert.equal(finalItems.soap.name, 'Soap');
  } finally {
    unstub();
  }
});

test('Mode 2 demo: a revoked share can no longer be joined', async () => {
  const kv = fakeKV();
  const server = fakes.gitlab();
  server.seed({ 'md3-starter/tasks.json': '{}' });
  const hostFetch = withUser(server, { 'owner-token': { id: 1, username: 'owner' }, 'friend-token': { id: 2, username: 'friend' } });
  const unstub = stubFetch(kv, hostFetch);
  try {
    const [share] = await createShares(`${server.origin}/${server.repo}.git`, 'owner-token', 'owner', 'verified', [{ kind: 'tasks', tick: true }], ENDPOINT);
    await revokeShare(share.shareId, share.secret, ENDPOINT);
    const store = gacbStore(share.shareId, share.secret, { token: () => 'friend-token' }, ENDPOINT);
    await assert.rejects(() => syncState(store, emptyState(), null, ['tasks.json']));
  } finally {
    unstub();
  }
});

for (const { name, fn } of tests) {
  try { await fn(); console.log(`ok   ${name}`); } catch (e) { console.log(`FAIL ${name}`); console.error(e); failed++; }
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
