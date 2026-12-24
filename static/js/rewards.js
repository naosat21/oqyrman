'use strict';

const rewards = { gear: [], items: [], books: 0, streak: 0, best: 0, seq: 0 };
const REWARDS = {
  pin: { label: 'Значок «Книга»', icon: 'book-open', tone: 'rose' },
  takiya: { label: 'Тақия', icon: 'takiya', tone: 'teal' },
  cap: { label: 'Шапка выпускника', icon: 'cap', tone: 'indigo' },
  medal: { label: 'Медаль', icon: 'medal', tone: 'amber' },
  backpack: { label: 'Рюкзак', icon: 'backpack', tone: 'sky' },
  lantern: { label: 'Фонарик', icon: 'lantern', tone: 'orange' },
  wings: { label: 'Крылья', icon: 'wings', tone: 'violet' },
  crown: { label: 'Корона', icon: 'crown', tone: 'amber' },
};
const rewardSheet = makeSheet('#rewardSheet');

function rewardGoal(it) {
  return it.metric === 'streak'
    ? t('Серия {n} {days} подряд', { n: it.need, days: plural(it.need, 'день', 'дня', 'дней') })
    : t('Прочитано книг: {n}', { n: it.need });
}

function resetRewards() {
  Object.assign(rewards, { gear: [], items: [], books: 0, streak: 0, best: 0, seq: rewards.seq + 1 });
  rewardSheet.close();
}

async function loadRewards() {
  const seq = ++rewards.seq;
  let data;
  try { data = await api.rewards(); } catch { return; }
  const fresh = data.items.filter((it) => it.fresh && REWARDS[it.id]);
  if (fresh.length && me) announceRewards(fresh);
  if (seq !== rewards.seq || !me) return;
  Object.assign(rewards, { gear: data.gear, items: data.items, books: data.books, streak: data.streak, best: data.best_streak });
  hall3d?.wear('me', rewards.gear);
  if (rewardSheet.isOpen()) renderRewards();
  if (hallStatsData) renderToday();
}

function announceRewards(fresh) {
  haptic();
  if (fresh.length > 1) return toast(t('Новых наград: {n}', { n: fresh.length }), { label: t('Посмотреть'), action: openRewards });
  const { id } = fresh[0];
  toast(t('Новая награда: {name}', { name: t(REWARDS[id].label) }), { label: t('Надеть'), action: () => wearReward(id, true) });
}

let wearing = false;
async function wearReward(id, on = !rewards.gear.includes(id)) {
  const item = rewards.items.find((it) => it.id === id);
  if (!item?.earned || wearing) return;
  const slot = (key) => rewards.items.find((it) => it.id === key)?.slot;
  const prev = rewards.gear;
  const next = prev.filter((key) => key !== id && (!on || slot(key) !== item.slot));
  if (on) next.push(id);
  const show3d = (gear) => { rewards.gear = gear; hall3d?.wear('me', gear); renderRewards(); };
  wearing = true;
  haptic();
  show3d(next);
  try { await api.setGear(next); } catch (err) {
    show3d(prev);
    toast(err.message, { ok: false });
  } finally { wearing = false; }
}

function renderRewards() {
  if (!rewardSheet.isOpen()) return;
  const read = books.filter((b) => b.status === 'read');
  const got = rewards.items.filter((it) => it.earned).length;
  $('#rewardSub').textContent = t('Получено {a} из {b}', { a: got, b: rewards.items.length });
  $('#rewardBody').innerHTML = `
    <div class="reward-sum">
      <div><b>${rewards.streak}</b><span>${esc(t('Серия, дн.'))}</span></div>
      <div><b>${rewards.best}</b><span>${esc(t('Лучшая серия'))}</span></div>
      <div><b>${rewards.books}</b><span>${esc(t('Прочитано'))}</span></div>
    </div>
    <div class="reward-grid">${rewards.items.filter((it) => REWARDS[it.id]).map((it) => {
      const r = REWARDS[it.id], on = rewards.gear.includes(it.id);
      return `<button type="button" class="reward${it.earned ? '' : ' locked'}${on ? ' on' : ''}" data-item="${it.id}" aria-pressed="${on}"${it.earned ? '' : ' disabled'}>
        <span class="tile ${r.tone}">${icon(r.icon)}</span><b>${esc(t(r.label))}</b><small>${esc(rewardGoal(it))}</small>
        ${it.earned ? `<em>${esc(t(on ? 'Надето' : 'Надеть'))}</em>` : `<span class="reward-bar" role="img" aria-label="${it.have} / ${it.need}"><i style="width:${Math.round((it.have / it.need) * 100)}%"></i></span><em>${it.have} / ${it.need}</em>`}
      </button>`;
    }).join('')}</div>
    <h3 class="group-title">${esc(t('Моя полка в зале'))}</h3>
    ${read.length
    ? `<div class="reward-shelf">${read.map((b) => `<button type="button" data-book="${esc(b.id)}" title="${esc(bookLabel(b))}"><img src="${esc(thumbOf(b).url)}" alt="${esc(bookLabel(b))}" loading="lazy"></button>`).join('')}</div>`
    : `<p class="notes-empty">${esc(t('Отметьте книгу прочитанной — она появится на вашей полке в зале.'))}</p>`}`;
}

function openRewards() {
  rewardSheet.open();
  renderRewards();
  loadRewards();
}
$('#rewardBody').onclick = (e) => {
  const item = e.target.closest('[data-item]');
  if (item) return wearReward(item.dataset.item);
  const book = books.find((b) => b.id === e.target.closest('[data-book]')?.dataset.book);
  if (!book) return;
  rewardSheet.close();
  if (hallFull()) setHallFull(false);
  openViewer(book);
};

function fillMyShelf() {
  hall3d?.myShelf(t('Моя полка'), books.filter((b) => b.status === 'read').map((b) => thumbOf(b).url));
}
