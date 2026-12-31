/* ───────────── MẠNG ─────────────
   The socket to the server. Reconnects by itself and takes the same seat again with a stored token.
   Only used when the page comes from server/index.mjs; opened as a file, the game is for one person. */
const Net = (() => {
  const here = document.documentElement.dataset.online === '1', on = {}; // on.room, on.sync, on.step, on.error, on.link, on.gone, on.replaced
  let ws = null, retry = 0, timer = null, heard = 0, opened = 0, wanted = false, replaced = false, code = null;
  const keep = { get(k) { try { return JSON.parse(localStorage.getItem('denbao.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('denbao.' + k, JSON.stringify(v)); } catch { /* private mode: the seat lasts as long as the page */ } } };
  const seats = {}; // tokens, also in memory for private mode
  const tokenOf = c => seats[c] ?? keep.get('seats')?.[c] ?? null;
  function saveToken(c, t) { const all = keep.get('seats') || {}; if (t) seats[c] = all[c] = t; else { delete seats[c]; delete all[c]; } keep.set('seats', all); }
  const fromUrl = () => (here && new URLSearchParams(location.search).get('room')?.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)) || null;
  function setUrl(c) { const u = new URL(location.href); c ? u.searchParams.set('room', c) : u.searchParams.delete('room'); history.replaceState(null, '', u); }
  const live = () => ws?.readyState === WebSocket.OPEN;
  const send = (t, more) => { if (!live()) return false; ws.send(JSON.stringify({ t, ...more })); return true; };

  function connect() {
    clearTimeout(timer); timer = null; const sock = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); opened = Date.now();
    // every handler checks that it is still the current socket: one given up on may fire late
    sock.onopen = () => { if (ws !== sock) return; retry = 0; heard = Date.now(); on.link?.(true); rejoin(); };
    sock.onmessage = e => { if (ws !== sock) return; heard = Date.now(); receive(JSON.parse(e.data)); };
    sock.onclose = () => { if (ws !== sock) return; ws = null; on.link?.(false); if (wanted && !replaced) timer = setTimeout(connect, Math.min(8000, 500 * 2 ** retry++)); };
  }
  function receive(m) {
    if (m.t === 'joined') { code = m.code; saveToken(m.code, m.token); setUrl(m.code); }
    else if (m.t === 'room') on.room?.(m); else if (m.t === 'sync') on.sync?.(m); else if (m.t === 'step') on.step?.(m);
    else if (m.t === 'replaced') { replaced = true; ws?.close(); on.replaced?.(); }
    else if (m.t === 'kicked') drop('kicked');
    else if (m.t === 'error') {
      if (m.code === 'not_joined') return rejoin();
      if (code && ['no_room', 'kicked'].includes(m.code)) return drop(m.code === 'no_room' ? 'room_gone' : m.code);
      if (!code && fromUrl() && ['no_room', 'kicked', 'game_started', 'room_full'].includes(m.code)) saveToken(fromUrl(), null);
      on.error?.(m.code);
    }
  }
  function rejoin() { const c = code ?? fromUrl(), token = c && tokenOf(c); if (c && token) send('join', { code: c, token }); }
  function drop(why) { const c = code ?? fromUrl(); if (c) saveToken(c, null); code = null; setUrl(null); on.gone?.(why); }
  function again() { if (replaced || !wanted) return; const old = ws; ws = null; if (old) { old.onopen = old.onmessage = old.onclose = null; try { old.close(); } catch { /* already closed */ } } retry = 0; on.link?.(false); connect(); }
  // Back from another app or the lock screen: a phone often keeps a dead socket that still says open
  function check() { if (!wanted || replaced) return; if (!live()) { if (ws?.readyState !== WebSocket.CONNECTING) again(); return; } const asked = Date.now(); send('ping'); setTimeout(() => { if (live() && heard < asked) again(); }, 4000); }
  if (here) {
    setInterval(() => send('ping'), 20000);
    setInterval(() => { if (!ws || !wanted) return; const t = Date.now(); if (live() ? t - heard > 45000 : ws.readyState === WebSocket.CONNECTING && t - opened > 12000) again(); }, 5000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); }); addEventListener('online', check); addEventListener('pageshow', e => { if (e.persisted) check(); });
  }
  return {
    here, on, send, fromUrl, live, get code() { return code; }, hasSeat: c => !!tokenOf(c), name: () => keep.get('name') || '',
    open() { wanted = true; if (!ws) connect(); }, takeBack() { replaced = false; again(); },
    create(name) { keep.set('name', name); return send('create', { name }); }, join(c, name) { keep.set('name', name); return send('join', { code: c, name, token: tokenOf(c) ?? undefined }); },
    leave(playing) { send('leave'); if (code && !playing) saveToken(code, null); code = null; setUrl(null); }, // a seat in a running game stays ours: the link leads back to it
  };
})();
