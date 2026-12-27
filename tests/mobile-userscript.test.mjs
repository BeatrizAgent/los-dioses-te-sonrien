import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const astroSource = await readFile(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
const healSource = await readFile(new URL('../src/bot/20-healing.js', import.meta.url), 'utf8');
const marketSource = await readFile(new URL('../src/bot/30-guild-market.js', import.meta.url), 'utf8');
const combatSource = await readFile(new URL('../src/bot/50-combat-and-arena.js', import.meta.url), 'utf8');

test('la web móvil activa expedición por defecto y omite taberna, telemetría, paquetes de oro y reparación', () => {
  assert.match(astroSource, /<input[^>]*name="expedition"[^>]*checked/);
  assert.doesNotMatch(astroSource, /id="taberna-sync"/);
  assert.doesNotMatch(astroSource, /id="alliance-chat"/);
  assert.doesNotMatch(astroSource, /id="remote-control"/);
  assert.doesNotMatch(astroSource, /name="guildGold"/);
  assert.doesNotMatch(astroSource, /name="foodMarket"/);
  assert.doesNotMatch(astroSource, /name="repair"/);
});

test('cooldownSeconds reconoce etiquetas móviles y en inglés sin romper temporizadores', () => {
  const fnSource = healSource.slice(healSource.indexOf('  function cooldownSeconds('), healSource.indexOf('  function discardPendingFight('));
  const ctx = { Number, String };
  vm.createContext(ctx);
  vm.runInContext(fnSource, ctx);
  assert.equal(ctx.cooldownSeconds('Ir a la Expedición'), 0);
  assert.equal(ctx.cooldownSeconds('Go to Expedition'), 0);
  assert.equal(ctx.cooldownSeconds('Expedición'), 0);
  assert.equal(ctx.cooldownSeconds('04:15'), 255);
  assert.equal(ctx.cooldownSeconds('-'), null);
});

test('packageFoodTick aplaza 1h si detecta paquetes sin Crazy Addon', () => {
  const body = healSource.slice(healSource.indexOf('  function packageFoodTick('), healSource.indexOf('  function dragFood('));
  const now = 1_000_000;
  const state = { packageCollectTrip: true, packageScan: { key: '1:7', at: now - 10000 } };
  const pkgEl = {
    getAttribute: k => ({ 'data-hash': 'h1', 'data-tooltip': '[]' }[k] ?? null),
    hasAttribute: () => false,
  };
  const bag = { classList: { contains: () => true }, getAttribute: () => '512' };
  const inv = { querySelectorAll: () => [] };
  const packages = { querySelectorAll: () => [pkgEl] };
  const ctx = {
    state, mod: 'packages', params: new URLSearchParams('f=7'),
    location: { href: 'https://s65-es.gladiatus.gameforge.com/game/index.php?mod=packages&f=7', origin: 'https://s65-es.gladiatus.gameforge.com' },
    URL, Date: { now: () => now }, Number, String, Array, Object,
    document: { querySelector: s => ({ '#inv': inv, '#packages': packages, '#inventory_nav a': bag }[s] || null) },
    visible: x => !!x, validItemHash: x => !!x, inventorySpace: () => true, healingFood: () => null,
    packageUsable: () => null, selectHealingBag: () => {}, rememberUnknownPackageFood: () => {},
    log: () => {}, save: () => {}, BUILD_CONFIG: { modules: { foodMarket: false, healing: true } },
  };
  vm.createContext(ctx);
  vm.runInContext(body, ctx);
  assert.equal(ctx.packageFoodTick(), true);
  assert.ok(state.noGcaPackagesUntil >= now + 3600000);
  assert.ok(state.packageCollectAt >= now + 1800000);
  assert.equal(state.packageCollectTrip, false);
});

test('repairTick cancela sin bloquear ataques si falta Crazy Addon y aplaza 4h si faltan materiales', () => {
  const start = marketSource.indexOf('  let repairDiagnosticPhase=');
  const end = marketSource.indexOf('  const AUCTION_TEAM_BOTS', start);
  const repairCode = marketSource.slice(start, end);
  const now = 2_000_000;
  const tx = { stage: 'resources', slotIndex: 0, at: now, actionAt: now, item: { name: 'Botas', refinementValue: 40, refinementMax: 100 } };
  const slots = Array.from({ length: 6 }, (_, i) => ({ classList: { contains: s => i === 0 && (s === 'tabActive' || s === 'forge_opened') } }));
  const state = { repairTx: tx };
  const ctx = {
    state, BUILD_CONFIG: { modules: { repair: true } }, mod: 'forge', sub: 'workbench',
    params: new URLSearchParams('mod=forge&submod=workbench'), Date: { now: () => now }, Number, String, Object, Array,
    document: { querySelectorAll: s => s === '#forge_nav > div' ? slots : [], querySelector: () => null },
    visible: x => !!x, save: () => {}, log: () => {},
    repairAcknowledge: () => false, repairRestore: () => false, repairBlock: () => { tx.blocked = true; }, repairItem: () => null,
  };
  vm.createContext(ctx);
  vm.runInContext(repairCode, ctx);
  assert.equal(ctx.repairTick(), true);
  assert.equal(tx.stage, 'cancel');
  assert.notEqual(tx.blocked, true);

  // Al restaurar tras cancelación por falta de recursos o GCA, aplaza 4 horas
  const eqItem = { mock: { hash: 'h1', name: 'Botas', basis: '8-1', quality: '0', level: 10, owner: 'P', width: 1, height: 1, refinementValue: 40, refinementMax: 100, refinement: 40 } };
  const bag = { classList: { contains: () => true }, getAttribute: () => 'true' };
  const target = { querySelector: () => eqItem };
  const state2 = { repairTx: { stage: 'verifyRestore', slot: '10', cancelled: true, reason: 'Faltan recursos estándar o Ceres suficientes.', at: now, actionAt: now, item: { ...eqItem.mock } } };
  const ctx2 = {
    ...ctx, state: state2, mod: 'overview', sub: '', params: new URLSearchParams('mod=overview'),
    document: { querySelector: s => s.includes('data-bag-number') ? bag : s === '#inv' ? { querySelectorAll: () => [] } : s.includes('data-container-number') ? target : null, querySelectorAll: () => [] },
    selectMainGladiator: () => 'ready', mainGladiatorSelected: () => true, repairItem: e => e?.mock || null, repairSame: () => true,
  };
  vm.createContext(ctx2);
  vm.runInContext(repairCode, ctx2);
  assert.equal(ctx2.repairTick(), true);
  assert.equal(state2.repairTx, null);
  assert.ok(state2.repairNextAt >= now + 14400000);
});

test('bot24hTick cede el turno cuando hay entrenamiento o venta de entrenamiento activa', () => {
  const fnStart = marketSource.indexOf('  function bot24hTick()');
  const fnEnd = marketSource.indexOf('  function finishRemoteTx(', fnStart);
  const code = marketSource.slice(fnStart, fnEnd);
  const ctx = {
    BUILD_CONFIG: { bot24h: true }, ownerActive: true, state: { running: true, trainingTx: { stage: 'awaitTrain' } },
    captcha: () => false, verified: () => true, bot24hFinanceTick: () => true, auctionTick: () => true, safeSmeltingTick: () => true,
    goldBalance: () => 50000, bot24hConfig: () => ({ goldReserve: 500 }), Date, Number,
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  assert.equal(ctx.bot24hTick(), false);
  ctx.state = { running: true, bot24hScrollTx: { purpose: 'training' } };
  assert.equal(ctx.bot24hTick(), false);
});

test('combatTick acepta puntos sin barra total y omite recogida automática de paquetes cuando no hay Crazy Addon', () => {
  assert.match(combatSource, /\^?\(\?:\\\\d\+\|\\\\d\+\\s\*\(\?:\\\/\)|readPointsNow = sel => \{ const raw = \(document\.querySelector\(sel\)\?\.textContent \|\| ''\)\.trim\(\); const m = \/\^\(\\d\+\)\(\?:\\s\*\\\/\\s\*\\d\+\)\?\$\/\.exec\(raw\)/);
  assert.match(combatSource, /const canAutoCollectPackages = BUILD_CONFIG\.remoteControl === true \|\| Date\.now\(\) >= \(state\.noGcaPackagesUntil \|\| 0\)/);
});
