  function liveRivals() {
    if (mod !== 'arena' || !(sub === 'grouparena' || (sub === 'serverArena' && ['2','3'].includes(params.get('aType'))))) return [];
    const mode = sub === 'grouparena' ? 'turma' : params.get('aType') === '2' ? 'arena-provinciarum' : 'turma-provinciarum';
    const level = Number((document.querySelector('#header_values_level')?.textContent || '').replace(/\D/g,''));
    const table = [...document.querySelectorAll('#content table')].find(t => /Nombre\s+Nivel/.test(t.innerText));
    if (!table) return [];
    return [...table.rows].slice(1).map(row => {const cells=[...row.cells]; return {name:cells[0]?.innerText.trim(), rivalLevel:Number(cells[1]?.innerText.trim()),server:mode==='turma'?host.split('.')[0]:cells[2]?.innerText.trim(),mode,level};}).filter(r=>r.name && Number.isInteger(r.rivalLevel) && r.server);
  }
  let capturedRivalsSignature = null;
  function captureRivals() {
    const items = liveRivals();
    if (items.length) {
      const signature = JSON.stringify(items);
      if (signature !== capturedRivalsSignature || !state.rivalSnapshot) {
        state.rivalSnapshot = {at:Date.now(), items};
        capturedRivalsSignature = signature;
        save();
      }
    }
    return items;
  }
  function rivals() { const current=liveRivals(); return current.length ? current : (state.rivalSnapshot?.items || []); }
  const panel = document.createElement('aside');
  panel.id = 'axel-evento-panel';
  const root = panel.attachShadow({mode:'open'});
  root.innerHTML = `<style>${PANEL_STYLE}</style><div class="shell"><header class="head"><div class="top"><div><div class="eyebrow">Los Dioses Te Sonríen · bot</div><div class="title">Los Dioses Te Sonríen</div><div class="subtitle"></div></div><button class="min" aria-label="Minimizar panel">−</button></div></header><main class="body"><div class="status"><div class="statusline"><span class="dot"></span><span class="status-title"></span></div><p class="message"></p></div><div class="actions"><button class="btn primary toggle"></button><button class="btn go">Ir al Panteón ↗</button></div><nav class="nav" aria-label="Panel"><button class="tab active" data-tab="overview">Resumen</button><button class="tab" data-tab="rivals">Rivales</button><button class="tab" data-tab="stats">Estadísticas</button><button class="tab" data-tab="log">Actividad</button></nav><div class="content"></div><div class="footer">Sin rubíes ni reducción de tiempo · La victoria no está garantizada</div></main></div>`;
  document.body.append(panel);
  // Algunos controles del juego cancelan el clic táctil antes de que llegue al panel.
  // Activamos un toque breve una sola vez y descartamos su clic de compatibilidad.
  let touchStart=null, lastTouchClick=null;
  root.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || event.isPrimary === false) return;
    const button=event.target.closest('button');
    touchStart=button && !button.disabled ? {button,id:event.pointerId,x:event.clientX,y:event.clientY} : null;
  });
  root.addEventListener('pointercancel', () => { touchStart=null; });
  root.addEventListener('pointerup', event => {
    const start=touchStart; touchStart=null;
    if (!start || event.pointerType !== 'touch' || event.pointerId !== start.id || event.target.closest('button') !== start.button || Math.hypot(event.clientX-start.x,event.clientY-start.y)>12 || start.button.disabled) return;
    start.button.click(); lastTouchClick={button:start.button,at:Date.now()};
  });
  root.addEventListener('click', event => {
    if (event.isTrusted && lastTouchClick && Date.now()-lastTouchClick.at<800 && event.target.closest('button')===lastTouchClick.button) { lastTouchClick=null; event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  // Evita que los manejadores táctiles del juego procesen gestos hechos en el panel.
  for (const type of ['touchstart','touchmove','touchend','pointerdown','pointermove','pointerup','mousedown','mouseup','click']) {
    root.addEventListener(type, event => event.stopPropagation());
  }
  const $ = selector => root.querySelector(selector);
  if (BUILD_CONFIG.remoteControl === true) {
    const remoteApiBase = 'http://127.0.0.1:47631';
    const normAcc = encodeURIComponent(accountName.normalize('NFKC').trim().toLowerCase() || 'unknown');
    const remotePrefKey = 'gladibot.remoteControl.v1.' + host + '.' + normAcc;
    let remoteCfg = { enabled: true, botId: 'bot-2' };
    try {
      const saved = JSON.parse(localStorage.getItem(remotePrefKey) || 'null');
      if (saved && typeof saved.enabled === 'boolean') remoteCfg.enabled = saved.enabled;
      if (typeof saved?.botId === 'string' && /^bot-(?:[2-9]|1[0-7])$/.test(saved.botId)) remoteCfg.botId = saved.botId;
    } catch {}
    const saveRemoteCfg = () => { try { localStorage.setItem(remotePrefKey, JSON.stringify(remoteCfg)); } catch {} };
    window.__GLADIBOT_AUCTION_RESERVE__ = async ({ auctionId, mode }) => {
      if (!remoteCfg.enabled || !ownerActive || !verified() || captcha()) return null;
      try {
        const res = await fetch(`${remoteApiBase}/api/bot/auction-reserve`, {
          method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
          headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(5000),
          body: JSON.stringify({ botId: remoteCfg.botId, character: accountName, server: host.split('.')[0], auctionId, mode }),
        });
        return res.ok ? await res.json() : null;
      } catch { return null; }
    };

    const rcCard = document.createElement('div');
    rcCard.className = 'card';
    const rcRow = document.createElement('div');
    rcRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;';
    const rcLabel = document.createElement('label');
    rcLabel.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;cursor:pointer;';
    const rcCheck = document.createElement('input');
    rcCheck.type = 'checkbox';
    rcCheck.checked = remoteCfg.enabled;
    rcLabel.append(rcCheck, document.createTextNode('Control remoto local'));
    const rcSelect = document.createElement('select');
    rcSelect.setAttribute('aria-label', 'Perfil remoto');
    rcSelect.style.cssText = 'padding:4px 6px;border-radius:6px;background:#151b23;color:#ece6d9;border:1px solid #806c4d;font:inherit;font-size:12px;';
    for (const id of Array.from({ length: 16 }, (_, i) => 'bot-' + (i + 2))) {
      const opt = document.createElement('option'); opt.value = id; opt.textContent = id.toUpperCase();
      if (id === remoteCfg.botId) opt.selected = true;
      rcSelect.append(opt);
    }
    const rcStatus = document.createElement('p');
    rcStatus.className = 'small';
    rcStatus.textContent = remoteCfg.enabled ? 'Enlace activo con 127.0.0.1:47631 (' + remoteCfg.botId + ').' : 'Enlace remoto pausado.';
    rcRow.append(rcLabel, rcSelect);
    rcCard.append(rcRow, rcStatus);
    root.querySelector('.actions').after(rcCard);

    rcCheck.onchange = () => {
      remoteCfg.enabled = rcCheck.checked;
      saveRemoteCfg();
      rcStatus.textContent = remoteCfg.enabled ? 'Enlace activo con 127.0.0.1:47631 (' + remoteCfg.botId + ').' : 'Enlace remoto pausado.';
      if (remoteCfg.enabled) void sendRemoteHeartbeat();
    };
    rcSelect.onchange = () => {
      remoteCfg.botId = rcSelect.value;
      saveRemoteCfg();
      rcStatus.textContent = remoteCfg.enabled ? 'Enlace activo con 127.0.0.1:47631 (' + remoteCfg.botId + ').' : 'Enlace remoto pausado.';
      if (remoteCfg.enabled) void sendRemoteHeartbeat();
    };

    let remoteBusy = false;
    let remoteHeartbeatBusy = false;
    let lastSnapshotAt = 0;
    const KEY_SCROLL_MATCHERS = [
      ['Uróthiens', /ur[oó]thiens|ur[oó]zien/i],
      ['Táliths', /t[aá]liths?/i],
      ['Lucius', /\blucius\b/i],
      ['Gaius', /\bgaius\b/i],
      ['Antonius', /\bantonius\b/i],
      ['Sebastianus', /\bsebastianus\b/i],
      ['of Assassination', /assassination|asesinato/i],
      ['of Delicateness', /delicate(?:ness|cy)|delicadeza/i],
      ['of Elimination', /elimination|eliminaci[oó]n/i],
      ['of Malice', /malice|malicia/i],
      ['of Heaven', /\bheaven\b|\bcielo\b/i],
      ['of Hell', /\bhell\b|\binfierno\b/i],
      ['of Fire', /\bfire\b|\bfuego\b/i],
      ['of Earth', /\bearth\b|\btierra\b/i],
    ];
    function resolveCdnImg(raw) {
      if (!raw || typeof raw !== 'string') return '';
      const clean = raw.trim().replace(/^url\(["']?|["']?\)$/g, '');
      if (!clean || /^data:/i.test(clean)) return '';
      try {
        const u = new URL(clean, location.href);
        if (u.protocol === 'https:' && /\.(?:gfcontent\.com|gameforge\.com|gfsrv\.net)$/i.test(u.hostname)) return u.href;
      } catch {}
      return '';
    }
    function readElementVisual(el) {
      if (!el) return { img: '', bgPos: '', bgSize: '' };
      const nodes = [el, el.querySelector('img'), ...el.querySelectorAll('[style*="background"], .ui-draggable, div, span')].filter(Boolean);
      for (const node of nodes) {
        if (node.tagName === 'IMG' && node.src) {
          const img = resolveCdnImg(node.src);
          if (img) return { img, bgPos: '', bgSize: '' };
        }
        let bg = '', bgPos = '', bgSize = '';
        try {
          const cs = getComputedStyle(node);
          bg = cs.backgroundImage && cs.backgroundImage !== 'none' ? cs.backgroundImage : (node.style?.backgroundImage || '');
          bgPos = cs.backgroundPosition || node.style?.backgroundPosition || '';
          bgSize = cs.backgroundSize && cs.backgroundSize !== 'auto' ? cs.backgroundSize : (node.style?.backgroundSize || '');
        } catch {
          bg = node.style?.backgroundImage || '';
          bgPos = node.style?.backgroundPosition || '';
          bgSize = node.style?.backgroundSize || '';
        }
        const m = /url\(["']?([^"')]+)["']?\)/i.exec(bg || '');
        if (m) {
          const img = resolveCdnImg(m[1]);
          if (img) return { img, bgPos: bgPos && bgPos !== '0% 0%' && bgPos !== '0px 0px' ? bgPos.slice(0, 32) : '', bgSize: bgSize ? bgSize.slice(0, 32) : '' };
        }
      }
      return { img: '', bgPos: '', bgSize: '' };
    }
    function readItemQuality(el, tooltipRows) {
      const cls = el?.className || '';
      if (/\bitem-i-red\b/i.test(cls)) return '4';
      if (/\bitem-i-orange\b/i.test(cls)) return '3';
      if (/\bitem-i-purple\b/i.test(cls)) return '2';
      if (/\bitem-i-blue\b/i.test(cls)) return '1';
      if (/\bitem-i-green\b/i.test(cls)) return '0';
      if (/\bitem-i-white\b/i.test(cls)) return '-1';
      const dq = el?.getAttribute?.('data-quality');
      if (['-1', '0', '1', '2', '3', '4'].includes(String(dq))) return String(dq);
      const color = String(tooltipRows?.[0]?.[1] || el?.style?.color || '').toLowerCase();
      if (/red|#ff0000|#f87171/.test(color)) return '4';
      if (/orange|#ff6a00|#ff8000|#fb923c/.test(color)) return '3';
      if (/purple|#e303e0|#c084fc/.test(color)) return '2';
      if (/blue|#5159f7|#60a5fa/.test(color)) return '1';
      if (/lime|green|#00ff00|#4ade80/.test(color)) return '0';
      return '-1';
    }
    function readTooltipDetails(el) {
      let rows = null;
      try { rows = JSON.parse(el?.getAttribute?.('data-tooltip') || 'null')?.[0]; } catch {}
      const titleRow = Array.isArray(rows?.[0]) ? String(rows[0][0] || '') : '';
      const name = (titleRow || el?.getAttribute?.('title') || el?.dataset?.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      const stats = [];
      if (Array.isArray(rows)) {
        for (const row of rows.slice(1)) {
          // Los objetos refinados presentan [textos, colores]; el primer texto es el valor visible.
          const first = Array.isArray(row) ? row[0] : row;
          const text = Array.isArray(first) ? first[0] : first;
          const line = typeof text === 'string' ? text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';
          if (!line || /^(?:nivel|level|valor|value|vinculado al alma)\b/i.test(line)) continue;
          stats.push(line.slice(0, 64));
          if (stats.length >= 24) break;
        }
      }
      return { rows, name, stats };
    }
    function mapStorageTierCols(table) {
      const Q_TO_TIER = { '-1': 0, '0': 1, '1': 2, '2': 3, '3': 4, '4': 5 };
      const headerRow = table?.querySelector('tr');
      const headers = headerRow ? [...headerRow.cells || []] : [];
      const tierMap = new Map();
      let totalCol = -1;
      for (let i = 1; i < headers.length; i++) {
        const h = headers[i];
        const dq = h.getAttribute?.('data-quality');
        if (dq !== null && dq !== undefined && Object.prototype.hasOwnProperty.call(Q_TO_TIER, String(dq))) {
          tierMap.set(i, Q_TO_TIER[String(dq)]);
          continue;
        }
        const hint = [h.textContent, h.getAttribute('title'), h.getAttribute('data-tooltip'), h.className, h.getAttribute('style'), ...[...h.querySelectorAll('*')].map(n => [n.getAttribute('title'), n.getAttribute('data-tooltip'), n.className, n.getAttribute('style')].join(' '))].join(' ').toLowerCase();
        if (/\b(?:total|suma|sum)\b/.test(hint)) { totalCol = i; continue; }
        if (/\b(?:rojo|red)\b|#ff0000/.test(hint)) tierMap.set(i, 5);
        else if (/\b(?:naranja|orange)\b|#ff6a00|#ff8000/.test(hint)) tierMap.set(i, 4);
        else if (/\b(?:p[uú]rpura|morad[oa]|lila|purple)\b|#e303e0/.test(hint)) tierMap.set(i, 3);
        else if (/\b(?:azul|blue)\b|#5159f7/.test(hint)) tierMap.set(i, 2);
        else if (/\b(?:verde|green|lime)\b|#00ff00|#009e00|#00a000/.test(hint)) tierMap.set(i, 1);
        else if (/\b(?:normal|blanco|com[uú]n|white|standard|est[aá]ndar)\b/.test(hint)) tierMap.set(i, 0);
      }
      return { tierMap, totalCol };
    }
    function captureLocalPassiveTelemetry() {
      let changed = false;
      if (mod === 'packages' && params.get('f') === '7') {
        const foodEls = [...document.querySelectorAll('#packages .ui-draggable[data-tooltip][data-hash]')].filter(visible);
        state.packageFoodCount = { page: Number(params.get('page') || 1), count: foodEls.length, hasMore: !!visible(document.querySelector('.paging_right_step')), at: Date.now() };
        changed = true;
      }
      if (mod === 'packages') {
        const catFilter = params.get('f') || '';
        const qryFilter = params.get('qry') || '';
        const smeltCats = ['1', '2', '3', '4', '5', '6', '8', '9'];
        if (smeltCats.includes(catFilter) || (!catFilter && !qryFilter)) {
          const smeltEls = [...document.querySelectorAll('#packages .ui-draggable[data-basis][data-hash]')].filter(el => visible(el) && /^(1|2|3|4|5|6|8|9)-\d+$/.test(el.getAttribute('data-basis') || ''));
          const hasMore = !!visible(document.querySelector('.paging_right_step'));
          if (smeltCats.includes(catFilter)) {
            state.packageSmeltByCat = state.packageSmeltByCat && typeof state.packageSmeltByCat === 'object' ? state.packageSmeltByCat : {};
            state.packageSmeltByCat[catFilter] = { count: smeltEls.length, hasMore, at: Date.now() };
            if (!qryFilter && Number(params.get('page') || 1) === 1) {
              const eqEls = smeltEls.filter(el => el.hasAttribute('data-tooltip'));
              const prevPkg = state.packageEquipment && typeof state.packageEquipment === 'object' ? state.packageEquipment : {};
              const cats = prevPkg.categories && typeof prevPkg.categories === 'object' ? { ...prevPkg.categories } : {};
              cats[catFilter] = {
                at: Date.now(),
                items: eqEls.slice(0, 20).map(el => {
                  const tip = readTooltipDetails(el);
                  return {
                    name: tip.name,
                    basis: el.getAttribute('data-basis') || '',
                    hash: el.getAttribute('data-hash') || '',
                    level: Number(el.getAttribute('data-level')) || 0,
                    quality: readItemQuality(el, tip.rows),
                    stats: tip.stats.slice(0, 14),
                  };
                }),
              };
              state.packageEquipment = { categories: cats, at: Date.now() };
            }
          } else {
            state.packageSmeltAll = { count: smeltEls.length, hasMore, at: Date.now() };
          }
          changed = true;
        }
      }
      if (mod === 'packages' && !params.get('f') && !params.get('qry')) {
        const contentTxt = (document.querySelector('#content')?.innerText || document.querySelector('#content')?.textContent || '').replace(/\s+/g, ' ');
        const totalMatch = /valor de todos los paquetes\s*:?\s*([\d.,]+)/i.exec(contentTxt);
        const totalFromBanner = totalMatch && typeof parseGold === 'function' ? parseGold(totalMatch[1]) : null;
        if (Number.isFinite(totalFromBanner) && totalFromBanner >= 0) {
          state.packagesGold = { total: totalFromBanner, goldCount: null, page: Number(params.get('page') || 1), at: Date.now() };
          changed = true;
        } else {
          const items = [...document.querySelectorAll('#packages .packageItem')];
          if (items.length) {
            let total = 0, goldCount = 0;
            for (const item of items) {
              if (item.querySelector('.ui-draggable')) continue;
              const txt = (item.textContent || '').replace(/\s+/g, ' ').trim();
              const m = /([\d.,]+)\s*(?:oro|gold)?/i.exec(txt);
              const val = m && typeof parseGold === 'function' ? parseGold(m[1]) : null;
              if (Number.isFinite(val) && val > 0) { total += val; goldCount++; }
            }
            state.packagesGold = { total, goldCount, page: Number(params.get('page') || 1), at: Date.now() };
            changed = true;
          }
        }
      }
      if (mod === 'forge') {
        // El enlace general puede abrir la misma forja sin submod explícito.
        // Solo aceptar esa variante cuando los controles de receta están presentes.
        const onCraftForge = sub === 'forge' || (!sub && !!document.querySelector('#forge_nav') && !!document.querySelector('#basic0'));
        if (onCraftForge) {
          const slots = [...document.querySelectorAll('#forge_nav > div')];
          const active = slots.findIndex(slot => slot.classList.contains('tabActive'));
          const slot = slots[active];
          const slotStates = slots.map((s, index) => {
            const types = [['forge_closed','idle'],['forge_opened','opened'],['forge_crafting','crafting'],['forge_finished-succeeded','succeeded'],['forge_finished-failed','failed']].filter(([cls])=>s.classList.contains(cls));
            return types.length===1 ? {slot:index,status:types[0][1]} : null;
          });
          if (slots.length===6 && active>=0 && slotStates.every(Boolean)) {
            const itemText=String(document.querySelector('#forge_infobox')?.textContent||'').replace(/\s+/g,' ');
            const item=/Objeto seleccionado\s*:\s*(.*?)\s*Informaci[oó]n/i.exec(itemText)?.[1]?.trim()||'';
            const rawTimer=String(document.querySelector('#forge_time_remaining')?.textContent||'').trim();
            slotStates[active].item=item.slice(0,100);
            slotStates[active].remaining=/^\d{1,3}:\d{2}:\d{2}$/.test(rawTimer)?rawTimer:'';
            state.forgeSlotsObservation={slots:slotStates,active,at:Date.now()};changed=true;
          }
          const stage = slot?.classList.contains('forge_opened') ? 'resources' : slot?.classList.contains('forge_crafting') ? 'crafting' : (slot?.classList.contains('forge_finished-succeeded') || slot?.classList.contains('forge_finished-failed')) ? 'collect' : slot?.classList.contains('forge_closed') ? 'idle' : '';
          if (slots.length === 6 && active >= 0 && stage) {
            state.experimentalForgeTx = { stage, slot: active, outcome: slot.classList.contains('forge_finished-failed') ? 'failed' : null, observedAt: Date.now() };
            changed = true;
          }
        }
        const readKnownScrollOptions = selector => [...document.querySelectorAll(selector)].filter(o => String(o.value || '').trim() !== '0').map(o => (o.getAttribute?.('data-name') || o.textContent || '').trim()).filter(t => t && !/^(?:-+|ninguno|seleccionar|choose)$/i.test(t));
        const pOpts = readKnownScrollOptions('select[name*="prefix" i] option, #prefix option');
        const sOpts = readKnownScrollOptions('select[name*="suffix" i] option, #suffix option');
        if (document.querySelector('select[name*="prefix" i], #prefix, select[name*="suffix" i], #suffix')) {
          state.knownScrolls = { prefixes: [...new Set(pOpts)].slice(0, 120), suffixes: [...new Set(sOpts)].slice(0, 120), at: Date.now() };
          changed = true;
        }
        if (onCraftForge) {
          const catalogueSelect = id => {
            const select = document.querySelector(id);
            if (!select?.options) return null;
            return [...select.options].filter(o => o.value && o.value !== '0').map(o => ({ value: String(o.value), name: (o.getAttribute('data-name') || o.textContent || '').replace(/\s+/g, ' ').trim(), disabled: Boolean(o.disabled) }));
          };
          const prefixes = catalogueSelect('#prefix0'), suffixes = catalogueSelect('#suffix0'), bases = catalogueSelect('#basic0');
          if (prefixes && suffixes && bases) {
            state.forgeCatalog = { prefixes, suffixes, bases, at: Date.now() };
            changed = true;
          }
          const base = document.querySelector('#basic0');
          const prefix = document.querySelector('#prefix0');
          const suffix = document.querySelector('#suffix0');
          const start = document.querySelector('#forge_start');
          if (base && prefix && suffix && start) {
            const selected = el => (el.selectedOptions?.[0]?.getAttribute?.('data-name') || el.selectedOptions?.[0]?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100);
            const info = selector => (document.querySelector(selector)?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120);
            const recipe = { base: selected(base), prefix: String(prefix.value) === '0' ? '' : selected(prefix), suffix: String(suffix.value) === '0' ? '' : selected(suffix) };
            // La respuesta AJAX puede corresponder a la selección anterior durante
            // varios segundos. No mezclar sus costes con la nueva receta.
            const normal = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
            const baseName = normal(recipe.base.replace(/^\s*\(\d+\s*lvl\)\s*/i, ''));
            const previewText = String(document.querySelector('#forge_infobox')?.textContent || '').replace(/\s+/g, ' ');
            const previewName = normal(/Objeto seleccionado\s*:\s*(.*?)\s*Informaci[oó]n/i.exec(previewText)?.[1]);
            const expectedNames = [[baseName, recipe.prefix, recipe.suffix], [recipe.prefix, baseName, recipe.suffix]].map(parts=>normal(parts.filter(Boolean).join(' ')));
            const matching = baseName && expectedNames.includes(previewName);
            if (matching) {
              state.forgePreview = { ...recipe, baseValue:String(base.value||'').slice(0,60), prefixValue:String(prefix.value||'').slice(0,60), suffixValue:String(suffix.value||'').slice(0,60), basis:String(base.selectedOptions?.[0]?.getAttribute?.('data-basis')||'').slice(0,30), chance: info('#forge_chance_of_success'), duration: info('#forge_duration'), canStart: visible(start) && !start.classList?.contains('disabled') && !start.hasAttribute?.('disabled'), resourceOptions: [...(document.querySelector('#resource-quality')?.options || [])].map(o => ({ value: String(o.value || ''), text: String(o.textContent || '').replace(/\s+/g, ' ').trim() })).filter(o => o.value !== ''), at: Date.now() };
              changed = true;
            }
          }
        }
        if (sub === 'storage') {
          const mats = [];
          const seenMats = new Set();
          const Q_TO_TIER = { '-1': 0, '0': 1, '1': 2, '2': 3, '3': 4, '4': 5 };
          const maxRaw = document.querySelector('#remove-resource-amount')?.getAttribute?.('data-max');
          if (maxRaw) {
            try {
              const maxMap = JSON.parse(maxRaw);
              const nameById = new Map();
              const clsById = new Map();
              for (const opt of document.querySelectorAll('#remove-resource-type option')) {
                const id = String(opt.value || '').trim();
                const label = (opt.textContent || '').replace(/\s+/g, ' ').trim();
                if (id && label) nameById.set(id, label);
                const imgCls = opt.dataset?.imageClass || opt.getAttribute?.('data-image-class') || '';
                if (id && imgCls) clsById.set(id, imgCls.split(/\s+/)[0]);
              }
              for (const [id, qObj] of Object.entries(maxMap || {})) {
                if (!qObj || typeof qObj !== 'object') continue;
                const tiers = [
                  Math.max(0, Math.round(Number(qObj['-1'] || 0))),
                  Math.max(0, Math.round(Number(qObj['0'] || 0))),
                  Math.max(0, Math.round(Number(qObj['1'] || 0))),
                  Math.max(0, Math.round(Number(qObj['2'] || 0))),
                  Math.max(0, Math.round(Number(qObj['3'] || 0))),
                  Math.max(0, Math.round(Number(qObj['4'] || 0))),
                ];
                const total = tiers.reduce((a, b) => a + b, 0);
                if (total <= 0) continue;
                const imgCls = clsById.get(id) || ('item-i-18-' + id);
                const rowIcon = document.querySelector('#resource-list .' + imgCls) || document.querySelector('.' + imgCls);
                const rowEl = rowIcon?.closest?.('tr');
                const name = nameById.get(id) || (rowEl?.cells?.[0]?.textContent || '').replace(/\s+/g, ' ').trim();
                if (!name || seenMats.has(name.toLowerCase())) continue;
                seenMats.add(name.toLowerCase());
                const vis = readElementVisual(rowIcon || rowEl?.cells?.[0] || null);
                mats.push({ name: name.slice(0, 50), basis: '18-' + id, total, tiers, img: vis.img, bgPos: vis.bgPos, bgSize: vis.bgSize });
              }
            } catch {}
          }
          if (!mats.length) {
            for (const table of document.querySelectorAll('#content table')) {
              const { tierMap, totalCol } = mapStorageTierCols(table);
              for (const row of table.querySelectorAll('tr')) {
                const cells = [...row.cells || []];
                if (cells.length < 2) continue;
                const name = (cells[0]?.textContent || '').replace(/\s+/g, ' ').trim();
                if (!name || /^(?:recurso|material|nombre|total)$/i.test(name) || seenMats.has(name.toLowerCase())) continue;
                const tiers = [0, 0, 0, 0, 0, 0];
                let parsedAny = false;
                let fallbackIdx = 0;
                for (let c = 1; c < cells.length; c++) {
                  if (c === totalCol) continue;
                  const digits = String(cells[c]?.textContent || '').replace(/\D/g, '');
                  if (!digits) continue;
                  const val = Number(digits);
                  if (!Number.isFinite(val)) continue;
                  parsedAny = true;
                  const dq = cells[c].getAttribute?.('data-quality');
                  let tIdx = dq !== null && dq !== undefined && Object.prototype.hasOwnProperty.call(Q_TO_TIER, String(dq)) ? Q_TO_TIER[String(dq)] : tierMap.get(c);
                  if (tIdx === undefined) {
                    const cellHint = [cells[c].className, cells[c].getAttribute('style'), ...[...cells[c].querySelectorAll('*')].map(n => `${n.className} ${n.getAttribute('style') || ''}`)].join(' ').toLowerCase();
                    if (/red|#ff0000/.test(cellHint)) tIdx = 5;
                    else if (/orange|#ff6a00|#ff8000/.test(cellHint)) tIdx = 4;
                    else if (/purple|#e303e0/.test(cellHint)) tIdx = 3;
                    else if (/blue|#5159f7/.test(cellHint)) tIdx = 2;
                    else if (/green|lime|#00ff00|#009e00/.test(cellHint)) tIdx = 1;
                    else if (/white/.test(cellHint)) tIdx = 0;
                    else tIdx = Math.min(5, fallbackIdx);
                  }
                  tiers[tIdx] += val;
                  fallbackIdx++;
                }
                if (!parsedAny) continue;
                const total = tiers.reduce((a, b) => a + b, 0);
                if (total > 0) {
                  seenMats.add(name.toLowerCase());
                  const vis = readElementVisual(cells[0]);
                  mats.push({ name: name.slice(0, 50), total, tiers, img: vis.img, bgPos: vis.bgPos, bgSize: vis.bgSize });
                }
              }
            }
          }
          if (mats.length) {
            state.horreumMaterials = { items: mats.slice(0, 80), at: Date.now() };
            changed = true;
          }
        }
        if (sub === 'smeltery') {
          const slots = [...document.querySelectorAll('#forge_nav > div')];
          if (slots.length === 6) {
            const activeDuration = (document.querySelector('#forge_duration, #slot-crafting .forge_countdown, [id*="forge_duration"]')?.textContent || '').replace(/\s+/g, ' ').trim();
            state.smeltSlots = slots.map((el, idx) => {
              const cls = el.className || '';
              const status = cls.includes('forge_finished-succeeded') ? 'listo' : cls.includes('forge_crafting') ? 'fundiendo' : cls.includes('forge_closed') ? 'libre' : 'otro';
              const rawTxt = (el.textContent || '').replace(/\s+/g, ' ').trim();
              const timeMatch = /\b\d{1,2}:\d{2}(?::\d{2})?\b/.exec(rawTxt);
              const timer = timeMatch ? timeMatch[0] : (status === 'fundiendo' && el.classList.contains('tabActive') ? activeDuration : '');
              return { slot: idx + 1, status, timer };
            });
            changed = true;
          }
        }
      }
      if (mod === 'guildStorage') {
        const shopEl = document.querySelector('#shop[data-container-number="352"]');
        const gEls = [...(shopEl ? shopEl.querySelectorAll('.ui-draggable[data-hash]') : document.querySelectorAll('#guildStorage .ui-draggable[data-hash], #guild_storage .ui-draggable[data-hash], .guild_storage .ui-draggable[data-hash]'))].filter(visible);
        const shopTabs = [...document.querySelectorAll('#shop_nav .shopTab')];
        const activeShopIdx = shopTabs.findIndex(t => t.classList.contains('active') || t.classList.contains('current'));
        const tabEl = document.querySelector('#guildStorage .tab.active, .guild_storage_tabs .active');
        const tab = activeShopIdx >= 0 ? activeShopIdx + 1 : (Number(params.get('subsub') || tabEl?.getAttribute?.('data-tab') || '1') || 1);
        const gItems = gEls.map(el => {
          const tip = readTooltipDetails(el);
          const rawQ = el.getAttribute('data-quality');
          const parsedQ = /^-?\d+$/.test(rawQ || '') ? Number(rawQ) : Number(readItemQuality(el, tip.rows));
          return {
            name: (tip.name || el.getAttribute('data-tooltip-title') || el.getAttribute('alt') || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 80),
            hash: String(el.getAttribute('data-hash') || '').slice(0, 128),
            basis: String(el.getAttribute('data-basis') || '').slice(0, 30),
            quality: Number.isInteger(parsedQ) ? parsedQ : null,
            amount: Number(el.getAttribute('data-amount') || 1) || 1,
            x: el.getAttribute('data-position-x') !== null ? Number(el.getAttribute('data-position-x')) : null,
            y: el.getAttribute('data-position-y') !== null ? Number(el.getAttribute('data-position-y')) : null,
          };
        });
        state.guildStorageItems = { tab, items: gItems.slice(0, 80), at: Date.now() };
        changed = true;
      }
      if (mod === 'auction') {
        // A POST filter can change the results without changing the URL.
        // Treat the rendered controls as part of the view identity.
        const typeControl = document.querySelector('#content form select[name="itemType"]');
        const qualControl = document.querySelector('#content form select[name="itemQuality"]');
        const lvlControl = document.querySelector('#content form input[name="itemLevel"]');
        const queryControl = document.querySelector('#content form input[name="qry"]');
        const typeVal = String(typeControl?.value || params.get('itemType') || '0');
        const qualVal = String(qualControl?.value || params.get('itemQuality') || '-1');
        const lvlVal = String(lvlControl?.value || params.get('itemLevel') || '').trim();
        const qryVal = String(queryControl?.value || params.get('qry') || '').trim();
        const unfilteredCatalogView = (!typeVal || typeVal === '0') && (!qualVal || qualVal === '-1') && (!lvlVal || lvlVal === '0') && !qryVal;
        const contractView = params.get('itemType') === '15' && params.get('ttype') !== '3' && !(params.get('qry') || '') && typeControl?.value === '15' && !!queryControl && !queryControl.value.trim();
        const ttypeKey = contractView ? 'contracts' : (params.get('ttype') === '3' ? 'mercs' : 'gladiator');
        const forms = [...document.querySelectorAll('form[action*="mod=auction"]')];
        if ((forms.length && unfilteredCatalogView) || contractView) {
          const parsedItems = forms.slice(0, 350).map(f => {
            const auctionId = f.querySelector('input[name="auctionid"]')?.value || '';
            const el = f.querySelector('.ui-draggable[data-tooltip], [data-tooltip]');
            const bidInput = f.querySelector('input[name="bid_amount"]');
            if (!auctionId || !el) return null;
            const tip = readTooltipDetails(el);
            const box = f.closest('.auction_item_div, tr, td') || f.parentElement;
            const txt = (box?.textContent || '').replace(/\s+/g, ' ').trim();
            const minBid = Number(String(bidInput?.value || '').replace(/\D/g, '')) || null;
            const isOwnBid = /ya eres el m[aá]ximo pujador|tu puja es la m[aá]s alta/i.test(txt);
            const hasBids = !/no hay pujas/i.test(txt);
            return {
              auctionId,
              ttype: ttypeKey,
              name: tip.name,
              basis: el.getAttribute('data-basis') || '',
              hash: el.getAttribute('data-hash') || '',
              level: Number(el.getAttribute('data-level')) || null,
              quality: readItemQuality(el, tip.rows),
              stats: tip.stats.slice(0, 14),
              minBid,
              hasBids,
              isOwnBid,
            };
          }).filter(Boolean);
          const prevCat = state.auctionCatalog && Date.now() - (state.auctionCatalog.at || 0) < 30 * 60 * 1000 ? state.auctionCatalog : {};
          state.auctionCatalog = {
            gladiator: ttypeKey === 'gladiator' ? parsedItems : (prevCat.gladiator || []),
            mercs: ttypeKey === 'mercs' ? parsedItems : (prevCat.mercs || []),
            contracts: contractView ? parsedItems : (prevCat.contracts || []),
            contractsAt: contractView ? Date.now() : (prevCat.contractsAt || 0),
            contractsComplete: contractView ? (() => { const m=/N[uú]mero de objetos\s*:\s*(\d+)/i.exec(document.querySelector('#content')?.textContent || ''), fields=['puntos de vida','fuerza','destreza','agilidad','constitucion','carisma','inteligencia']; return !!m && Number(m[1])===parsedItems.length && forms.length<=80 && parsedItems.every(i=>{ const found={}; for(const line of i.stats){const match=/^([^:]+):\s*(\d+)\s*$/.exec(line); if(!match)continue;const key=match[1].normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();if(fields.includes(key)){if(Object.hasOwn(found,key))return false;found[key]=true;}} return /^15-\d+$/.test(i.basis) && !!i.hash && !!i.auctionId && Number.isInteger(i.level) && i.level>0 && fields.every(k=>found[k]);}); })() : (prevCat.contractsComplete === true),
            at: Date.now(),
          };
          changed = true;
        }
      }
      if (changed) try { save(); } catch {}
    }
    function collectOverviewSnapshot() {
      if (mod !== 'overview') return null;
      const readText = sel => (document.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim();
      const stats = {
        str: readText('#char_f0'),
        dex: readText('#char_f1'),
        agi: readText('#char_f2'),
        con: readText('#char_f3'),
        cha: readText('#char_f4'),
        int: readText('#char_f5'),
        armor: readText('#char_panzer'),
        damage: readText('#char_schaden'),
        hp: readText('#char_leben'),
      };
      const charBox = document.querySelector('#char');
      const charRect = (() => { try { return charBox?.getBoundingClientRect?.() || null; } catch { return null; } })();
      const gear = [...document.querySelectorAll('#char > .ui-droppable[data-container-number] > [data-tooltip][data-basis]')].slice(0, 20).map(el => {
        const tip = readTooltipDetails(el);
        const vis = readElementVisual(el);
        const quality = readItemQuality(el, tip.rows);
        const parent = el.parentElement?.closest('[data-container-number]') || el.closest('[data-container-number]');
        const rawSlot = parent?.getAttribute('data-container-number') || el.getAttribute('data-container-number') || '';
        const slot = /^([2-9]|1[0-5])$/.test(rawSlot) ? rawSlot : '';
        let rect = null;
        try {
          if (charRect && charRect.width > 0 && charRect.height > 0) {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) {
              rect = {
                x: Math.round(((r.left - charRect.left) / charRect.width) * 100),
                y: Math.round(((r.top - charRect.top) / charRect.height) * 100),
                w: Math.round((r.width / charRect.width) * 100),
                h: Math.round((r.height / charRect.height) * 100),
              };
            }
          }
        } catch {}
        return {
          name: tip.name,
          quality,
          level: Number(el.dataset?.level || el.getAttribute('data-level') || 0) || null,
          basis: el.getAttribute('data-basis') || '',
          slot,
          img: vis.img,
          bgPos: vis.bgPos,
          bgSize: vis.bgSize,
          stats: tip.stats,
          rect,
        };
      }).filter(g => g.name || g.basis || g.img);

      const detectedDolls = [];
      for (const tab of document.querySelectorAll('#char .charmercsel, .charmercenary, #avatar a[href*="doll="], #content a[href*="doll="]')) {
        const pic = tab.querySelector('[class*="doll"]');
        const picMatch = /\bdoll(\d+)\b/.exec(pic?.className || '');
        const clickMatch = /selectDoll\(\s*['"]?(\d+)['"]?\s*\)/.exec(tab.getAttribute('onclick') || '');
        const href = tab.getAttribute('href') || '';
        const hrefMatch = /[?&]doll=(\d+)/.exec(href);
        const dollNum = picMatch?.[1] || clickMatch?.[1] || hrefMatch?.[1] || '';
        if (!/^[1-6]$/.test(dollNum)) continue;
        const tabLabel = (tab.getAttribute('title') || tab.textContent || tab.querySelector('[title]')?.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        const roleNode = tab.querySelector('.charmercmode, [data-tooltip]');
        let tooltipName = '';
        try { tooltipName = String(JSON.parse(roleNode?.getAttribute('data-tooltip') || 'null')?.[0]?.[0]?.[0] || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); } catch {}
        const mission = /Misi[oó]n:\s*(.+)$/i.exec(tooltipName)?.[1] || '';
        const role = (mission || roleNode?.getAttribute('title') || roleNode?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
        const shownName = tooltipName.replace(/\s*Misi[oó]n:.*$/i, '').trim();
        if (!detectedDolls.some(d => d.doll === dollNum)) {
          detectedDolls.push({ doll: dollNum, label: tabLabel || (dollNum === '1' ? accountName : shownName || `Mercenario ${dollNum}`), role, href: href.replace(/([?&]sh=)[^&]+/gi, '$1***') });
        }
      }

      const activeTab = document.querySelector('#char .charmercsel.active');
      const activePic = activeTab?.querySelector('[class*="doll"]');
      const activeDollMatch = /\bdoll([1-6])\b/.exec(activePic?.className || '');
      const doll = document.querySelector('#doll')?.value || document.querySelector('#plDoll')?.value || activeDollMatch?.[1] || params.get('doll') || '1';
      state.dollSnapshots = state.dollSnapshots || {};
      if (/^[1-6]$/.test(doll)) {
        const meta = detectedDolls.find(d => d.doll === doll);
        const label = doll === '1' ? accountName : (meta?.label || readText('.charmercsel.active .charmercname, .playername, #avatar .char_name') || `Mercenario ${doll}`);
        state.dollSnapshots[doll] = { doll, label, role: meta?.role || '', stats, gear, at: Date.now() };
        try { save(); } catch {}
      }

      const mainSnap = state.dollSnapshots['1'] || { doll: '1', label: accountName, stats, gear };
      const mergedMercs = [];
      const seenMercs = new Set();
      for (const d of detectedDolls) {
        if (d.doll === '1') continue;
        seenMercs.add(d.doll);
        const savedMerc = state.dollSnapshots[d.doll];
        mergedMercs.push({
          doll: d.doll,
          label: savedMerc?.label || d.label || `Mercenario ${d.doll}`,
          role: savedMerc?.role || d.role || '',
          href: d.href || `?mod=overview&doll=${d.doll}`,
          stats: savedMerc?.stats || null,
          gear: savedMerc?.gear || [],
          updatedAt: savedMerc?.at || 0,
        });
      }
      for (const [dKey, savedMerc] of Object.entries(state.dollSnapshots)) {
        if (dKey === '1' || seenMercs.has(dKey)) continue;
        mergedMercs.push({
          doll: dKey,
          label: savedMerc.label || `Mercenario ${dKey}`,
          role: savedMerc.role || '',
          href: `?mod=overview&doll=${dKey}`,
          stats: savedMerc.stats || null,
          gear: savedMerc.gear || [],
          updatedAt: savedMerc.at || 0,
        });
      }
      mergedMercs.sort((a, b) => Number(a.doll) - Number(b.doll));

      const levelRaw = (document.querySelector('#header_values_level')?.textContent || '').replace(/\D/g, '');
      const bagNode = document.querySelector('#inv');
      const bagTab = document.querySelector('#inventory_nav a.current');
      const rawBagNum = Number(bagTab?.getAttribute?.('data-bag-number'));
      const bagIndex = (Number.isInteger(rawBagNum) && rawBagNum >= 512 && rawBagNum <= 515)
        ? (rawBagNum - 511)
        : (bagTab ? [...document.querySelectorAll('#inventory_nav a')].indexOf(bagTab) + 1 : 0);
      const bagCols = bagNode ? (Math.round(bagNode.offsetWidth / 32) || 8) : 0;
      const bagRows = bagNode ? (Math.round(bagNode.offsetHeight / 32) || 5) : 0;
      const allBagEls = bagNode && bagIndex >= 1 && bagIndex <= 4 ? [...bagNode.querySelectorAll('.ui-draggable[data-basis]')].filter(el => el.getAttribute('data-container-number') === String(511 + bagIndex)) : [];
      const usedCells = allBagEls.reduce((acc, el) => acc + ((Number(el.getAttribute('data-measurement-x')) || 1) * (Number(el.getAttribute('data-measurement-y')) || 1)), 0);
      const bag = bagNode && bagIndex >= 1 && bagIndex <= 4 ? {
        index: bagIndex, available: bagTab.getAttribute('data-available') === 'true', partial: true, at: Date.now(), cols: bagCols, rows: bagRows, freeCount: Math.max(0, bagCols * bagRows - usedCells),
        items: allBagEls.slice(0, 40).map(el => {
          const tip = readTooltipDetails(el), vis = readElementVisual(el);
          return {
            name: tip.name, hash: el.getAttribute('data-hash') || '', basis: el.getAttribute('data-basis') || '', quality: readItemQuality(el, tip.rows), amount: Number(el.getAttribute('data-amount')) || 1,
            level: Number(el.getAttribute('data-level')) || null, img: vis.img, bgPos: vis.bgPos, bgSize: vis.bgSize, stats: tip.stats,
            rect: {
              x: Number(el.getAttribute('data-position-x')) || 0,
              y: Number(el.getAttribute('data-position-y')) || 0,
              w: Number(el.getAttribute('data-measurement-x')) || 1,
              h: Number(el.getAttribute('data-measurement-y')) || 1,
            },
          };
        }),
      } : null;
      return {
        botId: remoteCfg.botId,
        character: accountName,
        level: levelRaw ? Number(levelRaw) : null,
        stats: mainSnap.stats || stats,
        gear: mainSnap.gear || gear,
        mercs: mergedMercs,
        bag,
        detectedDolls: detectedDolls.map(d => d.doll),
      };
    }
    async function sendOverviewSnapshot(force = false) {
      if (!remoteCfg.enabled || !ownerActive || !verified() || !remoteIdentityVisible()) return false;
      if (!force && Date.now() - lastSnapshotAt < 5 * 60 * 1000) return false;
      const snap = collectOverviewSnapshot();
      if (!snap) return false;
      try {
        const res = await fetch(`${remoteApiBase}/api/bot/snapshot`, {
          method: 'POST',
          mode: 'cors',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...snap, server: host.split('.')[0] }),
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) { lastSnapshotAt = Date.now(); delete state.remoteSnapshotRequested; save(); return true; }
      } catch {}
      return false;
    }
    function runRemoteScanStep() {
      if (window.__GLADIBOT_DASHBOARD_OPEN__ === true) return false;
      if (!remoteCfg.enabled || !ownerActive || !verified()) return false;
      if (captcha()) {
        if (state.remoteScanAck?.id) {
          const scanAck = state.remoteScanAck;
          delete state.remoteScanAck;
          delete state.remoteScanQueue;
          save();
          void ackRemoteCommand(scanAck.id, false, 'CAPTCHA activo durante escaneo.');
        }
        return false;
      }
      const queue = Array.isArray(state.remoteScanQueue) ? state.remoteScanQueue : [];
      if (!queue.length) return false;
      const progressKey = queue.join('|');
      if (!state.remoteScanProgress || state.remoteScanProgress.key !== progressKey) {
        state.remoteScanProgress = { key: progressKey, at: Date.now() };
        save();
      } else if (Date.now() - state.remoteScanProgress.at > 60000) {
        const scanAck = state.remoteScanAck;
        delete state.remoteScanQueue;
        delete state.remoteScanAck;
        delete state.remoteScanProgress;
        delete state.remoteScanBagsDone;
        state.message = 'Escaneo remoto interrumpido: no avanzó en 60 segundos.';
        state.remoteScanProblem = state.message;
        log(state.message, 'warn');
        save();
        void sendRemoteHeartbeat();
        if (scanAck?.id) void ackRemoteCommand(scanAck.id, false, state.message);
        return false;
      }
      captureLocalPassiveTelemetry();
      const head = queue[0];
      const onPackages = mod === 'packages' && !params.get('f') && !params.get('qry');
      const onForge = mod === 'forge' && (sub === 'forge' || (!sub && !!document.querySelector('#prefix0')));
      const onSmeltery = mod === 'forge' && sub === 'smeltery';
      const onStorage = mod === 'forge' && sub === 'storage';
      const onGuildStorage = mod === 'guildStorage' && (!sub || sub === 'storage' || sub === 'index');
      const onAuction = mod === 'auction' && params.get('ttype') !== '3' && (params.get('itemType') || '0') === '0';
      const onAuctionMercs = mod === 'auction' && params.get('ttype') === '3' && (params.get('itemType') || '0') === '0';
      const contractFilter = document.querySelector('#content form select[name="itemType"]');
      const contractQuery = document.querySelector('#content form input[name="qry"]');
      const onAuctionContracts = mod === 'auction' && params.get('ttype') !== '3' && params.get('itemType') === '15' && !(params.get('qry') || '') && contractFilter?.value === '15' && !!contractQuery && !contractQuery.value.trim() && state.auctionCatalog?.contractsComplete === true;
      const pkgCatMatch = /^packages_f([1-689])$/.exec(head || '');
      const onPkgCat = Boolean(pkgCatMatch) && mod === 'packages' && params.get('f') === pkgCatMatch[1] && !params.get('qry') && Number(params.get('page') || 1) === 1;
      const onAuctionMessages = mod === 'messages' && params.get('folder') === '0';
      const currentDoll = document.querySelector('#doll')?.value || document.querySelector('#plDoll')?.value || params.get('doll') || '1';
      const finishScanIfDone = async (withSnapshot) => {
        if (queue.length) return false;
        delete state.remoteScanProgress;
        const scanAck = state.remoteScanAck;
        if (scanAck?.id) {
          delete state.remoteScanAck;
          save();
        }
        if (withSnapshot) await sendOverviewSnapshot(true);
        await sendRemoteHeartbeat();
        if (scanAck?.id) {
          const donePages = Array.isArray(scanAck.pages) ? scanAck.pages.join(', ') : '';
          await ackRemoteCommand(scanAck.id, true, 'Escaneo completado' + (donePages ? ' (' + donePages + ').' : '.'), { pages: scanAck.pages || [], ...(scanAck.auctionMessages ? { auctionMessages: scanAck.auctionMessages } : {}) });
        }
        return true;
      };
      if (head === 'packages_gear') {
        queue.shift();
        queue.unshift('packages_f1', 'packages_f2', 'packages_f3', 'packages_f4', 'packages_f5', 'packages_f6', 'packages_f8', 'packages_f9');
        state.remoteScanQueue = queue;
        save();
      } else if (head === 'overview_discover' && mod === 'overview') {
        const snap = collectOverviewSnapshot();
        queue.shift();
        const extraDolls = (snap?.detectedDolls || []).filter(d => /^[2-6]$/.test(d) && d !== currentDoll).map(d => 'doll:' + d);
        if (extraDolls.length) queue.unshift(...extraDolls, 'doll:1');
        state.remoteScanQueue = queue;
        save();
        if (!queue.length) {
          void finishScanIfDone(true);
          return false;
        }
      } else if (head === 'bags' && mod === 'overview') {
        const bagTabs = [...document.querySelectorAll('#inventory_nav a[data-bag-number]')]
          .filter(a => visible(a) && /^51[2-5]$/.test(a.getAttribute('data-bag-number') || '') && a.getAttribute('data-available') !== 'false');
        const activeBag = bagTabs.find(a => a.classList.contains('current'))?.getAttribute('data-bag-number') || '512';
        state.remoteScanBagsDone = Array.isArray(state.remoteScanBagsDone) ? state.remoteScanBagsDone : [];
        if (!state.remoteScanBagsDone.includes(activeBag)) {
          state.remoteScanBagsDone.push(activeBag);
          void sendOverviewSnapshot(true);
        }
        const nextBag = bagTabs.find(a => !state.remoteScanBagsDone.includes(a.getAttribute('data-bag-number')));
        if (nextBag) {
          save();
          nextBag.click();
          setTimeout(runRemoteScanStep, 700);
          return true;
        }
        delete state.remoteScanBagsDone;
        queue.shift();
        state.remoteScanQueue = queue;
        save();
        if (!queue.length) {
          void finishScanIfDone(false);
          return false;
        }
      } else if (/^doll:[1-6]$/.test(head || '') && mod === 'overview' && currentDoll === head.slice(5)) {
        collectOverviewSnapshot();
        queue.shift();
        state.remoteScanQueue = queue;
        save();
        if (!queue.length) {
          void finishScanIfDone(true);
          return false;
        }
      } else if (head === 'auction_messages' && onAuctionMessages) {
        const boxes=[...document.querySelectorAll('#content .message_box')].filter(e=>e.querySelector('.message_title'));
        if(!boxes.length) { state.remoteScanProblem='Bandeja de mensajes sin entradas verificables.'; const a=state.remoteScanAck; delete state.remoteScanQueue;delete state.remoteScanAck;delete state.remoteScanProgress;save(); if(a?.id)void ackRemoteCommand(a.id,false,state.remoteScanProblem); return false; }
        const entries=boxes.slice(0,50).map(e=>{
          const id=String(e.id||'').replace(/^message/,'');
          const title=String(e.querySelector('.message_title')?.textContent||'').replace(/\s+/g,' ').trim();
          const dateTxt=String(e.querySelector('.message_date')?.textContent||e.textContent||'').replace(/\s+/g,' ');
          const dm=/(\d{2})\.(\d{2})\.(\d{4})\s*-\s*(\d{2}):(\d{2}):(\d{2})/.exec(dateTxt);
          const dateMs=dm?new Date(Number(dm[3]),Number(dm[2])-1,Number(dm[1]),Number(dm[4]),Number(dm[5]),Number(dm[6])).getTime():null;
          return {id,won:/^Has ganado una subasta\.?$/i.test(title),...(Number.isFinite(dateMs)?{dateMs}:{})};
        });
        if(entries.some(e=>!/^\d+$/.test(e.id)) || new Set(entries.map(e=>e.id)).size!==entries.length) {const a=state.remoteScanAck;delete state.remoteScanQueue;delete state.remoteScanAck;delete state.remoteScanProgress;save();if(a?.id)void ackRemoteCommand(a.id,false,'Identificadores de mensajes ambiguos.');return false;}
        if(state.remoteScanAck)state.remoteScanAck.auctionMessages={entries,observedAt:Date.now()};queue.shift();state.remoteScanQueue=queue;save();if(!queue.length){void finishScanIfDone(false);return false;}
      } else if ((head === 'packages' && onPackages) || onPkgCat || (head === 'forge' && onForge) || (head === 'smeltery' && onSmeltery) || (head === 'storage' && onStorage) || (head === 'guildStorage' && onGuildStorage) || (head === 'auction' && onAuction) || (head === 'auction_mercs' && onAuctionMercs) || (head === 'auction_contracts' && onAuctionContracts)) {
        queue.shift();
        state.remoteScanQueue = queue;
        save();
        if (!queue.length) {
          void finishScanIfDone(false);
          return false;
        }
      }
      const next = queue[0];
      const sh = params.get('sh') || (() => { try { return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href || '', location.href).searchParams.get('sh'); } catch { return ''; } })();
      if (!sh) return true;
      if (Date.now() - (state.lastNavigationAt || 0) < 1200) { setTimeout(runRemoteScanStep, 600); return true; }
      state.lastNavigationAt = Date.now();
      save();
      if (next === 'packages') location.assign('/game/index.php?mod=packages&sh=' + encodeURIComponent(sh));
      else if (/^packages_f([1-689])$/.test(next || '')) location.assign('/game/index.php?mod=packages&f=' + next.slice(10) + '&fq=-1&qry=&sh=' + encodeURIComponent(sh));
      else if (next === 'forge') location.assign('/game/index.php?mod=forge&submod=forge&sh=' + encodeURIComponent(sh));
      else if (next === 'smeltery') location.assign('/game/index.php?mod=forge&submod=smeltery&sh=' + encodeURIComponent(sh));
      else if (next === 'storage') location.assign('/game/index.php?mod=forge&submod=storage&sh=' + encodeURIComponent(sh));
      else if (next === 'guildStorage') location.assign('/game/index.php?mod=guildStorage&sh=' + encodeURIComponent(sh));
      else if (next === 'auction') location.assign('/game/index.php?mod=auction&itemType=0&itemQuality=-1&qry=&itemLevel=&sh=' + encodeURIComponent(sh));
      else if (next === 'auction_mercs') location.assign('/game/index.php?mod=auction&ttype=3&itemType=0&itemQuality=-1&qry=&itemLevel=&sh=' + encodeURIComponent(sh));
      else if (next === 'auction_contracts') location.assign('/game/index.php?mod=auction&itemType=15&itemQuality=-1&sh=' + encodeURIComponent(sh));
      else if (next === 'auction_messages') location.assign('/game/index.php?mod=messages&submod=messageShow&folder=0&sh=' + encodeURIComponent(sh));
      else if (next === 'overview_discover' || next === 'bags') location.assign('/game/index.php?mod=overview&sh=' + encodeURIComponent(sh));
      else if (/^doll:[1-6]$/.test(next || '')) {
        const dNum = next.slice(5);
        const tabBtn = document.querySelector('#char .charmercsel:has(.charmercpic.doll' + dNum + '), #avatar a[href*="doll=' + dNum + '"], #content a[href*="doll=' + dNum + '"]');
        if (tabBtn && visible(tabBtn)) tabBtn.click();
        else location.assign('/game/index.php?mod=overview&doll=' + dNum + '&sh=' + encodeURIComponent(sh));
      }
      return true;
    }
    function remoteIdentityVisible() {
      const current = document.querySelector('.playername_achievement, .playername.ellipsis, .player_name_bg .playername, .playername, #header_values_name, #header_values_playername, #avatar .char_name');
      return mod === 'overview' && (!params.has('doll') || ['0', '1'].includes(params.get('doll'))) && !!current?.getClientRects().length && current.textContent.trim() === accountName;
    }
    function remoteCommandStart(id) {
      const key = 'gladibot.remote.command.' + id;
      const existing = localStorage.getItem(key);
      if (existing !== null) return { fresh: false, value: existing };
      localStorage.setItem(key, '{}');
      return { fresh: true };
    }
    let remoteConnected = false;
    let remoteLastFailAt = 0;
    async function ackRemoteCommand(id, ok, detail, data = null) {
      const key = 'gladibot.remote.command.' + id;
      try { localStorage.setItem(key, JSON.stringify({ ok, detail, data })); } catch { return false; }
      if (!verified()) return false;
      const body = { ok, detail, botId: remoteCfg.botId, server: host.split('.')[0], character: accountName };
      if (data && typeof data === 'object') body.data = data;
      try {
        const response = await fetch(`${remoteApiBase}/api/bot/commands/${encodeURIComponent(id)}/ack`, {
          method: 'POST',
          mode: 'cors',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(5000),
        });
        if (response.ok) { try { localStorage.removeItem(key); } catch {} return true; }
        // 4xx terminal (p. ej. 404/409/410 tras reinicio del gestor) no debe bloquear futuros comandos.
        if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) {
          try { localStorage.removeItem(key); } catch {}
          return true;
        }
      } catch {
        remoteConnected = false;
        remoteLastFailAt = Date.now();
      }
      return false;
    }
    async function sendRemoteHeartbeat() {
      if (remoteHeartbeatBusy) return;
      remoteHeartbeatBusy = true;
      try { await sendRemoteHeartbeatOnce(); } finally { remoteHeartbeatBusy = false; }
    }
    async function sendRemoteHeartbeatOnce() {
      if (!remoteCfg.enabled || !ownerActive || !verified()) return;
      const levelRaw = (document.querySelector('#header_values_level')?.textContent || '').replace(/\D/g, '');
      const levelVal = levelRaw ? Number(levelRaw) : null;
      const xpText = (document.querySelector('#header_values_xp_points')?.textContent || '').trim();
      const hpRaw = (document.querySelector('#header_values_hp_percent')?.textContent || '').replace(/\D/g, '');
      const hpVal = hpRaw ? Number(hpRaw) : null;
      const goldVal = typeof goldBalance === 'function' ? goldBalance() : null;
      const rubiesRaw = (document.querySelector('#sstat_ruby_val')?.textContent || '').replace(/\D/g, '');
      const rubiesVal = rubiesRaw ? Number(rubiesRaw) : null;
      const expPts = (document.querySelector('#expeditionpoints_value')?.textContent || '').trim();
      const dungPts = (document.querySelector('#dungeonpoints_value')?.textContent || '').trim();
      const cdArena = (document.querySelector('#cooldown_bar_arena')?.textContent || '').trim();
      const cdTurma = (document.querySelector('#cooldown_bar_ct')?.textContent || '').trim();
      const cdExp = (document.querySelector('#cooldown_bar_expedition')?.textContent || '').trim();
      const cdDung = (document.querySelector('#cooldown_bar_dungeon')?.textContent || '').trim();
      const stats = typeof sessionStats === 'function' ? sessionStats() : null;
      const activeModules = Object.entries(BUILD_CONFIG.modules || {}).filter(([, v]) => v === true).map(([k]) => {
        if (k === 'arenaCircus') {
          const p = [];
          if (BUILD_CONFIG.pvp?.arena !== false) p.push('arena');
          if (BUILD_CONFIG.pvp?.turma !== false) p.push('turma');
          return p.join('+') || 'pvp';
        }
        return k;
      });
      const expId = BUILD_CONFIG.modules.expedition ? (BUILD_CONFIG.expedition?.enemy?.id || '') : '';
      const expLabel = BUILD_CONFIG.modules.expedition ? [BUILD_CONFIG.expedition?.area?.name, BUILD_CONFIG.expedition?.enemy?.name].filter(Boolean).join(' · ') : '';
      const dungId = BUILD_CONFIG.modules.dungeon ? (BUILD_CONFIG.dungeon?.id || '') : '';
      const dungLabel = BUILD_CONFIG.modules.dungeon ? [BUILD_CONFIG.dungeon?.name, BUILD_CONFIG.dungeon?.boss].filter(Boolean).join(' · ') : '';
      const dungDifficulty = BUILD_CONFIG.modules.dungeon ? (BUILD_CONFIG.dungeon?.difficulty || '') : '';
      const auctionFinds = (state.auctionFinds && Date.now() - (state.auctionFinds.at || 0) < 30 * 60 * 1000 && Array.isArray(state.auctionFinds.items)) ? state.auctionFinds.items : [];
      const npcTarget = expLabel || dungLabel || '';
      const rawScrolls = [...(state.knownScrolls?.prefixes || []), ...(state.knownScrolls?.suffixes || [])];
      const scrollsScanned = Boolean(state.knownScrolls?.at);
      const scrollsOwned = scrollsScanned ? KEY_SCROLL_MATCHERS.filter(([, re]) => rawScrolls.some(s => re.test(s))).map(([name]) => name) : [];
      const scrollsMissing = scrollsScanned ? KEY_SCROLL_MATCHERS.filter(([name]) => !scrollsOwned.includes(name)).map(([name]) => name) : [];
      const packagesGold = Number.isFinite(state.packagesGold?.total) ? state.packagesGold.total : null;
      const pveEvents = (Array.isArray(state.statsEvents) ? state.statsEvents : []).filter(e => e && e.kind === 'pve' && e.confirmed && (!npcTarget || !e.target || e.target === npcTarget));
      const pveWins = pveEvents.filter(e => e.result === 'win').length;
      const pveLosses = pveEvents.filter(e => e.result === 'loss').length;
      const pveGoldList = pveEvents.map(e => e.gold).filter(g => Number.isFinite(g) && g >= 0);
      const pveAvgGold = pveGoldList.length ? Math.round(pveGoldList.reduce((a, b) => a + b, 0) / pveGoldList.length) : null;
      const hasCaptcha = captcha();
      const botState = hasCaptcha ? 'captcha' : state.running ? 'activo' : 'pausado';
      const stuckReason = state.remoteMercCycleUnresolved ? 'Ciclo mercenario sin resolver: '+String(state.remoteMercCycleUnresolved.reason||state.remoteMercCycleUnresolved.stage||'comprobación pendiente') : state.smeltTx?.blocked ? String(state.smeltTx.problem || 'fundicion_bloqueada') : state.repairTx?.blocked ? String(state.repairTx.problem || 'reparacion_bloqueada') : state.forgeRecoveryTx?.blocked ? String(state.forgeRecoveryTx.problem || 'herrería bloqueada') : String(state.remoteScanProblem || '');
      const recentLogs = Array.isArray(state.remoteLogs) ? state.remoteLogs.slice(0, 30) : [];
      const flowEvents = Array.isArray(state.flowJournal?.outbox) ? state.flowJournal.outbox.slice(0, 50) : [];
      const sentLogCount = recentLogs.length;
      const forgeCatOut = state.forgeCatalog && Date.now() - state.forgeCatalog.at < 30 * 60 * 1000 && state.forgeCatalog.at !== state._sentForgeCatalogAt ? state.forgeCatalog : null;
      const auctionCatOut = state.auctionCatalog && Date.now() - state.auctionCatalog.at < 30 * 60 * 1000 && state.auctionCatalog.at !== state._sentAuctionCatalogAt ? state.auctionCatalog : null;
      const pkgEqOut = state.packageEquipment && Date.now() - state.packageEquipment.at < 30 * 60 * 1000 && state.packageEquipment.at !== state._sentPackageEquipmentAt ? state.packageEquipment : null;
      try {
        const res = await fetch(`${remoteApiBase}/api/bot/heartbeat`, {
          method: 'POST',
          mode: 'cors',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            botId: remoteCfg.botId,
            character: accountName,
            server: host.split('.')[0],
            identityVisible: remoteIdentityVisible(),
            botState,
            botVersion: '0.12.281',
            activeModules,
            expId,
            expLabel,
            dungId,
            dungLabel,
            dungDifficulty,
            auctionFinds,
            level: levelVal,
            xpText,
            hp: hpVal,
            gold: goldVal,
            rubies: rubiesVal,
            expPts,
            dungPts,
            cdArena,
            cdTurma,
            cdExp,
            cdDung,
            wins: stats ? stats.wins : null,
            losses: stats ? stats.losses : null,
            sessionGold: stats ? (stats.combatGold + stats.missionGold) : null,
            npcTarget,
            pveWins: pveEvents.length ? pveWins : null,
            pveLosses: pveEvents.length ? pveLosses : null,
            pveAvgGold,
            packagesGold,
            scrollsScanned,
            scrollsOwned,
            scrollsMissing,
            smeltSlots: Array.isArray(state.smeltSlots) ? state.smeltSlots : null,
            horreumMaterials: Array.isArray(state.horreumMaterials?.items) ? state.horreumMaterials.items : null,
            auctionUrgency: typeof auctionWatchUrgency === 'function' ? auctionWatchUrgency() : '',
            auctionNextAt: Number.isFinite(state.auctionNextCheckAt) ? state.auctionNextCheckAt : 0,
            forgePreview: state.forgePreview && Date.now() - state.forgePreview.at < 30 * 60 * 1000 ? state.forgePreview : null,
            forgeSlots: state.forgeSlotsObservation && Date.now() - state.forgeSlotsObservation.at < 30 * 60 * 1000 ? state.forgeSlotsObservation : null,
            forgeCatalog: forgeCatOut,
            forgeLoop: {
              enabled: BUILD_CONFIG.modules.forge === true,
              stage: state.forgeLoopTx?.stage || null,
              storeSalvagePending: !!state.forgeStorePackagesPending,
              runsDone: state.forgeRunsDone || 0,
              stats: state.forgeStats || { crafted: 0, failed: 0 },
              recipe: BUILD_CONFIG.forge || null,
            },
            guildStorage: {
              enabled: BUILD_CONFIG.modules.guildStorage === true,
              role: BUILD_CONFIG.guildStorage?.role || 'bot',
              transferStage: state.guildTransferTx?.mode || null,
              storePending: !!state.mainStoreInvPending,
            },
            training: {
              enabled: BUILD_CONFIG.modules.training === true,
              priority: BUILD_CONFIG.training?.priority || 'cheapest',
              stage: state.trainingTx?.stage || (state.bot24hScrollTx?.purpose === 'training' ? 'scroll_' + state.bot24hScrollTx.stage : null),
              lastStats: state.trainingLastStats || null,
            },
            guildStorageItems: state.guildStorageItems && Date.now() - state.guildStorageItems.at < 30 * 60 * 1000 ? state.guildStorageItems : null,
            auctionCatalog: auctionCatOut,
            packageEquipment: pkgEqOut,
            experimentalForges: typeof forgeRecoveryJobs==='function' ? {at:Date.now(),jobs:Object.values(forgeRecoveryJobs()).filter(tx=>tx && Number.isInteger(tx.slot) && tx.slot>=0 && tx.slot<6).map(tx=>({slot:tx.slot,stage:tx.blocked?'blocked':tx.finished?'finished':String(tx.stage||''),outcome:tx.outcome||null,name:String(tx.recipe?.name||'').slice(0,100),requestedAt:tx.requestedAt||null}))} : null,
            experimentalForge: state.forgeRecoveryTx ? {
              stage: state.forgeRecoveryTx.blocked ? 'blocked' : state.forgeRecoveryTx.finished ? 'finished' : state.forgeRecoveryTx.stage === 'awaitDirectCollect' ? 'awaitCollect' : state.forgeRecoveryTx.stage === 'failedPackage' ? 'package' : state.forgeRecoveryTx.stage === 'awaitFailedPackage' ? 'awaitPackage' : state.forgeRecoveryTx.stage,
              outcome: ['failed','failed_salvage_packaged'].includes(state.forgeRecoveryTx.outcome) ? state.forgeRecoveryTx.outcome : state.forgeRecoveryTx.finished ? 'collected' : null,
              reason: state.forgeRecoveryTx.outcome === 'failed' ? 'forja_fallida' : null,
              slot: state.forgeRecoveryTx.slot, at: Date.now(),
            } : state.experimentalForgeTx && Number.isSafeInteger(state.experimentalForgeTx.observedAt) ? {
              stage: state.experimentalForgeTx.stage, outcome: state.experimentalForgeTx.outcome || null,
              slot: state.experimentalForgeTx.slot, at: state.experimentalForgeTx.observedAt,
            } : null,
            blacklistHits: state.blacklistHits && typeof state.blacklistHits === 'object' ? Object.values(state.blacklistHits).slice(0, 40) : [],
            stuckReason,
            captcha: hasCaptcha,
            lastAction: String(state.message || '').slice(0, 140),
            moduleMetrics: (() => {
              const base = state.moduleMetrics && typeof state.moduleMetrics === 'object' ? { ...state.moduleMetrics } : {};
              const nowTs = Date.now();
              const catEntries = Object.values(state.packageSmeltByCat || {}).filter(e => e && Number.isFinite(e.count) && Number.isFinite(e.at) && nowTs - e.at < 30 * 60 * 1000);
              if (catEntries.length) {
                base.packageSmeltCount = { count: catEntries.reduce((s, e) => s + e.count, 0), at: Math.max(...catEntries.map(e => e.at)) };
              } else if (state.packageSmeltAll && Number.isFinite(state.packageSmeltAll.count) && nowTs - (state.packageSmeltAll.at || 0) < 30 * 60 * 1000) {
                base.packageSmeltCount = { count: state.packageSmeltAll.count, at: state.packageSmeltAll.at };
              }
              return Object.keys(base).length ? base : null;
            })(),
            recentLogs,
            flowEvents,
            flowJournalOverflow: Number(state.flowJournal?.overflow) || 0,
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          let didUpdateSent = false;
          if (sentLogCount && Array.isArray(state.remoteLogs)) {
            const delivered = new Set(recentLogs);
            state.remoteLogs = state.remoteLogs.filter(entry => !delivered.has(entry));
            didUpdateSent = true;
          }
          if (forgeCatOut) { state._sentForgeCatalogAt = forgeCatOut.at; didUpdateSent = true; }
          if (auctionCatOut) { state._sentAuctionCatalogAt = auctionCatOut.at; didUpdateSent = true; }
          if (pkgEqOut) { state._sentPackageEquipmentAt = pkgEqOut.at; didUpdateSent = true; }
          if (didUpdateSent) save();
          const hbData = await res.json().catch(() => null);
          if (Array.isArray(hbData?.flowEventAcks) && Array.isArray(state.flowJournal?.outbox)) {
            const sent=new Set(flowEvents.map(e=>e.id)), accepted=new Set(hbData.flowEventAcks.filter(id=>sent.has(id)));
            if(accepted.size){state.flowJournal.outbox=state.flowJournal.outbox.filter(e=>!accepted.has(e.id));save();}
          }
          if (hbData?.blacklist && Array.isArray(hbData.blacklist.targets)) {
            state.sharedBlacklist = hbData.blacklist;
            save();
          }
          if (Array.isArray(hbData?.protectedEquipItems)) {
            state.protectedEquipItems = hbData.protectedEquipItems
              .filter(x => x && (typeof x.name === 'string' || typeof x.basis === 'string' || typeof x.hash === 'string'))
              .slice(0, 60)
              .map(x => ({ basis: String(x.basis || '').trim(), name: String(x.name || '').trim(), hash: String(x.hash || '').trim(), at: Number(x.at) || Date.now() }));
            save();
          }
          remoteConnected = true;
          remoteLastFailAt = 0;
          rcStatus.textContent = `Conectado (${remoteCfg.botId}) · ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
        }
        else if (res.status === 409) {
          remoteConnected = false;
          remoteLastFailAt = Date.now();
          rcStatus.textContent = 'Perfil pendiente de vinculación o identidad distinta. Comprueba campaña y personaje en el gestor.';
        } else {
          remoteConnected = false;
          remoteLastFailAt = Date.now();
          rcStatus.textContent = `El gestor rechazó el enlace (${res.status || 'sin respuesta'}).`;
        }
      } catch {
        remoteConnected = false;
        remoteLastFailAt = Date.now();
        rcStatus.textContent = 'Gestor local no detectado en 127.0.0.1:47631.';
      }
    }
    async function pollRemoteCommands() {
      if (!remoteCfg.enabled || !ownerActive || !verified() || remoteBusy) return;
      remoteBusy = true;
      try {
        if (state.pendingGuildAck && verified()) {
          const pAck = state.pendingGuildAck;
          if (!await ackRemoteCommand(pAck.id, pAck.ok, pAck.detail, pAck.data || null)) return;
          if (state.pendingGuildAck === pAck) delete state.pendingGuildAck;
          save();
        }
        if (Array.isArray(state.pendingGuildAcks) && state.pendingGuildAcks.length && verified()) {
          while (state.pendingGuildAcks.length) {
            const pAck = state.pendingGuildAcks[0];
            if (!await ackRemoteCommand(pAck.id, pAck.ok, pAck.detail, pAck.data || null)) return;
            if (state.pendingGuildAcks[0] === pAck) state.pendingGuildAcks.shift();
            save();
          }
        }
        const res = await fetch(`${remoteApiBase}/api/bot/commands/pending?target=${encodeURIComponent(remoteCfg.botId)}&server=${encodeURIComponent(host.split('.')[0])}&character=${encodeURIComponent(accountName)}`, {
          method: 'GET',
          mode: 'cors',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return;
        const data = await res.json();
        const commands = Array.isArray(data.commands) ? data.commands : [];
        for (const cmd of commands) {
          if (!verified()) break;
          // Mantener en cola las operaciones que compiten por inventario. No
          // marcarlas como recibidas hasta que termine la operación anterior.
          if (state.remoteMercCycleTx && cmd.id!==state.remoteMercCycleTx.cmdId && ['mercenary_cycle','package_equipment','equip_item','scan','snapshot','auction_bid','set_merc_role'].includes(cmd.action)) continue;
          if (state.remotePackageTx && cmd.id!==state.remotePackageTx.cmdId && ['mercenary_cycle','package_equipment','equip_item','scan','snapshot','auction_bid','set_merc_role'].includes(cmd.action)) continue;
          let attempt;
          try { attempt = remoteCommandStart(cmd.id); } catch { break; }
          if (!attempt.fresh) {
            try { const result = JSON.parse(attempt.value); if (typeof result.ok === 'boolean') await ackRemoteCommand(cmd.id, result.ok, result.detail || '', result.data || null); } catch {}
            continue;
          }
          if (cmd.action === 'pause') {
            state.running = false;
            state.message = 'Pausado por orden remota.';
            log('Bot pausado desde control remoto.', 'warn');
            save(); renderStatus();
            await ackRemoteCommand(cmd.id, true, 'Bot pausado.');
          } else if (cmd.action === 'resume') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else {
              state.running = true;
              delete state.preparingSleep;
              state.message = 'Reanudado por orden remota.';
              log('Bot reanudado desde control remoto.');
              save(); renderStatus(); combatTick();
              await ackRemoteCommand(cmd.id, true, 'Bot reanudado.');
            }
          } else if (cmd.action === 'unstick') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else {
              state.routeCooldownUntil = 0;
              state.expeditionRouteRetryAt = 0;
              state.dungeonRouteRetryAt = 0;
              state.pveNavLockUntil = 0;
              state.dungeonCombatUnknown = false;
              if (state.dungeonReset && BUILD_CONFIG.dungeon?.id && state.dungeonReset.dungeonId !== BUILD_CONFIG.dungeon.id) {
                state.dungeonReset = null;
                state.dungeonLosses = null;
              }
              state.forgeNextAt = 0;
              state.trainingNextAt = 0;
              state.trainingRetryAt = 0;
              state.bot24hScrollRetryAt = 0;
              state.bot24hFinanceRetryAt = 0;
              delete state.bot24hScrollCheckedBags;
              delete state.bot24hFreeScrollBag;
              delete state.scrollGcaWaitAt;
              delete state.fullSellShops;
              delete state.bot24hBlockedScrolls;
              delete state.bot24hBlockedScrollsAt;
              delete state.unknownPackageFood;
              delete state.unknownHealFood;
              if (state.bot24hScrollTx && state.bot24hScrollTx.stage !== 'npcSold' && Date.now() - Number(state.bot24hScrollTx.at || 0) > 120000) delete state.bot24hScrollTx;
              if (state.smeltTx?.blocked && (['Coste, saldo o vista previa no verificables.', 'Objeto o hueco no verificable antes del arrastre.', 'Arrastre a fundición sin confirmar.', 'El hueco cambió antes de fundir.', 'Búsqueda de paquetes sin confirmar.', 'Paquetes o baúl II no disponibles.', 'Traslado a baúl II sin confirmar; no repetiré.', 'Operación sin confirmar; revisión necesaria.', 'Recogida de recursos sin confirmar.'].includes(state.smeltTx.problem) || (state.smeltTx.problem === 'No se pudo abrir la página necesaria.' && state.smeltTx.stage !== 'rent') || (state.smeltTx.stage === 'rent' && state.smeltTx.problem === 'Inicio de fundición sin confirmar; no repetiré el pago.' && (BUILD_CONFIG.bot24h === true || (Number.isSafeInteger(state.smeltTx.cost) && state.smeltTx.cost > 0 && state.smeltTx.cost <= 10000))))) { delete state.smeltTx; state.smeltNextAt = 0; }
              if (state.guildTransferTx?.blocked) { delete state.guildTransferTx; delete state.gsTriedBags; state.guildStorageNextAt = 0; }
              if (state.storeMaterialsTx && (state.storeMaterialsTx.blocked || state.storeMaterialsTx.stage !== 'awaitStore' || Date.now() - Number(state.storeMaterialsTx.at || 0) > 60000)) { delete state.storeMaterialsTx; }
              delete state.mainStoreInvPending;
              if (state.repairTx?.blocked && ['Vista previa de pieza no confirmada.', 'Ranura original ocupada.', 'Tiempo agotado con pieza pendiente.', 'Envío al paquete sin confirmar.'].includes(state.repairTx.problem)) {
                const p = state.repairTx.problem, st = state.repairTx.stage;
                state.repairTx.blocked = false;
                if (p === 'Envío al paquete sin confirmar.') state.repairTx.stage = 'awaitPackage';
                else if (p !== 'Tiempo agotado con pieza pendiente.') state.repairTx.stage = 'restore';
                else if (['crafting', 'package', 'awaitPackage'].includes(st)) state.repairTx.stage = 'crafting';
                else if (['search', 'find', 'collect'].includes(st)) state.repairTx.stage = 'search';
                else if (['equip', 'verifyEquip'].includes(st)) state.repairTx.stage = state.repairTx.newHash ? 'equip' : 'search';
                else if (st !== 'workbench') state.repairTx.stage = 'restore';
                state.repairTx.at = Date.now(); state.repairTx.actionAt = Date.now(); delete state.repairTx.problem;
              }
              if (state.remotePackageTx && Date.now() - Number(state.remotePackageTx.at || 0) > 300000) delete state.remotePackageTx;
              if (state.remoteMercCycleTx && Date.now() - Number(state.remoteMercCycleTx.at || 0) > 300000) delete state.remoteMercCycleTx;
              if (state.remoteAuctionBidTx && Date.now() - Number(state.remoteAuctionBidTx.at || 0) > 120000) delete state.remoteAuctionBidTx;
              delete state.remoteScanQueue;
              delete state.remoteScanProgress;
              delete state.remoteScanProblem;
              delete state.remoteScanBagsDone;
              delete state.remoteScanAck;
              delete state.preparingSleep;
              state.message = 'Desatasco ejecutado; operaciones inciertas conservadas.';
              log('Desatasco seguro ejecutado desde control remoto.');
              save(); renderStatus(); combatTick();
              await ackRemoteCommand(cmd.id, true, 'Bloqueos transitorios limpiados.');
            }
          } else if (cmd.action === 'pray') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else {
              state.templePrayReason = 'remote';
              state.templePrayUntil = Date.now() + 60 * 60 * 1000;
              state.templePrayRetryAt = 0;
              state.remoteTask = { kind: 'pray', until: Date.now() + 90000 };
              save();
              combatTick();
              await ackRemoteCommand(cmd.id, true, 'Enviado a rezar al Inframundo (~1 h).');
            }
          } else if (cmd.action === 'snapshot') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else if (state.remotePackageTx || state.remoteScanQueue?.length || state.remoteEquipTx || state.remoteAuctionBidTx || state.remoteMercRoleTx || state.forgeRecoveryTx && !state.forgeRecoveryTx.blocked && !state.forgeRecoveryTx.finished) {
              await ackRemoteCommand(cmd.id, false, 'Otra operación remota está en curso.');
            } else {
              state.remoteSnapshotRequested = true;
              delete state.remoteScanProblem;
              delete state.remoteScanProgress;
              state.remoteScanQueue = ['overview_discover'];
              save();
              await ackRemoteCommand(cmd.id, true, 'Escaneando Gladiador y mercenarios para volcado completo.');
              runRemoteScanStep();
            }
          } else if (cmd.action === 'scan') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else if (state.remotePackageTx || state.remoteScanQueue?.length || state.remoteEquipTx || state.remoteAuctionBidTx || state.remoteMercRoleTx || state.forgeRecoveryTx && !state.forgeRecoveryTx.blocked && !state.forgeRecoveryTx.finished) {
              await ackRemoteCommand(cmd.id, false, 'Otra operación remota está en curso.');
            } else {
              const allowedScan = new Set(['packages', 'packages_gear', 'packages_f1', 'packages_f2', 'packages_f3', 'packages_f4', 'packages_f5', 'packages_f6', 'packages_f8', 'packages_f9', 'forge', 'smeltery', 'storage', 'guildStorage', 'auction', 'auction_mercs', 'auction_contracts', 'auction_messages', 'bags', 'overview_discover']);
              const reqPages = Array.isArray(cmd.params?.pages) ? cmd.params.pages.map(p => p === 'overview' ? 'overview_discover' : String(p || '')).filter(p => allowedScan.has(p)) : [];
              const pages = reqPages.length ? reqPages : ['packages', 'forge', 'smeltery', 'storage', 'overview_discover'];
              state.remoteScanQueue = [...pages];
              delete state.remoteScanProblem;
              delete state.remoteScanProgress;
              state.remoteScanAck = { id: cmd.id, pages: [...pages] };
              save();
              runRemoteScanStep();
            }
          } else if (cmd.action === 'auction_bid') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else {
              const p = cmd.params && typeof cmd.params === 'object' ? cmd.params : {};
              if (!p.auctionId) {
                await ackRemoteCommand(cmd.id, false, 'Falta auctionId.');
              } else if (state.remotePackageTx || state.remoteAuctionBidTx || state.remoteScanQueue?.length) {
                await ackRemoteCommand(cmd.id, false, 'Hay una puja o escaneo remoto pendiente.');
              } else {
                state.remoteAuctionBidTx = { cmdId: cmd.id, auctionId: String(p.auctionId), ttype: p.ttype || 'gladiator', maxBid: p.maxBid != null ? Number(p.maxBid) : null, basis: p.basis || null, goldReserve: p.goldReserve != null ? Number(p.goldReserve) : 5000, at: Date.now() };
                log('Subasta remota: orden recibida para #' + String(p.auctionId).slice(0, 30) + '.');
                save(); combatTick();
              }
            }
          } else if (cmd.action === 'equip_item' && cmd.params?.mode === 'gold_cycle_authorize') {
            const p=cmd.params,t=state.goldTx,phase=p.phase,priorPermit=t?.backendPermit;
            if(captcha())await ackRemoteCommand(cmd.id,false,'CAPTCHA activo; requiere intervención humana.');
            else if(!applyGoldBackendAuthorization(t,p))await ackRemoteCommand(cmd.id,false,'Etapa o evidencia de oro no coinciden.');
            else {save();let persisted;try{persisted=JSON.parse(localStorage.getItem(KEY)||'{}').goldTx}catch{};if(persisted?.flowId===p.flowId && persisted.backendPermit===phase)await ackRemoteCommand(cmd.id,true,'Coordinación registrada; falta confirmar el efecto.',{outcome:'authorization_recorded',flowId:p.flowId,phase});else {if(priorPermit===undefined)delete t.backendPermit;else t.backendPermit=priorPermit;await ackRemoteCommand(cmd.id,false,'No se pudo guardar la coordinación.');}}
          } else if (cmd.action === 'equip_item' && cmd.params?.mode === 'gold_sale_check') {
            const id=String(cmd.params.watchId||''),matches=(Array.isArray(state.goldSaleWatches)?state.goldSaleWatches:[]).filter(w=>w.id===id && w.stage==='await_sale');
            if(captcha())await ackRemoteCommand(cmd.id,false,'CAPTCHA activo; requiere intervención humana.');
            else if(!/^gold-\d{1,24}-\d{1,16}$/.test(id)||matches.length!==1)await ackRemoteCommand(cmd.id,false,'Seguimiento de venta no encontrado o ambiguo.');
            else {matches[0].nextAt=0;save();goldSaleWatchTick();await ackRemoteCommand(cmd.id,true,'Lectura de venta programada.',{outcome:'read_scheduled'});}
          } else if (cmd.action === 'equip_item' && cmd.params?.mode === 'gold_sale_reconcile') {
            if(captcha())await ackRemoteCommand(cmd.id,false,'CAPTCHA activo; requiere intervención humana.');
            else if(reconcileGoldSale(cmd.params))await ackRemoteCommand(cmd.id,true,'Venta reconciliada; compra original probable.',{outcome:'sale_reconciled',purchaseAttribution:'probable'});
            else await ackRemoteCommand(cmd.id,false,'Registro de oro o evidencia no coinciden; no se modificó.');
          } else if (cmd.action === 'equip_item' && cmd.params?.mode === 'mercenary_package_scan') {
            if(captcha())await ackRemoteCommand(cmd.id,false,'CAPTCHA activo; requiere intervención humana.');
            else if(state.remoteMercCycleTx||state.remotePackageTx||state.remoteEquipTx||state.remoteAuctionBidTx||state.remoteMercRoleTx||state.remoteScanQueue?.length)await ackRemoteCommand(cmd.id,false,'Otra operación remota está en curso.');
            else {state.remoteMercCycleTx={cmdId:cmd.id,stage:'scanMercPackages',effects:0,at:Date.now(),progressAt:Date.now()};log('Escaneo de mercenarios en paquetes: orden recibida.');save();combatTick();}
          } else if (cmd.action === 'equip_item' && cmd.params?.mode === 'mercenary_reconcile') {
            const p=cmd.params,u=state.remoteMercCycleUnresolved,keys=['puntos de vida','fuerza','destreza','agilidad','constitucion','carisma','inteligencia'];
            if(captcha())await ackRemoteCommand(cmd.id,false,'CAPTCHA activo; requiere intervención humana.');
            else if(state.remoteMercCycleTx||state.remotePackageTx||state.remoteEquipTx||state.remoteAuctionBidTx||state.remoteMercRoleTx||state.remoteScanQueue?.length)await ackRemoteCommand(cmd.id,false,'Otra operación remota está en curso.');
            else if(!u||!u.upgrade||u.cmdId!==p.originalCmdId||u.stage!=='verifyUpgradeScroll'||!u.roleAt||u.pending||u.candidate?.hash!==p.hash||!p.stats||!keys.every(k=>Number.isSafeInteger(p.stats[k])))await ackRemoteCommand(cmd.id,false,'Diario o atributos previos insuficientes para reconciliar.');
            else {state.remoteMercCycleTx={...u,cmdId:cmd.id,reconcileOriginalCmdId:u.cmdId,candidate:{...u.candidate,stats:Object.fromEntries(keys.map(k=>[k,p.stats[k]]))},stage:'reconcileSource',effects:0,at:Date.now(),progressAt:Date.now()};log('Reconciliación de mercenario ['+String(u.cmdId).slice(0,40)+']: comprobación de solo lectura.');save();combatTick();}
          } else if (cmd.action === 'mercenary_cycle' || (cmd.action === 'equip_item' && ['mercenary_cycle','mercenary_upgrade','mercenary_package_upgrade'].includes(cmd.params?.mode))) {
            const p=cmd.params && typeof cmd.params==='object'?cmd.params:{};
            if(captcha())await ackRemoteCommand(cmd.id,false,'CAPTCHA activo; requiere intervención humana.');
            else if(state.remoteMercCycleUnresolved)await ackRemoteCommand(cmd.id,false,'Existe un ciclo de mercenario sin resolver; consulta su diario.');
            else if(state.remoteMercCycleTx || state.remotePackageTx || state.remoteEquipTx || state.remoteAuctionBidTx || state.remoteMercRoleTx || state.remoteScanQueue?.length)await ackRemoteCommand(cmd.id,false,'Otra operación remota está en curso.');
            else if(!/^[3-6]$/.test(String(p.doll||'')) || !/^[1-8]$/.test(String(p.bag||'')) || !/^[1-8]$/.test(String(p.tempBag||'')) || Number(p.bag)===Number(p.tempBag) || !validItemHash(p.hash) || !/^15-\d+$/.test(String(p.basis||'')) || typeof p.name!=='string' || !p.name.trim() || !Number.isInteger(p.expectedGearCount) || p.expectedGearCount<0 || p.expectedGearCount>9)await ackRemoteCommand(cmd.id,false,'Identidad, baúles o recuento de equipo incompletos.');
            else if(['mercenary_upgrade','mercenary_package_upgrade'].includes(p.mode)&&(!p.original||typeof p.original.name!=='string'||!p.original.name.trim()||!/^15-\d+$/.test(p.original.basis||'')||!Number.isInteger(p.original.level)||p.original.level<1))await ackRemoteCommand(cmd.id,false,'Identidad del mercenario original incompleta.');
            else {const upgrade=['mercenary_upgrade','mercenary_package_upgrade'].includes(p.mode);state.remoteMercCycleTx={cmdId:cmd.id,doll:String(p.doll),bag:Number(p.bag),tempBag:Number(p.tempBag),hash:p.hash,basis:p.basis,name:p.name.trim().slice(0,100),expectedGearCount:p.expectedGearCount,upgrade,sourcePackage:p.mode==='mercenary_package_upgrade',expectedOriginal:upgrade?{name:p.original.name.trim().slice(0,100),basis:p.original.basis,level:p.original.level}:null,stage:'captureScroll',at:Date.now(),progressAt:Date.now(),effects:0};log('Ciclo mercenario ['+String(cmd.id).slice(0,40)+']: orden recibida.');save();combatTick();}
          } else if (cmd.action === 'package_equipment') {
            const p = cmd.params && typeof cmd.params === 'object' ? cmd.params : {};
            if (captcha()) await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            else if (state.remotePackageTx || state.remoteEquipTx || state.remoteAuctionBidTx || state.remoteMercRoleTx || state.remoteScanQueue?.length) await ackRemoteCommand(cmd.id, false, 'Otra operación remota está en curso.');
            else if (!validItemHash(p.hash) || !/^[1-8]$/.test(String(p.bag || '')) || !/^([1-6]|8|9|15)-\d+$/.test(String(p.basis || '')) || typeof p.name !== 'string' || !p.name.trim() || (p.destination && !['packages','bag'].includes(p.destination)) || (p.destination==='bag' && !/^[1-8]$/.test(String(p.destinationBag || '')))) await ackRemoteCommand(cmd.id, false, 'Identidad o destino de equipo incompleto.');
            else if ((state.remotePackageUnresolved || []).includes(p.hash) && p.reconcileOnly!==true) await ackRemoteCommand(cmd.id, false, 'Equipo con operación anterior incierta; no se repetirá.');
            else if (p.reconcileOnly===true && !(state.remotePackageUnresolved || []).includes(p.hash)) await ackRemoteCommand(cmd.id, false, 'No hay una operación incierta para este objeto.');
            else {
              state.remotePackageTx = { cmdId: cmd.id, hash: p.hash, bag: Number(p.bag), basis: p.basis, name: p.name.trim().slice(0, 100), reconcileOnly: p.reconcileOnly===true, destination: p.destination || 'packages', destinationBag: p.destination==='bag' ? Number(p.destinationBag) : null, stage: 'identify', at: Date.now() };
              log('Empaquetado [' + String(cmd.id).slice(0, 40) + ']: orden recibida.'); save(); combatTick();
            }
          } else if (cmd.action === 'equip_item') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else if (state.remotePackageTx) {
              await ackRemoteCommand(cmd.id, false, 'Empaquetado remoto en curso.');
            } else if (state.remoteScanQueue?.length) {
              await ackRemoteCommand(cmd.id, false, 'Escaneo remoto en curso.');
            } else {
              const p = cmd.params && typeof cmd.params === 'object' ? cmd.params : {};
              const nextTx = { cmdId: cmd.id, doll: String(p.doll || '1'), bag: p.bag ? Number(p.bag) : null, hash: p.hash || null, basis: p.basis || null, basisPrefix: p.basisPrefix || null, name: p.name || null, slot: p.slot ? String(p.slot) : null, allowPackages: p.allowPackages === true, at: Date.now() };
              if (state.remoteEquipTx) {
                if (!Array.isArray(state.remoteEquipQueue)) state.remoteEquipQueue = [];
                if (state.remoteEquipQueue.length < 8) state.remoteEquipQueue.push(nextTx);
                else { await ackRemoteCommand(cmd.id, false, 'Cola de equipo llena.'); continue; }
                save();
              } else {
                state.remoteEquipTx = nextTx;
                save(); combatTick();
              }
            }
          } else if (cmd.action === 'set_merc_role') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else if (state.remotePackageTx) {
              await ackRemoteCommand(cmd.id, false, 'Empaquetado remoto en curso.');
            } else if (state.remoteScanQueue?.length) {
              await ackRemoteCommand(cmd.id, false, 'Escaneo remoto en curso.');
            } else {
              const p = cmd.params && typeof cmd.params === 'object' ? cmd.params : {};
              if (state.remoteMercRoleTx) await ackRemoteCommand(cmd.id, false, 'Ya hay un cambio de rol pendiente.');
              else { state.remoteMercRoleTx = { cmdId: cmd.id, doll: String(p.doll || ''), role: String(p.role || ''), at: Date.now() }; log('Mercenario: cambio de rol solicitado para doll ' + state.remoteMercRoleTx.doll + '.'); save(); combatTick(); }
            }
          } else if (cmd.action === 'navigate') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else {
              const allowedMods = new Set(['overview', 'packages', 'forge', 'guildStorage', 'auction', 'market', 'arena', 'reports', 'missions', 'location', 'work', 'training', 'pantheon', 'guild', 'highscore', 'inventory']);
              const p = cmd.params && typeof cmd.params === 'object' ? cmd.params : {};
              const targetMod = String(p.mod || '').trim();
              const sh = params.get('sh') || (() => { try { return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href || '', location.href).searchParams.get('sh'); } catch { return ''; } })();
              if (!allowedMods.has(targetMod) || !sh) {
                await ackRemoteCommand(cmd.id, false, 'Módulo o sesión no válidos para navegar.');
              } else {
                const q = new URLSearchParams({ mod: targetMod, sh });
                if (typeof p.submod === 'string' && /^[a-z0-9_-]{1,32}$/i.test(p.submod)) q.set('submod', p.submod);
                if (p.doll !== undefined && /^[1-6]$/.test(String(p.doll))) q.set('doll', String(p.doll));
                if (p.f !== undefined && /^[a-z0-9_-]{1,16}$/i.test(String(p.f))) q.set('f', String(p.f));
                if (typeof p.qry === 'string' && p.qry.trim()) q.set('qry', p.qry.trim().slice(0, 60));
                const urlTarget = '/game/index.php?' + q.toString();
                await ackRemoteCommand(cmd.id, true, 'Navegando a ' + targetMod + (p.submod ? ':' + p.submod : '') + '.', { mod: targetMod, submod: p.submod || null });
                location.assign(urlTarget);
              }
            }
          } else if (cmd.action === 'forge_once') {
            const busy=state.repairTx||state.goldTx||state.smeltTx||state.foodBuyTx||state.npcFoodTx||state.auctionTx||state.pendingFight||state.pendingPve||state.pending||state.remoteTask||state.preparingSleep||state.remoteScanQueue?.length;
            const tx=cmd.params?.adoptOnly===true && typeof prepareForgeWatch==='function' ? prepareForgeWatch(cmd.params) : typeof prepareForgeCommand==='function' ? prepareForgeCommand(cmd.params) : null;
            if (cmd.params?.reconcileOnly === true) {
              if (cmd.params.confirmedManualSalvage === true) {
                const current=state.forgeRecoveryTx;
                const ok=!captcha() && !busy && !state.forgeReconcilePending && current?.blocked && !current.finished &&
                  current.server===host.split('.')[0] && current.character===accountName && cmd.params.server===current.server &&
                  cmd.params.character===current.character && cmd.params.slot===current.slot;
                if (ok) {state.forgeReconcilePending={server:current.server,character:current.character,params:cmd.params,requestedAt:Date.now()};save();}
                await ackRemoteCommand(cmd.id, Boolean(ok), ok ? 'Comprobación de recuperación manual programada; resultado pendiente.' : 'Reconciliación rechazada: identidad o disponibilidad sin confirmar.');
                if (ok) combatTick();
              } else {
                const ok=!captcha() && !busy && typeof reconcileManualForge==='function' && reconcileManualForge(state.forgeRecoveryTx,cmd.params);
                if (ok) renderStatus();
                await ackRemoteCommand(cmd.id, Boolean(ok), ok ? 'Forja anterior reconciliada con recuperación manual verificada.' : 'Reconciliación rechazada: identidad o recuperación sin confirmar.');
              }
            } else if (captcha() || busy || !tx || typeof queueForgeRecovery!=='function' || !queueForgeRecovery(tx)) {
              await ackRemoteCommand(cmd.id, false, 'Forja no iniciada: datos, identidad o disponibilidad sin confirmar.');
            } else {
              state.message=tx.adopted?'Forja experimental: verificando fabricación existente.':'Forja experimental: revisando paquetes antes de fabricar.';save();renderStatus();
              await ackRemoteCommand(cmd.id, true, tx.adopted?'Seguimiento preparado; identidad y resultado pendientes.':'Forja preparada; ejecución y resultado pendientes.');
              combatTick();
            }
          } else if (cmd.action === 'forge') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else if (typeof mergeConfigPatch === 'function' && typeof applyHotConfig === 'function') {
              const p = cmd.params && typeof cmd.params === 'object' ? cmd.params : {};
              const enableForge = p.enabled !== false;
              const patch = { modules: { forge: enableForge } };
              const forgePatch = {};
              for (const k of ['prefix', 'base', 'suffix', 'name', 'quality', 'goldReserve', 'maxSlots', 'maxRuns', 'storeSalvage']) {
                if (p[k] !== undefined) forgePatch[k] = p[k];
              }
              if (Object.keys(forgePatch).length) patch.forge = forgePatch;
              const merged = mergeConfigPatch(BUILD_CONFIG, patch, EXT_CATALOG);
              applyHotConfig(BUILD_CONFIG, state, merged, EXT_CATALOG, localStorage, extConfigStorageKey(host, accountName), log);
              if (enableForge) state.running = true;
              if (p.storeSalvage === false) delete state.forgeStorePackagesPending;
              state.forgeNextAt = 0;
              state.trainingNextAt = 0;
              state.trainingRetryAt = 0;
              state.bot24hScrollRetryAt = 0;
              state.bot24hFinanceRetryAt = 0;
              delete state.bot24hScrollCheckedBags;
              delete state.bot24hFreeScrollBag;
              delete state.scrollGcaWaitAt;
              delete state.fullSellShops;
              delete state.bot24hBlockedScrolls;
              delete state.bot24hBlockedScrollsAt;
              delete state.unknownPackageFood;
              delete state.unknownHealFood;
              if (state.bot24hScrollTx && state.bot24hScrollTx.stage !== 'npcSold' && Date.now() - Number(state.bot24hScrollTx.at || 0) > 120000) delete state.bot24hScrollTx;
              state.message = enableForge ? 'Herrería activada por orden remota.' : 'Herrería desactivada por orden remota.';
              save(); renderStatus();
              await ackRemoteCommand(cmd.id, true, state.message);
              combatTick();
            } else {
              await ackRemoteCommand(cmd.id, false, 'Control remoto de herrería solo disponible en modo extensión.');
            }
          } else if (['guild_deposit', 'guild_withdraw', 'guild_relay'].includes(cmd.action)) {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else {
              const p = cmd.params && typeof cmd.params === 'object' ? cmd.params : {};
              if (state.guildTransferTx || p.server !== undefined && p.server !== host.split('.')[0] || p.character !== undefined && p.character !== accountName || !((typeof p.hash === 'string' && /^[a-z0-9_-]{8,128}$/i.test(p.hash)) || (typeof p.basis === 'string' && /^\d+-\d+$/.test(p.basis))) ||
                  !Number.isInteger(p.quality) || p.quality < -1 || p.quality > 4 || !Number.isSafeInteger(p.amount) || p.amount < 1 ||
                  !Number.isInteger(p.tab) || p.tab < 1 || p.tab > 8) {
                await ackRemoteCommand(cmd.id, false, 'Baúl: operación pendiente o identidad, calidad, cantidad y pestaña no verificables.');
                continue;
              }
              const mode = cmd.action === 'guild_deposit' ? 'deposit' : cmd.action === 'guild_withdraw' ? 'withdraw' : 'relay';
              state.guildTransferTx = {
                cmdId: cmd.id,
                mode,
                hintTab: Number.isInteger(Number(p.tab)) && Number(p.tab) >= 1 ? Number(p.tab) : null,
                hintX: Number.isInteger(Number(p.x)) && Number(p.x) >= 1 ? Number(p.x) : null,
                hintY: Number.isInteger(Number(p.y)) && Number(p.y) >= 1 ? Number(p.y) : null,
                spec: {
                  hash: typeof p.hash === 'string' ? p.hash : null,
                  basis: typeof p.basis === 'string' ? p.basis : null,
                  basisPrefix: typeof p.basisPrefix === 'string' ? p.basisPrefix : (!p.hash && !p.basis ? '18-' : null),
                  name: typeof p.name === 'string' ? p.name : null,
                  quality: p.quality !== undefined && p.quality !== null ? Number(p.quality) : null,
                  amount: Number.isInteger(Number(p.amount)) && Number(p.amount) >= 1 ? Number(p.amount) : 1,
                },
                at: Date.now(),
              };
              state.guildStorageNextAt = 0;
              state.message = 'Baúl alianza: orden remota (' + mode + ') iniciada.';
              save(); renderStatus();
              combatTick();
            }
          } else if (cmd.action === 'store_materials') {
            if (state.storeMaterialsTx && !state.storeMaterialsTx.blocked) {
              await ackRemoteCommand(cmd.id, false, 'Horreum: ya hay un almacenamiento en curso.');
              continue;
            }
            const p = cmd.params && typeof cmd.params === 'object' ? cmd.params : {};
            state.storeMaterialsTx = {
              cmdId: cmd.id,
              fromInventory: p.fromInventory !== false,
              fromPackages: p.fromPackages === true,
              stage: 'navigate',
              at: Date.now(),
            };
            state.message = 'Horreum: orden remota recibida.';
            save();
          } else if (cmd.action === 'smelt') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else {
              state.smeltNextAt = 0;
              if (state.smeltTx?.blocked) delete state.smeltTx;
              delete state.smeltDoneForEmptyPve;
              state.remoteTask = { kind: 'smelt', until: Date.now() + 90000 };
              state.message = 'Fundición modular solicitada por orden remota.';
              save(); renderStatus();
              combatTick();
              await ackRemoteCommand(cmd.id, true, 'Ciclo modular de fundición lanzado.');
            }
          } else if (cmd.action === 'auction') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else {
              state.auctionNextCheckAt = 0;
              state.remoteTask = { kind: 'auction', until: Date.now() + 90000 };
              state.message = 'Subasta modular solicitada por orden remota.';
              save(); renderStatus();
              combatTick();
              await ackRemoteCommand(cmd.id, true, 'Ciclo modular de subasta lanzado.');
            }
          } else if (cmd.action === 'guild_market_sell') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else {
              const p = cmd.params && typeof cmd.params === 'object' ? cmd.params : {};
              const hasId = (typeof p.basis === 'string' && /^18-\d+$/.test(p.basis)) || (typeof p.name === 'string' && p.name.trim().length > 0);
              const q = Number.isInteger(p.quality) ? p.quality : Number.isInteger(Number(p.quality)) ? Number(p.quality) : 0;
              const amt = Number(p.amount);
              const price = Number(p.price);
              if (state.guildMarketTx || (p.server !== undefined && p.server !== host.split('.')[0]) || (p.character !== undefined && p.character !== accountName) || !hasId || q < -1 || q > 4 || !Number.isInteger(amt) || amt < 1 || amt > 1000 || !Number.isSafeInteger(price) || price < 1) {
                await ackRemoteCommand(cmd.id, false, 'Mercado alianza (venta): parámetros inválidos u operación previa activa.');
                continue;
              }
              state.guildMarketTx = {
                cmdId: cmd.id,
                kind: 'sell',
                stage: 'pullStorage',
                basis: typeof p.basis === 'string' ? p.basis : null,
                name: typeof p.name === 'string' ? p.name.trim() : null,
                quality: q,
                amount: amt,
                price,
                duration: ['1', '2', '3'].includes(String(p.duration || '')) ? String(p.duration) : '3',
                at: Date.now(),
              };
              state.message = 'Mercado alianza: orden remota de venta recibida.';
              save(); renderStatus(); combatTick();
            }
          } else if (cmd.action === 'guild_market_buy') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else {
              const p = cmd.params && typeof cmd.params === 'object' ? cmd.params : {};
              const maxPrice = Number(p.maxPrice ?? p.price);
              const exactPrice = p.exactPrice != null ? Number(p.exactPrice) : (p.price != null ? Number(p.price) : null);
              if (state.guildMarketTx || (p.server !== undefined && p.server !== host.split('.')[0]) || (p.character !== undefined && p.character !== accountName) || typeof p.seller !== 'string' || !p.seller.trim() || !Number.isSafeInteger(maxPrice) || maxPrice < 1) {
                await ackRemoteCommand(cmd.id, false, 'Mercado alianza (compra): vendedor o precio máximo inválido u operación activa.');
                continue;
              }
              state.guildMarketTx = {
                cmdId: cmd.id,
                kind: 'buy',
                stage: 'scan',
                seller: p.seller.trim(),
                basis: typeof p.basis === 'string' && /^\d+-\d+$/.test(p.basis) ? p.basis : null,
                name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : null,
                quality: p.quality != null && Number.isInteger(Number(p.quality)) ? Number(p.quality) : null,
                minAmount: p.minAmount != null && Number.isInteger(Number(p.minAmount)) && Number(p.minAmount) >= 1 ? Number(p.minAmount) : 1,
                maxPrice,
                exactPrice: exactPrice != null && Number.isSafeInteger(exactPrice) && exactPrice >= 1 ? exactPrice : null,
                storeAfter: p.storeAfter !== false,
                at: Date.now(),
              };
              state.message = 'Mercado alianza: orden remota de compra recibida.';
              save(); renderStatus(); combatTick();
            }
          } else if (cmd.action === 'prepare_sleep') {
            const hasCritical = () => Boolean(state.repairTx || state.goldTx || state.foodBuyTx || state.npcFoodTx || (state.smeltTx && !state.smeltTx.blocked) || state.auctionTx);
            state.running = false;
            state.preparingSleep = Date.now();
            state.message = 'Preparando apagado seguro: cerrando operaciones en curso.';
            save(); renderStatus();
            const deadline = Date.now() + 45000;
            while (hasCritical() && Date.now() < deadline) {
              combatTick();
              await new Promise(r => setTimeout(r, 1500));
            }
            delete state.preparingSleep;
            const blockedCritical = hasCritical();
            state.message = blockedCritical
              ? 'Apagado seguro detenido: operación crítica aún pendiente.'
              : 'Apagado seguro completado; bot pausado.';
            save(); renderStatus();
            if (blockedCritical) {
              await ackRemoteCommand(cmd.id, false, 'Operación crítica aún pendiente (reparación/oro/subasta); no se cerró.');
            } else {
              await ackRemoteCommand(cmd.id, true, 'Sin operaciones críticas pendientes; listo para dormir.');
            }
          } else {
            await ackRemoteCommand(cmd.id, false, 'Acción no soportada en el navegador.');
          }
        }
        if (commands.length) await sendRemoteHeartbeat();
      } catch {
      } finally {
        remoteBusy = false;
      }
    }
    setTimeout(() => { captureLocalPassiveTelemetry(); if (!runRemoteScanStep()) { void sendRemoteHeartbeat(); } void pollRemoteCommands(); if (mod === 'overview') void sendOverviewSnapshot(Boolean(state.remoteSnapshotRequested)); }, 220);
    window.addEventListener('gladibot:dashboard-closed', () => { if (Array.isArray(state.remoteScanQueue) && state.remoteScanQueue.length) runRemoteScanStep(); });
    setInterval(() => { void sendRemoteHeartbeat(); }, 20000);
    setInterval(() => { if (Array.isArray(state.remoteScanQueue) && state.remoteScanQueue.length) runRemoteScanStep(); }, 1500);
    setInterval(() => { if (remoteCfg.enabled && ownerActive && mod === 'forge' && (sub === 'forge' || !sub) && !captcha()) captureLocalPassiveTelemetry(); }, 5000);
    setInterval(() => { void pollRemoteCommands(); }, 6000);
    let lastWorkerPollAt = 0, lastWorkerHbAt = 0;
    const wakeRemote = () => {
      const now = Date.now();
      if (now - lastWorkerPollAt >= 5500) { lastWorkerPollAt = now; void pollRemoteCommands(); }
      const hbCadence = remoteConnected ? 18000 : 5500;
      if (now - lastWorkerHbAt >= hbCadence) { lastWorkerHbAt = now; void sendRemoteHeartbeat(); }
    };
    window.addEventListener('visibilitychange', () => { if (!document.hidden) wakeRemote(); });
    window.addEventListener('online', () => { remoteLastFailAt = 0; wakeRemote(); });
    window.addEventListener('focus', () => { if (!remoteConnected) wakeRemote(); });
    try {
      const wUrl = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(1),5000);'], { type: 'text/javascript' }));
      const bgWorker = new Worker(wUrl);
      bgWorker.onmessage = () => {
        wakeRemote();
        if (ownerActive && (state.running || state.remoteMercCycleTx || state.remotePackageTx || state.remoteEquipTx || state.remoteAuctionBidTx || state.remoteMercRoleTx) && Date.now() - (state.lastMainTickAt || 0) >= 4500) {
          try { combatTick(); } catch {}
        }
      };
    } catch {}
  }
  let tabernaSyncMounted = false;
  let allianceChatMounted = false;
  let lastTabernaErrLogAt = 0;
  const logTabernaWarn = (msg) => {
    const now = Date.now();
    if (now - lastTabernaErrLogAt < 60000) return;
    lastTabernaErrLogAt = now;
    log('Taberna: ' + String(msg || 'error de conexión'), 'warn');
  };
  const tabernaFetch = async (url, options = {}) => {
    const hasExt = (typeof browser !== 'undefined' && typeof browser?.runtime?.sendMessage === 'function')
      || (typeof chrome !== 'undefined' && typeof chrome?.runtime?.sendMessage === 'function');
    if (!hasExt) return fetch(url, options);
    let resp = null;
    if (typeof browser !== 'undefined' && typeof browser?.runtime?.sendMessage === 'function') {
      resp = await browser.runtime.sendMessage({
        type: 'tabernaFetch',
        url,
        method: options?.method || 'GET',
        body: options?.body ?? null,
      });
    } else {
      resp = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(
          { type: 'tabernaFetch', url, method: options?.method || 'GET', body: options?.body ?? null },
          r => {
            if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
            resolve(r);
          }
        );
      });
    }
    if (!resp || resp.networkError === true) throw new Error('Sin conexión con taberna.yampi.eu.');
    return {
      ok: Boolean(resp.ok),
      status: Number(resp.status || 0),
      async json() { return JSON.parse(resp.text || '{}'); },
      async text() { return String(resp.text || ''); },
    };
  };
  const initTabernaSyncUI = () => {
    if (tabernaSyncMounted || BUILD_CONFIG.tabernaSync !== true) return;
    tabernaSyncMounted = true;
    const section = document.createElement('div');
    section.className = 'card';
    const explanation = document.createElement('p');
    explanation.className = 'small';
    explanation.textContent = 'Taberna: al pulsar se publican nombre, servidor y nivel en taberna.yampi.eu, visibles para todos. La identidad no se verifica.';
    const button = document.createElement('button'); button.className = 'btn'; button.textContent = 'Sincronizar con la taberna';
    const feedback = document.createElement('p'); feedback.className = 'small'; feedback.setAttribute('role','status');
    section.append(explanation,button,feedback); root.querySelector('.actions').after(section);
    const runTabernaSync = async (manual = false) => {
      if (!ownerActive || !verified() || captcha()) { if (manual) feedback.textContent='Abre Visión general y verifica el personaje antes de sincronizar.'; return; }
      const rawLevel = (document.querySelector('#header_values_level')?.textContent || '').trim();
      const level = /^\d{1,3}$/.test(rawLevel) ? Number(rawLevel) : 0;
      if (!level || level > 999) { if (manual) feedback.textContent='No se puede leer el nivel actual. Abre Visión general.'; return; }
      const key='gladibot.taberna.v1.'+host+'.'+encodeURIComponent(accountName.normalize('NFKC').trim().toLowerCase());
      const lastKey='gladibot.taberna.lastAt.v1.'+host+'.'+encodeURIComponent(accountName.normalize('NFKC').trim().toLowerCase());
      if (!manual) {
        try { const lastAt=Number(localStorage.getItem(lastKey)||0); if (lastAt && Date.now()-lastAt < 30*60*1000) return; } catch {}
      }
      let token;
      try {
        token=localStorage.getItem(key);
        if (!/^[a-f0-9]{64}$/.test(token || '')) { const bytes=new Uint8Array(32); crypto.getRandomValues(bytes); const hex='0123456789abcdef'; token=''; for (let i=0;i<bytes.length;i++) token+=hex[(bytes[i]>>>4)&15]+hex[bytes[i]&15]; localStorage.setItem(key,token); }
      } catch { if (manual) feedback.textContent='No se pudo guardar la clave local de sincronización.'; return; }
      button.disabled=true; if (manual) feedback.textContent='Sincronizando…';
      try {
        const response=await tabernaFetch('https://taberna.yampi.eu/api/sync',{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:accountName,server:host.split('.')[0],level,token,public:true}),signal:AbortSignal.timeout(15000)});
        const data=await response.json();
        if (response.ok && data.ok === true) {
          try { localStorage.setItem(lastKey, String(Date.now())); } catch {}
          feedback.textContent='Perfil enviado a la taberna.';
        } else if (manual) {
          feedback.textContent='No se pudo sincronizar (HTTP '+response.status+').';
        }
      } catch (e) { logTabernaWarn(e?.message || 'sin conexión al sincronizar'); if (manual) feedback.textContent='No se pudo conectar. Comprueba el navegador y vuelve a intentarlo.'; }
      finally { button.disabled=false; }
    };
    button.onclick = () => runTabernaSync(true);
    setTimeout(() => runTabernaSync(false), 1000);
  };
  initTabernaSyncUI();
  const initAllianceChatRuntime = () => {
    if (allianceChatMounted || BUILD_CONFIG.allianceChat !== true) return;
    allianceChatMounted = true;
    const chatApiBase = 'https://taberna.yampi.eu';
    const normAcc = encodeURIComponent(accountName.normalize('NFKC').trim().toLowerCase());
    const chatPrefKey = 'gladibot.allianceChat.v1.' + host + '.' + normAcc;
    const globalPrefKey = 'gladibot.globalChat.v1.' + host + '.' + normAcc;
    const chatSeenKey = 'gladibot.allianceChat.seen.v1.' + host + '.' + normAcc;
    const mailBaselineKey = 'gladibot.privateMail.baseline.v1.' + host + '.' + normAcc;
    const mailLastAtKey = 'gladibot.privateMail.lastAt.v1.' + host + '.' + normAcc;
    const outboxLastAtKey = 'gladibot.outbox.lastAt.v1.' + host + '.' + normAcc;
    let chatEnabled = true;
    let globalEnabled = true;
    try { const saved = localStorage.getItem(chatPrefKey); if (saved === '0') chatEnabled = false; } catch {}
    try { const savedG = localStorage.getItem(globalPrefKey); if (savedG === '0') globalEnabled = false; } catch {}
    const chatCard = document.createElement('div');
    chatCard.className = 'card';
    const chatHead = document.createElement('p');
    chatHead.className = 'small';
    const chatBtn = document.createElement('button');
    chatBtn.className = 'btn';
    const globalBtn = document.createElement('button');
    globalBtn.className = 'btn';
    const chatStatus = document.createElement('p');
    chatStatus.className = 'small';
    chatStatus.setAttribute('role', 'status');
    const renderChatCard = (note) => {
      chatHead.textContent = 'Chat y correo IA: ' + (chatEnabled ? 'Activo (@' + accountName + ' · Global ' + (globalEnabled ? 'ON' : 'OFF') + ')' : 'Pausado');
      chatBtn.textContent = chatEnabled ? 'Pausar chat/correo IA' : 'Activar chat/correo IA';
      globalBtn.textContent = globalEnabled ? 'Pausar Global (Todo)' : 'Activar Global (Todo)';
      if (note) chatStatus.textContent = note;
    };
    renderChatCard('Escuchando Alianza, Global (Todo) y correos nuevos.');
    chatCard.append(chatHead, chatBtn, globalBtn, chatStatus);
    root.querySelector('.actions').after(chatCard);
    chatBtn.onclick = () => {
      chatEnabled = !chatEnabled;
      try { localStorage.setItem(chatPrefKey, chatEnabled ? '1' : '0'); } catch {}
      renderChatCard(chatEnabled ? 'Activo para @' + accountName + ' y correos nuevos.' : 'Chat y correo IA en pausa.');
    };
    globalBtn.onclick = () => {
      globalEnabled = !globalEnabled;
      try { localStorage.setItem(globalPrefKey, globalEnabled ? '1' : '0'); } catch {}
      renderChatCard(globalEnabled ? 'Global (Todo) activo ante @' + accountName + '.' : 'Global (Todo) en pausa.');
    };

    const seenLines = new Set();
    const chatBootAt = Date.now();
    try {
      const savedSeen = JSON.parse(localStorage.getItem(chatSeenKey) || '[]');
      if (Array.isArray(savedSeen)) for (const k of savedSeen.slice(-250)) seenLines.add(k);
    } catch {}
    const persistSeen = () => {
      try { localStorage.setItem(chatSeenKey, JSON.stringify([...seenLines].slice(-250))); } catch {}
    };
    let outboxBusy = false;
    let mailBusy = false;
    const withTabernaLock = async (fn, ms = 15000) => {
      tabernaBusyUntil = Date.now() + ms;
      try { return await fn(); }
      finally { tabernaBusyUntil = 0; if (ownerActive && state.running) setTimeout(combatTick, 250); }
    };
    const escapedAcc = accountName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const mentionRe = new RegExp('(^|[\\s,.;:!?¿¡])@' + escapedAcc + '(?=$|[\\s,.;:!?¿¡])', 'i');
    const guildNameRe = new RegExp('(^|[\\s,.;:!?¿¡@])' + escapedAcc + '(?=$|[\\s,.;:!?¿¡])', 'i');
    const parseChatEntries = (channel, selector) => {
      const box = document.querySelector(selector);
      if (!box) return [];
      const rawNodes = [...box.children];
      const lines = rawNodes.length ? rawNodes.map(n => (n.textContent || '').replace(/\s+/g, ' ').trim()) : (box.textContent || '').split(/(?=\[?\d{2}:\d{2}(?::\d{2})?\]?\s)/);
      const out = [];
      for (const raw of lines) {
        const line = raw.replace(/\s+/g, ' ').trim();
        if (!line || /está conectado al chat|Bienvenido al chat|Miembros de la alianza|Miembros de tu Familia/i.test(line)) continue;
        const m = /^\[?(\d{2}:\d{2}(?::\d{2})?)\]?\s+([^:]{1,40}):\s+(.+)$/.exec(line);
        // Key omits HH:MM:SS because Gladiatus re-stamps replayed history with page-load time.
        if (m) out.push({ key: channel + '|' + m[2].trim().toLowerCase() + '|' + m[3].trim().toLowerCase(), time: m[1], author: m[2].trim(), text: m[3].trim() });
      }
      return out;
    };
    for (const entry of parseChatEntries('guild_chat', '#chat_guild')) seenLines.add(entry.key);
    for (const entry of parseChatEntries('global_chat', '#chat_general')) seenLines.add(entry.key);
    persistSeen();

    const readLiveState = () => ({
      level: Number((document.querySelector('#header_values_level')?.textContent || '').replace(/\D/g, '')) || undefined,
      gold: (document.querySelector('#sstat_gold_val')?.textContent || '').trim() || undefined,
      hp: (document.querySelector('#header_values_hp_percent')?.textContent || '').trim() || undefined
    });
    const currentSh = () => {
      const link = document.querySelector('#mainmenu a[href*="sh="], a[href*="mod=messages"][href*="sh="]');
      if (link) {
        try { const s = new URL(link.getAttribute('href'), location.href).searchParams.get('sh'); if (s) return s; } catch {}
      }
      return new URL(location.href).searchParams.get('sh') || '';
    };

    const flushOutbox = async (force = false) => {
      if (BUILD_CONFIG.allianceChat !== true || !chatEnabled || outboxBusy || !ownerActive || !verified() || captcha()) return;
      if (!force) {
        try { const lastAt = Number(localStorage.getItem(outboxLastAtKey) || 0); if (lastAt && Date.now() - lastAt < 6000) return; } catch {}
      }
      outboxBusy = true;
      try { localStorage.setItem(outboxLastAtKey, String(Date.now())); } catch {}
      await withTabernaLock(async () => {
        try {
          const res = await tabernaFetch(chatApiBase + '/api/outbox?character=' + encodeURIComponent(accountName) + '&server=' + encodeURIComponent(host.split('.')[0]), { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) });
          if (!res.ok) return;
          const data = await res.json();
          const item = Array.isArray(data.items) ? data.items.find(x => (x.channel === 'guild_chat' || (x.channel === 'global_chat' && globalEnabled) || x.channel === 'private_mail') && x.body) : null;
          if (!item) return;

          let delivered = false;
          if (item.channel === 'guild_chat' || item.channel === 'global_chat') {
            const isGlobal = item.channel === 'global_chat';
            const tabEl = document.querySelector(isGlobal ? '#tab_general' : '#tab_guild');
            const boxSel = isGlobal ? '#chat_general' : '#chat_guild';
            const wantWin = isGlobal ? 'general' : 'guild';
            const chatInput = document.querySelector('#chatInput');
            if (!tabEl || !chatInput || typeof window.chat?.sendMessage !== 'function') return;
            if (window.chat.aktWindow !== wantWin) { tabEl.click(); await new Promise(r => setTimeout(r, 300)); }
            if (window.chat.aktWindow !== wantWin) return;
            chatInput.focus();
            chatInput.value = item.body;
            window.chat.sendMessage();
            await new Promise(r => setTimeout(r, 1100));
            const boxText = (document.querySelector(boxSel)?.textContent || '').replace(/\s+/g, ' ');
            const snippet = String(item.body || '').replace(/\s+/g, ' ').trim().slice(0, 20);
            delivered = chatInput.value === '' && Boolean(snippet) && boxText.includes(snippet);
          } else if (item.channel === 'private_mail' && item.recipient) {
            const sh = currentSh();
            if (!sh || params.has('login')) return;
            const iframe = document.createElement('iframe');
            iframe.style.display = 'none';
            iframe.src = location.origin + '/game/index.php?mod=messages&submod=messageNew&sh=' + encodeURIComponent(sh);
            document.body.appendChild(iframe);
            try {
              await new Promise((resolve, reject) => {
                const t = setTimeout(() => reject(new Error('timeout')), 8000);
                iframe.onload = () => { clearTimeout(t); resolve(); };
                iframe.onerror = () => { clearTimeout(t); reject(new Error('error')); };
              });
              const form = iframe.contentDocument?.querySelector('#messageForm');
              if (form) {
                const rec = form.querySelector('input[name="messageRecipient"]');
                const sub = form.querySelector('input[name="messageSubject"]');
                const msg = form.querySelector('textarea[name="messageContent"]');
                const btn = form.querySelector('input[name="sent"]');
                if (rec && sub && msg && btn) {
                  rec.value = String(item.recipient).slice(0, 30);
                  sub.value = String(item.subject || 'Respuesta').slice(0, 30);
                  msg.value = String(item.body).slice(0, 3900);
                  const sentDone = new Promise(resolve => {
                    const t = setTimeout(() => resolve(false), 8000);
                    iframe.onload = () => { clearTimeout(t); resolve(true); };
                  });
                  btn.click();
                  if (await sentDone) {
                    const confirmText = iframe.contentDocument?.querySelector('#content')?.textContent || '';
                    delivered = /Tu mensaje ha sido enviado|message has been sent/i.test(confirmText);
                  }
                }
              }
            } finally {
              iframe.remove();
            }
          }

          await tabernaFetch(chatApiBase + '/api/outbox/ack', {
            method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ character: accountName, server: host.split('.')[0], id: item.id, status: delivered ? 'sent' : 'failed' }),
            signal: AbortSignal.timeout(10000)
          });
          renderChatCard(delivered ? (item.channel === 'private_mail' ? 'Correo respondido a ' + item.recipient + '.' : item.channel === 'global_chat' ? 'Mensaje enviado a Global (Todo).' : 'Mensaje enviado al chat de alianza.') : 'Envío no confirmado; marcado sin reintentar.');
        } catch (e) { logTabernaWarn(e?.message || 'error en outbox'); }
        finally { outboxBusy = false; }
      }, 15000);
    };

    const scanChatChannel = async (channel, selector) => {
      if (BUILD_CONFIG.allianceChat !== true || !chatEnabled || !ownerActive || !verified() || captcha()) return;
      if (channel === 'global_chat' && !globalEnabled) return;
      const entries = parseChatEntries(channel, selector);
      const fresh = entries.filter(e => !seenLines.has(e.key));
      if (!fresh.length) return;
      for (const e of fresh) seenLines.add(e.key);
      if (seenLines.size > 300) { const keep = [...seenLines].slice(-250); seenLines.clear(); for (const k of keep) seenLines.add(k); }
      persistSeen();
      // Ignore the initial 1.4s history replay burst when Gladiatus populates chat after page load.
      if (Date.now() - chatBootAt < 1400) return;
      const nameMatchRe = channel === 'guild_chat' ? guildNameRe : mentionRe;
      const target = fresh.find(e => e.author.toLowerCase() !== accountName.toLowerCase() && nameMatchRe.test(e.text));
      if (!target) return;
      renderChatCard('Mención de ' + target.author + (channel === 'global_chat' ? ' (Global)' : '') + '; consultando taberna…');
      await withTabernaLock(async () => {
        try {
          const res = await tabernaFetch(chatApiBase + '/api/chat/trigger', {
            method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              character: accountName,
              channel,
              server: host.split('.')[0],
              author: target.author,
              time: target.time,
              text: target.text,
              recentMessages: entries.slice(-6).map(x => ({ author: x.author, text: x.text })),
              state: readLiveState()
            }),
            signal: AbortSignal.timeout(20000)
          });
          const data = await res.json();
          if (data.queuedId) {
            renderChatCard('Respuesta encolada (' + (channel === 'global_chat' ? 'Global' : 'turno ' + (data.chainDepth || 1)) + ').');
            setTimeout(() => flushOutbox(true), 400);
          } else if (data.deduplicated) {
            renderChatCard('Mención ya procesada (sin duplicar).');
          } else if (data.skipped === 'chain_limit' || data.skipped === 'global_no_bot_chain') {
            renderChatCard('Tope anti-bucle alcanzado; esperando a un jugador.');
          }
        } catch (e) { logTabernaWarn(e?.message || 'error en trigger de chat'); renderChatCard('No se pudo contactar con taberna.yampi.eu.'); }
      }, 15000);
    };
    const scanAllChats = async () => {
      await scanChatChannel('guild_chat', '#chat_guild');
      await scanChatChannel('global_chat', '#chat_general');
    };

    const scanPrivateMail = async (force = false) => {
      if (BUILD_CONFIG.allianceChat !== true || !chatEnabled || mailBusy || !ownerActive || !verified() || captcha() || params.has('login')) return;
      if (!force) {
        try { const lastAt = Number(localStorage.getItem(mailLastAtKey) || 0); if (lastAt && Date.now() - lastAt < 25000) return; } catch {}
      }
      const sh = currentSh();
      if (!sh) return;
      mailBusy = true;
      try { localStorage.setItem(mailLastAtKey, String(Date.now())); } catch {}
      await withTabernaLock(async () => {
        try {
          const res = await fetch(location.origin + '/game/index.php?mod=messages&submod=messageShow&folder=0&sh=' + encodeURIComponent(sh), { credentials: 'same-origin', redirect: 'manual', signal: AbortSignal.timeout(15000) });
          if (res.type !== 'basic' || res.status !== 200) return;
          const html = await res.text();
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const boxes = [...doc.querySelectorAll('#content form .message_box')].slice(0, 30);
          const messages = [];
          for (const box of boxes) {
            const cb = box.querySelector('input[type="checkbox"][name="x[]"]');
            if (!cb?.value) continue;
            const subj = box.querySelector('.messageSubject');
            const playerLink = subj?.querySelector('a[href*="mod=player"]');
            const isSystem = !playerLink;
            const author = playerLink ? playerLink.textContent.trim() : 'Sistema';
            const titleRaw = (subj?.querySelector('.message_box_title')?.textContent || subj?.textContent || '').replace(/\s+/g, ' ').trim();
            const bodyRaw = isSystem ? '' : (box.querySelector('.message_box_content')?.textContent || '').replace(/\s+/g, ' ').trim();
            messages.push({ externalId: cb.value, channel: 'private_mail', author, subject: titleRaw.slice(0, 140), body: bodyRaw.slice(0, 900), isSystem });
          }
          let baseline = false;
          try { baseline = localStorage.getItem(mailBaselineKey) !== '1'; } catch {}
          const syncRes = await tabernaFetch(chatApiBase + '/api/inbox/sync', {
            method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ character: accountName, server: host.split('.')[0], baseline, state: readLiveState(), messages }),
            signal: AbortSignal.timeout(20000)
          });
          if (!syncRes.ok) { logTabernaWarn('inbox HTTP ' + syncRes.status); return; }
          const syncData = await syncRes.json();
          if (baseline && syncData.ok) {
            try { localStorage.setItem(mailBaselineKey, '1'); } catch {}
            renderChatCard('Bandeja inicializada (solo responderá correos nuevos).');
          } else if (Array.isArray(syncData.queuedMailIds) && syncData.queuedMailIds.length) {
            renderChatCard('Correo nuevo encolado; enviando respuesta…');
            setTimeout(() => flushOutbox(true), 400);
          }
        } catch (e) { logTabernaWarn(e?.message || 'error leyendo bandeja'); }
        finally { mailBusy = false; }
      }, 15000);
    };

    const chatBoxNode = document.querySelector('#chat_guild');
    if (chatBoxNode) {
      const chatObs = new MutationObserver(() => { scanChatChannel('guild_chat', '#chat_guild'); });
      chatObs.observe(chatBoxNode, { childList: true, subtree: true });
    }
    const globalBoxNode = document.querySelector('#chat_general');
    if (globalBoxNode) {
      const globalObs = new MutationObserver(() => { scanChatChannel('global_chat', '#chat_general'); });
      globalObs.observe(globalBoxNode, { childList: true, subtree: true });
    }
    setTimeout(scanAllChats, 1600);
    setInterval(scanAllChats, 4000);
    setTimeout(() => flushOutbox(false), 900);
    setInterval(() => flushOutbox(false), 10000);
    setTimeout(() => scanPrivateMail(false), 1400);
    setInterval(() => scanPrivateMail(false), 45000);
  };
  if (BUILD_CONFIG.allianceChat === true) initAllianceChatRuntime();
  window.__GLADIBOT_SYNC_TABERNA_RUNTIME__ = () => {
    initTabernaSyncUI();
    if (BUILD_CONFIG.allianceChat === true) initAllianceChatRuntime();
  };
  $('.subtitle').textContent = accountName + ' · ' + host.split('.')[0] + ' · ' + Object.entries(BUILD_CONFIG.modules).filter(([,enabled])=>enabled).map(([name])=>name).join(', ');
  const uiState = loadUI();
  let tabName = uiState.tab;
  let contentKey = '';
  let resetConfirmation = false;
  $('.shell').classList.toggle('minimized', uiState.minimized);
  $('.min').textContent = uiState.minimized ? '+' : '−';
  $('.min').setAttribute('aria-label',uiState.minimized?'Abrir panel':'Minimizar panel');
  root.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active', x.dataset.tab === tabName));
  const observer = new MutationObserver(() => { if (ownerActive && !panel.isConnected && document.body) document.body.append(panel); });
  observer.observe(document.body, {childList:true});
  observer.observe(document.documentElement, {childList:true});
  function renderStatus() {
    $('.dot').classList.toggle('on', ownerActive && !!state.running && verified());
    const setText = (selector, value) => { const node=$(selector); if (node.textContent !== value) node.textContent=value; };
    setText('.status-title', !ownerActive ? 'En pausa: beta controla la cuenta' : !state.running ? 'Misiones detenidas' : !verified() ? 'Identidad pendiente' : 'Misiones y combate activos');
    setText('.message', !ownerActive ? 'El bot principal retomará el control al detener la beta.' : !verified() ? 'Visita Visión general para verificar el personaje.' : state.message || (state.running ? 'Revisando misiones disponibles.' : 'Activa la revisión cuando quieras comenzar.'));
    setText('.toggle', state.running ? 'Detener bot' : 'Activar bot');
    $('.go').classList.toggle('hidden', mod === 'quests');
    if (!uiState.minimized) renderContent();
  }
  $('.toggle').onclick = () => {
    if (!ownerActive) return;
    if (state.running) return stop('Misiones detenidas por el jugador.');
    if (!verified() || captcha()) return stop('Abre Visión general para verificar identidad; comprueba que no haya CAPTCHA.');
  state.running = true; delete state.preparingSleep; state.lastNavigationAt = 0; state.pveWatch={}; state.message = 'Misiones y combate activados.'; log('Bot activado.'); save(); renderStatus();
    setTimeout(combatTick, 300);
  };
  $('.go').onclick = () => { const link = document.querySelector('#mainmenu a[href*="mod=quests"]'); if (link && visible(link) && !captcha() && verified()) link.click(); else stop('No se pudo abrir el Panteón. Verifica la cuenta.'); };
  $('.min').onclick = () => { const small = $('.shell').classList.toggle('minimized'); uiState.minimized=small; saveUI(uiState); $('.min').textContent = small ? '+' : '−'; $('.min').setAttribute('aria-label',small?'Abrir panel':'Minimizar panel'); if (!small) renderContent(); };
  root.querySelectorAll('.tab').forEach(button => button.onclick = () => { resetConfirmation=false; tabName = button.dataset.tab; uiState.tab=tabName; saveUI(uiState); contentKey=''; root.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===button)); renderContent(); });
  function textElement(tag, cls, text) { const node=document.createElement(tag); node.className=cls; node.textContent=text; return node; }
  function exportRivalHistory(records) {
    const fields=['name','server','mode','level','rivalLevel','result','gold','damageEstimate','experience','source','at'];
    const entries=records.map(record=>Object.fromEntries(fields.filter(key=>Object.hasOwn(record,key)).map(key=>[key,record[key]])));
    const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,records:entries},null,2)],{type:'application/json'}));
    const link=document.createElement('a'); link.href=url; link.download='historial-rivales.json'; link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function renderContent() {
    // Records and stats events are append-only until total reset, which clears contentKey.
    const data = tabName === 'overview' ? [state.records.length,state.goldEnabled,state.goldTx,state.goldPreviousReview,state.foodBuyTx,state.smeltTx,state.dungeonCombatUnknown,state.turmaParticipation,state.turmaCheckRequested,mod,document.querySelector('#cooldown_bar_ct')?.textContent,document.querySelector('#cooldown_bar_expedition')?.textContent,document.querySelector('#cooldown_bar_dungeon')?.textContent,document.querySelector('#quest_header_cooldown')?.textContent,(mod==='quests' ? document.querySelector('#content')?.textContent : '')?.match(/Misiones aceptadas:\s*\d+\s*\/\s*\d+/i)?.[0],document.querySelector('#mainmenu a[href*="mod=quests"]')?.textContent] : tabName === 'stats' ? [state.records.length,state.statsEvents.length,state.statsStartedAt] : tabName === 'log' ? state.logs : [state.records.length,state.rivalSnapshot,mod];
    const signature = JSON.stringify([tabName,data]);
    if (signature === contentKey || (root.activeElement && $('.content').contains(root.activeElement))) return;
    contentKey=signature;
    const content=$('.content'); content.replaceChildren();
    if (tabName === 'overview') {
      const current = mod === 'quests' ? (document.querySelector('#content')?.textContent.match(/Misiones aceptadas:\s*\d+\s*\/\s*\d+/i)?.[0] || 'Panteón abierto') : 'Abre el Panteón para gestionar misiones';
      const ct=document.querySelector('#cooldown_bar_ct')?.textContent.trim() || 'No disponible';
      const questLink=document.querySelector('#mainmenu a[href*="mod=quests"]');
      const questState=questLink?.textContent.trim() || 'Estado no visible';
      const expedition=document.querySelector('#cooldown_bar_expedition')?.textContent.trim() || 'No disponible';
      const dungeon=document.querySelector('#cooldown_bar_dungeon')?.textContent.trim() || 'No disponible';
      content.append(textElement('div','sectionlabel','Cola de tareas'),textElement('div','card name','Arena: '+(BUILD_CONFIG.modules.arenaCircus && BUILD_CONFIG.pvp?.arena!==false ? 'Activada' : 'Desactivada')),textElement('div','card name','Circo: '+(BUILD_CONFIG.modules.arenaCircus && BUILD_CONFIG.pvp?.turma!==false ? ct : 'Desactivado')),textElement('div','card name','Misiones: '+questState),textElement('div','card name','Expedición: '+expedition),textElement('div','card name','Mazmorra: '+dungeon),textElement('p','small','Alterna los encuentros disponibles y revisa misiones durante las esperas.'));
      if (BUILD_CONFIG.modules.arenaCircus && (BUILD_CONFIG.pvp?.blacklistOnly === true || (Array.isArray(state.sharedBlacklist?.targets) && state.sharedBlacklist.targets.length))) {
        const blTargets = Array.isArray(state.sharedBlacklist?.targets) ? state.sharedBlacklist.targets : [];
        const hitsMap = state.blacklistHits && typeof state.blacklistHits === 'object' ? state.blacklistHits : {};
        const hitSummary = blTargets.map(t => {
          const h = hitsMap[String(t || '').trim().toLocaleLowerCase()];
          return t + ': ' + (h?.count || 0) + ' ataques';
        }).join(' · ');
        content.append(
          textElement('div', 'sectionlabel', 'Lista Negra (' + host.split('.')[0] + ')'),
          textElement('div', 'card small', BUILD_CONFIG.pvp?.blacklistOnly === true ? (hitSummary || 'Activa · esperando objetivos del gestor.') : 'Desactivada para este bot (' + (hitSummary || 'sin objetivos') + ').')
        );
      }
      if (BUILD_CONFIG.modules.arenaCircus && BUILD_CONFIG.pvp?.turma!==false) {
        const participation=state.turmaParticipation;
        content.append(textElement('p','small',participation ? 'Turma: '+participation.status+' · comprobado '+new Date(participation.checkedAt).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})+(participation.status==='pasivo' ? ' · Turma aplazado hasta nueva comprobación.' : '.') : 'Estado de Turma aún no comprobado.'));
        const recheck=textElement('button','btn','Comprobar estado de Turma');
        recheck.onclick=()=>{if(!ownerActive || !verified() || captcha())return;state.turmaCheckRequested=true;state.turmaCheckRetryAt=0;state.message='Comprobación de Turma solicitada.';save();contentKey='';recheck.blur();renderContent();if(state.running)setTimeout(combatTick,300);};
        content.append(recheck);
      }
      content.append(textElement('div','sectionlabel','Ubicación'),textElement('div','card name',current));
      if (BUILD_CONFIG.modules.auction) content.append(textElement('div','sectionlabel','Subastas x5'),textElement('div','card small',auctionStatusSummary()));
      if (state.dungeonCombatUnknown) content.append(textElement('p','small','Resultado de mazmorra desconocido; se reanudará automáticamente.'));
      if (BUILD_CONFIG.modules.guildGold || BUILD_CONFIG.modules.foodMarket || BUILD_CONFIG.remoteControl || state.goldTx) {
        content.append(textElement('div','sectionlabel','Paquetes de oro'),textElement('p','small',state.goldTx?.manualReview ? 'Operación sin confirmar; continuará automáticamente.' : state.goldTx?.blocked ? 'Operación pendiente: volveré a comprobarla automáticamente.' : state.goldTx ? 'Operación en curso: '+state.goldTx.stage : BUILD_CONFIG.modules.guildGold ? 'Objetos de nivel 1 por más de 100.000; sin utilizables ni bienes de forja. Reserva 100.000 más tarifa; anuncios a 24 horas.' : 'Módulo no seleccionado en esta configuración.'));
        content.append(textElement('div','sectionlabel','Vendedores excluidos'),textElement('p','small','No comprar oro ni alimento a estos jugadores. Un nombre exacto por línea; se ignoran mayúsculas. Solo para este personaje y navegador.'));
        if (BUILD_CONFIG.marketProfile==='huggin') content.append(textElement('p','small','Perfil huggin activo: '+BUILD_CONFIG.blockedMarketSellers.join(', ')+'. Estas exclusiones se mantienen mientras uses este perfil.'));
        const sellerList=document.createElement('textarea');
        sellerList.setAttribute('aria-label','Jugadores excluidos de compras'); sellerList.rows=3;
        sellerList.style.cssText='width:100%;max-width:100%;padding:8px;color:#ece6d9;background:#151b23;border:1px solid #806c4d;border-radius:6px;font:inherit';
        sellerList.value=Array.isArray(state.blockedMarketSellers) ? state.blockedMarketSellers.join('\n') : '';
        const saveSellers=textElement('button','btn','Guardar exclusiones');
        saveSellers.onclick=()=>{if(!ownerActive)return;state.blockedMarketSellers=[...new Set(sellerList.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];save();state.message='Exclusiones de vendedores guardadas.';contentKey='';saveSellers.blur();renderStatus();};
        content.append(sellerList,saveSellers);
      }
      if (state.foodBuyTx?.stage==='buy') content.append(textElement('p','small','Compra de alimento pendiente: continuará automáticamente si no se confirma.'));
      if (['buy','verifyBuy'].includes(state.goldTx?.stage)) content.append(textElement('p','small','Compra pendiente: comprobaré automáticamente mercado y paquetes sin repetirla.'));
      if (BUILD_CONFIG.modules.smelting || state.smeltTx) content.append(textElement('div','sectionlabel','Fundición'),textElement('p','small',state.smeltTx?.blocked ? 'Bloqueada: '+state.smeltTx.problem : state.smeltTx ? 'Etapa: '+state.smeltTx.stage : 'Activa: '+(BUILD_CONFIG.smeltingPriority==='crystal'?'prioridad cristal':BUILD_CONFIG.smeltingPriority==='stamina'?'prioridad tintura':'equipo verde o azul')+'.'));
      if (BUILD_CONFIG.modules.repair || state.repairTx) content.append(textElement('div','sectionlabel','Reparación'),textElement('p','small',state.repairTx?.blocked ? 'Pendiente de comprobar automáticamente: '+state.repairTx.problem : state.repairTx ? 'Pieza pendiente: '+state.repairTx.item.name+' · '+state.repairTx.stage : 'Vigila refinamiento del personaje y usa baúl III.'));
      if (BUILD_CONFIG.modules.forge || state.forgeLoopTx) content.append(textElement('div','sectionlabel','Herrería'),textElement('p','small',state.forgeLoopTx ? 'Etapa: '+state.forgeLoopTx.stage : 'Receta: '+(BUILD_CONFIG.forge?.name||'(1lvl) Garrote')+' · Reserva: '+(BUILD_CONFIG.forge?.goldReserve??2000)+' oro'+(state.forgeStats ? ' · Forjados: '+(state.forgeStats.crafted||0)+' / Fallos: '+(state.forgeStats.failed||0) : '')+'.'));
      if (BUILD_CONFIG.modules.guildStorage || state.guildTransferTx) content.append(textElement('div','sectionlabel','Baúl de la alianza'),textElement('p','small',state.guildTransferTx ? 'Transferencia: '+state.guildTransferTx.mode : 'Rol: '+(BUILD_CONFIG.guildStorage?.role==='main'?'Main (recoge 18-*)':'Bot (deposita 18-*)')+'.'));
      if (BUILD_CONFIG.modules.training || state.trainingTx) content.append(textElement('div','sectionlabel','Entrenamiento'),textElement('p','small',state.trainingTx ? 'Entrenando '+state.trainingTx.name+' ('+state.trainingTx.stage+')' : state.bot24hScrollTx?.purpose==='training' ? 'Vendiendo pergamino: '+state.bot24hScrollTx.name : 'Activo ('+(BUILD_CONFIG.training?.priority||'cheapest')+(BUILD_CONFIG.training?.sellScrolls!==false?' · venta de pergaminos':'')+')'));
      if (Array.isArray(state.goldUnresolved) && state.goldUnresolved.length) content.append(textElement('p','small',state.goldUnresolved.length+' operación(es) antiguas sin confirmar; se excluyen objetos iguales.'));
      const timer = document.querySelector('#quest_header_cooldown')?.textContent.trim();
      if (timer) content.append(textElement('p','small',timer));
      content.append(textElement('div','sectionlabel','Qué hace'),textElement('p','small','Combate en Arena, Circo, expediciones y mazmorras; revisa misiones e intenta curarse al 40 %.'));
      content.append(textElement('div','sectionlabel','Registro de combate'),textElement('p','small',`${state.records.length} resultados guardados · Consulta la pestaña Rivales en Circo Turma.`));
      content.append(textElement('div','sectionlabel','Reinicio total'));
      if (resetConfirmation) {
        content.append(textElement('p','small','Se detendrá el bot y se borrarán los ciclos pendientes, historial y estadísticas; se conservan los vendedores excluidos de este personaje en este navegador. Revisa primero compras y anuncios: el juego no se reinicia y podrían repetirse operaciones al reactivar.'));
        const confirmReset=textElement('button','btn','Confirmar reinicio total');
        confirmReset.onclick=()=>{
          if (!ownerActive) return;
          state={blockedMarketSellers:state.blockedMarketSellers,running:false,goldEnabled:false,goldAutoDefaultV1:true,records:[],logs:[],statsEvents:[],statsStartedAt:Date.now(),message:'Reinicio total completado. Revisa el juego antes de activar el bot.'};
          log('Reinicio total solicitado por el jugador.','warn'); save(); resetConfirmation=false; contentKey=''; confirmReset.blur(); renderStatus();
        };
        const cancelReset=textElement('button','btn','Cancelar reinicio');
        cancelReset.onclick=()=>{resetConfirmation=false;contentKey='';cancelReset.blur();renderContent();};
        content.append(confirmReset,cancelReset);
      } else {
        const resetAll=textElement('button','btn','Reinicio total');
        resetAll.onclick=()=>{resetConfirmation=true;contentKey='';resetAll.blur();renderContent();};content.append(resetAll);
      }
    } else if (tabName === 'stats') {
      const stats=sessionStats(), total=stats.combatGold+stats.missionGold;
      content.append(textElement('div','sectionlabel','Sesión actual'),textElement('div','card name',`${total.toLocaleString('es-ES')} oro confirmado`),textElement('p','small',`Combates: ${stats.combatGold.toLocaleString('es-ES')} · Misiones no verificadas · ${stats.unknown} recompensas desconocidas`),textElement('p','small',`${stats.wins} victorias · ${stats.losses} derrotas · Desde ${new Date(state.statsStartedAt).toLocaleString('es-ES')}`));
      const reset=textElement('button','btn','Iniciar nueva sesión');reset.onclick=()=>{state.statsStartedAt=Date.now();log('Nueva sesión de estadísticas.');save();contentKey='';reset.blur();renderContent();};content.append(reset);
      content.append(textElement('p','small','Oro de combate leído del informe. Misiones sin confirmación positiva cuentan como desconocidas. Los registros anteriores no contienen importes históricos.'));
    } else if (tabName === 'log') {
      if (!state.logs.length) content.append(textElement('div','empty','Todavía no hay actividad registrada. Activa misiones para empezar.'));
      for (const item of state.logs) {const row=textElement('div','log','');row.append(textElement('span','time',new Date(item.at).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})),textElement('span','logtext',item.message));content.append(row);}
    } else {
      const items=rivals();
      const exportButton=textElement('button','btn','Exportar historial');
      exportButton.disabled=!state.records.length;
      exportButton.onclick=()=>exportRivalHistory(state.records);
      content.append(exportButton,textElement('p','small','La exportación contiene nombres de rivales y resultados; guárdala en un lugar privado.'));
      if (!items.length) { content.append(textElement('div','empty','Abre Circo Turma o Circo Provinciarum para ver los rivales de la lista actual.')); return; }
      const isLive=liveRivals().length > 0;
      content.append(textElement('p','small',isLive ? 'Lista actual. Resultados confirmados y anotaciones manuales; no garantizan victorias.' : `Última lista observada ${state.rivalSnapshot?.at ? new Date(state.rivalSnapshot.at).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'}) : ''}. La disponibilidad puede haber cambiado.`));
      rivalIndex.sync(state.records);
      for (const r of items) {
        const {wins,losses,total}=rivalIndex.get(r);
        const card=textElement('div','card',''), row=textElement('div','row',''), info=textElement('div','','');
        info.append(textElement('div','name',r.name),textElement('div','meta',`Nivel ${r.rivalLevel} · Provincia ${r.server}`)); row.append(info,textElement('span','tag',total?`${wins}V · ${losses}D · ${total} muestra${total===1?'':'s'}`:'Sin datos')); card.append(row);
        const actions=textElement('div','record','');
        for(const [label,result] of [['+ Victoria','win'],['+ Derrota','loss']]) {const b=textElement('button','',label);b.onclick=()=>{if(!verified()||captcha())return stop('Identidad no verificada o CAPTCHA.');state.records.push({...r,result,source:'manual',at:new Date().toISOString()});log(`${label.slice(2)} registrada: ${r.name}.`);save();contentKey='';b.blur();renderContent();};actions.append(b);}
        card.append(actions);content.append(card);
      }
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ownerActive) { combatTick(); renderStatus(); }
  });
  let panelTick=0;
  function runtimeErrorLocation(error) {
    // Solo nombres conocidos: nunca guardar mensaje, URL, cuenta ni pila completa.
    const stack=typeof error?.stack==='string' ? error.stack : '';
    const known=['safeRepairTick','repairTick','safeSmeltingTick','smeltingTick','safeForgeModuleTick','forgeModuleTick','safeGuildStorageTick','guildStorageModuleTick','safeTrainingTick','trainingTick','safeAutoSellTick','autoSellTick','safeGuildMarketCmdTick','guildMarketCmdTick','bot24hFinanceTick','foodMarketTick','npcFoodTick','goldTick','packageFoodTick','healTick','auctionTick','questTick','pveTick','pveStallTick','checkTurmaParticipation','templePrayTick','templeEndPrayerTick','combatTick'];
    const lines=stack.split('\n');
    for (const line of lines) {
      const match=line.match(/(?:^\s*at\s+|^)([A-Za-z][A-Za-z0-9_]*)\s*(?:@|\s*\()/);
      if (match && known.includes(match[1])) return match[1];
    }
    return '';
  }
  if(typeof goldSaleWatchTick==='function')setInterval(goldSaleWatchTick,20000);
  captureRivals(); renderStatus(); setTimeout(combatTick, 250); setInterval(() => {
    if (typeof state === 'object' && state) state.lastMainTickAt = Date.now();
    let failed=false;
    try {combatTick();} catch (error) {
      failed=true;
      if (ownerActive && state.running && Date.now()-(state.lastRuntimeErrorLogAt||0)>=60000) {
        state.lastRuntimeErrorLogAt=Date.now();const kind=/^[A-Za-z]+Error$/.test(error?.name || '') ? error.name : 'Error';
        const where=runtimeErrorLocation(error);
        state.message='Error interno ('+kind+(where ? ', '+where : '')+'); comprobando recuperación.';log(state.message,'warn');try {save();} catch {}
      }
    }
    stallRecoveryTick(failed);
    if (++panelTick%3===0 && document.visibilityState !== 'hidden') renderStatus();
  }, 1000);
  }
})();
