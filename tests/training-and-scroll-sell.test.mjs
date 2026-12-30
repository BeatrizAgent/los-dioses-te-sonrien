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

test('autoSell valida configuración, protege materiales/core/naranja/rojo/vinculados y vende anillos y pergaminos en NPC', () => {
  const cfg = normalizeBuildConfig({
    ...DEFAULT_CONFIG,
    modules: { ...DEFAULT_CONFIG.modules, autoSell: true },
    autoSell: { categories: [20, 6, 9, 18, 7], maxQuality: '3', goldCap: 5000000, protectCore: true },
  }, catalog);
  assert.deepEqual(cfg.autoSell, { categories: [20, 6, 9], maxQuality: '1', goldCap: 5000000, protectCore: true });
  const qs = configToSearch(cfg);
  assert.equal(qs.get('asCats'), '20,6,9');
  assert.equal(qs.get('asCap'), '5000000');
  const back = searchToConfig(qs);
  assert.deepEqual(back.autoSell, { categories: [20, 6, 9], maxQuality: '1', goldCap: 5000000 });

  const makeEl = ({ basis, q = '1', cls = [], name = 'Anillo de Oro', val = '42000', hash = 'h-ok', reserved = 'false', soul = false }) => ({
    classList: { contains: c => cls.includes(c) },
    getAttribute: k => ({
      'data-basis': basis,
      'data-quality': q,
      'data-hash': hash,
      'data-measurement-x': '1',
      'data-measurement-y': '1',
      'data-price-gold': val,
      'data-reserved': reserved,
      'data-tooltip': JSON.stringify([[[name], ...(soul ? [['Vinculado al alma de: Zeus']] : [])]]),
    }[k] ?? null),
  });

  let gold = 100000;
  let soldInShop = false;
  let dragged = 0;
  const ringEl = makeEl({ basis: '6-3', q: '1', cls: ['item-i-blue'], name: 'Anillo de Zafiro', val: '45000', hash: 'ring-1' });
  const shopRing = { getAttribute: k => k === 'data-hash' ? 'ring-1' : null };
  const bag2 = { classList: { contains: c => c === 'current' }, getAttribute: k => k === 'data-bag-number' ? '513' : k === 'data-available' ? 'true' : null };
  const shop = { offsetWidth: 64, offsetHeight: 64, getBoundingClientRect: () => ({ left: 0, top: 0, width: 64, height: 64 }), querySelectorAll: () => (soldInShop ? [shopRing] : []) };
  const inv = { querySelectorAll: () => (soldInShop ? [] : [ringEl]) };
  const vendorLink = { href: 'https://s65-es.gladiatus.gameforge.com/game/index.php?mod=inventory&sub=4&sh=x', textContent: 'Alquimista' };

  const x = makeSetup({
    mod: 'overview',
    params: new URLSearchParams('mod=overview'),
    BUILD_CONFIG: { modules: { autoSell: true }, autoSell: { categories: [20, 6, 9], maxQuality: '1', goldCap: 145000, protectCore: true } },
    goldBalance: () => gold,
    document: {
      querySelector: s => {
        if (s.includes('data-bag-number="513"') || s.includes('a.current[data-bag-number]')) return bag2;
        if (s === '#inv') return inv;
        if (s === '#shop') return shop;
        return null;
      },
      querySelectorAll: s => (s.includes('#mainmenu a[href]') ? [vendorLink] : []),
    },
    inventoryItemByHash: h => (!soldInShop && h === 'ring-1' ? ringEl : null),
    dragFood: () => { dragged++; soldInShop = true; gold += 45000; return true; },
  });

  // Rechaza materiales (18-x), comida (7-x), naranja/rojo, reservados, vinculados y nombres Core
  assert.equal(x.ctx.autoSellItemDetails(makeEl({ basis: '18-37', name: 'Tintura de la resistencia' })), null);
  assert.equal(x.ctx.autoSellItemDetails(makeEl({ basis: '7-1', name: 'Manzana' })), null);
  assert.equal(x.ctx.autoSellItemDetails(makeEl({ basis: '6-3', q: '3', cls: ['item-i-orange'], name: 'Anillo Naranja' })), null);
  assert.equal(x.ctx.autoSellItemDetails(makeEl({ basis: '6-3', q: '2', cls: ['item-i-purple'], name: 'Anillo Lila' })), null);
  assert.equal(x.ctx.autoSellItemDetails(makeEl({ basis: '6-3', name: 'Anillo Lucius de la Delicadeza' })), null);
  assert.equal(x.ctx.autoSellItemDetails(makeEl({ basis: '6-3', name: 'Anillo normal', reserved: 'true' })), null);
  assert.equal(x.ctx.autoSellItemDetails(makeEl({ basis: '6-3', name: 'Anillo normal', soul: true })), null);
  assert.equal(x.ctx.autoSellItemDetails(makeEl({ basis: '20-5', name: 'Pergaminos Lucius' })), null);
  assert.ok(x.ctx.autoSellItemDetails(ringEl));
  assert.ok(x.ctx.autoSellItemDetails(makeEl({ basis: '20-9', name: 'Pergaminos de la Prisa' })));

  // Vende anillo del baúl II y respeta tope de oro 145.000 tras cobrar
  assert.equal(x.ctx.autoSellTick(), true);
  assert.equal(x.state.autoSellTx.stage, 'npc');
  x.ctx.mod = 'inventory';
  x.ctx.params = new URLSearchParams('mod=inventory&sub=4&subsub=2');
  assert.equal(x.ctx.autoSellTick(), true);
  assert.equal(dragged, 1);
  assert.equal(x.state.autoSellTx.stage, 'npcSold');
  assert.equal(x.ctx.autoSellTick(), true);
  assert.equal(x.state.autoSellTx, null);
  assert.equal(x.state.autoSellSoldCount, 1);
  assert.equal(gold, 145000);
  assert.equal(x.ctx.autoSellTick(), false);

  // Confirma venta en npcSold aunque haya entrado oro adicional simultáneo
  x.ctx.mod = 'inventory';
  x.ctx.params = new URLSearchParams('mod=inventory&sub=4&subsub=2');
  x.state.autoSellTx = { hash: 'ring-1', basis: '6-3', category: 6, name: 'Anillo de Zafiro', value: 45000, width: 1, height: 1, bagNumber: '513', stage: 'npcSold', targetKey: '4:2', balanceBefore: 50000, at: 1000000 };
  gold = 101336;
  assert.equal(x.ctx.autoSellTick(), true);
  assert.equal(x.state.autoSellTx, null);
  assert.equal(x.state.autoSellSoldCount, 2);
});

test('guildMarketCmdTick anuncia material del Horreum y compra oferta del vendedor indicado', () => {
  // 1) Venta: pullStorage -> collectPackage -> marketNav -> marketDrop -> marketVerify
  let delivered = 0, marketSubmitted = 0, gold = 500000, inInv = false, inDrop = false;
  const matEl = {
    classList: { contains: c => c === 'item-i-purple' },
    getBoundingClientRect: () => ({ left: 2, top: 2, width: 32, height: 32 }),
    getAttribute: k => ({
      'data-hash': 'mat-22-purple',
      'data-basis': '18-22',
      'data-amount': '10',
      'data-quality': '2',
      'data-measurement-x': '1',
      'data-measurement-y': '1',
      'data-tooltip': JSON.stringify([[['Amatista']]]),
    }[k] ?? null),
  };
  const typeSel = { value: '', options: [{ value: '22', textContent: 'Amatista' }], dispatchEvent() {} };
  const qualSel = { value: '', dispatchEvent() {} };
  const amtIn = { value: '', getAttribute: k => k === 'data-max' ? JSON.stringify({ '22': { '2': 25 } }) : null, dispatchEvent() {} };
  const deliverBtn = { click: () => { delivered++; } };
  const bag1 = { classList: { contains: c => c === 'current' }, getAttribute: k => k === 'data-bag-number' ? '512' : k === 'data-available' ? 'true' : null, click() {} };
  const inv = { offsetWidth: 256, offsetHeight: 160, getBoundingClientRect: () => ({ left: 0, top: 0, width: 256, height: 160 }), querySelectorAll: () => (inInv ? [matEl] : []) };
  const pkgBox = { querySelectorAll: () => [] };
  const dropZone = { querySelector: () => (inDrop ? matEl : null), getBoundingClientRect: () => ({ left: 100, top: 0, width: 32, height: 32 }) };
  const priceEl = { value: '', dispatchEvent() {} };
  const durEl = { value: '', dispatchEvent() {} };
  const feeEl = { textContent: '40000' };
  const submitBtn = { disabled: false, outerHTML: '<input name="anbieten">', click: () => { marketSubmitted++; inInv = false; inDrop = false; } };
  const sellForm = {
    querySelector: s => (s.includes('sellid') ? { value: inDrop ? '999' : '' } : s.includes('anbieten') ? submitBtn : null),
  };
  const navMarket = { href: 'https://s65-es.gladiatus.gameforge.com/game/index.php?mod=guildMarket&sh=x' };

  const x = makeSetup({
    mod: 'forge',
    sub: 'storage',
    params: new URLSearchParams('mod=forge&submod=storage&sh=x'),
    goldBalance: () => gold,
    goldPageOpenedAt: 0,
    accountName: 'Carrazera',
    goldNav: () => true,
    gridFreeRect: () => ({ left: 0, top: 0, width: 32, height: 32 }),
    guildItemQuality: el => (el?.classList?.contains('item-i-purple') ? 2 : 0),
    guildItemMatches: (el, spec) => el?.getAttribute('data-basis') === spec?.basis && Number(el?.getAttribute('data-amount')) === spec?.amount,
    state: {
      running: false,
      guildMarketTx: { cmdId: 'cmd-sell-1', kind: 'sell', stage: 'pullStorage', basis: '18-22', name: 'Amatista', quality: 2, amount: 10, price: 1000000, duration: '3', at: 2000000 },
    },
    document: {
      createEvent: () => ({ initEvent() {} }),
      querySelector: s => ({
        '#remove-resource-type': typeSel,
        '#remove-resource-quality': qualSel,
        '#remove-resource-amount': amtIn,
        '#remove-deliver': deliverBtn,
        '#inv': inv,
        '#packages': pkgBox,
        '#inventory_nav a[data-bag-number="512"]': bag1,
        '#market_sell .ui-droppable': dropZone,
        '#sellForm': sellForm,
        '#preis': priceEl,
        '#dauer': durEl,
        '#marktgebuehren': feeEl,
      }[s] || (s.includes('mod=guildMarket') ? navMarket : null)),
      querySelectorAll: () => [],
    },
    inventoryItemByHash: h => (inInv && h === 'mat-22-purple' ? matEl : null),
    dragFood: () => { inDrop = true; return true; },
  });

  assert.equal(x.ctx.guildMarketCmdTick(), true);
  assert.equal(delivered, 1);
  assert.equal(x.state.guildMarketTx.stage, 'collectPackage');

  x.ctx.mod = 'packages';
  x.ctx.sub = '';
  x.advance(2000);
  inInv = true;
  assert.equal(x.ctx.guildMarketCmdTick(), true);
  assert.equal(x.state.guildMarketTx.stage, 'marketNav');

  x.ctx.mod = 'guildMarket';
  assert.equal(x.ctx.guildMarketCmdTick(), true);
  assert.equal(x.state.guildMarketTx.stage, 'marketDrop');
  assert.equal(inDrop, true);

  assert.equal(x.ctx.guildMarketCmdTick(), true);
  assert.equal(marketSubmitted, 1);
  assert.equal(x.state.guildMarketTx.stage, 'marketVerify');

  x.advance(3000);
  assert.equal(x.ctx.guildMarketCmdTick(), false);
  assert.equal(x.state.guildMarketTx, undefined);
  assert.equal(x.state.pendingGuildAcks?.[0]?.ok, true);
  assert.equal(x.state.pendingGuildAcks?.[0]?.id, 'cmd-sell-1');

  // 2) Compra: scan -> confirmBuy -> activa storeMaterialsTx para materiales 18-x (incluida calidad solo por color de tooltip)
  let boughtClicked = 0;
  gold = 5000000;
  const matMarketEl = {
    classList: { contains: () => false },
    getAttribute: k => ({
      'data-hash': 'mat-25-lime',
      'data-basis': '18-25',
      'data-amount': '10',
      'data-tooltip': JSON.stringify([[['Zafiro', 'lime; text-shadow: 0 0 2px #000']]]),
    }[k] ?? null),
  };
  const buyBtn = { disabled: false, outerHTML: '<input name="buy">', form: { getAttribute: () => null }, click: () => { boughtClicked++; gold -= 1000000; } };
  const offerRow = {
    cells: [
      { querySelector: () => matMarketEl },
      { textContent: 'PrimusFlavius' },
      { textContent: '1.000.000' },
    ],
    textContent: 'PrimusFlavius 1.000.000',
    querySelector: s => (s === 'input[name="buy"]' ? buyBtn : null),
  };
  const xb = makeSetup({
    mod: 'guildMarket',
    params: new URLSearchParams('mod=guildMarket&sh=x'),
    accountName: 'Zeus',
    goldBalance: () => gold,
    goldPageOpenedAt: 0,
    goldNav: () => true,
    guildItemQuality: () => null,
    state: {
      guildMarketTx: { cmdId: 'cmd-buy-1', kind: 'buy', stage: 'scan', seller: 'PrimusFlavius', basis: '18-25', quality: 0, minAmount: 10, maxPrice: 1200000, storeAfter: true, at: 2000000 },
    },
    document: {
      querySelector: s => (s === '#market_item_table' ? { querySelectorAll: () => [{}, offerRow] } : null),
      querySelectorAll: () => [],
      body: { textContent: 'Página 1 / 1' },
    },
  });
  assert.equal(xb.ctx.guildMarketCmdTick(), true);
  assert.equal(boughtClicked, 1);
  assert.equal(xb.state.guildMarketTx.stage, 'confirmBuy');

  xb.advance(3000);
  assert.equal(xb.ctx.guildMarketCmdTick(), false);
  assert.equal(xb.state.pendingGuildAcks?.[0]?.ok, true);
  assert.equal(xb.state.pendingGuildAcks?.[0]?.data?.price, 1000000);
  assert.equal(xb.state.storeMaterialsTx?.fromPackages, true);
});

test('trainingTick aplaza 5 min cuando falta oro y no hay pergaminos disponibles para vender', () => {
  const bag1 = { classList: { contains: c => c === 'current' }, getAttribute: () => 'true' };
  const pf = { querySelector: s => s === 'input[name="qry"]' ? { value: '' } : s === 'select[name="f"]' ? { value: '20' } : s === 'select[name="fq"]' ? { value: '-1' } : null };
  const x = makeSetup({
    now: 2_000_000,
    mod: 'packages',
    params: new URLSearchParams('mod=packages&f=20&fq=-1&qry='),
    state: { running: true, trainingNeedGold: 42000, bot24hFreeScrollBag: '512' },
    BUILD_CONFIG: { modules: { training: true }, training: { priority: 'strength', sellScrolls: true, goldReserve: 2000 } },
    goldBalance: () => 10000,
    document: {
      querySelector: s => s.includes('512') ? bag1 : s === '#inv' ? { querySelectorAll: () => [] } : s === '#pf' ? pf : s === '#packages' ? { querySelectorAll: () => [] } : null,
      querySelectorAll: () => [],
    },
  });
  assert.equal(x.ctx.trainingTick(), false);
  assert.equal(x.state.bot24hScrollRetryAt, 2_300_000);
  assert.equal(x.state.trainingNeedGold, undefined);
  assert.equal(x.state.trainingNextAt, 2_300_000);
});

test('trainingTick comprueba caché de costes antes de viajar a entrenamiento', () => {
  let navs = 0;
  const x = makeSetup({
    now: 2_000_000,
    mod: 'overview',
    state: {
      running: true,
      bot24hScrollRetryAt: 2_100_000,
      trainingLastStats: {
        at: 1_950_000,
        stats: [{ skill: 1, key: 'strength', name: 'Fuerza', base: 50, total: 60, cost: 40000, affordable: false }],
      },
    },
    BUILD_CONFIG: { modules: { training: true }, training: { priority: 'strength', sellScrolls: true, goldReserve: 2000 } },
    goldBalance: () => 12000,
    navigation: () => { navs++; return true; },
  });
  assert.equal(x.ctx.trainingTick(), false);
  assert.equal(navs, 0);
  assert.equal(x.state.trainingNextAt, 2_180_000);
});
