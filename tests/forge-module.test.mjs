import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { normalizeBuildConfig } from '../src/lib/build-config.mjs';
import {
  buildExtensionContentScript,
  EXTENSION_VERSION,
  stripExportBuildConfig,
} from '../src/lib/build-extension.mjs';

const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const moduleFiles = [
  '00-bootstrap.js',
  '10-core-and-missions.js',
  '20-healing.js',
  '30-guild-market.js',
  '40-popup-and-pve.js',
  '50-combat-and-arena.js',
  '60-panel-theme.js',
  '60-panel.js',
];

const [fragments, buildConfigSource, runtimeConfigSource, eventsCalendarSource, dashboardThemeSource, dashboardSource, recorderSource] = await Promise.all([
  Promise.all(moduleFiles.map(name => readFile(new URL('../src/bot/' + name, import.meta.url), 'utf8'))),
  readFile(new URL('../src/lib/build-config.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/runtime-config.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/events-calendar.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/dashboard-theme.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/dashboard.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/human-recorder.mjs', import.meta.url), 'utf8'),
]);

test('normalizeBuildConfig admite módulo forge con receta, reserva, límites y guardado de restos', () => {
  const cfg = normalizeBuildConfig({
    playerLevel: 23,
    modules: { forge: true },
    forge: {
      prefix: '0',
      base: '1-1',
      suffix: '20',
      name: '(1lvl) Garrote del conflicto',
      quality: '1',
      goldReserve: 5000,
      maxSlots: 2,
      maxRuns: 2,
      storeSalvage: true,
    },
  }, catalog);
  assert.equal(cfg.modules.forge, true);
  assert.deepEqual(cfg.forge, {
    prefix: '0',
    base: '1-1',
    suffix: '20',
    name: '(1lvl) Garrote del conflicto',
    quality: '1',
    goldReserve: 5000,
    maxSlots: 2,
    maxRuns: 2,
    storeSalvage: true,
  });
});

test('runtime-config conserva la receta forge y reinicia forgeNextAt al cambiar o desactivar', () => {
  const helperCode = [
    stripExportBuildConfig(buildConfigSource),
    `const EXT_CATALOG = ${JSON.stringify(catalog)};`,
    runtimeConfigSource,
  ].join('\n');
  const store = new Map();
  const storage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  const ctx = { JSON, Object, Array, Number, String, Boolean, Set, Math, RangeError, TypeError, encodeURIComponent };
  vm.createContext(ctx);
  vm.runInContext(helperCode, ctx);

  const key = ctx.extConfigStorageKey('s64-es.gladiatus.gameforge.com', 'carrazera2');
  const liveConfig = ctx.loadExtConfig(storage, key, vm.runInContext('DEFAULT_CONFIG', ctx), vm.runInContext('EXT_CATALOG', ctx));
  const state = { forgeNextAt: 9999999999999, forgeLoopTx: { stage: 'awaitRent', slot: 0 } };
  const patchOn = ctx.mergeConfigPatch(liveConfig, {
    modules: { forge: true },
    forge: { prefix: '0', base: '1-2', suffix: '0', name: '(1lvl) Espada corta', goldReserve: 3000 },
  }, vm.runInContext('EXT_CATALOG', ctx));
  ctx.applyHotConfig(liveConfig, state, patchOn, vm.runInContext('EXT_CATALOG', ctx), storage, key, () => {});
  assert.equal(liveConfig.modules.forge, true);
  assert.equal(liveConfig.forge.base, '1-2');
  assert.equal(state.forgeNextAt, 0);

  const patchOff = ctx.mergeConfigPatch(liveConfig, { modules: { forge: false } }, vm.runInContext('EXT_CATALOG', ctx));
  ctx.applyHotConfig(liveConfig, state, patchOff, vm.runInContext('EXT_CATALOG', ctx), storage, key, () => {});
  assert.equal(liveConfig.modules.forge, false);
  assert.equal(state.forgeLoopTx.stage, 'awaitRent');
});

test('el script de extensión compilado incluye el módulo de herrería y protege contra rubíes', () => {
  const script = buildExtensionContentScript({
    fragments,
    catalog,
    buildConfigSource,
    runtimeConfigSource,
    eventsCalendarSource,
    dashboardThemeSource,
    dashboardSource,
    recorderSource,
    extensionVersion: EXTENSION_VERSION,
  });
  assert.doesNotThrow(() => new vm.Script(script));
  assert.match(script, /function forgeModuleTick\(\)/);
  assert.match(script, /function safeForgeModuleTick\(\)/);
  assert.match(script, /function captureForgeCatalog\(\)/);
  assert.match(script, /Herrería \(Forja automática\)/);
  assert.match(script, /payBtn\.querySelector\('\.icon_rubies'\)/);
  assert.match(script, /cmd\.action === 'forge'/);
  assert.match(script, /forgeStorePackagesPending/);
  assert.match(script, /#from-packages/);
  assert.match(script, /function guildStorageModuleTick\(\)/);
  assert.match(script, /function safeGuildStorageTick\(\)/);
  assert.match(script, /guild_deposit/);
  assert.match(script, /guild_withdraw/);
  assert.match(script, /guild_relay/);
  assert.match(script, /pendingGuildAck/);
  assert.match(script, /triedShopTabs/);
  assert.match(script, /hintX/);
  assert.match(script, /#remove-deliver/);
  assert.match(script, /pullStorage/);
  assert.doesNotMatch(script, /#forge_retry'\)\.click/);
});

test('normalizeBuildConfig admite módulo guildStorage con rol bot o main', () => {
  const botCfg = normalizeBuildConfig({
    playerLevel: 23,
    modules: { guildStorage: true },
    guildStorage: { role: 'bot', depositMaterials: true, withdrawMaterials: false, storeInForge: false },
  }, catalog);
  assert.equal(botCfg.modules.guildStorage, true);
  assert.equal(botCfg.guildStorage.role, 'bot');

  const mainCfg = normalizeBuildConfig({
    playerLevel: 23,
    modules: { guildStorage: true, forge: true },
    guildStorage: { role: 'main', withdrawMaterials: true, storeInForge: true },
  }, catalog);
  assert.equal(mainCfg.modules.guildStorage, true);
  assert.equal(mainCfg.guildStorage.role, 'main');
  assert.equal(mainCfg.guildStorage.storeInForge, true);
});

test('extensión v0.12.217 incluye remoteEquipTick con basisPrefix, auction_bid, set_merc_role, navigate y recentLogs', async () => {
  const { readFile } = await import('node:fs/promises');
  const market = await readFile(new URL('../src/bot/30-guild-market.js', import.meta.url), 'utf8');
  const panel = await readFile(new URL('../src/bot/60-panel.js', import.meta.url), 'utf8');
  assert.match(market, /function remoteAuctionBidTick\(\)/);
  assert.match(market, /function remoteEquipTick\(\)/);
  assert.match(market, /tx\.basisPrefix/);
  assert.match(market, /function remoteMercRoleTick\(\)/);
  assert.match(panel, /cmd\.action === 'auction_bid'/);
  assert.match(panel, /cmd\.action === 'equip_item'/);
  assert.match(panel, /cmd\.action === 'set_merc_role'/);
  assert.match(panel, /cmd\.action === 'navigate'/);
  assert.match(panel, /recentLogs/);
  assert.match(market, /#moveStack/);
  assert.match(market, /#linkdestackConfirm/);
  assert.match(market, /rtx\.mode === 'relay' \? null :/);
  assert.match(market, /rtx\.mode === 'withdraw' && \/\^18-\\d\+\$\/\.test/);
  assert.match(panel, /basis: '18-' \+ id/);
});
