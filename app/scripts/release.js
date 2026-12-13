// Publishes a new version of the Android app, which every installed copy then offers as an update (updater.js):
//
//   cd app
//   npm run release -- 1.10 "What's new, one or two sentences."
//
// It sets the version in app/package.json (the app's version number comes from there), builds the APK signed with
// app/signing/ult-arcade.keystore, commits and pushes the version change, and makes the GitHub release v1.10 with
// ULT-Arcade.apk attached. Needs the GitHub CLI (gh) logged in. The website doesn't need this: it updates on every push.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const app = path.resolve(__dirname, '..'), root = path.resolve(app, '..');
const [version, notes] = process.argv.slice(2);
const fail = m => { console.error(m); process.exit(1); };
if (!/^\d+\.\d+$/.test(version || '')) fail('Usage: npm run release -- <version like 1.10> "<what\'s new>"');
if (!notes) fail('Add a line about what\'s new, in quotes, after the version.');
// git and gh get their arguments as they are (a path or text with spaces stays one argument); only npm needs a
// shell on Windows (it's npm.cmd), and it's only given plain words
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' && cmd === 'npm' });
const out = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8' }).trim();

// the new version must be higher than the last release, or phones won't see it as an update
const parts = v => v.split('.').map(Number);
const last = out('gh', ['release', 'view', '--json', 'tagName', '--jq', '.tagName']).replace(/^v/, '');
const [a1, a2] = parts(version), [b1, b2] = parts(last);
if (!(a1 > b1 || (a1 === b1 && a2 > b2))) fail(`The last release is ${last}; the new version must be higher.`);
if (out('git', ['status', '--porcelain', '--untracked-files=no'])) fail('Commit or undo your other changes first (git status), so the release is exactly what is on GitHub.');

// 1. the version number
for (const f of ['package.json', 'package-lock.json']) {
  const p = path.join(app, f), j = JSON.parse(fs.readFileSync(p, 'utf8'));
  j.version = version + '.0';
  if (j.packages && j.packages['']) j.packages[''].version = version + '.0';
  fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n');
}
// 2. the APK
run('npm', ['run', 'apk'], app);
// building rewrites a few generated Android files with different line endings only: put them back
run('git', ['checkout', '--', 'app/android']);
// 3. GitHub: the version change, then the release with the APK
run('git', ['add', 'app/package.json', 'app/package-lock.json']);
if (out('git', ['diff', '--cached', '--name-only'])) run('git', ['commit', '-m', `Android app ${version}`]);   // (already that version: nothing to commit)
run('git', ['push', 'origin', 'HEAD']);
run('gh', ['release', 'create', 'v' + version, path.join(app, 'dist', 'ULT-Arcade.apk'), '--target', out('git', ['rev-parse', 'HEAD']),
  '--title', 'ULT Arcade ' + version, '--notes', notes]);
console.log(`\nULT Arcade ${version} is out. Installed apps offer the update the next time they open.`);
