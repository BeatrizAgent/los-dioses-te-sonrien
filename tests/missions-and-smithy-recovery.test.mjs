import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { DEFAULT_CONFIG, normalizeBuildConfig } from '../src/lib/build-config.mjs';
import { configToSearch, searchToConfig } from '../src/lib/install-link.mjs';

const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const missionsSource = await readFile(new URL('../src/bot/10-core-and-missions.js', import.meta.url), 'utf8');
const marketSource = await readFile(new URL('../src/bot/30-guild-market.js', import.meta.url), 'utf8');
const combatSource = await readFile(new URL('../src/bot/50-combat-and-arena.js', import.meta.url), 'utf8');

test('questTick espera margen de gracia tras clic antes de marcar misión como incierta', () => {
  const start = missionsSource.indexOf('  function act(el, fingerprint) {');
  const end = missionsSource.indexOf('  // La selección interna puede cambiar', start);
  assert.ok(start >= 0 && end > start);
  const now = 1_700_000_000_000;
  let currentNow = now;
  let clicked = 0;
  const acceptBtn = {
    getAttribute: k => (k === 'href' ? 'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=quests&submod=startQuest&questPos=0' : ''),
    outerHTML: '<a class="quest_slot_button_accept"></a>',
    click() { clicked++; },
  };
  const slot = {
    classList: { contains: c => c === 'contentboard_slot_inactive' },
    querySelector: s => {
      if (s === '.quest_slot_title') return { textContent: 'Arena: gana 2 veces' };
      if (s === 'a.quest_slot_button_accept') return acceptBtn;
      return null;
    },
  };
  const doc = {
    querySelector: s => (s === '#qcategory_grouparena' || s === '#quest_footer_reroll' ? {} : s === '#content' ? { textContent: 'Misiones aceptadas: 0 / 5' } : null),
    querySelectorAll: s => (s === '#content .contentboard_slot' ? [slot] : []),
  };
  const state = { running: true, pending: null, statsEvents: [], questRetryAt: 0 };
  const ctx = {
    Date: { now: () => currentNow },
    URL, Number,
    ownerActive: true, mod: 'quests', state,
    location: { origin: 'https://s64-es.gladiatus.gameforge.com', href: 'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=quests' },
    document: doc,
    captcha: () => false, verified: () => true, visible: () => true,
    category: () => 'qcategory_arena', relevant: () => true, safeLink: (el, action) => !!el && action === 'startQuest',
    parseGold: () => 0, renderStatus() {}, save() {}, log() {}, stop() {},
  };
  vm.runInNewContext(`${missionsSource.slice(start, end)}\nthis.questTick = questTick;`, ctx);
  ctx.questTick();
  assert.equal(clicked, 1);
  assert.equal(state.pending?.kind, 'accept');
  assert.equal(state.pending?.at, now);

  // 1 segundo después (navegación aún en curso): no debe abortar ni penalizar 60s.
  currentNow = now + 1000;
  ctx.questTick();
  assert.equal(state.pending?.kind, 'accept');
  assert.equal(state.questRetryAt, 0);

  // Pasados 5 segundos sin cambios: sí debe liberar y aplazar 60s.
  currentNow = now + 5500;
  ctx.questTick();
  assert.equal(state.pending, null);
  assert.equal(state.questRetryAt, currentNow + 60000);
});

test('stallRecoveryTick limpia state.pending huérfano fuera de mod=quests', () => {
  const start = combatSource.indexOf('  let stallObservation=null;');
  const end = combatSource.indexOf('  function combatTick() {', start);
  assert.ok(start >= 0 && end > start);
  const now = 1_700_000_000_000;
  const state = { running: true, pending: { kind: 'accept', title: 'X', at: now - 50000 } };
  const ctx = {
    Date: { now: () => now },
    JSON, Number, URL,
    window: {},
    ownerActive: true, mod: 'overview', sub: '', params: new URLSearchParams('mod=overview'),
    BUILD_CONFIG: { modules: { arenaCircus: false, expedition: false, dungeon: false, healing: false }, pvp: {} },
    document: { querySelector: () => null },
    state,
    captcha: () => false, verified: () => true, healthReading: () => null, cooldownSeconds: () => 10,
    save() {}, log() {},
    location: { href: 'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=overview', origin: 'https://s64-es.gladiatus.gameforge.com', assign() {} },
  };
  vm.runInNewContext(`${combatSource.slice(start, end)}\nthis.stallRecoveryTick = stallRecoveryTick;`, ctx);
  assert.equal(ctx.stallRecoveryTick(false), false);
  assert.equal(ctx.stallRecoveryTick(false), false); // fija stallObservation
  const ctxLater = { ...ctx, Date: { now: () => now + 46000 } };
  vm.runInNewContext(`${combatSource.slice(start, end)}\nthis.stallRecoveryTick = stallRecoveryTick;`, ctxLater);
  ctxLater.stallRecoveryTick(false);
  // Al segundo llamado tras 45s limpia el bloqueo transitorio sin recargar.
  const now2 = now + 46000;
  ctx.Date = { now: () => now2 };
  assert.equal(ctx.stallRecoveryTick(false), true);
  assert.equal(state.pending, null);
});

test('questTick fija enfriamiento ocioso cuando misiones están llenas y sin reinicio disponible', () => {
  const start = missionsSource.indexOf('  function act(el, fingerprint) {');
  const end = missionsSource.indexOf('  // La selección interna puede cambiar', start);
  const now = 1_700_000_000_000;
  const doc = {
    querySelector: s => (s === '#qcategory_grouparena' || s === '#quest_footer_reroll' ? {} : s === '#content' ? { textContent: 'Misiones aceptadas: 5 / 5' } : null),
    querySelectorAll: () => [],
  };
  const state = { running: true, pending: null, statsEvents: [], questRetryAt: 0 };
  const ctx = {
    Date: { now: () => now },
    URL, Number,
    ownerActive: true, mod: 'quests', state,
    location: { origin: 'https://s64-es.gladiatus.gameforge.com', href: 'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=quests' },
    document: doc,
    captcha: () => false, verified: () => true, visible: () => false,
    category: () => '', relevant: () => false, safeLink: () => false,
    parseGold: () => 0, renderStatus() {}, save() {}, log() {}, stop() {},
  };
  vm.runInNewContext(`${missionsSource.slice(start, end)}\nthis.questTick = questTick;`, ctx);
  ctx.questTick();
  assert.equal(state.questIdleRetryAt, now + 300000);
});

test('forgeCraftTick usa fallback a ciudad si submod=forge no está en el menú actual', () => {
  const start = marketSource.indexOf('  function forgeCraftTick(tx) {');
  const end = marketSource.indexOf('  // Recogida de una pieza identificada', start);
  assert.ok(start >= 0 && end > start);
  const navCalls = [];
  const tx = { stage: 'readyForge', slot: 0 };
  const ctx = {
    Date, Number, Array,
    mod: 'overview', sub: '', state: { lastNavigationAt: 0 },
    smeltNav: (sel, m, s) => { navCalls.push([sel, m, s]); return s === 'city'; },
    document: { querySelector: () => null, querySelectorAll: () => [] },
    visible: () => true, save() {}, log() {},
  };
  vm.runInNewContext(`${marketSource.slice(start, end)}\nthis.forgeCraftTick = forgeCraftTick;`, ctx);
  assert.equal(ctx.forgeCraftTick(tx), true);
  assert.equal(navCalls.length, 2);
  assert.equal(navCalls[1][2], 'city');
  assert.equal(tx.blocked, undefined);
});

test('smeltingTick cierra el bucle infinito de recheckPlace tras dos reintentos fallidos sin pago', () => {
  const start = marketSource.indexOf('  function smeltNav(');
  const end = marketSource.indexOf('  function safeSmeltingTick()', start);
  assert.ok(start >= 0 && end > start);
  const now = 1_700_000_000_000;
  const tx = { stage: 'place', slot: 0, hash: 'h1', name: 'Espada', basis: '1-1', quality: '0', at: now - 130000, blocked: true, recheckCount: 1, problem: 'Coste, saldo o vista previa no verificables.' };
  const slots = Array.from({ length: 6 }, (_, i) => ({ classList: { contains: c => i === 0 && (c === 'tabActive' || c === 'forge_closed') } }));
  const bag = { classList: { contains: () => true }, getAttribute: () => 'true' };
  const doc = {
    querySelectorAll: s => (s === '#forge_nav > div' ? slots : []),
    querySelector: s => (s.includes('data-bag-number="513"') ? bag : s === '#inv' ? { querySelectorAll: () => [] } : s === '#slot-closed #itembox' ? { querySelector: () => null } : null),
  };
  const state = { smeltTx: tx, smeltNextAt: 0 };
  const ctx = {
    Date: { now: () => now }, Number, Set,
    mod: 'forge', sub: 'smeltery', state,
    BUILD_CONFIG: { modules: { smelting: true } },
    document: doc,
    visible: () => true, inventoryItemByHash: () => null, smeltItem: () => null,
    save() {}, log() {},
  };
  vm.runInNewContext(`${marketSource.slice(start, end)}\nthis.smeltingTick = smeltingTick;`, ctx);
  assert.equal(ctx.smeltingTick(), false);
  assert.equal(state.smeltTx, null);
  assert.ok(state.smeltNextAt > now);
});

test('repairTick en etapa crafting acepta enlace de banco de trabajo en #mainmenu', () => {
  assert.match(marketSource, /#mainmenu a\[href\*="submod=workbench"\],#mainnav a\[href\*="submod=workbench"\]/);
  const craftingMatches = marketSource.match(/#mainmenu a\[href\*="submod=workbench"\],#mainnav a\[href\*="submod=workbench"\]/g) || [];
  assert.ok(craftingMatches.length >= 2);
});

test('enlaces web conservan blacklistOnly, smeltFirst y prioridad scrolls', () => {
  const input = {
    ...DEFAULT_CONFIG,
    remoteControl: true,
    modules: { ...DEFAULT_CONFIG.modules, arenaCircus: true, smelting: true, foodSale: true },
    pvp: { arena: true, turma: true, blacklistOnly: true },
    smeltingPriority: 'scrolls',
    smeltFirst: true,
  };
  const params = configToSearch(input);
  const parsed = searchToConfig(params);
  assert.equal(parsed.pvp.blacklistOnly, true);
  assert.equal(parsed.smeltFirst, true);
  assert.equal(parsed.smeltingPriority, 'scrolls');
  assert.equal(parsed.modules.foodSale, true);
  const normalized = normalizeBuildConfig(parsed, catalog);
  assert.equal(normalized.pvp.blacklistOnly, true);
  assert.equal(normalized.smeltFirst, true);
  assert.equal(normalized.smeltingPriority, 'scrolls');
  assert.equal(normalized.modules.foodSale, true);
});
