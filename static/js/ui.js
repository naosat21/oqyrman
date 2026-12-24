'use strict';

const CHARACTER_NAMES = { flame: 'Жалын', owl: 'Үкі', cat: 'Тоқаш', fox: 'Алтын', leopard: 'Барыс', leaf: 'Бүршік' };
const CHARACTER_KINDS = { flame: 'огонёк', owl: 'сова', cat: 'кот', fox: 'лис', leopard: 'барс', leaf: 'росток' };
const charOf = (k) => (k in CHARACTER_NAMES ? k : 'flame');
const portrait = (k) => `<img src="/avatars/${charOf(k)}.webp" alt="" draggable="false">`;

function renderAvatar(el) {
  const k = charOf(me?.character);
  el.dataset.char = k;
  el.innerHTML = portrait(k);
}
function renderAvatars() {
  for (const el of $$('#profileAvatar, #tabAvatar')) renderAvatar(el);
}

function menuItemHTML(it, k) {
  const mark = it.swatch ? `<span class="swatch" data-case="${it.swatch}" aria-hidden="true"><i></i></span>`
    : it.tone ? `<span class="tile ${it.tone}">${icon(it.icon)}</span>` : icon(it.icon);
  const text = it.sub ? `<span><b>${esc(it.label)}</b><small>${esc(it.sub)}</small></span>` : `<span>${esc(it.label)}</span>`;
  return `<button class="menu-item${it.danger ? ' danger' : ''}${it.on ? ' on' : ''}" data-k="${k}">${mark}${text}${it.on ? icon('check') : ''}</button>`;
}

function choose(title, items, sub = '') {
  const menu = $('#menu');
  const list = items.filter(Boolean);
  $('#menuTitle').textContent = title;
  $('#menuSub').textContent = sub;
  $('#menuSub').hidden = !sub;
  const groups = [];
  let group = null;
  list.forEach((it, k) => {
    if (it.heading) groups.push(group = { head: it.heading, items: [] });
    else if (!it.danger) (group || groups[groups.push(group = { head: '', items: [] }) - 1]).items.push([it, k]);
  });
  groups.push({ head: '', items: list.map((it, k) => [it, k]).filter(([it]) => it.danger) });
  $('#menuList').innerHTML = groups.filter((g) => g.items.length)
    .map((g) => `${g.head ? `<p class="menu-head">${esc(g.head)}</p>` : ''}<div class="menu-group">${g.items.map(([it, k]) => menuItemHTML(it, k)).join('')}</div>`).join('');
  show(menu);
  return new Promise((resolve) => {
    const done = (v) => { hide(menu); menu.onclick = null; menuClose = null; resolve(v); };
    menuClose = () => done(null);
    menu.onclick = (e) => {
      const b = e.target.closest('.menu-item');
      if (b && !list[+b.dataset.k].heading) done(list[+b.dataset.k].value);
      else if (e.target === menu || e.target.closest('#menuX')) done(null);
    };
  });
}
let menuClose = null;

function promptText(title, value, okLabel, { placeholder = t('Например, «Прочитанное»'), max = 40 } = {}) {
  const dlg = $('#promptDlg'), input = $('#promptInput');
  $('#promptTitle').textContent = title;
  $('#promptOk').textContent = okLabel;
  input.maxLength = max;
  input.value = value || '';
  input.placeholder = placeholder;
  const count = () => { $('#promptCount').textContent = `${input.value.length} / ${input.maxLength}`; };
  input.oninput = count;
  count();
  show(dlg);
  setTimeout(() => { input.focus(); input.select(); }, 60);
  return new Promise((resolve) => {
    const done = (v) => { hide(dlg); dlg.onclick = null; $('#promptForm').onsubmit = null; promptClose = null; resolve(v); };
    promptClose = () => done(null);
    $('#promptForm').onsubmit = (e) => {
      e.preventDefault();
      const v = input.value.replace(/\s+/g, ' ').trim();
      if (v) done(v.slice(0, max)); else input.focus();
    };
    dlg.onclick = (e) => { if (e.target === dlg || e.target.closest('#promptCancel')) done(null); };
  });
}
let promptClose = null;

if (window.visualViewport) {
  const vv = window.visualViewport;
  const syncKeyboard = () => {
    const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    document.documentElement.style.setProperty('--kb', `${kb}px`);
  };
  vv.addEventListener('resize', syncKeyboard, { passive: true });
  vv.addEventListener('scroll', syncKeyboard, { passive: true });
}

function swipeToClose(sheet, close) {
  let drag = null;
  sheet.addEventListener('pointerdown', (e) => {
    if (e.button || !e.target.closest('.grabber, .sheet-head') || e.target.closest('button')) return;
    drag = { y: e.clientY, t: performance.now(), id: e.pointerId, dy: 0 };
    sheet.setPointerCapture(e.pointerId);
    sheet.classList.add('dragging');
  });
  sheet.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    drag.dy = Math.max(0, e.clientY - drag.y);
    sheet.style.transform = `translateY(${drag.dy}px)`;
  });
  const end = (e) => {
    if (drag?.id !== e.pointerId) return;
    const { dy, t: t0 } = drag;
    drag = null;
    sheet.classList.remove('dragging');
    if (dy > 90 || dy / Math.max(1, performance.now() - t0) > 0.6) {
      sheet.style.transform = 'translateY(110%)';
      setTimeout(() => { close(); sheet.style.transform = ''; }, 220);
    } else sheet.style.transform = '';
  };
  sheet.addEventListener('pointerup', end);
  sheet.addEventListener('pointercancel', end);
}
swipeToClose($('.menu-sheet'), () => menuClose?.());

const openSheets = [];
function makeSheet(sel, onClose) {
  const box = $(sel);
  const sheet = {
    isOpen: () => !box.hidden,
    open() {
      if (sheet.isOpen()) return;
      openSheets.push(sheet);
      show(box);
    },
    close() {
      if (!sheet.isOpen()) return;
      openSheets.splice(openSheets.indexOf(sheet), 1);
      hide(box);
      onClose?.();
    },
  };
  box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('.sheet-close')) sheet.close(); });
  swipeToClose($('.sheet', box), sheet.close);
  return sheet;
}
const closeSheets = () => { while (openSheets.length) openSheets.at(-1).close(); };

let toastTimer;
function toast(msg, { ok = true, label, action } = {}) {
  const t = $('#toast');
  t.innerHTML = (ok ? icon('check') : '') + '<span></span>' + (label ? `<button>${esc(label)}</button>` : '');
  $('span', t).textContent = msg;
  if (label) $('button', t).onclick = () => { hide(t); action(); };
  hide(t); void t.offsetWidth; show(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hide(t), label ? 5000 : 2600);
}

function ask(title, text, okLabel) {
  $('#dlgTitle').textContent = title;
  $('#dlgText').textContent = text;
  $('#dlgOk').textContent = okLabel;
  show($('#dialog'));
  $('#dlgOk').focus();
  return new Promise((resolve) => {
    const done = (v) => () => { hide($('#dialog')); $('#dialog').onclick = null; resolve(v); };
    $('#dlgOk').onclick = done(true);
    $('#dlgCancel').onclick = done(false);
    $('#dialog').onclick = (e) => { if (e.target.id === 'dialog') done(false)(); };
  });
}

const KK_MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];

function fmtDate(iso, long = false) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (LANG === 'kk') {
    const m = KK_MONTHS[d.getMonth()];
    return long ? `${d.getFullYear()} жылғы ${d.getDate()} ${m}` : `${d.getDate()} ${m.slice(0, 3)}.`;
  }
  return d.toLocaleDateString(locale(), long
    ? { day: 'numeric', month: 'long', year: 'numeric' }
    : { day: 'numeric', month: 'short' });
}
