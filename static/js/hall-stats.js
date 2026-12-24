'use strict';

const GOALS = [10, 15, 20, 30, 45, 60];
let hallStatsData = null, hallStatsSeq = 0;

function loadHallStats() {
  const seq = ++hallStatsSeq;
  api.hallStats().then((st) => {
    if (seq !== hallStatsSeq || !me) return;
    hallStatsData = st;
    renderToday();
  }).catch(() => {});
}

const WEEKDAYS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

function goalHTML(st) {
  const p = Math.min(1, st.today / st.goal);
  const top = Math.max(st.goal, ...st.week.map((d) => d.minutes));
  return `
    <div class="today-head">
      <div class="goal-ring${p >= 1 ? ' done' : ''}" role="img" aria-label="${esc(t('{a} из {b} мин', { a: st.today, b: st.goal }))}">
        <svg viewBox="0 0 44 44" aria-hidden="true"><circle class="track" cx="22" cy="22" r="18"/>${p > 0 ? `<circle class="fill" cx="22" cy="22" r="18" pathLength="100" stroke-dasharray="${(p * 100).toFixed(1)} 100"/>` : ''}</svg>
        <b>${st.today}</b>
      </div>
      <div class="today-text">
        <b>${esc(t(p >= 1 ? 'Цель на сегодня выполнена' : 'Сегодня'))}</b>
        <span>${esc(t('{a} из {b} мин', { a: st.today, b: st.goal }))}</span>
      </div>
      <button type="button" class="chip" data-goal-pick>${icon('flame')}${esc(t('Цель'))}</button>
    </div>
    <div class="week">${st.week.map((d, i) => `
      <div class="day${i === st.week.length - 1 ? ' now' : ''}${d.minutes >= st.goal ? ' hit' : ''}" title="${esc(t('{n} мин', { n: d.minutes }))}">
        <div class="bar"><i data-h="${d.minutes ? Math.max(8, Math.round((d.minutes / top) * 100)) : 0}"></i></div>
        <small>${esc(t(WEEKDAYS[new Date(d.day + 'T12:00:00').getDay()]))}</small>
      </div>`).join('')}</div>
    <div class="today-foot">
      <span>${icon('flame')}${esc(t('Серия: {n} {days}', { n: st.streak, days: plural(st.streak, 'день', 'дня', 'дней') }))}</span>
      <span>${icon('clock')}${esc(t('Всего: {n} мин', { n: st.minutes }))}</span>
    </div>`;
}

function renderToday() {
  const st = hallStatsData, el = $('#hallToday');
  $('#todayGoal').hidden = !st;
  renderFacts();
  if (!st) return;
  el.hidden = false;
  $('#todayGoal').innerHTML = goalHTML(st);
  el.innerHTML = goalHTML(st) + `<button id="rewardsBtn" type="button" class="rewards-row">${icon('medal')}<span><b>${esc(t('Награды и моя полка'))}</b><small>${esc(t('Получено {a} из {b}', { a: rewards.items.filter((it) => it.earned).length, b: rewards.items.length || 8 }))}</small></span>${icon('chev')}</button>`;
  for (const bar of $$('#todayGoal .week i, #hallToday .week i')) bar.style.height = bar.dataset.h + '%';
  for (const b of $$('[data-goal-pick]')) b.onclick = pickGoal;
  $('#rewardsBtn').onclick = () => { haptic(); openRewards(); };
}

async function pickGoal() {
  const goal = hallStatsData?.goal || me.daily_goal || 20;
  const v = await choose(t('Цель на день'), GOALS.map((value) => ({
    value, icon: 'flame', tone: 'orange', label: t('{n} мин в день', { n: value }), on: value === goal,
  })), t('Сколько минут вы хотите читать каждый день'));
  if (!v || v === goal) return;
  try {
    me = await api.updateMe({ daily_goal: v });
    if (hallStatsData) hallStatsData.goal = v;
    renderToday();
    haptic();
  } catch (err) { toast(err.message, { ok: false }); }
}
setInterval(() => { if (view === 'hall' && !document.hidden) tickHall(); }, 1000);

function showFinished() {
  const f = hall.finished[0];
  if (!f || !$('#finishDlg').hidden) return;
  setHallFull(false);
  $('#finishChar').dataset.char = charOf(me.character);
  $('#finishChar').innerHTML = portrait(me.character);
  $('#finishText').textContent = t('{min} минут с книгой «{book}». Персонаж встал с места.', { min: f.minutes, book: t(f.book) });
  $('#finishStreak').innerHTML = icon('flame') + esc(t('Серия: {n} {days}', { n: f.streak, days: plural(f.streak, 'день', 'дня', 'дней') }));
  $('#finishCheers').hidden = !f.cheers;
  $('#finishCheers').textContent = f.cheers ? t('Вас поддержали {n} {times} 👏', { n: f.cheers, times: plural(f.cheers, 'раз', 'раза', 'раз') }) : '';
  show($('#finishDlg'));
  haptic();
}

function closeFinished() {
  const f = hall.finished.shift();
  hide($('#finishDlg'));
  if (!f) return;
  hallSend({ type: 'ack', session_id: f.session_id });
  setTimeout(showFinished, 300);
}
$('#finishKeep').onclick = closeFinished;
$('#finishDlg').onclick = (e) => { if (e.target.id === 'finishDlg') closeFinished(); };
