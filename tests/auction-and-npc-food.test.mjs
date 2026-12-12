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
    usableFood: true,
    smeltEquipment: false,
    usableLimit: 10,
    packageFoodLimit: 20,
    goldReserve: 50000,
  });
  const script = buildUserscript(cfg, fragments);
  assert.doesNotThrow(() => new vm.Script(script));
  assert.match(script, /@version\s+0\.12\.107/);
});

test('modo de subasta de fundición se activa de forma independiente', () => {
  const cfg = normalizeBuildConfig({ ...DEFAULT_CONFIG, modules: { ...DEFAULT_CONFIG.modules, auction: true }, auction: { antoniusLucius: false, usableFood: false, smeltEquipment: true, goldReserve: 0 } }, catalog);
  assert.equal(cfg.auction.smeltEquipment, true);
  assert.equal(cfg.auction.goldReserve, 0);
  assert.equal(cfg.auction.antoniusLucius, false);
  assert.equal(cfg.auction.usableFood, false);
});

test('modo para fundir recorre ambas subastas y excluye categorías no fundibles', () => {
  const market = fragments[3];
  const source = market.slice(market.indexOf('  function auctionPlanList()'), market.indexOf('  function desiredAuctionLevel('));
  const ctx = { auctionConfig: () => ({ smeltEquipment:true, antoniusLucius:false, usableFood:false }) };
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  const plan = Array.from(ctx.auctionPlanList());
  assert.equal(plan.length, 12);
  assert.deepEqual([...new Set(plan.map(s => s.mode))], ['2', '3']);
  assert.deepEqual([...new Set(plan.map(s => s.category))], [1,2,3,4,5,8]);
  assert.ok(plan.every(s => s.smeltEquipment));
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
  const ctx = { visible: () => true, validItemHash: () => true, Number, JSON, BUILD_CONFIG: { auction: null } };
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
});
