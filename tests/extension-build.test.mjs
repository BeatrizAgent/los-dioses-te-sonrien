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

const [fragments, buildConfigSource, runtimeConfigSource, eventsCalendarSource, dashboardThemeSource, dashboardSource, recorderSource] = await Promise.all([
  Promise.all(moduleFiles.map(name => readFile(new URL('../src/bot/' + name, import.meta.url), 'utf8'))),
  readFile(new URL('../src/lib/build-config.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/runtime-config.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/events-calendar.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/dashboard-theme.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/dashboard.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/extension/human-recorder.mjs', import.meta.url), 'utf8'),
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
    recorderSource,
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
  assert.match(script, /api\/bot\/learning\/events/);
  assert.ok(script.includes('^bot-(?:[2-9]|1[0-7])$'));
  assert.match(script, /'bot-' \+ \(i \+ 2\)/);
  assert.match(script, /data-tab="bot24h"/);
  assert.match(script, /bot24hTick/);
  assert.match(script, /bot24hFinanceTick/);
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
  const send = (msg, sender = {}) => new Promise(resolve => handler(msg, sender, resolve));
  const good = await send({type:'localApiFetch',url:'http://127.0.0.1:47631/api/bot/heartbeat',method:'POST',body:'{"botId":"bot-2"}'});
  assert.equal(good.ok, true);
  assert.equal(calls[0].init.redirect, 'error');
  assert.equal(calls[0].init.body, '{"botId":"bot-2"}');
  await send({type:'localApiFetch',url:'http://127.0.0.1:47631/api/bot/heartbeat',method:'POST',body:'{}'}, {tab:{url:'https://s65-es.gladiatus.gameforge.com/game/index.php?sh=fixture'}});
  assert.equal(calls[1].init.headers['X-Gladiatus-Server'], 's65-es');
  assert.equal(JSON.stringify(calls[1].init.headers).includes('fixture'), false);
  const bad = await send({type:'localApiFetch',url:'http://127.0.0.1:47631/api/control/state'});
  assert.equal(bad.status, 403);
  assert.equal(calls.length, 2);
});

test('el puente libera un latido si el proceso de fondo deja de responder', async () => {
  const script = buildExtensionContentScript({ fragments, catalog, buildConfigSource, runtimeConfigSource, eventsCalendarSource, dashboardThemeSource, dashboardSource, recorderSource, extensionVersion: EXTENSION_VERSION });
  const start = script.indexOf('    async function __extBotFetch(');
  const end = script.indexOf('    const normAcc =', start);
  assert.ok(start >= 0 && end > start);
  let expire, calls = 0;
  const context = {
    browser: { runtime: { sendMessage: () => { calls++; return calls === 1 ? new Promise(() => {}) : Promise.resolve({ ok: true, status: 200, text: '{}' }); } } },
    setTimeout: fn => { expire = fn; return 1; }, clearTimeout: () => {},
  };
  const fetchBot = vm.runInNewContext(script.slice(start, end) + '\n__extBotFetch', context);
  const first = fetchBot('http://127.0.0.1:47631/api/bot/heartbeat', {});
  expire();
  await assert.rejects(first, /Tiempo de espera del enlace remoto/);
  assert.equal((await fetchBot('http://127.0.0.1:47631/api/bot/heartbeat', {})).ok, true);
  assert.equal(calls, 2);
  context.browser.runtime.sendMessage = () => new Promise(() => {});
  for (const path of ['/api/bot/commands/pending?target=bot-11', '/api/bot/commands/abc/ack']) {
    const pending = fetchBot('http://127.0.0.1:47631' + path, {});
    expire();
    await assert.rejects(pending, /Tiempo de espera del enlace remoto/);
  }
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
  assert.equal(liveConfig.tabernaSync, true);
  assert.equal(liveConfig.allianceChat, true);
  assert.equal(state.pveTarget, null);
  assert.equal(state.dungeonCombatUnknown, false);
  assert.equal(state.pveRouteGuard, undefined);
  assert.deepEqual(state.smeltTx, { stage: 'melt' });
  assert.equal(logs.length, 1);

  const reloaded = ctx.loadExtConfig(storage, keyA, defaultCfg, extCatalog);
  assert.equal(reloaded.expedition.enemy.id, 'af-gorge-high-shaman');
  assert.equal(reloaded.remoteControl, true);

  const patched = ctx.mergeConfigPatch(liveConfig, { modules: { repair: true }, smeltingPriority: 'stamina', bot24h: true, bot24hConfig: { minBid: 50, maxBid: 2500, goldReserve: 1000, sellScrolls: true, claimGold: true, categories: [8, 4, 5] } }, extCatalog);
  assert.equal(patched.modules.repair, true);
  assert.equal(patched.modules.expedition, true);
  assert.equal(patched.smeltingPriority, 'stamina');
  assert.equal(patched.bot24h, true);
  assert.equal(patched.bot24hConfig.maxBid, 2500);
  assert.deepEqual(patched.bot24hConfig.categories, [8, 4, 5]);

  const withCustomTargets = ctx.mergeConfigPatch(
    liveConfig,
    {
      bot24h: false,
      modules: { expedition: true, dungeon: true, auction: true },
      expeditionAreaId: 'af-mesoai-oasis',
      expeditionEnemyId: 'af-mesoai-oasis-demon-elephant',
      dungeonId: 'dungeon-heart-of-decay',
      dungeonLossLimit: 5,
      auction: { antoniusLucius: true, gaiusMarcellus: true, usableFood: false, usableLimit: 6, packageFoodLimit: 12, goldReserve: 12345 },
    },
    extCatalog
  );
  ctx.applyHotConfig(liveConfig, state, withCustomTargets, extCatalog, storage, keyA, () => {});
  const offPatch = ctx.mergeConfigPatch(liveConfig, { modules: { expedition: false, dungeon: false, auction: false } }, extCatalog);
  ctx.applyHotConfig(liveConfig, state, offPatch, extCatalog, storage, keyA, () => {});
  assert.equal(liveConfig.expedition, null);
  assert.equal(liveConfig.dungeon, null);
  assert.equal(liveConfig.auction, null);

  const hydratedWhileOff = JSON.parse(JSON.stringify(defaultCfg));
  const reloadedOff = ctx.loadExtConfig(storage, keyA, defaultCfg, extCatalog);
  for (const k of Object.keys(hydratedWhileOff)) delete hydratedWhileOff[k];
  Object.assign(hydratedWhileOff, reloadedOff);
  if (reloadedOff.__preservedInput) ctx.attachPreservedInput(hydratedWhileOff, reloadedOff.__preservedInput);

  const onPatch = ctx.mergeConfigPatch(hydratedWhileOff, { modules: { expedition: true, dungeon: true, auction: true } }, extCatalog);
  ctx.applyHotConfig(hydratedWhileOff, state, onPatch, extCatalog, storage, keyA, () => {});
  assert.equal(hydratedWhileOff.expedition.area.id, 'af-mesoai-oasis');
  assert.equal(hydratedWhileOff.expedition.enemy.id, 'af-mesoai-oasis-demon-elephant');
  assert.equal(hydratedWhileOff.dungeon.id, 'dungeon-heart-of-decay');
  assert.equal(hydratedWhileOff.dungeon.lossLimit, 5);
  assert.equal(hydratedWhileOff.auction.goldReserve, 12345);
  assert.equal(hydratedWhileOff.auction.usableLimit, 6);
});

test('manifiestos Chrome/Firefox, updates.json y ZIP se generan correctamente', () => {
  const version = EXTENSION_VERSION;
  const { chromeManifest, firefoxManifest } = buildExtensionManifests(version);

  assert.equal(chromeManifest.manifest_version, 3);
  assert.ok(chromeManifest.permissions.includes('scripting'));
  assert.equal(chromeManifest.background.service_worker, 'background.js');
  assert.ok(chromeManifest.web_accessible_resources?.[0]?.resources?.includes('assets/*.png'));
  assert.equal(firefoxManifest.manifest_version, 2);
  assert.ok(firefoxManifest.permissions.includes('https://*.gladiatus.gameforge.com/*'));
  assert.ok(firefoxManifest.permissions.includes('https://taberna.yampi.eu/*'));
  assert.ok(chromeManifest.host_permissions.includes('https://taberna.yampi.eu/*'));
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

test('background recarga pestañas Gladiatus tras error de red/túnel sin repetir aborts', async () => {
  const source = await readFile(new URL('../src/extension/background.js', import.meta.url), 'utf8');
  let onHeaders, onError;
  const updated = [];
  const timers = [];
  const event = { addListener() {} };
  const browser = {
    runtime: { onMessage: event, onInstalled: event, onStartup: event },
    storage: { local: { get: async () => ({}) } },
    webRequest: {
      onHeadersReceived: { addListener(fn) { onHeaders = fn; } },
      onErrorOccurred: { addListener(fn) { onError = fn; } },
    },
    tabs: { update: async (tabId, data) => updated.push({ tabId, data }), onUpdated: event, onRemoved: event },
  };
  const ctx = { browser, URL, AbortSignal, Map, Set, setTimeout: (fn, ms) => timers.push({ fn, ms }), fetch: async () => ({ ok: true, status: 200, text: async () => '{}' }) };
  vm.runInNewContext(source, ctx);
  const url = 'https://s65-es.gladiatus.gameforge.com/game/index.php?mod=overview&sh=abc';
  onError({ tabId: 7, type: 'main_frame', url, error: 'NS_BINDING_ABORTED' });
  assert.equal(timers.length, 0);
  onError({ tabId: 7, type: 'main_frame', url, error: 'NS_ERROR_PROXY_CONNECTION_REFUSED' });
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 4000);
  await timers[0].fn();
  assert.equal(updated.length, 1);
  assert.equal(updated[0].tabId, 7);
  assert.equal(updated[0].data.url, url);
  onHeaders({ tabId: 8, type: 'main_frame', url, statusCode: 502 });
  assert.equal(timers.length, 2);
  assert.equal(timers[1].ms, 1500);
});
