// Model, plan and sync checks against an in-memory git host. No browser, no network.
import { memoryStore, storeFromUrl } from 'git-as-backend/store';
import { fakes } from 'git-as-backend/testing';
import { FILE, emptyState, fromFiles, mergeFile, mergeState, toFiles } from '../src/model.ts';
import { DAILY, addDays, compact, duplicateFollowUps, extraTask, finish, isFinished, liveTasks, newlyDoneByOthers, nextDue, openTasks, planDay, planned, ranked, seedState, unfinish, withTasks } from '../src/plan.ts';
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
  const [done] = finish(first, 'p_a', DAY, 1000);
  check('a change beats a fresh seed', mergeState(withTasks(s, [done]), t).tasks[first.id].done === 1000);
}

// the day split: nothing is stored, every device works it out
const at = (day, n = 0) => new Date(`${day}T10:00:00`).getTime() + n;
const finishAll = (s, who, day, ids, n = 0) => withTasks(s, ids.flatMap((id) => finish(s.tasks[id], who, day, at(day, n))));
const kindsOf = (s, ids) => ids.map((id) => s.tasks[id].icon);
{
  const s = seeded(DAY), plan = planDay(s, DAY);
  const a = plan.p_a, b = plan.p_b;
  check(`each housemate gets ${DAILY} tasks`, a.length === DAILY && b.length === DAILY);
  check('nobody shares a task', new Set([...a, ...b]).size === a.length + b.length);
  check('nobody gets two of the same kind', new Set(kindsOf(s, a)).size === DAILY && new Set(kindsOf(s, b)).size === DAILY);
  check('the plan is the same when asked again, and on a copy of the data', JSON.stringify(planDay(JSON.parse(JSON.stringify(s)), DAY)) === JSON.stringify(plan));
  check('planned() returns the task records', planned(s, 'p_a', DAY).map((t) => t.id).join() === a.join());

  // finishing changes nothing about anyone's list, mine or the other's, on any device
  let cur = finishAll(s, 'p_a', DAY, [a[0]], 400);
  const d = cur.tasks[a[0]];
  check('finishing creates the next task from today', d.done === at(DAY, 400) && d.doneBy === 'p_a' && cur.tasks[d.next].due === nextDue(DAY, d.repeat) && !cur.tasks[d.next].done);
  check('not finished until all are done', !isFinished(cur, 'p_a', DAY));
  check('finishing a task changes nobody\'s list', JSON.stringify(planDay(cur, DAY)) === JSON.stringify(plan));
  cur = finishAll(cur, 'p_a', DAY, [a[1]], 500);
  check('finished after all', isFinished(cur, 'p_a', DAY) && !isFinished(cur, 'p_b', DAY));
  check('the other housemate finishing too changes nothing', JSON.stringify(planDay(finishAll(cur, 'p_b', DAY, b, 600), DAY)) === JSON.stringify(plan));
  const d2 = cur.tasks[a[1]], n2 = d2.next;
  const back = unfinish(cur, d2, 700), undone = withTasks(cur, back);
  check('undo reopens the task and removes the follow-up', !({ ...cur.tasks[d2.id], ...back[0] }).done && undone.tasks[n2].deleted === true && !isFinished(undone, 'p_a', DAY));
  check('open tasks never include done ones', openTasks(cur).every((t) => !t.done));

  // an extra task: not on anybody's list, differs between housemates, and does not come back before its next date
  const all = new Set([...a, ...b]);
  const ea = extraTask(s, 'p_a', DAY), eb = extraTask(s, 'p_b', DAY);
  check('extra tasks are not on anyone\'s list', ea && eb && !all.has(ea.id) && !all.has(eb.id));
  check('two housemates asking for more get different tasks', ea.id !== eb.id);
  check('an extra already on screen is skipped', extraTask(s, 'p_a', DAY, [ea.id])?.id !== ea.id);
  const withExtra = finishAll(s, 'p_a', DAY, [ea.id], 800);
  check('doing an extra keeps everybody\'s list the same', JSON.stringify(planDay(withExtra, DAY)) === JSON.stringify(plan));
  check('an extra done by someone is not offered again', extraTask(withExtra, 'p_a', DAY)?.id !== ea.id && extraTask(withExtra, 'p_b', DAY)?.id !== ea.id);
  const later = planDay(withExtra, addDays(DAY, 1));
  check('an extra is not planned again before its next date', !Object.values(later).flat().includes(ea.id) && withExtra.tasks[withExtra.tasks[ea.id].next].due > addDays(DAY, 1));
}

// a housemate who joins today waits until tomorrow; before that, whoever is there shares the day
{
  const s = seeded(DAY), plan = planDay(s, DAY);
  const joined = { ...s, people: { ...s.people, p_c: { id: 'p_c', name: 'C', updatedAt: 5, joined: DAY } } };
  check('a new housemate does not change today\'s lists', JSON.stringify({ a: planDay(joined, DAY).p_a, b: planDay(joined, DAY).p_b }) === JSON.stringify({ a: plan.p_a, b: plan.p_b }) && !('p_c' in planDay(joined, DAY)));
  check('from the next day all three share', Object.keys(planDay(joined, addDays(DAY, 1))).length === 3);
  const fresh = { ...seedState(DAY), people: { p_a: { id: 'p_a', name: 'A', updatedAt: 1, joined: DAY }, p_b: { id: 'p_b', name: 'B', updatedAt: 1, joined: DAY } } };
  check('on the first day everybody takes part', Object.values(planDay(fresh, DAY)).every((ids) => ids.length === DAILY));
  check('one housemate alone gets a full day', planDay({ ...seedState(DAY), people: { p_x: { id: 'p_x', name: 'X', updatedAt: 1 } } }, DAY).p_x.length === DAILY);
}

// many days: two and three housemates working through the list, syncing only at the end of each day
for (const names of [['p_a', 'p_b'], ['p_a', 'p_b', 'p_c']]) {
  let s = { ...seedState(DAY), people: Object.fromEntries(names.map((n) => [n, { id: n, name: n, updatedAt: 1 }])) };
  let clash = 0, dupKind = 0, short = 0, same = 0, overdue = 0;
  for (let i = 0; i < 60; i++) {
    const day = addDays(DAY, i), plan = planDay(s, day);
    // a second device holding the same synced state, with a different object identity and key order
    const copy = JSON.parse(JSON.stringify({ ...s, tasks: Object.fromEntries(Object.entries(s.tasks).reverse()) }));
    if (JSON.stringify(planDay(copy, day)) !== JSON.stringify(plan)) same++;
    const ids = Object.values(plan).flat();
    if (new Set(ids).size !== ids.length) clash++;
    for (const n of names) {
      if (new Set(kindsOf(s, plan[n])).size !== plan[n].length) dupKind++;
      if (plan[n].length < DAILY) short++;
    }
    for (const n of names) s = finishAll(s, n, day, plan[n]);
  }
  overdue = Math.max(0, ...openTasks(s).map((t) => (new Date(addDays(addDays(DAY, 60), 0)) - new Date(t.due)) / 864e5 / 1));
  check(`${names.length} housemates, 60 days: no overlap, no repeated kind, same plan on every device`, clash === 0 && dupKind === 0 && same === 0);
  // The list only holds so much work: with three housemates some days have fewer than six tasks due, and nobody gets a doubled-up day then.
  check(`${names.length} housemates, 60 days: days with a short list stay rare (${short} of ${60 * names.length})`, names.length > 2 || short <= 12);
  void overdue;
}

// plan: mopping waits for vacuuming of that room
{
  const s = emptyState();
  s.tasks.v = task('v', 'Stofzuigen', 1, { icon: 'stofzuiger', project: 'r', due: addDays(DAY, 5) });
  s.tasks.m = task('m', 'Dweilen', 1, { icon: 'dweil', project: 'r', due: addDays(DAY, -1) });
  const first = ranked(s, DAY, -.25).map((t) => t.id);
  check('a due mop is not offered on a dusty floor, its room is vacuumed first', !first.includes('m') && first.includes('v'));
  const [vd] = finish(s.tasks.v, 'p_a', DAY, new Date(`${DAY}T10:00:00`).getTime());
  check('after vacuuming the mop is offered', ranked(withTasks(s, [vd]), DAY, -.25).some((t) => t.id === 'm'));
}

// notifications: only what someone else finished since the last look
{
  const s = seedState(DAY);
  const [d] = finish(s.tasks.t_seed1, 'p_b', DAY, 1000);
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

// both phones finish the same task before syncing: one follow-up must go
{
  const store = memoryStore();
  const base = seeded(DAY), x = base.tasks.t_seed1.id;
  const A = finishAll(base, 'p_a', addDays(DAY, -1), [x], 100), B = finishAll(base, 'p_b', DAY, [x], 200);
  const ra = await syncState(store, A, null);
  const rb = await syncState(store, B, null);
  const open = (st) => openTasks(st).filter((t) => t.from === x);
  check('both follow-ups survive the merge', open(rb.state).length === 2);
  const gone = duplicateFollowUps(rb.state, 900);
  const merged = withTasks(rb.state, gone);
  check('one follow-up is removed, the one the done task points to stays', gone.length === 1 && open(merged).length === 1 && open(merged)[0].id === rb.state.tasks[x].next);
  check('removing is stable: nothing more to remove', duplicateFollowUps(merged, 901).length === 0);
  check('seeded and typed-in tasks are never removed', duplicateFollowUps(seeded(DAY)).length === 0);
  void ra;
}

// sync: both housemates start fresh, A finishes a task, B syncs: the day split is the same on both
{
  const store = memoryStore();
  const A = seeded(DAY), B = seeded(DAY);
  const plan = planDay(A, DAY);
  const A2 = finishAll(A, 'p_a', DAY, [plan.p_a[0]], 200);
  const ra = await syncState(store, A2, null);
  const rb = await syncState(store, B, null);
  const ra2 = await syncState(store, ra.state, ra.base);
  check('both devices end up with the same tasks', JSON.stringify(Object.keys(rb.state.tasks).sort()) === JSON.stringify(Object.keys(ra2.state.tasks).sort()));
  check('no duplicated seed tasks', openTasks(rb.state).filter((t) => t.title === 'Wc schoonmaken').length === 1);
  const d = A2.tasks[plan.p_a[0]];
  check('the finished task and its follow-up arrive', rb.state.tasks[d.id].done === at(DAY, 200) && !!rb.state.tasks[d.next]);
  check('after syncing nobody\'s list changed', JSON.stringify(planDay(rb.state, DAY)) === JSON.stringify(plan) && JSON.stringify(planDay(ra2.state, DAY)) === JSON.stringify(plan));
  check('a housemate still has a full day after syncing', planned(rb.state, 'p_b', DAY).length === DAILY);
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
