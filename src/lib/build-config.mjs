export const MODULE_KEYS = ['arenaCircus', 'missions', 'healing', 'foodMarket', 'foodSale', 'expedition', 'dungeon', 'guildGold', 'smelting', 'repair', 'auction'];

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
  }),
  expeditionAreaId: 'af-voodoo-temple',
  expeditionEnemyId: 'af-voodoo-temple-cobra',
  dungeonId: 'dungeon-temple-perdition',
  dungeonLossLimit: 3,
  smeltingPriority: 'crystal',
  marketProfile: '',
});

export function eligibleExpeditions(catalog, playerLevel, region = null) {
  return catalog.expeditions.filter(area => !area.dungeonOnly && area.entryLevel <= playerLevel && (!region || area.region === region));
}

export function eligibleDungeons(catalog, playerLevel, region = null) {
  return catalog.dungeons.filter(dungeon => dungeon.entryLevel <= playerLevel && (!region || dungeon.region === region));
}

export function normalizeBuildConfig(input, catalog) {
  const playerLevel = Number(input.playerLevel);
  if (!Number.isInteger(playerLevel) || playerLevel < 1 || playerLevel > catalog.scope.playerLevelMax) {
    throw new RangeError('El nivel de personaje debe estar entre 1 y ' + catalog.scope.playerLevelMax + '.');
  }

  const modules = Object.fromEntries(MODULE_KEYS.map(key => [key, input.modules?.[key] === true]));
  const pvp = modules.arenaCircus ? {arena:input.pvp?.arena !== false,turma:input.pvp?.turma !== false,blacklistOnly:input.pvp?.blacklistOnly === true} : {arena:false,turma:false,blacklistOnly:false};
  if (modules.arenaCircus && !pvp.arena && !pvp.turma) throw new TypeError('Selecciona Arena o Circo Turma.');
  if (modules.foodMarket && !modules.healing) throw new TypeError('La compra de alimentos requiere activar la curación.');
  if (!MODULE_KEYS.some(key => modules[key])) throw new TypeError('Activa al menos un módulo.');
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
      area: { id: area.id, name: area.name, nameAliases: area.nameAliases || [], region: area.region, entryLevel: area.entryLevel },
      enemy: { id: enemy.id, name: enemy.name, position: enemy.position, levelMin: enemy.levelMin, levelMax: enemy.levelMax },
      peers: area.enemies.map(({ id, name, position }) => ({ id, name, position })),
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
      nameAliases: Array.isArray(row.nameAliases) ? row.nameAliases.filter(name => typeof name === 'string') : [],
      boss: row.boss,
      region: row.region,
      area: { id: area.id, name: area.name, nameAliases: area.nameAliases || [], region: area.region, entryLevel: area.entryLevel },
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

  const smeltingPriority = input.smeltingPriority ?? 'crystal';
  if (!['crystal','stamina','green-blue'].includes(smeltingPriority)) throw new TypeError('Prioridad de fundición no válida.');
  const marketProfile = input.marketProfile || '';
  const foodSaleLimit = input.foodSaleLimit == null ? 10 : Number(input.foodSaleLimit);
  if (!Number.isSafeInteger(foodSaleLimit) || foodSaleLimit<1 || foodSaleLimit>100) throw new RangeError('El límite de anuncios debe estar entre 1 y 100.');
  if (!['', 'huggin'].includes(marketProfile)) throw new TypeError('Perfil de mercado no válido.');
  const blockedMarketSellers = marketProfile === 'huggin' ? ['FanCarrazera','PrefectAcilius','CarrazeraFan','CurioUmbrius','CassianVesper'] : [];
  const auction = modules.auction ? { antoniusLucius: input.auction?.antoniusLucius !== false, usableFood: input.auction?.usableFood !== false, smeltEquipment: input.auction?.smeltEquipment === true, usableLimit: Number.isInteger(Number(input.auction?.usableLimit)) && Number(input.auction?.usableLimit) > 0 ? Math.max(1, Math.min(20, Number(input.auction.usableLimit))) : 10, packageFoodLimit: input.auction?.packageFoodLimit != null && Number.isInteger(Number(input.auction.packageFoodLimit)) && Number(input.auction.packageFoodLimit) >= 0 ? Math.min(100, Number(input.auction.packageFoodLimit)) : 20, goldReserve: Number.isSafeInteger(Number(input.auction?.goldReserve)) && Number(input.auction?.goldReserve) >= 0 ? Number(input.auction.goldReserve) : 50000 } : null;
  if (modules.auction && !auction.antoniusLucius && !auction.usableFood && !auction.smeltEquipment) throw new TypeError('Selecciona al menos una opción de subasta.');
  return { playerLevel, campaignRegion: requestedRegion || targetRegion, modules, pvp, expedition, dungeon, smeltingPriority, marketProfile, blockedMarketSellers, foodSaleLimit, auction, tabernaSync: input.tabernaSync === true, allianceChat: input.allianceChat === true, remoteControl: input.remoteControl === true };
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
