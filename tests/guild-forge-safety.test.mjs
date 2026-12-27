import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../src/bot/30-guild-market.js', import.meta.url), 'utf8');
const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));

test('pila coincide por todos los campos y nunca por hash aislado', () => {
  const context = vm.createContext({});
  vm.runInContext(section('  function guildItemQuality(', '  function guildStorageModuleTick('), context);
  const attrs = { 'data-hash': 'abcd1234', 'data-basis': '18-1', 'data-quality': '1', 'data-amount': '1' };
  const item = { getAttribute: name => attrs[name] ?? null, classList: { contains: () => false } };
  const spec = { hash: 'abcd1234', basis: '18-1', quality: 1, amount: 1 };
  assert.equal(context.guildItemMatches(item, spec), true);
  for (const change of [{ hash: 'other1234' }, { basis: '18-2' }, { quality: 0 }, { amount: 2 }]) {
    assert.equal(context.guildItemMatches(item, { ...spec, ...change }), false);
  }
  delete attrs['data-amount'];
  assert.equal(context.guildItemMatches(item, spec), false);
  const greenNoAttr = { getAttribute: name => ({ 'data-hash': 'abcd1234', 'data-basis': '18-1', 'data-amount': '5' })[name] ?? null, classList: { contains: cls => cls === 'item-i-green' } };
  assert.equal(context.guildItemMatches(greenNoAttr, { hash: 'abcd1234', basis: '18-1', quality: 0, amount: 5 }), true);
});

test('forja no repite pago incierto ni guarda todos los paquetes', () => {
  const state = { running: true, forgeLoopTx: { stage: 'awaitRent', slot: 0, actionAt: 1 } };
  const slot = { classList: { contains: cls => cls === 'forge_closed' || cls === 'tabActive' } };
  const context = vm.createContext({
    BUILD_CONFIG: { modules: { forge: true } }, state, ownerActive: true,
    captcha: () => false, verified: () => true, save: () => {}, captureForgeCatalog: () => {},
    mod: 'forge', sub: 'forge', document: { querySelectorAll: () => Array(6).fill(slot) },
    Date: { now: () => 40000 },
  });
  vm.runInContext(section('  function forgeModuleTick(', '  function safeForgeModuleTick('), context);
  assert.equal(context.forgeModuleTick(), false);
  assert.equal(state.forgeLoopTx.blocked, true);
  assert.equal(context.forgeModuleTick(), false);
  delete state.forgeLoopTx;
  state.forgeStorePackagesPending = true;
  assert.equal(context.forgeModuleTick(), false);
  assert.equal(state.forgeStorePackagesPending, true);
});

test('movimiento de baúl incierto queda bloqueado sin repetir tras vencimiento', () => {
  const state = { guildTransferTx: { mode: 'deposit', at: 1000, awaitMove: { from: 'inv', match: { basis: '18-1', quality: 1, amount: 1 }, prevCount: 1, at: 1000 } } };
  const item = { getAttribute: name => ({ 'data-basis': '18-1', 'data-quality': '1', 'data-amount': '1' })[name] ?? null, classList: { contains: () => false } };
  const inv = { querySelectorAll: () => [item] }, shop = { querySelectorAll: () => [] };
  const doc = { querySelector: selector => selector.startsWith('#shop') ? shop : selector === '#inv' ? inv : null, querySelectorAll: selector => selector === '#shop_nav .shopTab' ? [{textContent:'Ⅰ',classList:{contains:cls=>cls==='active'}}] : [] };
  const context = vm.createContext({ state, BUILD_CONFIG: {}, ownerActive: true, captcha: () => false, verified: () => true, save: () => {}, mod: 'guildStorage', document: doc, Date: { now: () => 20000 } });
  vm.runInContext(section('  function guildItemQuality(', '  function safeGuildStorageTick('), context);
  assert.equal(context.guildStorageModuleTick(), false);
  assert.equal(state.guildTransferTx.blocked, true);
  assert.equal(context.guildStorageModuleTick(), false);
});
