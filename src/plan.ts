// The cleaning plan: frequencies, seed tasks, who does what today. Pure functions over State, no React or browser APIs,
// so `npm test` runs them in Node. Functions that change data return the records to `put`, they never mutate the state.
import type { Person, Repeat, Room, State, Task } from './model.ts';

export const DAILY = 2; // tasks per person per day
const VACUUM_FRESH_DAYS = 3;
const COMPACT_DAYS = 90;

// key: label, repeat, average days between two runs
export const FREQ: Record<string, [string, Repeat, number]> = {
  tw: ['2x per week', { every: 3, unit: 'day' }, 3],
  w: ['Elke week', { every: 1, unit: 'week' }, 7],
  f: ['Om de 2 weken', { every: 2, unit: 'week' }, 14],
  m: ['Elke maand', { every: 1, unit: 'month' }, 30.4],
  tm: ['Om de 2 maanden', { every: 2, unit: 'month' }, 60.9],
  q: ['Om de 3 maanden', { every: 3, unit: 'month' }, 91.3],
  h: ['Elk half jaar', { every: 6, unit: 'month' }, 182.6],
  y: ['Elk jaar', { every: 1, unit: 'year' }, 365.25],
};
export const freqOf = (t: Pick<Task, 'repeat'>) => Object.keys(FREQ).find((k) => FREQ[k][1].every === t.repeat.every && FREQ[k][1].unit === t.repeat.unit) || 'w';

// sprite id: label, title pattern used to guess the picture, hint
export const KINDS: Record<string, [string, RegExp, string]> = {
  piano: ['Piano', /piano/i, 'Kast en toetsen met een droog of licht vochtig doekje.'],
  lade: ['Lade', /lade\b/i, 'Lege verpakkingen weg, rest ordenen.'],
  papier: ['Papier', /papier|karton/i, 'Naar de papiercontainer.'],
  restafval: ['Restafval', /restafval/i, 'Als hij vol is: wegbrengen, nieuwe zak erin.'],
  statiegeld: ['Statiegeld', /statiegeld|batterij/i, 'Flessen, blikjes en lege batterijen inleveren.'],
  afnemen: ['Afnemen', /stofdoek/i, 'Eerst droog, dan nat.'],
  opruimen: ['Opruimen', /opruim/i, 'Spullen terug op hun plek.'],
  stofzuiger: ['Stofzuigen', /zuig/i, 'Alleen de vloer.'],
  dweil: ['Dweilen', /dweil|mop/i, 'De vloer is al gezogen, dus nat afnemen.'],
  doekje: ['Doekje', /aanrecht|stof|keuken|veeg|poets/i, 'Afnemen en nadrogen.'],
  tafel: ['Tafel', /tafel/i, 'Alles eraf en terug op zijn plek.'],
  vaatwasser: ['Vaatwasser', /vaatwasser/i, 'Uitruimen, inruimen, aanzetten.'],
  wc: ['Wc', /\bwc\b|toilet/i, 'Pot, bril, knop en deurklink.'],
  putje: ['Doucheputje', /putje|afvoer/i, 'Rooster eruit, haren weg, doorspoelen.'],
  douche: ['Douche', /douche|badkamer|wastafel/i, 'Wanden en kraan.'],
  bed: ['Bed', /bed verschonen|matras|laken/i, 'Afhalen, verschonen, opmaken.'],
  wasmachine: ['Was', /\bwas\b|handdoek|gordijn/i, 'Draaien en ophangen.'],
  afval: ['Afval', /gft|afval|vuil|prullen|container|glas/i, 'Wegbrengen en nieuwe zak erin.'],
  trap: ['Trap', /trap/i, 'Van boven naar beneden.'],
  balkonhek: ['Balkonhek', /balkon|hek/i, 'Sopje erover en nadrogen.'],
  spiegel: ['Spiegels', /spiegel/i, 'Streeploos.'],
  ramen: ['Ramen', /raam|ramen/i, 'Binnen en buiten.'],
  magnetron: ['Magnetron', /magnetron/i, 'Kom water erin, dan uitvegen.'],
  voordeur: ['Voordeur', /deur/i, 'Deur, klink en brievenbus.'],
  kast: ['Kast', /kledingkast|gangkast|bovenkant/i, 'Kleine ronde, niet de hele kast perfect.'],
  koelkast: ['Koelkast', /koelkast|vriezer/i, 'Oude spullen weg, planken afnemen.'],
  oven: ['Oven', /oven|fornuis|kookplaat/i, 'Laten inweken, dan uitvegen.'],
  afwas: ['Afwas', /afwas|servies/i, 'Wassen, drogen, opruimen.'],
};
const ORDER = ['trap', 'piano', 'afnemen', 'lade', 'kast', 'statiegeld', 'restafval', 'papier', 'opruimen', 'vaatwasser', 'tafel', 'putje', 'magnetron', 'koelkast', 'balkonhek', 'spiegel', 'voordeur', 'ramen', 'bed', 'wc', 'douche', 'afwas', 'oven', 'stofzuiger', 'dweil', 'wasmachine', 'afval', 'doekje'];
export const guess = (title: string) => ORDER.find((k) => KINDS[k][1].test(title)) || 'doekje';

// Tasks that run once per room. After one is done, the others of the same kind can be ticked off too ("Ik heb meer kamers afgenomen").
export const PER_ROOM: Record<string, [string, string]> = {
  afnemen: ['Stofdoekje en nat doekje', 'Ik heb meer kamers afgenomen'],
  opruimen: ['Algemeen opruimen', 'Ik heb meer kamers opgeruimd'],
  stofzuiger: ['Stofzuigen', 'Ik heb meer kamers gestofzuigd'],
  dweil: ['Dweilen', 'Ik heb meer kamers gedweild'],
};

// ---- dates: local calendar days as "YYYY-MM-DD" ----
export const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const keyToDate = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (k: string, n: number) => { const d = keyToDate(k); d.setDate(d.getDate() + n); return dateKey(d); };
export const diffDays = (a: string, b: string) => Math.round((keyToDate(a).getTime() - keyToDate(b).getTime()) / 864e5);
export function nextDue(from: string, r: Repeat): string {
  if (r.unit === 'day') return addDays(from, r.every);
  if (r.unit === 'week') return addDays(from, 7 * r.every);
  const d = keyToDate(from);
  const n = new Date(d.getFullYear(), d.getMonth() + r.every * (r.unit === 'month' ? 1 : 12), 1, 12);
  n.setDate(Math.min(d.getDate(), new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate()));
  return dateKey(n);
}

// ---- reading the state ----
export const liveTasks = (s: State) => Object.values(s.tasks).filter((t) => !t.deleted);
export const openTasks = (s: State) => liveTasks(s).filter((t) => !t.done);
export const roomsOf = (t: Task) => t.rooms || (t.project ? [t.project] : []);
export const roomName = (s: State, t: Task) => roomsOf(t).map((id, i) => { const n = s.rooms[id]?.name || ''; return i ? n.toLowerCase() : n; }).join(', ').replace(/, ([^,]*)$/, ' en $1');
export const label = (s: State, t: Task) => (roomName(s, t) ? `${t.title} ${roomName(s, t).toLowerCase()}` : t.title);
export const people = (s: State): Person[] => Object.values(s.people).filter((p) => !p.deleted).sort((a, b) => (a.id < b.id ? -1 : 1));
export const rooms = (s: State): Room[] => Object.values(s.rooms).filter((r) => !r.deleted).sort((a, b) => (a.id < b.id ? -1 : 1));

// ---- seed (people are not seeded: each person types their name on their own device) ----
// deterministic ids, so two devices that both seed produce the same records and merge without duplicates ----
const ROOM_NAMES = ['Woonkamer', 'Slaapkamer', 'Alkoof', 'Badkamer', 'Wc', 'Gang', 'Werkkamer', 'Keuken', 'Gang beneden', 'Balkon'];
// Rooms by index in ROOM_NAMES, frequencies as chosen by the housemates.
const ROOM_PLAN: Record<string, (string | number)[][]> = {
  afnemen: [['f', 1], ['f', 5], ['f', 7], ['f', 0], ['f', 3], ['f', 8]],
  opruimen: [['w', 7], ['w', 6], ['w', 0], ['w', 1], ['m', 9], ['m', 8], ['m', 5], ['f', 3], ['f', 2]],
  stofzuiger: [['f', 1, 2, 3], ['f', 0, 6], ['f', 7, 5, 4], ['f', 8], ['tm', 9]],
  dweil: [['f', 4], ['f', 3], ['m', 7], ['m', 1], ['h', 0], ['h', 2], ['h', 5], ['h', 6], ['h', 8]],
};
const SEED: [string, string][] = [['Aanrecht schoonmaken', 'tw'], ['Vaatwasser uit- en inruimen en aanzetten', 'tw'], ['Tafel leegruimen', 'tw'], ['Was draaien en ophangen', 'tw'], ['GFT wegbrengen', 'w'], ['Restafval wegbrengen', 'f'], ['Papier wegbrengen', 'm'], ['Statiegeld en lege batterijen wegbrengen', 'm'], ['Wc schoonmaken', 'f'], ['Douche schrobben', 'f'], ['Trap stofzuigen', 'm'], ['Bed verschonen', 'm'], ['Spiegels schoonmaken', 'm'], ['Magnetron schoonmaken', 'm'], ['Piano afnemen met doekje', 'm'], ['Koelkast leeghalen en schoonmaken', 'tm'], ['Badkamerlade opruimen', 'q'], ['Gangkast hal beneden opruimen', 'q'], ['Ramen lappen', 'q'], ['Voordeur schoonmaken', 'q'], ['Balkonhek schoonmaken', 'q'], ['Doucheputje schoonmaken', 'q'], ['Bovenkant kledingkast schoonmaken', 'q'], ['Oven reinigen', 'h']];

export const uid = (p: string) => p + Array.from(crypto.getRandomValues(new Uint8Array(6)), (v) => v.toString(16).padStart(2, '0')).join('');

export function newTask(title: string, freq: string, due: string, extra: Partial<Task> = {}, now = Date.now()): Task {
  return { id: uid('t_'), updatedAt: now, created: now, title, due, repeat: { ...FREQ[freq][1] }, icon: guess(title), ...extra };
}

// `updatedAt: 1` so that anything a housemate changes, completes or deletes wins over a seed that another device creates later.
export function seedState(day: string): State {
  const s: State = { tasks: {}, rooms: {}, people: {} };
  ROOM_NAMES.forEach((name, i) => { s.rooms['p_room' + i] = { id: 'p_room' + i, updatedAt: 1, name }; });
  let k = 0;
  // Golden-ratio spacing spreads the first due dates over each interval.
  const add = (title: string, freq: string, extra: Partial<Task> = {}) => {
    const n = ++k;
    const t = newTask(title, freq, addDays(day, Math.floor((n * .618 % 1) * FREQ[freq][2]) - 1), extra, 1);
    t.id = 't_seed' + n;
    s.tasks[t.id] = t;
  };
  for (const [icon, plan] of Object.entries(ROOM_PLAN)) {
    for (const [freq, ...idx] of plan) {
      const ids = idx.map((i) => 'p_room' + i);
      add(PER_ROOM[icon][0], freq as string, ids.length > 1 ? { rooms: ids, icon } : { project: ids[0], icon });
    }
  }
  for (const [title, freq] of SEED) add(title, freq);
  return s;
}

// ---- who does what today ----
// Nothing about the split is stored. Every device works it out from the shared list, the date and the housemates, so two phones that
// never talk to each other still get the same answer. The answer depends only on what was agreed at the end of yesterday: what was done
// today is taken back out first (`startOfDay`), so finishing a task never changes anybody's list.

// Ranked by lateness relative to the task's own interval, so an overloaded list stretches every interval by the same factor.
const lateness = (t: Task, d: string) => diffDays(d, t.due) / FREQ[freqOf(t)][2];
const vacuumed = (s: State, room: string | undefined, d: string) => !!room && liveTasks(s).some((t) => t.done && t.icon === 'stofzuiger' && roomsOf(t).includes(room) && diffDays(d, dateKey(new Date(t.done!))) <= VACUUM_FRESH_DAYS);

// Scheduled picks run at most two days early, so spare capacity does not raise the chosen frequencies.
// Mopping needs a recently vacuumed floor: until then its urgency is passed on to vacuuming that room.
export function ranked(s: State, d: string, threshold: number): Task[] {
  const pool = openTasks(s);
  const score = (t: Task) => {
    if (!roomsOf(t).length) return lateness(t, d);
    if (t.icon === 'dweil') return !vacuumed(s, t.project, d) ? -Infinity : lateness(t, d) + (diffDays(d, t.due) >= -4 ? .5 : 0);
    if (t.icon !== 'stofzuiger') return lateness(t, d);
    const mops = pool.filter((m) => m.icon === 'dweil' && roomsOf(t).includes(m.project!) && !vacuumed(s, m.project, d) && lateness(m, d) >= -2 / FREQ[freqOf(m)][2]);
    return Math.max(lateness(t, d), ...mops.map((m) => lateness(m, d)));
  };
  return pool.map((t) => [t, score(t)] as const)
    .filter(([t, v]) => v >= (threshold === -.25 ? Math.max(threshold, -2 / FREQ[freqOf(t)][2]) : threshold))
    .sort((a, b) => b[1] - a[1] || a[0].created - b[0].created || a[0].id.localeCompare(b[0].id)).map(([t]) => t);
}

export const withTasks = (s: State, ts: Task[]): State => ({ ...s, tasks: { ...s.tasks, ...Object.fromEntries(ts.map((t) => [t.id, t])) } });
const hash = (str: string) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };

// The state as it was when day `d` began: what was finished today is open again and its follow-up is gone.
export function startOfDay(s: State, d: string): State {
  const tasks = { ...s.tasks };
  for (const t of Object.values(s.tasks)) {
    if (!t.done || t.deleted || dateKey(new Date(t.done)) !== d) continue;
    tasks[t.id] = { ...t, done: undefined, doneBy: undefined, next: undefined };
    if (t.next) delete tasks[t.next];
  }
  return { ...s, tasks };
}

// Who shares today's tasks. Someone who joined today waits until tomorrow, so a new housemate does not reshuffle the others'
// lists in the middle of a day. On the very first day everybody who is there takes part.
export function housemates(s: State, d: string): Person[] {
  const all = people(s), settled = all.filter((p) => !p.joined || p.joined < d);
  return settled.length ? settled : all;
}

// Task ids for every housemate today: DAILY each, no task twice, and nobody gets two tasks of the same kind (two kinds of vacuuming
// in different rooms count as the same kind). Housemates pick in turn from the most urgent task down, and the order
// changes every day and every round, so nobody always gets the biggest jobs.
export function planDay(s: State, d: string): Record<string, string[]> {
  const ps = housemates(s, d), out: Record<string, string[]> = Object.fromEntries(ps.map((p) => [p.id, []]));
  if (!ps.length) return out;
  const pool = ranked(startOfDay(s, d), d, -.25), taken = new Set<string>(), kinds = new Map(ps.map((p) => [p.id, new Set<string>()]));
  const shift = hash(d) % ps.length;
  for (let round = 0; round < DAILY; round++) {
    const order = ps.map((_, i) => ps[(i + shift) % ps.length]);
    if (round % 2) order.reverse();
    for (const p of order) {
      const t = pool.find((x) => !taken.has(x.id) && !kinds.get(p.id)!.has(x.icon));
      if (!t) continue;
      taken.add(t.id); kinds.get(p.id)!.add(t.icon); out[p.id].push(t.id);
    }
  }
  return out;
}
// Today's tasks for `me`, as they are now (finished or not).
export const planned = (s: State, me: string, d: string): Task[] => (planDay(s, d)[me] ?? []).map((id) => s.tasks[id]).filter(Boolean);

// One extra task for someone who wants to do more: not on anybody's list today, not done yet, and picked from this person's share
// of the rest (by a hash of the day and the task), so two housemates who both ask for more get different tasks. `skip` holds the
// extras this person already has open on screen.
export function extraTask(s: State, me: string, d: string, skip: string[] = []): Task | null {
  const taken = new Set(Object.values(planDay(s, d)).flat()), ps = people(s), i = ps.findIndex((p) => p.id === me);
  for (const t of ranked(startOfDay(s, d), d, -.6)) {
    const cur = s.tasks[t.id];
    if (!cur || cur.done || taken.has(t.id) || skip.includes(t.id)) continue;
    if (ps.length < 2 || i < 0 || hash(d + '+' + t.id) % ps.length === i) return cur;
  }
  return null;
}

// Finished: everything on today's list is done, by anyone (a housemate may have done one of them as an extra). `extras` are
// the extra tasks this person has asked for on this device; they count too.
export const isFinished = (s: State, me: string, d: string, extras: string[] = []) => {
  const all = [...planned(s, me, d), ...extras.map((id) => s.tasks[id]).filter(Boolean)];
  return all.length > 0 && all.every((t) => t.done);
};

// Finishing makes the next one; the interval counts from the day it was done.
export function finish(t: Task, me: string, d: string, now = Date.now()): Task[] {
  const next = newTask(t.title, freqOf(t), nextDue(d, t.repeat), { project: t.project, rooms: t.rooms, icon: t.icon, notes: t.notes, from: t.id }, now);
  return [{ ...t, done: now, doneBy: me, next: next.id, updatedAt: now }, next];
}
// Two phones that both finish the same task before syncing each make a follow-up. The merge keeps one `next` on the done record,
// so the other follow-up is left over as a second open copy. This tombstones the extra copies: of the follow-ups of one task, the one
// the done record points to stays (or the oldest, if none does). Tasks without `from` (seeded or typed in) are never touched.
export function duplicateFollowUps(s: State, now = Date.now()): Task[] {
  const groups = new Map<string, Task[]>();
  for (const t of openTasks(s)) if (t.from) groups.set(t.from, [...(groups.get(t.from) ?? []), t]);
  const out: Task[] = [];
  for (const [from, ts] of groups) {
    if (ts.length < 2) continue;
    const keep = ts.find((t) => t.id === s.tasks[from]?.next) ?? [...ts].sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1))[0];
    for (const t of ts) if (t !== keep) out.push({ ...t, deleted: true, updatedAt: now });
  }
  return out;
}

// Reverses `finish`: reopens the task and tombstones the follow-up. `put` merges onto the old record, so clear with undefined.
export function unfinish(s: State, doneTask: Task, now = Date.now()): Task[] {
  const reopened: Task = { ...doneTask, updatedAt: now };
  reopened.done = reopened.doneBy = reopened.next = undefined;
  const next = doneTask.next ? s.tasks[doneTask.next] : undefined;
  return next && !next.deleted ? [reopened, { ...next, deleted: true, updatedAt: now }] : [reopened];
}

// Tasks of the same kind in other rooms that were not done today, for the "more rooms" sheet.
export const otherRooms = (s: State, icon: string, d: string) => openTasks(s).filter((t) => t.icon === icon && roomsOf(t).length
  && !liveTasks(s).some((x) => x.done && x.icon === icon && String(roomsOf(x)) === String(roomsOf(t)) && dateKey(new Date(x.done)) === d))
  .sort((a, b) => roomName(s, a).localeCompare(roomName(s, b)));

// How many tasks the list asks for per week against what the housemates can do.
export function load(s: State, nPeople: number) {
  const perDay = openTasks(s).reduce((sum, t) => sum + 1 / FREQ[freqOf(t)][2], 0);
  const need = Math.round(7 * perDay), can = 7 * DAILY * Math.max(1, nPeople);
  return { need, can, stretch: need / can };
}

// Done tasks older than 90 days keep only a tombstone, so the data file does not grow for ever.
export function compact(s: State, d: string, now = Date.now()): Task[] {
  return Object.values(s.tasks).filter((t) => t.done && !t.deleted && diffDays(d, dateKey(new Date(t.done!))) > COMPACT_DAYS)
    .map((t) => ({ id: t.id, updatedAt: now, deleted: true }) as Task);
}

// Tasks finished by someone else that `seen` does not hold yet, for the "your housemate did X" notification. `seen` is updated.
// The first call (seen undefined) only records what is already done and reports nothing.
export function newlyDoneByOthers(s: State, me: string | undefined, seen: Set<string> | undefined, now = Date.now()): { seen: Set<string>; fresh: Task[] } {
  const done = Object.values(s.tasks).filter((t) => t.done && !t.deleted && t.doneBy);
  if (!seen) return { seen: new Set(done.map((t) => t.id)), fresh: [] };
  const fresh = done.filter((t) => !seen.has(t.id));
  fresh.forEach((t) => seen.add(t.id));
  return { seen, fresh: me ? fresh.filter((t) => t.doneBy !== me && now - t.done! < 12 * 36e5) : [] };
}

// Tasks `me` finished on day `d` (claimed or not).
export const doneToday = (s: State, me: string, d: string) => liveTasks(s).filter((t) => t.done && t.doneBy === me && dateKey(new Date(t.done)) === d);
// Per-room kinds that `me` did today and that still have other rooms left: [icon, rooms].
export const moreRooms = (s: State, me: string, d: string): [string, Task[]][] => {
  const done = doneToday(s, me, d);
  return Object.keys(PER_ROOM).filter((icon) => done.some((t) => t.icon === icon && roomsOf(t).length)).map((icon) => [icon, otherRooms(s, icon, d)] as [string, Task[]]).filter(([, r]) => r.length);
};
