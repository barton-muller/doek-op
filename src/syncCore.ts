import { syncFiles, type SyncBase } from 'git-as-backend/merge';
import type { Store } from 'git-as-backend/store';
import { DATA_README, fromFiles, isDataPath, mergeFile, mergeState, toFiles, type State } from './model.ts';

export interface SyncOutcome { state: State; base: SyncBase | null; pushed: number }

// Three-way merge of this device, the last synced state and the repo, one commit if anything changed.
// Sample records are not in the files, so they are kept aside and added back to the merged state.
// `only`, when given, restricts both what's offered to the store and what's read back from it — used by a
// gacb-proxied share, which may only ever be granted one file (e.g. tasks.json, tick-only): including
// README.md or the other kinds in that sync would make a write gacb's permission can't allow.
export async function syncState(store: Store, local: State, base: SyncBase | null, only?: readonly string[]): Promise<SyncOutcome> {
  const files = only ? Object.fromEntries(Object.entries(toFiles(local)).filter(([p]) => only.includes(p))) : { ...toFiles(local), 'README.md': DATA_README };
  const r = await syncFiles(store, {
    files, base, merge: mergeFile, message: 'Update data',
    include: (p) => only ? only.includes(p) : isDataPath(p) || p === 'README.md',
  });
  const remote = fromFiles(r.files);
  const samples = Object.fromEntries((Object.keys(local) as (keyof State)[]).map((k) => [k, Object.fromEntries(Object.entries(local[k]).filter(([, v]) => v.sample))])) as unknown as State;
  return { state: mergeState(remote, samples), base: r.base, pushed: r.pushed.length };
}
