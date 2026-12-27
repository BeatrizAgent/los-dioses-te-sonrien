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
const marketSource = fragments[3];
const trainingSlice = marketSource.slice(marketSource.indexOf('  // Fundición:'));

function makeSetup(extra = {}) {
  let now = extra.now || 2000000;
  const state = { running: true, ...(extra.state || {}) };
  const logs = [];
  const ctx = {
    BUILD_CONFIG: extra.BUILD_CONFIG || {
      modules: { training: true },
      training: { priority: 'cheapest', sellScrolls: true, goldReserve: 2000 },
    },
    ownerActive: true,
    captcha: () => false,
    verified: () => true,
    mod: extra.mod || 'training',
    sub: extra.sub || null,
    params: extra.params || new URLSearchParams('mod=training&sh=testsh'),
    location: {
      href: extra.href || 'https://s65-es.gladiatus.gameforge.com/game/index.php?mod=training&sh=testsh',
      origin: 'https://s65-es.gladiatus.gameforge.com',
      assign: url => { (extra.assigns || []).push(url); },
    },
    URL,
    Date: class extends Date { static now() { return now; } },
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    MouseEvent: class {},
    window: {},
    document: extra.document || { querySelector: () => null, querySelectorAll: () => [] },
    visible: () => true,
    parseGold: txt => {
      const m = String(txt || '').replace(/\./g, '').match(/\d+/);
      return m ? Number(m[0]) : NaN;
    },
    goldBalance: () => extra.gold ?? 500000,
    goldSpace: extra.goldSpace || (() => true),
    inventoryItemByHash: extra.inventoryItemByHash || (() => null),
    dragFood: extra.dragFood || (() => {}),
    navigation: extra.navigation || (() => true),
    validItemHash: h => typeof h === 'string' && h.length > 0,
    log: (...args) => logs.push(args),
    save: () => {},
    ...extra,
    state,
  };
  vm.createContext(ctx);
  vm.runInContext(trainingSlice, ctx);
  return { ctx, state, logs, advance: ms => { now += ms; } };
}

function makeTrainingBox(rows) {
  return {
    querySelector(sel) {
      const m = sel.match(/^#char_f(\d+)_tt$/);
      if (!m) return null;
      const spec = rows[Number(m[1])];
      if (!spec) return null;
      const tt = {
        querySelector: s => s === '.charstats_text' ? { textContent: spec.name } : null,
      };
      const row = {
        querySelectorAll: s => {
          if (s === `#char_f${m[1]} .training_value`) return [{ textContent: String(spec.base) }];
          return [];
        },
        querySelector: s => {
          if (s !== '.training_link') return null;
          return {
            querySelector: s2 => {
              if (s2 !== '.training_costs') return null;
              return {
                textContent: `${spec.cost} Oro`,
                innerHTML: spec.ruby ? '<img src="res3.gif" class="icon_rubies">' : '<img src="res2.gif" alt="Oro">',
              };
            },
            querySelectorAll: s2 => {
              if (s2 !== 'a[href]' || !spec.canTrain) return [];
              return [{
                getAttribute: k => k === 'href' ? `index.php?mod=training&submod=train&skillToTrain=${Number(m[1]) + 1}&sh=testsh` : null,
                innerHTML: spec.rubyBtn ? '<span class="icon_rubies"></span>' : '',
                textContent: '',
                className: 'training_button',
                click: () => { spec.onClick?.(); },
              }];
            },
          };
        },
      };
      tt.parentElement = row;
      return tt;
    },
  };
}

test('build-config e install-link conservan módulo training y rechazan prioridad inválida', () => {
  const input = {
    ...DEFAULT_CONFIG,
    modules: { ...DEFAULT_CONFIG.modules, training: true },
    training: { priority: 'balanced', sellScrolls: false, goldReserve: 15000 },
  };
  const cfg = normalizeBuildConfig(input, catalog);
  assert.equal(cfg.modules.training, true);
  assert.deepEqual(cfg.training, { priority: 'balanced', sellScrolls: false, goldReserve: 15000, targetBase: 0, trainFirst: false });
  const params = configToSearch(input);
  const restored = searchToConfig(params);
  assert.equal(restored.modules.training, true);
  assert.deepEqual(restored.training, { priority: 'balanced', sellScrolls: false, goldReserve: 15000 });
  assert.throws(() => normalizeBuildConfig({ ...input, training: { priority: 'bad' } }, catalog), /no válida/);
  const script = buildUserscript(cfg, fragments);
  assert.doesNotThrow(() => new vm.Script(script));
});

test('trainingTick entrena la estadística más barata sin rubíes y confirma caída de oro', () => {
  let clicked = null;
  let gold = 300000;
  const rows = [
    { name: 'Fuerza', base: 100, cost: 200000, canTrain: true, onClick: () => { clicked = 'Fuerza'; } },
    { name: 'Destreza', base: 90, cost: 120000, canTrain: true, onClick: () => { clicked = 'Destreza'; } },
    { name: 'Agilidad', base: 80, cost: 95000, canTrain: true, ruby: true },
    { name: 'Constitución', base: 95, cost: 150000, canTrain: true, rubyBtn: true },
    { name: 'Carisma', base: 110, cost: 250000, canTrain: true },
    { name: 'Inteligencia', base: 70, cost: 140000, canTrain: true },
  ];
  const box = makeTrainingBox(rows);
  const x = makeSetup({
    document: { querySelector: s => s === '#training_box' ? box : null, querySelectorAll: () => [] },
    goldBalance: () => gold,
  });
  assert.equal(x.ctx.trainingTick(), true);
  assert.equal(clicked, 'Destreza');
  assert.equal(x.state.trainingTx.stage, 'awaitTrain');
  assert.equal(x.state.trainingTx.skill, 2);

  gold = 180000;
  rows[1].base = 91;
  assert.equal(x.ctx.trainingTick(), true);
  assert.equal(x.state.trainingTx, null);
  assert.match(x.logs.at(-1)[0], /Entrenamiento completado: Destreza/);
});

test('stepScrollSale rota de Alquimista lleno y Mercenarios vender lleno al casillero II de Mercenarios (sub=5&subsub=1)', () => {
  let curSub = '4', curSubsub = '2', curMod = 'inventory', dragged = null;
  const navCalls = [];
  let gold = 1000;
  const shopOccupied = Array.from({ length: 48 }, () => ({ getBoundingClientRect: () => ({ left: 0, top: 0, right: 192, bottom: 256 }) }));
  let invHasScroll = true;
  let merc2HasScroll = false;
  const scrollEl = {
    getAttribute: k => ({
      'data-basis': '20-1',
      'data-hash': 'scroll-merc-2',
      'data-measurement-x': '1',
      'data-measurement-y': '1',
      'data-price-gold': '44000',
      'data-tooltip': JSON.stringify([[['Pergaminos Lucius', 'blue']]]),
    }[k] ?? null),
  };
  const makeLink = (sub, subsub, label) => ({
    href: `https://s65-es.gladiatus.gameforge.com/game/index.php?mod=inventory&sub=${sub}${subsub ? `&subsub=${subsub}` : ''}&sh=testsh`,
    textContent: label,
  });
  const doc = {
    querySelectorAll(s) {
      if (s === '#mainmenu a[href]') return [makeLink('4', null, 'Alquimista'), makeLink('5', null, 'Mercenarios'), makeLink('3', null, 'Bienes generales')];
      if (s === '#shop_nav a[href]') return [makeLink(curSub, '1', 'Ⅱ'), makeLink(curSub, '2', 'vender')];
      return [];
    },
    querySelector(s) {
      if (s === '#inventory_nav a[data-bag-number="512"]') return { classList: { contains: c => c === 'current' } };
      if (s !== '#shop') return null;
      const isFull = curSub === '4' || (curSub === '5' && curSubsub === '2');
      return {
        offsetWidth: 192,
        offsetHeight: 256,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 192, height: 256 }),
        querySelectorAll: q => {
          if (q === '.ui-draggable') return isFull ? shopOccupied : [];
          if (q === '[data-hash]') return merc2HasScroll ? [{ getAttribute: k => k === 'data-hash' ? 'scroll-merc-2' : null }] : [];
          return [];
        },
      };
    },
  };
  const x = makeSetup({
    mod: 'inventory',
    state: {
      bot24hScrollTx: {
        hash: 'scroll-merc-2',
        basis: '20-1',
        name: 'Pergaminos Lucius',
        value: 44000,
        bagNumber: '512',
        purpose: 'training',
        stage: 'npc',
        at: 2000000,
      },
    },
    document: doc,
    goldBalance: () => gold,
    inventoryItemByHash: h => (invHasScroll && h === 'scroll-merc-2' ? scrollEl : null),
    navigation: el => {
      const u = new URL(el.href);
      curMod = u.searchParams.get('mod');
      curSub = u.searchParams.get('sub');
      curSubsub = u.searchParams.get('subsub') || '0';
      x.ctx.mod = curMod;
      x.ctx.params = u.searchParams;
      navCalls.push(`${curSub}:${curSubsub}`);
      return true;
    },
    dragFood: (_el, cell) => {
      dragged = cell.getBoundingClientRect();
      invHasScroll = false;
      merc2HasScroll = true;
      gold += 44000;
    },
  });
  x.ctx.params = new URLSearchParams(`mod=inventory&sub=${curSub}&subsub=${curSubsub}&sh=testsh`);

  // 1) Alquimista (4:2) lleno -> guarda 4:2 y abre Mercenarios (5:0 -> 5:2)
  assert.equal(x.ctx.trainingTick(), true);
  assert.deepEqual([...x.state.bot24hScrollTx.triedTargets], ['4:2']);
  assert.equal(x.ctx.trainingTick(), true); // abre sub=5
  assert.equal(curSub, '5');
  assert.equal(x.ctx.trainingTick(), true); // abre subsub=2
  assert.equal(curSubsub, '2');

  // 2) Mercenarios vender (5:2) lleno -> guarda 5:2 y cambia a Mercenarios II (5:1)
  assert.equal(x.ctx.trainingTick(), true);
  assert.deepEqual([...x.state.bot24hScrollTx.triedTargets], ['4:2', '5:2']);
  assert.equal(x.ctx.trainingTick(), true);
  assert.equal(curSub, '5');
  assert.equal(curSubsub, '1');

  // 3) Mercenarios II (5:1) libre -> vende pergamino y confirma ganancia (+44.000)
  assert.equal(x.ctx.trainingTick(), true);
  assert.ok(dragged && dragged.width === 32);
  assert.equal(x.state.bot24hScrollTx.stage, 'npcSold');
  assert.equal(x.ctx.trainingTick(), true);
  assert.equal(x.state.bot24hScrollTx, null);
  assert.equal(gold, 45000);
  assert.ok(navCalls.includes('5:1'));
});

test('trainingTick inicia venta de pergamino si falta oro y evita repetir clic si entrenamiento queda incierto', () => {
  let gold = 1000;
  const rows = [
    { name: 'Fuerza', base: 100, cost: 40000, canTrain: false },
  ];
  const box = makeTrainingBox(rows);
  const bag1 = { classList: { contains: c => c === 'current' }, getAttribute: () => 'true' };
  const pkgHref = 'https://s65-es.gladiatus.gameforge.com/game/index.php?mod=packages&sh=testsh';
  const pkgLink = { href: pkgHref, getAttribute: k => k === 'href' ? pkgHref : null };
  const scrollEl = {
    getAttribute: k => ({
      'data-basis': '20-1',
      'data-hash': 'scr-1',
      'data-measurement-x': '1',
      'data-measurement-y': '1',
      'data-price-gold': '44000',
      'data-tooltip': JSON.stringify([[['Pergaminos Antonius']]]),
    }[k] ?? null),
  };
  let navToPkg = false;
  const x = makeSetup({
    mod: 'training',
    document: {
      querySelector: s => s === '#training_box' ? box : s === '#menue_packages' ? pkgLink : s.includes('512') ? bag1 : s === '#inv' ? { querySelectorAll: () => [scrollEl] } : null,
      querySelectorAll: s => s === '#menue_packages' ? [pkgLink] : [],
    },
    goldBalance: () => gold,
    navigation: el => {
      if (el === pkgLink) { navToPkg = true; x.ctx.mod = 'packages'; return true; }
      return false;
    },
  });
  assert.equal(x.ctx.trainingTick(), true);
  assert.equal(navToPkg, true);
  assert.ok(x.state.trainingNeedGold === 42000);
  assert.equal(x.ctx.trainingTick(), true);
  assert.equal(x.state.bot24hScrollTx.purpose, 'training');
  assert.equal(x.state.bot24hScrollTx.stage, 'npc');

  // Entrenamiento incierto agota espera sin reintentar clic
  const x2 = makeSetup({
    mod: 'training',
    state: { trainingTx: { stage: 'awaitTrain', skill: 1, name: 'Fuerza', cost: 40000, baseBefore: 100, balanceBefore: 50000, at: 2000000 } },
    document: { querySelector: s => s === '#training_box' ? box : null, querySelectorAll: () => [] },
    goldBalance: () => 50000,
  });
  x2.advance(21000);
  assert.equal(x2.ctx.trainingTick(), false);
  assert.equal(x2.state.trainingTx, null);
  assert.ok(x2.state.trainingRetryAt > 2000000);
});

test('trainingTick detiene entrenamiento cuando base alcanza targetBase (200 Agilidad) y permite encadenar ventas si aún falta oro', () => {
  const rows = [
    { name: 'Fuerza', base: 100, cost: 40000, canTrain: true },
    { name: 'Destreza', base: 100, cost: 40000, canTrain: true },
    { name: 'Agilidad', base: 200, cost: 40000, canTrain: true },
  ];
  const box = makeTrainingBox(rows);
  const x = makeSetup({
    BUILD_CONFIG: {
      modules: { training: true },
      training: { priority: 'agility', sellScrolls: true, goldReserve: 2000, targetBase: 200, trainFirst: true },
    },
    document: { querySelector: s => s === '#training_box' ? box : null, querySelectorAll: () => [] },
    goldBalance: () => 500000,
  });
  assert.equal(x.ctx.trainingTick(), false);
  assert.equal(x.state.trainingTx, undefined);
  assert.match(x.state.message, /Objetivo de entrenamiento alcanzado: Agilidad básico 200\/200/);

  // Si aún falta oro tras vender un pergamino, no vuelve a mod=training hasta reunir trainingNeedGold
  const scrollEl = {
    getAttribute: k => ({
      'data-basis': '20-1', 'data-hash': 'scr-next', 'data-measurement-x': '1', 'data-measurement-y': '1',
      'data-price-gold': '35000', 'data-tooltip': JSON.stringify([[['Pergaminos Antonius']]]),
    }[k] ?? null),
  };
  const bag1 = { classList: { contains: c => c === 'current' }, getAttribute: () => 'true' };
  const xSellMore = makeSetup({
    mod: 'packages',
    state: { trainingNeedGold: 90000 },
    document: {
      querySelector: s => s.includes('512') ? bag1 : s === '#inv' ? { querySelectorAll: () => [scrollEl] } : null,
      querySelectorAll: () => [],
    },
    goldBalance: () => 50000,
  });
  assert.equal(xSellMore.ctx.trainingTick(), true);
  assert.equal(xSellMore.state.bot24hScrollTx.hash, 'scr-next');
});

test('parseTrainingStats tolera nodos extra de GCA y descuentos sin aceptar rubíes', () => {
  let clicked = false;
  const makeChildCost = (text, html, extraText) => ({
    textContent: `${text} ${extraText}`,
    innerHTML: html,
    childNodes: [
      { nodeType: 3, textContent: text },
      { nodeType: 1, outerHTML: html, className: '', id: '' },
      { nodeType: 1, outerHTML: `<span class="gca_info">${extraText}</span>`, className: 'gca_info', id: '', textContent: extraText },
    ],
  });
  const mkRow = (i, name, base, goldText, iconHtml, gcaExtra, canTrain) => {
    const tt = { querySelector: s => s === '.charstats_text' ? { textContent: name } : null };
    const costNode = makeChildCost(goldText, iconHtml, gcaExtra);
    const linkBox = {
      querySelector: s => s === '.training_costs' ? costNode : null,
      querySelectorAll: s => s === 'a[href]' && canTrain ? [{
        getAttribute: k => k === 'href' ? `index.php?mod=training&submod=train&skillToTrain=${i + 1}&sh=testsh` : null,
        innerHTML: '', textContent: '', className: 'training_button',
        click: () => { clicked = true; },
      }] : [],
    };
    const row = {
      querySelectorAll: s => s === `#char_f${i} .training_value` ? [{ textContent: `${base} (+0)` }] : [],
      querySelector: s => s === '.training_link' ? linkBox : null,
    };
    tt.parentElement = row;
    return tt;
  };
  const rows = [
    mkRow(0, 'Fuerza', 90, '50.000', '<img src="res2.gif" alt="Oro">', '(-10% / rubies alt)', false),
    mkRow(1, 'Destreza', 95, '60.000', '<img src="res3.gif" class="icon_rubies">', '', true),
    mkRow(2, 'Agilidad', 85, '45.000', '<img src="res2.gif" alt="Oro">', '(+5: 250.000)', true),
  ];
  const box = {
    querySelector: sel => {
      const m = sel.match(/^#char_f(\d+)_tt$/);
      return m ? rows[Number(m[1])] || null : null;
    },
    querySelectorAll: () => [],
  };
  const x = makeSetup({
    BUILD_CONFIG: {
      modules: { training: true },
      training: { priority: 'agility', sellScrolls: true, goldReserve: 2000, targetBase: 200, trainFirst: true },
    },
    document: { querySelector: s => s === '#training_box' ? box : null, querySelectorAll: () => [] },
    goldBalance: () => 60000,
  });
  assert.equal(x.ctx.trainingTick(), true);
  assert.equal(clicked, true);
  assert.equal(x.state.trainingTx.skill, 3);
  assert.equal(x.state.trainingTx.cost, 45000);
});

test('acquireScrollForSale revisa baúles II-IV aunque baúl I tenga hueco y espera a GCA antes de aplazar', () => {
  let curBag = '512';
  const mkBag = id => ({
    classList: { contains: c => c === 'current' && curBag === id },
    getAttribute: k => k === 'data-available' ? 'true' : null,
    click: () => { curBag = id; },
  });
  const scrollBag2 = {
    getAttribute: k => ({
      'data-basis': '20-13', 'data-hash': 'scr-bag2', 'data-measurement-x': '1', 'data-measurement-y': '1',
      'data-price-gold': '38000', 'data-tooltip': JSON.stringify([[['Pergaminos de la Inteligencia']]]),
    }[k] ?? null),
  };
  const bags = { '512': mkBag('512'), '513': mkBag('513') };
  const x = makeSetup({
    mod: 'packages',
    state: { trainingNeedGold: 60000 },
    document: {
      querySelector: s => s.includes('512') ? bags['512'] : s.includes('513') ? bags['513'] : s === '#inv' ? { querySelectorAll: () => curBag === '513' ? [scrollBag2] : [] } : null,
      querySelectorAll: () => [],
    },
    goldBalance: () => 20000,
    goldSpace: () => true,
  });
  assert.equal(x.ctx.trainingTick(), true);
  assert.equal(curBag, '513');
  assert.equal(x.ctx.trainingTick(), true);
  assert.equal(x.state.bot24hScrollTx.bagNumber, '513');
  assert.equal(x.state.bot24hScrollTx.hash, 'scr-bag2');
});
