import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ALLIANCE_MEMBERS, canonicalAllianceMember, isAllianceMember } from '../src/data/alliance-members.mjs';
import { createHandler } from '../worker/handler.mjs';

const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const names = ['00-bootstrap.js','10-core-and-missions.js','20-healing.js','30-guild-market.js','40-popup-and-pve.js','50-combat-and-arena.js','60-panel-theme.js','60-panel.js'];
const fragments = await Promise.all(names.map(name => readFile(new URL(`../src/bot/${name}`, import.meta.url), 'utf8')));
const handler = createHandler(catalog, fragments);

test('la lista de alianza valida miembros de OLD_SCHOOL [TOXIC] sin distinguir mayúsculas y rechaza ajenos', () => {
  assert.ok(ALLIANCE_MEMBERS.length >= 30);
  assert.equal(isAllianceMember('CassiusFerox'), true);
  assert.equal(canonicalAllianceMember('  huginnrr '), 'HuginNRR');
  assert.equal(isAllianceMember('Princesa_Lia'), true);
  assert.equal(isAllianceMember('JugadorAjeno'), false);
  assert.equal(isAllianceMember(''), false);
});

test('la web y el servicio de instalación solo permiten generar a miembros de OLD_SCHOOL [TOXIC]', () => {
  assert.equal(handler(new Request('https://example.com/los-dioses-te-sonrien.user.js?v=1&level=82&region=%C3%81frica&modules=missions')).status, 403);
  assert.equal(handler(new Request('https://example.com/los-dioses-te-sonrien.user.js?v=1&member=Intruso&level=82&region=%C3%81frica&modules=missions')).status, 403);
  assert.equal(handler(new Request('https://example.com/los-dioses-te-sonrien.user.js?v=1&member=cassiusferox&level=82&region=%C3%81frica&modules=missions')).status, 200);
  assert.ok(!fragments[0].includes('checkGuildMembership'), '00-bootstrap.js no debe hacer fetch extra a mod=guild');
});
