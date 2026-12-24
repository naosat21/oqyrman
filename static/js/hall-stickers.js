'use strict';

let stickerAt = 0;
const STICKER_COOLDOWN = 2000;
function renderStickers() {
  $('#stickerTray').innerHTML = `<div class="tray-head"><b>${esc(t('Стикеры'))}</b><small>${esc(t(walking || hall.me ? 'Все в зале увидят его над вашим персонажем' : 'Сядьте читать или прогуляйтесь, чтобы отправлять стикеры'))}</small></div>`
    + `<div class="tray-grid">${Object.keys(STICKERS).map((k, i) => `<button type="button" class="tray-item" style="--i:${i}" data-sticker="${k}" ${walking || hall.me ? '' : 'disabled'}>${stickerHTML(k, esc(t(STICKERS[k].label)))}</button>`).join('')}</div>`;
}
function openStickers() {
  closeSoundTray();
  renderStickers();
  show($('#stickerTray'));
  $('#hallSticker').setAttribute('aria-expanded', 'true');
}
function closeStickers() {
  hide($('#stickerTray'));
  $('#hallSticker').setAttribute('aria-expanded', 'false');
}
$('#hallSticker').onclick = () => { haptic(); $('#stickerTray').hidden ? openStickers() : closeStickers(); };
document.addEventListener('pointerdown', (e) => {
  if ($('#stickerTray').hidden || e.target.closest('#stickerTray, #hallSticker')) return;
  closeStickers();
}, { capture: true });
$('#stickerTray').onclick = (e) => {
  const b = e.target.closest('[data-sticker]');
  if (!b || b.disabled) return;
  const key = b.dataset.sticker;
  if (Date.now() - stickerAt < STICKER_COOLDOWN) return;
  if (!walking && !hall.me) return;
  if (walking) flushWalk(true);
  if (!hallSend({ type: 'sticker', sticker: key })) return;
  stickerAt = Date.now();
  haptic();
  const html = stickerHTML(key, esc(t(STICKERS[key].label)));
  launchSticker(b, html, STICKERS[key].tone);
  closeStickers();
};

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function launchSticker(from, html, tone) {
  const target = hall3d?.anchor('me');
  if (!target || reduceMotion.matches || !from.animate) return hall3d?.sticker('me', html);
  const stage = $('#hall3d');
  const box = stage.getBoundingClientRect();
  const src = from.getBoundingClientRect();
  const fx = document.createElement('div');
  fx.className = 'stk-launch';
  fx.innerHTML = html;
  fx.style.left = `${target.x}px`;
  fx.style.top = `${target.y}px`;
  stage.append(fx);
  const dx = src.left - box.left + src.width / 2 - target.x;
  const dy = src.top - box.top + src.height / 2 - target.y;
  const lift = Math.min(90, Math.abs(dy) * 0.5 + 40);
  const fly = fx.animate([
    { transform: `translate(-50%, -100%) translate(${dx}px, ${dy}px) scale(1.15)`, opacity: 1 },
    { transform: `translate(-50%, -100%) translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) scale(1.7) rotate(-8deg)`, offset: 0.45 },
    { transform: 'translate(-50%, -100%) translateY(-10px) scale(.88) rotate(4deg)', offset: 0.8 },
    { transform: 'translate(-50%, -100%) scale(1) rotate(-4deg)' },
  ], { duration: 640, easing: 'cubic-bezier(.3,.7,.2,1)' });
  fly.onfinish = () => {
    hall3d?.sticker('me', html, true);
    fx.remove();
    burst(stage, target.x, target.y - 30, tone);
  };
}

function burst(stage, x, y, tone) {
  const colors = [tone, '#ffd23f', '#ff6b8b', '#5e5ce6', '#22a55b'];
  for (let i = 0; i < 10; i++) {
    const dot = document.createElement('i');
    dot.className = 'stk-spark';
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    dot.style.background = colors[i % colors.length];
    stage.append(dot);
    const a = (i / 10) * Math.PI * 2 + Math.random() * 0.5, r = 46 + Math.random() * 34;
    dot.animate([
      { transform: 'translate(-50%, -50%) scale(.5)', opacity: 1 },
      { transform: `translate(-50%, -50%) translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) rotate(${Math.round(Math.random() * 360)}deg) scale(.4)`, opacity: 0 },
    ], { duration: 620, easing: 'cubic-bezier(.15,.7,.3,1)' }).onfinish = () => dot.remove();
  }
}
