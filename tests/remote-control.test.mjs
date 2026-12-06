import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DEFAULT_CONFIG, normalizeBuildConfig, buildUserscript } from '../src/lib/build-config.mjs';
import { configToSearch, searchToConfig } from '../src/lib/install-link.mjs';

const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const moduleFiles = [
  '00-bootstrap.js',
  '10-core-and-missions.js',
  '20-healing.js',
  '30-guild-market.js',
  '40-popup-and-pve.js',
  '50-combat-and-arena.js',
  '60-panel-theme.js',
  '60-panel.js',
];
const fragments = await Promise.all(moduleFiles.map(path => readFile(new URL(`../src/bot/${path}`, import.meta.url), 'utf8')));

test('remoteControl es opcional por defecto y se serializa en enlaces de instalación', () => {
  assert.equal(normalizeBuildConfig(DEFAULT_CONFIG, catalog).remoteControl, false);
  const enabled = { ...DEFAULT_CONFIG, remoteControl: true };
  assert.equal(normalizeBuildConfig(enabled, catalog).remoteControl, true);

  const search = configToSearch(enabled);
  assert.equal(search.get('remoteControl'), '1');
  const parsed = searchToConfig(search);
  assert.equal(parsed.remoteControl, true);
  assert.equal(normalizeBuildConfig(parsed, catalog).remoteControl, true);

  assert.equal(searchToConfig(configToSearch(DEFAULT_CONFIG)).remoteControl, false);
  assert.throws(() => searchToConfig(new URLSearchParams('v=1&modules=missions&level=20&region=%C3%81frica&remoteControl=bad')), /control remoto/);
});

test('el userscript generado incluye la configuración remoteControl solo cuando se activa', () => {
  const cfgOn = normalizeBuildConfig({ ...DEFAULT_CONFIG, remoteControl: true }, catalog);
  const scriptOn = buildUserscript(cfgOn, fragments);
  assert.ok(scriptOn.includes('"remoteControl":true'));

  const cfgOff = normalizeBuildConfig(DEFAULT_CONFIG, catalog);
  const scriptOff = buildUserscript(cfgOff, fragments);
  assert.ok(scriptOff.includes('"remoteControl":false'));
});
