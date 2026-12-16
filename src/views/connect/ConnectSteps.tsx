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
  return (
    <ol className="steps">
      <Step n={1} title="Account" done={signed || (ok && !cfg?.provider)} body={c.state.phase === 'loading' ? <p className="line">Checking sign-in...</p> : signed ? <Account c={c} /> : <SignedOut c={c} />} />
      <Step n={2} title="Repository" done={ok} body={signed ? (
        <>
          {c.state.busy === 'repos' && <p className="line">Loading repos...</p>}
          <m-radios key={c.state.repos.map((r) => r.full).join()} ref={radios} value={cfg && cfg.kind !== 'gacb' ? cfg.repo : ''}>
            {c.state.repos.map((r) => <m-radio key={r.id} value={r.full}>{r.full}</m-radio>)}
          </m-radios>
          <div className="actgrid">
            <m-button variant="outlined" icon={icon('add')} onClick={() => setAdding(true)}>New repo</m-button>
            {c.state.installUrl && <m-button variant="outlined" icon={icon('folder_open')} onClick={() => addExisting(c)}>Add existing</m-button>}
          </div>
          {c.state.error && !adding && <p className="line err">{c.state.error}</p>}
        </>
      ) : <p className="line">Sign in first.</p>} />
      <Step n={3} title="Sync" done={ok} body={<p className={`line${line.error ? ' err' : ''}`}>{line.text}</p>} trailing={<SyncButton />} />
      <NewRepoDialog c={c} open={adding} onClose={() => setAdding(false)} />
    </ol>
  );
}
