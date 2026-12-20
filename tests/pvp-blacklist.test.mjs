import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import catalog from '../src/data/catalog.json' with { type: 'json' };
import { DEFAULT_CONFIG, normalizeBuildConfig } from '../src/lib/build-config.mjs';

const combatSource = await readFile(new URL('../src/bot/50-combat-and-arena.js', import.meta.url), 'utf8');
const panelSource = await readFile(new URL('../src/bot/60-panel.js', import.meta.url), 'utf8');

test('ruta Provinciarum distingue Arena y Turma y no usa enlaces de otro servidor', () => {
  const start = combatSource.indexOf('  function navigateProvinciarum(type) {');
  const end = combatSource.indexOf('  function turmaListMiss', start);
  assert.ok(start >= 0 && end > start);
  const run = (type, hrefs, session = 'testtoken') => {
    let clicked = '', assigned = '';
    const links = hrefs.map(href => ({ getAttribute: () => href, href }));
    const context = { URL, Date, state: {}, params: new URLSearchParams(session ? `sh=${session}` : ''),
      location: { origin: 'https://s1-es.gladiatus.gameforge.com', href: 'https://s1-es.gladiatus.gameforge.com/game/index.php', assign: url => { assigned = url; } },
      document: { querySelectorAll: () => links }, captcha: () => false, verified: () => true,
      visible: () => true, navigation: link => { clicked = link.href; return true; }, save() {} };
    const result = vm.runInNewContext(`${combatSource.slice(start, end)}\nnavigateProvinciarum(${JSON.stringify(type)})`, context);
    return { result, clicked, assigned };
  };
  const link = '/game/index.php?mod=arena&submod=serverArena&aType=3';
  assert.equal(run('3', [link]).clicked, link);
  const result = run('2', ['https://otro.example/game/index.php?mod=arena&submod=serverArena&aType=2']);
  const target = new URL(result.assigned);
  assert.equal(target.origin, 'https://s1-es.gladiatus.gameforge.com');
  assert.equal(target.searchParams.get('aType'), '2');
  assert.equal(target.searchParams.get('submod'), 'serverArena');
  assert.equal(run('2', [], '').result, false);
  assert.equal(run('4', []).result, false);
});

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
