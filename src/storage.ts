import { createStore, del as idel, get as iget, set as iset, type UseStore } from 'idb-keyval';
import { BRAND } from './brand';

// Everything this app stores sits under its own prefix, so other apps on the same origin cannot touch it.
// The sign-in token is the exception: auth.ts keeps it in the default store so one sign-in covers every app on the origin.
const db: UseStore = createStore(`${BRAND.storage}-db`, 'keyval');

export const get = <T = unknown>(key: IDBValidKey) => iget<T>(key, db);
export const set = (key: IDBValidKey, value: unknown) => iset(key, value, db);
export const del = (key: IDBValidKey) => idel(key, db);
