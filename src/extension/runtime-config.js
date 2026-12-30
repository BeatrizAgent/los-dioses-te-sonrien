// Helpers de configuración en vivo para el modo extensión (comparte normalizeBuildConfig con la web).
function extConfigStorageKey(host, accountName) {
  const safeHost = String(host || '').toLowerCase();
  const safeAccount = encodeURIComponent(String(accountName || '').normalize('NFKC').trim().toLocaleLowerCase('es'));
  return 'gladibot.extConfig.v1.' + safeHost + '.' + safeAccount;
}

function readLiveCharacterLevel(doc, fallbackLevel) {
  const raw = (doc?.querySelector?.('#header_values_level')?.textContent || '').replace(/\D/g, '');
  const parsed = raw ? Number(raw) : NaN;
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 104) return parsed;
  const fb = Number(fallbackLevel);
  return Number.isInteger(fb) && fb >= 1 && fb <= 104 ? fb : 20;
}

function attachPreservedInput(target, inputCfg) {
  if (!target || typeof target !== 'object' || !inputCfg || typeof inputCfg !== 'object') return target;
  Object.defineProperty(target, '__preservedInput', {
    value: {
      expeditionAreaId: inputCfg.expeditionAreaId,
      expeditionEnemyId: inputCfg.expeditionEnemyId,
      dungeonId: inputCfg.dungeonId,
      dungeonLossLimit: inputCfg.dungeonLossLimit,
      auction: inputCfg.auction ? { ...inputCfg.auction } : undefined,
    },
    configurable: true,
    enumerable: false,
    writable: true,
  });
  return target;
}

function toInputConfig(cfg, catalog) {
  const base = cfg || {};
  const preserved = base.__preservedInput && typeof base.__preservedInput === 'object' ? base.__preservedInput : {};
  const fallbackRegion = base.campaignRegion || catalog?.scope?.regions?.[0] || 'África';
  const fallbackExp = catalog?.expeditions?.find(a => a.region === fallbackRegion) || catalog?.expeditions?.[0];
  const fallbackDung = catalog?.dungeons?.find(d => d.region === fallbackRegion) || catalog?.dungeons?.[0];
  const auctionSrc = base.auction || preserved.auction || {};
  return {
    playerLevel: Number.isInteger(Number(base.playerLevel)) ? Number(base.playerLevel) : 20,
    campaignRegion: fallbackRegion,
    modules: Object.fromEntries(MODULE_KEYS.map(key => [key, base.modules?.[key] === true])),
    pvp: {
      arena: base.pvp?.arena !== false,
      turma: base.pvp?.turma !== false,
      blacklistOnly: base.pvp?.blacklistOnly === true,
    },
    expeditionAreaId: base.expedition?.area?.id || base.expeditionAreaId || preserved.expeditionAreaId || fallbackExp?.id || 'af-voodoo-temple',
    expeditionEnemyId: base.expedition?.enemy?.id || base.expeditionEnemyId || preserved.expeditionEnemyId || fallbackExp?.enemies?.[0]?.id || 'af-voodoo-temple-cobra',
    dungeonId: base.dungeon?.id || base.dungeonId || preserved.dungeonId || fallbackDung?.id || 'dungeon-temple-perdition',
    dungeonLossLimit: Number.isInteger(Number(base.dungeon?.lossLimit)) ? Number(base.dungeon.lossLimit) : (Number.isInteger(Number(base.dungeonLossLimit)) ? Number(base.dungeonLossLimit) : (Number.isInteger(Number(preserved.dungeonLossLimit)) ? Number(preserved.dungeonLossLimit) : 3)),
    smeltingPriority: ['crystal', 'stamina', 'green-blue', 'scrolls'].includes(base.smeltingPriority) ? base.smeltingPriority : 'crystal',
    smeltFirst: base.smeltFirst === true,
    smeltPurple: base.smeltPurple === true,
    smeltOrange: base.smeltOrange === true,
    smeltRed: base.smeltRed === true,
    smeltPrefixes: Array.isArray(base.smeltPrefixes) ? base.smeltPrefixes.slice(0, 40) : [],
    forge: {
      prefix: typeof base.forge?.prefix === 'string' && /^[a-z0-9_-]{1,60}$/i.test(base.forge.prefix.trim()) ? base.forge.prefix.trim() : '0',
      base: typeof base.forge?.base === 'string' && /^[a-z0-9_-]{1,60}$/i.test(base.forge.base.trim()) ? base.forge.base.trim() : '1-1',
      suffix: typeof base.forge?.suffix === 'string' && /^[a-z0-9_-]{1,60}$/i.test(base.forge.suffix.trim()) ? base.forge.suffix.trim() : '0',
      name: typeof base.forge?.name === 'string' && base.forge.name.trim() ? base.forge.name.trim().slice(0, 100) : '(1lvl) Garrote',
      quality: ['-1', '0', '1', '2'].includes(String(base.forge?.quality)) ? String(base.forge.quality) : '-1',
      goldReserve: Number.isSafeInteger(Number(base.forge?.goldReserve)) && Number(base.forge.goldReserve) >= 0 ? Number(base.forge.goldReserve) : 2000,
      maxSlots: Number.isInteger(Number(base.forge?.maxSlots)) && Number(base.forge.maxSlots) >= 1 && Number(base.forge.maxSlots) <= 6 ? Number(base.forge.maxSlots) : 2,
      maxRuns: Number.isInteger(Number(base.forge?.maxRuns)) && Number(base.forge.maxRuns) >= 0 && Number(base.forge.maxRuns) <= 100 ? Number(base.forge.maxRuns) : 0,
      storeSalvage: base.forge?.storeSalvage !== false,
    },
    guildStorage: {
      role: ['bot', 'main'].includes(base.guildStorage?.role) ? base.guildStorage.role : 'bot',
      depositMaterials: base.guildStorage?.depositMaterials !== false,
      withdrawMaterials: base.guildStorage?.withdrawMaterials !== false,
      storeInForge: base.guildStorage?.storeInForge !== false,
    },
    training: {
      priority: ['cheapest', 'balanced', 'strength', 'dexterity', 'agility', 'constitution', 'charisma', 'intelligence'].includes(base.training?.priority) ? base.training.priority : 'cheapest',
      sellScrolls: base.training?.sellScrolls !== false,
      goldReserve: Number.isSafeInteger(Number(base.training?.goldReserve)) && Number(base.training.goldReserve) >= 0 ? Number(base.training.goldReserve) : 2000,
      targetBase: Number.isInteger(Number(base.training?.targetBase)) && Number(base.training.targetBase) >= 0 && Number(base.training.targetBase) <= 999 ? Number(base.training.targetBase) : 0,
      trainFirst: base.training?.trainFirst === true,
    },
    autoSell: {
      categories: Array.isArray(base.autoSell?.categories) && base.autoSell.categories.length ? base.autoSell.categories : [20, 6, 9],
      maxQuality: ['-1', '0', '1', '2'].includes(String(base.autoSell?.maxQuality)) ? String(base.autoSell.maxQuality) : '1',
      goldCap: Number.isSafeInteger(Number(base.autoSell?.goldCap)) && Number(base.autoSell.goldCap) >= 0 ? Number(base.autoSell.goldCap) : 0,
      protectCore: base.autoSell?.protectCore !== false,
    },
    bot24h: base.bot24h === true,
    bot24hConfig: {
      minBid: Number.isSafeInteger(Number(base.bot24hConfig?.minBid)) && Number(base.bot24hConfig.minBid) >= 1 ? Number(base.bot24hConfig.minBid) : 1,
      maxBid: Number.isSafeInteger(Number(base.bot24hConfig?.maxBid)) && Number(base.bot24hConfig.maxBid) >= 1 ? Number(base.bot24hConfig.maxBid) : 5000,
      goldReserve: Number.isSafeInteger(Number(base.bot24hConfig?.goldReserve)) && Number(base.bot24hConfig.goldReserve) >= 0 ? Number(base.bot24hConfig.goldReserve) : 2000,
      sellScrolls: base.bot24hConfig?.sellScrolls !== false,
      claimGold: base.bot24hConfig?.claimGold === true,
      categories: Array.isArray(base.bot24hConfig?.categories) && base.bot24hConfig.categories.length ? base.bot24hConfig.categories : [8, 4, 5, 2, 3],
    },
    marketProfile: base.marketProfile === 'huggin' ? 'huggin' : '',
    foodSaleLimit: base.foodSaleLimit ?? 10,
    auction: {
      antoniusLucius: auctionSrc.antoniusLucius !== false,
      gaiusMarcellus: auctionSrc.gaiusMarcellus === true,
      usableFood: auctionSrc.usableFood !== false,
      usableLimit: Number.isInteger(Number(auctionSrc.usableLimit)) ? Number(auctionSrc.usableLimit) : 10,
      packageFoodLimit: Number.isInteger(Number(auctionSrc.packageFoodLimit)) ? Number(auctionSrc.packageFoodLimit) : 20,
      goldReserve: Number.isSafeInteger(Number(auctionSrc.goldReserve)) ? Number(auctionSrc.goldReserve) : 50000,
    },
    remoteControl: base.remoteControl === true,
    tabernaSync: base.tabernaSync === true,
    allianceChat: base.allianceChat === true,
  };
}

function normalizeExtConfig(input, catalog) {
  const normalized = normalizeBuildConfig(
    { ...input, tabernaSync: input?.tabernaSync === true, allianceChat: input?.allianceChat === true },
    catalog
  );
  normalized.tabernaSync = input?.tabernaSync === true;
  normalized.allianceChat = input?.allianceChat === true;
  return normalized;
}

function loadExtConfig(storage, key, fallbackConfig, catalog) {
  const baseInput = toInputConfig(fallbackConfig, catalog);
  try {
    const raw = storage?.getItem?.(key);
    if (!raw) return attachPreservedInput(normalizeExtConfig(baseInput, catalog), baseInput);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return attachPreservedInput(normalizeExtConfig(baseInput, catalog), baseInput);
    const merged = {
      ...baseInput,
      ...parsed,
      modules: { ...baseInput.modules, ...(parsed.modules || {}) },
      pvp: { ...baseInput.pvp, ...(parsed.pvp || {}) },
      auction: { ...baseInput.auction, ...(parsed.auction || {}) },
      forge: { ...baseInput.forge, ...(parsed.forge || {}) },
      guildStorage: { ...baseInput.guildStorage, ...(parsed.guildStorage || {}) },
      training: { ...baseInput.training, ...(parsed.training || {}) },
      autoSell: { ...baseInput.autoSell, ...(parsed.autoSell || {}) },
      bot24hConfig: { ...baseInput.bot24hConfig, ...(parsed.bot24hConfig || {}) },
      tabernaSync: typeof parsed.tabernaSync === 'boolean' ? parsed.tabernaSync : baseInput.tabernaSync === true,
      allianceChat: typeof parsed.allianceChat === 'boolean' ? parsed.allianceChat : baseInput.allianceChat === true,
    };
    return attachPreservedInput(normalizeExtConfig(merged, catalog), toInputConfig(merged, catalog));
  } catch {
    return attachPreservedInput(normalizeExtConfig(baseInput, catalog), baseInput);
  }
}

function mergeConfigPatch(currentConfig, patch, catalog) {
  const base = toInputConfig(currentConfig, catalog);
  const src = patch && typeof patch === 'object' ? patch : {};
  const merged = {
    ...base,
    ...src,
    modules: { ...base.modules, ...(src.modules && typeof src.modules === 'object' ? src.modules : {}) },
    pvp: { ...base.pvp, ...(src.pvp && typeof src.pvp === 'object' ? src.pvp : {}) },
    auction: { ...base.auction, ...(src.auction && typeof src.auction === 'object' ? src.auction : {}) },
    forge: { ...base.forge, ...(src.forge && typeof src.forge === 'object' ? src.forge : {}) },
    guildStorage: { ...base.guildStorage, ...(src.guildStorage && typeof src.guildStorage === 'object' ? src.guildStorage : {}) },
    training: { ...base.training, ...(src.training && typeof src.training === 'object' ? src.training : {}) },
    autoSell: { ...base.autoSell, ...(src.autoSell && typeof src.autoSell === 'object' ? src.autoSell : {}) },
    bot24hConfig: { ...base.bot24hConfig, ...(src.bot24hConfig && typeof src.bot24hConfig === 'object' ? src.bot24hConfig : {}) },
    tabernaSync: typeof src.tabernaSync === 'boolean' ? src.tabernaSync : base.tabernaSync === true,
    allianceChat: typeof src.allianceChat === 'boolean' ? src.allianceChat : base.allianceChat === true,
  };
  return merged;
}

function applyHotConfig(targetConfig, state, nextInput, catalog, storage, key, logFn) {
  const prevInput = toInputConfig(targetConfig, catalog);
  const next = normalizeExtConfig(nextInput, catalog);
  const savedInput = toInputConfig({
    ...next,
    expeditionAreaId: next.expedition?.area?.id || nextInput?.expeditionAreaId || prevInput.expeditionAreaId,
    expeditionEnemyId: next.expedition?.enemy?.id || nextInput?.expeditionEnemyId || prevInput.expeditionEnemyId,
    dungeonId: next.dungeon?.id || nextInput?.dungeonId || prevInput.dungeonId,
    dungeonLossLimit: next.dungeon?.lossLimit ?? nextInput?.dungeonLossLimit ?? prevInput.dungeonLossLimit,
    auction: next.auction || nextInput?.auction || prevInput.auction,
  }, catalog);
  attachPreservedInput(next, savedInput);
  const prevDungeonId = targetConfig.dungeon?.id || '';
  const nextDungeonId = next.dungeon?.id || '';
  const prevEnemyId = targetConfig.expedition?.enemy?.id || '';
  const nextEnemyId = next.expedition?.enemy?.id || '';

  if (state && typeof state === 'object') {
    if (!next.modules.expedition && state.pveTarget === 'expedition' && !state.pendingPve) {
      state.pveTarget = null;
    }
    if (!next.modules.dungeon && state.pveTarget === 'dungeon' && !state.pendingPve) {
      state.pveTarget = null;
    }
    if (prevEnemyId !== nextEnemyId && state.pveTarget === 'expedition' && !state.pendingPve) {
      state.pveTarget = null;
    }
    if (prevDungeonId !== nextDungeonId) {
      state.dungeonRouteRetryAt = 0;
      delete state.pveRouteGuard;
      state.dungeonCombatUnknown = false;
      state.dungeonReset = null;
      state.dungeonLosses = null;
      if (state.pveTarget === 'dungeon' && !state.pendingPve) state.pveTarget = null;
    }
    if (!next.modules.forge) {
      delete state.forgeRunsDone;
      state.forgeNextAt = 0;
    } else if (JSON.stringify(targetConfig.forge || null) !== JSON.stringify(next.forge || null)) {
      state.forgeRunsDone = 0;
      state.forgeNextAt = 0;
    }
    if (!next.modules.guildStorage) {
      delete state.mainStoreInvPending;
      state.guildStorageNextAt = 0;
    } else if (JSON.stringify(targetConfig.guildStorage || null) !== JSON.stringify(next.guildStorage || null)) {
      state.guildStorageNextAt = 0;
    }
    if (targetConfig.smeltingPriority !== next.smeltingPriority || targetConfig.smeltPurple !== next.smeltPurple || targetConfig.smeltOrange !== next.smeltOrange || targetConfig.smeltRed !== next.smeltRed || JSON.stringify(targetConfig.smeltPrefixes || []) !== JSON.stringify(next.smeltPrefixes || [])) {
      state.smeltNextAt = 0;
    }
    if (!next.modules.training) {
      state.trainingNextAt = 0;
      state.trainingRetryAt = 0;
      delete state.trainingNeedGold;
    } else if (JSON.stringify(targetConfig.training || null) !== JSON.stringify(next.training || null)) {
      state.trainingNextAt = 0;
      state.trainingRetryAt = 0;
    }
    if (!next.modules.autoSell || JSON.stringify(targetConfig.autoSell || null) !== JSON.stringify(next.autoSell || null)) {
      state.autoSellNextAt = 0;
      state.autoSellRetryAt = 0;
    }
  }

  for (const prop of Object.keys(targetConfig)) {
    if (!Object.hasOwn(next, prop)) delete targetConfig[prop];
  }
  Object.assign(targetConfig, next);
  attachPreservedInput(targetConfig, savedInput);

  if (storage && key) {
    storage.setItem(key, JSON.stringify(savedInput));
  }
  if (typeof logFn === 'function') {
    logFn('Configuración actualizada desde el Dashboard.');
  }
  return next;
}
