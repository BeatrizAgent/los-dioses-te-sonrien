import { MODULE_KEYS } from './build-config.mjs';

export function configToSearch(input) {
  const params = new URLSearchParams({ v: '1', level: String(input.playerLevel), region: input.campaignRegion, modules: MODULE_KEYS.filter(key => input.modules[key]).join(',') });
  if (input.modules.arenaCircus && input.pvp) {
    params.set('pvp', [input.pvp.arena && 'arena',input.pvp.turma && 'turma'].filter(Boolean).join(','));
    if (input.pvp.blacklistOnly === true) params.set('blacklist', '1');
  }
  if (input.modules.expedition) { params.set('area', input.expeditionAreaId); params.set('enemy', input.expeditionEnemyId); }
  if (input.modules.dungeon) { params.set('dungeon', input.dungeonId); if (input.dungeonLossLimit != null) params.set('losses', String(input.dungeonLossLimit)); }
  if (input.allianceMember) params.set('member', input.allianceMember);
  if (input.marketProfile) params.set('marketProfile', input.marketProfile);
  if (input.tabernaSync === true) params.set('taberna', '1');
  if (input.allianceChat === true) params.set('allianceChat', '1');
  if (input.remoteControl === true) params.set('remoteControl', '1');
  if (input.modules.smelting) {
    params.set('smelting', input.smeltingPriority || 'crystal');
    if (input.smeltFirst === true) params.set('smeltFirst', '1');
  }
  if (input.modules.auction && input.auction) {
    params.set('auction', [input.auction.antoniusLucius !== false && 'antonius', input.auction.gaiusMarcellus === true && 'gaius', input.auction.usableFood !== false && 'food'].filter(Boolean).join(','));
    if (input.auction.goldReserve != null) params.set('auctionReserve', String(input.auction.goldReserve));
    if (input.auction.packageFoodLimit != null) params.set('auctionFoodCap', String(input.auction.packageFoodLimit));
  }
  return params;
}

export function searchToConfig(params) {
  if (params.get('v') !== '1') throw new TypeError('Versión de enlace no reconocida.');
  const keys = (params.get('modules') || '').split(',').filter(Boolean);
  const pvpKeys = params.has('pvp') ? params.get('pvp').split(',').filter(Boolean) : ['arena','turma'];
  if ((params.has('pvp') && (!pvpKeys.length || !keys.includes('arenaCircus'))) || pvpKeys.some(key=>!['arena','turma'].includes(key)) || new Set(pvpKeys).size!==pvpKeys.length) throw new TypeError('Selección PvP no válida.');
  if (keys.some(key => !MODULE_KEYS.includes(key)) || new Set(keys).size !== keys.length) throw new TypeError('Módulos no válidos.');
  if (params.has('taberna') && params.get('taberna') !== '1') throw new TypeError('Selección de taberna no válida.');
  if (params.has('allianceChat') && params.get('allianceChat') !== '1') throw new TypeError('Selección de chat de alianza no válida.');
  if (params.has('remoteControl') && params.get('remoteControl') !== '1') throw new TypeError('Selección de control remoto no válida.');
  if (params.has('blacklist') && params.get('blacklist') !== '1') throw new TypeError('Selección de lista negra no válida.');
  if (params.has('smeltFirst') && params.get('smeltFirst') !== '1') throw new TypeError('Selección de prioridad de fundición no válida.');
  const auctionKeys = params.has('auction') ? params.get('auction').split(',').filter(Boolean) : ['antonius','food'];
  if (params.has('auction') && (!auctionKeys.length || !keys.includes('auction') || auctionKeys.some(k => !['antonius','gaius','food'].includes(k)))) throw new TypeError('Selección de subasta no válida.');
  const auction = keys.includes('auction') ? { antoniusLucius: auctionKeys.includes('antonius'), gaiusMarcellus: auctionKeys.includes('gaius'), usableFood: auctionKeys.includes('food'), goldReserve: params.has('auctionReserve') ? Number(params.get('auctionReserve')) : 50000, packageFoodLimit: params.has('auctionFoodCap') ? Number(params.get('auctionFoodCap')) : 20 } : undefined;
  return { allianceMember: params.get('member') || '', tabernaSync: params.get('taberna') === '1', allianceChat: params.get('allianceChat') === '1', remoteControl: params.get('remoteControl') === '1', marketProfile: params.get('marketProfile') || '', playerLevel: params.get('level'), campaignRegion: params.get('region'), modules: Object.fromEntries(MODULE_KEYS.map(key => [key, keys.includes(key)])), pvp:{arena:pvpKeys.includes('arena'),turma:pvpKeys.includes('turma'),...(params.has('blacklist')?{blacklistOnly:params.get('blacklist')==='1'}:{})}, expeditionAreaId: params.get('area'), expeditionEnemyId: params.get('enemy'), dungeonId: params.get('dungeon'), dungeonLossLimit: params.has('losses') ? params.get('losses') : undefined, smeltingPriority: params.get('smelting') || 'crystal', ...(params.has('smeltFirst')?{smeltFirst:params.get('smeltFirst')==='1'}:{}), auction };
}
