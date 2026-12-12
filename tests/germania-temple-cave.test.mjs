import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { eligibleExpeditions, eligibleDungeons, normalizeBuildConfig, DEFAULT_CONFIG } from '../src/lib/build-config.mjs';
const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
test('Cueva Templo y Catacumbas aparecen en Germania desde el nivel 40', () => {
  const area = 'de-temple-cave', dungeon = 'dungeon-dark-catacombs';
  assert.equal(eligibleExpeditions(catalog, 39, 'Germania').some(x => x.id === area), false);
  assert.equal(eligibleDungeons(catalog, 39, 'Germania').some(x => x.id === dungeon), false);
  assert.equal(eligibleExpeditions(catalog, 40, 'Germania').some(x => x.id === area), true);
  assert.equal(eligibleDungeons(catalog, 40, 'Germania').some(x => x.id === dungeon), true);
  const config = normalizeBuildConfig({ ...DEFAULT_CONFIG, modules: { ...DEFAULT_CONFIG.modules, expedition: true, dungeon: true }, playerLevel: 40, campaignRegion: 'Germania', expeditionAreaId: area, expeditionEnemyId: 'de-temple-cave-legionaries', dungeonId: dungeon }, catalog);
  assert.equal(config.expedition.area.id, area);
  assert.equal(config.dungeon.id, dungeon);
});
