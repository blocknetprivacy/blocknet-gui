const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const security = JSON.parse(read('src-tauri/tauri.conf.json')).app.security;
const html = read('index.html');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const js = read('main.js');

function cspSources(directive) {
  const parts = security.csp.split(';').map(s => s.trim().split(/\s+/));
  const hit = parts.find(p => p[0] === directive) || parts.find(p => p[0] === 'default-src');
  return hit ? hit.slice(1) : [];
}
function cssRule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hit = css.match(new RegExp('(?:^|})\\s*' + escaped + '\\s*\\{([^}]*)\\}'));
  assert.ok(hit, selector);
  return hit[1];
}
function shipped(name) {
  const start = js.search(new RegExp('^(?:async )?function ' + name + '\\(', 'm'));
  assert.notEqual(start, -1, name);
  return js.slice(start, js.indexOf('\n}', start) + 2);
}

test('the page still hides elements with style attributes, so the build must keep them allowed', () => {
  const hidden = html.match(/\sstyle="display: none;"/g) || [];
  assert.ok(hidden.length > 0);
  assert.match(js, /\sstyle="/);
});

test('style-src allows inline styles and holds no nonce or hash', () => {
  const sources = cspSources('style-src');
  assert.ok(sources.includes("'unsafe-inline'"), sources.join(' '));
  assert.deepEqual(sources.filter(s => /^'(nonce|sha\d+)-/.test(s)), []);
});

test('Tauri may not add a nonce to style-src, because a nonce makes WebKit ignore unsafe-inline and every style attribute', () => {
  const off = security.dangerousDisableAssetCspModification;
  assert.ok(off === true || (Array.isArray(off) && off.includes('style-src')), JSON.stringify(off));
});

test('script-src stays under Tauri control', () => {
  const off = security.dangerousDisableAssetCspModification;
  assert.notEqual(off, true);
  assert.equal(Array.isArray(off) && off.includes('script-src'), false);
  assert.deepEqual(cspSources('script-src'), ["'self'"]);
});

test('the speed-up popup covers the window, so the stylesheet hides it and not a style attribute', () => {
  const tag = html.match(/<div id="speedup-modal"[^>]*>/);
  assert.ok(tag);
  assert.match(tag[0], /class="speedup-modal-bg"/);
  assert.doesNotMatch(tag[0], /style=/);
  const rule = cssRule('.speedup-modal-bg');
  assert.match(rule, /position:\s*fixed/);
  assert.match(rule, /display:\s*none/);
});

test('the speed-up popup opens with display flex and closes with display none', () => {
  assert.match(shipped('renderSpeedUpShell'), /modal\.style\.display = 'flex'/);
  assert.match(shipped('closeSpeedUp'), /modal\.style\.display = 'none'/);
});
