#!/usr/bin/env node
// Does this repo meet the starter's requirements? See docs/REQUIREMENTS.md. Run: npm run check:starter
// FAIL = a requirement is not met (exit code 1). warn = worth a look. Skip a check by listing its id in .starter.json: { "skipChecks": ["readme"] }.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const read = (p) => readFileSync(p, 'utf8');
const json = (p) => JSON.parse(read(p));
const state = existsSync('.starter.json') ? json('.starter.json') : {};
const skip = new Set(state.skipChecks ?? []);
const pkg = json('package.json');
const isStarter = pkg.name === 'md3-git-app-starter';
let failed = 0;
const out = (kind, id, msg) => console.log(`${kind.padEnd(4)} ${id.padEnd(14)} ${msg}`);
const need = (id, ok, msg) => { if (skip.has(id)) return; if (ok) out('ok', id, msg); else { out('FAIL', id, msg); failed++; } };
const hint = (id, ok, msg) => { if (skip.has(id)) return; out(ok ? 'ok' : 'warn', id, msg); };

const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []);
const src = walk('src').filter((f) => /\.(tsx?|css)$/.test(f));

// 1. Files every app has
const files = ['LICENSE', 'README.md', 'AGENTS.md', 'index.html', 'public/icon-512.png', 'public/icon.svg', '.github/workflows/deploy.yml', '.github/workflows/check.yml',
  '.github/workflows/sync-starter.yml', 'scripts/sync-starter.mjs', 'scripts/check-starter.mjs', '.starter.json', 'src/brand.ts', 'src/model.ts', 'src/shell.css', 'src/styles.css'];
const missing = files.filter((f) => !existsSync(f) && !(isStarter && f === '.starter.json'));
need('files', !missing.length, missing.length ? `missing: ${missing.join(', ')}` : 'required files present');
need('claude-md', existsSync('CLAUDE.md') && lstatSync('CLAUDE.md').isSymbolicLink() && readlinkSync('CLAUDE.md') === 'AGENTS.md', 'CLAUDE.md is a symlink to AGENTS.md');

// 2. package.json
const name = basename(resolve('.'));
need('package', pkg.name === name, `package.json name "${pkg.name}" matches the folder "${name}"`);
need('version', /^\d+\.\d+\.\d+$/.test(pkg.version), `version ${pkg.version} is major.minor.patch`);
const scripts = ['dev', 'build', 'test', 'test:ui', 'sync:starter', 'check:starter'];
const noScript = scripts.filter((s) => !pkg.scripts?.[s]);
need('scripts', !noScript.length, noScript.length ? `package.json scripts missing: ${noScript.join(', ')}` : 'npm scripts present');

// 3. Brand
const brand = read('src/brand.ts');
const field = (k) => brand.match(new RegExp(`\\b${k}:\\s*'([^']*)'`))?.[1];
if (!isStarter) {
  const defaults = { name: 'Starter', folder: 'md3-starter', storage: 'md3starter', repo: 'https://github.com/barton-muller/md3-git-app-starter' };
  const bad = Object.entries(defaults).filter(([k, v]) => !field(k) || field(k) === v).map(([k]) => k);
  need('brand', !bad.length, bad.length ? `src/brand.ts still has the starter's ${bad.join(', ')}` : 'src/brand.ts is renamed');
  const repoName = field('repo')?.split('/').pop();
  need('repo', repoName === pkg.name, `brand repo "${repoName}" matches package name`);
}

// 4. Tauri shell (only when the app has one)
if (existsSync('src-tauri/tauri.conf.json')) {
  const c = json('src-tauri/tauri.conf.json');
  need('identifier', /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(c.identifier) && (isStarter || !/md3starter|com\.example|tauri\.app/.test(c.identifier)), `Tauri identifier ${c.identifier}`);
  need('tauri-version', c.version === '../package.json', 'tauri.conf.json takes its version from package.json');
  need('release', existsSync('.github/workflows/release.yml'), 'release.yml present (APK and DMG on a version bump)');
  const gradle = existsSync('src-tauri/gen/android/app/build.gradle.kts') ? read('src-tauri/gen/android/app/build.gradle.kts') : '';
  need('android-id', !gradle || gradle.includes(`"${c.identifier}"`), 'Android applicationId matches the identifier');
}

// 5. Code rules
const code = src.filter((f) => /\.tsx?$/.test(f) && !/(signedIn|theme)\.ts$/.test(f));
const hex = code.filter((f) => /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![\w-])/.test(read(f).replace(/\/\/.*$/gm, '').replace(/&#\d+;/g, '').replace(/href="#[^"]*"/g, '')));
hint('hex', !hex.length, hex.length ? `hard-coded colours in ${hex.join(', ')}: use --mtrl-sys-* tokens` : 'no hard-coded colours in components');
const html = code.filter((f) => read(f).includes('dangerouslySetInnerHTML') && !/src\/(ui|AppShell)\.tsx$|src\/views\//.test(f));
hint('inner-html', !html.length, html.length ? `dangerouslySetInnerHTML in ${html.join(', ')}: only for bundled icon SVGs, never repo data` : 'no dangerouslySetInnerHTML outside the shell');
const emoji = code.filter((f) => /\p{Extended_Pictographic}/u.test(read(f).replace(/[←-⇿✓✕×]/g, '')));
hint('emoji', !emoji.length, emoji.length ? `emoji in ${emoji.join(', ')}: use Material Symbols` : 'no emoji in code');
const main = existsSync('src/main.tsx') ? read('src/main.tsx') : '';
need('css-order', main.indexOf("'./shell.css'") > -1 && main.indexOf("'./shell.css'") < main.indexOf("'./styles.css'"), 'main.tsx imports shell.css before styles.css');
const shell = existsSync('src/shell.css') ? read('src/shell.css') : '';
need('css-layer', /@layer shell\s*\{/.test(shell), 'shell.css is in @layer shell (app CSS can override it)');
const model = existsSync('src/model.ts') ? read('src/model.ts') : '';
const names = ['DATA_README', 'toFiles', 'fromFiles', 'isDataPath', 'mergeFile', 'mergeState', 'emptyState'].filter((n) => !new RegExp(`export (const|function|interface|type) ${n}\\b`).test(model));
const gk = existsSync('src/gacb.ts') && !existsSync('src/gacbKinds.ts');
need('gacb-kinds', !gk, gk ? 'src/gacb.ts needs src/gacbKinds.ts (GACB_KINDS: label, tick, fields per kind in model.ts)' : 'gacb kinds file present or gacb not used');
need('model', !names.length, names.length ? `model.ts must export: ${names.join(', ')}` : 'model.ts exports what the managed sync code needs');

// 6. README follows docs/README.template.md
if (!isStarter && existsSync('README.md')) {
  const r = read('README.md');
  const heads = ['## Install', '## Your data', '## Features', '## About this project', '## For developers', '## Licence'].filter((h) => !r.includes(h));
  need('readme', !heads.length && !/\{\{/.test(r), heads.length ? `README.md lacks: ${heads.join(', ')}` : /\{\{/.test(r) ? 'README.md still has {{placeholders}}' : 'README.md follows the template');
  hint('badges', /actions\/workflows\/deploy\.yml/.test(r) && /usage-badge\/tokens\.json/.test(r), 'README has the deploy and Claude usage badges');
  hint('readme-image', /docs\/img\//.test(r), 'README shows screenshots from docs/img/');
}

// 7. Managed files are unchanged (not for the starter itself)
if (!isStarter && state.version) {
  try { execFileSync('node', ['scripts/sync-starter.mjs', '--check'], { stdio: 'pipe' }); out('ok', 'managed', `managed files match starter ${state.version}`); }
  catch (e) { if (!skip.has('managed')) { out('FAIL', 'managed', 'managed files were edited locally:'); console.log(String(e.stdout).split('\n').filter((l) => l.startsWith('- ')).join('\n')); failed++; } }
}

console.log(failed ? `\n${failed} requirement(s) not met. See docs/REQUIREMENTS.md.` : '\nAll requirements met.');
process.exit(failed ? 1 : 0);
