import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const panelSrc = await readFile(new URL('../src/bot/60-panel.js', import.meta.url), 'utf8');

function extractPanelHelpers() {
  const start = panelSrc.indexOf('    function resolveCdnImg(');
  const end = panelSrc.indexOf('    async function sendOverviewSnapshot(');
  assert.ok(start > 0 && end > start, 'helpers present in 60-panel.js');
  return panelSrc.slice(start, end);
}

test('extractores visuales detectan gfsrv.net, todas las calidades y Horreum con imagen y 6 tiers', () => {
  const code = extractPanelHelpers();
  const makeClassList = cls => ({ contains: c => cls.split(/\s+/).includes(c) });
  const iconNode = {
    tagName: 'DIV',
    className: 'icon_ressource',
    style: { backgroundImage: 'url("/cdn/img/items/horn.png")', backgroundPosition: '-32px 0px', backgroundSize: '128px 64px' },
    getAttribute: k => (k === 'style' ? 'background-image:url("/cdn/img/items/horn.png")' : ''),
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const headerRow = {
    cells: [
      { textContent: 'Recurso', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Normal', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Verde', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Azul', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Púrpura', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Naranja', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Rojo', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Total', getAttribute: () => '', className: '', querySelectorAll: () => [] },
    ],
  };
  const hornRow = {
    cells: [
      { textContent: 'Cuerno de toro', getAttribute: () => '', className: '', querySelector: s => (s === 'img' ? null : iconNode), querySelectorAll: () => [iconNode] },
      { textContent: '10', className: '', getAttribute: () => '', querySelectorAll: () => [] },
      { textContent: '5', className: '', getAttribute: () => '', querySelectorAll: () => [] },
      { textContent: '3', className: '', getAttribute: () => '', querySelectorAll: () => [] },
      { textContent: '2', className: '', getAttribute: () => '', querySelectorAll: () => [] },
      { textContent: '1', className: '', getAttribute: () => '', querySelectorAll: () => [] },
      { textContent: '0', className: '', getAttribute: () => '', querySelectorAll: () => [] },
      { textContent: '21', className: '', getAttribute: () => '', querySelectorAll: () => [] },
    ],
  };
  const table = {
    querySelector: s => (s === 'tr' ? headerRow : null),
    querySelectorAll: s => (s === 'tr' ? [headerRow, hornRow] : []),
  };
  const itemOrange = {
    className: 'ui-draggable item-i-orange',
    classList: makeClassList('ui-draggable item-i-orange'),
    style: {},
    dataset: { level: '84' },
    getAttribute: k => (k === 'data-basis' ? '1-1' : k === 'data-tooltip' ? JSON.stringify([[['Espada de Lucius', '#ff6a00'], ['Daño 120 - 150', 'white']]]) : k === 'data-level' ? '84' : null),
    closest: () => ({ getAttribute: () => '3' }),
    querySelector: () => ({ tagName: 'IMG', src: 'https://gf1.geo.gfsrv.net/cdn/item/sword.png' }),
    querySelectorAll: () => [],
  };
  const state = {};
  const ctx = {
    mod: 'forge',
    sub: 'storage',
    params: new URLSearchParams('mod=forge&submod=storage'),
    state,
    accountName: 'CassiusFerox',
    remoteCfg: { botId: 'bot-2', enabled: true },
    location: { href: 'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=forge&submod=storage' },
    URL,
    Date,
    Number,
    Set,
    Map,
    JSON,
    getComputedStyle: n => n.style || {},
    visible: () => true,
    save() {},
    document: {
      querySelector: s => (s === '#char_f0' ? { textContent: '250' } : null),
      querySelectorAll: s => {
        if (s === '#content table') return [table];
        if (s === '#char .ui-draggable') return [itemOrange];
        return [];
      },
    },
  };
  vm.runInNewContext(code + '\ncaptureLocalPassiveTelemetry(); mod = "overview"; globalThis._snap = collectOverviewSnapshot(); globalThis._qWhite = readItemQuality({ className: "", getAttribute: () => "-1" }, null); globalThis._qRed = readItemQuality({ className: "item-i-red", getAttribute: () => "4" }, null);', ctx);

  assert.equal(state.horreumMaterials.items.length, 1);
  assert.equal(state.horreumMaterials.items[0].name, 'Cuerno de toro');
  assert.deepEqual(Array.from(state.horreumMaterials.items[0].tiers), [10, 5, 3, 2, 1, 0]);
  assert.equal(state.horreumMaterials.items[0].total, 21);
  assert.equal(state.horreumMaterials.items[0].img, 'https://s64-es.gladiatus.gameforge.com/cdn/img/items/horn.png');

  assert.equal(ctx._snap.gear.length, 1);
  assert.equal(ctx._snap.gear[0].img, 'https://gf1.geo.gfsrv.net/cdn/item/sword.png');
  assert.equal(ctx._snap.gear[0].quality, '3');
  assert.equal(ctx._snap.gear[0].slot, '3');
  assert.deepEqual(Array.from(ctx._snap.gear[0].stats), ['Daño 120 - 150']);
  assert.equal(ctx._qWhite, '-1');
  assert.equal(ctx._qRed, '4');
});

test('Horreum prioriza #remove-resource-amount[data-max] e ignora celdas espaciadoras vacías en tabla', () => {
  const code = extractPanelHelpers();
  const optIcon = {
    tagName: 'DIV',
    className: 'item-i-18-1',
    style: { backgroundImage: 'url("https://gf1.geo.gfsrv.net/cdn/img/items/wood.png")', backgroundPosition: '0px 0px', backgroundSize: '128px 64px' },
    getAttribute: () => '',
    closest: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const maxJson = JSON.stringify({
    1: { '-1': 63, '0': 52, '1': 42, '2': 8, '3': 2, '4': 1 },
  });
  const opt1 = { value: '1', textContent: 'Madera', dataset: { imageClass: 'item-i-18-1' }, getAttribute: k => (k === 'data-image-class' ? 'item-i-18-1' : '') };
  const stateMax = {};
  vm.runInNewContext(code + '\ncaptureLocalPassiveTelemetry();', {
    mod: 'forge',
    sub: 'storage',
    params: new URLSearchParams('mod=forge&submod=storage'),
    state: stateMax,
    accountName: 'CassiusFerox',
    remoteCfg: { botId: 'bot-2', enabled: true },
    location: { href: 'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=forge&submod=storage' },
    URL, Date, Number, Set, Map, JSON,
    getComputedStyle: n => n.style || {},
    visible: () => true,
    save() {},
    document: {
      querySelector: s => {
        if (s === '#remove-resource-amount') return { getAttribute: k => (k === 'data-max' ? maxJson : '') };
        if (s === '#resource-list .item-i-18-1' || s === '.item-i-18-1') return optIcon;
        return null;
      },
      querySelectorAll: s => (s === '#remove-resource-type option' ? [opt1] : []),
    },
  });
  assert.equal(stateMax.horreumMaterials.items.length, 1);
  assert.equal(stateMax.horreumMaterials.items[0].name, 'Madera');
  assert.deepEqual(Array.from(stateMax.horreumMaterials.items[0].tiers), [63, 52, 42, 8, 2, 1]);
  assert.equal(stateMax.horreumMaterials.items[0].total, 168);

  const emptyTd = { textContent: '   ', className: '', getAttribute: () => null, querySelectorAll: () => [] };
  const spacerRow = {
    cells: [
      { textContent: 'Colmillo', className: '', getAttribute: () => '', querySelector: () => null, querySelectorAll: () => [] },
      { textContent: '10', className: '', getAttribute: k => (k === 'data-quality' ? '-1' : ''), querySelectorAll: () => [] },
      emptyTd,
      { textContent: '326', className: '', getAttribute: k => (k === 'data-quality' ? '0' : ''), querySelectorAll: () => [] },
      emptyTd,
      { textContent: '161', className: '', getAttribute: k => (k === 'data-quality' ? '1' : ''), querySelectorAll: () => [] },
      { textContent: '14', className: '', getAttribute: k => (k === 'data-quality' ? '2' : ''), querySelectorAll: () => [] },
      { textContent: '5', className: '', getAttribute: k => (k === 'data-quality' ? '3' : ''), querySelectorAll: () => [] },
      { textContent: '2', className: '', getAttribute: k => (k === 'data-quality' ? '4' : ''), querySelectorAll: () => [] },
    ],
  };
  const tbl = { querySelector: () => null, querySelectorAll: s => (s === 'tr' ? [spacerRow] : []) };
  const stateTbl = {};
  vm.runInNewContext(code + '\ncaptureLocalPassiveTelemetry();', {
    mod: 'forge',
    sub: 'storage',
    params: new URLSearchParams('mod=forge&submod=storage'),
    state: stateTbl,
    accountName: 'CassiusFerox',
    remoteCfg: { botId: 'bot-2', enabled: true },
    location: { href: 'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=forge&submod=storage' },
    URL, Date, Number, Set, Map, JSON,
    getComputedStyle: n => n.style || {},
    visible: () => true,
    save() {},
    document: {
      querySelector: () => null,
      querySelectorAll: s => (s === '#content table' ? [tbl] : []),
    },
  });
  assert.deepEqual(Array.from(stateTbl.horreumMaterials.items[0].tiers), [10, 326, 161, 14, 5, 2]);
  assert.equal(stateTbl.horreumMaterials.items[0].total, 518);
});
