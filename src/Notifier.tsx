import { useEffect, useRef } from 'react';
import { claims, dateKey, isFinished, label, newlyDoneByOthers, people } from './plan';
import { canSchedule, show, scheduleReminders } from './notify';
import { usePrefs } from './prefs';
import { useStore } from './store';

// Renders nothing. Keeps the daily reminder on the device up to date and tells you when your housemate finishes something.
export function Notifier() {
  const { state, ready } = useStore();
  const [prefs] = usePrefs();
  const seen = useRef<Set<string>>(undefined);
  const me = people(state).find((p) => p.id === prefs.me);
  const day = dateKey(new Date());
  const nothingLeft = !!me && (isFinished(state, me.id, day) || (claims(state, me.id, day).length > 0 && claims(state, me.id, day).every((t) => t.done)));

  // Reminders: a window of two weeks, rebuilt on every start and whenever the settings or today's progress change.
  useEffect(() => {
    if (!ready || !me || !canSchedule()) return;
    void scheduleReminders({ enabled: prefs.remind, time: prefs.remindAt, name: me.name, skipToday: nothingLeft });
  }, [ready, me?.id, me?.name, prefs.remind, prefs.remindAt, nothingLeft]);

  // News: tasks finished by someone else that this device has not seen yet. The first run only records what is already done.
  useEffect(() => {
    if (!ready) return;
    const r = newlyDoneByOthers(state, prefs.me, seen.current);
    seen.current = r.seen;
    const theirs = r.fresh;
    if (!prefs.notifyDone || !theirs.length) return;
    const by = (t: typeof theirs[number]) => state.people[t.doneBy!]?.name ?? 'Je huisgenoot';
    const body = theirs.length === 1 ? `${by(theirs[0])} heeft ${label(state, theirs[0]).toLowerCase()} gedaan.` : `${by(theirs[0])} heeft ${theirs.length} taken gedaan.`;
    void show('Doek op', body, 'done');
  }, [state, ready, prefs.me, prefs.notifyDone]);

  return null;
}
