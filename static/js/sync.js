'use strict';

const outboxStore = (() => {
  let opened = null;
  const open = () => (opened ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('oqyrman', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('outbox', { keyPath: 'seq' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('outbox', mode);
      const req = fn(tx.objectStore('outbox'));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
    });
  };
  return {
    all: () => run('readonly', (st) => st.getAll()),
    put: (op) => run('readwrite', (st) => st.put({ seq: op.seq, user: op.user, method: op.method, url: op.url, body: op.body })),
    del: (seq) => run('readwrite', (st) => st.delete(seq)),
    clear: () => run('readwrite', (st) => st.clear()),
  };
})();

const sync = { ops: [], busy: false, timer: 0, retry: 0, seq: 0 };
const NOTE_URL = /^\/notes\/([0-9a-f-]{36})$/;
const NOTES_OF = /^\/books\/([0-9a-f-]{36})\/notes$/;
const BOOK_URL = /^\/books\/([0-9a-f-]{36})$/;
const SHELF_URL = /^\/shelves\/([0-9a-f-]{36})$/;
const isOffline = () => navigator.onLine === false;

async function loadOutbox() {
  try {
    const all = await outboxStore.all();
    const mine = all.filter((op) => op.user === me.id);
    if (mine.length !== all.length) await outboxStore.clear().then(() => Promise.all(mine.map(outboxStore.put)));
    sync.ops = mine;
  } catch { sync.ops = []; }
  renderNet();
}

function dropOps(pred) {
  const drop = sync.ops.filter((op) => !op.inflight && pred(op));
  if (!drop.length) return false;
  sync.ops = sync.ops.filter((op) => !drop.includes(op));
  drop.forEach((op) => outboxStore.del(op.seq).catch(() => {}));
  return true;
}

async function queueOp(method, url, body) {
  const ops = sync.ops.filter((op) => !op.inflight);
  const noteId = url.match(NOTE_URL)?.[1];
  const draft = noteId && ops.find((op) => op.method === 'POST' && op.body.id === noteId);
  let target = null;
  if (method === 'PATCH') {
    target = draft || ops.find((op) => op.method === 'PATCH' && op.url === url);
    if (target) Object.assign(target.body, body);
  } else if (method === 'PUT') {
    target = ops.find((op) => op.method === 'PUT' && op.url === url);
    if (target) target.body = body;
  } else if (method === 'DELETE') {
    dropOps((op) => op.url === url || op === draft || op.url.startsWith(url + '/'));
    if (draft) return;
  }
  if (!target) {
    target = { seq: Date.now() * 1000 + (sync.seq++ % 1000), user: me.id, method, url, body };
    sync.ops.push(target);
  }
  await outboxStore.put(target).catch(() => {});
}

async function mutate(method, url, body, optimistic) {
  if (!sync.ops.length && !isOffline()) {
    try {
      return await request(url, body === undefined ? { method } : json(method, body));
    } catch (err) {
      if (err.status !== 0) throw err;
    }
  }
  await queueOp(method, url, body);
  renderNet();
  scheduleFlush(0);
  return optimistic();
}

function scheduleFlush(delay) {
  clearTimeout(sync.timer);
  sync.timer = setTimeout(flushOutbox, delay);
}

async function flushOutbox() {
  if (sync.busy || !me || !sync.ops.length || isOffline()) return;
  sync.busy = true;
  renderNet();
  let sent = 0, lost = 0, stalled = false;
  try {
    while (sync.ops.length && me) {
      const op = sync.ops[0];
      op.inflight = true;
      try {
        await request(op.url, op.body === undefined ? { method: op.method } : json(op.method, op.body));
        sent++;
      } catch (err) {
        op.inflight = false;
        if (err.status === 0 || err.status === 401 || err.status === 408 || err.status === 429 || err.status >= 500) {
          stalled = true;
          break;
        }
        if (!(op.method === 'DELETE' && err.status === 404)) lost++;
      }
      sync.ops.shift();
      await outboxStore.del(op.seq).catch(() => {});
    }
  } finally {
    sync.busy = false;
  }
  sync.retry = stalled ? Math.min(sync.retry + 1, 6) : 0;
  if (stalled && !isOffline()) scheduleFlush(2000 * 2 ** sync.retry);
  renderNet();
  if (lost) {
    toast(t('Часть изменений не удалось сохранить'), { ok: false });
    loadLibrary();
  } else if (sent && !sync.ops.length) toast(t('Изменения синхронизированы'));
}

function overlayNotes(list, bookId = null) {
  if (!sync.ops.length) return list;
  let out = [...list];
  for (const op of sync.ops) {
    const into = op.url.match(NOTES_OF)?.[1];
    const id = op.url.match(NOTE_URL)?.[1];
    if (op.method === 'POST' && into && (!bookId || into === bookId) && !out.some((n) => n.id === op.body.id)) out.unshift(draftNote(into, op.body));
    else if (id && op.method === 'PATCH') out = out.map((n) => (n.id === id ? { ...n, ...op.body } : n));
    else if (id && op.method === 'DELETE') out = out.filter((n) => n.id !== id);
  }
  return out;
}

function overlayLibrary() {
  for (const op of sync.ops) {
    const bookId = op.url.match(BOOK_URL)?.[1];
    const shelfId = op.url.match(SHELF_URL)?.[1];
    if (bookId && op.method === 'PATCH') { const b = books.find((x) => x.id === bookId); if (b) Object.assign(b, op.body); }
    if (bookId && op.method === 'DELETE') books = books.filter((x) => x.id !== bookId);
    if (shelfId && op.method === 'PATCH') { const sh = shelves.find((x) => x.id === shelfId); if (sh) Object.assign(sh, op.body); }
    if (op.method === 'PUT' && op.url === '/shelves/layout') {
      const order = op.body.shelves;
      const rank = new Map(order.map((x, i) => [x.id, i]));
      shelves.sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9));
      const place = new Map(order.flatMap((x) => x.books.map((id, i) => [id, [x.id, rank.get(x.id) * 1e5 + i]])));
      for (const b of books) if (place.has(b.id)) b.shelf_id = place.get(b.id)[0];
      books.sort((a, b) => (place.get(a.id)?.[1] ?? 1e12) - (place.get(b.id)?.[1] ?? 1e12));
    }
  }
}

function draftNote(bookId, body) {
  const now = new Date().toISOString();
  return { page: null, kind: 'note', ...body, book_id: bookId, created_at: now, updated_at: now };
}

function findNote(id) {
  return vw.notes?.find((n) => n.id === id) || allNotes.find((n) => n.id === id) || {};
}

function renderNet() {
  const pill = $('#netPill');
  if (!pill) return;
  const offline = isOffline();
  const pending = sync.ops.length;
  pill.hidden = !me || (!offline && !pending);
  pill.classList.toggle('busy', !offline);
  $('span', pill).textContent = offline
    ? (pending ? t('Нет сети · изменений ждут отправки: {n}', { n: pending }) : t('Нет сети · показаны сохранённые данные'))
    : t('Синхронизация…');
}

addEventListener('online', () => { renderNet(); scheduleFlush(300); if (me && !hall.ws) hallConnect(); });
addEventListener('offline', renderNet);

function upsertBook(data) {
  const b = books.find((x) => x.id === data.id);
  if (b) return Object.assign(b, data);
  books.push(data);
  return data;
}
