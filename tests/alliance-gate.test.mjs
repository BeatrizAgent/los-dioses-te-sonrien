import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHandler } from '../worker/handler.mjs';

const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const names = ['00-bootstrap.js','10-core-and-missions.js','20-healing.js','30-guild-market.js','40-popup-and-pve.js','50-combat-and-arena.js','60-panel-theme.js','60-panel.js'];
const fragments = await Promise.all(names.map(name => readFile(new URL(`../src/bot/${name}`, import.meta.url), 'utf8')));
const handler = createHandler(catalog, fragments);

test('servicio genera scripts sin nombre y con cualquier nombre, incluidos enlaces antiguos', () => {
  for (const member of ['', '&member=Intruso', '&member=cassiusferox']) {
    assert.equal(handler(new Request(`https://example.com/los-dioses-te-sonrien.user.js?v=1&level=82&region=%C3%81frica&modules=missions${member}`)).status, 200);
  }
});

test('web no solicita membresía y bot no filtra servidores ni excluye personaje del chat', async () => {
  const page = await readFile(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  const generator = await readFile(new URL('../src/lib/browser-generator.js', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /alliance-member|EXCLUSIVO ALIANZA/);
  assert.doesNotMatch(generator, /canonicalAllianceMember/);
  assert.doesNotMatch(fragments[0], /s35-pt|s\\d\+-es/);
  assert.doesNotMatch(fragments[7], /accountName\.normalize\('NFKC'\)\.trim\(\)\.toLowerCase\(\) !== 'cassiusferox'/);
});
