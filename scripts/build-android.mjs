#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const androidDir = path.join(rootDir, 'android-host');

function findJavaHome() {
  if (process.env.JAVA_HOME && fs.existsSync(path.join(process.env.JAVA_HOME, 'bin/java'))) {
    return process.env.JAVA_HOME;
  }
  const home = os.homedir();
  const candidates = [
    path.join(home, '.local/share/JetBrains/Toolbox/apps/intellij-idea/jbr'),
    path.join(home, '.local/share/JetBrains/Toolbox/apps/android-studio/jbr'),
    '/usr/lib/jvm/java-21-openjdk',
    '/usr/lib/jvm/java-17-openjdk',
    path.join(home, '.jdks/corretto-18.0.2'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, 'bin/java'))) return c;
  }
  return undefined;
}

function findGradleExecutable() {
  const gradlew = path.join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
  if (fs.existsSync(gradlew)) return gradlew;

  const distsDir = path.join(os.homedir(), '.gradle/wrapper/dists/gradle-8.13-bin');
  if (fs.existsSync(distsDir)) {
    for (const sub of fs.readdirSync(distsDir)) {
      const bin = path.join(distsDir, sub, 'gradle-8.13/bin/gradle');
      if (fs.existsSync(bin)) return bin;
    }
  }
  return 'gradle';
}

console.log('1/3 Compilation du build statique web (dist/)...');
execFileSync('npm', ['run', 'build'], { cwd: rootDir, stdio: 'inherit' });

const env = { ...process.env };
const javaHome = findJavaHome();
if (javaHome) {
  env.JAVA_HOME = javaHome;
  env.PATH = `${path.join(javaHome, 'bin')}${path.delimiter}${env.PATH ?? ''}`;
}
const defaultSdk = path.join(os.homedir(), 'Android/Sdk');
if (!env.ANDROID_HOME && fs.existsSync(defaultSdk)) {
  env.ANDROID_HOME = defaultSdk;
  env.ANDROID_SDK_ROOT = defaultSdk;
}

const gradleBin = findGradleExecutable();
console.log(`2/3 Compilation de l'APK Android (${gradleBin})...`);
execFileSync(gradleBin, ['assembleRelease', '--no-daemon'], {
  cwd: androidDir,
  env,
  stdio: 'inherit',
});

const builtApk = path.join(
  androidDir,
  'app/build/outputs/apk/release/app-release.apk'
);
const targetApk = path.join(rootDir, 'grimoire-conteur-offline.apk');
if (fs.existsSync(builtApk)) {
  fs.copyFileSync(builtApk, targetApk);
  const sizeMb = (fs.statSync(targetApk).size / (1024 * 1024)).toFixed(2);
  console.log(`3/3 APK prêt (${sizeMb} Mo) : ${targetApk}`);
}
