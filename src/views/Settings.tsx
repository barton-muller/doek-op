import { useEffect, useState } from 'react';
import { BRAND } from '../brand';
import { ask, canSchedule, permission, show, supported, type Permission } from '../notify';
import { liveTasks } from '../plan';
import { useMe } from '../me';
import { usePrefs } from '../prefs';
import { useStore } from '../store';
import { Section } from '../ui';
import { useConnect } from './connect/useConnect';
import { ConnectSteps } from './connect/ConnectSteps';
import { Appearance } from './settings/Appearance';

function Notifications() {
  const [prefs, setPrefs] = usePrefs();
  const [perm, setPerm] = useState<Permission>('default');
  useEffect(() => { void permission().then(setPerm); }, []);
  if (!supported()) return <p className="line">Dit apparaat ondersteunt geen meldingen.</p>;
  return (
    <>
      {perm !== 'granted' && (
        <>
          <p className="line">{perm === 'denied' ? 'Meldingen zijn uitgezet voor deze app. Zet ze aan in de Android-instellingen.' : 'Sta meldingen toe om herinneringen en nieuws van je huisgenoot te krijgen.'}</p>
          {perm !== 'denied' && <m-button variant="filled" onClick={() => void ask().then(setPerm)}>Meldingen toestaan</m-button>}
        </>
      )}
      {canSchedule() ? (
        <>
          <div className="row"><m-checkbox checked={prefs.remind} onChange={(e: any) => setPrefs({ remind: !!e.target.checked })}>Dagelijkse herinnering</m-checkbox></div>
          <m-textfield label="Tijd" variant="outlined" type="time" value={prefs.remindAt} disabled={prefs.remind ? undefined : true}
            onChange={(e: any) => /^\d\d:\d\d$/.test(e.target.value) && setPrefs({ remindAt: e.target.value })} />
        </>
      ) : <p className="line">Dagelijkse herinneringen werken in de Android-app. In de browser krijg je alleen meldingen terwijl de pagina open staat.</p>}
      <div className="row"><m-checkbox checked={prefs.notifyDone} onChange={(e: any) => setPrefs({ notifyDone: !!e.target.checked })}>Melding als mijn huisgenoot iets afvinkt</m-checkbox></div>
      <p className="line">Die melding komt zodra de app de wijziging ophaalt (bij openen en terugkomen), niet op de seconde.</p>
      {perm === 'granted' && <m-button variant="outlined" onClick={() => void show('Doek op', 'Zo ziet een melding eruit.', 'test')}>Testmelding</m-button>}
    </>
  );
}

export function Settings() {
  const { state } = useStore();
  const [prefs, setPrefs] = usePrefs();
  const { me, all, setName, forget } = useMe();
  const c = useConnect();

  return (
    <>
      <Section title="Synchroniseren"><ConnectSteps c={c} /></Section>
      <Section title="Jij">
        <m-textfield key={me?.id ?? 'none'} label="Jouw naam" variant="outlined" maxlength={20} value={me?.name ?? ''} onChange={(e: any) => setName(String(e.target.value))} />
        <p className="line">Huisgenoten: {all.length ? all.map((p) => p.name).join(', ') : 'nog niemand'}. Een gedeelde data-repo: maak een privé-repo en geef je huisgenoot schrijfrechten. Jullie loggen allebei in en kiezen dezelfde repo. Dezelfde naam op een tweede toestel is dezelfde persoon.</p>
        {me && <m-button variant="outlined" onClick={forget}>Ik ben iemand anders</m-button>}
      </Section>
      <Section title="Meldingen"><Notifications /></Section>
      <Appearance labels={{ title: 'Uiterlijk', theme: 'Thema', mode: 'Licht of donker', contrast: 'Contrast', words: { system: 'Systeem', light: 'Licht', dark: 'Donker', standard: 'Standaard', medium: 'Gemiddeld', high: 'Hoog' } }} />
      <Section title="Geluid">
        <div className="row"><m-checkbox checked={prefs.sound} onChange={(e: any) => setPrefs({ sound: !!e.target.checked })}>Geluid bij gordijn en afvinken</m-checkbox></div>
      </Section>
      <Section title="Over">
        <p className="line">{liveTasks(state).filter((t) => !t.done).length} open taken.</p>
        <p className="line">{BRAND.name}: {BRAND.tagline}</p>
        <p className="line"><a href={BRAND.repo} target="_blank" rel="noreferrer">Broncode op GitHub</a> - build {__BUILD__}</p>
      </Section>
    </>
  );
}
