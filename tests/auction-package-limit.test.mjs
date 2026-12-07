import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DEFAULT_CONFIG, normalizeBuildConfig } from '../src/lib/build-config.mjs';
import { configToSearch, searchToConfig } from '../src/lib/install-link.mjs';

const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));

test('packageFoodLimit tiene valor por defecto 20, acepta 0..100 y se serializa en enlaces', () => {
  const baseCfg = normalizeBuildConfig({ ...DEFAULT_CONFIG, modules: { ...DEFAULT_CONFIG.modules, auction: true } }, catalog);
  assert.equal(baseCfg.auction.packageFoodLimit, 20);

  const customInput = { ...DEFAULT_CONFIG, modules: { ...DEFAULT_CONFIG.modules, auction: true }, auction: { antoniusLucius: true, usableFood: true, packageFoodLimit: 12, goldReserve: 50000 } };
  const customCfg = normalizeBuildConfig(customInput, catalog);
  assert.equal(customCfg.auction.packageFoodLimit, 12);

  const search = configToSearch(customInput);
  assert.equal(search.get('auctionFoodCap'), '12');
  const parsed = searchToConfig(search);
  assert.equal(parsed.auction.packageFoodLimit, 12);
  assert.equal(normalizeBuildConfig(parsed, catalog).auction.packageFoodLimit, 12);
});

test('30-guild-market.js respeta packageFoodLimit y 20-healing/60-panel actualizan packageFoodCount', async () => {
  const guildMarket = await readFile(new URL('../src/bot/30-guild-market.js', import.meta.url), 'utf8');
  const healing = await readFile(new URL('../src/bot/20-healing.js', import.meta.url), 'utf8');
  const panel = await readFile(new URL('../src/bot/60-panel.js', import.meta.url), 'utf8');
  assert.match(guildMarket, /cfg\.packageFoodLimit/);
  assert.match(guildMarket, /state\.packageFoodCount/);
  assert.match(healing, /state\.packageFoodCount\s*=/);
  assert.match(panel, /state\.packageFoodCount\s*=/);
});
