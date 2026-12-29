export const MODULE_KEYS = ['arenaCircus', 'missions', 'healing', 'foodMarket', 'foodSale', 'expedition', 'dungeon', 'guildGold', 'smelting', 'repair', 'auction', 'forge', 'guildStorage', 'training', 'autoSell'];

export const DEFAULT_CONFIG = Object.freeze({
  playerLevel: 20,
  campaignRegion: 'África',
  modules: Object.freeze({
    arenaCircus: true,
    missions: true,
    healing: true,
    foodMarket: false,
    foodSale: false,
    expedition: false,
    dungeon: false,
    guildGold: false,
    smelting: false,
    repair: false,
    auction: false,
    forge: false,
    guildStorage: false,
    training: false,
    autoSell: false,
  }),
  expeditionAreaId: 'af-voodoo-temple',
  expeditionEnemyId: 'af-voodoo-temple-cobra',
  dungeonId: 'dungeon-temple-perdition',
  dungeonLossLimit: 3,
  smeltingPriority: 'crystal',
  smeltFirst: false,
  smeltPurple: false,
  smeltOrange: false,
  smeltRed: false,
  smeltPrefixes: Object.freeze([]),
  forge: Object.freeze({
    prefix: '0',
    base: '1-1',
    suffix: '0',
    name: '(1lvl) Garrote',
    quality: '-1',
    goldReserve: 2000,
    maxSlots: 2,
    maxRuns: 0,
    storeSalvage: true,
  }),
  guildStorage: Object.freeze({
    role: 'bot',
    depositMaterials: true,
    withdrawMaterials: true,
    storeInForge: true,
  }),
  training: Object.freeze({
    priority: 'cheapest',
    sellScrolls: true,
    goldReserve: 2000,
    targetBase: 0,
    trainFirst: false,
  }),
  autoSell: Object.freeze({
    categories: Object.freeze([20, 6, 9]),
    maxQuality: '1',
    goldCap: 0,
    protectCore: true,
  }),
  bot24h: false,
  bot24hConfig: Object.freeze({
    minBid: 1,
    maxBid: 5000,
    goldReserve: 2000,
    sellScrolls: true,
    claimGold: false,
    categories: Object.freeze([8, 9, 4, 5, 2, 3, 1, 6]),
  }),
  marketProfile: '',
});

export function eligibleExpeditions(catalog, playerLevel, region = null) {
  return catalog.expeditions.filter(area => area.entryLevel <= playerLevel && (!region || area.region === region));
}

export function eligibleDungeons(catalog, playerLevel, region = null) {
  return catalog.dungeons.filter(dungeon => dungeon.entryLevel <= playerLevel && (!region || dungeon.region === region));
}

export function normalizeBuildConfig(input, catalog) {
  const playerLevel = Number(input.playerLevel);
  if (!Number.isInteger(playerLevel) || playerLevel < 1 || playerLevel > 104) {
    throw new RangeError('El nivel de personaje debe estar entre 1 y 104.');
  }

  const modules = Object.fromEntries(MODULE_KEYS.map(key => [key, input.modules?.[key] === true]));
  const pvp = modules.arenaCircus ? {arena:input.pvp?.arena !== false,turma:input.pvp?.turma !== false,blacklistOnly:input.pvp?.blacklistOnly === true} : {arena:false,turma:false,blacklistOnly:false};
  if (modules.arenaCircus && !pvp.arena && !pvp.turma) throw new TypeError('Selecciona Arena o Circo Turma.');
  if (modules.foodMarket && !modules.healing) throw new TypeError('La compra de alimentos requiere activar la curación.');
  if (!MODULE_KEYS.some(key => modules[key]) && input.bot24h !== true && input.remoteControl !== true) throw new TypeError('Activa al menos un módulo o el control remoto.');
  const requestedRegion = input.campaignRegion || null;
  if (requestedRegion && !catalog.scope.regions.includes(requestedRegion)) {
    throw new TypeError('Elige una región PvE del catálogo.');
  }

  let expedition = null;
  if (modules.expedition) {
    const area = catalog.expeditions.find(row => row.id === input.expeditionAreaId);
    const enemy = area?.enemies.find(row => row.id === input.expeditionEnemyId);
    if (!area || !enemy) throw new TypeError('Elige una zona y un enemigo de expedición del catálogo.');
    if (area.entryLevel > playerLevel) throw new RangeError('El nivel declarado no alcanza el acceso a esa zona.');
    expedition = {
      area: { id: area.id, name: area.name, region: area.region, entryLevel: area.entryLevel },
      enemy: { id: enemy.id, name: enemy.name, position: enemy.position, levelMin: enemy.levelMin, levelMax: enemy.levelMax },
    };
  }

  let dungeon = null;
  if (modules.dungeon) {
    const lossLimit = input.dungeonLossLimit == null ? DEFAULT_CONFIG.dungeonLossLimit : Number(input.dungeonLossLimit);
    if (!Number.isInteger(lossLimit) || lossLimit < 1 || lossLimit > 10) throw new RangeError('El límite de derrotas debe estar entre 1 y 10.');
    const row = catalog.dungeons.find(item => item.id === input.dungeonId);
    const area = catalog.expeditions.find(item => item.id === row?.areaId);
    if (!row || !area) throw new TypeError('Elige una mazmorra del catálogo.');
    if (row.entryLevel > playerLevel) throw new RangeError('El nivel declarado no alcanza el acceso a esa mazmorra.');
    if (row.region !== area.region) throw new TypeError('La región de la mazmorra no coincide con su zona.');
    dungeon = {
      id: row.id,
      name: row.name,
      boss: row.boss,
      region: row.region,
      area: { id: area.id, name: area.name, region: area.region, entryLevel: area.entryLevel },
      entryLevel: row.entryLevel,
      difficulty: row.difficulty,
      lossLimit,
      levelMin: row.levelMin,
      levelMax: row.levelMax,
      nameNote: row.nameNote || '',
    };
  }

  const targetRegions = new Set([expedition?.area.region, dungeon?.region].filter(Boolean));
  if (targetRegions.size > 1) throw new TypeError('Expedición y mazmorra deben pertenecer a la misma región.');
  const targetRegion = targetRegions.values().next().value || null;
  if (requestedRegion && targetRegion && requestedRegion !== targetRegion) {
    throw new TypeError('Los objetivos PvE deben pertenecer a la región seleccionada.');
  }

  const bot24h = input.bot24h === true;
  const raw24h = input.bot24hConfig && typeof input.bot24hConfig === 'object' ? input.bot24hConfig : {};
  const minBid24 = Number.isSafeInteger(Number(raw24h.minBid)) && Number(raw24h.minBid) >= 1 ? Number(raw24h.minBid) : 1;
  const maxBid24 = Number.isSafeInteger(Number(raw24h.maxBid)) && Number(raw24h.maxBid) >= minBid24 ? Number(raw24h.maxBid) : Math.max(minBid24, 5000);
  const reserve24 = Number.isSafeInteger(Number(raw24h.goldReserve)) && Number(raw24h.goldReserve) >= 0 ? Number(raw24h.goldReserve) : 2000;
  const validCats24 = [8, 9, 4, 5, 2, 3, 1, 6];
  const cats24 = Array.isArray(raw24h.categories) ? raw24h.categories.map(Number).filter(c => validCats24.includes(c)) : [];
  const bot24hConfig = {
    minBid: minBid24,
    maxBid: maxBid24,
    goldReserve: reserve24,
    sellScrolls: raw24h.sellScrolls !== false,
    claimGold: raw24h.claimGold === true,
    categories: cats24.length ? [...new Set(cats24)] : [...validCats24],
  };
  if (bot24h) {
    modules.smelting = true;
    modules.auction = true;
  }
  const smeltingPriority = input.smeltingPriority ?? 'crystal';
  if (!['crystal','stamina','green-blue','scrolls'].includes(smeltingPriority)) throw new TypeError('Prioridad de fundición no válida.');
  const smeltFirst = input.smeltFirst === true || bot24h;
  const smeltPurple = input.smeltPurple === true;
  const smeltOrange = input.smeltOrange === true;
  const smeltRed = input.smeltRed === true;
  const smeltPrefixes = Array.isArray(input.smeltPrefixes)
    ? [...new Set(input.smeltPrefixes.map(s => String(s || '').trim()).filter(s => s && s.length <= 40 && !/^(?:antonius|lucius|gaius|cayo|marcellus|marcelo)$/i.test(s)))].slice(0, 40)
    : [];
  const marketProfile = input.marketProfile || '';
  const foodSaleLimit = input.foodSaleLimit == null ? 10 : Number(input.foodSaleLimit);
  if (!Number.isSafeInteger(foodSaleLimit) || foodSaleLimit<1 || foodSaleLimit>100) throw new RangeError('El límite de anuncios debe estar entre 1 y 100.');
  if (!['', 'huggin'].includes(marketProfile)) throw new TypeError('Perfil de mercado no válido.');
  const blockedMarketSellers = marketProfile === 'huggin' ? ['FanCarrazera','PrefectAcilius','CarrazeraFan','CurioUmbrius','CassianVesper'] : [];
  const auction = modules.auction ? { antoniusLucius: input.auction?.antoniusLucius !== false, gaiusMarcellus: input.auction?.gaiusMarcellus === true, usableFood: input.auction?.usableFood !== false, usableLimit: Number.isInteger(Number(input.auction?.usableLimit)) && Number(input.auction?.usableLimit) > 0 ? Math.max(1, Math.min(20, Number(input.auction.usableLimit))) : 10, packageFoodLimit: input.auction?.packageFoodLimit != null && Number.isInteger(Number(input.auction.packageFoodLimit)) && Number(input.auction.packageFoodLimit) >= 0 ? Math.min(100, Number(input.auction.packageFoodLimit)) : 20, goldReserve: Number.isSafeInteger(Number(input.auction?.goldReserve)) && Number(input.auction?.goldReserve) >= 0 ? Number(input.auction.goldReserve) : 50000 } : null;
  if (modules.auction && auction.gaiusMarcellus && input.remoteControl !== true) throw new TypeError('Gaius y Marcellus requieren control remoto local para coordinar las pujas.');
  if (modules.auction && !bot24h && input.remoteControl !== true && !auction.antoniusLucius && !auction.gaiusMarcellus && !auction.usableFood) throw new TypeError('Selecciona al menos una opción de subasta (Antonius/Lucius o comida).');
  const rawForge = input.forge && typeof input.forge === 'object' ? input.forge : {};
  const forgePrefix = typeof rawForge.prefix === 'string' && /^[a-z0-9_-]{1,60}$/i.test(rawForge.prefix.trim()) ? rawForge.prefix.trim() : '0';
  const forgeBase = typeof rawForge.base === 'string' && /^[a-z0-9_-]{1,60}$/i.test(rawForge.base.trim()) ? rawForge.base.trim() : '1-1';
  const forgeSuffix = typeof rawForge.suffix === 'string' && /^[a-z0-9_-]{1,60}$/i.test(rawForge.suffix.trim()) ? rawForge.suffix.trim() : '0';
  const forgeName = typeof rawForge.name === 'string' && rawForge.name.trim() ? rawForge.name.trim().slice(0, 100) : '(1lvl) Garrote';
  const forgeGoldReserve = Number.isSafeInteger(Number(rawForge.goldReserve)) && Number(rawForge.goldReserve) >= 0 ? Number(rawForge.goldReserve) : 2000;
  const rawMaxSlots = rawForge.maxSlots == null ? 2 : Number(rawForge.maxSlots);
  const forgeMaxSlots = Number.isInteger(rawMaxSlots) && rawMaxSlots >= 1 && rawMaxSlots <= 6 ? rawMaxSlots : 2;
  const rawMaxRuns = rawForge.maxRuns == null ? 0 : Number(rawForge.maxRuns);
  const forgeMaxRuns = Number.isInteger(rawMaxRuns) && rawMaxRuns >= 0 && rawMaxRuns <= 100 ? rawMaxRuns : 0;
  const forgeStoreSalvage = rawForge.storeSalvage !== false;
  const forgeQuality = ['-1', '0', '1', '2'].includes(String(rawForge.quality)) ? String(rawForge.quality) : '-1';
  const forge = { prefix: forgePrefix, base: forgeBase, suffix: forgeSuffix, name: forgeName, quality: forgeQuality, goldReserve: forgeGoldReserve, maxSlots: forgeMaxSlots, maxRuns: forgeMaxRuns, storeSalvage: forgeStoreSalvage };
  const rawGs = input.guildStorage && typeof input.guildStorage === 'object' ? input.guildStorage : {};
  const gsRole = ['bot', 'main'].includes(rawGs.role) ? rawGs.role : 'bot';
  const guildStorage = {
    role: gsRole,
    depositMaterials: rawGs.depositMaterials !== false,
    withdrawMaterials: rawGs.withdrawMaterials !== false,
    storeInForge: rawGs.storeInForge !== false,
  };
  const trainingPriorities = ['cheapest', 'balanced', 'strength', 'dexterity', 'agility', 'constitution', 'charisma', 'intelligence'];
  const rawTr = input.training && typeof input.training === 'object' ? input.training : {};
  if (rawTr.priority !== undefined && !trainingPriorities.includes(rawTr.priority)) {
    throw new TypeError('Prioridad de entrenamiento no válida.');
  }
  const rawTargetBase = rawTr.targetBase == null ? 0 : Number(rawTr.targetBase);
  const training = {
    priority: trainingPriorities.includes(rawTr.priority) ? rawTr.priority : 'cheapest',
    sellScrolls: rawTr.sellScrolls !== false,
    goldReserve: Number.isSafeInteger(Number(rawTr.goldReserve)) && Number(rawTr.goldReserve) >= 0 ? Number(rawTr.goldReserve) : 2000,
    targetBase: Number.isInteger(rawTargetBase) && rawTargetBase >= 0 && rawTargetBase <= 999 ? rawTargetBase : 0,
    trainFirst: rawTr.trainFirst === true,
  };
  const validAutoSellCats = [20, 6, 9, 1, 2, 3, 4, 5, 8];
  const rawAs = input.autoSell && typeof input.autoSell === 'object' ? input.autoSell : {};
  const rawAsCats = Array.isArray(rawAs.categories) ? rawAs.categories.map(Number).filter(c => validAutoSellCats.includes(c)) : [];
  const rawAsGoldCap = rawAs.goldCap == null ? 0 : Number(rawAs.goldCap);
  const autoSell = {
    categories: rawAsCats.length ? [...new Set(rawAsCats)] : [20, 6, 9],
    maxQuality: ['-1', '0', '1', '2'].includes(String(rawAs.maxQuality)) ? String(rawAs.maxQuality) : '1',
    goldCap: Number.isSafeInteger(rawAsGoldCap) && rawAsGoldCap >= 0 ? rawAsGoldCap : 0,
    protectCore: rawAs.protectCore !== false,
  };
  return { playerLevel, campaignRegion: requestedRegion || targetRegion, modules, pvp, expedition, dungeon, smeltingPriority, smeltFirst, smeltPurple, smeltOrange, smeltRed, smeltPrefixes, forge, guildStorage, training, autoSell, bot24h, bot24hConfig, marketProfile, blockedMarketSellers, foodSaleLimit, auction, tabernaSync: input.tabernaSync === true, allianceChat: input.allianceChat === true, remoteControl: input.remoteControl === true };
}

export function buildUserscript(config, fragments) {
  if (!Array.isArray(fragments) || fragments.length !== 8 || fragments.some(fragment => typeof fragment !== 'string')) {
    throw new TypeError('Se necesitan los ocho módulos de código en el orden de compilación.');
  }
  const source = fragments.join('\n');
  const marker = '__BUILD_CONFIG__';
  if (source.split(marker).length !== 2) throw new Error('El punto de configuración debe aparecer una sola vez.');
  return source.replace(marker, JSON.stringify(config));
}
