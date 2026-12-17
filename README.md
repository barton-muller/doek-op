<p align="center"><img src="docs/img/wide.png" alt="Doek op: two small cleaning tasks a day for two housemates" width="100%"></p>

# Doek op

<p>
<a href="https://github.com/barton-muller/doek-op/actions/workflows/deploy.yml"><img alt="Deploy" src="https://github.com/barton-muller/doek-op/actions/workflows/deploy.yml/badge.svg"></a>
<a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-blue"></a>
<img alt="Data in your git repo" src="https://img.shields.io/badge/data-your%20git%20repo-orange">
<img alt="Built with Claude" src="https://img.shields.io/badge/built%20with-Claude-blueviolet">
<img alt="AI tokens used" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fbarton-muller%2Fdoek-op%2Fmain%2F.usage-badge%2Ftokens.json">
<img alt="Estimated energy" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fbarton-muller%2Fdoek-op%2Fmain%2F.usage-badge%2Fenergy.json">
</p>

A playful cleaning app for two housemates: a red pixel-art curtain, two small tasks a day. The app is in Dutch. The tasks live in a git repo the two of you choose, with no account and no server.

**[Open the app](https://barton-muller.github.io/doek-op/)** &nbsp;·&nbsp; [Install it](#install) &nbsp;·&nbsp; [Your data](#your-data) &nbsp;·&nbsp; [For developers](#for-developers)

<p align="center">
<img src="docs/img/panel-today.png" width="32%" alt="Today: the curtain and two tasks">
<img src="docs/img/panel-settings.png" width="32%" alt="Settings: sync, name, notifications, appearance">
<img src="docs/img/panel-dark.png" width="32%" alt="Dark mode">
</p>

## Install
- **Phone or computer:** open the link above and use the browser's *Install app*. It works offline.
- **Android app:** download the APK from [Releases](https://github.com/barton-muller/doek-op/releases/latest), or add the repo to [Obtainium](https://obtainium.imranr.dev) to get updates. The app adds daily reminders and housemate notifications.
- **Mac app:** download the DMG from Releases. First open: `xattr -dr com.apple.quarantine "/Applications/Doek op.app"`, or right-click, Open.

## Your data
Saved on the device and, once you connect it, in a private git repo of your choice (folder `doekop/`: `tasks.json`, `rooms.json`, `people.json`), through [git-as-backend](https://github.com/barton-muller/git-as-backend). Sign in with GitHub, GitLab or Codeberg, or use an access token. Edits from two phones merge record by record. Keep that repo private.

Sharing with your housemate:
1. Make a private repo (for example `huis-data`) and add the other person as a collaborator with write access.
2. On both phones: Settings, sign in, choose the same repo, type your name. The same name on a second device is the same person. More than two housemates works.
3. Nothing about the split is stored. Every device works out the same lists from the shared task list, the date and the housemates, using only what was agreed at the end of the day before. Housemates take turns picking the most urgent task, so nobody shares a task and nobody gets two of the same kind on one day. It does not matter who opens the app first, or whether anyone is online. A housemate who joins today shares the tasks from tomorrow.

## Features
- **The curtain:** one screen a day with your two tasks, a pixel-art curtain, and sound when you open the curtain and tick something off.
- **Plan:** repeating tasks (every N days, weeks, months), rooms, who does what today, undo.
- **Notifications (Android app):** a daily reminder at a time you set (scheduled on the device for 14 days, skipped when you are done) and a message when your housemate ticks something off. The second arrives when the app next fetches changes, because there is no server to push from. The browser only notifies while the page is open.
- Themes, light and dark, contrast levels (Settings, Appearance). Offline first.

## About this project
Made by one person with Claude, an AI assistant, which wrote most of the code from the author's instructions. The token and energy badges come from a log of that work. The plan logic (`src/plan.ts`, pure functions) and the sync have automated tests; the interface is checked by hand and with Playwright, so expect rough edges. Issues and pull requests are welcome.

## For developers
Made from [md3-git-app-starter](https://github.com/barton-muller/md3-git-app-starter): React 19, TypeScript, Vite, [mtrl](https://md3.io) for the frame (top bar, bottom bar, Settings, dialogs) and a custom pixel-art stage in `src/stage/` with its own colours in `stage.css`. Tauri 2 shell for Android and macOS.

```
npm install
npm run dev
npm test
npm run test:ui
npm run build
```

Shared files (workflows, sign-in, layout) come from the starter as a weekly pull request; see the starter's [UPDATING.md](https://github.com/barton-muller/md3-git-app-starter/blob/main/docs/UPDATING.md). Requirements: [REQUIREMENTS.md](https://github.com/barton-muller/md3-git-app-starter/blob/main/docs/REQUIREMENTS.md). Releases: bump `version` in `package.json` and push to `main`.

Android: identifier `eu.mullerwager.doekop`. Notifications use `tauri-plugin-notification` (`src/notify.ts`, `src/Notifier.tsx`). Run `npm run test:android` in the shared env shell to build the debug APK and try it on the emulator.

## Licence
[MIT](LICENSE).
