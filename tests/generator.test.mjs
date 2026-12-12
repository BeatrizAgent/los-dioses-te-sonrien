import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { buildUserscript, DEFAULT_CONFIG, normalizeBuildConfig, eligibleExpeditions } from '../src/lib/build-config.mjs';

const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const names = ['00-bootstrap.js','10-core-and-missions.js','20-healing.js','30-guild-market.js','40-popup-and-pve.js','50-combat-and-arena.js','60-panel-theme.js','60-panel.js'];
const fragments = await Promise.all(names.map(name => readFile(new URL('../src/bot/' + name, import.meta.url), 'utf8')));

test('genera un userscript completo desde los ocho módulos y sustituye la configuración', () => {
  const config = normalizeBuildConfig(DEFAULT_CONFIG, catalog);
  const result = buildUserscript(config, fragments);
  assert.match(result, /@name\s+Los Dioses Te Sonríen/);
  assert.match(result, /@version\s+0\.12\.109/);
  assert.match(result, /const BUILD_CONFIG = Object\.freeze\(\{"playerLevel":20/);
  assert.ok(result.trimEnd().endsWith('})();'));
  assert.ok(!result.includes('__BUILD_CONFIG__'));
  assert.ok(!result.includes('gist.githubusercontent.com'));
  assert.doesNotThrow(() => new vm.Script(result));
});

test('la configuración conserva la posición elegida del enemigo', () => {
  const config = normalizeBuildConfig({
    playerLevel: 90,
    modules: { ...DEFAULT_CONFIG.modules, expedition: true },
    expeditionAreaId: 'af-gorge',
    expeditionEnemyId: 'af-gorge-high-shaman',
  }, catalog);
  assert.equal(config.expedition.enemy.name, 'Sumo Chamán');
  assert.equal(config.expedition.enemy.position, 4);
});

test('genera expediciones y mazmorras accesibles por debajo de nivel 92', () => {
  for (const area of catalog.expeditions.filter(item => item.entryLevel < 92)) {
    const level = Math.max(1, area.entryLevel);
    for (const enemy of area.enemies) {
      const config = normalizeBuildConfig({ playerLevel: level, campaignRegion: area.region, modules: { expedition: true }, expeditionAreaId: area.id, expeditionEnemyId: enemy.id }, catalog);
      assert.equal(config.expedition.enemy.position, enemy.position);
      assert.deepEqual(config.expedition.peers.map(peer => [peer.id, peer.name, peer.position]), area.enemies.map(peer => [peer.id, peer.name, peer.position]));
      assert.doesNotThrow(() => new vm.Script(buildUserscript(config, fragments)));
    }
  }
  for (const dungeon of catalog.dungeons.filter(item => item.entryLevel < 92)) {
    const config = normalizeBuildConfig({ playerLevel: Math.max(1, dungeon.entryLevel), campaignRegion: dungeon.region, modules: { dungeon: true }, dungeonId: dungeon.id }, catalog);
    assert.equal(config.dungeon.id, dungeon.id);
    assert.equal(config.dungeon.difficulty, dungeon.difficulty);
    assert.doesNotThrow(() => new vm.Script(buildUserscript(config, fragments)));
  }
});

test('rechaza nivel, zona, objetivo y mazmorra fuera del catálogo accesible', () => {
  assert.throws(() => normalizeBuildConfig({ ...DEFAULT_CONFIG, playerLevel: 105 }, catalog), /entre 1 y 104/);
  assert.throws(() => normalizeBuildConfig({
    playerLevel: 20,
    modules: { ...DEFAULT_CONFIG.modules, expedition: true },
    expeditionAreaId: 'af-gorge',
    expeditionEnemyId: 'af-gorge-high-shaman',
  }, catalog), /no alcanza el acceso/);
  assert.throws(() => normalizeBuildConfig({
    playerLevel: 20,
    modules: { ...DEFAULT_CONFIG.modules, dungeon: true },
    dungeonId: 'dungeon-sasama-last-journey',
  }, catalog), /no alcanza el acceso/);
});

test('rechaza una expedición y una mazmorra de regiones distintas', () => {
  assert.throws(() => normalizeBuildConfig({
    playerLevel: 90,
    modules: { ...DEFAULT_CONFIG.modules, expedition: true, dungeon: true },
    expeditionAreaId: 'af-gorge',
    expeditionEnemyId: 'af-gorge-high-shaman',
    dungeonId: 'dungeon-dark-catacombs',
  }, catalog), /misma región/);
});

test('conserva región única cuando se activan ambos módulos PvE', () => {
  const config = normalizeBuildConfig({
    ...DEFAULT_CONFIG,
    modules: { ...DEFAULT_CONFIG.modules, expedition: true, dungeon: true },
  }, catalog);
  assert.equal(config.campaignRegion, 'África');
  assert.equal(config.expedition.area.region, config.campaignRegion);
  assert.equal(config.dungeon.region, config.campaignRegion);
});

test('rechaza objetivos PvE que no coinciden con la región seleccionada', () => {
  assert.throws(() => normalizeBuildConfig({
    playerLevel: 90,
    campaignRegion: 'Germania',
    modules: { ...DEFAULT_CONFIG.modules, expedition: true },
    expeditionAreaId: 'af-gorge',
    expeditionEnemyId: 'af-gorge-high-shaman',
  }, catalog), /región seleccionada/);
});

test('el código generado valida CAPTCHA y no contiene funciones premium añadidas por el generador', () => {
  const result = buildUserscript(normalizeBuildConfig(DEFAULT_CONFIG, catalog), fragments);
  assert.match(result, /CAPTCHA detectado\. Intervención humana requerida\./);
  assert.match(result, /rub\[ií\]\|diamant\|premium/);
});

test('los módulos opcionales se limitan según las casillas y preservan las comprobaciones pendientes', () => {
  assert.match(fragments[5], /const goldCanRun=BUILD_CONFIG\.modules\.guildGold/);
  assert.match(fragments[5], /mod === 'quests' && BUILD_CONFIG\.modules\.missions/);
  assert.match(fragments[5], /!BUILD_CONFIG\.modules\.arenaCircus/);
  assert.match(fragments[5], /goldTick\(true\)/);
  assert.match(fragments[5], /state\.pendingHeal \|\| state\.packageFoodTrip/);
});


test('Germania nivel 102 ofrece Mina y Externsteine avanzada', () => {
  for (const enemy of catalog.expeditions.find(x => x.id === 'de-mine').enemies) {
    const cfg = normalizeBuildConfig({playerLevel:102,campaignRegion:'Germania',modules:{expedition:true,dungeon:true},expeditionAreaId:'de-mine',expeditionEnemyId:enemy.id,dungeonId:'dungeon-externsteine'},catalog);
    assert.equal(cfg.expedition.enemy.position, enemy.position);
    assert.equal(cfg.dungeon.difficulty, 'advanced');
    assert.doesNotThrow(() => new vm.Script(buildUserscript(cfg, fragments)));
  }
  assert.throws(() => normalizeBuildConfig({playerLevel:101,campaignRegion:'Germania',modules:{dungeon:true},dungeonId:'dungeon-externsteine'},catalog), /no alcanza/);
});

 test('nivel 104 habilita Campamento Teutón y sus cuatro rivales', () => {
  const area = catalog.expeditions.find(x => x.id === 'de-teuton-camp');
  assert.equal(eligibleExpeditions(catalog, 103, 'Germania').includes(area), false);
  for (const enemy of area.enemies) {
    const input = {playerLevel:104,campaignRegion:'Germania',modules:{expedition:true},expeditionAreaId:area.id,expeditionEnemyId:enemy.id};
    assert.equal(normalizeBuildConfig(input,catalog).expedition.enemy.position, enemy.position);
    assert.throws(() => normalizeBuildConfig({...input,playerLevel:103},catalog), /no alcanza/);
  }
});
