import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog } from '../Dialog';
import { useMe } from '../me';
import type { Task } from '../model';
import { FREQ, KINDS, PER_ROOM, dateKey, people, extraTask, finish, freqOf, isFinished, keyToDate, label, moreRooms, openTasks, planned, roomName, unfinish } from '../plan';
import { usePrefs } from '../prefs';
import { useStore } from '../store';
import { Stage, type DockButton, type StageCard, type StageHandle } from '../stage/Stage';

const asRecs = (ts: Task[]) => ts.map((rec) => ({ kind: 'tasks' as const, rec }));
const short = (d: string) => keyToDate(d).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });

// The task ids finished today on this device, newest last: "Toch niet gedaan" takes back only the last one.
type Sheet = 'rooms' | 'other' | null;

function NameCard() {
  const { setName } = useMe();
  const [name, setN] = useState('');
  return (
    <section className="card">
      <h2>Wie ben jij?</h2>
      <p className="line">Typ je naam. Dit blijft op dit toestel en later pas je hem aan in Instellingen.</p>
      <m-textfield label="Jouw naam" variant="outlined" maxlength={20} value={name} onInput={(e: any) => setN(e.target.value)} onKeyDown={(e: any) => e.key === 'Enter' && setName(name)} />
      <m-button variant="filled" disabled={name.trim() ? undefined : true} onClick={() => setName(name)}>Verder</m-button>
    </section>
  );
}

export function Today() {
  const { state, putMany, cfg, status, lastSynced, sync } = useStore();
  const { me } = useMe();
  const [prefs] = usePrefs();
  const [day, setDay] = useState(() => dateKey(new Date()));
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<string[]>([]);
  const [undos, setUndos] = useState<string[]>([]);
  const [extras, setExtras] = useState<string[]>([]); // extra tasks this person asked for today
  const [sheet, setSheet] = useState<Sheet>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const busy = useRef(false);
  const stage = useRef<StageHandle>(null);
  const live = useRef(state);
  live.current = state;
  const meId = me?.id;

  // A new day, or coming back to the app: close the curtain and look at today again.
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible' && !busy.current) { setDay(dateKey(new Date())); setOpen(false); } };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  useEffect(() => { setOpen(false); setUndos([]); setExtras([]); }, [meId, day]);

  // Today's list and the extras, as they are now.
  const listNow = useCallback(() => (meId ? [...planned(live.current, meId, day), ...extras.map((id) => live.current.tasks[id]).filter(Boolean)] : []), [meId, day, extras]);

  if (!me) return <NameCard />;

  const mine = planned(state, me.id, day);
  const finished = isFinished(state, me.id, day, extras);
  const hint = mine.some((t) => t.done) ? 'Nog even!' : 'Tik voor je taken';
  const cards: StageCard[] = shown.map((id) => state.tasks[id]).filter(Boolean).map((t) => ({
    id: t.id, title: label(state, t), icon: t.icon, done: !!t.done,
    info: `${FREQ[freqOf(t)][0]}, volgende ${short(t.due)}. ${KINDS[t.icon]?.[2] ?? ''}`.trim(),
  }));

  const reveal = (ts: Task[]) => { setShown(ts.map((t) => t.id)); if (prefs.sound) stage.current?.fanfare(); setOpen(true); };
  const tap = () => {
    if (busy.current || open) return;
    reveal(listNow());
  };
  const celebrate = () => stage.current?.celebrate(prefs.sound, () => {
    const more = listNow().filter((t) => !t.done).length;
    if (!more) setOpen(false);
    window.setTimeout(() => { busy.current = false; }, more ? 0 : 1500);
  });
  // Marks tasks done by me, each with its own undo entry.
  const complete = (ts: Task[]) => {
    ts = ts.filter((t) => t && !t.done);
    if (busy.current || !ts.length) return;
    busy.current = true;
    putMany(asRecs(ts.flatMap((t) => finish(t, me.id, day))));
    setUndos((u) => [...u, ...ts.map((t) => t.id)]);
    celebrate();
  };
  const check = (id: string) => complete([state.tasks[id]]);

  // Takes back the last finished task only and pulls the curtain open on it.
  const back = () => {
    const last = undos.at(-1);
    if (!last) return;
    const t = live.current.tasks[last];
    if (t) putMany(asRecs(unfinish(live.current, t)), { undo: false });
    setUndos((u) => u.slice(0, -1));
    const mineToday = listNow().some((x) => x.id === last);
    const ids = [...listNow().filter((x) => !x.done).map((x) => x.id), ...(mineToday || extras.includes(last) ? [last] : [])];
    if (ids.length) { setShown([...new Set(ids)]); setOpen(true); }
  };
  const more = () => {
    if (busy.current) return;
    const t = extraTask(state, me.id, day, extras);
    if (!t) return;
    setExtras((e) => [...e, t.id]);
    reveal([t]);
  };

  const closeSheet = () => { setSheet(null); setPicked([]); setQuery(''); };
  const confirmSheet = () => { const ts = picked.map((id) => state.tasks[id]); closeSheet(); complete(ts); };
  const toggle = (id: string, on: boolean) => setPicked((p) => (on ? [...p, id] : p.filter((x) => x !== id)));

  const rooms = moreRooms(state, me.id, day);
  const q = query.trim().toLowerCase();
  const others = openTasks(state).filter((t) => !q || label(state, t).toLowerCase().includes(q)).sort((a, b) => label(state, a).localeCompare(label(state, b))).slice(0, 60);

  // The day's lists are worked out from the shared data, so a phone that has not synced today may disagree with the other one.
  const startOfDay = keyToDate(day).setHours(0, 0, 0, 0);
  const stale = people(state).length > 1 && (lastSynced ?? 0) < startOfDay;
  const notice = !stale ? undefined : status === 'syncing' ? { label: 'Synchroniseren...', title: 'Bezig met synchroniseren', onClick: () => {} }
    : { label: cfg ? 'Nog niet gesynct' : 'Niet gekoppeld', title: 'Je lijst kan afwijken van die van je huisgenoot. Tik om te synchroniseren', onClick: () => { if (cfg) void sync(); } };

  const dock: DockButton[] = [];
  if ((finished || !mine.length) && extraTask(state, me.id, day, extras)) dock.push({ id: 'more', label: 'Nog een', title: 'Ik heb zin om meer schoon te maken', onClick: more });
  dock.push({ id: 'other', label: 'Andere taak', title: 'Ik heb een andere taak gedaan', onClick: () => setSheet('other') });
  if (rooms.length) dock.push({ id: 'rooms', label: 'Meer kamers', title: 'Ik heb meer kamers gedaan', onClick: () => setSheet('rooms') });

  return (
    <div className="today">
      <Stage ref={stage} open={open} dim={finished} cards={cards} hint={hint} dock={dock} notice={notice} onUndo={undos.length ? back : undefined} onTap={tap} onCheck={check} />
      <Dialog open={sheet === 'rooms'} title="Meer kamers gedaan" onClose={closeSheet}
        actions={<><m-button variant="text" onClick={closeSheet}>Annuleren</m-button><m-button variant="filled" disabled={picked.length ? undefined : true} onClick={confirmSheet}>Klaar</m-button></>}>
        <div className="pick-list">
          {rooms.map(([icon, ts]) => (
            <div key={icon}>
              <h3 className="group">{PER_ROOM[icon][0]}</h3>
              {ts.map((t) => <div className="row" key={t.id}><m-checkbox checked={picked.includes(t.id)} onChange={(e: any) => toggle(t.id, !!e.target.checked)}>{roomName(state, t)}</m-checkbox></div>)}
            </div>
          ))}
        </div>
      </Dialog>
      <Dialog open={sheet === 'other'} title="Andere taak gedaan" onClose={closeSheet}
        actions={<><m-button variant="text" onClick={closeSheet}>Annuleren</m-button><m-button variant="filled" disabled={picked.length ? undefined : true} onClick={confirmSheet}>Klaar</m-button></>}>
        <m-textfield label="Zoeken" variant="outlined" value={query} onInput={(e: any) => setQuery(e.target.value)} />
        <div className="pick-list">
          {others.map((t) => <div className="row" key={t.id}><m-checkbox checked={picked.includes(t.id)} onChange={(e: any) => toggle(t.id, !!e.target.checked)}>{label(state, t)}</m-checkbox></div>)}
          {!others.length && <p className="line">Geen taak gevonden.</p>}
        </div>
      </Dialog>
    </div>
  );
}
