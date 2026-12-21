import { useRef, useState } from 'react';
import { icon } from '../../icons';
import { Ico } from '../../ui';
import { useStore } from '../../store';
import { configured } from '../../sync';
import { Account, NewRepoDialog, SignedOut, SyncButton, addExisting, useChoose, useEvent, useSyncLine } from './parts';
import { SharedListStep } from '../gacb/ShareSteps';
import type { Connect } from './useConnect';

export function Step({ n, title, done, body, trailing }: { n: number; title: string; done: boolean; body: React.ReactNode; trailing?: React.ReactNode }) {
  return (
    <li className="step">
      <span className={`stepno${done ? ' done' : ''}`}>{done ? <Ico n="check" /> : n}</span>
      <div className="stepbody">
        <div className="steptitle"><span>{title}</span>{trailing}</div>
        {body}
      </div>
    </li>
  );
}

// Three numbered steps in one card. The repo step lists every repo as a radio row. A gacb share ("someone
// shared a list with me") is a different, simpler flow — see ShareSteps.tsx — with no repo/account of our
// own to choose.
export function ConnectSteps({ c }: { c: Connect }) {
  const { cfg } = useStore();
  const choose = useChoose(c);
  const line = useSyncLine();
  const [adding, setAdding] = useState(false);
  const radios = useRef<any>(null);
  useEvent(radios, 'change', (e) => {
    const r = c.state.repos.find((x) => x.full === e.target.value);
    if (r) choose(r);
  });
  if (cfg?.kind === 'gacb') return <SharedListStep />;
  const signed = c.state.phase === 'signed-in';
  const ok = configured(cfg);
  // The repo in use is saved on this device: show it at once, first, while the host is still listing the others.
  const current = configured(cfg) ? cfg.repo : '';
  const names = c.state.repos.map((r) => r.full).filter((n) => n !== current);
  if (current) names.unshift(current);
  const loading = c.state.phase === 'loading' || c.state.busy === 'repos';
  return (
    <ol className="steps">
      <Step n={1} title="Account" done={signed || (ok && !cfg?.provider)} body={c.state.phase === 'loading' ? <p className="line">Checking sign-in...</p> : signed ? <Account c={c} /> : <SignedOut c={c} />} />
      <Step n={2} title="Repository" done={ok} body={signed || current ? (
        <>
          <m-radios key={names.join()} ref={radios} value={current}>
            {names.map((n) => <m-radio key={n} value={n}>{n}</m-radio>)}
          </m-radios>
          {loading && <p className="line">{current ? 'Loading your other repos...' : 'Loading repos...'}</p>}
          {signed && (
            <div className="actgrid">
              <m-button variant="outlined" icon={icon('add')} onClick={() => setAdding(true)}>New repo</m-button>
              {c.state.installUrl && <m-button variant="outlined" icon={icon('folder_open')} onClick={() => addExisting(c)}>Add existing</m-button>}
            </div>
          )}
          {c.state.error && !adding && signed && <p className="line err">{c.state.error}</p>}
        </>
      ) : <p className="line">{loading ? 'Checking sign-in...' : 'Sign in first.'}</p>} />
      <Step n={3} title="Sync" done={ok} body={<p className={`line${line.error ? ' err' : ''}`}>{line.text}</p>} trailing={<SyncButton />} />
      <NewRepoDialog c={c} open={adding} onClose={() => setAdding(false)} />
    </ol>
  );
}
