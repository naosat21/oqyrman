'use strict';

// Quotes and monthly results as pictures for stories and messengers.
const CARD_STYLES = {
  paper: { label: 'Бумага', bg: ['#fbf4e6', '#efdfc4'], ink: '#2d231a', soft: '#8a6f4d', mark: '#d99a3d' },
  night: { label: 'Ночь', bg: ['#141a2c', '#2b2145'], ink: '#fdf6e9', soft: '#c9b893', mark: '#f2b85b' },
  forest: { label: 'Лес', bg: ['#23463b', '#122a26'], ink: '#f5f1e3', soft: '#a9c4a5', mark: '#e8c27a' },
  sunset: { label: 'Закат', bg: ['#f08a5d', '#8c2f55'], ink: '#fffaf2', soft: '#ffd9bd', mark: '#ffe3a3' },
  cover: { label: 'Обложка', bg: ['#20222a', '#20222a'], ink: '#ffffff', soft: '#e5ddcf', mark: '#f2b85b' },
};
const CARD_SIZES = { post: [1080, 1350], story: [1080, 1920] };
const card = { quote: null, style: 'paper', size: 'post', image: null, seq: 0 };
const cardSheet = makeSheet('#cardSheet');

const loadPicture = (url) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = url;
});
function cardBase(g, w, h, style, image) {
  const fill = g.createLinearGradient(0, 0, w * 0.5, h);
  fill.addColorStop(0, style.bg[0]);
  fill.addColorStop(1, style.bg[1]);
  g.fillStyle = fill;
  g.fillRect(0, 0, w, h);
  if (style !== CARD_STYLES.cover || !image) return;
  // A tiny copy stretched over the card is a cheap blur that every browser can do.
  const tiny = Object.assign(document.createElement('canvas'), { width: 24, height: Math.round(24 * h / w) }), k = Math.max(tiny.width / image.width, tiny.height / image.height);
  tiny.getContext('2d').drawImage(image, (tiny.width - image.width * k) / 2, (tiny.height - image.height * k) / 2, image.width * k, image.height * k);
  g.imageSmoothingQuality = 'high';
  g.drawImage(tiny, -w * 0.05, -h * 0.05, w * 1.1, h * 1.1);
  g.fillStyle = 'rgba(12,12,18,.58)';
  g.fillRect(0, 0, w, h);
}
function cardBrand(g, w, h, style) {
  g.textAlign = 'center';
  g.font = '700 34px Literata, serif';
  g.fillStyle = style.soft;
  g.fillText('Oqyrman', w / 2, h - 74);
}

async function drawQuoteCard() {
  const seq = ++card.seq, q = card.quote, style = CARD_STYLES[card.style], [w, h] = CARD_SIZES[card.size];
  await Promise.all(['italic 500 60px Literata', '600 40px Literata', '600 34px Inter'].map((f) => document.fonts.load(f, q.text).catch(() => {})));
  if (seq !== card.seq) return;
  const canvas = $('#cardCanvas'), g = canvas.getContext('2d');
  Object.assign(canvas, { width: w, height: h });
  cardBase(g, w, h, style, card.image);
  const pad = 110, top = card.size === 'story' ? 330 : 210, bottom = card.size === 'story' ? 470 : 330, room = h - top - bottom;
  g.textAlign = 'left';
  g.font = '700 300px Literata, serif';
  g.fillStyle = style.mark;
  g.globalAlpha = 0.85;
  g.fillText('“', pad - 18, top + 110);
  g.globalAlpha = 1;
  let size = 82, lines;
  do {
    size -= 2;
    lines = wrapText(g, q.text, `italic 500 ${size}px Literata, serif`, w - pad * 2);
  } while (size > 30 && (lines.length * size * 1.42 > room || lines.some((l) => g.measureText(l).width > w - pad * 2)));
  const max = Math.floor(room / (size * 1.42));
  if (lines.length > max) { lines.length = max; lines[max - 1] = lines[max - 1].replace(/[\s.,;:—-]*$/, '…'); }
  g.fillStyle = style.ink;
  const y = top + (room - lines.length * size * 1.42) / 2 + size;
  lines.forEach((line, i) => g.fillText(line, pad, y + i * size * 1.42));
  const foot = h - bottom + 90, show = card.image;
  if (show) {
    const cw = 96, ch = Math.min(150, cw * show.height / show.width);
    g.drawImage(show, pad, foot - 30, cw, ch);
  } else { g.fillStyle = style.mark; g.fillRect(pad, foot - 24, 70, 6); }
  const x = show ? pad + 126 : pad, fy = show ? foot + 16 : foot + 40;
  g.fillStyle = style.ink;
  const title = wrapText(g, q.title, '600 40px Literata, serif', w - pad - x).slice(0, 2);
  title.forEach((line, i) => g.fillText(line, x, fy + i * 48));
  g.fillStyle = style.soft;
  if (q.author) g.fillText(wrapText(g, q.author, '600 32px Inter, sans-serif', w - pad - x)[0], x, fy + title.length * 48 + 2);
  cardBrand(g, w, h, style);
}

async function openCard(quote) {
  haptic();
  Object.assign(card, { quote, image: null });
  cardSheet.open();
  renderCardTools();
  drawQuoteCard();
  if (!quote.cover) return;
  const image = await loadPicture(quote.cover);
  if (card.quote !== quote) return;
  card.image = image;
  renderCardTools();
  drawQuoteCard();
}
function cardFromNote(note) {
  const book = bookOf(note);
  openCard({ text: note.text, title: book?.title || t('Без названия'), author: book?.author || '', cover: book ? thumbOf(book).url : null });
}
function renderCardTools() {
  $('#cardStyles').innerHTML = Object.entries(CARD_STYLES).filter(([k]) => k !== 'cover' || card.quote?.cover).map(([k, s]) =>
    `<button type="button" data-style="${k}" aria-pressed="${k === card.style}" class="${k === card.style ? 'on' : ''}"><i style="--a:${s.bg[0]};--b:${s.bg[1]}"></i><span>${esc(t(s.label))}</span></button>`).join('');
  for (const b of $$('#cardSizes button')) b.classList.toggle('on', b.dataset.size === card.size);
}
$('#cardStyles').onclick = $('#cardSizes').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  haptic();
  if (b.dataset.style) card.style = b.dataset.style; else card.size = b.dataset.size;
  renderCardTools();
  drawQuoteCard();
};

const canvasFile = (canvas, name) => new Promise((resolve) => canvas.toBlob((blob) => resolve(new File([blob], name, { type: 'image/png' })), 'image/png'));
function downloadFile(file) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
async function sharePicture(canvas, name) {
  const file = await canvasFile(canvas, name);
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  downloadFile(file);
  toast(t('Картинка сохранена. Отправьте её в Instagram или WhatsApp'));
}
$('#cardShare').onclick = () => sharePicture($('#cardCanvas'), 'oqyrman-quote.png');
$('#cardSave').onclick = async () => { downloadFile(await canvasFile($('#cardCanvas'), 'oqyrman-quote.png')); toast(t('Картинка сохранена')); };
