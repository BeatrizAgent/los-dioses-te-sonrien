// Calendario ligero de microeventos y noticias del foro oficial de Gladiatus (vía background gldFetch).
(() => {
  const BOARD_URL = 'https://forum.gladiatus.gameforge.com/forum/board/2-news-and-announcements/';
  const THREAD_FALLBACK = 'https://forum.gladiatus.gameforge.com/forum/thread/13005-microevents-2026/';
  const CACHE_KEY = 'gladibot.extEvents.v1';
  const TTL_MS = 6 * 3600 * 1000;

  function relayFetch(url) {
    return new Promise(resolve => {
      try {
        const api = typeof browser !== 'undefined' ? browser : typeof chrome !== 'undefined' ? chrome : null;
        if (!api?.runtime?.sendMessage) return resolve(null);
        api.runtime.sendMessage({ type: 'gldFetch', url }, resp => {
          resolve(resp && resp.ok && resp.html ? resp.html : null);
        });
      } catch {
        resolve(null);
      }
    });
  }

  function decodeHtml(s) {
    const ta = document.createElement('textarea');
    ta.innerHTML = s;
    return ta.value;
  }

  function findMicroeventsThread(html) {
    if (!html) return THREAD_FALLBACK;
    const re = /thread\/(\d+)-microevents-(\d+)/gi;
    let match;
    let best = null;
    while ((match = re.exec(html))) {
      const year = parseInt(match[2], 10);
      if (!best || year > best.year) {
        best = {
          year,
          url: `https://forum.gladiatus.gameforge.com/forum/thread/${match[1]}-microevents-${match[2]}/`,
        };
      }
    }
    return best ? best.url : THREAD_FALLBACK;
  }

  function parseBoardThreads(html) {
    if (!html) return [];
    const out = [];
    const seen = new Set();
    const re = /href="(?:https:\/\/forum\.gladiatus\.gameforge\.com)?\/forum\/thread\/(\d+)-([^"'/?#]+)\/"[^>]*>([^<]{3,160})</gi;
    let m;
    while ((m = re.exec(html))) {
      const id = m[1];
      const slug = m[2];
      const title = decodeHtml(m[3]).replace(/\s+/g, ' ').trim();
      if (!title || seen.has(id) || /^page-\d+$/i.test(title) || /^(next|previous|siguiente)/i.test(title)) continue;
      seen.add(id);
      out.push({
        id,
        title,
        url: `https://forum.gladiatus.gameforge.com/forum/thread/${id}-${slug}/`,
      });
      if (out.length >= 10) break;
    }
    return out;
  }

  const START_RE = /^(\d{1,2}):(\d{2}):(\d{2})\s+(\d{2})\.(\d{2})\.(\d{4})$/;
  const END_RE = /^-\s*(\d{1,2}):(\d{2}):(\d{2})\s+(\d{2})\.(\d{2})\.(\d{4})$/;
  const COMBO_RE = /^(\d{1,2}):(\d{2}):(\d{2})\s+(\d{2})\.(\d{2})\.(\d{4})\s*-\s*(\d{1,2}):(\d{2}):(\d{2})\s+(\d{2})\.(\d{2})\.(\d{4})$/;
  const SVR_RE = /(ALL SERVERS|NEW SERVERS ONLY|OLD SERVERS ONLY)/i;
  const TERM_RE = /(Ave Gladiator|Your Gladiatus Team|Have fun|The gods look|The Roman people)/i;

  function parseUtc(hh, mm, ss, dd, mo, yy) {
    return Date.UTC(+yy, +mo - 1, +dd, +hh, +mm, +ss);
  }

  function parseEvents(html) {
    if (!html) return [];
    const idxs = [];
    const msgRe = /class="messageText"/g;
    let m;
    while ((m = msgRe.exec(html))) idxs.push(m.index);
    if (!idxs.length) idxs.push(0);

    const raw = [];
    idxs.forEach((start, k) => {
      const end = k + 1 < idxs.length ? idxs[k + 1] : Math.min(html.length, start + 80000);
      const block = html
        .slice(start, end)
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|li|div|h[1-6]|tr|td|blockquote)>/gi, '\n')
        .replace(/<li[^>]*>/gi, '\n• ')
        .replace(/<[^>]+>/g, '');
      const lines = decodeHtml(block).split('\n').map(s => s.replace(/\u00a0/g, ' ').trim()).filter(Boolean);

      let serverClass = 'ALL';
      for (let i = 0; i < lines.length; i++) {
        const ln = lines[i];
        const sv = ln.match(SVR_RE);
        if (sv && ln.length < 42) {
          serverClass = /new/i.test(sv[1]) ? 'NEW' : /old/i.test(sv[1]) ? 'OLD' : 'ALL';
          continue;
        }
        if (TERM_RE.test(ln)) { serverClass = 'ALL'; continue; }
        let startTs = 0, endTs = 0, bonusFrom = 0;
        const cm = ln.match(COMBO_RE);
        if (cm) {
          startTs = parseUtc(cm[1], cm[2], cm[3], cm[4], cm[5], cm[6]);
          endTs = parseUtc(cm[7], cm[8], cm[9], cm[10], cm[11], cm[12]);
          bonusFrom = i + 1;
        } else {
          const s = ln.match(START_RE);
          const e = s && i + 1 < lines.length ? lines[i + 1].match(END_RE) : null;
          if (!s || !e) continue;
          startTs = parseUtc(s[1], s[2], s[3], s[4], s[5], s[6]);
          endTs = parseUtc(e[1], e[2], e[3], e[4], e[5], e[6]);
          bonusFrom = i + 2;
        }
        const bonuses = [];
        let j = bonusFrom;
        for (; j < lines.length; j++) {
          const b = lines[j];
          if (COMBO_RE.test(b) || START_RE.test(b) || TERM_RE.test(b) || (SVR_RE.test(b) && b.length < 42)) break;
          const clean = b.replace(/^[\s•·▪◦●*]+/, '').trim();
          if (clean) bonuses.push(clean);
        }
        if (bonuses.length && endTs >= startTs && endTs - startTs < 40 * 86400000) {
          raw.push({ start: startTs, end: endTs, serverClass, bonuses });
        }
        i = j - 1;
      }
    });

    const seen = new Set();
    const out = [];
    for (const ev of raw) {
      const key = `${ev.start}|${ev.end}|${ev.serverClass}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(ev);
    }
    return out.sort((a, b) => a.start - b.start);
  }

  function readCachedEvents() {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && Array.isArray(c.events) && Date.now() - c.at < TTL_MS) return c;
    } catch {}
    return null;
  }

  async function fetchForumEvents(force = false) {
    if (!force) {
      const cached = readCachedEvents();
      if (cached) return { ...cached, fromCache: true };
    }
    const boardHtml = await relayFetch(BOARD_URL);
    const threadUrl = findMicroeventsThread(boardHtml);
    const threads = parseBoardThreads(boardHtml);
    const threadHtml = await relayFetch(threadUrl);
    const events = parseEvents(threadHtml);
    const payload = { at: Date.now(), threadUrl, threads, events };
    if (events.length || threads.length) {
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(payload)); } catch {}
    }
    return { ...payload, fromCache: false };
  }

  window.__GLADIBOT_EVENTS__ = { fetchForumEvents, readCachedEvents, BOARD_URL };
})();
