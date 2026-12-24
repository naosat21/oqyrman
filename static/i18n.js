const LANGS = { ru: 'Русский', kk: 'Қазақша' };

const DICT = { kk: KK };

let LANG = (() => {
  const saved = localStorage.getItem('lang');
  if (saved && LANGS[saved]) return saved;
  return 'kk';
})();
document.documentElement.lang = LANG;

function t(text, vars) {
  let s = (LANG !== 'ru' && DICT[LANG]?.[text]) || text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return s;
}

function plural(n, one, few, many) {
  if (LANG !== 'ru') return t(one);
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function locale() {
  return LANG === 'kk' ? 'kk-KZ' : 'ru-RU';
}

function translateServer(message) {
  if (!message) return message;
  const direct = t(message);
  if (direct !== message) return direct;
  const lower = message[0].toLowerCase() + message.slice(1);
  if (t(lower) !== lower) {
    const s = t(lower);
    return s[0].toUpperCase() + s.slice(1);
  }
  const i = message.indexOf(': ');
  if (i > 0) return `${t(message.slice(0, i))}: ${t(message.slice(i + 2))}`;
  return message;
}

const staticTexts = [];
function collectStatic(root) {
  const cyr = /[А-Яа-яЁё]/;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (cyr.test(node.nodeValue) && !node.parentElement.closest('script, style')) {
      staticTexts.push({ node, key: node.nodeValue.trim(), raw: node.nodeValue });
    }
  }
  for (const el of root.querySelectorAll('[placeholder], [aria-label], [title], [alt]')) {
    for (const attr of ['placeholder', 'aria-label', 'title', 'alt']) {
      const v = el.getAttribute(attr);
      if (v && cyr.test(v)) staticTexts.push({ el, attr, key: v });
    }
  }
}

function applyStatic() {
  for (const item of staticTexts) {
    if (item.node) {
      const lead = item.raw.match(/^\s*/)[0], trail = item.raw.match(/\s*$/)[0];
      item.node.nodeValue = lead + t(item.key) + trail;
    } else {
      item.el.setAttribute(item.attr, t(item.key));
    }
  }
}

function setLang(lang) {
  if (!LANGS[lang] || lang === LANG) return;
  LANG = lang;
  localStorage.setItem('lang', lang);
  document.documentElement.lang = lang;
  applyStatic();
  window.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
}

collectStatic(document.body);
applyStatic();
