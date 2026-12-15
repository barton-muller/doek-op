import { useEffect, useState } from 'react';
import { AppShell, type ShellView } from './AppShell';
import { BRAND } from './brand';
import { icon } from './icons';
import { useStore } from './store';
import { configured } from './sync';
import { Ico } from './ui';
import { Notifier } from './Notifier';
import { Today } from './views/Today';
import { Settings } from './views/Settings';
import { Tasks } from './views/Tasks';

const IDS = ['today', 'tasks', 'settings'] as const;
type View = (typeof IDS)[number];
const TITLES: Record<View, string> = { today: 'Doek op', tasks: 'Taken', settings: 'Instellingen' };
const read = (): View => { const h = location.hash.replace(/^#\/?/, '') as View; return IDS.includes(h) ? h : 'today'; };

export function App() {
  const [view, setView] = useState<View>(read);
  const { ready, status, undo, redo, canUndo, canRedo, sync, cfg } = useStore();
  useEffect(() => {
    const on = () => setView(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // A sign-in that returns to this page rewrites the address without a hashchange: read it again once the start is done.
  useEffect(() => { if (ready) setView(read()); }, [ready]);
  useEffect(() => { document.title = `${TITLES[view]} - ${BRAND.name}`; }, [view]);
  if (!ready) return null;

  const views: ShellView[] = [
    { id: 'today', label: 'Vandaag', icon: icon('today') },
    { id: 'tasks', label: 'Taken', icon: icon('checklist') },
    { id: 'settings', label: 'Instellingen', icon: icon('settings'), badge: configured(cfg) ? 0 : 1 },
  ];
  const cloud = { off: ['cloud_off', configured(cfg) ? 'Niet gesynct' : 'Sync instellen'], idle: ['cloud_done', 'Gesynct'], syncing: ['sync', 'Bezig'], error: ['sync_problem', 'Sync mislukt'] }[status];
  const actions = (
    <>
      <button className={`sync ${status}`} onClick={() => (status === 'off' ? (location.hash = '#/settings') : void sync())} aria-label={`${cloud[1]}. ${status === 'off' ? 'Open instellingen' : 'Nu synchroniseren'}`}>
        <Ico n={cloud[0]} />{cloud[1]}
      </button>
      <m-icon-button aria-label="Ongedaan maken" icon={icon('undo')} disabled={canUndo ? undefined : true} onClick={undo} />
      <m-icon-button aria-label="Opnieuw" icon={icon('redo')} disabled={canRedo ? undefined : true} onClick={redo} />
    </>
  );

  return (
    <AppShell views={views} active={view} onChange={(v) => { setView(v as View); location.hash = `#/${v}`; }} title={TITLES[view]} actions={actions}
      variant={new URLSearchParams(location.search).get('bar') === 'pill' ? 'pill' : 'bar'}>
      {view === 'today' && <Today />}
      {view === 'tasks' && <Tasks />}
      {view === 'settings' && <Settings />}
      <Notifier />
    </AppShell>
  );
}
