'use strict';

const STICKERS = {
  hello: {
    label: 'Привет!', tone: '#ffb54a',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><g class="ap"><path d="M22 54c-6-4-9-11-9-18v-9a4 4 0 0 1 8 0v5V15a4 4 0 0 1 8 0v13V11a4 4 0 0 1 8 0v17V15a4 4 0 0 1 8 0v20c0 11-6 19-16 20-3 0-5-.4-7-1z" fill="#ffd59a" stroke="#7a4a1f" stroke-width="3" stroke-linejoin="round"/></g><path class="aq" d="M50 9l4-4M54 16l6-2M10 13l-5-3M8 21H3" stroke="#7a4a1f" stroke-width="3" stroke-linecap="round"/></svg>',
  },
  reading: {
    label: 'Что читаешь?', tone: '#8b5cf6',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M6 22c9-3 17-3 26 2 9-5 17-5 26-2v32c-9-3-17-3-26 2-9-5-17-5-26-2z" fill="#fff" stroke="#3f2f86" stroke-width="3" stroke-linejoin="round"/><path d="M32 24v32M12 30c5-1 9-1 14 1M12 38c5-1 9-1 14 1M38 31c5-2 9-2 14-1" stroke="#3f2f86" stroke-width="2.6" stroke-linecap="round" fill="none"/><g class="ap"><circle cx="47" cy="14" r="11" fill="#8b5cf6" stroke="#3f2f86" stroke-width="3"/><path d="M43.4 11.4a3.7 3.7 0 1 1 5.2 3.4c-1 .5-1.6 1.2-1.6 2.5" stroke="#fff" stroke-width="2.8" fill="none" stroke-linecap="round"/><circle cx="47" cy="20.6" r="1.7" fill="#fff"/></g></svg>',
  },
  great: {
    label: 'Классная книга!', tone: '#ef5b7e',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="10" y="15" width="34" height="42" rx="4" fill="#ef5b7e" stroke="#7a1f36" stroke-width="3"/><path d="M17 15v42" stroke="#7a1f36" stroke-width="3"/><rect x="22" y="23" width="16" height="6" rx="2" fill="#ffd9e2"/><path class="ap" d="M47 5l4.4 8.9 9.8 1.4-7.1 6.9 1.7 9.8-8.8-4.6-8.8 4.6 1.7-9.8-7.1-6.9 9.8-1.4z" fill="#ffd23f" stroke="#7a5a00" stroke-width="2.6" stroke-linejoin="round"/></svg>',
  },
  quiet: {
    label: 'Тише, читаю', tone: '#18a999',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="31" r="23" fill="#8fe0d2" stroke="#1f5f55" stroke-width="3"/><path d="M21 26q3.5-3.5 7 0M36 26q3.5-3.5 7 0" stroke="#1f5f55" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="19" cy="35" rx="4" ry="2.4" fill="#ff9fb0" opacity=".7"/><ellipse cx="45" cy="35" rx="4" ry="2.4" fill="#ff9fb0" opacity=".7"/><path d="M25 42h14" stroke="#1f5f55" stroke-width="3" stroke-linecap="round"/><rect class="ap" x="28.5" y="31" width="7" height="25" rx="3.5" fill="#ffd59a" stroke="#7a4a1f" stroke-width="2.6"/><path class="aq" d="M50 14q4 0 4-4M55 20q5 0 6-6" stroke="#1f5f55" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>',
  },
  thanks: {
    label: 'Спасибо!', tone: '#ff6b8b',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><g class="ap"><path d="M32 56S7 41 7 24a12.5 12.5 0 0 1 25-4 12.5 12.5 0 0 1 25 4c0 17-25 32-25 32z" fill="#ff6b8b" stroke="#7a1f36" stroke-width="3" stroke-linejoin="round"/><path d="M17 22a6.5 6.5 0 0 1 6.5-5.5" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".85"/></g><path class="aq" d="M53 4v9M48.5 8.5h9" stroke="#ffd23f" stroke-width="3" stroke-linecap="round"/></svg>',
  },
  tea: {
    label: 'Чай-перерыв', tone: '#e08a3c',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M11 29h35v8c0 10-7.5 18-17.5 18S11 47 11 37z" fill="#f4b06a" stroke="#6b3a14" stroke-width="3" stroke-linejoin="round"/><path d="M15 33h27" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".6"/><path d="M46 33h4a6 6 0 0 1 0 12h-5.5" fill="none" stroke="#6b3a14" stroke-width="3"/><path d="M7 58h46" stroke="#6b3a14" stroke-width="3" stroke-linecap="round"/><path class="ap" d="M21 9c-3 4 3 6 0 12M30.5 6c-3 4 3 7 0 13M40 9c-3 4 3 6 0 12" stroke="#b6a596" stroke-width="3" fill="none" stroke-linecap="round"/></svg>',
  },
  wow: {
    label: 'Вау!', tone: '#f0a020',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path class="ap" d="M32 3l6 12 13-5-4 13 13 5-12 7 7 12-14-2-2 14-7-11-9 10-1-14-14 1 8-11L3 31l13-6-5-13 13 5z" fill="#ffd23f" stroke="#8a5a00" stroke-width="3" stroke-linejoin="round"/><path d="M32 20v13" stroke="#8a3a00" stroke-width="5.5" stroke-linecap="round"/><circle cx="32" cy="42" r="3.2" fill="#8a3a00"/></svg>',
  },
  bye: {
    label: 'До встречи!', tone: '#5e5ce6',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M38 7a24 24 0 1 0 19 37A19 19 0 0 1 38 7z" fill="#a3adff" stroke="#2c2f7a" stroke-width="3" stroke-linejoin="round"/><path d="M19 31q2.5-2.5 5 0M29 33q2.5-2.5 5 0" stroke="#2c2f7a" stroke-width="2.8" fill="none" stroke-linecap="round"/><path d="M23 41q4 3 8 0" stroke="#2c2f7a" stroke-width="2.8" fill="none" stroke-linecap="round"/><path class="aq" d="M52 8l1.8 3.7 3.7 1.8-3.7 1.8L52 19l-1.8-3.7-3.7-1.8 3.7-1.8zM58 26l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" fill="#ffd23f"/></svg>',
  },
  done: {
    label: 'Дочитал!', tone: '#22a55b',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path class="ap" d="M8 57l12-34 22 22z" fill="#ffd23f" stroke="#6b4a00" stroke-width="3" stroke-linejoin="round"/><path d="M14 40l9 9M17 31l15 15" stroke="#e0752d" stroke-width="3" stroke-linecap="round"/><g class="aq"><path d="M30 18q4-8 12-6M44 26q8-3 12 2" stroke="#22a55b" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="50" cy="12" r="3" fill="#ef5b7e"/><circle cx="34" cy="7" r="2.4" fill="#3b82f6"/><circle cx="57" cy="38" r="2.4" fill="#8b5cf6"/><path d="M45 4l2 4M58 20l4-1" stroke="#f0a020" stroke-width="3" stroke-linecap="round"/></g></svg>',
  },
};

const REACTION_ART = {
  clap: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M19 52 8 35a4 4 0 0 1 7-4l5 7-8-17a4 4 0 0 1 7-3l9 16-3-12a4 4 0 0 1 8-2l5 20c2 9-2 16-10 18-6 2-12 0-15-4z" fill="#ffd59a" stroke="#7a4a1f" stroke-width="3" stroke-linejoin="round"/><path d="M33 12l2-7M41 15l5-5M47 23l6-2" stroke="#f0a020" stroke-width="3" stroke-linecap="round"/></svg>',
  fire: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 59c-12 0-20-8-20-19 0-9 6-14 9-22 2 6 5 8 8 9 0-8 3-15 10-21-1 8 2 13 7 18 4 4 6 9 6 16 0 11-8 19-20 19z" fill="#ff7a2f" stroke="#7a2a00" stroke-width="3" stroke-linejoin="round"/><path d="M32 57c-6 0-10-4-10-9 0-5 4-8 6-12 1 4 4 6 6 6 0-3 1-6 4-8 1 4 4 7 4 12 0 6-4 11-10 11z" fill="#ffd23f"/></svg>',
  book: '<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#2a2340" stroke-width="3" stroke-linejoin="round"><rect x="7" y="41" width="50" height="13" rx="3" fill="#3b82f6"/><rect x="11" y="27" width="44" height="13" rx="3" fill="#ef5b7e"/><rect x="9" y="13" width="42" height="13" rx="3" fill="#ffd23f"/></g><path d="M15 47.5h26M17 33.5h24M15 19.5h24" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".75"/></svg>',
  heart: STICKERS.thanks.svg,
};

function stickerHTML(key, label) {
  const s = STICKERS[key];
  return s ? `<span class="stk" data-k="${key}" style="--stk:${s.tone}">${s.svg}<b>${label}</b></span>` : '';
}
