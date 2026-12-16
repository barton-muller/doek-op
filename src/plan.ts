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
export const claims = (s: State, me: string, day: string) => liveTasks(s).filter((t) => t.today === day && t.assignee === me);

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
  return pool.filter((t) => t.today !== d).map((t) => [t, score(t)] as const)
    .filter(([t, v]) => v >= (threshold === -.25 ? Math.max(threshold, -2 / FREQ[freqOf(t)][2]) : threshold))
    .sort((a, b) => b[1] - a[1] || a[0].created - b[0].created || label(s, a[0]).localeCompare(label(s, b[0]))).map(([t]) => t);
}

const claimed = (t: Task, me: string, d: string, now: number): Task => ({ ...t, today: d, assignee: me, updatedAt: now });
export const withTasks = (s: State, ts: Task[]): State => ({ ...s, tasks: { ...s.tasks, ...Object.fromEntries(ts.map((t) => [t.id, t])) } });

// Who gets which task is decided by a hash of the day and the task id, so every device computes the same split without talking:
// with n housemates, task t belongs to person (hash(day + t.id) mod n), and the split changes every day. Each person claims their own
// tasks first (most overdue first) and only takes someone else's when none of theirs are left. Two phones that claim at the same moment
// therefore pick different tasks, unless one of them has run out of its own.
const hash = (str: string) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
export function ownedBy(s: State, me: string, d: string, pool: Task[]): Task[] {
  const ps = people(s), i = ps.findIndex((p) => p.id === me);
  return ps.length < 2 || i < 0 ? pool : pool.filter((t) => hash(d + t.id) % ps.length === i);
}
const pickFor = (s: State, me: string, d: string, threshold: number) => { const pool = ranked(s, d, threshold); return ownedBy(s, me, d, pool)[0] ?? pool[0]; };

// Claims tasks for `me` until the daily number is reached. Returns the claimed tasks and which of them are new (to put).
export function dailyTasks(s: State, me: string, d: string, now = Date.now()): { all: Task[]; fresh: Task[] } {
  const fresh: Task[] = [];
  let cur = s;
  while (claims(cur, me, d).length < DAILY) {
    const pick = pickFor(cur, me, d, -.25);
    if (!pick) break;
    const c = claimed(pick, me, d, now);
    fresh.push(c);
    cur = withTasks(cur, [c]);
  }
  return { all: claims(cur, me, d), fresh };
}
// One extra task for someone who wants to do more.
export function extraTask(s: State, me: string, d: string, now = Date.now()): Task | null {
  const pick = pickFor(s, me, d, -.6);
  return pick ? claimed(pick, me, d, now) : null;
}

export const isFinished = (s: State, me: string, d: string) => {
  const mine = claims(s, me, d), done = mine.filter((t) => t.done);
  return done.length > 0 && done.length === mine.length && (done.length >= DAILY || !ranked(s, d, -.25).length);
};

// Finishing makes the next one; the interval counts from the day it was done.
export function finish(t: Task, me: string, d: string, keepClaim: boolean, now = Date.now()): Task[] {
  const next = newTask(t.title, freqOf(t), nextDue(d, t.repeat), { project: t.project, rooms: t.rooms, icon: t.icon, notes: t.notes }, now);
  const done: Task = { ...t, done: now, doneBy: me, next: next.id, updatedAt: now };
  if (!keepClaim) { done.today = undefined; done.assignee = undefined; } // `put` merges onto the old record, so clear with undefined
  return [done, next];
}
// Reverses `finish`: reopens the task (back in its claim) and tombstones the follow-up.
export function unfinish(s: State, doneTask: Task, claim: { today?: string; assignee?: string }, now = Date.now()): Task[] {
  const reopened: Task = { ...doneTask, ...claim, updatedAt: now };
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
