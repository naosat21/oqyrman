'use strict';

const hall = {
  ws: null, ready: false, retry: 0, timer: 0, skew: 0,
  seats: 48, durations: [15, 30, 60], rooms: [0], room: 0, club: null, want: undefined,
  readers: new Map(), walkers: new Map(), me: null, minutes: 30, bookId: null, finished: [],
  seat: null, zone: '', moving: false,
};

function hallConnect() {
  if (hall.ws || !me) return;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/ws/hall?tz=${new Date().getTimezoneOffset()}`);
  hall.ws = ws;
  ws.onopen = () => {
    hall.ready = true;
    hall.retry = 0;
    renderHallStatus();
  };
  ws.onmessage = (e) => {
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    if (hall.ws === ws) onHallMessage(msg);
  };
  ws.onclose = (e) => {
    if (hall.ws !== ws) return;
    hall.ws = null;
    hall.ready = false;
    renderHallStatus();
    if (!me) return;
    if (e.code === 4401) return showAuth();
    if (e.code === 4429) return;
    clearTimeout(hall.timer);
    hall.timer = setTimeout(hallConnect, Math.min(30000, 1000 * 2 ** hall.retry++));
  };
}

function hallDisconnect() {
  clearTimeout(hall.timer);
  const ws = hall.ws;
  hall.ws = null;
  hall.ready = false;
  hall.me = null;
  hall.club = null;
  hall.room = 0;
  hall.readers.clear();
  hall.walkers.clear();
  hall.finished = [];
  setWalking(false);
  ws?.close(1000);
  $$('.tab[data-tab="hall"]').forEach((t) => t.classList.remove('live'));
}

function hallSend(msg) {
  if (hall.ws?.readyState === WebSocket.OPEN) {
    hall.ws.send(JSON.stringify(msg));
    return true;
  }
  toast(t('Нет связи с залом. Переподключение…'), { ok: false });
  hallConnect();
  return false;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && me && !hall.ws) hallConnect();
});

function onHallMessage(m) {
  switch (m.type) {
    case 'hello':
      hall.skew = m.now - Date.now();
      hall.seats = m.seats;
      hall.durations = m.durations;
      setHallMe(m.me);
      if (walking) flushWalk(true);
      if (hm.on) viewHome();
      else if (hall.want !== undefined && !m.me) enterSpace(hall.want);
      hall.want = undefined;
      break;
    case 'room':
      hall.skew = m.now - Date.now();
      hall.club = m.club ?? null;
      hall.room = m.room;
      hall.rooms = m.rooms;
      hall.seats = m.seats;
      hall.readers = new Map(m.readers.map((r) => [r.id, r]));
      hall.walkers = new Map((m.walkers || []).map((w) => [w.id, w]));
      if (readerOpen && !hall.readers.has(readerOpen)) closeReader();
      renderRoom();
      break;
    case 'walk':
      if (!here(m)) break;
      hall.walkers.set(m.id, m);
      stage3d()?.walker(m);
      atHome() ? renderHomeGuests() : renderRoomTabs();
      break;
    case 'unwalk':
      if (!here(m)) break;
      hall.walkers.delete(m.id);
      stage3d()?.unwalk(m.id);
      atHome() ? renderHomeGuests() : renderRoomTabs();
      break;
    case 'gear': {
      if (!here(m)) break;
      const mine = hall.me?.id === m.id;
      for (const list of [hall.readers, hall.walkers]) { const r = list.get(m.id); if (r) r.gear = m.gear; }
      if (mine) hall.me.gear = m.gear;
      stage3d()?.wear(m.id, m.gear);
      break;
    }
    case 'walk_taken':
      if (hm.on) toast(t('Вы гуляете с другого устройства'));
      if (walking) {
        setWalking(false, false);
        toast(t('Вы гуляете с другого устройства'));
      }
      break;
    case 'sticker':
      if (here(m) && STICKERS[m.sticker]) stage3d()?.sticker(m.id, stickerHTML(m.sticker, esc(t(STICKERS[m.sticker].label))));
      break;
    case 'strolling': {
      const r = hall.readers.get(m.id);
      if (r && here(m)) {
        Object.assign(r, { strolling: m.strolling, ends_at: m.ends_at, paused_at: m.paused_at });
        renderRoom();
      }
      if (readerOpen === m.id) renderReader();
      break;
    }
    case 'join':
      if (!here(m)) break;
      hall.readers.set(m.reader.id, m.reader);
      renderRoom();
      break;
    case 'moved': {
      const r = hall.readers.get(m.id);
      if (r && here(m)) {
        r.seat = m.seat;
        renderRoom();
      }
      break;
    }
    case 'leave':
      if (here(m)) leaveSeat(m.id);
      if (readerOpen === m.id) closeReader();
      break;
    case 'presence': {
      const r = hall.readers.get(m.id);
      if (r && here(m)) { r.online = m.online; renderRoom(); }
      if (readerOpen === m.id) renderReader();
      break;
    }
    case 'rooms':
      if ((m.club ?? null) !== hall.club) break;
      hall.rooms = m.rooms;
      renderRoomTabs();
      break;
    case 'club_gone':
      clubs = clubs.filter((c) => c.id !== m.club);
      if (clubOpen === m.club) closeClub();
      toast(t('Клуб больше недоступен'), { ok: false });
      renderRoomTabs();
      break;
    case 'home_changed':
      homeChanged();
      break;
    case 'home_closed':
      homeClosed();
      break;
    case 'class':
      onClassEvent(m);
      break;
    case 'club_post':
      onClubPost(m);
      break;
    case 'me':
      setHallMe(m.reader);
      break;
    case 'finished':
      if (!hall.finished.some((f) => f.session_id === m.session_id)) hall.finished.push(m);
      showFinished();
      loadHallStats();
      loadRewards();
      break;
    case 'react':
      onReaction(m);
      break;
    case 'error':
      toast(translateServer(m.message), { ok: false });
      break;
  }
}

function setHallMe(reader) {
  const seated = reader && reader.id !== hall.me?.id;
  hall.me = reader;
  if (seated && walking && !reader.strolling) setWalking(false);
  $$('.tab[data-tab="hall"]').forEach((t) => t.classList.toggle('live', !!reader));
  renderHallPanel();
  renderRoom();
  const book = seated && hall.openBook && books.find((b) => b.id === reader.book_id);
  if (reader) hall.openBook = false;
  if (book?.pdf) openPdfReader(book);
}
