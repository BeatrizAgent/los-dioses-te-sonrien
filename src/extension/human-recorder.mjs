// Passive-only observation builder. It reads visible numeric values and never clicks or navigates.
export function readVisibleObservation(doc, context, now, id) {
  const visibleText = selector => {
    const node = doc.querySelector(selector);
    if (!node || !node.getClientRects().length) return '';
    return String(node.textContent || '').trim();
  };
  const rawLevel = visibleText('#header_values_level');
  if (!/^\d{1,3}$/.test(rawLevel)) return null;
  const level = Number(rawLevel);
  if (level < 1 || level > 1000) return null;
  if (!context || !/^s[1-9]\d*-[a-z]{2}$/.test(context.server || '') || !context.campaignId || !context.characterId || !id || !Number.isSafeInteger(now)) return null;
  const observation = { schemaVersion: 1, id, campaignId: context.campaignId, characterId: context.characterId, server: context.server, timestamp: now, level, origin: 'observation', result: 'unknown' };
  const hpText = visibleText('#header_values_hp_percent');
  if (/^\d{1,3}\s*%?$/.test(hpText)) {
    const hp = Number(hpText.replace(/\s*%$/, ''));
    if (hp >= 0 && hp <= 100) observation.hp = hp;
  }
  const goldText = visibleText('#sstat_gold_val');
  if (/^(?:\d+|\d{1,3}(?:[.,]\d{3})+)$/.test(goldText)) {
    const gold = Number(goldText.replace(/[.,]/g, ''));
    if (Number.isSafeInteger(gold)) observation.gold = gold;
  }
  const xpText = visibleText('#header_values_xp_points');
  const xp = /^(\d+)\s*\/\s*(\d+)$/.exec(xpText);
  if (xp && Number.isSafeInteger(Number(xp[1])) && Number.isSafeInteger(Number(xp[2]))) {
    observation.xpCurrent = Number(xp[1]); observation.xpNeeded = Number(xp[2]);
  }
  return observation;
}

// Persist before delivery; failed deliveries are retried with the same IDs.
export function createRecorderQueue(storage, key, maxEvents = 200) {
  if (!storage || typeof key !== 'string' || !key || !Number.isInteger(maxEvents) || maxEvents < 1) throw new TypeError('Cola inválida');
  function read() {
    const raw = storage.getItem(key);
    if (raw === null) return [];
    const value = JSON.parse(raw);
    if (!Array.isArray(value) || value.length > maxEvents) throw new Error('Cola dañada');
    return value;
  }
  return {
    pending: read,
    enqueue(event) {
      const events = read();
      if (events.length >= maxEvents) throw new Error('Cola llena; no se descarta información');
      if (!event || typeof event.id !== 'string' || !event.id || events.some(e => e.id === event.id)) throw new Error('Evento inválido o duplicado');
      const clean = readVisibleObservation({ querySelector: selector => selector === '#header_values_level' ? ({ textContent: String(event.level), getClientRects: () => [1] }) : null }, event, event.timestamp, event.id);
      if (!clean || event.schemaVersion !== 1 || event.origin !== 'observation' || event.result !== 'unknown') throw new Error('Evento inválido');
      for (const [field, max] of [['hp', 100], ['gold', Number.MAX_SAFE_INTEGER], ['xpCurrent', Number.MAX_SAFE_INTEGER], ['xpNeeded', Number.MAX_SAFE_INTEGER]]) {
        if (event[field] !== undefined) {
          if (!Number.isSafeInteger(event[field]) || event[field] < 0 || event[field] > max) throw new Error('Métrica inválida');
          clean[field] = event[field];
        }
      }
      events.push(clean);
      storage.setItem(key, JSON.stringify(events));
    },
    acknowledge(ids) {
      if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string')) throw new TypeError('Confirmación inválida');
      const accepted = new Set(ids);
      const events = read();
      const remaining = events.filter(e => !accepted.has(e.id));
      storage.setItem(key, JSON.stringify(remaining));
      return events.length - remaining.length;
    },
  };
}

// Transport is injected so the recorder never issues requests to the game.
export function createPassiveRecorder({ document, storage, context, profile, transport, now, newId }) {
  if (!context?.assignmentId || !context?.campaignId || !context?.characterId || !context?.server || typeof context.character !== 'string' || !context.character.trim() || !/^bot-[1-7]$/.test(profile || '') || typeof transport !== 'function' || typeof now !== 'function' || typeof newId !== 'function') throw new TypeError('Asignación o transporte inválido');
  const key = ['gladibot.learning.v1', context.server, context.campaignId, context.characterId, context.assignmentId].map(encodeURIComponent).join('.');
  const queue = createRecorderQueue(storage, key);
  let busy = false;
  return {
    pending: () => queue.pending().length,
    async capture() {
      if (busy) return { status: 'busy' };
      busy = true;
      try {
        if (queue.pending().length >= 200) {
          const batch = queue.pending().slice(0, 100);
          const result = await transport({ target: profile, assignmentId: context.assignmentId, server: context.server, character: context.character, events: batch });
          if (!result || result.ok !== true) return { status: 'queue-full', pending: queue.pending().length };
          queue.acknowledge(batch.map(e => e.id));
        }
        const event = readVisibleObservation(document, context, now(), newId());
        if (!event) return { status: 'not-visible' };
        queue.enqueue(event);
        const events = queue.pending().slice(0, 100);
        const result = await transport({ target: profile, assignmentId: context.assignmentId, server: context.server, character: context.character, events });
        if (!result || result.ok !== true) return { status: 'queued', pending: events.length };
        queue.acknowledge(events.map(e => e.id));
        return { status: 'saved', pending: queue.pending().length };
      } catch {
        return { status: 'queued-or-error', pending: queue.pending().length };
      } finally { busy = false; }
    },
  };
}
