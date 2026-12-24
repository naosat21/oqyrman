'use strict';

function showView(name) {
  if (arranging) setArranging(false);
  view = name;
  $('#shelfView').hidden = name !== 'shelf';
  $('#hallView').hidden = name !== 'hall';
  $('#notesView').hidden = name !== 'notes';
  $('#profileView').hidden = name !== 'profile';
  if (name === 'notes') { renderAllNotes(); loadAllNotes(); }
  if (name === 'profile') { renderProfile(); renderPushRows(); }
  setTab(name);
  requestAnimationFrame(syncNavbar);
  if (name === 'hall') { ensureHall3D(); renderHall(); loadHallStats(); } else { setHallFull(false); closeReader(); closeStickers(); closeSoundTray(); setWalking(false); }
  if (name === 'shelf') requestAnimationFrame(fillBookcase);
  hall3d?.setActive(name === 'hall');
  syncSound();
  scrollTo({ top: 0 });
}

function setTab(name) {
  $$('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === name));
  placeLens();
}

const lens = $('.tab-lens');
function placeLens() {
  const on = $('.tab.on');
  lens.classList.toggle('show', Boolean(on?.offsetWidth));
  if (!on?.offsetWidth) return;
  lens.style.width = on.offsetWidth + 'px';
  lens.style.transform = `translateX(${on.offsetLeft}px)`;
}
const lensObserver = new ResizeObserver(placeLens);
$$('.tabbar .tab').forEach((el) => lensObserver.observe(el));

const VIEW_IDS = { shelf: 'shelfView', hall: 'hallView', notes: 'notesView', profile: 'profileView' };
const navbar = $('#navbar');
let navFrame = 0;
function syncNavbar() {
  navFrame = 0;
  const h1 = $(`#${VIEW_IDS[view]} .top h1`);
  const on = Boolean(h1?.offsetParent) && h1.getBoundingClientRect().bottom < navbar.offsetHeight;
  navbar.classList.toggle('on', on);
  if (on) $('#navTitle').textContent = h1.textContent;
}
addEventListener('scroll', () => { if (!navFrame) navFrame = requestAnimationFrame(syncNavbar); }, { passive: true });

$$('.tab').forEach((t) => {
  t.onclick = () => {
    const tab = t.dataset.tab;
    closeOverlays();
    if (tab === 'shelf' || tab === 'hall' || tab === 'notes' || tab === 'profile') showView(tab);
  };
});
$('#addBtn').onclick = () => addBook();

function closeOverlays() {
  closeViewer();
  setTab(view);
}

document.addEventListener('click', (e) => {
  const backdrop = e.target.classList.contains('overlay') && !['dialog', 'finishDlg', 'menu', 'promptDlg', 'pwSheet', 'readerSheet', 'resetSheet', 'clubSheet', 'rewardSheet', 'quoteSheet', 'deleteSheet'].includes(e.target.id);
  if (e.target.closest('[data-close]') || backdrop) closeOverlays();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (promptClose) return promptClose();
  if (menuClose) return menuClose();
  if (!$('#dialog').hidden) return $('#dlgCancel').click();
  if (openSheets.length) return openSheets.at(-1).close();
  if (!$('#pwSheet').hidden) return closePwSheet();
  if (clubOpen) return closeClub();
  if (!$('#resetSheet').hidden) return closeReset();
  if (!$('#stickerTray').hidden) return closeStickers();
  if (!$('#soundTray').hidden) return closeSoundTray();
  if (readerOpen) return closeReader();
  if (hallFull()) return setHallFull(false);
  if (!$('#finishDlg').hidden) return $('#finishKeep').click();
  if (!$('#editor').hidden) return backToCamera();
  if (!$('#camera').hidden) return $('#camClose').click();
  if (arranging) return setArranging(false);
  closeOverlays();
});
