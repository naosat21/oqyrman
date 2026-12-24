'use strict';

const rc = { year: false, date: new Date(), data: null, seq: 0 };
const recapSheet = makeSheet('#recapSheet', () => { rc.seq++; });
api.recap = (at) => request(`/recap?at=${at}&tz=${new Date().getTimezoneOffset()}`);
const RU_MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const monthName = (m) => (LANG === 'kk' ? KK_MONTHS : RU_MONTHS)[m];
const upper = (s) => s[0].toUpperCase() + s.slice(1);
const recapAt = () => (rc.year ? String(rc.date.getFullYear()) : `${rc.date.getFullYear()}-${String(rc.date.getMonth() + 1).padStart(2, '0')}`);
const recapName = () => (rc.year ? t('{y} год', { y: rc.date.getFullYear() }) : `${upper(monthName(rc.date.getMonth()))} ${rc.date.getFullYear()}`);
const hoursText = (min) => (min < 60 ? t('{n} мин', { n: min }) : t('{h} ч {m} мин', { h: Math.floor(min / 60), m: min % 60 }));

function openRecap() {
  rc.date = new Date();
  recapSheet.open();
  loadRecap();
}
async function loadRecap() {
  const seq = ++rc.seq, now = new Date();
  $('#recapName').textContent = recapName();
  $('#recapNext').disabled = rc.year ? rc.date.getFullYear() >= now.getFullYear() : recapAt() >= `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  $('#recapPrev').disabled = rc.date.getFullYear() <= 2020;
  for (const b of $$('#recapSeg button')) b.classList.toggle('on', (b.dataset.span === 'year') === rc.year);
  $('#recapBody').classList.add('busy');
  try {
    const data = await api.recap(recapAt());
    if (seq !== rc.seq) return;
    rc.data = data;
    renderRecap();
  } catch (err) { if (seq === rc.seq) toast(err.message, { ok: false }); } finally { if (seq === rc.seq) $('#recapBody').classList.remove('busy'); }
}
$('#recapSeg').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  rc.year = b.dataset.span === 'year';
  if (!rc.year && rc.date > new Date()) rc.date = new Date();
  loadRecap();
};
const shiftRecap = (k) => { rc.date = rc.year ? new Date(rc.date.getFullYear() + k, rc.date.getMonth(), 1) : new Date(rc.date.getFullYear(), rc.date.getMonth() + k, 1); loadRecap(); };
$('#recapRow').onclick = () => { haptic(); openRecap(); };
$('#recapPrev').onclick = () => shiftRecap(-1);
$('#recapNext').onclick = () => shiftRecap(1);

const barName = (i) => (rc.year ? monthName(i) : LANG === 'kk' ? `${i + 1} ${monthName(rc.date.getMonth())}` : new Date(rc.date.getFullYear(), rc.date.getMonth(), i + 1).toLocaleDateString('ru', { day: 'numeric', month: 'long' }));
function renderRecap() {
  const d = rc.data, box = $('#recapBody'), empty = !d.minutes && !d.pages && !d.finished.length && !d.quotes;
  $('#recapShare').hidden = empty;
  if (empty) {
    box.innerHTML = `<div class="quotes-empty"><span class="tile indigo">${icon('chart')}</span><b>${esc(t('Пока пусто'))}</b><small>${esc(t('Читайте книги и садитесь в зале: итоги соберутся сами'))}</small></div>`;
    return;
  }
  const top = Math.max(1, ...d.bars), best = d.bars.indexOf(Math.max(...d.bars));
  const tile = (value, label, ic, tone) => `<div><i class="tile ${tone}">${icon(ic)}</i><b>${esc(value)}</b><span>${esc(label)}</span></div>`;
  const rows = (list, name) => list.map((x) => `<li class="cell"><span class="cell-label">${esc(t(x[name]))}</span><span class="cell-value">${x.minutes ? esc(hoursText(x.minutes)) : ''}</span></li>`).join('');
  box.innerHTML = `<div class="stats recap-stats">${tile(hoursText(d.minutes), t('в зале'), 'clock', 'teal')}${tile(d.pages, plural(d.pages, 'страница', 'страницы', 'страниц'), 'book-open', 'amber')}
      ${tile(d.finished.length, plural(d.finished.length, 'книга дочитана', 'книги дочитаны', 'книг дочитано'), 'check', 'green')}${tile(d.active_days, plural(d.active_days, 'день с книгой', 'дня с книгой', 'дней с книгой'), 'flame', 'orange')}</div>
    ${d.minutes ? `<figure class="recap-chart"><figcaption><b>${esc(t(rc.year ? 'Минуты по месяцам' : 'Минуты по дням'))}</b><span id="recapTip">${esc(t('Лучший результат: {day}, {time}', { day: barName(best), time: hoursText(d.bars[best]) }))}</span></figcaption>
      <div class="recap-bars">${d.bars.map((n, i) => `<button type="button" data-i="${i}" class="${i === best ? 'best' : ''}" aria-label="${esc(`${barName(i)}: ${hoursText(n)}`)}"><i data-h="${n ? Math.max(4, Math.round((n / top) * 100)) : 0}"></i></button>`).join('')}</div>
      <div class="recap-axis">${(rc.year ? [0, 3, 6, 9, 11] : [0, 7, 14, 21, d.bars.length - 1]).map((i) => `<span style="left:${((i + 0.5) / d.bars.length) * 100}%">${rc.year ? esc(monthName(i).slice(0, 3)) : i + 1}</span>`).join('')}</div></figure>` : ''}
    ${d.authors.length ? `<h3 class="group-title">${esc(t('Любимые авторы'))}</h3><ul class="group">${rows(d.authors, 'name')}</ul>` : ''}
    ${d.finished.length ? `<h3 class="group-title">${esc(t('Дочитанные книги'))}</h3><div class="reward-shelf">${d.finished.map((f) => { const b = books.find((x) => x.id === f.id); return b ? `<button type="button" data-book="${esc(b.id)}" title="${esc(bookLabel(b))}"><img src="${esc(thumbOf(b).url)}" alt="${esc(bookLabel(b))}"></button>` : ''; }).join('')}</div>` : ''}
    ${d.books.length ? `<h3 class="group-title">${esc(t('Больше всего времени'))}</h3><ul class="group">${rows(d.books, 'title')}</ul>` : ''}`;
  for (const bar of $$('.recap-bars i', box)) bar.style.height = bar.dataset.h + '%';
}
const recapTip = (e) => {
  const b = e.target.closest('.recap-bars button');
  if (!b) return;
  for (const x of $$('.recap-bars .on')) x.classList.remove('on');
  b.classList.add('on');
  $('#recapTip').textContent = b.getAttribute('aria-label');
};
for (const type of ['pointerover', 'focusin', 'click']) $('#recapBody').addEventListener(type, recapTip);
$('#recapBody').addEventListener('click', (e) => {
  const book = books.find((b) => b.id === e.target.closest('[data-book]')?.dataset.book);
  if (book) { recapSheet.close(); openViewer(book); }
});

$('#recapShare').onclick = async () => {
  const d = rc.data, style = CARD_STYLES.night, [w, h] = CARD_SIZES.story;
  haptic();
  await Promise.all(['700 90px Literata', '700 60px Inter'].map((f) => document.fonts.load(f, 'Аә1').catch(() => {})));
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = canvas.getContext('2d');
  cardBase(g, w, h, style);
  g.textAlign = 'center';
  g.fillStyle = style.soft;
  g.font = '600 40px Inter, sans-serif';
  g.fillText(t('Моё чтение'), w / 2, 230);
  g.fillStyle = style.ink;
  g.font = '700 96px Literata, serif';
  g.fillText(recapName(), w / 2, 340);
  const facts = [[hoursText(d.minutes), t('в зале')], [d.pages, plural(d.pages, 'страница', 'страницы', 'страниц')],
    [d.finished.length, plural(d.finished.length, 'книга дочитана', 'книги дочитаны', 'книг дочитано')], [d.active_days, plural(d.active_days, 'день с книгой', 'дня с книгой', 'дней с книгой')]];
  facts.forEach(([value, label], i) => {
    const x = 110 + (i % 2) * 445, y = 440 + Math.floor(i / 2) * 260;
    g.fillStyle = 'rgba(255,255,255,.08)';
    g.beginPath(); g.roundRect(x, y, 415, 230, 36); g.fill();
    g.fillStyle = style.mark;
    let size = 80;
    do { g.font = `700 ${size}px Inter, sans-serif`; size -= 4; } while (g.measureText(value).width > 370);
    g.fillText(value, x + 207, y + 118);
    g.fillStyle = style.soft;
    g.font = '600 32px Inter, sans-serif';
    g.fillText(label, x + 207, y + 180);
  });
  const top = Math.max(1, ...d.bars), step = 860 / d.bars.length;
  d.bars.forEach((n, i) => {
    const bh = Math.max(6, (n / top) * 220);
    g.fillStyle = n ? style.mark : 'rgba(255,255,255,.16)';
    g.beginPath(); g.roundRect(110 + i * step + step * 0.12, 1250 - bh, step * 0.76, bh, Math.min(8, step * 0.3)); g.fill();
  });
  if (d.authors.length) {
    g.fillStyle = style.soft;
    g.font = '600 36px Inter, sans-serif';
    g.fillText(t('Любимые авторы'), w / 2, 1390);
    g.fillStyle = style.ink;
    d.authors.slice(0, 3).forEach((a, i) => g.fillText(wrapText(g, a.name, '600 52px Literata, serif', 860)[0], w / 2, 1470 + i * 78));
  }
  cardBrand(g, w, h, style);
  sharePicture(canvas, `oqyrman-${recapAt()}.png`);
};
