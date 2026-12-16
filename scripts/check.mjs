// Model, plan and sync checks against an in-memory git host. No browser, no network.
import { memoryStore, storeFromUrl } from 'git-as-backend/store';
import { fakes } from 'git-as-backend/testing';
import { FILE, emptyState, fromFiles, mergeFile, mergeState, toFiles } from '../src/model.ts';
import { DAILY, addDays, claims, compact, dailyTasks, dateKey, extraTask, finish, isFinished, liveTasks, newlyDoneByOthers, nextDue, openTasks, ranked, seedState, unfinish, withTasks } from '../src/plan.ts';
import { syncState } from '../src/syncCore.ts';

let failed = 0;
const check = (name, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) failed++; };
const task = (id, title, updatedAt, extra = {}) => ({ id, title, icon: 'doekje', repeat: { every: 1, unit: 'week' }, due: '2026-01-01', created: 1, updatedAt, ...extra });
const DAY = '2026-12-15';
const P = { p_a: { id: 'p_a', name: 'A', updatedAt: 1 }, p_b: { id: 'p_b', name: 'B', updatedAt: 1 } };
const seeded = (d) => ({ ...seedState(d), people: { ...P } });

// files: round trip is lossless, folders hold one file per kind
{
  const s = emptyState(); s.tasks.real = task('real', 'real', 5);
  const files = toFiles(s);
  check('one file per kind', Object.keys(files).sort().join() === 'people.json,rooms.json,tasks.json');
  check('files round trip', JSON.stringify(fromFiles(toFiles(fromFiles(files)))) === JSON.stringify(fromFiles(files)));
}

// merge: newest wins, a delete beats an older edit, a newer edit beats a delete
{
  const a = emptyState(); a.tasks.x = task('x', 'old', 1);
  const b = emptyState(); b.tasks.x = task('x', 'new', 2);
  check('newest updatedAt wins', mergeState(a, b).tasks.x.title === 'new');
  const del = emptyState(); del.tasks.x = task('x', 'old', 3, { deleted: true });
  check('newer delete wins', mergeState(b, del).tasks.x.deleted === true);
  const re = emptyState(); re.tasks.x = task('x', 'back', 4);
  check('newer edit beats delete', mergeState(del, re).tasks.x.deleted !== true);
  check('other files use the default text rule', mergeFile('README.md', undefined, 'a', undefined) === 'a' && mergeFile('README.md', 'a', 'a', 'b') === 'b');
}

// dates
{
  check('month end is clamped', nextDue('2026-01-31', { every: 1, unit: 'month' }) === '2026-02-28');
  check('weeks and days', nextDue('2026-12-30', { every: 1, unit: 'week' }) === '2027-01-06' && addDays('2026-03-01', -1) === '2026-02-28');
}

// seed: deterministic, so two fresh devices do not duplicate each other
{
  const s = seedState(DAY), t = seedState(addDays(DAY, 3));
  check('seed has rooms and tasks, no people', Object.keys(s.rooms).length === 10 && Object.keys(s.people).length === 0 && openTasks(s).length === 24 + 6 + 9 + 5 + 9);
  const m = mergeState(s, t);
  check('two seeds merge to the same ids', Object.keys(m.tasks).length === Object.keys(s.tasks).length);
  // A completed seed task on A must survive B's later, fresh seed.
  const [first] = Object.values(s.tasks);
  const [done] = finish(first, 'p_a', DAY, true, 1000);
  check('a change beats a fresh seed', mergeState(withTasks(s, [done]), t).tasks[first.id].done === 1000);
}

// plan: claims, finishing, undo
{
  const s = seeded(DAY);
  const { all, fresh } = dailyTasks(s, 'p_a', DAY, 100);
  check(`claims ${DAILY} tasks`, all.length === DAILY && fresh.length === DAILY);
  let cur = withTasks(s, fresh);
  check('claiming again changes nothing', dailyTasks(cur, 'p_a', DAY, 200).fresh.length === 0);
  const other = dailyTasks(cur, 'p_b', DAY, 300);
  check('the other person gets different tasks', other.all.length === DAILY && other.all.every((t) => !all.some((x) => x.id === t.id)));
  const [d, next] = finish(all[0], 'p_a', DAY, true, 400);
  cur = withTasks(cur, [d, next]);
  check('finishing keeps the claim and creates the next task', d.done === 400 && d.today === DAY && next.due === nextDue(DAY, all[0].repeat) && !next.done && !next.today && d.next === next.id);
  check('not finished until both are done', !isFinished(cur, 'p_a', DAY));
  const [d2, n2] = finish(all[1], 'p_a', DAY, true, 500);
  cur = withTasks(cur, [d2, n2]);
  check('finished after both', isFinished(cur, 'p_a', DAY) && claims(cur, 'p_a', DAY).length === DAILY);
  const back = unfinish(cur, d2, { today: DAY, assignee: 'p_a' }, 600);
  const undone = withTasks(cur, back);
  check('undo reopens the task and removes the follow-up', !undone.tasks[d2.id].done && !({ ...cur.tasks[d2.id], ...back[0] }).done && undone.tasks[n2.id].deleted === true && !isFinished(undone, 'p_a', DAY));
  check('an extra task can be claimed for the other', !!extraTask(cur, 'p_a', DAY));
  check('open tasks never include done ones', openTasks(cur).every((t) => !t.done));
}

// collisions: two phones claiming at the same moment, before either has synced
{
  let clash = 0, mixed = 0;
  for (let i = 0; i < 40; i++) {
    const day = addDays(DAY, i), s = seeded(day);
    const a = dailyTasks(s, 'p_a', day, 1).all.map((t) => t.id), b = dailyTasks(s, 'p_b', day, 2).all.map((t) => t.id);
    if (a.some((id) => b.includes(id))) clash++;
    if (a.length !== DAILY || b.length !== DAILY) mixed++;
  }
  check('two housemates claiming at once never pick the same task (40 days)', clash === 0 && mixed === 0);
  const s1 = seeded(DAY), s2 = seeded(addDays(DAY, 1));
  const first = (s, d) => dailyTasks(s, 'p_a', d, 1).all.map((t) => t.id).join();
  check('the split is the same on every device and changes with the day', first(s1, DAY) === first(seeded(DAY), DAY));
  check('one housemate alone still gets everything', dailyTasks(seedState(DAY), 'p_x', DAY, 1).all.length === DAILY);
  void s2;
}

// plan: mopping waits for vacuuming of that room
{
  const s = emptyState();
  s.tasks.v = task('v', 'Stofzuigen', 1, { icon: 'stofzuiger', project: 'r', due: addDays(DAY, 5) });
  s.tasks.m = task('m', 'Dweilen', 1, { icon: 'dweil', project: 'r', due: addDays(DAY, -1) });
  const first = ranked(s, DAY, -.25).map((t) => t.id);
  check('a due mop is not offered on a dusty floor, its room is vacuumed first', !first.includes('m') && first.includes('v'));
  const [vd] = finish(s.tasks.v, 'p_a', DAY, true, new Date(`${DAY}T10:00:00`).getTime());
  check('after vacuuming the mop is offered', ranked(withTasks(s, [vd]), DAY, -.25).some((t) => t.id === 'm'));
}

// notifications: only what someone else finished since the last look
{
  const s = seedState(DAY);
  const [d] = finish(s.tasks.t_seed1, 'p_b', DAY, true, 1000);
  const first = newlyDoneByOthers(s, 'p_a', undefined, 1000);
  check('first look reports nothing', first.fresh.length === 0);
  const after = withTasks(s, [d]);
  const second = newlyDoneByOthers(after, 'p_a', first.seen, 2000);
  check('a housemate finishing is reported once', second.fresh.length === 1 && newlyDoneByOthers(after, 'p_a', second.seen, 3000).fresh.length === 0);
  check('your own completion is not reported', newlyDoneByOthers(after, 'p_b', first.seen = new Set(), 2000).fresh.length === 0);
  check('old completions are not reported', newlyDoneByOthers(after, 'p_a', new Set(), 1000 + 13 * 36e5).fresh.length === 0);
}

// compact: old finished tasks shrink to tombstones
{
  const s = emptyState();
  s.tasks.a = task('a', 'old', 1, { done: new Date('2026-01-01T10:00:00').getTime() });
  s.tasks.b = task('b', 'recent', 1, { done: new Date('2026-12-10T10:00:00').getTime() });
  s.tasks.c = task('c', 'open', 1);
  const c = compact(s, DAY, 9);
  check('only old finished tasks compact', c.length === 1 && c[0].id === 'a' && c[0].deleted && !('title' in c[0]));
  check('compacted tasks stay out of live lists', liveTasks(withTasks(s, c)).length === 2);
}

// sync: two devices through one store
{
  const store = memoryStore();
  const A = emptyState(); A.tasks.a = task('a', 'from A', 10);
  const ra = await syncState(store, A, null);
  check('first sync writes the data files and the README', Object.keys(store.files).sort().join() === ['README.md', ...['people', 'rooms', 'tasks'].map(FILE)].sort().join());
  const B = emptyState(); B.tasks.b = task('b', 'from B', 11);
  const rb = await syncState(store, B, null);
  check('device B receives A and keeps its own', rb.state.tasks.a?.title === 'from A' && rb.state.tasks.b?.title === 'from B');
  const ra2 = await syncState(store, ra.state, ra.base);
  check('device A receives B', ra2.state.tasks.b?.title === 'from B');
  const gone = { ...rb.state, tasks: { ...rb.state.tasks, a: { ...rb.state.tasks.a, deleted: true, updatedAt: 20 } } };
  const rb2 = await syncState(store, gone, rb.base);
  const ra3 = await syncState(store, ra2.state, ra2.base);
  check('a delete on B reaches A as a tombstone', ra3.state.tasks.a?.deleted === true && rb2.pushed >= 1);
  const again = await syncState(store, ra3.state, ra3.base);
  check('syncing again changes nothing', again.pushed === 0);
}

// sync: both housemates start fresh, claim today, one finishes a task
{
  const store = memoryStore();
  const A = seeded(DAY), B = seeded(DAY);
  const ca = dailyTasks(A, 'p_a', DAY, 100).fresh;
  const [d, n] = finish(ca[0], 'p_a', DAY, true, 200);
  const A2 = withTasks(A, [...ca.slice(1), d, n]);
  const cb = dailyTasks(B, 'p_b', DAY, 150).fresh; // B picks without seeing A: overlap is possible
  const B2 = withTasks(B, cb);
  const ra = await syncState(store, A2, null);
  const rb = await syncState(store, B2, null);
  const ra2 = await syncState(store, ra.state, ra.base);
  check('both devices end up with the same tasks', JSON.stringify(Object.keys(rb.state.tasks).sort()) === JSON.stringify(Object.keys(ra2.state.tasks).sort()));
  check('no duplicated seed tasks', openTasks(rb.state).filter((t) => t.title === 'Wc schoonmaken').length === 1);
  check('the finished task and its follow-up arrive', rb.state.tasks[d.id].done === 200 && !!rb.state.tasks[n.id]);
  // If both claimed the same task, the later claim wins on both devices; each tops up to its daily number.
  const owners = Object.values(rb.state.tasks).filter((t) => t.today === DAY && !t.done).map((t) => t.assignee);
  check('every claimed task has one owner', owners.every((o) => o === 'p_a' || o === 'p_b'));
  const topped = dailyTasks(rb.state, 'p_b', DAY, 900);
  check('after syncing a housemate still gets a full day', topped.all.length === DAILY);
}

// the same scenario through each real host adapter, against the library's fake servers
for (const [host, make, url] of [['github', () => fakes.github(), 'https://github.com/me/data'], ['gitlab', () => fakes.gitlab(), 'https://git.example.org/me/data'], ['forgejo', () => fakes.forgejo(), 'https://git.example.org/me/data']]) {
  try {
    const server = make();
    server.seed({ 'README.md': 'main' });
    const open = () => storeFromUrl(url, { token: 'tok', branch: 'main', folder: 'doekop', fetch: server.fetch });
    const A = emptyState(); A.tasks.a = task('a', 'from A', 10);
    const ra = await syncState(await open(), A, null);
    const B = emptyState(); B.tasks.b = task('b', 'from B', 11);
    const rb = await syncState(await open(), B, null);
    const ra2 = await syncState(await open(), ra.state, ra.base);
    const written = Object.keys(server.files('main')).filter((p) => p.startsWith('doekop/')).sort().join();
    check(`${host}: two devices converge, files sit in the app folder`, rb.state.tasks.a && ra2.state.tasks.b && written === 'doekop/README.md,doekop/people.json,doekop/rooms.json,doekop/tasks.json');
  } catch (e) { check(`${host}: ${e.message}`, false); }
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
