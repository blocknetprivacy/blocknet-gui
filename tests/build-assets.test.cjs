const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const build = JSON.parse(fs.readFileSync(path.join(root, 'src-tauri/tauri.conf.json'), 'utf8')).build;

function loadedFiles() {
  const refs = [];
  for (const m of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) refs.push(m[1]);
  for (const m of html.matchAll(/<link[^>]*rel="stylesheet"[^>]*\shref="([^"]+)"/g)) refs.push(m[1]);
  return refs.filter(r => !/^[a-z]+:/i.test(r)).map(r => r.split('?')[0]);
}
function copiedFiles() {
  const copied = [];
  for (const step of build.beforeBuildCommand.split('&&').map(s => s.trim())) {
    const words = step.split(/\s+/);
    if (words[0] !== 'cp' || words[words.length - 1] !== 'ui/') continue;
    copied.push(...words.slice(1, -1).filter(w => !w.startsWith('-')));
  }
  return copied;
}

test('the page loads at least its scripts and its stylesheet from local files', () => {
  const files = loadedFiles();
  assert.ok(files.includes('main.js'), files.join(' '));
  assert.ok(files.includes('styles.css'), files.join(' '));
});

test('every script and stylesheet the page loads is copied into the release build', () => {
  const copied = copiedFiles();
  assert.equal(build.frontendDist, '../ui');
  assert.deepEqual(loadedFiles().filter(f => !copied.includes(f)), []);
});

test('every file the release build copies exists', () => {
  assert.deepEqual(copiedFiles().filter(f => !fs.existsSync(path.join(root, f))), []);
});
