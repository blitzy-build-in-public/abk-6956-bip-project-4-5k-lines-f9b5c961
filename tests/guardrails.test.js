/* The two repository-wide constraints that drift silently between reviews: the tracked-line
 * ceiling (criterion 11, counted in newlines exactly as wc -l counts them) and the ban on dynamic code, HTML strings, network calls, storage and absolute URLs (criterion 12). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
// README.md documents the local address and this suite holds the patterns, so neither is scanned.
const SCANNED = ['index.html', 'styles', 'src'];
const REQUIRED = ['index.html', 'styles/app.css', 'src/main.js', 'src/engine.js', 'src/ui/render.js',
  'src/calculator/tokenize.js', 'src/calculator/evaluate.js', 'src/calculator/format.js', 'src/ui/keymap.js'];
// One row per banned construct, written as a pattern because using one is itself forbidden; no 'g'
// or 'y' flag, so a shared pattern never carries a lastIndex from one file into the next.
const BANNED = [
  ['dynamic code', /eval\(/],
  ['dynamic function', /new Function/],
  ['string timer', /set(?:Timeout|Interval)\s*\(\s*['"`]/],
  ['HTML string', /innerHTML|outerHTML/],
  ['document write', /document\.write/],
  ['network call', /fetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/],
  ['storage access', /localStorage|sessionStorage|indexedDB|document\.cookie|caches\./],
  ['file system access', /showOpenFilePicker|showSaveFilePicker|showDirectoryPicker|FileReader/],
  ['absolute URL', /https?:\/\//],
  ['HTML sink', /insertAdjacentHTML|setHTMLUnsafe|createContextualFragment|DOMParser/],
  ['protocol-relative URL', /(?:src|href)\s*=\s*["']\/\//],
];

/** Lists one shipped path, walking a directory recursively; entries stay root-relative. */
function collect(path) {
  if (!statSync(join(root, path)).isDirectory()) return [path];
  return readdirSync(join(root, path)).flatMap((name) => collect(join(path, name)));
}

test('tracked files stay within the 5000-line ceiling', () => {
  const args = ['ls-files', '-z', '--cached', '--others', '--exclude-standard'];
  const git = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  assert.equal(git.error, undefined, `git could not start: ${git.error?.message}`);
  assert.equal(git.status, 0, `git ls-files failed: ${git.stderr}`);
  const files = git.stdout.split('\0').filter(Boolean);
  assert.ok(files.length > 0, 'git listed no file, so the count would be vacuous');
  const total = files.reduce((sum, file) => {
    const text = readFileSync(join(root, file), 'utf8');
    return sum + (text.match(/\n/g) ?? []).length;
  }, 0);
  assert.ok(total <= 5000, `tracked lines ${total} exceed the 5000-line ceiling`);
});

test('shipped files hold no forbidden construct', () => {
  const targets = SCANNED.flatMap(collect);
  assert.ok(targets.length >= REQUIRED.length, `scanned ${targets.length} files, expected the shipped set`);
  for (const required of REQUIRED) assert.ok(targets.includes(required), `missing scan target ${required}`);
  for (const target of targets) {
    const text = readFileSync(join(root, target), 'utf8');
    for (const [label, pattern] of BANNED) assert.equal(pattern.test(text), false, `${label} in ${target}`);
  }
});
