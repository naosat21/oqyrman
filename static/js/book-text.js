'use strict';

// EPUB and FB2 are taken apart in the browser. The markup of a book is untrusted, so nothing of it reaches the page
// as is: a new, plain structure is built from the few tags a story needs, without styles, scripts or outer links.
const BOOK_FORMATS = { pdf: 'application/pdf', epub: 'application/epub+zip', fb2: 'application/x-fictionbook+xml' };
const TEXT_PAGE = 1500, CHUNK_CHARS = 40000, UNPACK_LIMIT = 120 * 1048576;
const IMAGE_TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };
class BookError extends Error {}
const badBook = () => new BookError(t('Не удалось прочитать книгу. Возможно, файл повреждён'));

function openZip(buffer) {
  const view = new DataView(buffer), bytes = new Uint8Array(buffer), files = new Map();
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw badBook();
  let at = view.getUint32(end + 16, true), left = UNPACK_LIMIT;
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw badBook();
    const name = view.getUint16(at + 28, true);
    files.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name)), {
      method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), at: view.getUint32(at + 42, true),
    });
    at += 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return {
    names: [...files.keys()],
    async read(name) {
      const f = files.get(name);
      if (!f) return null;
      const from = f.at + 30 + view.getUint16(f.at + 26, true) + view.getUint16(f.at + 28, true);
      const packed = bytes.subarray(from, from + f.size);
      if (f.method === 0) return packed;
      if (f.method !== 8 || !window.DecompressionStream) throw badBook();
      const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = [];
      for (let r = await reader.read(); !r.done; r = await reader.read()) {
        left -= r.value.length;
        if (left < 0) { reader.cancel(); throw new BookError(t('Книга слишком велика после распаковки')); }
        parts.push(r.value);
      }
      return new Uint8Array(await new Blob(parts).arrayBuffer());
    },
  };
}

function decodeText(bytes) {
  const name = new TextDecoder('latin1').decode(bytes.subarray(0, 200)).match(/encoding=["']([\w-]+)["']/i)?.[1];
  try { return new TextDecoder(name || 'utf-8').decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}
function parseMarkup(text, html = false) {
  const doc = new DOMParser().parseFromString(text, html ? 'application/xhtml+xml' : 'application/xml');
  if (!doc.querySelector('parsererror')) return doc;
  if (!html) throw badBook();
  return new DOMParser().parseFromString(text, 'text/html');
}
const all = (root, name) => (root ? [...root.getElementsByTagNameNS('*', name)] : []);
const textOf = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
const hrefOf = (el) => [...el.attributes].find((a) => a.localName === 'href')?.value || '';

const SKIP_TAGS = new Set(['script', 'style', 'head', 'title', 'link', 'meta', 'template', 'iframe', 'object', 'embed', 'audio', 'video', 'form', 'button', 'input', 'select', 'textarea', 'math', 'noscript']);
const BLOCK_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'div', 'section', 'article', 'main', 'aside', 'header', 'footer', 'figure', 'figcaption', 'table', 'ul', 'ol', 'dl', 'dt', 'dd', 'pre', 'hr', 'body', 'center', 'address', 'nav',
  'subtitle', 'epigraph', 'poem', 'stanza', 'v', 'text-author', 'empty-line', 'cite-block', 'annotation', 'date']);
const INLINE = { em: 'em', i: 'em', emphasis: 'em', dfn: 'em', strong: 'strong', b: 'strong', sub: 'sub', sup: 'sup', code: 'code', s: 's', del: 's', strikethrough: 's', small: 'small', br: 'br' };
const AS = {
  h1: ['h2'], h2: ['h2'], h3: ['h3'], h4: ['h4'], h5: ['h4'], h6: ['h4'], subtitle: ['h4'], pre: ['pre'], li: ['p', 'li'], blockquote: ['p', 'q'], epigraph: ['p', 'q'],
  cite: ['p', 'q'], v: ['p', 'verse'], 'text-author': ['p', 'by'], figcaption: ['p', 'by'], dt: ['p', 'term'], dd: ['p', 'li'],
};

// Turns a tree of tags into a flat list of paragraphs, headings and pictures.
function flattenBook(root, book, where, fb2) {
  const tagOf = (el) => (fb2 && el.localName === 'title' ? 'h2' : el.localName.toLowerCase());
  const isBlock = (el) => BLOCK_TAGS.has(tagOf(el)) || (fb2 && (el.localName === 'cite' || el.localName === 'title'));
  const hasBlocks = (el) => [...el.getElementsByTagName('*')].some(isBlock);
  let para = null, ids = [], fresh = true;
  const flush = () => {
    if (!para) return;
    const el = para, picture = el.querySelector('img');
    para = null;
    if (!el.textContent.trim() && !picture && el.localName !== 'hr') return;
    const block = { el, at: book.length, len: el.textContent.length + (picture ? 400 : 0) + 1, start: fresh };
    fresh = false;
    for (const id of ids) book.ids.set(id, book.blocks.length);
    ids = [];
    if (/^h[23]$/.test(el.localName) && textOf(el)) book.heads.push({ title: textOf(el).slice(0, 200), block: book.blocks.length, depth: el.localName === 'h2' ? 0 : 1 });
    book.length += block.len;
    book.blocks.push(block);
  };
  const mark = (el) => { const id = el.getAttribute('id'); if (id) ids.push(`${where.file}#${id}`); };
  const open = ([tag, cls]) => {
    if (para) return para;
    para = document.createElement(tag);
    if (cls) para.className = cls;
    return para;
  };
  const picture = (el, into) => {
    const key = where.image(el.getAttribute('src') || hrefOf(el));
    if (!key) return;
    const img = document.createElement('img');
    img.dataset.key = key;
    img.alt = el.getAttribute('alt') || '';
    into.append(img);
  };
  const inline = (node, into) => {
    if (node.nodeType === 3) return into.append(node.nodeValue);
    if (node.nodeType !== 1) return;
    const tag = tagOf(node);
    if (SKIP_TAGS.has(tag)) return;
    mark(node);
    if (tag === 'img' || tag === 'image') return picture(node, into);
    let target = into;
    if (tag === 'a') {
      const to = where.link(hrefOf(node));
      if (to) { target = document.createElement('a'); target.dataset.to = to; into.append(target); }
    } else if (INLINE[tag]) { target = document.createElement(INLINE[tag]); into.append(target); }
    for (const child of node.childNodes) inline(child, target);
  };
  const table = (el) => {
    flush();
    para = document.createElement('table');
    for (const row of all(el, 'tr')) {
      const tr = para.insertRow();
      for (const cell of row.children) inline(cell, tr.insertCell());
    }
    flush();
  };
  const walk = (el, as) => {
    for (const node of el.childNodes) {
      if (node.nodeType === 3) {
        if (para || node.nodeValue.trim()) open(as).append(node.nodeValue);
        continue;
      }
      if (node.nodeType !== 1 || SKIP_TAGS.has(node.localName) && !(fb2 && node.localName === 'title')) continue;
      const tag = tagOf(node);
      if (tag === 'table') { mark(node); table(node); continue; }
      if (tag === 'hr' || tag === 'empty-line') { flush(); if (tag === 'hr') { open(['hr']); flush(); } continue; }
      if (fb2 && node.localName === 'image') { flush(); picture(node, open(['p', 'pic'])); flush(); continue; }
      if (!isBlock(node) && !hasBlocks(node)) {
        if (/^(img|image|svg)$/.test(tag) && !para) { inline(node, open(['p', 'pic'])); flush(); } else inline(node, open(as));
        continue;
      }
      flush();
      mark(node);
      if (fb2 && tag === 'section' && el.localName === 'body') fresh = true;
      walk(node, AS[tag] || (isBlock(node) && tag !== 'p' ? (as[0] === 'p' || as[0] === 'h2' ? as : ['p']) : as));
      flush();
    }
  };
  walk(root, ['p']);
  flush();
}

const newBook = () => ({ title: '', author: '', blocks: [], ids: new Map(), heads: [], toc: [], length: 0, urls: new Map(), blob: async () => null, cover: null });
const breathe = () => new Promise((resolve) => { setTimeout(resolve); });

async function parseEpub(buffer) {
  const zip = openZip(buffer), book = newBook();
  const xml = async (name) => { const raw = await zip.read(name); return raw && parseMarkup(decodeText(raw)); };
  const locked = await xml('META-INF/encryption.xml').catch(() => null);
  if (all(locked, 'CipherReference').some((el) => /\.x?html?$/i.test(el.getAttribute('URI') || ''))) throw new BookError(t('Книга защищена от копирования, открыть её нельзя'));
  const opfName = all(await xml('META-INF/container.xml'), 'rootfile')[0]?.getAttribute('full-path');
  const opf = opfName && await xml(opfName);
  if (!opf) throw badBook();
  const resolve = (href, base) => {
    try { const u = new URL(href, `http://book/${base.split('/').map(encodeURIComponent).join('/')}`); return u.host === 'book' ? [decodeURIComponent(u.pathname.slice(1)), decodeURIComponent(u.hash.slice(1))] : null; } catch { return null; }
  };
  const items = new Map(all(opf, 'item').map((el) => [el.getAttribute('id'), { file: resolve(el.getAttribute('href') || '', opfName)?.[0], type: el.getAttribute('media-type') || '', props: el.getAttribute('properties') || '' }]));
  book.title = textOf(all(opf, 'title')[0]);
  book.author = all(opf, 'creator').map(textOf).filter(Boolean).slice(0, 3).join(', ');
  const types = new Map([...items.values()].map((it) => [it.file, it.type]));
  book.blob = async (key) => {
    const raw = await zip.read(key).catch(() => null), type = types.get(key) || IMAGE_TYPES[key.split('.').pop().toLowerCase()];
    return raw && /^image\//.test(type || '') ? new Blob([raw], { type }) : null;
  };
  let paused = performance.now();
  for (const ref of all(opf, 'itemref')) {
    const it = items.get(ref.getAttribute('idref'));
    if (!it?.file || ref.getAttribute('linear') === 'no') continue;
    const raw = await zip.read(it.file);
    if (!raw) continue;
    const doc = parseMarkup(decodeText(raw), true), body = doc.body || all(doc, 'body')[0];
    if (!body) continue;
    const first = book.blocks.length;
    flattenBook(body, book, {
      file: it.file, image: (src) => resolve(src, it.file)?.[0],
      link: (href) => { const r = href && resolve(href, it.file); return r && `${r[0]}#${r[1]}`; },
    });
    book.ids.set(`${it.file}#`, Math.min(first, book.blocks.length));
    if (performance.now() - paused > 24) { await breathe(); paused = performance.now(); }
  }
  const nav = [...items.values()].find((it) => /\bnav\b/.test(it.props)), ncx = [...items.values()].find((it) => /ncx/.test(it.type));
  const toc = [], seen = (name, href) => { const r = resolve(href, name); return r ? book.ids.get(`${r[0]}#${r[1]}`) ?? book.ids.get(`${r[0]}#`) : undefined; };
  try {
    if (nav) {
      const list = all(parseMarkup(decodeText(await zip.read(nav.file)), true), 'nav')[0];
      for (const a of all(list, 'a')) { let depth = -1; for (let p = a; p && p !== list; p = p.parentNode) if (p.localName === 'ol') depth++; toc.push({ title: textOf(a), block: seen(nav.file, hrefOf(a)), depth }); }
    } else if (ncx) {
      for (const p of all(await xml(ncx.file), 'navPoint')) toc.push({ title: textOf(all(p, 'text')[0]), block: seen(ncx.file, all(p, 'content')[0]?.getAttribute('src') || ''), depth: p.parentNode.localName === 'navPoint' ? 1 : 0 });
    }
  } catch {}
  book.toc = toc.filter((it) => it.title && it.block !== undefined);
  const coverId = all(opf, 'meta').find((el) => el.getAttribute('name') === 'cover')?.getAttribute('content');
  book.cover = ([...items.values()].find((it) => /cover-image/.test(it.props)) || items.get(coverId))?.file || null;
  return book;
}

async function parseFb2(buffer) {
  let bytes = new Uint8Array(buffer);
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) bytes = await unpackFb2(buffer);
  const doc = parseMarkup(decodeText(bytes)), book = newBook();
  const info = all(doc, 'title-info')[0], pictures = new Map(all(doc, 'binary').map((el) => [el.getAttribute('id'), el]));
  book.title = textOf(all(info, 'book-title')[0]);
  book.author = all(info, 'author').map((a) => ['first-name', 'middle-name', 'last-name'].map((k) => textOf(all(a, k)[0])).filter(Boolean).join(' ')).filter(Boolean).slice(0, 3).join(', ');
  book.blob = async (key) => {
    const el = pictures.get(key), type = el?.getAttribute('content-type') || 'image/jpeg';
    if (!el || !/^image\//.test(type)) return null;
    try { return new Blob([Uint8Array.from(atob(el.textContent.replace(/\s+/g, '')), (c) => c.charCodeAt(0))], { type }); } catch { return null; }
  };
  const local = (href) => (href.startsWith('#') ? href.slice(1) : '');
  for (const body of all(doc, 'body')) {
    flattenBook(body, book, { file: '', image: local, link: (href) => local(href) && href }, true);
    await breathe();
  }
  const cover = all(all(info, 'coverpage')[0], 'image')[0];
  book.cover = cover ? local(hrefOf(cover)) : null;
  return book;
}

async function unpackFb2(buffer) {
  const zip = openZip(buffer), name = zip.names.find((n) => /\.fb2$/i.test(n));
  if (!name) throw new BookError(t('В архиве нет книги FB2'));
  return zip.read(name);
}

async function parseBook(buffer, format) {
  let book;
  try { book = await (format === 'epub' ? parseEpub(buffer) : parseFb2(buffer)); } catch (err) { throw err instanceof BookError ? err : badBook(); }
  if (!book.blocks.length) throw new BookError(t('В этой книге нет текста'));
  if (book.toc.length < 2) book.toc = book.heads;
  book.pages = Math.max(1, Math.ceil(book.length / TEXT_PAGE));
  book.imageUrl = (key) => {
    if (!book.urls.has(key)) book.urls.set(key, book.blob(key).then((b) => (b ? URL.createObjectURL(b) : null)));
    return book.urls.get(key);
  };
  book.close = () => { for (const url of book.urls.values()) url.then((u) => u && URL.revokeObjectURL(u)); book.urls.clear(); };
  return book;
}

function formatOf(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.epub') || file.type === BOOK_FORMATS.epub) return 'epub';
  if (/\.fb2(\.zip)?$/.test(name) || name.endsWith('.zip')) return 'fb2';
  return name.endsWith('.pdf') || file.type === BOOK_FORMATS.pdf ? 'pdf' : null;
}

function drawCover(title, author) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 900 }), g = canvas.getContext('2d');
  const tones = [['#264653', '#1b323c'], ['#8c2f39', '#5e1f27'], ['#3d405b', '#282a3e'], ['#588157', '#3a5a40'], ['#a44a3f', '#6f3029']];
  const [a, b] = tones[[...title].reduce((n, c) => n + c.codePointAt(0), 0) % tones.length], fill = g.createLinearGradient(0, 0, 600, 900);
  fill.addColorStop(0, a);
  fill.addColorStop(1, b);
  g.fillStyle = fill;
  g.fillRect(0, 0, 600, 900);
  g.strokeStyle = g.fillStyle = '#f3e3c3';
  g.lineWidth = 3;
  g.strokeRect(36, 36, 528, 828);
  g.textAlign = 'center';
  const size = title.length > 60 ? 40 : 56;
  wrapText(g, title, `600 ${size}px Literata, serif`, 440).slice(0, 8).forEach((line, i) => g.fillText(line, 300, 300 + i * size * 1.25));
  wrapText(g, author, '500 30px Inter, sans-serif', 440).slice(0, 3).forEach((line, i) => g.fillText(line, 300, 760 + i * 38));
  return canvas;
}
function wrapText(g, text, font, width) {
  g.font = font;
  const lines = [];
  for (const part of String(text || '').split('\n')) {
    let line = '';
    for (const word of part.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && g.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

async function bookInfo(file, format) {
  const book = await parseBook(await file.arrayBuffer(), format);
  try {
    const title = pdfText(book.title) || pdfText(file.name.replace(/\.(epub|fb2|zip)/gi, '').replace(/_+/g, ' ')), author = pdfText(book.author);
    let canvas = null;
    const blob = book.cover && await book.blob(book.cover);
    const image = blob && await createImageBitmap(blob).catch(() => null);
    if (image && image.width > 60 && image.height > 60) {
      const k = Math.min(1, 900 / Math.max(image.width, image.height));
      canvas = Object.assign(document.createElement('canvas'), { width: Math.round(image.width * k), height: Math.round(image.height * k) });
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    }
    return { pages: book.pages, title, author, cover: await encode(canvas || drawCover(title, author)) };
  } finally { book.close(); }
}
