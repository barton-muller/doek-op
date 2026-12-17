# AGENTS.md

`CLAUDE.md` is a symlink to this file.

Doek op: cleaning app for two housemates, built on the md3-git-app-starter. Local-first web app that syncs to a shared git repo. React 19, TypeScript, Vite, [mtrl](https://md3.io) (Material 3 Expressive), [git-as-backend](https://github.com/barton-muller/git-as-backend).

## Commands
- `npm run dev`, `npm run build` (runs `tsc --noEmit`), `npm test` (model and sync checks, Node, no browser).
- Verify UI with headless Playwright against `vite preview`: block the service worker, check phone (412 px) and desktop (1280 px).

## Rules
- All data changes go through `put` and `remove` from `useStore()` (`src/store.tsx`). They bump `updatedAt`. Deletes are tombstones (`deleted: true`), never removals. Sample records carry `sample: true` and are never synced.
- Keep `src/model.ts` and `src/syncCore.ts` free of React and browser APIs, with `.ts` import suffixes, so `npm test` runs them in Node.
- mtrl components: register with `define*()` and import the component's stylesheet in `src/main.tsx`. Colours and shapes come from `--mtrl-sys-*` tokens. No hard-coded hex in components.
- Icons are inline SVG from Material Symbols through `src/icons.ts`. No emojis, no icon fonts.
- Plan and repo data are untrusted. Render with React text, never `dangerouslySetInnerHTML` with repo data (the only uses render bundled icon SVGs). The build adds a Content Security Policy: a new external host must be added to `connect-src` or `img-src` in `vite.config.ts`.
- Never put secrets in the repo. The OAuth client IDs in `src/brand.ts` are public.
- Writing style for docs and UI text: short plain sentences, no hype words, no emojis.

## Layout
- `src/AppShell.tsx`: top bar, bottom bar, rail, pill. `src/Dialog.tsx`: wrapper for `<m-dialog>`.
- `src/views/`: Today (hosts the stage), Tasks, Settings (+ `connect/`: the sync steps, drawn over the headless `createConnectModel` from git-as-backend).
- `src/sync.ts`, `src/syncCore.ts`: connect, store creation, three-way merge with `syncFiles`.

## Deploy
Push to `main`: `.github/workflows/deploy.yml` builds and publishes to GitHub Pages (source must be set to GitHub Actions once in the repo settings).

## This app
- Frame is Material (mtrl). `src/stage/` is custom pixel artwork with fixed colours: the one place hard-coded hex is allowed. Nothing outside it uses its classes (`.stage-art`).
- Logic is in `src/plan.ts` (pure, Node-tested). Records are merged onto the old one by `put`, so clear a field with `undefined`, not `delete`.
- Seed records have fixed ids and `updatedAt: 1`, so two devices that both start fresh merge without duplicates.
- No seeded people: each person types a name on their device (`src/me.ts`). The day's lists are derived, never stored: `planDay` in `plan.ts` works them out from the start-of-day state (today's completions taken back out), the date and the housemates, so finishing a task or syncing never changes anyone's list. Housemates pick in turn, most urgent first, never two tasks of one kind each. A person who joined today (`Person.joined`) shares from tomorrow. Extras ("Nog een") come from a per-person hash share of what is left.
- The celebration (`src/stage/party.ts`) is drawn on a small canvas scaled up without smoothing, with a bitmap font: pixel art, no DOM text.
- Vandaag is one non-scrolling screen: the stage plus a dock of pixel buttons on the closed curtain. "Toch niet gedaan" takes back only the last finished task.
- Per-device settings (who am I, sound, reminders) live in `src/prefs.ts`, never in the repo.
- Notifications: `src/notify.ts` (Tauri plugin on Android, Notification API in the browser), `src/Notifier.tsx`.
- UI text is Dutch.
