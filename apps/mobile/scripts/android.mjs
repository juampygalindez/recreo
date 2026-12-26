// Builds the Android app and installs it: node scripts/android.mjs [debug|release] [adb serial]
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const [kind = 'debug', device] = process.argv.slice(2),
  win = process.platform === 'win32',
  root = join(import.meta.dirname, '..'),
  sdk =
    process.env.ANDROID_HOME ??
    (win
      ? join(process.env.LOCALAPPDATA, 'Android/Sdk')
      : join(homedir(), process.platform === 'darwin' ? 'Library/Android/sdk' : 'Android/Sdk')),
  env = { ...process.env, ANDROID_HOME: sdk, NODE_ENV: kind === 'release' ? 'production' : 'development' };
const run = (cmd, args, cwd = root) => {
  const r = spawnSync(cmd, args, { cwd, env, stdio: 'inherit', shell: win });
  if (r.status) process.exit(r.status);
};
run('npx', ['expo', 'prebuild', '-p', 'android', '--no-install']);

const slash = p => p.replaceAll('\\', '/'),
  props = [`sdk.dir=${slash(sdk)}`];
if (win) {
  // The ninja in older CMakes stops at 260 characters, and React Native's paths are longer than that
  const cmakes = join(sdk, 'cmake'),
    fit = existsSync(cmakes)
      ? readdirSync(cmakes)
          .filter(v => v.localeCompare('3.31', 'en', { numeric: true }) >= 0)
          .sort()[0]
      : undefined;
  if (!fit) throw new Error('Install CMake 3.31 or newer from the SDK Manager of Android Studio.');
  props.push(`cmake.dir=${slash(join(cmakes, fit))}`);
  env.CMAKE_VERSION = fit;
  const jbr = 'C:\\Program Files\\Android\\Android Studio\\jbr';
  if (existsSync(jbr)) env.JAVA_HOME = jbr;
}
writeFileSync(join(root, 'android/local.properties'), props.join('\n') + '\n');

const adb = join(sdk, 'platform-tools', win ? 'adb.exe' : 'adb'),
  on = args => execFileSync(adb, [...(device ? ['-s', device] : []), ...args], { encoding: 'utf8' }).trim(),
  arch = process.env.RECREO_ARCH ?? (device ? on(['shell', 'getprop', 'ro.product.cpu.abi']) : 'arm64-v8a');
run(
  win ? '.\\gradlew.bat' : './gradlew',
  [`app:assemble${kind === 'release' ? 'Release' : 'Debug'}`, `-PreactNativeArchitectures=${arch}`, '--console=plain', '-q'],
  join(root, 'android'),
);
if (device) {
  console.log(on(['install', '-r', join(root, `android/app/build/outputs/apk/${kind}/app-${kind}.apk`)]));
  if (kind === 'debug') on(['reverse', 'tcp:8081', 'tcp:8081']);
}
