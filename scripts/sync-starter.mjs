#!/usr/bin/env node
// Brings an app made from md3-git-app-starter up to date with the starter. See docs/UPDATING.md.
//   node scripts/sync-starter.mjs                 update to the newest starter release
//   node scripts/sync-starter.mjs --ref v0.3.0    a specific tag or branch
//   node scripts/sync-starter.mjs --dry           show what would change, write nothing
//   node scripts/sync-starter.mjs --check        exit 1 if a managed file differs from the version recorded in .starter.json (local edits)
//   node scripts/sync-starter.mjs --summary FILE  also write the report as Markdown (used for the pull request text)
// First time in an app that predates this script:
//   curl -fsSL https://raw.githubusercontent.com/barton-muller/md3-git-app-starter/main/scripts/sync-starter.mjs -o scripts/sync-starter.mjs && node scripts/sync-starter.mjs
// Copies the files the starter lists as "managed" (starter.json), merges the shared parts of package.json, and lists "watch" files
// that differ but are never touched. In .starter-ignore, `package.json#dependencies.git-as-backend` skips one package.json entry. The app's own name and identifier are substituted for the starter's. Skip files with .starter-ignore (one path or glob per line).
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const check = process.argv.includes('--check');
const dry = process.argv.includes('--dry') || check;
const STATE = '.starter.json';
if (!existsSync('package.json')) { console.error('Run this from the root of the app (no package.json here).'); process.exit(1); }
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
const repo = arg('repo') ?? state.repo ?? 'https://github.com/barton-muller/md3-git-app-starter.git';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const semver = (t) => t.replace(/^v/, '').split('.').map(Number);
const cmp = (a, b) => { const x = semver(a), y = semver(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };

let ref = arg('ref') ?? (check ? state.version : undefined);
if (!ref) {
  const tags = git('ls-remote', '--tags', '--refs', repo).split('\n').map((l) => l.split('refs/tags/')[1]).filter((t) => /^v\d+\.\d+\.\d+$/.test(t ?? ''));
  if (!tags.length) { console.error('No starter release found at ' + repo); process.exit(1); }
  ref = tags.sort(cmp).at(-1);
}
const tmp = mkdtempSync(join(tmpdir(), 'starter-'));
try {
  git('-c', 'advice.detachedHead=false', 'clone', '--quiet', '--depth', '1', '--branch', ref, repo, tmp);
  const manifest = JSON.parse(readFileSync(join(tmp, 'starter.json'), 'utf8'));
  const sha = execFileSync('git', ['-C', tmp, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();

  // The app's own identity replaces the starter's inside copied files.
  const conf = (root) => { const p = join(root, 'src-tauri/tauri.conf.json'); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; };
  const sc = conf(tmp), ac = conf('.');
  const pairs = [];
  if (sc && ac) {
    if (sc.identifier !== ac.identifier) pairs.push([sc.identifier, ac.identifier]);
  }
  const sId = sc?.identifier ?? '', aId = ac?.identifier ?? sId;
  const idPath = (id) => id.replace(/\./g, '/');

  const rx = (glob) => new RegExp('^' + glob.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*') + '$');
  const walk = (root, dir = root) => readdirSync(dir).flatMap((f) => {
    if (['.git', 'node_modules', 'target', 'dist', 'build', '.gradle'].includes(f)) return [];
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(root, p) : [relative(root, p)];
  });
  const starterFiles = walk(tmp);
  const ignore = existsSync('.starter-ignore') ? readFileSync('.starter-ignore', 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map(rx) : [];
  const isIgnored = (p) => ignore.some((r) => r.test(p));
  const isText = (b) => !b.includes(0);

  const changed = [], added = [], skipped = [];
  for (const pattern of manifest.managed) {
    const sp = pattern.replace('{id}', idPath(sId));
    const re = rx(sp);
    for (const file of starterFiles.filter((f) => re.test(f))) {
      const target = file.replace(idPath(sId), idPath(aId));
      if (isIgnored(target) || isIgnored(file)) { skipped.push(target); continue; }
      let data = readFileSync(join(tmp, file));
      if (isText(data)) { let s = data.toString('utf8'); for (const [a, b] of pairs) s = s.split(a).join(b); data = Buffer.from(s); }
      const exists = existsSync(target);
      if (exists && Buffer.compare(readFileSync(target), data) === 0) continue;
      (exists ? changed : added).push(target);
      if (!dry) { mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, data); chmodSync(target, statSync(join(tmp, file)).mode); }
    }
  }

  // package.json: shared scripts and dependency versions only
  const pj = JSON.parse(readFileSync('package.json', 'utf8')), spj = JSON.parse(readFileSync(join(tmp, 'package.json'), 'utf8'));
  const pjChanges = [];
  const rule = manifest.packageJson ?? {};
  const setKeys = (section, keys) => {
    const names = keys === '*' ? Object.keys(spj[section] ?? {}) : keys;
    for (const k of names) {
      const v = spj[section]?.[k];
      if (v === undefined || pj[section]?.[k] === v || isIgnored(`package.json#${section}.${k}`)) continue;
      pjChanges.push(`${section}.${k}: ${pj[section]?.[k] ?? '(new)'} -> ${v}`);
      pj[section] = { ...(pj[section] ?? {}), [k]: v };
    }
  };
  for (const s of ['scripts', 'dependencies', 'devDependencies']) if (rule[s]) setKeys(s, rule[s]);
  if (pjChanges.length && !dry) {
    for (const s of ['scripts', 'dependencies', 'devDependencies']) if (pj[s]) pj[s] = Object.fromEntries(Object.entries(pj[s]).sort(([a], [b]) => (s === 'scripts' ? 0 : a.localeCompare(b)))) ;
    writeFileSync('package.json', JSON.stringify(pj, null, 2) + '\n');
  }

  // Files the app owns but the starter also has: report only
  const differ = [];
  for (const pattern of manifest.watch ?? []) {
    const re = rx(pattern);
    for (const file of starterFiles.filter((f) => re.test(f))) {
      const target = file.replace(idPath(sId), idPath(aId));
      if (!existsSync(target)) { differ.push(`${target} (missing here)`); continue; }
      if (Buffer.compare(readFileSync(join(tmp, file)), readFileSync(target)) !== 0) differ.push(target);
    }
  }

  if (!dry) writeFileSync(STATE, JSON.stringify({ ...state, repo, version: ref, commit: sha }, null, 2) + '\n');

  const list = (t, a) => (a.length ? `\n**${t}** (${a.length})\n${a.map((x) => `- ${x}`).join('\n')}\n` : '');
  const md = `Starter ${state.version ?? '(first sync)'} -> **${ref}** (${sha}) from ${repo.replace(/\.git$/, '')}\n` +
    list('Updated', changed) + list('Added', added) + list('package.json', pjChanges) + list('Skipped (.starter-ignore)', skipped) +
    (differ.length ? `\n**Differ from the starter, not touched.** Look at these by hand if the release notes mention them:\n${differ.map((x) => `- ${x}`).join('\n')}\n` : '') +
    (changed.length + added.length + pjChanges.length === 0 ? '\nAlready up to date.\n' : '\nRun \`npm install\` and \`npm test\`, then check the app. Release notes: ' + repo.replace(/\.git$/, '') + '/releases\n');
  console.log((dry ? '[dry run] ' : '') + md);
  if (check) {
    const bad = [...changed, ...added];
    for (const f of bad) console.log(`DRIFT ${f}`);
    console.log(bad.length ? `Managed files differ from starter ${ref}. Do not edit them in the app: change the starter, or add them to .starter-ignore.` : `Managed files match starter ${ref}.`);
    if (bad.length) process.exitCode = 1;
  }
  const out = arg('summary');
  if (out) writeFileSync(out, md);
} finally { rmSync(tmp, { recursive: true, force: true }); }
