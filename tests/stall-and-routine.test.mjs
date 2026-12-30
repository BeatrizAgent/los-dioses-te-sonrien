import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const combatSrc = await readFile(new URL('../src/bot/50-combat-and-arena.js', import.meta.url), 'utf8');
const pveSrc = await readFile(new URL('../src/bot/40-popup-and-pve.js', import.meta.url), 'utf8');
const panelSrc = await readFile(new URL('../src/bot/60-panel.js', import.meta.url), 'utf8');

test('combatTick prioriza combate listo sobre mantenimiento en otra página, pero respeta snipe de subasta', () => {
  const calls = [];
  const state = { running: true, packageCollectAt: 0 };
  const bars = {
    '#cooldown_bar_expedition': { textContent: '0:00' },
    '#expeditionpoints_value': { textContent: '5 / 12' },
  };
  const ctx = {
    state,
    ownerActive: true,
    mod: 'overview',
    sub: '',
    params: new URLSearchParams(),
    Date,
    Number,
    BUILD_CONFIG: {
      modules: { expedition: true, repair: true, smelting: true, guildGold: true, healing: true, auction: true },
    },
    document: { querySelector: s => bars[s] || null, querySelectorAll: () => [] },
    visible: () => false,
    captcha: () => false,
    verified: () => true,
    lootTick: () => false,
    pveStallTick: () => false,
    healthReading: () => ({ current: 1000, maximum: 1000 }),
    cooldownSeconds: s => (s === '0:00' ? 0 : 10),
    safeRepairTick: () => { calls.push('repair'); return true; },
    safeSmeltingTick: () => { calls.push('smelt'); return true; },
    goldTick: activeOnly => { if (activeOnly) return false; calls.push('gold'); return true; },
    packageFoodTick: () => { calls.push('packages'); return true; },
    auctionWatchUrgency: () => 'watch',
    auctionDue: () => true,
    auctionTick: () => { calls.push('auction'); return true; },
    pveTick: () => { calls.push('pve'); return true; },
    save() {},
    log() {},
  };
  vm.runInNewContext(combatSrc.slice(combatSrc.indexOf('  function combatTick()')) + '\ncombatTick()', ctx);
  assert.deepEqual(calls, ['pve']);

  // Snipe de subasta sí tiene prioridad sobre combate
  calls.length = 0;
  ctx.auctionWatchUrgency = () => 'snipe';
  vm.runInNewContext(combatSrc.slice(combatSrc.indexOf('  function combatTick()')) + '\ncombatTick()', ctx);
  assert.deepEqual(calls, ['auction']);

  // Oro también recibe turno si combate permanece disponible continuamente.
  calls.length = 0;
  ctx.auctionWatchUrgency = () => 'watch';
  ctx.BUILD_CONFIG.modules.repair = false;
  ctx.state.goldWaitingSince = Date.now()-121000;
  vm.runInNewContext(combatSrc.slice(combatSrc.indexOf('  function combatTick()')) + '\ncombatTick()', ctx);
  assert.deepEqual(calls, ['gold']);

  // Después de una espera prolongada, fundición recibe turno incluso si PvE está listo.
  calls.length = 0;
  ctx.auctionWatchUrgency = () => 'watch';
  ctx.state.smeltWaitingSince = Date.now()-121000;
  ctx.BUILD_CONFIG.modules.repair = false;
  ctx.BUILD_CONFIG.modules.guildGold = false;
  ctx.BUILD_CONFIG.modules.healing = false;
  vm.runInNewContext(combatSrc.slice(combatSrc.indexOf('  function combatTick()')) + '\ncombatTick()', ctx);
  assert.deepEqual(calls, ['smelt']);

  // Una ruta aplazada no debe impedir que se revise fundición.
  calls.length = 0;
  ctx.auctionWatchUrgency = () => 'watch';
  ctx.state.expeditionRouteRetryAt = Date.now()+300000;
  ctx.BUILD_CONFIG.modules.repair = false;
  ctx.BUILD_CONFIG.modules.guildGold = false;
  ctx.BUILD_CONFIG.modules.healing = false;
  vm.runInNewContext(combatSrc.slice(combatSrc.indexOf('  function combatTick()')) + '\ncombatTick()', ctx);
  assert.deepEqual(calls, ['smelt']);
});

test('stallRecoveryTick limpia bloqueos transitorios caducados a los 45s sin recargar y redirige a overview en páginas auxiliares', () => {
  const now = 1_700_000_000_000;
  const assigned = [];
  const state = { running: true, pveEntryAt: now - 50_000 };
  const ctx = {
    state,
    ownerActive: true,
    mod: 'reports',
    sub: 'showCombatReport',
    params: new URLSearchParams('mod=reports&submod=showCombatReport&t=0&reportId=123'),
    Date: { now: () => now },
    Number,
    JSON,
    URL,
    location: {
      href: 'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=reports&submod=showCombatReport&t=0&reportId=123',
      origin: 'https://s64-es.gladiatus.gameforge.com',
      assign: u => assigned.push(u),
    },
    BUILD_CONFIG: { modules: { expedition: true } },
    document: {
      querySelector: s => s.includes('mod=overview')
        ? { getAttribute: () => 'index.php?mod=overview&sh=abc' }
        : s === '#cooldown_bar_expedition'
          ? { textContent: '0:00' }
          : s === '#expeditionpoints_value'
            ? { textContent: '4 / 12' }
            : null,
    },
    captcha: () => false,
    verified: () => true,
    healthReading: () => ({ current: 1000, maximum: 1000 }),
    cooldownSeconds: () => 0,
    save() {},
    log() {},
  };
  const fnSlice = combatSrc.slice(combatSrc.indexOf('  let stallObservation=null;'), combatSrc.indexOf('  function combatTick()'));
  // Primer tick registra observación; 46s después limpia pveEntryAt sin recargar
  let fakeNow = now - 46_000;
  ctx.Date = { now: () => fakeNow };
  const script = new vm.Script(fnSlice + '\nfunction run(f){ return stallRecoveryTick(f); }');
  script.runInNewContext(ctx);
  assert.equal(ctx.run(false), false);
  fakeNow = now;
  assert.equal(ctx.run(false), true);
  assert.equal(state.pveEntryAt, undefined);
  assert.equal(assigned.length, 0);

  // Sin bloqueo transitorio, tras 46s en página auxiliar sin tx activa, vuelve a overview
  assert.equal(ctx.run(false), false);
  fakeNow = now + 46_000;
  assert.equal(ctx.run(false), true);
  assert.equal(assigned.length, 1);
  assert.match(assigned[0], /mod=overview/);
});

test('pveStallTick detecta atasco PvE a los 120s (2 minutos)', () => {
  let fakeNow = 1_700_000_000_000;
  const navCalls = [];
  const state = {};
  const ctx = {
    state,
    Date: { now: () => fakeNow },
    Number,
    URL,
    location: { href: 'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=location', origin: 'https://s64-es.gladiatus.gameforge.com' },
    BUILD_CONFIG: { modules: { expedition: true }, expedition: { area: { id: '1' } } },
    document: {
      querySelector: s => {
        if (s === '#expeditionpoints_value') return { textContent: '5 / 12' };
        if (s === '#cooldown_bar_expedition') return { textContent: '0:00', querySelector: () => ({}) };
        if (s.includes('mod=overview')) return { getAttribute: () => 'index.php?mod=overview&sh=abc' };
        return null;
      },
    },
    visible: x => !!x,
    captcha: () => false,
    verified: () => true,
    cooldownSeconds: () => 0,
    navigation: (_link, msg) => { navCalls.push(msg); return true; },
    save() {},
    log() {},
  };
  const fnSlice = pveSrc.slice(pveSrc.indexOf('  function pveStallTick('), pveSrc.indexOf('  function pveTick()'));
  const script = new vm.Script(fnSlice + '\nfunction run(){ return pveStallTick(100); }');
  script.runInNewContext(ctx);
  assert.equal(ctx.run(), false);
  fakeNow += 119_000;
  assert.equal(ctx.run(), false);
  fakeNow += 2_000;
  assert.equal(ctx.run(), true);
  assert.equal(navCalls.length, 1);
});

test('prepare_sleep y caducidad de preparingSleep reemplazan el mensaje transitorio por estado final', async () => {
  const sleepSlice = panelSrc.slice(
    panelSrc.indexOf("} else if (cmd.action === 'prepare_sleep') {"),
    panelSrc.indexOf("} else {\n            await ackRemoteCommand(cmd.id, false, 'Acción no soportada")
  );
  assert.match(sleepSlice, /Apagado seguro completado; bot pausado\./);
  assert.match(sleepSlice, /renderStatus\(\);/);

  const now = 1_700_000_000_000;
  const state = {
    running: false,
    preparingSleep: now - 95_000,
    message: 'Preparando apagado seguro: cerrando operaciones en curso.',
  };
  const ctx = {
    state,
    ownerActive: true,
    mod: 'overview',
    sub: '',
    params: new URLSearchParams(),
    Date: { now: () => now },
    Number,
    BUILD_CONFIG: { modules: {}, remoteControl: true },
    document: { querySelector: () => null },
    captcha: () => false,
    verified: () => true,
    save() {},
  };
  vm.runInNewContext(combatSrc.slice(combatSrc.indexOf('  function combatTick()')) + '\ncombatTick()', ctx);
  assert.equal(state.preparingSleep, undefined);
  assert.equal(state.message, 'Apagado seguro completado; bot pausado.');
});
