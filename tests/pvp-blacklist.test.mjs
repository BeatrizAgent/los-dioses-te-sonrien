import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import catalog from '../src/data/catalog.json' with { type: 'json' };
import { DEFAULT_CONFIG, normalizeBuildConfig } from '../src/lib/build-config.mjs';

const combatSource = await readFile(new URL('../src/bot/50-combat-and-arena.js', import.meta.url), 'utf8');
const panelSource = await readFile(new URL('../src/bot/60-panel.js', import.meta.url), 'utf8');

test('normalizeBuildConfig conserva pvp.blacklistOnly y lo apaga si arenaCircus está desactivado', () => {
  const on = normalizeBuildConfig({
    ...DEFAULT_CONFIG,
    modules: { ...DEFAULT_CONFIG.modules, arenaCircus: true },
    pvp: { arena: true, turma: true, blacklistOnly: true },
  }, catalog);
  assert.equal(on.pvp.blacklistOnly, true);

  const off = normalizeBuildConfig({
    ...DEFAULT_CONFIG,
    modules: { ...DEFAULT_CONFIG.modules, arenaCircus: false, healing: true },
    pvp: { arena: true, turma: true, blacklistOnly: true },
  }, catalog);
  assert.equal(off.pvp.blacklistOnly, false);
});

test('50-combat-and-arena.js implementa búsqueda y ataque exclusivo de lista negra sin rubíes', () => {
  assert.match(combatSource, /BUILD_CONFIG\.pvp\?\.blacklistOnly === true/);
  assert.match(combatSource, /function findServerArenaSearchButton\(\)/);
  assert.match(combatSource, /buscar\\s\+adversarios/);
  assert.match(combatSource, /rub\[ií\]\|diamant\|premium/);
  assert.match(combatSource, /state\.sharedBlacklist/);
  assert.match(combatSource, /state\.blacklistSearches/);
});

test('60-panel.js sincroniza sharedBlacklist desde la respuesta de heartbeat del gestor', () => {
  assert.match(panelSource, /hbData\?\.blacklist && Array\.isArray\(hbData\.blacklist\.targets\)/);
  assert.match(panelSource, /state\.sharedBlacklist = hbData\.blacklist/);
});
