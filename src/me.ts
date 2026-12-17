import { dateKey, people } from './plan';
import { usePrefs } from './prefs';
import { useStore } from './store';

// Who is holding this phone. The name is the only thing the person types: it finds their record in the shared repo (same name,
// any capitals) or creates one. Which record is "me" is stored on this device only. Entering a new name while signed in renames you.
export function useMe() {
  const { state, put } = useStore();
  const [prefs, setPrefs] = usePrefs();
  const all = people(state);
  const me = all.find((p) => p.id === prefs.me);
  const setName = (raw: string) => {
    const name = raw.trim().slice(0, 20);
    if (!name) return;
    if (me) { if (me.name !== name) put('people', { id: me.id, name }); return; }
    const hit = all.find((p) => p.name.toLowerCase() === name.toLowerCase());
    setPrefs({ me: hit ? hit.id : put('people', { name, joined: dateKey(new Date()) }) });
  };
  const forget = () => setPrefs({ me: undefined });
  return { me, all, setName, forget };
}
