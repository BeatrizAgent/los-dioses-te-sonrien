import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import catalog from '../src/data/catalog.json' with { type: 'json' };
import { DEFAULT_CONFIG, normalizeBuildConfig, buildUserscript } from '../src/lib/build-config.mjs';
import { configToSearch, searchToConfig } from '../src/lib/install-link.mjs';

const names = [
  '00-bootstrap.js',
  '10-core-and-missions.js',
  '20-healing.js',
  '30-guild-market.js',
  '40-popup-and-pve.js',
  '50-combat-and-arena.js',
  '60-panel-theme.js',
  '60-panel.js',
];
const fragments = await Promise.all(
  names.map(name => readFile(new URL(`../src/bot/${name}`, import.meta.url), 'utf8'))
);

test('normalizeBuildConfig admite módulo auction con reserva 50.000 y límite 10 utilizables', () => {
  const cfg = normalizeBuildConfig({
    ...DEFAULT_CONFIG,
    modules: { ...DEFAULT_CONFIG.modules, auction: true },
  }, catalog);
  assert.equal(cfg.modules.auction, true);
  assert.deepEqual(cfg.auction, {
    antoniusLucius: true,
    gaiusMarcellus: false,
    usableFood: true,
    usableLimit: 10,
    packageFoodLimit: 20,
    goldReserve: 50000,
  });
  const script = buildUserscript(cfg, fragments);
  assert.doesNotThrow(() => new vm.Script(script));
  assert.match(script, /@version\s+0\.12\.323/);
});

test('50-combat-and-arena.js inyecta subastas debajo de críticos y permite mod=auction y mod=inventory', () => {
  const combat = fragments[5];
  const idxRepair = combat.indexOf('BUILD_CONFIG.modules.repair && safeRepairTick()');
  const idxGold = combat.indexOf('if(goldTick())return;');
  const idxSmelt = combat.indexOf('smeltTurn && safeSmeltingTick()');
  const idxAuction = combat.indexOf('BUILD_CONFIG.modules.auction && auctionTick(true)');
  assert.ok(idxRepair > 0 && idxGold > idxRepair && idxSmelt > idxGold && idxAuction > idxSmelt,
    'auctionTick debe ejecutarse después de repair, guildGold y smelting');
  assert.match(combat, /auction:\['mod','ttype','sh'\]/);
  assert.match(combat, /inventory:\['mod','sub','subsub','sh'\]/);
  assert.match(combat, /state\.npcFoodTx && npcFoodTick\(\)/);
  assert.match(combat, /state\.npcFoodNeeded && healthPercent<=40 && npcFoodTick\(\)/);
});

test('30-guild-market.js contiene reloj x5, detección de rollover, reserva 50k y filtro Antonius/Lucius + utilizables', () => {
  const market = fragments[3];
  assert.match(market, /AUCTION_TEAM_BOTS/);
  assert.match(market, /AUCTION_X5_DEFAULT_CYCLE_MS/);
  assert.match(market, /parseAuctionPhaseText/);
  assert.match(market, /updateAuctionClock/);
  assert.match(market, /auctionWatchUrgency/);
  assert.match(market, /gold - amount < cfg\.goldReserve/);
  assert.match(market, /\\b\(\?:antonius\|lucius\)\\b\/i/);
  assert.match(market, /a\[href\*="mod=player"\]/);
  const lvlFn = market.slice(market.indexOf('  function desiredAuctionLevel('), market.indexOf('  function auctionNextInterval('));
  const lctx = { Number, String };
  vm.createContext(lctx);
  vm.runInContext(lvlFn, lctx);
  const sel = { options: ['64','70','75','80','85','90','95'].map(v => ({ value: v })) };
  assert.equal(lctx.desiredAuctionLevel(sel, { query: 'Lucius' }), '85');
  assert.equal(lctx.desiredAuctionLevel(sel, { query: 'Antonius' }), '90');
  assert.equal(lctx.desiredAuctionLevel(sel, { query: '' }), '64');
});

test('subastas son modulares: Bot 6 puede activar solo comida sin Antonius/Lucius y serializar el enlace', () => {
  const input = {
    ...DEFAULT_CONFIG,
    allianceMember: 'CassianVesper',
    modules: { ...DEFAULT_CONFIG.modules, auction: true },
    auction: { antoniusLucius: false, usableFood: true, goldReserve: 50000 },
  };
  const qs = configToSearch(input);
  assert.equal(qs.get('auction'), 'food');
  assert.equal(qs.get('auctionReserve'), '50000');
  const parsed = searchToConfig(qs);
  const cfg = normalizeBuildConfig(parsed, catalog);
  assert.equal(cfg.auction.antoniusLucius, false);
  assert.equal(cfg.auction.usableFood, true);
  assert.equal(cfg.auction.goldReserve, 50000);
});

test('fundición nunca selecciona ni busca objetos Antonius o Lucius', () => {
  const market = fragments[3];
  const namesLine = market.split('\n').find(l => l.includes('const smeltNames='));
  assert.ok(namesLine, 'smeltNames debe existir');
  assert.doesNotMatch(namesLine, /Antonius|Lucius/i, 'Antonius y Lucius no deben estar en smeltNames');
  const smeltFn = market.slice(market.indexOf('  function smeltItem('), market.indexOf('  function smeltNav('));
  const ctx = { visible: () => true, validItemHash: () => true, Number, JSON };
  vm.createContext(ctx);
  vm.runInContext(smeltFn, ctx);
  const makeEl = (name, basis = '5-7') => ({
    classList: { contains: c => c === 'item-i-blue' },
    getAttribute: k => ({ 'data-basis': basis, 'data-quality': '1', 'data-tooltip': JSON.stringify([[[name]]]), 'data-hash': 'h-1', 'data-measurement-x': '1', 'data-measurement-y': '1' }[k] ?? null),
    closest: () => ({ textContent: 'Subasta' }),
  });
  assert.equal(ctx.smeltItem(makeEl('Brazaletes de hierro Lucius de la Liturgia')), null);
  assert.equal(ctx.smeltItem(makeEl('Casco Antonius del Infierno', '4-11')), null);
  assert.ok(ctx.smeltItem(makeEl('Guantes Servius del Peligro')));
  // También debe reconocer equipo azul/verde por data-quality/tooltip incluso sin clases GCA
  const rawBlue = {
    classList: { contains: () => false },
    getAttribute: k => ({ 'data-basis': '1-16', 'data-quality': '1', 'data-tooltip': JSON.stringify([[['Gladius Grasscrawlers', '#5159F7']]]), 'data-hash': 'h-2', 'data-measurement-x': '1', 'data-measurement-y': '2' }[k] ?? null),
    closest: () => ({ textContent: 'Mazmorra' }),
  };
  assert.equal(ctx.smeltItem(rawBlue)?.quality, 'blue');
  assert.match(market, /for \(const mode of \['2', '3'\]\)/);
});

test('20-healing.js incluye fallback a Bienes generales (sub=3, subsub=1) y rezo en Templum sin comida', () => {
  const healing = fragments[2];
  assert.match(healing, /function npcFoodTick\(\)/);
  assert.match(healing, /mod=inventory"\]\[href\*="sub=3"/);
  assert.match(healing, /subsub=1/);
  assert.match(healing, /\/\^7-\\d\+\$\/\.test\(basis\)/);
  assert.match(healing, /healBagSwitchAt<900/);
  assert.match(healing, /function templePrayTick\(\)/);
  assert.match(healing, /function templeEndPrayerTick\(\)/);
  assert.match(healing, /mod=guildTemple/);
  assert.match(healing, /submod=prayStart/);
  assert.match(healing, /submod=prayEnd/);
  assert.match(fragments[5], /guildTemple:\['mod','submod','sh'\]/);
  assert.match(fragments[5], /templePrayTick\(\)/);
  assert.match(fragments[5], /templeEndPrayerTick\(\)/);
  assert.doesNotMatch(fragments[5], /templePrayReason='pvePoints'/);
});

test('30-guild-market.js reporta bidStatus en chivato, acumula por paso y escanea aunque falte oro sobre reserva', () => {
  const market = fragments[3];
  assert.match(market, /auctionFindsByStep/);
  assert.match(market, /bidStatus/);
  assert.match(market, /'need_gold'/);
  assert.match(market, /canScanChivato/);
  assert.match(market, /function auctionPlanList\(scanOnly = false\)/);
});
test('Gaius y Marcellus son opcionales y sobreviven al enlace de instalación', () => {
  const input={...DEFAULT_CONFIG,remoteControl:true,modules:{...DEFAULT_CONFIG.modules,auction:true},auction:{antoniusLucius:false,gaiusMarcellus:true,usableFood:false}};
  assert.throws(()=>normalizeBuildConfig({...input,remoteControl:false},catalog),/control remoto/);
  const cfg=normalizeBuildConfig(input,catalog);
  assert.equal(cfg.auction.gaiusMarcellus,true);
  const qs=configToSearch(input); assert.match(qs.get('auction'),/gaius/);
  assert.equal(normalizeBuildConfig(searchToConfig(qs),catalog).auction.gaiusMarcellus,true);
});
test('plan de subastas busca Gaius y Marcellus solo si se activan', () => {
  const market=fragments[3];
  const start=market.indexOf('  function auctionPlanList('), end=market.indexOf('  function desiredAuctionLevel(',start);
  const run=enabled=>vm.runInNewContext(market.slice(start,end)+'\nauctionPlanList(false)',{ BUILD_CONFIG:{bot24h:false}, auctionConfig:()=>({antoniusLucius:false,gaiusMarcellus:enabled,usableFood:false}), auctionClockFor:()=>({}) });
  assert.equal(run(false).length,0);
  assert.deepEqual(Array.from(run(true), x=>`${x.mode}:${x.query}`),['2:Gaius','3:Marcelo']);
});
test('plan de subastas busca Antonius en gladiadores (2) y Lucius en mercenarios (3)', () => {
  const market=fragments[3];
  const start=market.indexOf('  function auctionPlanList('), end=market.indexOf('  function desiredAuctionLevel(',start);
  const run=playerLevel=>vm.runInNewContext(market.slice(start,end)+'\nauctionPlanList(false)',{ BUILD_CONFIG:{bot24h:false,playerLevel}, auctionConfig:()=>({antoniusLucius:true,gaiusMarcellus:false,usableFood:false}), auctionClockFor:()=>({}) });
  assert.deepEqual(Array.from(run(90), x=>`${x.mode}:${x.query}`),['2:Antonius','3:Lucius']);
  assert.deepEqual(Array.from(run(50), x=>`${x.mode}:${x.query}`),['2:Táliths','3:Táliths']);
  assert.deepEqual(Array.from(run(20), x=>`${x.mode}:${x.query}`),['2:Uróthiens']);
});
test('una puja coordinada espera la reserva y no pulsa si el gestor falla o rechaza', async () => {
  const market=fragments[3].replace(/\r\n/g, '\n');
  const start=market.indexOf('    if (picked) {\n      if (BUILD_CONFIG.remoteControl');
  const end=market.indexOf('    const nextIdx = stepIdx + 1;',start);
  assert.ok(start>=0 && end>start);
  let clicks=0, response=null;
  const ctx={BUILD_CONFIG:{remoteControl:true},cfg:{gaiusMarcellus:true},window:{__GLADIBOT_AUCTION_RESERVE__:async()=>response}, state:{}, picked:{id:'123',name:'Gaius',amount:100,bidBtn:{click(){clicks++;}}}, step:{mode:'2',category:0}, now:Date.now(), gold:1000, auctionReservationPermit:null, auctionReservationPending:null, auctionReservationRetryAt:0, updateMessage(){},save(){},log(){}, Date, Number, Promise};
  const attempt=vm.runInNewContext('(function(){'+market.slice(start,end)+'})',ctx);
  attempt(); await new Promise(resolve=>setImmediate(resolve)); assert.equal(clicks,0);
  ctx.auctionReservationRetryAt=0; response={granted:false,expiresAt:Date.now()+60000}; attempt(); await new Promise(resolve=>setImmediate(resolve)); assert.equal(clicks,0); assert.ok(ctx.state.auctionTeamReservations['2:123']);
  response={granted:true}; attempt(); await new Promise(resolve=>setImmediate(resolve)); attempt(); assert.equal(clicks,1);
});
test('la reserva de subasta usa el relay y conserva el aislamiento de cuenta', () => {
  const panel=fragments[7];
  assert.match(panel,/window\.__GLADIBOT_AUCTION_RESERVE__/);
  assert.match(panel,/\/api\/bot\/auction-reserve/);
  assert.match(panel,/botId: remoteCfg\.botId, character: accountName, server: host\.split/);
});
test('bot24h funciona sin telemetría, sobrevive al enlace web y permite sobrepujar rivales', async () => {
  const input = {
    ...DEFAULT_CONFIG,
    remoteControl: false,
    modules: { ...DEFAULT_CONFIG.modules, smelting: true, auction: true },
    smeltingPriority: 'scrolls',
    smeltFirst: true,
    bot24h: true,
    bot24hConfig: { minBid: 10, maxBid: 4500, goldReserve: 3000, sellScrolls: true, claimGold: false, categories: [8, 4, 5, 2, 3] },
  };
  const cfg = normalizeBuildConfig(input, catalog);
  assert.equal(cfg.bot24h, true);
  assert.equal(cfg.remoteControl, false);
  assert.equal(cfg.modules.smelting, true);
  assert.equal(cfg.modules.auction, true);
  assert.equal(cfg.smeltFirst, true);
  assert.deepEqual(cfg.bot24hConfig, { minBid: 10, maxBid: 4500, goldReserve: 3000, sellScrolls: true, claimGold: false, categories: [8, 4, 5, 2, 3] });
  const qs = configToSearch(input);
  assert.equal(qs.get('bot24h'), '1');
  const roundtrip = normalizeBuildConfig(searchToConfig(qs), catalog);
  assert.equal(roundtrip.bot24h, true);
  assert.equal(roundtrip.bot24hConfig.maxBid, 4500);
  assert.equal(roundtrip.bot24hConfig.claimGold, false);
  const market = fragments[3];
  const astro = await readFile(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  assert.match(astro, /id="bot24h-mode"/);
  assert.match(astro, /id="bot24h-fields"/);
  assert.match(market, /unconfirmedBidIds/);
  assert.match(market, /if \(wasOurBid && !ownBidText && !isTeamBid && clock\.bidIds\) delete clock\.bidIds\[id\]/);
  assert.doesNotMatch(market, /if \(is24h && \(isPlayerItem \|\| hasExistingBid\)\) continue;/);
});

test('smeltPurple permite fundir equipo lila (q=2) cuando está habilitado y sigue protegiendo Lucius/Antonius y naranja/rojo', () => {
  const market = fragments[3];
  const smeltFn = market.slice(market.indexOf('  function smeltItem('), market.indexOf('  function smeltNav('));
  const ctxOff = { visible: () => true, validItemHash: () => true, Number, JSON, BUILD_CONFIG: { smeltPurple: false } };
  vm.createContext(ctxOff);
  vm.runInContext(smeltFn, ctxOff);
  const ctxOn = { visible: () => true, validItemHash: () => true, Number, JSON, BUILD_CONFIG: { smeltPurple: true } };
  vm.createContext(ctxOn);
  vm.runInContext(smeltFn, ctxOn);
  const ctxAll = { visible: () => true, validItemHash: () => true, Number, JSON, BUILD_CONFIG: { smeltPurple: true, smeltOrange: true, smeltRed: true } };
  vm.createContext(ctxAll);
  vm.runInContext(smeltFn, ctxAll);
  const makeEl = (name, q = '2', cls = 'item-i-purple', basis = '5-7') => ({
    classList: { contains: c => c === cls },
    getAttribute: k => ({ 'data-basis': basis, 'data-quality': q, 'data-tooltip': JSON.stringify([[[name]]]), 'data-hash': 'h-9', 'data-measurement-x': '1', 'data-measurement-y': '1' }[k] ?? null),
    closest: () => ({ textContent: 'Mazmorra' }),
  });
  assert.equal(ctxOff.smeltItem(makeEl('Guantes Sentarions del Peligro')), null);
  assert.equal(ctxOn.smeltItem(makeEl('Guantes Sentarions del Peligro'))?.quality, 'purple');
  assert.equal(ctxOn.smeltItem(makeEl('Brazaletes Lucius de las Artes Marciales')), null);
  assert.equal(ctxOn.smeltItem(makeEl('Casco Sentarions Naranja', '3', 'item-i-orange')), null);
  assert.equal(ctxAll.smeltItem(makeEl('Casco Sentarions Naranja', '3', 'item-i-orange'))?.quality, 'orange');
  assert.equal(ctxAll.smeltItem(makeEl('Espada Ichorus Roja', '4', 'item-i-red', '1-3'))?.quality, 'red');
  assert.equal(ctxAll.smeltItem(makeEl('Coraza Sebastianus Roja', '4', 'item-i-red', '3-7')), null);
  assert.equal(ctxAll.smeltItem(makeEl('Casco Lucius Naranja', '3', 'item-i-orange', '4-2')), null);
});

test('remoteControl permite activar subastas sin pujar comida ni Antonius/Lucius', () => {
  const input = {
    ...DEFAULT_CONFIG,
    remoteControl: true,
    modules: { ...DEFAULT_CONFIG.modules, auction: true },
    auction: { antoniusLucius: false, gaiusMarcellus: false, usableFood: false, goldReserve: 50000 },
  };
  assert.throws(() => normalizeBuildConfig({ ...input, remoteControl: false }, catalog), /Selecciona al menos una/);
  const cfg = normalizeBuildConfig(input, catalog);
  assert.equal(cfg.modules.auction, true);
  assert.equal(cfg.auction.usableFood, false);
  assert.equal(cfg.auction.antoniusLucius, false);
  const qs = configToSearch(input);
  assert.equal(qs.get('auction'), '');
  const roundtrip = normalizeBuildConfig(searchToConfig(qs), catalog);
  assert.equal(roundtrip.auction.usableFood, false);
  assert.equal(roundtrip.auction.antoniusLucius, false);
});

test('selectHealingBag reinicia healBagSwitchAt obsoleto al cambiar de módulo sin bloquear comida', () => {
  const healing = fragments[2];
  const helpers = healing.slice(healing.indexOf('  function rememberUnknownPackageFood('), healing.indexOf('  function packageFoodTick('));
  const skip = healing.slice(healing.indexOf('  function skipHealing('), healing.indexOf('  function dragFood('));
  let clicks = 0, now = 10000;
  const state = { running: true, healBagSwitchAt: now, healBagSwitchMod: 'overview', pendingPackageFood: { hash: 'food-1' } };
  const bag = { click: () => clicks++ };
  const ctx = { state, mod: 'packages', Date: { now: () => now }, visible: () => true, validItemHash: x => !!x, save() {}, log() {} };
  now += 20000;
  vm.createContext(ctx);
  vm.runInContext(helpers + skip, ctx);
  ctx.selectHealingBag(bag);
  assert.equal(clicks, 1);
  assert.equal(state.healBagSwitchAt, now);
  assert.equal(state.healBagSwitchMod, 'packages');
  assert.deepEqual(Array.from(state.unknownPackageFood || []), []);
});

test('bot24hBlockedScrolls caduca a los 30 min y smeltDone registra éxitos al iniciar fundición', () => {
  const guildMarket = fragments[3];
  const fnDetails = guildMarket.slice(guildMarket.indexOf('  function bot24hScrollDetails('), guildMarket.indexOf('  const SCROLL_SELL_TARGETS'));
  const state = {
    bot24hBlockedScrolls: ['h-old', 'h-fresh'],
    bot24hBlockedScrollsAt: { 'h-old': 1000, 'h-fresh': 1700000 },
  };
  const el = hash => ({
    getAttribute: k => ({ 'data-basis': '20-4', 'data-hash': hash, 'data-measurement-x': '1', 'data-measurement-y': '1', 'data-price-gold': '25000', 'data-tooltip': JSON.stringify([[['Pergaminos Test']]]) }[k] ?? null),
  });
  const ctx = { state, Date: { now: () => 2000000 }, visible: () => true, validItemHash: () => true };
  vm.createContext(ctx);
  vm.runInContext(fnDetails, ctx);
  assert.equal(ctx.bot24hScrollDetails(el('h-fresh')), null);
  assert.equal(ctx.bot24hScrollDetails(el('h-old'))?.hash, 'h-old');
  assert.deepEqual(Array.from(state.bot24hBlockedScrolls), ['h-fresh']);
  assert.match(guildMarket, /smeltDone\('Fundición iniciada: '\+tx\.name\+'\.',3000,'success'\)/);
  assert.match(guildMarket, /smeltDone\('Fundición aplazada: reserva de oro insuficiente\.', 120000\)/);
});

test('60-panel.js evita ranuras de baúl (512..515) en snapshot y remoteEquipTick valida targetSlot y espacio al recoger paquete', () => {
  const panel = fragments[7];
  const guildMarket = fragments[3];
  assert.match(panel, /el\.parentElement\?\.closest\('\[data-container-number\]'\)/);
  assert.match(panel, /\/\^\(\[2-9\]\|1\[0-5\]\)\$\/\.test\(rawSlot\)/);
  assert.match(guildMarket, /isValidDollSlot = s =>/);
  assert.match(guildMarket, /claimTriedBags/);
  assert.match(guildMarket, /Baúles I–IV sin espacio suficiente para recoger el paquete\./);
});

test('subastas protegen miembros reales de la alianza además de AUCTION_TEAM_BOTS y baúles se limitan a I–IV', () => {
  const market = fragments[3];
  const panel = fragments[7];
  const start = market.indexOf('  const AUCTION_TEAM_BOTS');
  const end = market.indexOf('  const AUCTION_MERC_QUERIES', start);
  const state = {
    allianceRoster: { host: 's64-es.gladiatus.gameforge.com', character: 'CassiusFerox', at: Date.now(), members: ['princesa_lia', 'saul:)', 'hollow'] },
  };
  const ctx = { state, host: 's64-es.gladiatus.gameforge.com', accountName: 'CassiusFerox', Date, String, Number, Set, RegExp, Object, Array };
  vm.createContext(ctx);
  vm.runInContext(market.slice(start, end), ctx);

  const rosterDoc = {
    querySelector: s => s === '#content' ? { textContent: 'Miembros de alianza' } : null,
    querySelectorAll: () => [
      { textContent: ' Princesa_Lia ' },
      { textContent: 'Saul:)' },
      { textContent: 'Princesa_Lia' },
    ],
  };
  assert.deepEqual(Array.from(ctx.parseAllianceRosterFromDoc(rosterDoc)), ['princesa_lia', 'saul:)']);

  const teamNames = ctx.getAuctionTeamNames('cassiusferox');
  assert.equal(teamNames.has('princesa_lia'), true);
  assert.equal(teamNames.has('saul:)'), true);
  assert.equal(teamNames.has('cassiusferox'), false);

  const makeForm = (bidder, text = '') => ({
    querySelectorAll: () => bidder ? [{ textContent: bidder }] : [],
  });
  assert.equal(ctx.isTeamBidderMatch(makeForm('Princesa_Lia'), 'princesa_lia puja minima', 'cassiusferox', teamNames), true);
  assert.equal(ctx.isTeamBidderMatch(makeForm('Saul:)'), 'saul:) puja minima', 'cassiusferox', teamNames), true);
  assert.equal(ctx.isTeamBidderMatch(makeForm('RivalExterno'), 'rivalexterno puja minima', 'cassiusferox', teamNames), false);

  assert.match(panel, /bagIndex >= 1 && bagIndex <= 4/);
  assert.match(panel, /\^51\[2-5\]\$/);
  assert.doesNotMatch(market, /51\[2-9\]/);
});
