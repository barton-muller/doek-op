import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SyncBase } from 'git-as-backend/merge';
import { finishSignIn, loadAuth, type AuthState } from './auth';
import { emptyState, id as newId, mergeState, type Kind, type Rec, type State } from './model';
import { compact, dateKey, duplicateFollowUps, seedState } from './plan';
import { get, set } from './storage';
import { configured, syncNow, type SyncConfig } from './sync';

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'error';
interface UndoStep { kind: Kind; id: string; prev: Rec | undefined }

interface Api {
  ready: boolean;
  state: State;
  put: <K extends Kind>(kind: K, rec: Partial<State[K][string]> & { id?: string }) => string;
  // Several records in one step (one undo). `undo: false` keeps the change out of the undo history (e.g. a daily claim).
  putMany: (recs: { kind: Kind; rec: Rec }[], opts?: { undo?: boolean }) => void;
  remove: (kind: Kind, id: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  cfg: SyncConfig | null;
  setCfg: (c: SyncConfig | null) => void;
  auth: AuthState | null;
  refreshAuth: () => Promise<void>;
  status: SyncStatus;
  message: string;
  lastSynced: number | null;
  sync: () => Promise<void>;
}

const Ctx = createContext<Api | null>(null);
export const useStore = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStore outside StoreProvider');
  return c;
};

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<State>(emptyState);
  const [cfg, setCfgState] = useState<SyncConfig | null>(null);
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [status, setStatus] = useState<SyncStatus>('off');
  const [message, setMessage] = useState('');
  const [lastSynced, setLastSynced] = useState<number | null>(null);
  const undoRef = useRef<UndoStep[][]>([]);
  const redoRef = useRef<UndoStep[][]>([]);
  const [depth, setDepth] = useState({ undo: 0, redo: 0 });
  const stateRef = useRef(state);
  const cfgRef = useRef(cfg);
  const baseRef = useRef<SyncBase | null>(null);
  const busy = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  stateRef.current = state;
  cfgRef.current = cfg;

  const sizes = () => setDepth({ undo: undoRef.current.length, redo: redoRef.current.length });
  // A new edit starts a new history: redo is cleared.
  const pushUndo = useCallback((step: UndoStep[]) => {
    undoRef.current = [...undoRef.current.slice(-19), step];
    redoRef.current = [];
    sizes();
  }, []);

  const commit = useCallback((next: State) => {
    stateRef.current = next;
    setState(next);
    void set('state', next);
  }, []);

  const sync = useCallback(async () => {
    const c = cfgRef.current;
    if (!configured(c)) return;
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    setStatus('syncing');
    try {
      const out = await syncNow(c, stateRef.current, baseRef.current);
      baseRef.current = out.base;
      void set('base', out.base);
      const merged = mergeState(stateRef.current, out.state); // edits made while syncing are kept
      const old = [...compact(merged, dateKey(new Date())), ...duplicateFollowUps(merged)]; // old finished tasks shrink to tombstones; double follow-ups go
      commit(old.length ? { ...merged, tasks: { ...merged.tasks, ...Object.fromEntries(old.map((t) => [t.id, t])) } } : merged);
      if (old.length) again.current = true; // push the tombstones
      const at = Date.now();
      setLastSynced(at);
      void set('lastSynced', at); // kept on the device so a stale sync can be noticed after a restart
      setStatus('idle');
      setMessage('');
    } catch (e) {
      setStatus('error');
      setMessage(errText(e));
    } finally {
      busy.current = false;
      if (again.current) { again.current = false; void sync(); }
    }
  }, [commit]);

  const later = useCallback(() => {
    clearTimeout(timer.current);
    if (configured(cfgRef.current)) timer.current = setTimeout(() => void sync(), 1500);
  }, [sync]);

  const putMany: Api['putMany'] = useCallback((recs, opts) => {
    let next = stateRef.current;
    const step: UndoStep[] = [];
    for (const { kind, rec } of recs) {
      const cur = next[kind] as Record<string, Rec>;
      const prev = cur[rec.id];
      step.push({ kind, id: rec.id, prev });
      next = { ...next, [kind]: { ...cur, [rec.id]: { ...prev, ...rec, updatedAt: Date.now() } } };
    }
    if (!step.length) return;
    commit(next);
    if (opts?.undo !== false) pushUndo(step);
    later();
  }, [commit, later, pushUndo]);

  const put: Api['put'] = useCallback((kind, rec) => {
    const idv = rec.id ?? newId();
    putMany([{ kind, rec: { ...rec, id: idv } as Rec }]);
    return idv;
  }, [putMany]);

  const remove: Api['remove'] = useCallback((kind, idv) => {
    const cur = stateRef.current[kind] as Record<string, Rec>;
    const prev = cur[idv];
    if (!prev) return;
    commit({ ...stateRef.current, [kind]: { ...cur, [idv]: { ...prev, deleted: true, updatedAt: Date.now() } } });
    pushUndo([{ kind, id: idv, prev }]);
    later();
  }, [commit, later, pushUndo]);

  // Undo and redo put a record back with a fresh `updatedAt`, so the step syncs and never reverts other devices' edits.
  // Each returns the step that reverses it, so the other direction can run next.
  const apply = useCallback((step: UndoStep[]) => {
    let next = stateRef.current;
    const reverse: UndoStep[] = [];
    for (const st of step) {
      const cur = next[st.kind] as Record<string, Rec>;
      const old = cur[st.id];
      reverse.push({ kind: st.kind, id: st.id, prev: old });
      const restored = st.prev ? { ...st.prev, updatedAt: Date.now() } : old && { ...old, deleted: true, updatedAt: Date.now() };
      if (restored) next = { ...next, [st.kind]: { ...cur, [st.id]: restored } };
    }
    commit(next);
    later();
    return reverse;
  }, [commit, later]);

  const undo = useCallback(() => {
    const step = undoRef.current.pop();
    if (!step) return;
    redoRef.current.push(apply(step));
    sizes();
  }, [apply]);

  const redo = useCallback(() => {
    const step = redoRef.current.pop();
    if (!step) return;
    undoRef.current.push(apply(step));
    sizes();
  }, [apply]);

  const setCfg = useCallback((c: SyncConfig | null) => {
    cfgRef.current = c;
    setCfgState(c);
    void set('cfg', c);
    baseRef.current = null;
    void set('base', null);
    setStatus(configured(c) ? 'idle' : 'off');
    setMessage('');
    if (configured(c)) void sync();
  }, [sync]);

  const refreshAuth = useCallback(async () => { setAuth(await loadAuth().catch(() => null)); }, []);

  useEffect(() => {
    void (async () => {
      let saved = await get<State>('state');
      // First run: the standard plan, with fixed ids so two housemates who both start fresh do not end up with doubles.
      if (!saved && !(await get('seeded'))) { saved = seedState(dateKey(new Date())); await set('seeded', true); await set('state', saved); }
      setState(saved ?? emptyState());
      stateRef.current = saved ?? emptyState();
      const c = (await get<SyncConfig>('cfg')) ?? null;
      cfgRef.current = c;
      setCfgState(c);
      baseRef.current = (await get<SyncBase>('base')) ?? null;
      setLastSynced((await get<number>('lastSynced')) ?? null);
      setStatus(configured(c) ? 'idle' : 'off');
      try { setAuth((await finishSignIn()) ?? (await loadAuth())); } catch (e) { setMessage(errText(e)); }
      setReady(true);
      if (configured(c)) void sync();
    })();
  }, [sync]);

  useEffect(() => {
    const wake = () => { if (document.visibilityState === 'visible') void sync(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => { document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); };
  }, [sync]);

  const api = useMemo<Api>(() => ({
    ready, state, put, putMany, remove, undo, redo, canUndo: depth.undo > 0, canRedo: depth.redo > 0, cfg, setCfg, auth, refreshAuth, status, message, lastSynced, sync,
  }), [ready, state, put, putMany, remove, undo, depth, undo, redo, cfg, setCfg, auth, refreshAuth, status, message, lastSynced, sync]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
