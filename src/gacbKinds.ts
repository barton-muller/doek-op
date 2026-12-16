import type { Kind } from './model.ts';

// What gacb sharing (src/gacb.ts, src/views/gacb/) needs to know about this app's data. App-owned: edit it when you change the kinds in model.ts.
// label: shown in the share dialog. tick: the boolean field a share may flip without edit rights (omit when there is none).
// fields: the fields of a record, so a share that may create records can only write those.
// Doek op has no tick field: a finished task stores the time it was done (a number), not a boolean, and the daily plan
// also adds the next occurrence, so a tick-only share could not do the job. The app is meant for two people who both write to the repo.
export interface KindInfo { label: string; tick?: string; fields: { field: string; valueType: 'boolean' | 'string' }[] }

export const GACB_KINDS: Record<Kind, KindInfo> = {
  tasks: { label: 'Tasks', fields: [{ field: 'title', valueType: 'string' }, { field: 'icon', valueType: 'string' }, { field: 'due', valueType: 'string' }] },
  rooms: { label: 'Rooms', fields: [{ field: 'name', valueType: 'string' }] },
  people: { label: 'Housemates', fields: [{ field: 'name', valueType: 'string' }] },
};
