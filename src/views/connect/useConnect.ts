import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { createConnectModel } from 'git-as-backend/connect-model';
import { BRAND } from '../../brand';
import { authApi, rememberReturn } from '../../auth';

// The headless connect model from git-as-backend as a React hook. The components in this folder only draw it.
export function useConnect() {
  const model = useMemo(() => createConnectModel({ auth: authApi, onInstall: rememberReturn, repoDescription: `Data for ${BRAND.name}` }), []);
  const state = useSyncExternalStore(model.subscribe, () => model.state);
  useEffect(() => { void model.refresh(); }, [model]);
  return { model, state };
}
export type Connect = ReturnType<typeof useConnect>;
