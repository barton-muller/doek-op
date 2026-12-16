import { syncFiles, type SyncBase } from 'git-as-backend/merge';
import type { Store } from 'git-as-backend/store';
import { DATA_README, fromFiles, isDataPath, mergeFile, mergeState, toFiles, type State } from './model.ts';

export interface SyncOutcome { state: State; base: SyncBase | null; pushed: number }

// Three-way merge of this device, the last synced state and the repo, one commit if anything changed.
// Sample records are not in the files, so they are kept aside and added back to the merged state.
export async function syncState(store: Store, local: State, base: SyncBase | null): Promise<SyncOutcome> {
  const files = { ...toFiles(local), 'README.md': DATA_README };
  const r = await syncFiles(store, {
    files, base, merge: mergeFile, message: 'Update data',
    include: (p) => isDataPath(p) || p === 'README.md',
  });
  const remote = fromFiles(r.files);
  const samples = Object.fromEntries((Object.keys(local) as (keyof State)[]).map((k) => [k, Object.fromEntries(Object.entries(local[k]).filter(([, v]) => v.sample))])) as unknown as State;
  return { state: mergeState(remote, samples), base: r.base, pushed: r.pushed.length };
}
