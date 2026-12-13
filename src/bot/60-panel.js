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
      if (typeof saved?.botId === 'string' && /^bot-(?:[2-9]|1[0-6])$/.test(saved.botId)) remoteCfg.botId = saved.botId;
    } catch {}
    const saveRemoteCfg = () => { try { localStorage.setItem(remotePrefKey, JSON.stringify(remoteCfg)); } catch {} };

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
    for (const id of Array.from({ length: 15 }, (_, i) => 'bot-' + (i + 2))) {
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
          const textParts = Array.isArray(row)
            ? row.filter((x, idx) => typeof x === 'string' && !(idx === row.length - 1 && row.length >= 2 && /^(?:#[0-9a-f]{3,8}|white|black|red|green|blue|lime|yellow|orange|purple|gray|grey|silver|gold|rgb\(.+\))$/i.test(x.trim())))
            : (typeof row === 'string' ? [row] : []);
          const line = textParts.join(' ').replace(/\s+/g, ' ').trim();
          if (!line || /^(?:nivel|level|valor|value)\b/i.test(line)) continue;
          stats.push(line.slice(0, 64));
          if (stats.length >= 6) break;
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
        const pOpts = [...document.querySelectorAll('select[name*="prefix" i] option, #prefix option')].map(o => (o.textContent || '').trim()).filter(t => t && !/^(?:--|ninguno|seleccionar|choose)/i.test(t));
        const sOpts = [...document.querySelectorAll('select[name*="suffix" i] option, #suffix option')].map(o => (o.textContent || '').trim()).filter(t => t && !/^(?:--|ninguno|seleccionar|choose)/i.test(t));
        if (pOpts.length || sOpts.length) {
          state.knownScrolls = { prefixes: [...new Set(pOpts)].slice(0, 120), suffixes: [...new Set(sOpts)].slice(0, 120), at: Date.now() };
          changed = true;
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
                mats.push({ name: name.slice(0, 50), total, tiers, img: vis.img, bgPos: vis.bgPos, bgSize: vis.bgSize });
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
      const gear = [...document.querySelectorAll('#char .ui-draggable')].slice(0, 20).map(el => {
        const tip = readTooltipDetails(el);
        const vis = readElementVisual(el);
        const quality = readItemQuality(el, tip.rows);
        const parent = el.closest('[data-container-number]');
        const slot = parent?.getAttribute('data-container-number') || el.getAttribute('data-container-number') || '';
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
        const role = (roleNode?.getAttribute('title') || roleNode?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (!detectedDolls.some(d => d.doll === dollNum)) {
          detectedDolls.push({ doll: dollNum, label: tabLabel || (dollNum === '1' ? accountName : `Mercenario ${dollNum}`), role, href: href.replace(/([?&]sh=)[^&]+/gi, '$1***') });
        }
      }

      const activeTab = document.querySelector('#char .charmercsel.active');
      const activePic = activeTab?.querySelector('[class*="doll"]');
      const activeDollMatch = /\bdoll([1-6])\b/.exec(activePic?.className || '');
      const doll = params.get('doll') || document.querySelector('#plDoll')?.value || activeDollMatch?.[1] || '1';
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
      return {
        botId: remoteCfg.botId,
        character: accountName,
        level: levelRaw ? Number(levelRaw) : null,
        stats: mainSnap.stats || stats,
        gear: mainSnap.gear || gear,
        mercs: mergedMercs,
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
      if (!remoteCfg.enabled || !ownerActive || !verified() || captcha()) return false;
      const queue = Array.isArray(state.remoteScanQueue) ? state.remoteScanQueue : [];
      if (!queue.length) return false;
      captureLocalPassiveTelemetry();
      const head = queue[0];
      const onPackages = mod === 'packages' && !params.get('f') && !params.get('qry');
      const onForge = mod === 'forge' && sub !== 'smeltery' && sub !== 'storage';
      const onSmeltery = mod === 'forge' && sub === 'smeltery';
      const onStorage = mod === 'forge' && sub === 'storage';
      const currentDoll = params.get('doll') || document.querySelector('#plDoll')?.value || '1';
      if (head === 'overview_discover' && mod === 'overview') {
        const snap = collectOverviewSnapshot();
        queue.shift();
        const extraDolls = (snap?.detectedDolls || []).filter(d => /^[2-6]$/.test(d) && d !== currentDoll).map(d => 'doll:' + d);
        if (extraDolls.length) queue.unshift(...extraDolls, 'doll:1');
        state.remoteScanQueue = queue;
        save();
        if (!queue.length) {
          void sendOverviewSnapshot(true);
          void sendRemoteHeartbeat();
          return false;
        }
      } else if (/^doll:[1-6]$/.test(head || '') && mod === 'overview' && currentDoll === head.slice(5)) {
        collectOverviewSnapshot();
        queue.shift();
        state.remoteScanQueue = queue;
        save();
        if (!queue.length) {
          void sendOverviewSnapshot(true);
          void sendRemoteHeartbeat();
          return false;
        }
      } else if ((head === 'packages' && onPackages) || (head === 'forge' && onForge) || (head === 'smeltery' && onSmeltery) || (head === 'storage' && onStorage)) {
        queue.shift();
        state.remoteScanQueue = queue;
        save();
        if (!queue.length) {
          void sendRemoteHeartbeat();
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
      else if (next === 'forge') location.assign('/game/index.php?mod=forge&sh=' + encodeURIComponent(sh));
      else if (next === 'smeltery') location.assign('/game/index.php?mod=forge&submod=smeltery&sh=' + encodeURIComponent(sh));
      else if (next === 'storage') location.assign('/game/index.php?mod=forge&submod=storage&sh=' + encodeURIComponent(sh));
      else if (next === 'overview_discover') location.assign('/game/index.php?mod=overview&sh=' + encodeURIComponent(sh));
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
    function remoteIdentitySafe() {
      if (remoteIdentityVisible()) return verified();
      try {
        const identity = JSON.parse(sessionStorage.getItem(ID));
        return verified() && !!sessionFingerprint && identity.sessionFingerprint === sessionFingerprint;
      } catch { return false; }
    }
    function remoteCommandStart(id) {
      const key = 'gladibot.remote.command.' + id;
      const existing = localStorage.getItem(key);
      if (existing !== null) return { fresh: false, value: existing };
      localStorage.setItem(key, '{}');
      return { fresh: true };
    }
    async function ackRemoteCommand(id, ok, detail) {
      const key = 'gladibot.remote.command.' + id;
      try { localStorage.setItem(key, JSON.stringify({ ok, detail })); } catch { return; }
      if (!remoteIdentitySafe()) return;
      const response = await fetch(`${remoteApiBase}/api/bot/commands/${encodeURIComponent(id)}/ack`, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok, detail, botId: remoteCfg.botId, server: host.split('.')[0], character: accountName }),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) { try { localStorage.removeItem(key); } catch {} }
    }
    async function sendRemoteHeartbeat() {
      if (!remoteCfg.enabled) { rcStatus.textContent = 'Enlace remoto pausado.'; return; }
      if (!ownerActive) { rcStatus.textContent = 'Esperando el control de esta pestaña.'; return; }
      if (!remoteIdentitySafe()) { rcStatus.textContent = 'Abre Visión general del personaje propio para vincular.'; return; }
      if (!verified()) { rcStatus.textContent = 'Identidad visible sin verificar; recarga Visión general.'; return; }
      try {
      const levelRaw = (document.querySelector('#header_values_level')?.textContent || '').replace(/\D/g, '');
      const levelVal = levelRaw ? Number(levelRaw) : null;
      const xpText = (document.querySelector('#header_values_xp_points')?.textContent || '').trim();
      const hpRaw = (document.querySelector('#header_values_hp_percent')?.textContent || '').replace(/\D/g, '');
      const hpVal = hpRaw ? Number(hpRaw) : null;
      const goldVal = typeof goldBalance === 'function' ? goldBalance() : null;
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
      const stuckReason = state.smeltTx?.blocked ? String(state.smeltTx.problem || 'fundicion_bloqueada') : state.repairTx?.blocked ? String(state.repairTx.problem || 'reparacion_bloqueada') : '';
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
            botVersion: '0.12.112',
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
            blacklistHits: state.blacklistHits && typeof state.blacklistHits === 'object' ? Object.values(state.blacklistHits).slice(0, 40) : [],
            stuckReason,
            captcha: hasCaptcha,
            lastAction: String(state.message || '').slice(0, 140),
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          const hbData = await res.json().catch(() => null);
          if (hbData?.blacklist && Array.isArray(hbData.blacklist.targets)) {
            state.sharedBlacklist = hbData.blacklist;
            save();
          }
          rcStatus.textContent = `Conectado (${remoteCfg.botId}) · ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
        }
        else if (res.status === 409) rcStatus.textContent = 'Perfil pendiente de vinculación o identidad distinta. Comprueba campaña y personaje en el gestor.';
        else rcStatus.textContent = `El gestor rechazó el enlace (${res.status || 'sin respuesta'}).`;
      } catch {
        rcStatus.textContent = 'Gestor local no detectado en 127.0.0.1:47631.';
      }
      } catch (error) {
        const kind = /^[A-Za-z]+Error$/.test(error?.name || '') ? error.name : 'Error';
        rcStatus.textContent = 'No se pudo preparar la telemetría (' + kind + ').';
      }
    }
    async function pollRemoteCommands() {
      if (!remoteCfg.enabled || !ownerActive || !remoteIdentitySafe() || remoteBusy) return;
      remoteBusy = true;
      try {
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
          if (!remoteIdentitySafe()) break;
          let attempt;
          try { attempt = remoteCommandStart(cmd.id); } catch { break; }
          if (!attempt.fresh) {
            try { const result = JSON.parse(attempt.value); if (typeof result.ok === 'boolean') await ackRemoteCommand(cmd.id, result.ok, result.detail || ''); } catch {}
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
              state.pveNavLockUntil = 0;
              state.dungeonCombatUnknown = false;
              delete state.remoteScanQueue;
              state.message = 'Desatascado por orden remota.';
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
            } else {
              state.remoteSnapshotRequested = true;
              state.remoteScanQueue = ['overview_discover'];
              save();
              await ackRemoteCommand(cmd.id, true, 'Escaneando Gladiador y mercenarios para volcado completo.');
              runRemoteScanStep();
            }
          } else if (cmd.action === 'scan') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else {
              state.remoteScanQueue = ['packages', 'forge', 'smeltery', 'storage', 'overview_discover'];
              save();
              await ackRemoteCommand(cmd.id, true, 'Escaneo de Paquetes, Forja, Fundición y Gladiador iniciado.');
              runRemoteScanStep();
            }
          } else if (cmd.action === 'smelt') {
            if (captcha()) {
              await ackRemoteCommand(cmd.id, false, 'CAPTCHA activo; requiere intervención humana.');
            } else {
              state.smeltNextAt = 0;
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
          } else if (cmd.action === 'prepare_sleep') {
            const hasCritical = () => Boolean(state.repairTx || state.goldTx || state.foodBuyTx || state.npcFoodTx || (state.smeltTx && !state.smeltTx.blocked) || state.auctionTx);
            state.running = false;
            state.preparingSleep = true;
            state.message = 'Preparando apagado seguro: cerrando operaciones en curso.';
            save(); renderStatus();
            const deadline = Date.now() + 45000;
            while (hasCritical() && Date.now() < deadline) {
              combatTick();
              await new Promise(r => setTimeout(r, 1500));
            }
            delete state.preparingSleep; save();
            if (hasCritical()) {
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
    setInterval(() => { void sendRemoteHeartbeat(); }, 20000);
    setInterval(() => { void pollRemoteCommands(); }, 6000);
  }
  if (BUILD_CONFIG.tabernaSync === true) {
    const section = document.createElement('div');
    section.className = 'card';
    const explanation = document.createElement('p');
    explanation.className = 'small';
    explanation.textContent = 'Taberna: al pulsar se publican nombre, servidor y nivel en taberna.yampi.eu, visibles para todos. La identidad no se verifica.';
    const button = document.createElement('button'); button.className = 'btn'; button.textContent = 'Sincronizar con la taberna';
    const feedback = document.createElement('p'); feedback.className = 'small'; feedback.setAttribute('role','status');
    section.append(explanation,button,feedback); root.querySelector('.actions').after(section);
    button.onclick = async () => {
      if (!ownerActive || !verified() || captcha()) { feedback.textContent='Abre Visión general y verifica el personaje antes de sincronizar.'; return; }
      const rawLevel = (document.querySelector('#header_values_level')?.textContent || '').trim();
      const level = /^\d{1,3}$/.test(rawLevel) ? Number(rawLevel) : 0;
      if (!level || level > 999) { feedback.textContent='No se puede leer el nivel actual. Abre Visión general.'; return; }
      const key='gladibot.taberna.v1.'+host+'.'+encodeURIComponent(accountName.normalize('NFKC').trim().toLowerCase());
      let token;
      try {
        token=localStorage.getItem(key);
        if (!/^[a-f0-9]{64}$/.test(token || '')) { const bytes=new Uint8Array(32); crypto.getRandomValues(bytes); const hex='0123456789abcdef'; token=''; for (let i=0;i<bytes.length;i++) token+=hex[(bytes[i]>>>4)&15]+hex[bytes[i]&15]; localStorage.setItem(key,token); }
      } catch { feedback.textContent='No se pudo guardar la clave local de sincronización.'; return; }
      button.disabled=true; feedback.textContent='Sincronizando…';
      try {
        const response=await fetch('https://taberna.yampi.eu/api/sync',{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:accountName,server:host.split('.')[0],level,token,public:true}),signal:AbortSignal.timeout(15000)});
        const data=await response.json();
        feedback.textContent=response.ok && data.ok === true ? 'Perfil enviado a la taberna.' : 'No se pudo sincronizar (HTTP '+response.status+').';
      } catch { feedback.textContent='No se pudo conectar. Comprueba el navegador y vuelve a intentarlo.'; }
      finally { button.disabled=false; }
    };
  }
  if (BUILD_CONFIG.allianceChat === true) {
    const chatApiBase = 'https://taberna.yampi.eu';
    const normAcc = encodeURIComponent(accountName.normalize('NFKC').trim().toLowerCase());
    const chatPrefKey = 'gladibot.allianceChat.v1.' + host + '.' + normAcc;
    const globalPrefKey = 'gladibot.globalChat.v1.' + host + '.' + normAcc;
    const chatSeenKey = 'gladibot.allianceChat.seen.v1.' + host + '.' + normAcc;
    const mailBaselineKey = 'gladibot.privateMail.baseline.v1.' + host + '.' + normAcc;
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
    const mentionRe = new RegExp('(^|[\\s,.;:!?¿¡])@' + accountName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[\\s,.;:!?¿¡])', 'i');
    const parseChatEntries = (channel, selector) => {
      const box = document.querySelector(selector);
      if (!box) return [];
      const rawNodes = [...box.children];
      const lines = rawNodes.length ? rawNodes.map(n => (n.textContent || '').replace(/\s+/g, ' ').trim()) : (box.textContent || '').split(/(?=\d{2}:\d{2}:\d{2}\s)/);
      const out = [];
      for (const raw of lines) {
        const line = raw.replace(/\s+/g, ' ').trim();
        if (!line || /está conectado al chat|Bienvenido al chat|Miembros de la alianza|Miembros de tu Familia/i.test(line)) continue;
        const m = /^(\d{2}:\d{2}:\d{2})\s+([^:]{1,40}):\s+(.+)$/.exec(line);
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

    const flushOutbox = async () => {
      if (!chatEnabled || outboxBusy || !ownerActive || !verified() || captcha()) return;
      outboxBusy = true;
      await withTabernaLock(async () => {
        try {
          const res = await fetch(chatApiBase + '/api/outbox?character=' + encodeURIComponent(accountName), { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) });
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
            delivered = chatInput.value === '' && (document.querySelector(boxSel)?.textContent || '').includes(item.body.slice(0, 24));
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

          await fetch(chatApiBase + '/api/outbox/ack', {
            method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ character: accountName, id: item.id, status: delivered ? 'sent' : 'failed' }),
            signal: AbortSignal.timeout(10000)
          });
          renderChatCard(delivered ? (item.channel === 'private_mail' ? 'Correo respondido a ' + item.recipient + '.' : item.channel === 'global_chat' ? 'Mensaje enviado a Global (Todo).' : 'Mensaje enviado al chat de alianza.') : 'Envío no confirmado; marcado sin reintentar.');
        } catch {}
        finally { outboxBusy = false; }
      }, 15000);
    };

    const scanChatChannel = async (channel, selector) => {
      if (!chatEnabled || !ownerActive || !verified() || captcha()) return;
      if (channel === 'global_chat' && !globalEnabled) return;
      const entries = parseChatEntries(channel, selector);
      const fresh = entries.filter(e => !seenLines.has(e.key));
      if (!fresh.length) return;
      for (const e of fresh) seenLines.add(e.key);
      if (seenLines.size > 300) { const keep = [...seenLines].slice(-250); seenLines.clear(); for (const k of keep) seenLines.add(k); }
      persistSeen();
      // Ignore the initial 3s history replay burst when Gladiatus populates chat after page load.
      if (Date.now() - chatBootAt < 3000) return;
      const target = fresh.find(e => e.author.toLowerCase() !== accountName.toLowerCase() && mentionRe.test(e.text));
      if (!target) return;
      renderChatCard('Mención de ' + target.author + (channel === 'global_chat' ? ' (Global)' : '') + '; consultando taberna…');
      await withTabernaLock(async () => {
        try {
          const res = await fetch(chatApiBase + '/api/chat/trigger', {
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
            setTimeout(flushOutbox, 400);
          } else if (data.deduplicated) {
            renderChatCard('Mención ya procesada (sin duplicar).');
          } else if (data.skipped === 'chain_limit' || data.skipped === 'global_no_bot_chain') {
            renderChatCard('Tope anti-bucle alcanzado; esperando a un jugador.');
          }
        } catch { renderChatCard('No se pudo contactar con taberna.yampi.eu.'); }
      }, 15000);
    };
    const scanAllChats = async () => {
      await scanChatChannel('guild_chat', '#chat_guild');
      await scanChatChannel('global_chat', '#chat_general');
    };

    const scanPrivateMail = async () => {
      if (!chatEnabled || mailBusy || !ownerActive || !verified() || captcha() || params.has('login')) return;
      const sh = currentSh();
      if (!sh) return;
      mailBusy = true;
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
          const syncRes = await fetch(chatApiBase + '/api/inbox/sync', {
            method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ character: accountName, server: host.split('.')[0], baseline, state: readLiveState(), messages }),
            signal: AbortSignal.timeout(20000)
          });
          if (!syncRes.ok) return;
          const syncData = await syncRes.json();
          if (baseline && syncData.ok) {
            try { localStorage.setItem(mailBaselineKey, '1'); } catch {}
            renderChatCard('Bandeja inicializada (solo responderá correos nuevos).');
          } else if (Array.isArray(syncData.queuedMailIds) && syncData.queuedMailIds.length) {
            renderChatCard('Correo nuevo encolado; enviando respuesta…');
            setTimeout(flushOutbox, 400);
          }
        } catch {}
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
    setInterval(scanAllChats, 5000);
    setTimeout(flushOutbox, 2000);
    setInterval(flushOutbox, 12000);
    setTimeout(scanPrivateMail, 6000);
    setInterval(scanPrivateMail, 90000);
  }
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
  state.running = true; state.lastNavigationAt = 0; state.pveWatch={}; state.message = 'Misiones y combate activados.'; log('Bot activado.'); save(); renderStatus();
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
      if (state.foodBuyTx?.stage==='buy') content.append(textElement('p','small','Compra de alimento pendiente: continuará automáticamente si no se confirma.'));
      if (['buy','verifyBuy'].includes(state.goldTx?.stage)) content.append(textElement('p','small','Compra pendiente: comprobaré automáticamente mercado y paquetes sin repetirla.'));
      if (BUILD_CONFIG.modules.smelting || state.smeltTx) content.append(textElement('div','sectionlabel','Fundición'),textElement('p','small',state.smeltTx?.blocked ? 'Bloqueada: '+state.smeltTx.problem : state.smeltTx ? 'Etapa: '+state.smeltTx.stage : 'Activa: '+(BUILD_CONFIG.smeltingPriority==='crystal'?'prioridad cristal':BUILD_CONFIG.smeltingPriority==='stamina'?'prioridad tintura':'equipo verde o azul')+'.'));
      if (BUILD_CONFIG.modules.repair || state.repairTx) content.append(textElement('div','sectionlabel','Reparación'),textElement('p','small',state.repairTx?.blocked ? 'Pendiente de comprobar automáticamente: '+state.repairTx.problem : state.repairTx ? 'Pieza pendiente: '+state.repairTx.item.name+' · '+state.repairTx.stage : 'Vigila refinamiento del personaje y usa baúl III.'));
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
    const known=['safeRepairTick','repairTick','safeSmeltingTick','smeltingTick','foodMarketTick','npcFoodTick','goldTick','packageFoodTick','healTick','auctionTick','questTick','pveTick','pveStallTick','checkTurmaParticipation','templePrayTick','templeEndPrayerTick','combatTick'];
    const lines=stack.split('\n');
    for (const line of lines) {
      const match=line.match(/(?:^\s*at\s+|^)([A-Za-z][A-Za-z0-9_]*)\s*(?:@|\s*\()/);
      if (match && known.includes(match[1])) return match[1];
    }
    return '';
  }
  captureRivals(); renderStatus(); setTimeout(combatTick, 250); setInterval(() => {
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
