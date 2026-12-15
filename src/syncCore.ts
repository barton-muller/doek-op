import { syncFiles, type SyncBase } from 'git-as-backend/merge';
import type { Store } from 'git-as-backend/store';
import { fromFiles, isDataPath, mergeFile, mergeState, toFiles, type State } from './model.ts';

export const DATA_README = `# Data folder

Written by the app. Each file holds one kind of record as JSON, keyed by id.

- \`tasks.json\`: \`{ title, icon, repeat: { every, unit }, due: "YYYY-MM-DD", created, project?, rooms?, today?, assignee?, done?, doneBy?, next? }\`.
  A repeating task is finished by setting \`done\` (epoch ms) and \`doneBy\`, and adding a new record for the next time.
- \`rooms.json\`: \`{ name }\`
- \`people.json\`: \`{ name }\`

Every record also has \`id\` (its key) and \`updatedAt\` (epoch milliseconds). When you edit by hand or with a script:

1. Set \`updatedAt\` to now on every record you change. The newest \`updatedAt\` wins when devices merge.
2. Never remove a record. Set \`"deleted": true\` and bump \`updatedAt\`, so the delete reaches other devices.
3. Keep ids unique across the file.
`;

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
