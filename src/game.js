/* ───────────── VÁN CHƠI & GIAO DIỆN ───────────── */
{
const E = Engine, CARDS = E.CARDS, $ = id => document.getElementById(id), body = document.body;
const NAMES = ['Bạn', 'Tư Lửa', 'Bảy Sóng', 'Út Mắm', 'Ba Gió', 'Tám Lưới'], LEVELS = ['Dễ', 'Vừa', 'Khó'];
// Partnership games: each pair carries a shape, never a colour, so it can't be taken for a pirate faction
const SHAPES = ['<circle cx="8" cy="8" r="6"/>', '<path d="M8 1l7 7-7 7-7-7z"/>', '<path d="M8 1.500l7 12.500H1z"/>'];
const shape = p => s?.teams ? `<svg class="team" viewBox="0 0 16 16" aria-hidden="true">${SHAPES[s.teams[p]]}</svg>` : '';
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let names = NAMES, room = null; // room: what the server last said about ours, null when playing alone
const ours = p => p !== null && E.same(s.teams, p, 0);
// Which doll sits at each seat depends on nothing but the seat number, so names stay with their hats
const store = { get(k) { try { return JSON.parse(localStorage.getItem('denbao.' + k)); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('denbao.' + k) : localStorage.setItem('denbao.' + k, JSON.stringify(v)); } catch { /* private mode: play on without saving */ } } };
const prefs = { sound: true, fast: false, auto: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, quality: 'auto', rivals: 2, level: 1, teams: 0, ...store.get('prefs') };
let s = null, game = null, run = 0, sel = null, resolveMove = null, shown = [], tut = null, busyDrag = false, lastBotMs = [];

/* ── little drawings shared by cards, seats and tags ── */
const emblem = (c, cls = '') => { const f = FACTIONS[c]; return `<svg viewBox="0 0 32 32" class="${cls}"><path d="${f.fill}" fill="currentColor" fill-rule="evenodd" stroke="none"/></svg>`; };
const pics = {}; // key → data URL of a model portrait, filled at start
const cardKey = c => `${c.type}${c.value}${c.color}`;
const face = (p, cls = '', doll = View.opt.looks?.[p] ?? p) => `<img class="face ${cls}" src="${pics['face' + doll] || ''}" alt="" draggable="false">`;
const art = card => `<img class="art" src="${pics[cardKey(card)] || ''}" alt="" draggable="false">`;
function photograph(progress) { // every card and every player, taken once
  const jobs = [...new Map(CARDS.map(c => [cardKey(c), c])).values()].map(c => [cardKey(c), [c.type, c.value, c.color], 220, 230]); for (let p = 0; p < NAMES.length; p++) jobs.push(['face' + p, ['face', p], 112, 112]);
  let n = 0; return new Promise(done => jobs.forEach(([k, kind, w, h]) => View.portrait(kind, w, h, url => { pics[k] = url; progress(++n / jobs.length); if (n === jobs.length) done(); })));
}
const faction = c => `phe ${FACTIONS[c].name}`, NM = p => names[p];
const cardName = c => c.type === 'merchant' ? `thương thuyền ${c.value} vàng` : c.type === 'pirate' ? `tàu ${FACTIONS[c.color].name} ${c.value}` : c.type === 'captain' ? `thuyền trưởng ${FACTIONS[c.color].name}` : 'đô đốc';
const ofWhom = b => b.owner ? `của ${NM(b.owner)}` : 'của bạn';
const teamOf = p => s.hands.map((_, q) => q).filter(q => E.same(s.teams, p, q)), chairNo = p => (p + (s.base ?? 0)) % s.players;
const side = p => s.teams ? (ours(p) ? 'Đội bạn' : `Đội ${NM(teamOf(p).sort((a, b) => chairNo(a) - chairNo(b))[0])}`) : NM(p); // named after the same partner on every screen

/* ── seats ── */
function seatHTML(p) { return `${face(p)}<div><b>${shape(p)}${esc(NM(p))}</b><span title="Lá trên tay"><svg class="n"><use href="#i-cards"/></svg><i data-n="hand"></i></span><span title="Vàng đã thu"><i class="coin"></i><i data-n="gold"></i></span></div>`; }
let seatEls = []; const goldOf = p => teamOf(p).reduce((t, q) => t + shown[q], 0); // partners share one treasure
function buildSeats() {
  seatEls = s.hands.map((_, p) => { const d = document.createElement('div'); d.className = 'seat'; d.innerHTML = seatHTML(p); return d; });
  $('me').replaceChildren(seatEls[0]); placeSeats();
}
// Plates and labels follow the table on every frame. Their shadow reaches outside them, and some browsers (Safari) leave
// that part behind as a trail. So each one lies in a clear box larger than its shadow, and only the box moves.
const ROOM = 64;
function carry(el) { const box = document.createElement('div'); box.className = 'mover'; box.append(el); return el._box = box; }
let bar = { x: 1e4, y: 0 }; // the buttons in the corner: no plate goes under them
const move = (el, x, y) => { el._box.style.transform = `translate(${Math.round(x) - ROOM}px,${Math.round(y) - ROOM}px)`; };
function placeSeats() { if (!s) return; const c = body.classList.contains('compact'); const box = c ? $('rivals') : $('tags'); $('rivals').className = 'n' + (seatEls.length - 1); document.querySelectorAll('#rivals .seat').forEach(x => x.remove()); document.querySelectorAll('#tags .seat').forEach(x => x._box.remove()); seatEls.slice(1).forEach(x => box.append(c ? x : carry(x))); }
function paintSeats() {
  seatEls.forEach((d, p) => {
    d.classList.toggle('on', s.phase !== 'over' && s.turn === p); d.querySelector('[data-n=hand]').textContent = s.hands[p].length; d.querySelector('[data-n=gold]').textContent = goldOf(p);
    const away = room?.started && !room.seats[chairNo(p)]?.online; d.classList.toggle('away', !!away);
    d.setAttribute('aria-label', `${NM(p)}${away ? ' (mất kết nối)' : ''}: ${s.hands[p].length} lá trên tay, ${goldOf(p)} vàng${s.teams ? (ours(p) ? ' của đội bạn' : ' của cả đội') : ''}${s.turn === p ? ', đang tới lượt' : ''}`);
    d._size = null; // a longer number makes a wider plate
  });
}

/* ── battle tags ── strength of every side, the leader, and who takes the ship if nobody acts */
const tagEls = new Map();
function preview(b, card) { // what the battle looks like after I play `card` there
  const n = JSON.parse(JSON.stringify(b));
  if (card.type === 'admiral') n.admiral = 1e9; else { let x = E.sideOf(n, 0); if (!x) n.sides.push(x = { player: 0, color: card.color, cards: [], by: [], captain: 0 }); x.cards.push(card.id); if (card.type === 'captain') x.captain = 1e9; }
  return E.leader(n).player;
}
function fate(b, compact) {
  const l = E.leader(b).player; if (l === null) return ['even', compact ? (body.classList.contains('slim') ? 'Hòa' : 'Đang hòa') : 'Đang hòa, chưa ai thu'];
  return [ours(l) ? 'me' : '', compact ? `${side(l)} sẽ thu` : `${side(l)} thu ở lượt tới`];
}
function paintTags() {
  const narrow = body.classList.contains('compact'), busy = !narrow, compact = true, card = sel !== null ? CARDS[sel] : null, mine = canMove(); if ((body.classList.toggle('busy', busy), body.classList.toggle('slim', s.battles.length > (body.classList.contains('flat') ? 0 : narrow ? 1 : 3))) !== paintTags.was) { paintTags.was = body.classList.contains('slim'); tagEls.forEach(e => { e._size = null; }); }
  for (const [id, el] of tagEls) if (!s.battles.some(b => b.id === id)) { el._box.remove(); tagEls.delete(id); }
  for (const b of s.battles) {
    if (!View.battles.has(b.id)) continue;
    let el = tagEls.get(b.id); if (!el) { el = document.createElement('button'); el.className = 'tag'; el.dataset.battle = b.id; tagEls.set(b.id, el); $('tags').append(carry(el)); }
    const lead = E.leader(b).player, trump = b.admiral || b.sides.some(x => x.captain);
    const sides = b.sides.map(x => `<span class="side ${x.player === lead && !(b.admiral && E.leader(b).by === 'admiral') ? 'lead' : ''}" style="--c:${FACTIONS[x.color].hex}">${emblem(x.color)}${E.strength(x)}${x.captain ? '<svg viewBox="0 0 32 32"><use href="#i-hat"/></svg>' : ''}${[...new Set(x.by ?? [x.player])].map(q => face(q, 's')).join('')}<small>${esc(side(x.player))}</small></span>`);
    if (b.admiral) sides.push(`<span class="side ${E.leader(b).by === 'admiral' ? 'lead' : ''}" style="--c:#3b5688"><svg viewBox="0 0 32 32"><use href="#i-star"/></svg>${face(b.owner, 's')}<small>Đô đốc</small></span>`);
    let [cls, text] = fate(b, compact), state = '';
    if (card && mine && card.type !== 'merchant') {
      if (E.blocked(b, 0, card)) state = 'no';
      else { state = 'yes'; const p = preview(b, card); [cls, text] = ours(p) ? ['me', s.teams ? 'Đội bạn dẫn' : 'Bạn dẫn'] : p === null ? ['', 'Thành hòa'] : ['bad', 'Vẫn thua']; }
    }
    const html = `<span class="head"><span class="gold">${CARDS[b.ship].value}</span><span class="own">${face(b.owner, 's')}<span>${esc(ofWhom(b))}</span></span></span>${sides.length ? `<span class="sides">${sides.join('')}</span>` : ''}<span class="fate ${cls}">${esc(text)}</span>`;
    if (el._h !== html) { el._h = html; el.innerHTML = html; el._size = null; }
    el.classList.toggle('alone', !b.sides.length && !b.admiral); el.classList.toggle('yes', state === 'yes'); el.classList.toggle('no', state === 'no');
    el.setAttribute('aria-label', `Thương thuyền ${CARDS[b.ship].value} vàng ${ofWhom(b)}. ${b.sides.map(x => `${side(x.player)} ${faction(x.color)} sức mạnh ${E.strength(x)}${x.captain ? ', có thuyền trưởng' : ''}`).join('. ')}${b.admiral ? '. Có đô đốc' : ''}. ${text}.`);
  }
}
const vec = new THREE.Vector3();
function placeTags(dt) {
  if (!s || body.classList.contains('title')) return;
  const f = View.opt.free, list = [], compact = body.classList.contains('compact'), tight = compact || body.classList.contains('busy');
  const plates = []; if (!compact) View.seats.forEach((q, i) => {
    const el = seatEls[i]; if (!i || !el) return; const [w, h] = el._size ??= [el.offsetWidth, el.offsetHeight], p = View.toScreen(vec.copy(q.at).setY(2.35));
    const x = Math.max(8, Math.min(innerWidth - w - 8, p.x - w / 2)), up = Math.max(f.y - 6, Math.min(f.y + f.h - h, p.y - h / 2)); plates.push({ el, x, y: x + w > bar.x - 4 ? Math.max(up, bar.y) : up, w, h, drop: 0 });
  });
  plates.sort((a, b) => a.y - b.y); // where two plates meet, the lower one makes room
  plates.forEach((a, i) => { for (const b of plates.slice(0, i)) if (a.x < b.x + b.w + 2 && b.x < a.x + a.w + 2 && a.y + a.drop < b.y + b.drop + b.h + 2) a.drop = Math.min(b.y + b.drop + b.h + 2, f.y + f.h - a.h) - a.y; });
  for (const t of plates) { const d = t.el._drop = (t.el._drop ?? t.drop) + (t.drop - (t.el._drop ?? t.drop)) * Math.min(1, dt * 14); move(t.el, t.x, t.y + d); list.push({ x: t.x + t.w / 2, y: t.y + d + t.h / 2, w: t.w, h: t.h, fixed: true }); }
  if (f.y < bar.y - 6) list.push({ x: (bar.x + innerWidth) / 2, y: bar.y / 2, w: innerWidth - bar.x, h: bar.y, fixed: true }); // on a low screen the table reaches up beside the buttons
  for (const [id, el] of tagEls) {
    const b = View.battles.get(id); if (!b) continue; el._size ??= [el.offsetWidth, el.offsetHeight]; const [w, h] = el._size;
    const p = View.toScreen(vec.copy(b.unit.g.position).setY(b.unit.geo.height * b.unit.hull.scale.x + .15)); let y = p.y;
    for (const fl of b.fleets.values()) for (const u of fl.ships) if (!u.busy) { const q = View.toScreen(vec.copy(u.g.position).setY(u.geo.height * u.hull.scale.x)); if (Math.abs(q.x - p.x) < w * .6 + 10) y = Math.min(y, q.y); }
    list.push({ el, ship: p, x: p.x, y: Math.max(y, p.y - (compact ? 62 : 90)) - h / 2, w, h });
  }
  // Every label takes the free place nearest to its ship: where it wants to be, or beside something that is in the way
  const pad = tight ? 4 : 8, placed = list.filter(t => t.fixed), fitX = (t, x) => Math.max(6 + t.w / 2, Math.min(innerWidth - 6 - t.w / 2, x)), fitY = (t, y) => Math.max(f.y - 2 + t.h / 2, Math.min(f.y + f.h - t.h / 2, y));
  for (const t of list) if (!t.fixed) {
    const xs = [fitX(t, t.x)], ys = [fitY(t, t.y)], x0 = xs[0], y0 = ys[0]; let best = null;
    for (const o of placed) for (const k of [-1, 1]) { xs.push(fitX(t, o.x + k * ((o.w + t.w) / 2 + pad))); ys.push(fitY(t, o.y + k * ((o.h + t.h) / 2 + pad))); }
    for (const x of xs) for (const y of ys) {
      let cost = Math.abs(x - x0) + Math.abs(y - y0) * (y > y0 ? 1.3 : 1); if (best && cost >= best.cost) continue; // down is worse: that is where the ship lies
      for (const o of placed) { const ox = (o.w + t.w) / 2 + pad - 1 - Math.abs(x - o.x), oy = (o.h + t.h) / 2 + pad - 1 - Math.abs(y - o.y); if (ox > 0 && oy > 0) cost += 400 + ox * oy; }
      if (!best || cost < best.cost) best = { x, y, cost };
    }
    t.x = best.x; t.y = best.y; placed.push(t);
  }
  for (const t of list) if (t.el) {
    const x = t.x - t.w / 2 - t.ship.x, y = t.y - t.h / 2 - t.ship.y, q = t.el._at ??= [x, y], k = Math.min(1, dt * 14); // eased beside its ship, so it does not trail when the table turns
    q[0] += (x - q[0]) * k; q[1] += (y - q[1]) * k;
    move(t.el, t.ship.x + q[0], t.ship.y + q[1]);
  }
}

function cardFace(c) {
  const el = document.createElement('button'); el.className = `card ${c.type}`; const f = FACTIONS[c.color];
  if (c.type !== 'merchant') el.style.setProperty('--c', f ? f.hex : '#3b5688');
  const no = c.type === 'merchant' ? `${c.value}<svg viewBox="0 0 32 32"><circle cx="16" cy="17" r="13" fill="#e9a52c" stroke="#6b3a0c" stroke-width="3"/><circle cx="16" cy="17" r="8" fill="none" stroke="#6b3a0c" stroke-width="1.500"/></svg>` : c.type === 'pirate' ? c.value + emblem(c.color) : c.type === 'captain' ? `<svg viewBox="0 0 32 32" style="width:22px;height:26px"><use href="#i-hat"/></svg>${emblem(c.color)}` : '<svg viewBox="0 0 32 32" style="width:24px;height:26px"><use href="#i-star"/></svg>';
  el.innerHTML = `<span class="no">${no}</span>${art(c)}<span class="nm">${c.type === 'merchant' ? c.value + ' vàng' : c.type === 'admiral' ? 'Đô đốc' : FACTIONS[c.color].name}</span><span class="x"></span>`;
  return el;
}
/* ── hand ── identical cards share one pile; piles are sorted by kind, then faction, then strength */
const kindOrder = { merchant: 0, pirate: 1, captain: 1, admiral: 9 };
const sortKey = c => kindOrder[c.type] * 1000 + (c.type === 'merchant' ? 20 - c.value : c.type === 'admiral' ? 0 : c.color * 100 + (c.type === 'captain' ? 0 : 20 - c.value));
const cardEls = new Map();
function handPiles() { const m = new Map(); for (const id of s.hands[0]) { const c = CARDS[id], k = `${c.type}${c.color}${c.value}`; m.has(k) ? m.get(k).ids.push(id) : m.set(k, { k, c, ids: [id] }); } return [...m.values()].sort((a, b) => sortKey(a.c) - sortKey(b.c)); }
function paintHand(fresh) {
  const piles = handPiles(), compact = body.classList.contains('compact'), W = $('hand').clientWidth || innerWidth, short = innerHeight < 620;
  const cw = compact ? (short ? 68 : 80) : innerHeight < 480 ? 64 : innerHeight < 760 ? 98 : 116, ch = compact ? (short ? 96 : 118) : innerHeight < 480 ? 90 : innerHeight < 760 ? 138 : 164, n = piles.length, avail = Math.min(W, 1180) - 24, min = 44;
  const maxRows = compact && innerHeight > 560 ? 2 : 1, perRow = Math.floor((avail - cw) / min) + 1, rows = n > perRow ? maxRows : 1, len = Math.ceil(n / rows), step = len > 1 ? Math.max(min, Math.min(cw + 6, (avail - cw) / (len - 1))) : 0;
  const width = (len - 1) * step + cw, rowH = 50; $('fan').style.width = width + 'px'; $('fan').style.height = ch + (rows - 1) * rowH + (compact ? (short ? -18 : 6) : innerHeight < 480 ? -8 : innerHeight < 640 ? -30 : 8) + 'px';
  $('fan').style.setProperty('--cw', cw + 'px'); $('fan').style.setProperty('--ch', ch + 'px');
  const live = new Set();
  piles.forEach((p, i) => {
    live.add(p.k); let el = cardEls.get(p.k); const c = p.c, isNew = !el;
    if (!el) {
      el = cardFace(c);
      cardEls.set(p.k, el); $('fan').append(el); if (fresh) { el.classList.add('in'); setTimeout(() => el.classList.remove('in'), 400); }
    }
    el.dataset.id = p.ids[0]; el._ids = p.ids; const x = el.querySelector('.x'); x.textContent = '×' + p.ids.length; x.hidden = p.ids.length < 2;
    const row = rows > 1 ? Math.floor(i / len) : 0, col = i - row * len, on = p.ids.includes(sel), mid = (len - 1) / 2, bend = compact ? 0 : (col - mid) / Math.max(4, mid);
    el.style.zIndex = row * 50 + col; el.style.transform = `translate(${(col * step).toFixed(1)}px,${(row * rowH + (compact ? 0 : bend * bend * 9) - (on ? (compact ? 16 : 11) : 0)).toFixed(1)}px) rotate(${on ? 0 : (bend * 3.2).toFixed(2)}deg)`;
    el.classList.toggle('sel', on); el.setAttribute('aria-pressed', on); el.setAttribute('aria-label', `${cardName(c)}${p.ids.length > 1 ? `, ${p.ids.length} lá` : ''}`); el.classList.toggle('off', !canMove()); el.classList.toggle('hint', !!tut?.hint && p.ids.includes(tut.hint) && canMove() && !on);
    if (isNew) $('fan').append(el);
  });
  for (const [k, el] of cardEls) if (!live.has(k)) { el.remove(); cardEls.delete(k); }
  // keep tab order equal to reading order
  piles.forEach((p, i) => { const el = cardEls.get(p.k); if ($('fan').children[i] !== el) $('fan').insertBefore(el, $('fan').children[i] || null); });
}

/* ── status line, draw button ── */
const canMove = () => !!resolveMove;
function why(r) {
  return { otherColor: () => `Ở trận này ${s.teams ? 'đội bạn' : 'bạn'} đang dùng ${faction(r.color)}. Mỗi ${s.teams ? 'đội' : 'người'} chỉ dùng một phe cho mỗi thương thuyền.`, colorTaken: () => `${side(r.player)} đã dùng ${faction(r.color)} ở trận này. Hãy đánh phe khác.`,
    captainNeedsShip: () => `Muốn đánh thuyền trưởng ${FACTIONS[r.color].name}, ${s.teams ? 'đội bạn' : 'bạn'} phải có sẵn tàu ${FACTIONS[r.color].name} ở trận này.`, captainColor: () => `Tàu của bạn ở đây thuộc ${faction(r.color)}, nên chỉ nhận thuyền trưởng ${FACTIONS[r.color].name}.`,
    admiralOwnOnly: () => s.teams ? 'Đô đốc chỉ bảo vệ thương thuyền của bạn hoặc đồng đội.' : 'Đô đốc chỉ bảo vệ thương thuyền của chính bạn.', merchantOnBattle: () => 'Thương thuyền không dùng để tấn công. Hãy thả nó xuống mặt biển.' }[r.why]();
}
function paintStatus() {
  const me = canMove(), card = sel !== null ? CARDS[sel] : null; let t;
  if (s.phase === 'over') t = 'Hết ván'; else if (!me) t = s.turn ? `Lượt của ${NM(s.turn)}` : 'Lượt của bạn';
  else if (!card) t = s.deck.length ? (s.hands[0].length ? 'Lượt của bạn: kéo một lá ra biển, hoặc rút bài' : 'Hết bài trên tay: hãy rút một lá') : 'Lượt của bạn: chồng rút đã hết, hãy đánh hoặc bỏ một lá';
  else if (card.type === 'merchant') t = `Chạm vào mặt biển để thả thuyền ${card.value} vàng`;
  else { const ok = s.battles.filter(b => !E.blocked(b, 0, card)); t = ok.length ? (card.type === 'pirate' ? `Chọn thuyền đang sáng để đánh ${FACTIONS[card.color].name} ${card.value}` : `Chọn thuyền đang sáng để đặt ${card.type === 'captain' ? 'thuyền trưởng' : 'đô đốc'}`) : !s.battles.length ? 'Chưa có thương thuyền nào trên biển để đánh' : card.type === 'captain' ? `Bạn chưa có tàu ${FACTIONS[card.color].name} ở trận nào` : card.type === 'admiral' ? 'Bạn chưa có thương thuyền nào trên biển để bảo vệ' : `Lá này chưa đánh được vào trận nào`; }
  $('status').textContent = t;
  const b = $('b-draw'), empty = !s.deck.length; b.innerHTML = empty ? `Bỏ lá này<small>chồng rút đã hết</small>` : `Rút bài<small>còn ${s.deck.length} lá</small>`;
  b.disabled = !me || (empty && (!card || card.type === 'merchant')); b.classList.toggle('hint', !!tut && me && tut.hint === 'draw');
}
function paintTargets() {
  const card = sel !== null && canMove() ? CARDS[sel] : null, map = {};
  if (card && card.type !== 'merchant') for (const b of s.battles) if (!E.blocked(b, 0, card)) map[b.id] = true;
  View.setTargets(map, card?.type === 'merchant');
}
// Partners may look at each other's hands
function paintMate() {
  const box = $('mate'); box.hidden = !s.teams; if (!s.teams) return;
  const mate = E.mate(s.teams, 0), n = new Map(); for (const id of s.hands[mate].slice().sort((a, b) => sortKey(CARDS[a]) - sortKey(CARDS[b]))) { const c = CARDS[id], k = cardKey(c); n.set(k, { c, n: (n.get(k)?.n ?? 0) + 1 }); }
  box.innerHTML = `${face(mate, 's')}<b>Bài của ${esc(NM(mate))}</b>` + [...n.values()].map(({ c, n }) => `<span class="mini ${c.type}" style="--c:${c.color >= 0 ? FACTIONS[c.color].hex : c.type === 'admiral' ? '#3b5688' : '#fff'}">${c.type === 'merchant' ? c.value + '<i class="coin"></i>' : c.type === 'pirate' ? c.value + emblem(c.color) : c.type === 'captain' ? `<svg viewBox="0 0 32 32"><use href="#i-hat"/></svg>${emblem(c.color)}` : '<svg viewBox="0 0 32 32"><use href="#i-star"/></svg>'}${n > 1 ? `<em>×${n}</em>` : ''}</span>`).join('') + (s.hands[mate].length ? '' : '<span>đã hết</span>');
  box.setAttribute('aria-label', `Bài của ${NM(mate)}: ${s.hands[mate].map(id => cardName(CARDS[id])).join(', ') || 'đã hết'}`);
}
let dockH = 0; function paint(fresh) { if (!s) return; paintSeats(); paintMate(); paintHand(fresh); paintStatus(); paintTargets(); paintTags(); const h = $('dock').offsetHeight; if (Math.abs(h - dockH) > 6 && !press?.ghost) { dockH = h; freeSpace(); View.fit(); } }
function freeSpace() { const b = [...document.querySelectorAll('#top button')].map(x => x.getBoundingClientRect()).filter(r => r.width); bar = b.length ? { x: Math.min(...b.map(r => r.left)), y: Math.max(...b.map(r => r.bottom)) + 4 } : { x: 1e4, y: 0 }; const compact = body.classList.contains('compact'), top = compact ? (seatEls.length > 1 ? $('rivals').getBoundingClientRect().bottom : 100) + 4 : body.classList.contains('flat') ? 12 : 62; View.opt.free = { x: 4, y: top, w: innerWidth - 8, h: Math.max(120, Math.min($('dock').getBoundingClientRect().top - 2, innerHeight - 90) - top) }; }

let press = null, toastT; function toast(t, bad = true) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), Math.max(2400, t.length * 55)); if (bad) Sound.play('no'); }

/* ── my moves ── */
function select(id) { sel = id === null || sel === id ? null : id; if (sel !== null) Sound.play('pick'); paint(); }
function submit(a) {
  if (!canMove()) { toast(s.phase === 'over' ? 'Ván đã kết thúc.' : `Chưa tới lượt bạn. ${NM(s.turn)} đang đi.`); return false; }
  if (tut && !tut.want(a)) { toast(tut.no); return false; }
  const r = resolveMove; resolveMove = null; sel = null; r(a); return true;
}
function tryPlay(id, at) { // at: { battle } | { sea } | { drop } | {}
  const c = CARDS[id];
  if (!canMove()) return submit(null);
  if (at.drop || at.button) return tryDiscard(id);
  if (c.type === 'merchant') return at.battle || at.sea || at.table ? submit({ t: 'merchant', card: id }) : false;
  if (!at.battle) { if (at.sea || at.table) toast(s.battles.length ? 'Thả lá này lên một thương thuyền đang sáng.' : 'Chưa có thương thuyền nào trên biển để đánh.'); return false; }
  const b = s.battles.find(x => x.id === at.battle); if (!b) return false;
  const no = E.blocked(b, 0, c); if (no) { toast(why(no)); return false; }
  return submit({ t: c.type, card: id, battle: b.id });
}
function tryDiscard(id) {
  if (s.deck.length) { toast('Chỉ được bỏ bài khi chồng rút đã hết.'); return false; }
  if (CARDS[id].type === 'merchant') { toast('Không được bỏ thương thuyền. Hãy thả nó ra biển.'); return false; }
  return submit({ t: 'discard', card: id });
}
function draw() { if (!canMove()) return submit(null); if (!s.deck.length) return sel !== null ? tryDiscard(sel) : toast('Chồng rút đã hết. Hãy đánh một lá hoặc chọn một lá để bỏ.'); submit({ t: 'draw' }); }

/* ── pointer: cards ── drag up to play, swipe sideways to scroll a long hand */
$('fan').addEventListener('pointerdown', e => { const el = e.target.closest('.card'); if (!el || e.button) return; press = { el, id: +el.dataset.id, x: e.clientX, y: e.clientY, pid: e.pointerId, touch: e.pointerType === 'touch' }; });
addEventListener('pointermove', e => {
  if (!press || e.pointerId !== press.pid) return; const dx = e.clientX - press.x, dy = e.clientY - press.y;
  if (!press.ghost) {
    if (press.touch ? !(dy < -9 && Math.abs(dy) > Math.abs(dx) * .7) : Math.hypot(dx, dy) < 7) return;
    if (!canMove()) { press = null; submit(null); return; }
    sel = press.id; busyDrag = true; paint(); const g = press.ghost = press.el.cloneNode(true); g.className = press.el.className.replace(/\b(sel|hint|in|off)\b/g, '') + ' ghost'; g.style.setProperty('--cw', press.el.offsetWidth + 'px'); g.style.setProperty('--ch', press.el.offsetHeight + 'px'); g.style.zIndex = 9; body.append(g); press.el.style.opacity = .25; try { $('fan').setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  }
  const w = press.ghost.offsetWidth, h = press.ghost.offsetHeight, over = e.clientY < $('dock').getBoundingClientRect().top + 20; press.ghost.style.transform = `translate(${e.clientX - w / 2}px,${e.clientY - h * (press.touch ? .95 : .5)}px) scale(${over ? .62 : 1}) rotate(${Math.max(-12, Math.min(12, e.movementX))}deg)`;
  hover(spot(e.clientX, e.clientY));
});
const release = e => {
  if (!press || e.pointerId !== press.pid) return; const p = press; press = null; if (!p.ghost) return;
  p.ghost.remove(); p.el.style.opacity = ''; setTimeout(() => { busyDrag = false; }, 0);
  const at = e.type === 'pointerup' ? spot(e.clientX, e.clientY) : {}; if (!tryPlay(p.id, at)) { sel = null; paint(); } hover({});
};
addEventListener('pointerup', release); addEventListener('pointercancel', release);
$('fan').addEventListener('click', e => { const el = e.target.closest('.card'); if (el && !busyDrag) select(el._ids.includes(sel) ? sel : +el.dataset.id); });
function spot(x, y) {
  const el = document.elementFromPoint(x, y), tag = el?.closest?.('.tag'); if (tag) return { battle: +tag.dataset.battle }; if (el?.closest?.('#b-draw')) return { button: true };
  if (el && el !== $('sea') && !el.closest('#tags')) return {}; const at = { table: true, ...View.pick(x, y) }, c = sel !== null ? CARDS[sel] : null;
  // a card let go close to a glowing ship still counts
  if (!at.battle && c && c.type !== 'merchant') { let near = 80; for (const [id, t] of tagEls) { if (!t.classList.contains('yes')) continue; const r = t.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (d < near) { near = d; at.battle = id; } } }
  return at;
}
function hover(at) { const c = sel !== null ? CARDS[sel] : null; View.target.hover = c?.type === 'merchant' && (at.sea || at.battle || at.table) ? 'sea' : at.battle ?? null; for (const [id, el] of tagEls) el.classList.toggle('hover', id === at.battle && el.classList.contains('yes')); }

/* ── pointer: table ── */
const fingers = new Map(); let moved = 0, gap = 0;
$('sea').addEventListener('pointerdown', e => { fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 1) moved = 0; gap = 0; try { $('sea').setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } });
$('sea').addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId); if (!f) { if (sel !== null && canMove()) hover(View.pick(e.clientX, e.clientY)); return; }
  const dx = e.clientX - f[0], dy = e.clientY - f[1]; f[0] = e.clientX; f[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (body.classList.contains('title')) return;
  if (fingers.size === 2) { const [a, b] = [...fingers.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) View.zoom(gap / g); gap = g; } else if (moved > 8) View.orbit(dx, dy);
});
const lift = e => { const was = fingers.delete(e.pointerId); if (!was || e.type !== 'pointerup' || moved > 8 || fingers.size || !s || body.classList.contains('title')) return; tapTable({ table: true, ...View.pick(e.clientX, e.clientY) }); };
$('sea').addEventListener('pointerup', lift); $('sea').addEventListener('pointercancel', lift);
$('sea').addEventListener('wheel', e => { e.preventDefault(); if (!body.classList.contains('title')) View.zoom(Math.exp(Math.sign(e.deltaY) * Math.min(80, Math.abs(e.deltaY)) * .0016)); }, { passive: false });
function tapTable(at) { if (sel !== null) return tryPlay(sel, at); if (at.deck && canMove()) return draw(); if (at.battle) tagEls.get(at.battle)?.classList.toggle('open'); }
$('tags').addEventListener('click', e => { const el = e.target.closest('.tag'); if (!el) return; if (sel !== null) tryPlay(sel, { battle: +el.dataset.battle }); else { el.classList.toggle('open'); el._size = null; } });
$('b-draw').onclick = draw;
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('menu').hidden) return open('menu', false); if (sel !== null) select(null); } if (/^[rR]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !/INPUT|SELECT/.test(e.target.tagName) && canMove() && s.deck.length) draw(); if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && e.target.classList?.contains('card')) (e.key === 'ArrowRight' ? e.target.nextElementSibling : e.target.previousElementSibling)?.focus(); });

/* ── log ── */
function log(p, text, take) { const li = document.createElement('li'); li.innerHTML = face(p, 's') + `<span class="${take ? 'take' : ''}"></span>`; li.lastChild.textContent = text; $('log-list').prepend(li); while ($('log-list').children.length > 250) $('log-list').lastChild.remove(); }
function describe(p, a, before) {
  const who = NM(p); if (a.t === 'draw') return `${who} rút một lá`; const c = CARDS[a.card]; if (a.t === 'discard') return `${who} bỏ ${cardName(c)}`; if (a.t === 'merchant') return `${who} thả ${cardName(c)}`;
  const b = before.find(x => x.id === a.battle), ship = `thuyền ${CARDS[b.ship].value} vàng ${b.owner === p ? (p ? 'của mình' : 'của bạn') : ofWhom(b)}`; return a.t === 'pirate' ? `${who} đánh ${cardName(c)} vào ${ship}` : `${who} đặt ${cardName(c)} ở ${ship}`;
}

/* ── the game loop ── */
function setTable() {
  shown = s.captured.map(E.gold); document.querySelectorAll('.prize').forEach(x => x.remove()); for (const el of tagEls.values()) el._box.remove(); tagEls.clear(); for (const el of cardEls.values()) el.remove(); cardEls.clear();
  body.classList.remove('title'); body.dataset.screen = 'play'; $('over').hidden = $('menu').hidden = true; $('lesson').hidden = true; $('seed-out').textContent = game.seed ?? '';
  View.opt.free = { x: 0, y: 0, w: innerWidth, h: innerHeight }; resize(); buildSeats(); View.show(s); paint(true); resize(); View.setMode('play');
}
const save = () => { if (game && !tut && !room) store.set('save', s.phase === 'over' ? null : game); };
function start(cfg, actions = []) {
  leaveOnline(); run++; tut = null; resolveMove = null; sel = null; const seed = cfg.seed; s = E.create({ seed, players: cfg.players, teams: !!cfg.teams, first: cfg.first ?? null, order: cfg.order });
  game = { seed, players: cfg.players, level: cfg.level, teams: !!cfg.teams, actions: [] }; $('log-list').replaceChildren();
  const caught = () => { const caps = E.begin(s); for (const c of caps) log(s.turn, `${side(s.turn)} thu thuyền ${c.gold} vàng`, true); };
  for (const a of actions) { do caught(); while (s.phase === 'begin'); log(s.turn, describe(s.turn, a, s.battles)); E.act(s, a); game.actions.push(a); }
  setTable(); save();
  return run;
}
const later = (ms, r) => View.wait(ms).then(() => { if (r !== run) return new Promise(() => {}); });
// A turn begins: light the lantern, bring home what was won. caps: [{ battle: { id }, gold }]
async function arrive(caps, r) {
  const p = s.turn, mine = ours(p);
  View.setActive(p); View.setPiles(s.deck.length, s.discard.length); if (p === 0) Sound.play('turn'); paint();
  if (!caps.length) return;
  const sum = caps.reduce((t, c) => t + c.gold, 0);
  for (const c of caps) log(p, `${side(p)} thu thuyền ${c.gold} vàng`, true);
  $('status').textContent = `${side(p)} thu ${sum} vàng${mine ? '!' : ''}`;
  await View.capture(caps, p, mine ? 1900 : 640, mine); if (r !== run) return;
  shown[p] = E.gold(s.captured[p]); paintSeats();
}
// A move was made: s is already the table after it
async function played(p, a, before, r, note = '') {
  log(p, describe(p, a, before) + note); if (p === 0 && a.t !== 'draw') Sound.play('card');
  paint(p === 0 && a.t === 'draw'); await showMove(p, a, p ? 520 : 640, !!p); if (r === run) paint();
}
async function loop(r) {
  const rand = E.rng(game.seed ^ (s.turns * 7919 + 13));
  while (s.phase !== 'over') {
    const t0 = performance.now(), caps = E.begin(s), p = s.turn, me = p === 0;
    await arrive(caps, r); if (r !== run) return;
    if (s.phase === 'begin') { await later(150, r); continue; } // a partner without cards sits out
    let a; const before = s.battles.slice();
    if (me) { View.focus(null); if (tut) tut.next(); a = await new Promise(done => { resolveMove = done; paint(); }); if (r !== run) return; }
    else { const t = performance.now(); a = tut ? tut.bot() : Bots.pick(E.view(s, p), game.level, rand); await later(Math.max(20, (caps.length ? 40 : 430) - (performance.now() - t)), r); }
    E.act(s, a); game.actions.push(a); save(); await played(p, a, before, r); if (r !== run) return;
    if (!me) { await later(caps.length ? 20 : 170, r); lastBotMs.push(Math.round(performance.now() - t0)); View.focus(null); }
  }
  finish(r);
}

/* ── online ── the server plays by the same engine and sends one step at a time; this page only shows them */
let steps = [], stepped = null, deadline = null, limit = 0;
function take(m) { s = E.inflate(m.game); deadline = m.left === null || m.left === undefined ? null : performance.now() + m.left; }
function sitDown(m) { // the whole table: at the start and after a lost connection
  run++; tut = null; resolveMove = null; sel = null; steps = []; stepped = null; limit = m.timer * 1000; take(m); game = { online: true, actions: [] };
  const n = s.players; names = s.hands.map((_, p) => p ? room.seats[(p + s.base) % n].name : 'Bạn'); View.opt.looks = s.hands.map((_, p) => (p + s.base) % 6);
  $('log-list').replaceChildren(); $('over').hidden = true; setTable(); follow(run);
}
function myTurn() { if (s.phase !== 'act' || s.turn) return; View.focus(null); resolveMove = a => { Net.send('act', { a }); paint(); }; paint(); }
async function follow(r) {
  View.setActive(s.turn); if (s.phase === 'over') return finish(r); myTurn();
  for (;;) {
    if (!steps.length) await new Promise(done => { stepped = done; });
    if (r !== run) return;
    if (steps.length > 6) { // the page was asleep: show the present
      const last = steps.at(-1); steps = []; take(last); resolveMove = null; sel = null; shown = s.captured.map(E.gold);
      View.show(s); View.setMode('play'); View.setActive(s.turn); paint(); if (s.phase === 'over') return finish(r); myTurn(); continue;
    }
    const m = steps.shift(), before = s.battles; resolveMove = null; take(m);
    if (m.kind === 'begin') { await arrive(m.caps.map(c => ({ battle: { id: c.id }, gold: c.gold })), r); if (r !== run) return; if (!steps.length) myTurn(); }
    else {
      if (m.p === 0) { sel = null; if (m.auto) toast('Hết giờ, máy vừa đi giúp bạn một lượt.', false); }
      await played(m.p, m.a, before, r, m.auto ? ' (máy đi giúp)' : ''); if (r !== run) return;
      View.focus(null); if (s.phase === 'over') return finish(r);
    }
  }
}
function tickClock() {
  const c = $('clock'), show = !!room?.started && deadline !== null && s?.phase === 'act'; c.hidden = !show; if (!show) return;
  const left = Math.max(0, deadline - performance.now()); c.style.transform = `scaleX(${Math.min(1, left / limit)})`; c.classList.toggle('low', left < 10000);
  if (canMove() && left < 10000) { const t = `Lượt của bạn: còn ${Math.ceil(left / 1000)} giây`; if ($('status').textContent !== t) $('status').textContent = t; }
}
async function showMove(p, a, ms, bot) {
  if (s.phase === 'over' && !View.battles.has(a.battle)) return;
  if (a.t === 'draw') { Sound.play('card'); View.setPiles(s.deck.length, s.discard.length); return bot ? View.flyCard(p, ms * .8) : View.wait(120); }
  if (a.t === 'discard') { await View.flyCard(p, ms * .8, true); return View.setPiles(s.deck.length, s.discard.length); }
  if (a.t === 'merchant') { const b = s.battles.at(-1), done = View.addMerchant(b, ms); paintTags(); if (bot) View.focus(View.battles.get(b.id).pos, .55); return done; }
  const b = View.battles.get(a.battle); if (bot) View.focus(b.pos, .7);
  return a.t === 'pirate' ? View.addPirate(a.battle, p, a.card, ms) : View.addDoll(a.battle, p, a.t, CARDS[a.card].color, ms);
}
async function finish(r) {
  paint(); View.setTargets(); await later(900, r); if (tut) return; store.set('save', null);
  const rows = E.scores(s).sort((x, y) => y.total - x.total || x.player - y.player), who = x => x.members.map(NM).join(' và '), top = Math.max(1, ...rows.map(x => x.won)), win = rows.filter(x => x.winner), mine = rows.find(x => x.members.includes(0));
  $('over-h').textContent = mine.winner ? (win.length > 1 ? 'Đồng hạng nhất' : s.teams ? 'Đội bạn thắng' : 'Bạn thắng') : `${side(win[0].player)} thắng`;
  $('over-p').textContent = mine.winner ? (win.length > 1 ? `${side(0)} và ${win.filter(x => x !== mine).map(x => side(x.player)).join(', ')} cùng có ${mine.total} điểm.` : `Hơn ${s.teams ? 'đội' : 'người'} thứ hai ${mine.total - rows[1].total} điểm.`) : `${side(0)} kém ${rows[0].total - mine.total} điểm${mine.lost ? `, và mất ${mine.lost} vì thương thuyền còn trên tay` : ''}.`;
  $('scores').innerHTML = rows.map(x => `<li class="${x.winner ? 'win' : ''}"><div class="faces">${x.members.map(p => face(p)).join('')}</div><div class="d"><b>${esc(who(x))}</b><span>+${x.won} từ ${x.ships} thuyền</span><span class="minus">−${x.lost} trên tay</span></div><span class="t">${x.total < 0 ? '−' + -x.total : x.total}</span><div class="meter"><i class="won" style="width:${Math.max(0, x.won - x.lost) / top * 100}%"></i><i class="lost" style="width:${Math.min(100, x.lost / top * 100)}%"></i></div></li>`).join('');
  overButtons(); open('over', true); Sound.play(mine.winner ? 'win' : 'lose'); View.setActive(win[0].player);
}

/* ── tutorial ── a fixed deal played on the real table */
function learn() {
  const f = (type, v, c, k = 0) => CARDS.filter(x => x.type === type && (type === 'captain' || x.value === v) && (c == null || x.color === c))[k].id;
  const M5 = f('merchant', 5), N3 = f('pirate', 3, 1), CAP = f('captain', 0, 1), D2 = f('pirate', 2, 0), D3 = f('pirate', 3, 0);
  const order = [M5, N3, CAP, f('merchant', 2), f('pirate', 1, 3), f('pirate', 2, 2), D2, D3, f('pirate', 1, 2), f('pirate', 2, 3), f('merchant', 3), f('pirate', 1, 1), f('pirate', 2, 1), f('merchant', 4)];
  order.push(...CARDS.map(c => c.id).filter(id => !order.includes(id)));
  const r = start({ seed: 0, players: 2, level: 0, first: 0, order }); store.set('prefs', { ...prefs, learned: true });
  const steps = [
    { hint: M5, want: a => a.card === M5, no: 'Hãy thử thả thương thuyền 5 vàng trước.', text: 'Thương thuyền chở vàng. Kéo lá 5 vàng ra biển, hoặc chạm vào lá rồi chạm mặt biển.' },
    { hint: N3, want: a => a.card === N3, no: 'Hãy đánh tàu Mỏ Neo 3 để giữ thuyền.', text: `${NM(1)} đánh tàu Đinh Ba 2 vào thuyền của bạn. Ai dẫn đầu khi tới lượt mình thì thu thuyền. Đánh tàu Mỏ Neo 3 để vượt lên.` },
    { hint: CAP, want: a => a.card === CAP, no: 'Hãy đặt thuyền trưởng Mỏ Neo.', text: `${NM(1)} đánh thêm, giờ là 5. Bạn đang có tàu Mỏ Neo ở đây nên đặt được thuyền trưởng Mỏ Neo: thắng mọi tàu thường.` },
    { hint: 'draw', want: a => a.t === 'draw', no: 'Hãy rút một lá.', text: 'Tới lượt bạn mà bạn vẫn dẫn đầu, nên 5 vàng về tay bạn. Mỗi lượt chỉ làm một việc: giờ hãy rút một lá.' },
  ];
  const bots = [{ t: 'pirate', card: D2, battle: 1 }, { t: 'pirate', card: D3, battle: 1 }, { t: 'draw' }]; let i = -1;
  tut = { hint: null, want: () => true, no: '', bot: () => bots.shift() ?? { t: 'draw' }, next() { i++; const st = steps[i]; Object.assign(tut, st); lesson(st.text, i, steps.length); } };
  $('lesson').hidden = false; lesson(steps[0].text, 0, steps.length);
  const goal = setInterval(() => { if (r !== run) return clearInterval(goal); if (i === steps.length - 1 && !canMove() && game.actions.length >= 7) { clearInterval(goal); run++; tut.hint = null; paint(); lesson('Nhớ thêm ba điều. Mỗi người chỉ dùng một phe cho mỗi thuyền, không trùng phe người khác. Đô đốc bảo vệ thuyền của bạn, mạnh như thuyền trưởng. Hết ván, thương thuyền còn trên tay bị trừ vàng.', 4, steps.length, true); } }, 120);
  loop(r);
}
function lesson(text, i, n, last) { $('lesson-text').textContent = text; $('lesson-dots').innerHTML = Array.from({ length: n }, (_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join(''); $('lesson-next').hidden = !last; $('lesson-skip').hidden = !!last; }

/* ── screens ── */
const newSeed = () => 1 + Math.floor(Math.random() * 999999);
function play(seed) { const cfg = { seed: seed || newSeed(), players: prefs.rivals + 1, level: prefs.level, teams: prefs.rivals === 5 && !!prefs.teams }; loop(start(cfg)); }
function resume(sv) { loop(start(sv, sv.actions)); }
function title(screen = 'start') {
  run++; tut = null; resolveMove = null; sel = null; s = null; game = null; deadline = null; names = NAMES; View.opt.looks = null; body.classList.add('title'); body.dataset.screen = screen; $('over').hidden = $('menu').hidden = $('lesson').hidden = $('log').hidden = $('clock').hidden = true; $('b-log').setAttribute('aria-expanded', false);
  // the picture behind the title: one rich ship, four factions closing in
  const at = E.create({ seed: 5, players: 5 }), c = (t, v, k) => CARDS.find(x => x.type === t && (v == null || x.value === v) && (k == null || x.color === k)).id;
  at.battles = [{ id: 1, ship: c('merchant', 8), owner: 0, admiral: 0, sides: [{ player: 1, color: 0, cards: [c('pirate', 4, 0), c('captain', null, 0)], captain: 1 }, { player: 2, color: 1, cards: [c('pirate', 3, 1)], captain: 0 }, { player: 3, color: 2, cards: [c('pirate', 4, 2)], captain: 0 }, { player: 4, color: 3, cards: [c('pirate', 3, 3)], captain: 0 }] }, { id: 2, ship: c('merchant', 4), owner: 3, admiral: 0, sides: [] }];
  at.captured = [[], [c('merchant', 7)], [c('merchant', 6)], [c('merchant', 5)], [c('merchant', 3)]];
  View.opt.free = { x: 0, y: 0, w: innerWidth, h: innerHeight }; View.show(at); View.setMode('title'); const sv = store.get('save'); $('b-resume').hidden = !sv?.actions?.length; if (sv) $('b-resume').textContent = `Chơi tiếp ván dở ${sv.players} người${sv.teams ? ' theo đội' : ''}, mức ${LEVELS[sv.level]?.toLowerCase()}`; resize();
}
function overButtons() {
  const host = room && room.you === room.host;
  $('b-same').hidden = !!room; $('b-again').disabled = !!room && !host; $('b-home').textContent = room ? 'Rời phòng' : 'Đổi số người chơi';
  $('b-again').textContent = !room ? 'Chơi ván mới' : host ? 'Về phòng chờ, chơi tiếp' : 'Chờ chủ phòng mở ván mới';
}

/* ── rooms ── */
const ERRORS = {
  no_room: 'Không tìm thấy phòng này. Kiểm tra lại mã nhé.', room_gone: 'Phòng đã đóng.', room_full: 'Phòng đã đủ 6 người.', busy: 'Máy chủ đang đông, thử lại sau ít phút.',
  game_started: 'Ván đã bắt đầu nên chưa vào được. Chờ bạn bè chơi xong ván này nhé.', host_only: 'Chỉ chủ phòng làm được việc này.', need_players: 'Cần ít nhất 2 người, tính cả bot.', kicked: 'Chủ phòng đã mời bạn ra khỏi bàn.',
};
const TABLE_ERRORS = ['bad_move', 'not_your_turn', 'bad_param', 'not_started'];
function leaveOnline() { if (!room) return; const playing = room.started && !room.over; room = null; Net.leave(playing); $('b-chat').hidden = $('chat').hidden = true; }
function goOnline(note) {
  Net.open(); title('online'); const c = Net.fromUrl(); body.classList.toggle('invited', !!c);
  $('invited').textContent = note ?? (c ? `Bạn được mời vào phòng ${c}. Ghi tên rồi vào bàn thôi.` : 'Mở một phòng, gửi link cho bạn bè. Ghế trống có thể để bot ngồi.');
  $('code').value = c || ''; $('nick').value ||= Net.name(); linkState(); if (matchMedia('(hover:hover)').matches) $('nick').focus({ preventScroll: true });
}
function linkState(on = Net.live()) {
  $('link-state').textContent = on ? '' : 'Đang nối tới máy chủ. Lần đầu có thể mất khoảng một phút.'; $('b-create').disabled = $('b-join').disabled = !on;
  if (room && !on) toast('Mất kết nối, đang nối lại…', false);
}
const inviteUrl = () => `${location.origin}${location.pathname}?room=${room.code}`;
function chair(x, i, host) {
  if (!x) return `<li class="free"><span>Ghế trống</span>${host ? '<button class="link" data-do="addBot">Thêm bot</button>' : ''}</li>`;
  const pair = room.settings.teams ? `<svg class="team" viewBox="0 0 16 16">${SHAPES[i >> 1]}</svg>` : '', me = i === room.you, name = esc(x.name);
  const what = i === room.host ? 'Chủ phòng' : x.bot !== null ? 'Bot' : x.online ? 'Đã vào' : 'Mất kết nối';
  const levels = x.bot !== null && host ? `<select data-do="botLevel" data-seat="${i}" id="lv-${i}" aria-label="Độ khó của ${name}">${LEVELS.map((t, k) => `<option value="${k}" ${k === x.bot ? 'selected' : ''}>${t}</option>`).join('')}</select>` : '';
  const up = host && i > 0 && room.settings.teams ? `<button class="ico" data-do="swap" data-seat="${i}" aria-label="Đưa ${name} lên một ghế"><svg><use href="#i-up"/></svg></button>` : '';
  const out = host && !me ? `<button class="ico" data-do="kick" data-seat="${i}" aria-label="Bỏ ${name} khỏi bàn"><svg><use href="#i-close"/></svg></button>` : '';
  return `<li class="${x.online ? '' : 'away'}">${face(i, '', i)}<span><b>${pair}${name}${me ? ' (bạn)' : ''}</b><small>${what}</small></span>${levels}${up}${out}</li>`;
}
function paintLobby() {
  const host = room.you === room.host, n = room.seats.length; $('room-code').textContent = room.code; $('invite').value = inviteUrl();
  $('chairs').innerHTML = Array.from({ length: 6 }, (_, i) => chair(room.seats[i], i, host)).join('');
  for (const r of document.querySelectorAll('#p-timer input')) { r.checked = +r.value === room.settings.timer; r.disabled = !host; }
  for (const r of document.querySelectorAll('#p-pairs input')) { r.checked = !!+r.value === room.settings.teams; r.disabled = !host; }
  $('f-pairs').hidden = n < 6; $('b-go').hidden = !host; $('b-go').disabled = n < 2;
  $('lobby-note').textContent = n < 2 ? 'Gửi link cho bạn bè, hoặc thêm bot vào ghế trống.' : host ? '' : `Chờ ${room.seats[room.host].name} bắt đầu ván.`;
}
let read = 0, told = 0, bubbleT; const PHRASES = ['Chào cả bàn!', 'Nhanh tay lên nào', 'Thuyền đó là của tôi', 'Tha cho tôi lần này', 'Đánh hay quá', 'Ván nữa nhé'];
function paintChat() {
  const list = room.chat, last = list.at(-1), line = m => `${face(0, 's', m.seat % 6)}<span><b>${esc(m.name)}</b> ${esc(m.text)}</span>`;
  $('chat-list').innerHTML = list.map(m => `<li>${line(m)}</li>`).join(''); $('chat-list').scrollTop = 1e6; if (!$('chat').hidden) read = last?.id ?? read;
  if (last && last.id > read && last.id > told && last.seat !== room.you) { $('bubble').innerHTML = line(last); $('bubble').classList.add('on'); clearTimeout(bubbleT); bubbleT = setTimeout(() => $('bubble').classList.remove('on'), 4500); Sound.play('pick'); }
  told = last?.id ?? told; const n = list.filter(m => m.id > read && m.seat !== room.you).length; $('unread').hidden = !n; $('unread').textContent = n;
}
function paintPeople() {
  const box = $('people'); box.hidden = !room?.started; if (box.hidden) return; const host = room.you === room.host;
  box.lastElementChild.innerHTML = room.seats.map((x, i) => `<li>${face(0, 's', i)}<span>${esc(x.name)}${i === room.you ? ' (bạn)' : ''}</span><small>${x.out ? 'Đã ra, máy đi thay' : x.bot !== null ? 'Bot ' + LEVELS[x.bot].toLowerCase() : x.online ? '' : 'Mất kết nối'}</small>${host && i !== room.you && x.bot === null && !x.out ? `<button class="link" data-kick="${i}">Mời ra</button>` : ''}</li>`).join('');
}
Object.assign(Net.on, {
  link: linkState,
  room(m) {
    const first = !room, was = room?.started; room = m; if (first) read = told = m.chat.at(-1)?.id ?? 0; $('b-chat').hidden = false;
    if (!m.started) { if (first || was || body.dataset.screen !== 'lobby') title('lobby'); paintLobby(); }
    else if (s && game?.online) { names = s.hands.map((_, p) => p ? m.seats[(p + s.base) % s.players].name : 'Bạn'); paintSeats(); overButtons(); paintPeople(); }
    paintChat();
  },
  sync: sitDown,
  step(m) { if (!game?.online) return; steps.push(m); stepped?.(); stepped = null; },
  error(code) { if (game?.online && TABLE_ERRORS.includes(code)) { toast('Nước đi không được nhận, bàn vừa được tải lại.'); return Net.send('sync'); } toast(ERRORS[code] ?? 'Có lỗi nhỏ, thử lại nhé.'); if (!room) goOnline(); },
  gone(why) { room = null; $('b-chat').hidden = $('chat').hidden = true; goOnline(); toast(ERRORS[why] ?? 'Bạn đã rời phòng.'); },
  replaced() { room = null; $('chat').hidden = true; goOnline('Ghế của bạn vừa được mở ở một tab hoặc máy khác.'); $('link-state').innerHTML = '<button class="main" id="b-here">Chơi tiếp ở đây</button>'; $('b-here').onclick = Net.takeBack; },
});
let opener; function open(id, on) { $(id).hidden = !on; if (on) { opener = document.activeElement; $(id).querySelector('button,input')?.focus({ preventScroll: true }); } else opener?.focus?.({ preventScroll: true }); }
function resize() {
  if (!View.ready) return; // the window changed size while the page was still loading
  const flat = innerHeight < 480 && innerWidth > innerHeight * 1.5, compact = !flat && (innerWidth < 900 || innerHeight > innerWidth); body.classList.toggle('compact', compact); body.classList.toggle('flat', flat); placeSeats(); seatEls.forEach(e => { e._size = null; }); tagEls.forEach(e => { e._size = null; }); const w = innerWidth, h = innerHeight;
  if (body.classList.contains('title')) View.opt.titleShift = compact ? [0, -h * .25] : [w * .235, h * .02]; else {
    if (s) paintHand(); dockH = $('dock').offsetHeight; freeSpace();
  }
  View.layout(); View.setMode && body.classList.contains('title') && View.setMode('title'); if (s) paintTags();
}
let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { resize(); if (s) paint(); }, 60); });

function applyPrefs() {
  Sound.set(prefs.sound); Object.assign(View.opt, { speed: prefs.fast ? 2 : 1, auto: prefs.auto, reduced: prefs.calm, quality: prefs.quality }); body.classList.toggle('calm', prefs.calm); if (prefs.quality !== 'auto') View.setQuality(prefs.quality === 'high' ? 0 : 3); else View.setQuality(View.perf.level);
  $('b-sound').setAttribute('aria-pressed', prefs.sound); $('b-sound').querySelector('use').setAttribute('href', prefs.sound ? '#i-sound' : '#i-mute'); $('b-speed').setAttribute('aria-pressed', prefs.fast); $('b-speed').firstChild.textContent = prefs.fast ? '2×' : '1×';
  $('s-sound').checked = prefs.sound; $('s-fast').checked = prefs.fast; $('s-auto').checked = prefs.auto; $('s-calm').checked = prefs.calm; $('s-quality').value = prefs.quality; store.set('prefs', { ...store.get('prefs'), ...prefs });
}
const toggle = k => () => { prefs[k] = !prefs[k]; applyPrefs(); };
$('b-sound').onclick = toggle('sound'); $('b-speed').onclick = toggle('fast'); $('s-sound').onchange = toggle('sound'); $('s-fast').onchange = toggle('fast'); $('s-auto').onchange = toggle('auto'); $('s-calm').onchange = toggle('calm'); $('s-quality').onchange = e => { prefs.quality = e.target.value; applyPrefs(); };
$('b-cam').onclick = () => View.resetCamera(); $('b-menu').onclick = () => { $('seed-row').hidden = !game || !!room; $('b-quit').hidden = !game; $('b-quit').textContent = room ? 'Rời bàn, máy đi thay' : 'Bỏ ván, về màn hình đầu'; paintPeople(); open('menu', true); }; $('b-chat').onclick = () => { const on = $('chat').hidden; $('chat').hidden = !on; $('b-chat').setAttribute('aria-expanded', on); if (on) { $('log').hidden = true; $('b-log').setAttribute('aria-expanded', false); $('bubble').classList.remove('on'); if (matchMedia('(hover:hover)').matches) $('say').focus({ preventScroll: true }); } if (room) paintChat(); };
$('phrases').innerHTML = PHRASES.map(t => `<button type="button">${t}</button>`).join(''); $('phrases').onclick = e => { if (e.target.tagName === 'BUTTON') Net.send('chat', { text: e.target.textContent }); };
$('f-chat').onsubmit = e => { e.preventDefault(); const t = $('say').value.trim(); if (t && Net.send('chat', { text: t })) $('say').value = ''; };
$('b-online').hidden = !Net.here; $('b-online').onclick = () => goOnline(); $('b-solo').onclick = () => { history.replaceState(null, '', location.pathname); title(); };
const nick = () => { const v = $('nick').value.trim(); if (!v) { $('nick').focus(); toast('Ghi tên của bạn trước đã.'); } return v; };
$('b-create').onclick = () => { const v = nick(); if (v) Net.create(v); };
$('f-room').onsubmit = e => { e.preventDefault(); const c = $('code').value.trim().toUpperCase(); if (!c) { if (document.activeElement === $('nick')) return $('b-create').click(); $('code').focus(); return toast('Nhập mã phòng gồm 5 ký tự.'); } const v = nick(); if (v) Net.join(c, v); };
$('b-invite').onclick = async () => {
  const url = inviteUrl(), done = () => { $('b-invite').textContent = 'Đã chép link'; setTimeout(() => { $('b-invite').textContent = 'Chép link mời'; }, 2000); };
  if (navigator.share && matchMedia('(pointer:coarse)').matches) try { return await navigator.share({ title: 'Đèn Bão', text: `Vào phòng ${room.code} chơi Đèn Bão nhé`, url }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); done(); } catch { $('invite').select(); if (document.execCommand('copy')) done(); }
};
$('chairs').onclick = e => { const b = e.target.closest('button[data-do]'); if (!b) return; const seat = +b.dataset.seat; if (b.dataset.do === 'addBot') Net.send('addBot', { level: prefs.level }); else if (b.dataset.do === 'swap') Net.send('swap', { seat, with: seat - 1 }); else Net.send('kick', { seat }); };
$('chairs').onchange = e => { if (e.target.dataset.do === 'botLevel') Net.send('botLevel', { seat: +e.target.dataset.seat, level: +e.target.value }); };
$('people').onclick = e => { if (e.target.dataset.kick) Net.send('kick', { seat: +e.target.dataset.kick }); };
$('b-go').onclick = () => Net.send('start'); $('b-away').onclick = () => { leaveOnline(); goOnline(); };
$('b-log').onclick = () => { const on = $('log').hidden; $('chat').hidden = true; $('b-chat').setAttribute('aria-expanded', false); $('log').hidden = !on; $('b-log').setAttribute('aria-expanded', on); };
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => { if (b.dataset.close === 'log') $('b-log').click(); else if (b.dataset.close === 'chat') $('b-chat').click(); else open(b.dataset.close, false); }; });
$('menu').onclick = e => { if (e.target === $('menu')) open('menu', false); };
$('b-copy').onclick = () => navigator.clipboard.writeText(String(game.seed)).then(() => { $('b-copy').textContent = 'Đã sao chép'; setTimeout(() => { $('b-copy').textContent = 'Sao chép'; }, 1500); }).catch(() => toast('Không sao chép được. Hãy ghi lại mã này.'));
$('b-start').onclick = () => play(parseInt($('seed').value.replace(/\D/g, ''), 10) || 0); $('b-learn').onclick = learn; $('b-resume').onclick = () => { const sv = store.get('save'); if (sv) resume(sv); };
$('b-again').onclick = () => { if (room) Net.send('restart'); else play(); }; $('b-same').onclick = () => { const g = game; loop(start({ seed: g.seed, players: g.players, level: g.level, teams: g.teams })); }; $('b-home').onclick = $('b-quit').onclick = () => { leaveOnline(); title(); }; $('lesson-skip').onclick = () => title(); $('lesson-next').onclick = () => play();
const radios = (box, key, items) => { $(box).innerHTML = items.map(([v, t]) => `<label><input type="radio" name="${key}" id="${key}-${v}" value="${v}" ${prefs[key] === v ? 'checked' : ''}><span>${t}</span></label>`).join(''); $(box).onchange = e => { prefs[key] = +e.target.value; applyPrefs(); }; };
radios('p-rivals', 'rivals', [1, 2, 3, 4, 5].map(n => [n, n < 4 ? n + 1 : `${n + 1}<small>mở rộng</small>`])); radios('p-teams', 'teams', [[0, 'Mỗi người tự chơi'], [1, 'Theo đội 3 × 2']]);
const sixSeats = () => { $('f-teams').hidden = prefs.rivals !== 5; }; $('p-rivals').addEventListener('change', sixSeats); sixSeats(); for (const [box, name, items] of [['p-timer', 'timer', [[0, 'Thong thả'], [30, '30 giây'], [45, '45 giây'], [60, '60 giây']]], ['p-pairs', 'pairs', [[0, 'Mỗi người tự chơi'], [1, 'Theo đội 3 × 2']]]]) { $(box).innerHTML = items.map(([v, t]) => `<label><input type="radio" name="${name}" id="${name}-${v}" value="${v}"><span>${t}</span></label>`).join(''); $(box).onchange = e => Net.send('settings', name === 'timer' ? { timer: +e.target.value } : { teams: e.target.value === '1' }); }
radios('p-level', 'level', LEVELS.map((t, i) => [i, t]));
$('rules').innerHTML = ['Đầu lượt, bạn thu mọi thương thuyền mà bạn đang dẫn đầu, và thuyền của bạn nếu chưa ai tấn công.', 'Sau đó làm đúng một việc: rút bài, thả thương thuyền, đánh tàu hải tặc, đặt thuyền trưởng hoặc đô đốc.', 'Mỗi người dùng một phe cho mỗi thương thuyền, không trùng phe người khác. Sức mạnh là tổng các tàu cùng phe.', 'Thuyền trưởng cần tàu cùng phe của bạn đã có ở đó. Đô đốc chỉ bảo vệ thuyền của bạn. Cả hai thắng mọi tàu thường; lá đặt sau cùng thắng.', 'Hòa thì thuyền ở lại trên biển đến khi có người vượt lên.', 'Hết chồng rút thì chỉ đánh hoặc bỏ một lá, không được bỏ thương thuyền. Ván kết thúc khi có người hết bài.', 'Điểm là vàng thu được trừ vàng trên thương thuyền còn trên tay.', 'Bàn 6 người theo đội: hai người ngồi cạnh nhau là một đội, xem được bài của nhau, dùng chung một phe ở mỗi trận và chung kho vàng. Người đi trước trong đội thu thuyền cho cả hai. Đô đốc bảo vệ được thuyền của đồng đội. Ván kết thúc khi cả hai người của một đội hết bài.'].map(t => `<li>${t}</li>`).join('');
addEventListener('pointerdown', Sound.wake, { capture: true }); addEventListener('keydown', Sound.wake, { capture: true });

/* ── boot ── */
async function boot(saved) {
  const bar = document.querySelector('#load b'), fail = t => { $('load').innerHTML = `<p>${t}</p>`; };
  if (!window.THREE) return fail('Không tải được thư viện 3D. Hãy kiểm tra mạng rồi tải lại trang.');
  bar.style.width = '15%'; await Promise.race([Promise.all(['800 40px "Alegreya Sans"', '500 17px "Alegreya Sans"', '600 40px "Grenze Gotisch Variable"'].map(f => document.fonts.load(f, 'Đèn Bão 8'))), new Promise(r => setTimeout(r, 2500))]).catch(() => {}); bar.style.width = '25%'; await new Promise(r => setTimeout(r, 30));
  try { Tex.dress(document.documentElement, Art.materials().woodCanvas); bar.style.width = '45%'; await new Promise(r => setTimeout(r, 30)); View.init($('sea')); } catch (e) { console.error(e); return fail('Trình duyệt này chưa bật WebGL nên không vẽ được cảnh 3D. Hãy thử trình duyệt khác.'); }
  View.hooks.frame = dt => { placeTags(dt); tickClock(); }; View.hooks.sound = (n, ...a) => Sound.play(n, ...a); View.hooks.coin = (p, n) => { shown[p]++; Sound.play('coin', n); for (const q of teamOf(p)) { const el = seatEls[q]?.querySelector('[data-n=gold]'); if (el) { el.textContent = goldOf(q); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } } };
  View.hooks.prize = (g, at, big) => { const d = document.createElement('b'); d.className = 'prize' + (big ? ' big' : ''); d.innerHTML = `<i>+${+g}</i>`; d.style.left = at.x + 'px'; d.style.top = at.y + 'px'; body.append(d); setTimeout(() => d.remove(), (big ? 1700 : 900) / View.opt.speed); };
  View.hooks.lost = () => toast('Trình duyệt vừa ngắt cảnh 3D. Tải lại trang để chơi tiếp, ván đã được lưu.');
  applyPrefs(); title(); View.opt.hold = true; await photograph(k => { bar.style.width = 45 + k * 55 + '%'; }); View.opt.hold = false; if (saved?.game?.actions && !saved.tut && !saved.game.online) resume(saved.game); else if (Net.fromUrl()) goOnline(Net.hasSeat(Net.fromUrl()) ? `Đang vào lại phòng ${Net.fromUrl()}…` : undefined); bar.style.width = '100%'; $('load').classList.add('done'); setTimeout(() => $('load').remove(), 600);
}
const hot = window.claude?.hot; hot?.snapshot?.(() => (game && s?.phase !== 'over' ? { game, tut: !!tut } : {}));
hot?.ready ? hot.ready(boot) : boot(hot?.data);
window.denBao = { get state() { return s; }, get level() { return game?.level; }, get waiting() { return canMove(); }, get botMs() { return lastBotMs; }, info: () => View.info() }; // read-only, for the play-through test
}
