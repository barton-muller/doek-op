// Everything that names this app. Change it here when you copy the starter.
export const BRAND = {
  name: 'Doek op',
  short: 'Doek op',
  tagline: 'Elke dag twee kleine schoonmaaktaken voor twee huisgenoten, bewaard in een git-repo van jullie.',
  storage: 'doekop', // prefix for this app's browser storage
  folder: 'doekop', // folder inside the data repo
  repo: 'https://github.com/barton-muller/schoonmaakpiefjes',
  theme: 'forest',
  tokenGuide: 'https://github.com/barton-muller/git-as-backend/blob/main/docs/OAUTH-APPS.md#access-tokens',
  auth: {
    // Public OAuth client IDs, not secrets. Replace them with your own sign-in apps, see README.
    clientId: (import.meta.env?.VITE_GH_CLIENT_ID as string | undefined) || 'Iv23li69aGBxYokv1i8f',
    relay: (import.meta.env?.VITE_GH_RELAY as string | undefined) || 'https://pages-storage-active.barton-fna.workers.dev',
    appSlug: (import.meta.env?.VITE_GH_APP_SLUG as string | undefined) || 'git-as-backendbm',
    gitlab: 'ffcb956a1702528e0e6c21af6a4d744822ad3d4ff91677bb9919436dec61a263',
    codeberg: '9eaa1081-32a6-4969-8ffd-c4e69daa65e2',
  },
} as const;
