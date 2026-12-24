'use strict';

function markActive() {
  idle.lastInput = Date.now();
}
for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(type, markActive, { passive: true, capture: true });

function checkIdle() {
  if (!me) return;
  const now = Date.now();
  const reading = Boolean(hall.me);
  if (!reading && now - idle.lastInput >= idle.limit) {
    signOut(t('Сессия завершена из-за бездействия'), { idle: true });
    return;
  }
  if (now - idle.lastPing >= IDLE_PING && (reading || idle.lastInput > idle.lastPing)) {
    idle.lastPing = now;
    api.me().catch((e) => { if (e.status === 401) signOut(t('Сессия завершена из-за бездействия'), { idle: true }); });
  }
}

function startIdleWatch() {
  idle.lastInput = idle.lastPing = Date.now();
  clearInterval(idle.timer);
  idle.timer = setInterval(checkIdle, 30000);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkIdle();
});

async function clearUserData(dropOutbox) {
  if (dropOutbox) {
    sync.ops = [];
    await outboxStore.clear().catch(() => {});
  }
  renderNet();
  if (!('caches' in window)) return;
  await Promise.all(['oqyrman-data', 'oqyrman-media'].map((name) => caches.delete(name)));
}
