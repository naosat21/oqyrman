'use strict';

let walking = false, walkPos = null, walkSentAt = 0, walkTimer = 0;
const WALK_EVERY = 120;
const touchUI = matchMedia('(pointer: coarse)').matches;

function renderWalkUI() {
  const b = $('#hallWalk');
  b.setAttribute('aria-pressed', String(walking));
  b.classList.toggle('on', walking);
  if (walking) $('#hall3d').classList.remove('touched');
  const label = t(walking ? 'Закончить прогулку' : 'Прогуляться по залу');
  b.setAttribute('aria-label', label);
  b.title = label;
  b.querySelector('span').textContent = t(walking ? 'Завершить' : 'Гулять');
  $('#hallReset').hidden = walking;
  $('#hallRun').hidden = !walking;
  if (!walking) setRun(false);
  renderSitHere();
  syncSeatMarks();
  $('#hallView .h3-hint').textContent = t(walking
    ? (touchUI ? 'Палец слева — идти, справа — осмотреться · нажмите на место, чтобы сесть' : 'WASD — идти, Shift — бегом, E — сесть · нажмите на место в зале')
    : 'Потяните, чтобы осмотреться · нажмите на читателя');
}

function setWalking(on, notify = true) {
  if (on === walking) return;
  if (on && hall.me && !here(hall.me)) return toast(t('Вернитесь в свой зал, чтобы размяться'), { ok: false });
  if (on && !hall3d) return;
  walking = on;
  clearTimeout(walkTimer);
  walkTimer = 0;
  if (on) {
    hall3d.walk({ character: charOf(me.character), name: me.name || t('Читатель'), fromSeat: !!hall.me, gear: rewards.gear });
  } else {
    hall3d?.walk(null);
    walkPos = null;
    if (notify && hall.ws?.readyState === WebSocket.OPEN) hall.ws.send(JSON.stringify({ type: 'stop' }));
  }
  renderWalkUI();
  renderRoom();
  if (hall.me) renderHallPanel();
}

function queueWalk(p) {
  if (!walking && !hm.on) return;
  walkPos = p;
  if (walkTimer) return;
  const wait = WALK_EVERY - (Date.now() - walkSentAt);
  if (wait <= 0) flushWalk();
  else walkTimer = setTimeout(flushWalk, wait);
}

function flushWalk(force = false) {
  walkTimer = 0;
  if ((!walking && !atHome()) || !walkPos || hall.ws?.readyState !== WebSocket.OPEN) return;
  const r = (v, k) => Math.round(v * k) / k;
  const x = clamp(r(walkPos.x, 100), -14.6, 28.6), z = clamp(r(walkPos.z, 100), -6.4, 18.4);
  const yaw = r(Math.atan2(Math.sin(walkPos.yaw), Math.cos(walkPos.yaw)), 1000);
  hall.ws.send(JSON.stringify({ type: 'walk', x, z, yaw }));
  walkSentAt = Date.now();
  if (force) walkPos = { x, z, yaw };
}

$('#hallWalk').onclick = () => { haptic(); setWalking(!walking); };

function setRun(on) {
  const b = $('#hallRun');
  on = Boolean(hall3d?.setRun(on));
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', String(on));
}
$('#hallRun').onclick = () => { haptic(); setRun($('#hallRun').getAttribute('aria-pressed') !== 'true'); };
