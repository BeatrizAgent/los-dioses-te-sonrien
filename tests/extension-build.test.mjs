import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import {
  buildExtensionContentScript,
  buildExtensionManifests,
  buildUpdatesJson,
  createZipBuffer,
  EXTENSION_ID,
  EXTENSION_UPDATE_URL,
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

const [fragments, buildConfigSource, runtimeConfigSource, eventsCalendarSource, dashboardThemeSource, dashboardSource] = await Promise.all([
  Promise.all(moduleFiles.map(name => readFile(new URL('../src/bot/' + name, import.meta.url), 'utf8'))),
  readFile(new URL('../src/lib/build-config.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/runtime-config.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/events-calendar.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/dashboard-theme.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/dashboard.js', import.meta.url), 'utf8'),
]);

test('genera content-bot.js sintácticamente válido con configuración mutable, Eventos, Telemetría IA y Dashboard', () => {
  const script = buildExtensionContentScript({
    fragments,
    catalog,
    buildConfigSource,
    runtimeConfigSource,
    eventsCalendarSource,
    dashboardThemeSource,
    dashboardSource,
    extensionVersion: EXTENSION_VERSION,
  });
  assert.doesNotThrow(() => new vm.Script(script));
  assert.ok(!script.includes('__BUILD_CONFIG__'));
  assert.ok(!script.includes('const BUILD_CONFIG = Object.freeze('));
  assert.ok(!script.includes('navigator.locks.request'));
  assert.match(script, /gladibot\.extLock\.v1\./);
  assert.match(script, /__GLADIBOT_OPEN_DASHBOARD__/);
  assert.match(script, /__GLADIBOT_SYNC_PANEL__/);
  assert.match(script, /__GLADIBOT_EVENTS__/);
  assert.match(script, /cmd\.action === 'configure'/);
  assert.match(script, /gladibot\.extConfig\.v1\./);
  assert.match(script, /localApiFetch/);
  assert.match(script, /bot24h/);
  assert.match(script, /smeltFirst/);
  assert.match(script, /scrolls:\[/);
  assert.ok(!script.includes('await fetch(`${remoteApiBase}'));
});

test('puente local transporta telemetría y rechaza destinos ajenos', async () => {
  const source = await readFile(new URL('../src/extension/background.js', import.meta.url), 'utf8');
  let handler; const calls = [];
  const event = { addListener() {} };
  const browser = { runtime: { onMessage: { addListener(fn) { handler = fn; } }, onInstalled: event, onStartup: event }, storage: { local: { get: async () => ({}) } } };
  const ctx = { browser, URL, AbortSignal, Map, Set, fetch: async (url, init) => { calls.push({url, init}); return { ok: true, status: 200, text: async () => '{"ok":true}' }; } };
  vm.runInNewContext(source, ctx);
  const send = msg => new Promise(resolve => handler(msg, {}, resolve));
  const good = await send({type:'localApiFetch',url:'http://127.0.0.1:47631/api/bot/heartbeat',method:'POST',body:'{"botId":"bot-2"}'});
  assert.equal(good.ok, true);
  assert.equal(calls[0].init.redirect, 'error');
  assert.equal(calls[0].init.body, '{"botId":"bot-2"}');
  const bad = await send({type:'localApiFetch',url:'http://127.0.0.1:47631/api/control/state'});
  assert.equal(bad.status, 403);
  assert.equal(calls.length, 1);
});

test('runtime-config hidrata por personaje/servidor, valida reglas y aplica cambios en caliente de forma segura', () => {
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

  const keyA = ctx.extConfigStorageKey('s64-es.gladiatus.gameforge.com', 'CassiusFerox');
  const keyB = ctx.extConfigStorageKey('s64-es.gladiatus.gameforge.com', 'OtroGladiador');
  assert.notEqual(keyA, keyB);

  const defaultCfg = vm.runInContext('DEFAULT_CONFIG', ctx);
  const extCatalog = vm.runInContext('EXT_CATALOG', ctx);
  const initial = ctx.loadExtConfig(storage, keyA, defaultCfg, extCatalog);
  assert.equal(initial.tabernaSync, false);
  assert.equal(initial.allianceChat, false);
  assert.equal(initial.modules.arenaCircus, true);

  const liveConfig = JSON.parse(JSON.stringify(initial));
  const state = {
    pveTarget: 'dungeon',
    dungeonCombatUnknown: true,
    pveRouteGuard: { attempts: 4 },
    smeltTx: { stage: 'melt' },
  };
  const logs = [];

  assert.throws(
    () =>
      ctx.applyHotConfig(
        liveConfig,
        state,
        {
          ...ctx.toInputConfig(liveConfig, extCatalog),
          modules: { ...liveConfig.modules, healing: false, foodMarket: true },
        },
        extCatalog,
        storage,
        keyA,
        m => logs.push(m)
      ),
    /curación/
  );
  assert.equal(liveConfig.modules.healing, true);

  ctx.applyHotConfig(
    liveConfig,
    state,
    {
      ...ctx.toInputConfig(liveConfig, extCatalog),
      playerLevel: 102,
      campaignRegion: 'África',
      remoteControl: true,
      modules: { ...liveConfig.modules, expedition: true, dungeon: true, smelting: false },
      expeditionAreaId: 'af-gorge',
      expeditionEnemyId: 'af-gorge-high-shaman',
      dungeonId: 'dungeon-sasama-last-journey',
      tabernaSync: true,
      allianceChat: true,
    },
    extCatalog,
    storage,
    keyA,
    m => logs.push(m)
  );

  assert.equal(liveConfig.modules.expedition, true);
  assert.equal(liveConfig.expedition.enemy.id, 'af-gorge-high-shaman');
  assert.equal(liveConfig.dungeon.id, 'dungeon-sasama-last-journey');
  assert.equal(liveConfig.remoteControl, true);
  assert.equal(liveConfig.tabernaSync, false);
  assert.equal(liveConfig.allianceChat, false);
  assert.equal(state.pveTarget, null);
  assert.equal(state.dungeonCombatUnknown, false);
  assert.equal(state.pveRouteGuard, undefined);
  assert.deepEqual(state.smeltTx, { stage: 'melt' });
  assert.equal(logs.length, 1);

  const reloaded = ctx.loadExtConfig(storage, keyA, defaultCfg, extCatalog);
  assert.equal(reloaded.expedition.enemy.id, 'af-gorge-high-shaman');
  assert.equal(reloaded.remoteControl, true);

  const patched = ctx.mergeConfigPatch(liveConfig, { modules: { repair: true }, smeltingPriority: 'stamina' }, extCatalog);
  assert.equal(patched.modules.repair, true);
  assert.equal(patched.modules.expedition, true);
  assert.equal(patched.smeltingPriority, 'stamina');
});

test('manifiestos Chrome/Firefox, updates.json y ZIP se generan correctamente', () => {
  const version = EXTENSION_VERSION;
  const { chromeManifest, firefoxManifest } = buildExtensionManifests(version);

  assert.equal(chromeManifest.manifest_version, 3);
  assert.equal(chromeManifest.background.service_worker, 'background.js');
  assert.ok(chromeManifest.web_accessible_resources?.[0]?.resources?.includes('assets/*.png'));
  assert.equal(firefoxManifest.manifest_version, 2);
  assert.ok(firefoxManifest.permissions.includes('https://*.gladiatus.gameforge.com/*'));
  assert.ok(firefoxManifest.permissions.includes('http://127.0.0.1:47631/*'));
  assert.ok(chromeManifest.host_permissions.includes('http://127.0.0.1:47631/*'));
  assert.ok(firefoxManifest.web_accessible_resources.includes('assets/*.png'));
  assert.equal(firefoxManifest.background.scripts[0], 'background.js');
  assert.equal(firefoxManifest.browser_specific_settings.gecko.id, EXTENSION_ID);
  assert.equal(firefoxManifest.browser_specific_settings.gecko.strict_min_version, '140.0');
  assert.deepEqual(firefoxManifest.browser_specific_settings.gecko.data_collection_permissions, { required: ['none'] });
  assert.equal(firefoxManifest.browser_specific_settings.gecko.update_url, EXTENSION_UPDATE_URL);

  const updates = buildUpdatesJson(version);
  assert.equal(updates.addons[EXTENSION_ID].updates[0].version, version);

  const zip = createZipBuffer([
    { name: 'manifest.json', data: JSON.stringify(firefoxManifest) },
    { name: 'background.js', data: 'console.log(1);' },
  ]);
  assert.equal(zip.subarray(0, 4).toString('binary'), 'PK\x03\x04');
  assert.ok(zip.includes(Buffer.from('manifest.json')));
});
