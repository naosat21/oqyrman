'use strict';

const pdfLimit = () => authConfig?.max_pdf_mb || 5;
const PDF_BASE = '/vendor/pdfjs/';
let pdfLib = null;
const loadPdfLib = () => (pdfLib ??= import(PDF_BASE + 'pdf.min.mjs').then((lib) => {
  lib.GlobalWorkerOptions.workerSrc = PDF_BASE + 'pdf.worker.min.mjs';
  return lib;
}).catch((err) => { pdfLib = null; throw err; }));

async function openPdf(source) {
  const lib = await loadPdfLib();
  const task = lib.getDocument({
    ...source, wasmUrl: PDF_BASE + 'wasm/', standardFontDataUrl: PDF_BASE + 'standard_fonts/',
    enableXfa: false, disableAutoFetch: true, disableStream: true, rangeChunkSize: 262144, maxImageSize: 40e6, verbosity: 0,
  });
  return task.promise;
}

function pdfError(err) {
  if (err instanceof ApiError || err instanceof BookError) return err.message;
  if (err?.name === 'PasswordException') return t('PDF защищён паролем. Загрузите файл без пароля');
  if (err?.name === 'InvalidPDFException') return t('Файл повреждён или это не PDF');
  if (navigator.onLine === false) return t('Нет подключения к интернету');
  return t('Не удалось открыть книгу');
}

const pdfText = (s) => String(s || '').replace(/[\p{Cc}\s]+/gu, ' ').trim().slice(0, 200);
const JUNK_TITLE = /^(microsoft (word|powerpoint)|untitled|без имени|документ\d*|document\d*|slide \d|layout \d)|\.(docx?|pdf|indd|qxd|tex|dvi|rtf|odt|pptx?|fm)$/i;

async function pdfInfo(file) {
  const doc = await openPdf({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const { info } = await doc.getMetadata().catch(() => ({ info: {} }));
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(4, 900 / Math.max(base.width, base.height)) });
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(40, Math.round(viewport.width)), height: Math.max(40, Math.round(viewport.height)) });
    await page.render({ canvas, viewport, background: '#fff' }).promise;
    const fromName = pdfText(file.name.replace(/\.pdf$/i, '').replace(/_+/g, ' '));
    const title = pdfText(info?.Title);
    return {
      pages: doc.numPages,
      title: title.length > 2 && !JUNK_TITLE.test(title) ? title : fromName,
      author: pdfText(info?.Author),
      cover: await encode(canvas),
    };
  } finally { doc.loadingTask.destroy(); }
}

const pdfJob = { xhr: null, busy: false, stopped: false };
function showPdfJob(label, part = null) {
  const box = $('#pdfJob');
  $('span', box).textContent = label;
  $('i', box).style.width = part === null ? '' : `${Math.round(part * 100)}%`;
  box.classList.toggle('wait', part === null);
  show(box);
}

function uploadPdf(bookId, file, format) {
  return new Promise((resolve, reject) => {
    const xhr = pdfJob.xhr = new XMLHttpRequest();
    xhr.open('PUT', `/books/${bookId}/file`);
    xhr.setRequestHeader('Content-Type', BOOK_FORMATS[format]);
    xhr.upload.onprogress = (e) => e.lengthComputable && showPdfJob(t('Загрузка книги…'), e.loaded / e.total);
    xhr.upload.onload = () => showPdfJob(t('Проверяем файл…'));
    xhr.onload = () => {
      let body = {};
      try { body = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status === 200) { idle.lastPing = Date.now(); return resolve(body); }
      if (xhr.status === 401) showAuth();
      reject(new ApiError(typeof body.detail === 'string' ? translateServer(body.detail) : t('Ошибка сервера'), xhr.status));
    };
    xhr.onerror = () => reject(new ApiError(t('Связь прервалась. Попробуйте загрузить файл ещё раз')));
    xhr.onabort = () => reject(new ApiError(t('Загрузка отменена')));
    xhr.send(file);
  });
}
$('#pdfJobStop').onclick = () => { pdfJob.stopped = true; pdfJob.xhr?.abort(); };
addEventListener('beforeunload', (e) => { if (pdfJob.busy) e.preventDefault(); });

// Uploads the file into `book`, or makes a new book with the first page as its cover.
async function addPdf(file, { book = null, shelfId = null } = {}) {
  if (pdfJob.busy) return toast(t('Дождитесь окончания предыдущей загрузки'), { ok: false });
  const format = formatOf(file);
  if (!format) return toast(t('Нужен файл PDF, EPUB или FB2'), { ok: false });
  if (file.size > pdfLimit() * 1048576) return toast(t('Файл больше {n} МБ', { n: pdfLimit() }), { ok: false });
  if (isOffline()) return toast(t('Нет подключения к интернету'), { ok: false });
  Object.assign(pdfJob, { busy: true, stopped: false, xhr: null });
  const owner = me.id;
  const stopped = () => { if (pdfJob.stopped || me?.id !== owner) throw new ApiError(t('Загрузка отменена')); };
  let made = null;
  try {
    showPdfJob(t('Открываем книгу…'));
    if (format === 'fb2' && !/\.fb2$/i.test(file.name)) file = new File([await unpackFb2(await file.arrayBuffer())], file.name.replace(/\.zip$/i, ''));
    if (file.size > pdfLimit() * 1048576) throw new BookError(t('Файл больше {n} МБ', { n: pdfLimit() }));
    const info = await (format === 'pdf' ? pdfInfo(file) : bookInfo(file, format));
    stopped();
    if (!book) made = await api.create('cover', info.cover, shelfId);
    stopped();
    let data = await uploadPdf((book || made).id, file, format);
    const patch = { pages: info.pages };
    if (made) Object.assign(patch, { title: info.title, author: info.author });
    data = { ...data, ...await request('/books/' + data.id, json('PATCH', patch)).catch(() => ({})) };
    if (me?.id !== owner) return null;
    const saved = upsertBook(data);
    made = null;
    return saved;
  } catch (err) {
    if (made) await api.remove(made.id).catch(() => {});
    if (me?.id === owner) toast(pdfError(err), { ok: false });
    return null;
  } finally {
    Object.assign(pdfJob, { busy: false, xhr: null });
    hide($('#pdfJob'));
  }
}

let pdfTarget = null;
function pickPdf(target) {
  pdfTarget = target;
  $('#filePdf').click();
}
$('#filePdf').onchange = async () => {
  const input = $('#filePdf'), file = input.files[0], target = pdfTarget || {};
  input.value = '';
  if (!file) return;
  const book = await addPdf(file, target);
  if (!book) return;
  if (target.book) {
    if (vw.book === book) renderPdfBox();
    if (view === 'hall') renderHallPanel();
    return toast(t('Файл добавлен'), { label: t('Читать'), action: () => openPdfReader(book) });
  }
  renderAll(book.id);
  if (welcomeSheet.isOpen()) renderWelcome();
  if (view === 'hall') {
    hall.bookId = book.id;
    renderHallPanel();
  }
  toast(t('Книга на полке'), { label: t('Читать'), action: () => openPdfReader(book) });
};

async function addBook(shelfId) {
  haptic();
  const pick = await choose(t('Добавить книгу'), [
    { value: 'photo', icon: 'camera', tone: 'amber', label: t('Сфотографировать'), sub: t('Корешок и обложка бумажной книги') },
    { value: 'pdf', icon: 'file', tone: 'red', label: t('Загрузить файл'), sub: t('PDF, EPUB или FB2 · до {n} МБ', { n: pdfLimit() }) },
  ]);
  const shelf = typeof shelfId === 'string' ? shelfId : null;
  if (pick === 'photo') startAdd(shelf);
  if (pick === 'pdf') pickPdf({ shelfId: shelf });
}

const pageText = (book) => (book.page ? t('Страница {a} из {b}', { a: book.page, b: book.pages || '?' }) : book.pages ? t('Страниц: {n}', { n: book.pages }) : t('Файл книги'));
const fileKind = (book) => (book.pdf?.format || 'pdf').toUpperCase();
const sizeText = (bytes) => t('{n} МБ', { n: Math.max(0.1, bytes / 1048576).toFixed(1).replace('.', ',') });

function renderPdfBox() {
  const book = vw.book;
  if (!book) return;
  const part = book.pages && book.page ? Math.round((book.page / book.pages) * 100) : 0;
  $('#pdfBox').innerHTML = `<div class="vcard-head"><h3>${esc(t('Электронная книга'))}</h3></div>` + (book.pdf
    ? `<div class="pdf-state"><span class="tile red">${icon('file')}</span><span class="cell-label"><b>${esc(pageText(book))}</b><small>${fileKind(book)} · ${esc(sizeText(book.pdf.size))}</small></span>
        <button type="button" class="icon-btn" data-pdf="more" aria-label="${esc(t('Действия с файлом'))}">${icon('more')}</button></div>
      ${part ? `<div class="pdf-part"><i style="width:${part}%"></i></div>` : ''}
      <div class="pdf-go"><button type="button" class="btn primary" data-pdf="read">${icon('book-open')}${esc(t(book.page ? 'Продолжить' : 'Читать'))}</button>
      <button type="button" class="btn" data-pdf="hall">${icon('hall')}${esc(t('Читать в зале'))}</button></div>`
    : `<p class="pdf-note">${esc(t('Загрузите PDF, EPUB или FB2 этой книги и читайте её здесь или в зале. Файл видите только вы.'))}</p>
      <button type="button" class="btn soft" data-pdf="add">${icon('file')}${esc(t('Загрузить файл'))}</button>`);
}

$('#pdfBox').onclick = async (e) => {
  const act = e.target.closest('[data-pdf]')?.dataset.pdf, book = vw.book;
  if (!act || !book) return;
  if (act === 'add') return pickPdf({ book });
  if (act === 'read') return openPdfReader(book);
  if (act === 'hall') {
    closeOverlays();
    hall.bookId = book.id;
    showView('hall');
    if (hall.me) return hall.me.book_id === book.id ? openPdfReader(book) : toast(t('Вы уже читаете другую книгу. Сначала закончите сессию'), { ok: false });
    return $('#hallPanel').scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  const pick = await choose(t('Действия с файлом'), [
    { value: 'replace', icon: 'retake', tone: 'sky', label: t('Заменить файл'), sub: t('Отметка о странице сбросится') },
    { value: 'delete', icon: 'trash', label: t('Удалить файл'), danger: true },
  ]);
  if (pick === 'replace') return pickPdf({ book });
  if (pick !== 'delete' || !await ask(t('Удалить файл?'), t('Книга, заметки и цитаты останутся на полке.'), t('Удалить'))) return;
  try {
    await request(`/books/${book.id}/file`, { method: 'DELETE' });
    Object.assign(book, { pdf: null, page: null, pages: null });
    if (vw.book === book) renderPdfBox();
    toast(t('Файл удалён'));
  } catch (err) { toast(err.message, { ok: false }); }
};
