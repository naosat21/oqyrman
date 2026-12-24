'use strict';

function hallFallback() {
  $('#hallView .room').classList.remove('is-loading');
  $('#hallView .room').classList.add('is-failed');
}
function ensureHall3D() {
  if (hall3d || hall3dLoading) return;
  if (!window.WebGLRenderingContext) return hallFallback();
  hall3dLoading = true;
  import('/hall3d.js').then((m) => {
    seatKinds = m.SEAT_KINDS || [];
    hall3d = m.mount($('#hall3d'), $('#hallLabels'), { onSelect: openReader, onMove: queueWalk, onSeat: pickSeat, onNear: nearSeat, onArrive: sitAt, onShelf: openRewards });
    if (!hall3d) return hallFallback();
    $('#hall3d').hidden = false;
    $('#hallView .room').classList.replace('is-loading', 'is-3d');
    hall3d.setActive(view === 'hall');
    applyStyle();
    applySeason();
    fillMyShelf();
    renderRoom();
  }).catch(hallFallback).finally(() => { hall3dLoading = false; });
}
$('#hallReset').onclick = () => { haptic(); hall3d?.reset(); };

const SEASONS = {
  auto: { label: 'По календарю', icon: 'season', tone: 'indigo' },
  classic: { label: 'Без украшений', icon: 'hall', tone: 'amber' },
  winter: { label: 'Зима', icon: 'snow', tone: 'sky' },
  spring: { label: 'Весна', icon: 'flower', tone: 'rose' },
  summer: { label: 'Лето', icon: 'sunny', tone: 'green' },
  autumn: { label: 'Осень', icon: 'leaf', tone: 'orange' },
};
const HALL_STYLES = {
  classic: { label: 'Классический', sub: 'Дерево, камин и зелёные лампы', icon: 'hall', tone: 'amber' },
  modern: { label: 'Современный', sub: 'Светлые столы, ноутбуки и LED-свет', icon: 'bolt', tone: 'sky' },
};
const stylePref = () => (HALL_STYLES[localStorage.getItem('hallStyle')] ? localStorage.getItem('hallStyle') : 'classic');
const applyStyle = () => hall3d?.setStyle(stylePref());
const seasonPref = () => (SEASONS[localStorage.getItem('hallSeason')] ? localStorage.getItem('hallSeason') : 'auto');
function applySeason() {
  const shown = hall3d?.setSeason(seasonPref());
  if (!shown) return;
  const b = $('#hallSeason');
  const label = `${t('Сезон зала')}: ${t(SEASONS[shown].label)}`;
  b.title = label;
  b.setAttribute('aria-label', label);
  b.querySelector('span').textContent = t(SEASONS[shown].label);
  b.querySelector('use').setAttribute('href', `#i-${SEASONS[shown].icon}`);
}
$('#hallSeason').onclick = async () => {
  haptic();
  closeStickers();
  closeSoundTray();
  const pref = seasonPref(), style = stylePref();
  const pick = await choose(t('Оформление зала'), [
    { heading: t('Стиль') },
    ...Object.entries(HALL_STYLES).map(([value, s]) => ({ value: `style:${value}`, label: t(s.label), sub: t(s.sub), icon: s.icon, tone: s.tone, on: value === style })),
    { heading: t('Сезон') },
    ...Object.entries(SEASONS).map(([value, s]) => ({
      value, label: t(s.label), icon: s.icon, tone: s.tone, on: value === pref,
      sub: value === 'auto' ? t('Меняется вместе с временем года') : '',
    })),
  ], t('Видно только вам'));
  if (!pick) return;
  if (pick.startsWith('style:')) {
    localStorage.setItem('hallStyle', pick.slice(6));
    applyStyle();
    return;
  }
  localStorage.setItem('hallSeason', pick);
  applySeason();
};
