export const ALLIANCE_NAME = 'OLD_SCHOOL [TOXIC]';

// Lista vigente de miembros de OLD_SCHOOL [TOXIC] (s64-es).
export const ALLIANCE_MEMBERS = Object.freeze([
  'Princesa_Lia',
  'Axel',
  'Hollow',
  'ARQUISTOTELES',
  'theraptor',
  'Saul:)',
  'Kletius',
  'Spartaco',
  'PrefectZeno',
  'HuginNRR',
  'HarryPotter',
  'CassianVesper',
  'CassiusFerox',
  'Aluckards',
  'URUGUAY',
  'NockzUno',
  'Leo8005',
  'PrefectVarus',
  'Negro_Sabalero',
  'Trece',
  'Chess',
  'pitttus',
  'MilesAquilae',
  'x_Yog-Sothoth_x',
  'ERIS',
  'Sstyson',
  'Shub-Niggurath',
  'BellatorOnca',
  'CurioUmbrius',
  'CarrazeraFan',
  'PrefectAcilius',
  'FanCarrazera',
]);

const MEMBER_MAP = new Map(
  ALLIANCE_MEMBERS.map(name => [name.normalize('NFKC').trim().toLocaleLowerCase('es'), name])
);

export function canonicalAllianceMember(name) {
  const key = String(name || '').normalize('NFKC').trim().toLocaleLowerCase('es');
  return key ? (MEMBER_MAP.get(key) || null) : null;
}

export function isAllianceMember(name) {
  return canonicalAllianceMember(name) !== null;
}
