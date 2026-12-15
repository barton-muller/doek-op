import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog } from '../Dialog';
import type { Task } from '../model';
import { DAILY, PER_ROOM, claims, dailyTasks, dateKey, extraTask, finish, isFinished, keyToDate, label, otherRooms, people, ranked, roomName, roomsOf, unfinish } from '../plan';
import { usePrefs } from '../prefs';
import { useStore } from '../store';
import { Stage, type StageCard, type StageHandle } from '../stage/Stage';

const asRecs = (ts: Task[]) => ts.map((rec) => ({ kind: 'tasks' as const, rec }));
const longDate = (d: string) => keyToDate(d).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });

interface Undo { me: string; day: string; items: { id: string; claim: { today?: string; assignee?: string } }[] }

export function Today() {
  const { state, putMany } = useStore();
  const [prefs, setPrefs] = usePrefs();
  const [day, setDay] = useState(() => dateKey(new Date()));
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<string[]>([]);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [sheet, setSheet] = useState<string | null>(null); // icon of the per-room task being ticked off for more rooms
  const [picked, setPicked] = useState<string[]>([]);
  const busy = useRef(false);
  const stage = useRef<StageHandle>(null);
  const live = useRef(state);
  live.current = state;

  const who = people(state);
  const me = who.find((p) => p.id === prefs.me)?.id;

  // A new day, or coming back to the app: close the curtain and look at today again.
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible' && !busy.current) { setDay(dateKey(new Date())); setOpen(false); } };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  useEffect(() => { setOpen(false); setUndo(null); }, [me]);

  const openClaims = useCallback(() => (me ? claims(live.current, me, day).filter((t) => !t.done) : []), [me, day]);

  if (!me) {
    return (
      <section className="card">
        <h2>Wie ben jij?</h2>
        <p className="line">Dit staat alleen op dit toestel. Namen verander je in Instellingen.</p>
        <div className="actions-row">{who.map((p) => <m-button key={p.id} variant="filled" onClick={() => setPrefs({ me: p.id })}>{p.name}</m-button>)}</div>
      </section>
    );
  }

  const mine = claims(state, me, day);
  const done = mine.filter((t) => t.done);
  const finished = isFinished(state, me, day);
  const hint = finished ? 'Klaar voor vandaag' : done.length ? 'Nog even!' : 'Tik voor je taken';
  const cards: StageCard[] = shown.map((id) => state.tasks[id]).filter(Boolean).map((t) => ({ id: t.id, title: label(state, t), icon: t.icon, done: !!t.done }));

  const reveal = (ts: Task[]) => { setShown(ts.map((t) => t.id)); if (prefs.sound) stage.current?.fanfare(); setOpen(true); };
  const tap = () => {
    if (busy.current || open) return;
    const { all, fresh } = dailyTasks(state, me, day);
    if (fresh.length) putMany(asRecs(fresh), { undo: false });
    const todo = all.filter((t) => !t.done);
    if (all.length && !todo.length) { stage.current?.wiggle(); return; }
    reveal(all.length > DAILY ? todo : all);
  };
  const celebrate = (after?: () => void) => stage.current?.celebrate(prefs.sound, () => {
    const more = openClaims().length;
    if (!more) setOpen(false);
    window.setTimeout(() => { busy.current = false; after?.(); }, more ? 0 : 1500);
  });
  const check = (id: string) => {
    const t = state.tasks[id];
    if (busy.current || !t || t.done) return;
    busy.current = true;
    putMany(asRecs(finish(t, me, day, true)));
    setUndo({ me, day, items: [{ id, claim: { today: t.today, assignee: t.assignee } }] });
    celebrate();
  };
  const back = () => {
    if (!undo) return;
    const recs = undo.items.flatMap((i) => unfinish(live.current, live.current.tasks[i.id], i.claim));
    putMany(asRecs(recs), { undo: false });
    setUndo(null);
  };
  const more = () => {
    if (busy.current) return;
    const t = extraTask(state, me, day);
    if (!t) return;
    putMany(asRecs([t]), { undo: false });
    reveal([t]);
  };
  const confirmSheet = () => {
    const ts = picked.map((id) => state.tasks[id]).filter(Boolean);
    setSheet(null); setPicked([]);
    if (busy.current || !ts.length) return;
    busy.current = true;
    putMany(asRecs(ts.flatMap((t) => finish(t, me, day, false))));
    setUndo({ me, day, items: ts.map((t) => ({ id: t.id, claim: { today: t.today, assignee: t.assignee } })) });
    celebrate();
  };

  const rooms = sheet ? otherRooms(state, sheet, day) : [];
  return (
    <>
      <div className="who" role="group" aria-label="Wie ben jij">
        {who.map((p) => <m-button key={p.id} variant={p.id === me ? 'tonal' : 'text'} aria-pressed={String(p.id === me)} onClick={() => !busy.current && setPrefs({ me: p.id })}>{p.name}</m-button>)}
      </div>
      <Stage ref={stage} open={open} cards={cards} hint={hint} onTap={tap} onCheck={check} />
      <p className="under" aria-live="polite">
        {done.length ? `Volbracht: ${done.map((t) => label(state, t)).join(', ')}.` : longDate(day)}
        {undo?.me === me && undo.day === day && <> <m-button variant="text" onClick={back}>Toch niet gedaan</m-button></>}
      </p>
      <div className="more">
        {Object.entries(PER_ROOM).filter(([icon]) => done.some((t) => t.icon === icon && roomsOf(t).length) && otherRooms(state, icon, day).length)
          .map(([icon, [, text]]) => <m-button key={icon} variant="outlined" onClick={() => { setSheet(icon); setPicked([]); }}>{text}</m-button>)}
        {finished && ranked(state, day, -.6).length > 0 && <m-button variant="filled" onClick={more}>Ik heb zin om meer schoon te maken</m-button>}
      </div>
      <Dialog open={!!sheet} title={sheet ? PER_ROOM[sheet][1] : ''} onClose={() => setSheet(null)}
        actions={<><m-button variant="text" onClick={() => setSheet(null)}>Annuleren</m-button><m-button variant="filled" disabled={picked.length ? undefined : true} onClick={confirmSheet}>Klaar</m-button></>}>
        {rooms.map((t) => (
          <div className="row" key={t.id}>
            <m-checkbox checked={picked.includes(t.id)} onChange={(e: any) => setPicked((p) => (e.target.checked ? [...p, t.id] : p.filter((x) => x !== t.id)))}>{roomName(state, t)}</m-checkbox>
          </div>
        ))}
      </Dialog>
    </>
  );
}
