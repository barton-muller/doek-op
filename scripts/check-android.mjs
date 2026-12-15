// Android smoke test: build the debug APK, boot the emulator `appdev-pixel` if no device is up, install, launch, and check the
// app stays in the foreground with no crash in logcat. Screenshot: test-results/android.png. Needs the home-manager Android SDK
// (ANDROID_HOME, adb, emulator on PATH). Pass --no-build to reuse the last APK.
import { execSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const sh = (c) => execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const id = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')).identifier;
const pkg = `${id}.debug`;
const apk = 'src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk';
let failed = 0;
const check = (n, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}`); if (!ok) failed++; };

if (!process.argv.includes('--no-build')) execSync('npx tauri android build --debug --apk --target aarch64', { stdio: 'inherit' });

let started = null;
if (!/\tdevice$/m.test(sh('adb devices'))) {
  started = spawn('emulator', ['-avd', 'appdev-pixel', '-no-window', '-no-audio', '-no-snapshot', '-gpu', 'swiftshader_indirect'], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 90; i++) { await sleep(5000); try { if (sh('adb shell getprop sys.boot_completed') === '1') break; } catch {} }
  await sleep(30000); // first boot: System UI is slow, let it settle
}
check('an emulator or device is up', /\tdevice$/m.test(sh('adb devices')));

sh('adb logcat -c');
sh(`adb install -r ${apk}`);
sh(`adb shell am force-stop ${pkg}`);
sh(`adb shell am start -n ${pkg}/${id}.MainActivity`);
await sleep(15000);
const focus = sh('adb shell dumpsys window | grep mCurrentFocus || true');
check('app is in the foreground', focus.includes(pkg));
const log = sh('adb logcat -d -s AndroidRuntime:E || true');
check('no crash in logcat', !/FATAL EXCEPTION/.test(log));
execSync('mkdir -p test-results && adb exec-out screencap -p > test-results/android.png');
console.log('     screenshot: test-results/android.png');
if (started) { try { sh('adb emu kill'); } catch {} }
process.exit(failed ? 1 : 0);
