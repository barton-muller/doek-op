import { useState } from 'react';
import { Dialog } from '../Dialog';
import type { Task } from '../model';
import { useMe } from '../me';
import { FREQ, KINDS, dateKey, freqOf, guess, keyToDate, label, load, newTask, nextDue, openTasks, people, planned, rooms, roomName } from '../plan';
import { useStore } from '../store';
import { Sprite } from '../stage/Stage';
import { Fab } from '../ui';

interface Draft { id?: string; title: string; project: string; freq: string; icon: string; multi: boolean; iconTouched: boolean }
const blank: Draft = { title: '', project: '', freq: 'w', icon: 'doekje', multi: false, iconTouched: false };
const short = (d: string) => keyToDate(d).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });

function Pick({ label, value, options, onPick, disabled }: { label: string; value: string; options: [string, string][]; onPick: (v: string) => void; disabled?: boolean }) {
  return (
    <m-select label={label} variant="outlined" value={value} disabled={disabled ? true : undefined} onChange={(e: any) => onPick(e.detail?.value ?? e.target.value)}>
      {options.map(([v, t]) => <m-select-option key={v} value={v} label={t} />)}
    </m-select>
  );
}

export function Tasks() {
  const { state, put, remove, putMany } = useStore();
  const [draft, setDraft] = useState<Draft | null>(null);
  const today = dateKey(new Date());
  const { me } = useMe();
  const others = people(state).filter((p) => p.id !== me?.id).map((p) => [p, planned(state, p.id, today)] as const).filter(([, ts]) => ts.length);
  const all = openTasks(state).sort((a, b) => a.created - b.created);
  const set = (patch: Partial<Draft>) => setDraft((d) => d && { ...d, ...patch });
  const close = () => setDraft(null);

  const edit = (t: Task): Draft => ({ id: t.id, title: t.title, project: t.project ?? '', freq: freqOf(t), icon: t.icon, multi: !!t.rooms, iconTouched: true });
  const save = () => {
    if (!draft || !draft.title.trim()) return close();
    const title = draft.title.trim();
    const old = draft.id ? state.tasks[draft.id] : undefined;
    if (!old) {
      putMany([{ kind: 'tasks', rec: newTask(title, draft.freq, today, { project: draft.project || undefined, icon: draft.icon }) }]);
    } else {
      // A shorter interval pulls the due date in; a longer one keeps it.
      const cap = nextDue(today, FREQ[draft.freq][1]);
      put('tasks', { id: old.id, title, icon: draft.icon, repeat: { ...FREQ[draft.freq][1] }, due: old.due < cap ? old.due : cap, ...(draft.multi ? {} : { project: draft.project || undefined }) });
    }
    close();
  };

  const l = load(state, people(state).length);
  const groups: [string, string, Task[]][] = [
    ['', 'Hele huis', all.filter((t) => !t.rooms && !t.project)],
    ['combo', 'Meerdere kamers', all.filter((t) => t.rooms)],
    ...rooms(state).map((r) => [r.id, r.name, all.filter((t) => !t.rooms && t.project === r.id)] as [string, string, Task[]]),
  ];

  return (
    <>
      <p className={`line${l.stretch > 1 ? ' err' : ''}`}>
        Deze lijst vraagt {l.need} taken per week; samen doen jullie er {l.can}. {l.stretch > 1 ? `Alles loopt daardoor ${l.stretch.toFixed(1).replace('.', ',')}x uit.` : 'Dat past.'}
      </p>
      {others.map(([p, ts]) => (
        <section className="card" key={p.id}>
          <h2>{p.name} vandaag</h2>
          {ts.map((t) => <p className="line" key={t.id}>{t.done ? 'Gedaan: ' : 'Nog te doen: '}{label(state, t)}</p>)}
        </section>
      ))}
      {groups.filter(([, , ts]) => ts.length).map(([id, name, ts]) => (
        <section key={id || 'house'}>
          <h3 className="group">{name} ({ts.length})</h3>
          <div className="list">
            {ts.map((t) => (
              <button className="item" key={t.id} onClick={() => setDraft(edit(t))}>
                <span className="item-icon sprite"><Sprite name={t.icon} /></span>
                <span className="item-text">
                  <span className="item-name">{t.title}</span>
                  <span className="item-note">{FREQ[freqOf(t)][0]}{t.rooms ? `, ${roomName(state, t)}` : ''}, volgende {short(t.due)}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
      <Fab label="Taak toevoegen" onClick={() => setDraft(blank)} />
      <Dialog open={!!draft} title={draft?.id ? 'Taak aanpassen' : 'Nieuwe taak'} onClose={close}
        actions={<>
          {draft?.id && <m-button variant="text" onClick={() => { remove('tasks', draft.id!); close(); }}>Verwijderen</m-button>}
          <m-button variant="text" onClick={close}>Annuleren</m-button>
          <m-button variant="filled" disabled={draft?.title.trim() ? undefined : true} onClick={save}>Opslaan</m-button>
        </>}>
        <m-textfield label="Taak" variant="outlined" maxlength={60} value={draft?.title ?? ''}
          onInput={(e: any) => set({ title: e.target.value, ...(draft?.iconTouched ? {} : { icon: guess(e.target.value) }) })} />
        <Pick label="Kamer" value={draft?.project ?? ''} disabled={draft?.multi} onPick={(v) => set({ project: v })}
          options={[['', draft?.multi ? 'Meerdere kamers' : 'Hele huis'], ...rooms(state).map((r): [string, string] => [r.id, r.name])]} />
        <Pick label="Hoe vaak" value={draft?.freq ?? 'w'} onPick={(v) => set({ freq: v })} options={Object.entries(FREQ).map(([k, v]): [string, string] => [k, v[0]])} />
        <Pick label="Plaatje" value={draft?.icon ?? 'doekje'} onPick={(v) => set({ icon: v, iconTouched: true })} options={Object.entries(KINDS).map(([k, v]): [string, string] => [k, v[0]])} />
      </Dialog>
    </>
  );
}
