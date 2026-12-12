import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/bot/60-panel.js', import.meta.url), 'utf8');
const start = source.indexOf('    function remoteIdentityVisible() {');
const end = source.indexOf('    async function ackRemoteCommand', start);
assert.ok(start >= 0 && end > start);
const fn = source.slice(start, end);
function observed({ name = 'Prueba', cached = 'Prueba', visible = true, mod = 'overview', query = '' } = {}) {
  const context = { document: { querySelector: () => ({ textContent: name, getClientRects: () => visible ? [1] : [] }) }, accountName: cached, mod, params: new URLSearchParams(query) };
  return vm.runInNewContext(`${fn}\nremoteIdentityVisible()`, context);
}
test('órdenes remotas requieren nombre visible en visión general propia', () => {
  assert.equal(observed(), true);
  assert.equal(observed({ name: 'Otro' }), false);
  assert.equal(observed({ visible: false }), false);
  assert.equal(observed({ mod: 'quests' }), false);
  assert.equal(observed({ query: 'doll=2' }), false);
});

test('navegación solo mantiene enlace con identidad vigente y misma huella de sesión', () => {
  const context = { document: { querySelector: () => null }, accountName:'Prueba', mod:'quests', params:new URLSearchParams(),
    verified:()=>true, ID:'id', sessionFingerprint:'actual', sessionStorage:{getItem:()=>JSON.stringify({sessionFingerprint:'actual'})} };
  assert.equal(vm.runInNewContext(`${fn}\nremoteIdentitySafe()`, context), true);
  context.sessionStorage.getItem = () => JSON.stringify({sessionFingerprint:'distinta'});
  assert.equal(vm.runInNewContext(`${fn}\nremoteIdentitySafe()`, context), false);
  context.sessionStorage.getItem = () => JSON.stringify({});
  assert.equal(vm.runInNewContext(`${fn}\nremoteIdentitySafe()`, context), false);
  context.verified = () => false;
  context.sessionStorage.getItem = () => JSON.stringify({sessionFingerprint:'actual'});
  assert.equal(vm.runInNewContext(`${fn}\nremoteIdentitySafe()`, context), false);
});

test('una orden incierta permanece bloqueada tras cerrar y abrir pestaña', () => {
  const start = source.indexOf('    function remoteCommandStart(id) {');
  const end = source.indexOf('    async function ackRemoteCommand', start);
  assert.ok(start >= 0 && end > start);
  const commandFn = source.slice(start, end);
  const values = new Map();
  const storage = { getItem: key => values.has(key) ? values.get(key) : null, setItem: (key, value) => values.set(key, value) };
  const run = () => vm.runInNewContext(`${commandFn}\nremoteCommandStart('id-ficticio')`, { localStorage: storage });
  assert.equal(run().fresh, true);
  assert.equal(run().fresh, false);
  assert.equal(run().value, '{}');
  values.set('gladibot.remote.command.id-ficticio', JSON.stringify({ ok: true, detail: 'confirmado' }));
  assert.equal(JSON.parse(run().value).ok, true);
});
