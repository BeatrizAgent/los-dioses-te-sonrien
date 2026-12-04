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
    usableLimit: 10,
    goldReserve: 50000,
  });
  const script = buildUserscript(cfg, fragments);
  assert.doesNotThrow(() => new vm.Script(script));
  assert.match(script, /@version\s+0\.12\.88/);
});

test('50-combat-and-arena.js inyecta subastas debajo de críticos y permite mod=auction y mod=inventory', () => {
  const combat = fragments[5];
  const idxRepair = combat.indexOf('BUILD_CONFIG.modules.repair && safeRepairTick()');
  const idxGold = combat.indexOf('BUILD_CONFIG.modules.guildGold && goldTick()');
  const idxSmelt = combat.indexOf('BUILD_CONFIG.modules.smelting && safeSmeltingTick()');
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
  assert.match(market, /hay pujas existentes\|ya hay pujas\|oferta existente/i);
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

test('20-healing.js incluye fallback a Bienes generales (sub=3, subsub=1) filtrando solo comida 7-x', () => {
  const healing = fragments[2];
  assert.match(healing, /function npcFoodTick\(\)/);
  assert.match(healing, /mod=inventory"\]\[href\*="sub=3"/);
  assert.match(healing, /subsub=1/);
  assert.match(healing, /\/\^7-\\d\+\$\/\.test\(basis\)/);
  assert.match(healing, /healBagSwitchAt<900/);
});
