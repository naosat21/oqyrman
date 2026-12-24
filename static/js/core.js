'use strict';

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const MAX_SOURCE = 1600;
const KIND = { spine: 'Корешок', cover: 'Обложка', back: 'Задняя обложка' };
const KIND_ACC = { spine: 'корешок', cover: 'обложку', back: 'заднюю обложку' };
const icon = (name) => `<svg class="ic"><use href="#i-${name}"/></svg>`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const show = (el) => { el.hidden = false; };
const hide = (el) => { el.hidden = true; };
const haptic = () => navigator.vibrate?.(8);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let me = null;
const idle = { limit: 30 * 60000, lastInput: Date.now(), lastPing: Date.now(), timer: 0 };
const IDLE_PING = 5 * 60000;
let books = [];
let shelves = [];
let arranging = false;
let view = 'today';

class ApiError extends Error {
  constructor(message, status = 0, extra = {}) {
    super(message);
    this.status = status;
    this.errors = extra.errors || [];
    this.retryAfter = extra.retryAfter || 0;
  }
}

async function request(url, opts = {}) {
  let r;
  try {
    r = await fetch(url, { credentials: 'same-origin', ...opts });
    if (r.ok) idle.lastPing = Date.now();
  } catch {
    throw new ApiError(t(navigator.onLine === false ? 'Нет подключения к интернету' : 'Сервер недоступен. Попробуйте ещё раз'));
  }
  if (r.status === 401 && !url.startsWith('/auth/')) {
    showAuth();
    throw new ApiError(t('Нужно войти'), 401);
  }
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    const retryAfter = Math.max(0, parseInt(r.headers.get('Retry-After'), 10) || 0);
    let message = typeof body.detail === 'string' ? translateServer(body.detail) : t('Ошибка сервера');
    if (r.status === 429 && retryAfter) message = t('Слишком много попыток. Попробуйте через {n} мин', { n: Math.ceil(retryAfter / 60) });
    if (r.status >= 500 && r.status !== 503) message = t('Ошибка сервера');
    throw new ApiError(message, r.status, { errors: Array.isArray(body.errors) ? body.errors : [], retryAfter });
  }
  return r.status === 204 ? null : r.json();
}
const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
function imageForm(blob, kind) {
  const fd = new FormData();
  if (kind) fd.append('type', kind);
  fd.append('image', blob, 'image.' + blob.type.split('/')[1]);
  return fd;
}
const api = {
  config: () => request('/auth/config'),
  me: () => request('/auth/me'),
  login: (d) => request('/auth/login', json('POST', d)),
  register: (d) => request('/auth/register', json('POST', d)),
  google: (credential) => request('/auth/google', json('POST', { credential })),
  logout: (keepPush) => request('/auth/logout' + (keepPush ? '?keep_push=true' : ''), { method: 'POST' }),
  list: () => request('/books'),
  create: (kind, blob, shelfId) => {
    const fd = imageForm(blob, kind);
    if (shelfId) fd.append('shelf_id', shelfId);
    return request('/books', { method: 'POST', body: fd });
  },
  putImage: (id, kind, blob) => request(`/books/${id}/images/${kind}`, { method: 'PUT', body: imageForm(blob) }),
  patch: (id, d) => mutate('PATCH', '/books/' + id, d, () => ({ ...books.find((b) => b.id === id), ...d })),
  shelves: () => request('/shelves'),
  addShelf: (name) => request('/shelves', json('POST', { name })),
  renameShelf: (id, name) => mutate('PATCH', '/shelves/' + id, { name }, () => ({ ...shelves.find((s) => s.id === id), name })),
  deleteShelf: (id) => request('/shelves/' + id, { method: 'DELETE' }),
  layout: (d) => mutate('PUT', '/shelves/layout', d, () => null),
  remove: (id) => mutate('DELETE', '/books/' + id, undefined, () => null),
  notes: (id) => request(`/books/${id}/notes`),
  allNotes: () => request('/notes'),
  addNote: (id, d) => {
    const body = { id: uuid(), ...d };
    return mutate('POST', `/books/${id}/notes`, body, () => draftNote(id, body));
  },
  patchNote: (id, d) => mutate('PATCH', '/notes/' + id, d, () => ({ ...findNote(id), ...d, updated_at: new Date().toISOString() })),
  deleteNote: (id) => mutate('DELETE', '/notes/' + id, undefined, () => null),
  updateMe: (d) => request('/auth/me', json('PATCH', d)),
  hallStats: () => request('/hall/stats?tz=' + new Date().getTimezoneOffset()),
  rewards: () => request('/rewards?tz=' + new Date().getTimezoneOffset()),
  setGear: (items) => request('/rewards/gear', json('PUT', { items })),
  changePassword: (d) => request('/auth/password', json('POST', d)),
  forgotPassword: (d) => request('/auth/password/forgot', json('POST', d)),
  resetPassword: (d) => request('/auth/password/reset', json('POST', d)),
  sessions: () => request('/auth/sessions'),
  revokeSessions: () => request('/auth/sessions/revoke', { method: 'POST' }),
  clubs: () => request('/clubs'),
  createClub: (name) => request('/clubs', json('POST', { name })),
  previewClub: (code) => request('/clubs/invite/' + code),
  joinClub: (code) => request('/clubs/join', json('POST', { code })),
  renameClub: (id, name) => request('/clubs/' + id, json('PATCH', { name })),
  resetInvite: (id) => request(`/clubs/${id}/invite`, { method: 'POST' }),
  clubMembers: (id) => request(`/clubs/${id}/members`),
  removeMember: (id, userId) => request(`/clubs/${id}/members/${userId}`, { method: 'DELETE' }),
  deleteClub: (id) => request('/clubs/' + id, { method: 'DELETE' }),
  pushConfig: () => request('/push/config'),
  pushSubscribe: (d) => request('/push/subscribe', json('POST', d)),
  pushUnsubscribe: (endpoint) => request('/push/unsubscribe', json('POST', { endpoint })),
};

const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'
  .replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
