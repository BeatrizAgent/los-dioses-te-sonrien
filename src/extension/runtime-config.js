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

function toInputConfig(cfg, catalog) {
  const base = cfg || {};
  const fallbackRegion = base.campaignRegion || catalog?.scope?.regions?.[0] || 'África';
  const fallbackExp = catalog?.expeditions?.find(a => a.region === fallbackRegion) || catalog?.expeditions?.[0];
  const fallbackDung = catalog?.dungeons?.find(d => d.region === fallbackRegion) || catalog?.dungeons?.[0];
  return {
    playerLevel: Number.isInteger(Number(base.playerLevel)) ? Number(base.playerLevel) : 20,
    campaignRegion: fallbackRegion,
    modules: Object.fromEntries(MODULE_KEYS.map(key => [key, base.modules?.[key] === true])),
    pvp: {
      arena: base.pvp?.arena !== false,
      turma: base.pvp?.turma !== false,
      blacklistOnly: base.pvp?.blacklistOnly === true,
    },
    expeditionAreaId: base.expedition?.area?.id || base.expeditionAreaId || fallbackExp?.id || 'af-voodoo-temple',
    expeditionEnemyId: base.expedition?.enemy?.id || base.expeditionEnemyId || fallbackExp?.enemies?.[0]?.id || 'af-voodoo-temple-cobra',
    dungeonId: base.dungeon?.id || base.dungeonId || fallbackDung?.id || 'dungeon-temple-perdition',
    dungeonLossLimit: Number.isInteger(Number(base.dungeon?.lossLimit)) ? Number(base.dungeon.lossLimit) : (Number.isInteger(Number(base.dungeonLossLimit)) ? Number(base.dungeonLossLimit) : 3),
    smeltingPriority: ['crystal', 'stamina', 'green-blue', 'scrolls'].includes(base.smeltingPriority) ? base.smeltingPriority : 'crystal',
    smeltFirst: base.smeltFirst === true,
    bot24h: base.bot24h === true,
    bot24hConfig: {
      minBid: Number.isSafeInteger(Number(base.bot24hConfig?.minBid)) && Number(base.bot24hConfig.minBid) >= 1 ? Number(base.bot24hConfig.minBid) : 1,
      maxBid: Number.isSafeInteger(Number(base.bot24hConfig?.maxBid)) && Number(base.bot24hConfig.maxBid) >= 1 ? Number(base.bot24hConfig.maxBid) : 5000,
      goldReserve: Number.isSafeInteger(Number(base.bot24hConfig?.goldReserve)) && Number(base.bot24hConfig.goldReserve) >= 0 ? Number(base.bot24hConfig.goldReserve) : 2000,
      sellScrolls: base.bot24hConfig?.sellScrolls !== false,
      claimGold: base.bot24hConfig?.claimGold !== false,
      categories: Array.isArray(base.bot24hConfig?.categories) && base.bot24hConfig.categories.length ? base.bot24hConfig.categories : [8, 4, 5, 2, 3],
    },
    marketProfile: base.marketProfile === 'huggin' ? 'huggin' : '',
    foodSaleLimit: base.foodSaleLimit ?? 10,
    auction: {
      antoniusLucius: base.auction?.antoniusLucius !== false,
      usableFood: base.auction?.usableFood !== false,
      usableLimit: Number.isInteger(Number(base.auction?.usableLimit)) ? Number(base.auction.usableLimit) : 10,
      packageFoodLimit: Number.isInteger(Number(base.auction?.packageFoodLimit)) ? Number(base.auction.packageFoodLimit) : 20,
      goldReserve: Number.isSafeInteger(Number(base.auction?.goldReserve)) ? Number(base.auction.goldReserve) : 50000,
    },
    remoteControl: base.remoteControl === true,
    tabernaSync: false,
    allianceChat: false,
  };
}

function normalizeExtConfig(input, catalog) {
  const normalized = normalizeBuildConfig(
    { ...input, tabernaSync: false, allianceChat: false },
    catalog
  );
  normalized.tabernaSync = false;
  normalized.allianceChat = false;
  return normalized;
}

function loadExtConfig(storage, key, fallbackConfig, catalog) {
  const baseInput = toInputConfig(fallbackConfig, catalog);
  try {
    const raw = storage?.getItem?.(key);
    if (!raw) return normalizeExtConfig(baseInput, catalog);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return normalizeExtConfig(baseInput, catalog);
    const merged = {
      ...baseInput,
      ...parsed,
      modules: { ...baseInput.modules, ...(parsed.modules || {}) },
      pvp: { ...baseInput.pvp, ...(parsed.pvp || {}) },
      auction: { ...baseInput.auction, ...(parsed.auction || {}) },
      bot24hConfig: { ...baseInput.bot24hConfig, ...(parsed.bot24hConfig || {}) },
      tabernaSync: false,
      allianceChat: false,
    };
    return normalizeExtConfig(merged, catalog);
  } catch {
    return normalizeExtConfig(baseInput, catalog);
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
    bot24hConfig: { ...base.bot24hConfig, ...(src.bot24hConfig && typeof src.bot24hConfig === 'object' ? src.bot24hConfig : {}) },
    tabernaSync: false,
    allianceChat: false,
  };
  return merged;
}

function applyHotConfig(targetConfig, state, nextInput, catalog, storage, key, logFn) {
  const next = normalizeExtConfig(nextInput, catalog);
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
      if (state.pveTarget === 'dungeon' && !state.pendingPve) state.pveTarget = null;
    }
  }

  for (const prop of Object.keys(targetConfig)) {
    if (!Object.hasOwn(next, prop)) delete targetConfig[prop];
  }
  Object.assign(targetConfig, next);

  if (storage && key) {
    storage.setItem(key, JSON.stringify(toInputConfig(next, catalog)));
  }
  if (typeof logFn === 'function') {
    logFn('Configuración actualizada desde el Dashboard.');
  }
  return next;
}
