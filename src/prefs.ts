import { useCallback, useEffect, useState } from 'react';
import { get, set } from './storage';

// Settings that belong to this device and are never synced: who is holding the phone, sound, reminders.
export interface Prefs {
  me?: string; // Person id
  sound: boolean;
  remind: boolean; // daily reminder (Android app)
  remindAt: string; // "HH:MM"
  notifyDone: boolean; // tell me when my housemate finishes a task
}
export const DEFAULT_PREFS: Prefs = { sound: true, remind: true, remindAt: '09:00', notifyDone: true };

let current: Prefs = DEFAULT_PREFS;
let loaded = false;
const subs = new Set<(p: Prefs) => void>();
const ready = get<Partial<Prefs>>('prefs').then((p) => { current = { ...DEFAULT_PREFS, ...p }; loaded = true; subs.forEach((f) => f(current)); }, () => { loaded = true; });

export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void, boolean] {
  const [p, setP] = useState(current);
  const [ok, setOk] = useState(loaded);
  useEffect(() => {
    subs.add(setP);
    void ready.then(() => { setP(current); setOk(true); });
    return () => { subs.delete(setP); };
  }, []);
  const update = useCallback((patch: Partial<Prefs>) => {
    current = { ...current, ...patch };
    void set('prefs', current);
    subs.forEach((f) => f(current));
  }, []);
  return [p, update, ok];
}
