import { configToSearch } from './install-link.mjs';
import catalog from '../data/catalog.json';
import { fragments } from './userscript-fragments.js';
import { buildUserscript, DEFAULT_CONFIG, eligibleDungeons, eligibleExpeditions, normalizeBuildConfig } from './build-config.mjs';

const moduleKeys = ['arenaCircus', 'missions', 'healing', 'foodMarket', 'foodSale', 'expedition', 'dungeon', 'guildGold', 'smelting', 'repair', 'auction', 'training', 'autoSell'];
let currentObjectUrl = '';

function option(select, value, label) {
  const item = document.createElement('option');
  item.value = value;
  item.textContent = label;
  select.append(item);
}

export function initializeGenerator() {
  const form = document.querySelector('#bot-form');
  if (!form) return;
  const level = document.querySelector('#player-level');
  const regionSelect = document.querySelector('#campaign-region');
  const expeditionToggle = document.querySelector('#module-expedition');
  const dungeonToggle = document.querySelector('#module-dungeon');
  const areaSelect = document.querySelector('#expedition-area');
  const enemySelect = document.querySelector('#expedition-enemy');
  const dungeonSelect = document.querySelector('#dungeon-select');
  const dungeonLossLimit = document.querySelector('#dungeon-loss-limit');
  const result = document.querySelector('#generation-result');
  const error = document.querySelector('#form-error');
  const download = document.querySelector('#download-link');
  const preview = document.querySelector('#script-preview');
  const previewDetails = document.querySelector('#script-preview-details');
  const installBlock = document.querySelector('#install-url-block');
  const installUrl = document.querySelector('#install-url');
  const copyButton = document.querySelector('#copy-install-url');
  const copyStatus = document.querySelector('#copy-status');
  let generatedScript = '';
  previewDetails.addEventListener('toggle', () => { preview.textContent = previewDetails.open ? generatedScript : ''; });
  copyButton?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(installUrl.value); copyStatus.textContent = 'Enlace copiado.'; }
    catch { installUrl.focus(); installUrl.select(); copyStatus.textContent = 'Selecciona y copia el enlace.'; }
  });

  for (const region of catalog.scope.regions) option(regionSelect, region, region);
  regionSelect.value = DEFAULT_CONFIG.campaignRegion;

  function refreshCatalog() {
    const playerLevel = Number(level.value);
    error.hidden = true;
    result.hidden = true;
    const region = regionSelect.value;
    const areas = Number.isInteger(playerLevel)
      ? eligibleExpeditions(catalog, playerLevel, region)
      : [];
    const previousArea = areaSelect.value;
    areaSelect.replaceChildren();
    for (const area of areas) option(areaSelect, area.id, `${area.region} · ${area.name} · acceso ${area.entryLevel}`);
    if (areas.some(area => area.id === previousArea)) areaSelect.value = previousArea;

    const area = areas.find(item => item.id === areaSelect.value) || areas[0];
    if (area && areaSelect.value !== area.id) areaSelect.value = area.id;
    const enemies = area?.enemies || [];
    const previousEnemy = enemySelect.value;
    enemySelect.replaceChildren();
    for (const enemy of enemies) option(enemySelect, enemy.id, `${enemy.position} · ${enemy.name}${enemy.boss ? ' · jefe' : ''} · ${enemy.levelMin}–${enemy.levelMax}`);
    if (enemies.some(enemy => enemy.id === previousEnemy)) enemySelect.value = previousEnemy;
    const enemy = enemies.find(item => item.id === enemySelect.value) || enemies[0];
    if (enemy && enemySelect.value !== enemy.id) enemySelect.value = enemy.id;
    const gallery = document.querySelector('#expedition-gallery');
    if (gallery) {
      gallery.replaceChildren();
      for (const item of enemies) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'monster-card' + (enemy?.id === item.id ? ' selected' : '');
        card.setAttribute('role', 'radio');
        card.setAttribute('aria-checked', String(enemy?.id === item.id));
        const thumb = document.createElement('span');
        thumb.className = 'monster-thumb';
        if (item.image) {
          const img = document.createElement('img');
          img.src = `./${item.image}`;
          img.alt = item.name;
          img.loading = 'lazy';
          thumb.append(img);
        }
        const pos = document.createElement('span');
        pos.className = 'monster-pos';
        pos.textContent = `#${item.position}`;
        thumb.append(pos);
        if (item.boss) {
          const bossTag = document.createElement('span');
          bossTag.className = 'monster-boss';
          bossTag.textContent = 'Jefe';
          thumb.append(bossTag);
        }
        const title = document.createElement('b');
        title.textContent = item.name;
        const meta = document.createElement('small');
        meta.textContent = `Nv ${item.levelMin}–${item.levelMax}`;
        card.append(thumb, title, meta);
        card.addEventListener('click', () => {
          enemySelect.value = item.id;
          refreshCatalog();
        });
        gallery.append(card);
      }
    }
    document.querySelector('#expedition-note').textContent = enemy
      ? `Personaje declarado nivel ${playerLevel}. Acceso a ${area.name}: ${area.entryLevel}. ${enemy.name}: aparece entre nivel ${enemy.levelMin} y ${enemy.levelMax}${enemy.boss ? ' · jefe' : ''}.`
      : 'No hay una zona desbloqueada para ese nivel.';

    const dungeons = Number.isInteger(playerLevel)
      ? eligibleDungeons(catalog, playerLevel, region)
      : [];
    const previousDungeon = dungeonSelect.value;
    dungeonSelect.replaceChildren();
    for (const dungeon of dungeons) {
      const parent = catalog.expeditions.find(item => item.id === dungeon.areaId);
      const difficulty = dungeon.difficulty === 'advanced' ? 'avanzada' : 'normal';
      option(dungeonSelect, dungeon.id, `${dungeon.region} · acceso ${dungeon.entryLevel} · ${dungeon.name} · ${difficulty} · jefe ${dungeon.boss} (${dungeon.levelMin}–${dungeon.levelMax})`);
      dungeonSelect.lastElementChild.dataset.area = parent?.name || '';
    }
    if (dungeons.some(dungeon => dungeon.id === previousDungeon)) dungeonSelect.value = previousDungeon;
    const dungeon = dungeons.find(item => item.id === dungeonSelect.value) || dungeons[0];
    if (dungeon && dungeonSelect.value !== dungeon.id) dungeonSelect.value = dungeon.id;
    const parent = dungeon && catalog.expeditions.find(item => item.id === dungeon.areaId);
    const dungeonGallery = document.querySelector('#dungeon-gallery');
    if (dungeonGallery) {
      dungeonGallery.replaceChildren();
      for (const item of dungeons) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'dungeon-card' + (dungeon?.id === item.id ? ' selected' : '');
        card.setAttribute('role', 'radio');
        card.setAttribute('aria-checked', String(dungeon?.id === item.id));
        if (item.image) {
          const img = document.createElement('img');
          img.src = `./${item.image}?v=2`;
          img.alt = item.boss;
          img.loading = 'lazy';
          card.append(img);
        }
        const pill = document.createElement('span');
        pill.className = 'diff-pill ' + (item.difficulty === 'advanced' ? 'advanced' : 'normal');
        pill.textContent = item.difficulty === 'advanced' ? 'Avanzado' : 'Normal';
        const title = document.createElement('b');
        title.textContent = item.boss;
        const meta = document.createElement('small');
        meta.textContent = `${item.name} · Nv ${item.entryLevel}+`;
        card.append(pill, title, meta);
        card.addEventListener('click', () => {
          dungeonSelect.value = item.id;
          refreshCatalog();
        });
        dungeonGallery.append(card);
      }
    }
    const dungeonPreview = document.querySelector('#dungeon-preview');
    if (dungeonPreview) {
      if (dungeon?.image) {
        dungeonPreview.hidden = false;
        const img = document.querySelector('#dungeon-preview-img');
        img.src = `./${dungeon.image}?v=2`;
        img.alt = dungeon.boss;
        const diffEl = document.querySelector('#dungeon-preview-diff');
        if (diffEl) {
          diffEl.className = 'diff-pill ' + (dungeon.difficulty === 'advanced' ? 'advanced' : 'normal');
          diffEl.textContent = dungeon.difficulty === 'advanced' ? 'Modo Avanzado' : 'Modo Normal';
        }
        document.querySelector('#dungeon-preview-boss').textContent = `Jefe: ${dungeon.boss}`;
        document.querySelector('#dungeon-preview-meta').textContent = `${dungeon.name} (${parent?.name || dungeon.region}) · Acceso nv ${dungeon.entryLevel} · Enemigos nv ${dungeon.levelMin}–${dungeon.levelMax}`;
      } else {
        dungeonPreview.hidden = true;
      }
    }
    document.querySelector('#dungeon-note').textContent = dungeon
      ? `${parent?.name || dungeon.region} · ${dungeon.difficulty === 'advanced' ? 'modo avanzado' : 'modo normal'} · nivel de acceso ${dungeon.entryLevel}. El jefe ${dungeon.boss} aparece en nivel ${dungeon.levelMin}–${dungeon.levelMax}.`
      : 'No hay una mazmorra disponible para ese nivel.';
  }

  function updateModuleControls() {
    const bot24hOn = document.querySelector('#bot24h-mode')?.checked === true;
    const expOn = !bot24hOn && expeditionToggle.checked;
    const dungeonOn = !bot24hOn && dungeonToggle.checked;
    document.querySelector('#campaign-region-fields').hidden = !(expOn || dungeonOn);
    document.querySelector('#expedition-fields').hidden = !expOn;
    document.querySelector('#dungeon-fields').hidden = !dungeonOn;
    document.querySelector('#smelting-fields').hidden = bot24hOn || !form.querySelector('input[name=smelting]').checked;
    const auctionFields = document.querySelector('#auction-fields');
    if (auctionFields) auctionFields.hidden = bot24hOn || !form.querySelector('input[name=auction]').checked;
    const trainingFields = document.querySelector('#training-fields');
    if (trainingFields) trainingFields.hidden = bot24hOn || !form.querySelector('input[name=training]')?.checked;
    const autoSellFields = document.querySelector('#auto-sell-fields');
    if (autoSellFields) autoSellFields.hidden = bot24hOn || !form.querySelector('input[name=autoSell]')?.checked;
    const bot24hFields = document.querySelector('#bot24h-fields');
    if (bot24hFields) {
      bot24hFields.hidden = !bot24hOn;
      for (const control of bot24hFields.querySelectorAll('input')) control.disabled = !bot24hOn;
    }
    document.querySelector('#expedition-fields').classList.toggle('inactive', !expOn);
    document.querySelector('#dungeon-fields').classList.toggle('inactive', !dungeonOn);
    document.querySelector('#expedition-status').textContent = expOn ? 'ACTIVA' : 'APAGADA';
    document.querySelector('#dungeon-status').textContent = dungeonOn ? 'ACTIVA' : 'APAGADA';
    document.querySelector('#expedition-status').classList.toggle('on', expOn);
    document.querySelector('#dungeon-status').classList.toggle('on', dungeonOn);
    for (const control of [areaSelect, enemySelect]) control.disabled = !expOn;
    dungeonSelect.disabled = !dungeonOn;
    dungeonLossLimit.disabled = !dungeonOn;
  }

  level.addEventListener('input', refreshCatalog);
  level.addEventListener('change', refreshCatalog);
  regionSelect.addEventListener('change', refreshCatalog);
  areaSelect.addEventListener('change', refreshCatalog);
  enemySelect.addEventListener('change', refreshCatalog);
  dungeonSelect.addEventListener('change', refreshCatalog);
  document.querySelector('#market-profile-huggin')?.addEventListener('change', () => { result.hidden = true; error.hidden = true; });
  document.querySelector('#taberna-sync')?.addEventListener('change', () => { result.hidden = true; error.hidden = true; });
  document.querySelector('#alliance-chat')?.addEventListener('change', () => { result.hidden = true; error.hidden = true; });
  document.querySelector('#remote-control')?.addEventListener('change', () => { result.hidden = true; error.hidden = true; });
  dungeonLossLimit.addEventListener('input', () => { result.hidden = true; error.hidden = true; });
  document.querySelector('#smelting-priority')?.addEventListener('change', () => { result.hidden = true; error.hidden = true; });
  document.querySelector('#smelt-first')?.addEventListener('change', () => { result.hidden = true; error.hidden = true; });
  document.querySelector('#pvp-blacklist-only')?.addEventListener('change', () => { result.hidden = true; error.hidden = true; });
  expeditionToggle.addEventListener('change', updateModuleControls);
  dungeonToggle.addEventListener('change', updateModuleControls);
  form.querySelector('input[name=smelting]')?.addEventListener('change', updateModuleControls);
  form.querySelector('input[name=auction]')?.addEventListener('change', updateModuleControls);
  form.querySelector('input[name=training]')?.addEventListener('change', updateModuleControls);
  form.querySelector('input[name=autoSell]')?.addEventListener('change', updateModuleControls);
  document.querySelector('#bot24h-mode')?.addEventListener('change', () => { error.hidden = true; result.hidden = true; updateModuleControls(); });
  for (const id of ['#auction-antonius','#auction-food','#auction-reserve','#training-priority','#training-gold-reserve','#training-target-base','#training-first','#training-sell-scrolls','#auto-sell-categories','#auto-sell-quality','#auto-sell-gold-cap','#auto-sell-protect-core','#bot24h-min-bid','#bot24h-max-bid','#bot24h-gold-reserve','#bot24h-sell-scrolls','#bot24h-claim-gold']) {
    document.querySelector(id)?.addEventListener('change', () => { result.hidden = true; error.hidden = true; });
  }
  for (const key of moduleKeys) {
    const checkbox = form.querySelector(`input[name="${key}"]`);
    checkbox?.addEventListener('change', () => {
      error.hidden = true;
      result.hidden = true;
    });
  }
  for (const name of ['pvpArena','pvpTurma']) form.querySelector(`input[name="${name}"]`)?.addEventListener('change', () => { error.hidden = true; result.hidden = true; });
  refreshCatalog();
  updateModuleControls();

  form.addEventListener('submit', event => {
    event.preventDefault();
    error.hidden = true;
    try {
      const bot24h = document.querySelector('#bot24h-mode')?.checked === true;
      const pvp = bot24h
        ? { arena: false, turma: false, blacklistOnly: false }
        : {arena:form.querySelector('input[name="pvpArena"]')?.checked === true,turma:form.querySelector('input[name="pvpTurma"]')?.checked === true,blacklistOnly:false};
      const disabledInMobile = new Set(['guildGold', 'foodMarket', 'foodSale', 'repair']);
      const modules = bot24h
        ? Object.fromEntries(moduleKeys.map(key => [key, key === 'smelting' || key === 'auction']))
        : Object.fromEntries(moduleKeys.map(key => [key, disabledInMobile.has(key) ? false : key === 'arenaCircus' ? (pvp.arena || pvp.turma) : Boolean(form.querySelector(`input[name="${key}"]`)?.checked)]));
      const input = {
        tabernaSync: false,
        allianceChat: false,
        remoteControl: false,
        marketProfile: '',
        playerLevel: level.value,
        campaignRegion: regionSelect.value,
        modules,
        pvp,
        expeditionAreaId: areaSelect.value,
        expeditionEnemyId: enemySelect.value,
        dungeonId: dungeonSelect.value,
        dungeonLossLimit: dungeonLossLimit.value,
        smeltingPriority: bot24h ? 'scrolls' : document.querySelector('#smelting-priority').value,
        smeltFirst: bot24h || document.querySelector('#smelt-first')?.checked === true,
        bot24h,
        bot24hConfig: bot24h ? {
          minBid: Number(document.querySelector('#bot24h-min-bid')?.value || 1),
          maxBid: Number(document.querySelector('#bot24h-max-bid')?.value || 5000),
          goldReserve: Number(document.querySelector('#bot24h-gold-reserve')?.value ?? 2000),
          sellScrolls: document.querySelector('#bot24h-sell-scrolls')?.checked !== false,
          claimGold: document.querySelector('#bot24h-claim-gold')?.checked === true,
          categories: [8, 4, 5, 2, 3],
        } : undefined,
        auction: !bot24h && modules.auction ? {
          antoniusLucius: document.querySelector('#auction-antonius')?.checked !== false,
          gaiusMarcellus: document.querySelector('#auction-gaius')?.checked === true,
          usableFood: document.querySelector('#auction-food')?.checked !== false,
          goldReserve: Number(document.querySelector('#auction-reserve')?.value || 50000),
          packageFoodLimit: Number(document.querySelector('#auction-package-food-limit')?.value ?? 20),
        } : undefined,
        training: !bot24h && modules.training ? {
          priority: document.querySelector('#training-priority')?.value || 'cheapest',
          goldReserve: Number(document.querySelector('#training-gold-reserve')?.value ?? 2000),
          targetBase: Number(document.querySelector('#training-target-base')?.value ?? 0),
          trainFirst: document.querySelector('#training-first')?.checked === true,
          sellScrolls: document.querySelector('#training-sell-scrolls')?.checked !== false,
        } : undefined,
        autoSell: !bot24h && modules.autoSell ? {
          categories: String(document.querySelector('#auto-sell-categories')?.value || '20,6,9').split(',').map(Number).filter(Boolean),
          maxQuality: document.querySelector('#auto-sell-quality')?.value || '1',
          goldCap: Number(document.querySelector('#auto-sell-gold-cap')?.value ?? 0),
          protectCore: document.querySelector('#auto-sell-protect-core')?.checked !== false,
        } : undefined,
      };
      const config = normalizeBuildConfig(input, catalog);
      const userscript = buildUserscript(config, fragments);
      const blob = new Blob([userscript], { type: 'text/javascript;charset=utf-8' });
      if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
      currentObjectUrl = URL.createObjectURL(blob);
      download.href = currentObjectUrl;
      generatedScript = userscript;
      preview.textContent = previewDetails.open ? generatedScript : '';
      document.querySelector('#result-title').textContent = 'Userscript generado';
      const enabled = Object.values(config.modules).filter(Boolean).length;
      const pveRegion = config.modules.expedition || config.modules.dungeon ? ` · región PvE ${config.campaignRegion}` : '';
      const modeDetail = config.bot24h ? 'Modo farmeador de pergaminos (Bot 24h)' : `${enabled} módulo(s) activo(s)`;
      document.querySelector('#result-detail').textContent = `${modeDetail} · nivel declarado ${config.playerLevel}${pveRegion} · ${Math.ceil(userscript.length / 1024)} KB`;
      const installOrigin = import.meta.env.PUBLIC_INSTALL_ORIGIN;
      installBlock.hidden = !installOrigin;
      if (installOrigin) {
        const url = new URL('/los-dioses-te-sonrien.user.js', installOrigin === 'same-origin' ? window.location.origin : installOrigin);
        url.search = configToSearch(input).toString();
        installUrl.value = url.toString();
        document.querySelector('#open-install-url').href = url.toString();
        copyStatus.textContent = '';
      }
      result.hidden = false;
      result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : 'No se pudo generar la configuración.';
      error.hidden = false;
      result.hidden = true;
    }
  });

  window.addEventListener('pagehide', () => {
    if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
  }, { once: true });
}
