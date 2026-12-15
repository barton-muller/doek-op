// Desktop smoke test for the Tauri shell: build a RELEASE binary (a debug binary loads the dev server URL and shows a blank
// window without one), launch it, check it stays up, has no panic and
// spawns a WebView process. WKWebView has no WebDriver on macOS, so what the window shows is checked by eye
// (`npm run tauri dev`). Pass --no-build to reuse the last binary.
import { execSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

if (!process.argv.includes('--no-build')) execSync('npm run tauri build -- --no-bundle', { stdio: 'inherit' });
const bin = 'src-tauri/target/release/app';
const child = spawn(bin, [], { stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
child.stdout.on('data', (d) => (log += d));
child.stderr.on('data', (d) => (log += d));
let exited = null;
child.on('exit', (c) => (exited = c));
await new Promise((r) => setTimeout(r, 8000));

let failed = 0;
const check = (n, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}`); if (!ok) failed++; };
check('app still running after 8 s', exited === null);
check('no panic in output', !/panicked|thread '.*' panicked/.test(log));
let webview = false;
try { webview = /WebContent/.test(execSync('ps -axo comm', { encoding: 'utf8' })); } catch {}
check('a WebView content process was started', webview);
if (process.platform === 'darwin') { // screenshot for a look by eye: test-results/tauri.png (needs Screen Recording permission for the terminal)
  try { execSync('mkdir -p test-results && screencapture -x test-results/tauri.png'); console.log('     screenshot: test-results/tauri.png'); } catch {}
}
check('built frontend is embedded in the binary', readFileSync(bin).includes('index.html'));
child.kill();
process.exit(failed ? 1 : 0);
