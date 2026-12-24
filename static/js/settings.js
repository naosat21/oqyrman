'use strict';

const THEME_LABELS = { light: 'Светлая', dark: 'Тёмная', auto: 'Как в системе' };
const THEME_ICONS = { light: 'sun', dark: 'moon', auto: 'magic' };

function applyTheme(pref) {
  localStorage.setItem('theme', pref);
  const mode = pref === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : pref;
  document.documentElement.dataset.theme = mode;
  $('meta[name="theme-color"]').content = mode === 'light' ? '#f4ede1' : '#16120e';
  $('#themeValue').textContent = t(THEME_LABELS[pref] || THEME_LABELS.auto);
  $$('.theme-toggle').forEach((b) => {
    b.querySelector('use').setAttribute('href', mode === 'light' ? '#i-moon' : '#i-sun');
    b.setAttribute('aria-label', t(mode === 'light' ? 'Тёмная тема' : 'Светлая тема'));
  });
}
$$('.theme-toggle').forEach((b) => {
  b.onclick = () => {
    const root = document.documentElement;
    root.classList.add('theme-anim');
    applyTheme(root.dataset.theme === 'light' ? 'dark' : 'light');
    setTimeout(() => root.classList.remove('theme-anim'), 450);
  };
});
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
  if ((localStorage.getItem('theme') || 'auto') === 'auto') applyTheme('auto');
});
$('#themeRow').onclick = async () => {
  const pref = localStorage.getItem('theme') || 'auto';
  const mode = await choose(t('Тема'), Object.entries(THEME_LABELS).map(([value, label]) => ({ value, label: t(label), icon: THEME_ICONS[value], tone: 'indigo', on: value === pref })));
  if (mode) applyTheme(mode);
};

function renderLangSeg() {
  $('#langValue').textContent = LANGS[LANG];
  $$('#authLang button').forEach((b) => {
    b.classList.toggle('on', b.dataset.lang === LANG);
    b.setAttribute('aria-pressed', String(b.dataset.lang === LANG));
  });
  $$('.lang-code').forEach((el) => { el.textContent = LANG === 'kk' ? 'ҚАЗ' : 'РУС'; });
  $$('.lang-btn').forEach((b) => b.setAttribute('aria-label', t('Сменить язык') + ': ' + LANGS[LANG]));
}
$('#authLang').onclick = (e) => {
  const b = e.target.closest('button[data-lang]');
  if (b) setLang(b.dataset.lang);
};
async function pickLang() {
  const lang = await choose(t('Язык'), Object.entries(LANGS).map(([value, label]) => ({ value, label, icon: 'globe', tone: 'sky', on: value === LANG })));
  if (lang) setLang(lang);
}
$$('.lang-btn, #langRow').forEach((b) => { b.onclick = pickLang; });
window.addEventListener('langchange', () => {
  renderLangSeg();
  applyTheme(localStorage.getItem('theme') || 'auto');
  renderAuthMode();
  if (!me) return;
  renderAll();
  if (hm.on) renderHome();
  if (cr.data) renderCoread();
  renderClassroom();
  renderClassSheet();
  if (recapSheet.isOpen() && rc.data) { $('#recapName').textContent = recapName(); renderRecap(); }
  if (view === 'profile') renderProfile();
  if (vw.book) {
    $('#viewerMeta').textContent = t('Добавлена {date}', { date: fmtDate(vw.book.created_at, true) });
    renderActions();
    renderPdfBox();
    renderNotes();
  }
  if (view === 'notes') renderAllNotes();
  renderHall();
  renderRoom();
  renderToday();
  renderWalkUI();
  if (readerOpen) renderReader();
  if (!$('#stickerTray').hidden) renderStickers();
  if (!$('#soundTray').hidden) renderSoundTray();
  renderRewards();
});
renderLangSeg();
