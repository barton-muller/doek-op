// Versions shown in Settings. Web content is this bundle (package.json version + git build). The shell is the native app
// around it (Tauri); in a browser there is none. They are built together today, so they match, but they are reported separately
// so it is clear which part an install is running if the content is ever updated on its own.
export const webVersion = `v${__VERSION__} (build ${__BUILD__})`;

export async function shellVersion(none = 'none (running in a browser)'): Promise<string> {
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return none;
  try {
    const { getVersion, getTauriVersion } = await import('@tauri-apps/api/app');
    return `v${await getVersion()} (Tauri ${await getTauriVersion()})`;
  } catch {
    return 'unknown';
  }
}
