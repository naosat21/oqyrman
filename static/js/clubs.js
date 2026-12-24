'use strict';

let clubs = [];
let clubOpen = null;
const INVITE_RE = /^[A-Za-z0-9_-]{16}$/;
const CLUB_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function loadClubs() {
  try {
    clubs = await api.clubs();
  } catch { return; }
  if (hall.club && !clubs.some((c) => c.id === hall.club)) enterSpace(null);
  renderRoomTabs();
  if (clubOpen) renderClub();
  renderTodayClass();
}

const clubMembersText = (n) => t('Участников: {n}', { n });
const inviteLink = (club) => `${location.origin}/#join=${club.invite}`;

async function clubMenu() {
  const act = await choose(t('Клубы'), [
    { value: 'create', icon: 'plus', tone: 'green', label: t('Создать клуб'), sub: t('Отдельный зал для класса или книжного клуба') },
    { value: 'class', icon: 'cap', tone: 'violet', label: t('Создать класс'), sub: t('Книги со сроками, вопросы и прогресс учеников') },
    { value: 'join', icon: 'link', tone: 'teal', label: t('Вступить по ссылке'), sub: t('Вставьте ссылку-приглашение') },
  ]);
  if (act === 'class') openNewClass();
  if (act === 'create') {
    const name = await promptText(t('Название клуба'), '', t('Создать'), { placeholder: t('Например, Книжный клуб 10 «А»') });
    if (!name) return;
    try {
      const club = await api.createClub(name);
      clubs.push(club);
      enterSpace(club.id);
      openClub(club.id);
      toast(t('Клуб создан'));
    } catch (err) { toast(err.message, { ok: false }); }
  }
  if (act === 'join') {
    const text = await promptText(t('Ссылка-приглашение'), '', t('Продолжить'), { placeholder: 'https://…/#join=…', max: 300 });
    const code = text?.match(/([A-Za-z0-9_-]{16})\s*$/)?.[1];
    if (text && !code) return toast(t('Ссылка-приглашение недействительна'), { ok: false });
    if (code) joinFlow(code);
  }
}

async function joinFlow(code) {
  try {
    const club = await api.previewClub(code);
    if (isClass(club)) {
      if (!club.joined) return openJoinClass(club, code);
      await loadClubs();
      return openClassroom(club.id);
    }
    if (!club.joined) {
      const ok = await ask(t('Вступить в клуб «{name}»?', { name: club.name }), t('Участники клуба читают в отдельном зале и видят друг друга. {members}.', { members: clubMembersText(club.members) }), t('Вступить'));
      if (!ok) return;
      await api.joinClub(code);
      toast(t('Вы вступили в клуб «{name}»', { name: club.name }));
    }
    await loadClubs();
    showView('hall');
    enterSpace(club.id);
  } catch (err) { toast(err.message, { ok: false }); }
}

async function openClub(id) {
  clubOpen = id;
  $('#clubMembers').innerHTML = '';
  renderClub();
  renderClubReads();
  loadReads();
  show($('#clubSheet'));
  try {
    const list = await api.clubMembers(id);
    if (clubOpen === id) renderMembers(list);
  } catch (err) {
    if (err.status === 404) { closeClub(); loadClubs(); }
    toast(err.message, { ok: false });
  }
}

function closeClub() {
  clubOpen = null;
  hide($('#clubSheet'));
}

function renderClub() {
  const club = clubs.find((c) => c.id === clubOpen);
  if (!club) return closeClub();
  const owner = club.role === 'owner';
  const group = isClass(club);
  $('#clubTitle').textContent = club.name;
  $('#clubReads').previousElementSibling.hidden = $('#clubReads').hidden = group;
  $('#clubSub').textContent = `${t(group ? (owner ? 'Вы учитель' : 'Вы ученик') : owner ? 'Вы владелец' : 'Вы участник')} · ${clubMembersText(club.members)}`;
  $('#clubInvite').hidden = !owner;
  if (owner) $('#clubLink').value = inviteLink(club);
  const row = (act, ic, tone, label, danger = false) =>
    `<button type="button" class="cell${danger ? ' danger' : ''}" data-act="${act}"><span class="tile ${tone}">${icon(ic)}</span><span class="cell-label">${esc(label)}</span></button>`;
  $('#clubActions').innerHTML = owner
    ? row('rename', 'edit', 'blue', t('Переименовать')) + row('reset', 'retake', 'indigo', t('Создать новую ссылку')) + row('delete', 'trash', 'red', t(group ? 'Удалить класс' : 'Удалить клуб'), true)
    : row('leave', 'logout', 'red', t(group ? 'Выйти из класса' : 'Выйти из клуба'), true);
}

function renderMembers(list) {
  const club = clubs.find((c) => c.id === clubOpen);
  const owner = club?.role === 'owner';
  $('#clubMembers').innerHTML = list.map((m) => `<li class="cell member">
    <span class="avatar mini" data-char="${charOf(m.character)}">${portrait(m.character)}</span>
    <span class="cell-label">${esc(m.name || t('Читатель'))}${m.id === me.id ? ` <small>${esc(t('Вы'))}</small>` : ''}</span>
    ${m.role === 'owner' ? `<span class="cell-value">${esc(t('Владелец'))}</span>` : ''}
    ${owner && m.role !== 'owner' ? `<button type="button" class="icon-btn" data-remove="${m.id}" data-name="${esc(m.name || t('Читатель'))}" aria-label="${esc(t('Исключить из клуба'))}">${icon('close')}</button>` : ''}
  </li>`).join('');
}

async function copyText(text, input = $('#clubLink')) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    input.select();
    return document.execCommand?.('copy') ?? false;
  }
}

$('#clubClose').onclick = closeClub;
$('#clubSheet').addEventListener('click', (e) => { if (e.target.id === 'clubSheet') closeClub(); });
swipeToClose($('.club-sheet'), closeClub);
$('#clubCopy').onclick = async () => {
  const club = clubs.find((c) => c.id === clubOpen);
  if (club && await copyText(inviteLink(club))) toast(t('Ссылка скопирована'));
};
$('#clubShare').onclick = async () => {
  const club = clubs.find((c) => c.id === clubOpen);
  if (!club) return;
  offerLink(club.name, t(isClass(club) ? 'Вступайте в класс «{name}» в Oqyrman' : 'Присоединяйтесь к клубу «{name}» в Oqyrman', { name: club.name }), inviteLink(club));
};
async function offerLink(title, text, url) {
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); } catch {}
  } else if (await copyText(url, $('#parentLink') || undefined)) toast(t('Ссылка скопирована'));
}
$('#clubMembers').onclick = async (e) => {
  const b = e.target.closest('[data-remove]');
  if (!b) return;
  const id = clubOpen;
  if (teaches(id)) { cl.id = id; if (await removePupil(b.dataset.remove, b.dataset.name) && clubOpen === id) openClub(id); return; }
  const ok = await ask(t('Исключить из клуба?'), t('{name} больше не сможет заходить в зал клуба. Вернуться можно только по новой ссылке.', { name: b.dataset.name }), t('Исключить'));
  if (!ok) return;
  try {
    await api.removeMember(id, b.dataset.remove);
    const club = clubs.find((c) => c.id === id);
    if (club) club.members -= 1;
    if (clubOpen === id) openClub(id);
  } catch (err) { toast(err.message, { ok: false }); }
};
$('#clubActions').onclick = async (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  const club = clubs.find((c) => c.id === clubOpen);
  if (!act || !club) return;
  try {
    if (act === 'rename') {
      const name = await promptText(t(isClass(club) ? 'Название класса' : 'Название клуба'), club.name, t('Сохранить'), { placeholder: t('Например, Книжный клуб 10 «А»') });
      if (!name || name === club.name) return;
      Object.assign(club, await api.renameClub(club.id, name));
      renderClub();
      renderRoomTabs();
      renderClassroom();
    }
    if (act === 'reset') {
      if (!await ask(t('Создать новую ссылку?'), t('Старая ссылка перестанет работать. Участники клуба останутся.'), t('Создать'))) return;
      Object.assign(club, await api.resetInvite(club.id));
      renderClub();
      renderClassroom();
      toast(t('Новая ссылка готова'));
    }
    if (act === 'delete') {
      if (!await ask(t(isClass(club) ? 'Удалить класс «{name}»?' : 'Удалить клуб «{name}»?', { name: club.name }), t(isClass(club) ? 'Задания, прогресс и ответы учеников удалятся. Это действие нельзя отменить.' : 'Зал клуба закроется для всех участников. Это действие нельзя отменить.'), t('Удалить'))) return;
      await api.deleteClub(club.id);
      clubs = clubs.filter((c) => c !== club);
      closeClub();
      if (hall.club === club.id) enterSpace(null);
      renderRoomTabs();
      leaveClassroom(club);
      toast(t(isClass(club) ? 'Класс удалён' : 'Клуб удалён'));
    }
    if (act === 'leave') {
      if (!await ask(t(isClass(club) ? 'Выйти из класса «{name}»?' : 'Выйти из клуба «{name}»?', { name: club.name }), t(isClass(club) ? 'Ваш прогресс и ответы в этом классе удалятся.' : 'Вернуться можно будет только по ссылке-приглашению.'), t('Выйти'))) return;
      await api.removeMember(club.id, me.id);
      clubs = clubs.filter((c) => c !== club);
      closeClub();
      if (hall.club === club.id) enterSpace(null);
      renderRoomTabs();
      leaveClassroom(club);
    }
  } catch (err) { toast(err.message, { ok: false }); }
};
