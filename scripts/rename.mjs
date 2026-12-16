#!/usr/bin/env node
// Gives a copy of the starter its own name, folder and app identifier in one go.
//   node scripts/rename.mjs --name "My App" --id com.example.myapp --repo owner/my-app [--short "My App"] [--folder my-app] [--storage myapp] [--tagline "..."]
// Changes: src/brand.ts, package.json, index.html, src-tauri/tauri.conf.json and the generated Android project (package, folder names, app label).
// Safe to run again; the current identifier is read from tauri.conf.json. Run `npx tauri icon public/icon-512.png` afterwards if you changed the icon.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const name = arg('name'), id = arg('id'), repo = arg('repo');
if (!name || !id || !repo) { console.error('usage: node scripts/rename.mjs --name "My App" --id com.example.myapp --repo owner/my-app [--short ..] [--folder ..] [--storage ..] [--tagline ..]'); process.exit(1); }
if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(id)) { console.error('--id must be a reverse-domain id in lower case, like com.example.myapp (letters, digits, underscores)'); process.exit(1); }
if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { console.error('--repo must look like owner/name'); process.exit(1); }
const repoName = repo.split('/')[1];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const short = arg('short') ?? name;
const folder = arg('folder') ?? slug(name);
const storage = arg('storage') ?? slug(name).replace(/-/g, '');
const tagline = arg('tagline');

const read = (p) => readFileSync(p, 'utf8');
const edit = (p, fn) => { const a = read(p), b = fn(a); if (a !== b) { writeFileSync(p, b); console.log('edited ', p); } };
const sub = (s, from, to) => s.split(from).join(to);

// src-tauri/tauri.conf.json
const conf = 'src-tauri/tauri.conf.json';
const hasTauri = existsSync(conf);
const oldId = hasTauri ? JSON.parse(read(conf)).identifier : null;
if (hasTauri) edit(conf, (s) => {
  const j = JSON.parse(s);
  j.productName = name; j.identifier = id;
  if (j.app?.windows?.[0]) j.app.windows[0].title = name;
  return JSON.stringify(j, null, 2) + '\n';
});

// src/brand.ts
edit('src/brand.ts', (s) => {
  s = s.replace(/name: '.*?',/, `name: '${name.replace(/'/g, "\\'")}',`).replace(/short: '.*?',/, `short: '${short.replace(/'/g, "\\'")}',`);
  if (tagline) s = s.replace(/tagline: '.*?',/, `tagline: '${tagline.replace(/'/g, "\\'")}',`);
  return s.replace(/storage: '.*?',/, `storage: '${storage}',`).replace(/folder: '.*?',/, `folder: '${folder}',`).replace(/repo: '.*?',/, `repo: 'https://github.com/${repo}',`);
});
// package.json
edit('package.json', (s) => { const j = JSON.parse(s); j.name = repoName; return JSON.stringify(j, null, 2) + '\n'; });
// index.html
edit('index.html', (s) => {
  s = s.replace(/<title>.*?<\/title>/, `<title>${name}</title>`);
  if (tagline) s = s.replace(/(<meta name="description" content=").*?(")/, `$1${tagline}$2`);
  return s;
});

// Android: package id, source folders, label
const android = 'src-tauri/gen/android';
if (hasTauri && existsSync(android) && oldId && oldId !== id) {
  const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (['build', '.gradle', '.idea'].includes(f) ? [] : walk(p)) : [p]; });
  for (const p of walk(android)) if (/\.(kt|kts|gradle|xml|properties)$/.test(p)) edit(p, (s) => sub(s, oldId, id));
  const oldPath = oldId.replace(/\./g, '/'), newPath = id.replace(/\./g, '/');
  for (const root of [`${android}/app/src/main/java`, `${android}/buildSrc/src/main/java`]) {
    const from = join(root, oldPath);
    if (!existsSync(from)) continue;
    const to = join(root, newPath);
    mkdirSync(dirname(to), { recursive: true });
    renameSync(from, to);
    // remove empty parents of the old path
    for (let d = dirname(from); d !== root && readdirSync(d).length === 0; d = dirname(d)) rmSync(d, { recursive: true });
    console.log('moved  ', from, '->', to);
  }
}
if (existsSync(`${android}/app/src/main/res/values/strings.xml`)) edit(`${android}/app/src/main/res/values/strings.xml`, (s) => s.replace(/(name="app_name">).*?(<)/, `$1"${name}"$2`).replace(/(name="main_activity_title">).*?(<)/, `$1"${name}"$2`));

console.log(`\nDone: ${name} (${id}), repo ${repo}, data folder "${folder}", storage "${storage}".\nNext: replace public/icon-512.png and public/icon.svg, then "npx tauri icon public/icon-512.png"; run npm install; npm test.`);
