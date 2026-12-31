/* ───────────── VÁN CHƠI & GIAO DIỆN ───────────── */
{
const E = Engine, CARDS = E.CARDS, $ = id => document.getElementById(id), body = document.body;
const NAMES = ['Bạn', 'Tư Lửa', 'Bảy Sóng', 'Út Mắm', 'Ba Gió', 'Tám Lưới'], LEVELS = ['Dễ', 'Vừa', 'Khó'];
// Partnership games: each pair carries a shape, never a colour, so it can't be taken for a pirate faction
const SHAPES = ['<circle cx="8" cy="8" r="6"/>', '<path d="M8 1l7 7-7 7-7-7z"/>', '<path d="M8 1.500l7 12.500H1z"/>'];
const shape = p => s?.teams ? `<svg class="team" viewBox="0 0 16 16" aria-hidden="true">${SHAPES[p >> 1]}</svg>` : '';
const ours = p => p !== null && E.same(s.teams, p, 0);
// Which doll sits at each seat depends on nothing but the seat number, so names stay with their hats
const store = { get(k) { try { return JSON.parse(localStorage.getItem('denbao.' + k)); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('denbao.' + k) : localStorage.setItem('denbao.' + k, JSON.stringify(v)); } catch { /* private mode: play on without saving */ } } };
const prefs = { sound: true, fast: false, auto: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, quality: 'auto', rivals: 2, level: 1, teams: 0, ...store.get('prefs') };
let s = null, game = null, run = 0, sel = null, resolveMove = null, shown = [], tut = null, busyDrag = false, lastBotMs = [];

/* ── little drawings shared by cards, seats and tags ── */
const emblem = (c, cls = '') => { const f = FACTIONS[c]; return `<svg viewBox="0 0 32 32" class="${cls}"><path d="${f.fill}" fill="currentColor" fill-rule="evenodd" stroke="none"/></svg>`; };
const pics = {}; // key → data URL of a model portrait, filled at start
const cardKey = c => `${c.type}${c.value}${c.color}`;
const face = (p, cls = '') => `<img class="face ${cls}" src="${pics['face' + p] || ''}" alt="" draggable="false">`;
const art = card => `<img class="art" src="${pics[cardKey(card)] || ''}" alt="" draggable="false">`;
function photograph(progress) { // every card and every player, taken once
  const jobs = [...new Map(CARDS.map(c => [cardKey(c), c])).values()].map(c => [cardKey(c), [c.type, c.value, c.color], 220, 230]); for (let p = 0; p < NAMES.length; p++) jobs.push(['face' + p, ['face', p], 112, 112]);
  let n = 0; return new Promise(done => jobs.forEach(([k, kind, w, h]) => View.portrait(kind, w, h, url => { pics[k] = url; progress(++n / jobs.length); if (n === jobs.length) done(); })));
}
const faction = c => `phe ${FACTIONS[c].name}`, NM = p => NAMES[p];
const cardName = c => c.type === 'merchant' ? `thương thuyền ${c.value} vàng` : c.type === 'pirate' ? `tàu ${FACTIONS[c.color].name} ${c.value}` : c.type === 'captain' ? `thuyền trưởng ${FACTIONS[c.color].name}` : 'đô đốc';
const ofWhom = b => b.owner ? `của ${NM(b.owner)}` : 'của bạn';
const side = p => s.teams ? (ours(p) ? 'Đội bạn' : `Đội ${NM(p & ~1)}`) : NM(p);

/* ── seats ── */
function seatHTML(p) { return `${face(p)}<div><b>${shape(p)}${NM(p)}</b><span title="Lá trên tay"><svg class="n"><use href="#i-cards"/></svg><i data-n="hand"></i></span><span title="Vàng đã thu"><i class="coin"></i><i data-n="gold"></i></span></div>`; }
let seatEls = []; const goldOf = p => s.teams ? shown[p & ~1] : shown[p]; // partners share one treasure
function buildSeats() {
  seatEls = s.hands.map((_, p) => { const d = document.createElement('div'); d.className = 'seat'; d.innerHTML = seatHTML(p); return d; });
  $('me').replaceChildren(seatEls[0]); placeSeats();
}
function placeSeats() { if (!s) return; const c = body.classList.contains('compact'); const box = c ? $('rivals') : $('tags'); $('rivals').className = 'n' + (seatEls.length - 1); document.querySelectorAll('#rivals .seat,#tags .seat').forEach(x => x.remove()); seatEls.slice(1).forEach(x => { x.style.transform = ''; box.append(x); }); }
function paintSeats() {
  seatEls.forEach((d, p) => {
    d.classList.toggle('on', s.phase !== 'over' && s.turn === p); d.querySelector('[data-n=hand]').textContent = s.hands[p].length; d.querySelector('[data-n=gold]').textContent = goldOf(p);
    d.setAttribute('aria-label', `${NM(p)}: ${s.hands[p].length} lá trên tay, ${goldOf(p)} vàng${s.teams ? (ours(p) ? ' của đội bạn' : ' của cả đội') : ''}${s.turn === p ? ', đang tới lượt' : ''}`);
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
  const narrow = body.classList.contains('compact'), busy = !narrow, compact = true, card = sel !== null ? CARDS[sel] : null, mine = canMove(); if ((body.classList.toggle('busy', busy), body.classList.toggle('slim', s.battles.length > (narrow ? 1 : 3))) !== paintTags.was) { paintTags.was = body.classList.contains('slim'); tagEls.forEach(e => { e._size = null; }); }
  for (const [id, el] of tagEls) if (!s.battles.some(b => b.id === id)) { el.remove(); tagEls.delete(id); }
  for (const b of s.battles) {
    if (!View.battles.has(b.id)) continue;
    let el = tagEls.get(b.id); if (!el) { el = document.createElement('button'); el.className = 'tag'; el.dataset.battle = b.id; tagEls.set(b.id, el); $('tags').append(el); }
    const lead = E.leader(b).player, trump = b.admiral || b.sides.some(x => x.captain);
    const sides = b.sides.map(x => `<span class="side ${x.player === lead && !(b.admiral && E.leader(b).by === 'admiral') ? 'lead' : ''}" style="--c:${FACTIONS[x.color].hex}">${emblem(x.color)}${E.strength(x)}${x.captain ? '<svg viewBox="0 0 32 32"><use href="#i-hat"/></svg>' : ''}${[...new Set(x.by ?? [x.player])].map(q => face(q, 's')).join('')}<small>${side(x.player)}</small></span>`);
    if (b.admiral) sides.push(`<span class="side ${E.leader(b).by === 'admiral' ? 'lead' : ''}" style="--c:#3b5688"><svg viewBox="0 0 32 32"><use href="#i-star"/></svg>${face(b.owner, 's')}<small>Đô đốc</small></span>`);
    let [cls, text] = fate(b, compact), state = '';
    if (card && mine && card.type !== 'merchant') {
      if (E.blocked(b, 0, card)) state = 'no';
      else { state = 'yes'; const p = preview(b, card); [cls, text] = ours(p) ? ['me', s.teams ? 'Đội bạn dẫn' : 'Bạn dẫn'] : p === null ? ['', 'Thành hòa'] : ['bad', 'Vẫn thua']; }
    }
    const html = `<span class="head"><span class="gold">${CARDS[b.ship].value}</span><span class="own">${face(b.owner, 's')}<span>${ofWhom(b)}</span></span></span>${sides.length ? `<span class="sides">${sides.join('')}</span>` : ''}<span class="fate ${cls}">${text}</span>`;
    if (el._h !== html) { el._h = html; el.innerHTML = html; el._size = null; }
    el.classList.toggle('alone', !b.sides.length && !b.admiral); el.classList.toggle('yes', state === 'yes'); el.classList.toggle('no', state === 'no');
    el.setAttribute('aria-label', `Thương thuyền ${CARDS[b.ship].value} vàng ${ofWhom(b)}. ${b.sides.map(x => `${side(x.player)} ${faction(x.color)} sức mạnh ${E.strength(x)}${x.captain ? ', có thuyền trưởng' : ''}`).join('. ')}${b.admiral ? '. Có đô đốc' : ''}. ${text}.`);
  }
}
const vec = new THREE.Vector3();
function placeTags(dt) {
  if (!s || body.classList.contains('title')) return;
  const f = View.opt.free, list = [], compact = body.classList.contains('compact'), tight = compact || body.classList.contains('busy');
  if (!compact) View.seats.forEach((q, i) => { if (!i || !seatEls[i]) return; const el = seatEls[i]; el._size ??= [el.offsetWidth, el.offsetHeight]; const p = View.toScreen(vec.copy(q.at).setY(2.35)); const [w, h] = el._size, x = Math.max(8, Math.min(innerWidth - w - 8, p.x - w / 2)), y = Math.max(f.y - 6, Math.min(f.y + f.h - h, p.y - h / 2)); el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; list.push({ x: x + w / 2, y: y + h / 2, w, h, fixed: true }); });
  for (const [id, el] of tagEls) {
    const b = View.battles.get(id); if (!b) continue; el._size ??= [el.offsetWidth, el.offsetHeight]; const [w, h] = el._size;
    const p = View.toScreen(vec.copy(b.unit.g.position).setY(b.unit.geo.height * b.unit.hull.scale.x + .15)); let y = p.y;
    for (const fl of b.fleets.values()) for (const u of fl.ships) if (!u.busy) { const q = View.toScreen(vec.copy(u.g.position).setY(u.geo.height * u.hull.scale.x)); if (Math.abs(q.x - p.x) < w * .6 + 10) y = Math.min(y, q.y); }
    list.push({ el, x: p.x, y: Math.max(y, p.y - (compact ? 62 : 90)) - h / 2, w, h });
  }
  const pad = tight ? 4 : 8, keep = t => { if (t.fixed) return; t.x = Math.max(6 + t.w / 2, Math.min(innerWidth - 6 - t.w / 2, t.x)); t.y = Math.max(f.y - 2 + t.h / 2, Math.min(f.y + f.h - t.h / 2, t.y)); }; list.forEach(keep);
  for (let it = 0; it < 14; it++, list.forEach(keep)) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], ox = (a.w + b.w) / 2 + pad - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + pad - Math.abs(a.y - b.y); if (ox <= 0 || oy <= 0) continue;
    const ka = a.fixed ? 0 : b.fixed ? 1 : .5, kb = 1 - ka; if (a.fixed && b.fixed) continue;
    if (ox < oy) { const d = a.x < b.x ? -ox : ox; a.x += d * ka; b.x -= d * kb; } else { const d = a.y < b.y ? -oy : oy; a.y += d * ka; b.y -= d * kb; }
  }
  for (const t of list) if (t.el) {
    const x = t.x - t.w / 2, y = t.y - t.h / 2, q = t.el._at ??= [x, y], k = Math.min(1, dt * 14); q[0] += (x - q[0]) * k; q[1] += (y - q[1]) * k;
    t.el.style.transform = `translate(${Math.round(q[0])}px,${Math.round(q[1])}px)`;
  }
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
      el = document.createElement('button'); el.className = `card ${c.type}`; const f = FACTIONS[c.color];
      if (c.type !== 'merchant') el.style.setProperty('--c', f ? f.hex : '#3b5688');
      const no = c.type === 'merchant' ? `${c.value}<svg viewBox="0 0 32 32"><circle cx="16" cy="17" r="13" fill="#e9a52c" stroke="#6b3a0c" stroke-width="3"/><circle cx="16" cy="17" r="8" fill="none" stroke="#6b3a0c" stroke-width="1.500"/></svg>` : c.type === 'pirate' ? c.value + emblem(c.color) : c.type === 'captain' ? `<svg viewBox="0 0 32 32" style="width:22px;height:26px"><use href="#i-hat"/></svg>${emblem(c.color)}` : '<svg viewBox="0 0 32 32" style="width:24px;height:26px"><use href="#i-star"/></svg>';
      el.innerHTML = `<span class="no">${no}</span>${art(c)}<span class="nm">${c.type === 'merchant' ? c.value + ' vàng' : c.type === 'admiral' ? 'Đô đốc' : FACTIONS[c.color].name}</span><span class="x"></span>`;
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
  const n = new Map(); for (const id of s.hands[1].slice().sort((a, b) => sortKey(CARDS[a]) - sortKey(CARDS[b]))) { const c = CARDS[id], k = cardKey(c); n.set(k, { c, n: (n.get(k)?.n ?? 0) + 1 }); }
  box.innerHTML = `${face(1, 's')}<b>Bài của ${NM(1)}</b>` + [...n.values()].map(({ c, n }) => `<span class="mini ${c.type}" style="--c:${c.color >= 0 ? FACTIONS[c.color].hex : c.type === 'admiral' ? '#3b5688' : '#fff'}">${c.type === 'merchant' ? c.value + '<i class="coin"></i>' : c.type === 'pirate' ? c.value + emblem(c.color) : c.type === 'captain' ? `<svg viewBox="0 0 32 32"><use href="#i-hat"/></svg>${emblem(c.color)}` : '<svg viewBox="0 0 32 32"><use href="#i-star"/></svg>'}${n > 1 ? `<em>×${n}</em>` : ''}</span>`).join('') + (s.hands[1].length ? '' : '<span>đã hết</span>');
  box.setAttribute('aria-label', `Bài của ${NM(1)}: ${s.hands[1].map(id => cardName(CARDS[id])).join(', ') || 'đã hết'}`);
}
let dockH = 0; function paint(fresh) { if (!s) return; paintSeats(); paintMate(); paintHand(fresh); paintStatus(); paintTargets(); paintTags(); const h = $('dock').offsetHeight; if (Math.abs(h - dockH) > 6 && !press?.ghost) { dockH = h; freeSpace(); View.fit(); } }
function freeSpace() { const compact = body.classList.contains('compact'), top = compact ? (seatEls.length > 1 ? $('rivals').getBoundingClientRect().bottom : 100) + 4 : body.classList.contains('flat') ? 12 : 62; View.opt.free = { x: 4, y: top, w: innerWidth - 8, h: Math.max(120, Math.min($('dock').getBoundingClientRect().top - 2, innerHeight - 90) - top) }; }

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
const save = () => { if (game && !tut) store.set('save', s.phase === 'over' ? null : game); };
function start(cfg, actions = []) {
  run++; tut = null; resolveMove = null; sel = null; const seed = cfg.seed; s = E.create({ seed, players: cfg.players, teams: !!cfg.teams, first: cfg.first ?? null, order: cfg.order });
  game = { seed, players: cfg.players, level: cfg.level, teams: !!cfg.teams, actions: [] }; $('log-list').replaceChildren();
  const caught = () => { const caps = E.begin(s); for (const c of caps) log(s.turn, `${side(s.turn)} thu thuyền ${c.gold} vàng`, true); };
  for (const a of actions) { do caught(); while (s.phase === 'begin'); log(s.turn, describe(s.turn, a, s.battles)); E.act(s, a); game.actions.push(a); }
  shown = s.captured.map(E.gold); document.querySelectorAll('.prize').forEach(x => x.remove()); for (const el of tagEls.values()) el.remove(); tagEls.clear(); for (const el of cardEls.values()) el.remove(); cardEls.clear();
  body.classList.remove('title'); $('over').hidden = $('menu').hidden = true; $('lesson').hidden = true; $('seed-out').textContent = seed;
  View.opt.free = { x: 0, y: 0, w: innerWidth, h: innerHeight }; resize(); buildSeats(); View.show(s); paint(true); resize(); View.setMode('play'); save();
  return run;
}
const later = (ms, r) => View.wait(ms).then(() => { if (r !== run) return new Promise(() => {}); });
async function loop(r) {
  const rand = E.rng(game.seed ^ (s.turns * 7919 + 13));
  while (s.phase !== 'over') {
    const t0 = performance.now(), caps = E.begin(s), p = s.turn, me = p === 0, bot = !me;
    View.setActive(p); View.setPiles(s.deck.length, s.discard.length);
    if (me) Sound.play('turn'); paint();
    if (caps.length) {
      const sum = caps.reduce((t, c) => t + c.gold, 0); for (const c of caps) log(p, `${side(p)} thu thuyền ${c.gold} vàng`, true); $('status').textContent = me ? `${side(0)} thu ${sum} vàng!` : `${side(p)} thu ${sum} vàng`;
      await View.capture(caps, p, me ? 1900 : 640, me); if (r !== run) return; shown[p] = E.gold(s.captured[p]); paintSeats();
    }
    if (s.phase === 'begin') { await later(150, r); continue; } // a partner without cards sits out
    let a; const before = s.battles.slice();
    if (me) { View.focus(null); if (tut) tut.next(); a = await new Promise(done => { resolveMove = done; paint(); }); if (r !== run) return; }
    else { const t = performance.now(); a = tut ? tut.bot() : Bots.pick(E.view(s, p), game.level, rand); await later(Math.max(20, (caps.length ? 40 : 430) - (performance.now() - t)), r); }
    log(p, describe(p, a, before)); const handEl = me && a.t !== 'draw'; E.act(s, a); game.actions.push(a); save(); if (handEl) Sound.play('card'); paint(me && a.t === 'draw');
    await showMove(p, a, bot ? 520 : 640, bot); if (r !== run) return; paint();
    if (bot) { await later(caps.length ? 20 : 170, r); lastBotMs.push(Math.round(performance.now() - t0)); View.focus(null); }
  }
  finish(r);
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
  const rows = E.scores(s).sort((x, y) => y.total - x.total || x.player - y.player), who = x => x.members.map(NM).join(' và '), top = Math.max(1, ...rows.map(x => x.won)), win = rows.filter(x => x.winner), mine = rows.find(x => !x.player);
  $('over-h').textContent = mine.winner ? (win.length > 1 ? 'Đồng hạng nhất' : s.teams ? 'Đội bạn thắng' : 'Bạn thắng') : `${side(win[0].player)} thắng`;
  $('over-p').textContent = mine.winner ? (win.length > 1 ? `${side(0)} và ${win.filter(x => x.player).map(x => side(x.player)).join(', ')} cùng có ${mine.total} điểm.` : `Hơn ${s.teams ? 'đội' : 'người'} thứ hai ${mine.total - rows[1].total} điểm.`) : `${side(0)} kém ${rows[0].total - mine.total} điểm${mine.lost ? `, và mất ${mine.lost} vì thương thuyền còn trên tay` : ''}.`;
  $('scores').innerHTML = rows.map(x => `<li class="${x.winner ? 'win' : ''}"><div class="faces">${x.members.map(p => face(p)).join('')}</div><div class="d"><b>${who(x)}</b><span>+${x.won} từ ${x.ships} thuyền</span><span class="minus">−${x.lost} trên tay</span></div><span class="t">${x.total < 0 ? '−' + -x.total : x.total}</span><div class="meter"><i class="won" style="width:${Math.max(0, x.won - x.lost) / top * 100}%"></i><i class="lost" style="width:${Math.min(100, x.lost / top * 100)}%"></i></div></li>`).join('');
  open('over', true); Sound.play(mine.winner ? 'win' : 'lose'); View.setActive(win[0].player);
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
function title() {
  run++; tut = null; resolveMove = null; sel = null; s = null; game = null; body.classList.add('title'); $('over').hidden = $('menu').hidden = $('lesson').hidden = $('log').hidden = true; $('b-log').setAttribute('aria-expanded', false);
  // the picture behind the title: one rich ship, four factions closing in
  const at = E.create({ seed: 5, players: 5 }), c = (t, v, k) => CARDS.find(x => x.type === t && (v == null || x.value === v) && (k == null || x.color === k)).id;
  at.battles = [{ id: 1, ship: c('merchant', 8), owner: 0, admiral: 0, sides: [{ player: 1, color: 0, cards: [c('pirate', 4, 0), c('captain', null, 0)], captain: 1 }, { player: 2, color: 1, cards: [c('pirate', 3, 1)], captain: 0 }, { player: 3, color: 2, cards: [c('pirate', 4, 2)], captain: 0 }, { player: 4, color: 3, cards: [c('pirate', 3, 3)], captain: 0 }] }, { id: 2, ship: c('merchant', 4), owner: 3, admiral: 0, sides: [] }];
  at.captured = [[], [c('merchant', 7)], [c('merchant', 6)], [c('merchant', 5)], [c('merchant', 3)]];
  View.opt.free = { x: 0, y: 0, w: innerWidth, h: innerHeight }; View.show(at); View.setMode('title'); const sv = store.get('save'); $('b-resume').hidden = !sv?.actions?.length; if (sv) $('b-resume').textContent = `Chơi tiếp ván dở ${sv.players} người${sv.teams ? ' theo đội' : ''}, mức ${LEVELS[sv.level]?.toLowerCase()}`; resize();
}
let opener; function open(id, on) { $(id).hidden = !on; if (on) { opener = document.activeElement; $(id).querySelector('button,input')?.focus({ preventScroll: true }); } else opener?.focus?.({ preventScroll: true }); }
function resize() {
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
$('b-cam').onclick = () => View.resetCamera(); $('b-menu').onclick = () => { $('seed-row').hidden = $('b-quit').hidden = !game; open('menu', true); }; $('b-log').onclick = () => { const on = $('log').hidden; $('log').hidden = !on; $('b-log').setAttribute('aria-expanded', on); };
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => { if (b.dataset.close === 'log') $('b-log').click(); else open(b.dataset.close, false); }; });
$('menu').onclick = e => { if (e.target === $('menu')) open('menu', false); };
$('b-copy').onclick = () => navigator.clipboard.writeText(String(game.seed)).then(() => { $('b-copy').textContent = 'Đã sao chép'; setTimeout(() => { $('b-copy').textContent = 'Sao chép'; }, 1500); }).catch(() => toast('Không sao chép được. Hãy ghi lại mã này.'));
$('b-start').onclick = () => play(parseInt($('seed').value.replace(/\D/g, ''), 10) || 0); $('b-learn').onclick = learn; $('b-resume').onclick = () => { const sv = store.get('save'); if (sv) resume(sv); };
$('b-again').onclick = () => play(); $('b-same').onclick = () => { const g = game; loop(start({ seed: g.seed, players: g.players, level: g.level, teams: g.teams })); }; $('b-home').onclick = $('b-quit').onclick = title; $('lesson-skip').onclick = title; $('lesson-next').onclick = () => play();
const radios = (box, key, items) => { $(box).innerHTML = items.map(([v, t]) => `<label><input type="radio" name="${key}" id="${key}-${v}" value="${v}" ${prefs[key] === v ? 'checked' : ''}><span>${t}</span></label>`).join(''); $(box).onchange = e => { prefs[key] = +e.target.value; applyPrefs(); }; };
radios('p-rivals', 'rivals', [1, 2, 3, 4, 5].map(n => [n, n < 4 ? n + 1 : `${n + 1}<small>mở rộng</small>`])); radios('p-teams', 'teams', [[0, 'Mỗi người tự chơi'], [1, 'Theo đội 3 × 2']]);
const sixSeats = () => { $('f-teams').hidden = prefs.rivals !== 5; }; $('p-rivals').addEventListener('change', sixSeats); sixSeats(); radios('p-level', 'level', LEVELS.map((t, i) => [i, t]));
$('rules').innerHTML = ['Đầu lượt, bạn thu mọi thương thuyền mà bạn đang dẫn đầu, và thuyền của bạn nếu chưa ai tấn công.', 'Sau đó làm đúng một việc: rút bài, thả thương thuyền, đánh tàu hải tặc, đặt thuyền trưởng hoặc đô đốc.', 'Mỗi người dùng một phe cho mỗi thương thuyền, không trùng phe người khác. Sức mạnh là tổng các tàu cùng phe.', 'Thuyền trưởng cần tàu cùng phe của bạn đã có ở đó. Đô đốc chỉ bảo vệ thuyền của bạn. Cả hai thắng mọi tàu thường; lá đặt sau cùng thắng.', 'Hòa thì thuyền ở lại trên biển đến khi có người vượt lên.', 'Hết chồng rút thì chỉ đánh hoặc bỏ một lá, không được bỏ thương thuyền. Ván kết thúc khi có người hết bài.', 'Điểm là vàng thu được trừ vàng trên thương thuyền còn trên tay.', 'Bàn 6 người theo đội: hai người ngồi cạnh nhau là một đội, xem được bài của nhau, dùng chung một phe ở mỗi trận và chung kho vàng. Người đi trước trong đội thu thuyền cho cả hai. Đô đốc bảo vệ được thuyền của đồng đội. Ván kết thúc khi cả hai người của một đội hết bài.'].map(t => `<li>${t}</li>`).join('');
addEventListener('pointerdown', Sound.wake, { capture: true }); addEventListener('keydown', Sound.wake, { capture: true });

/* ── boot ── */
async function boot(saved) {
  const bar = document.querySelector('#load b'), fail = t => { $('load').innerHTML = `<p>${t}</p>`; };
  if (!window.THREE) return fail('Không tải được thư viện 3D. Hãy kiểm tra mạng rồi tải lại trang.');
  bar.style.width = '15%'; await Promise.race([Promise.all(['800 40px "Alegreya Sans"', '500 17px "Alegreya Sans"', '600 40px "Grenze Gotisch Variable"'].map(f => document.fonts.load(f, 'Đèn Bão 8'))), new Promise(r => setTimeout(r, 2500))]).catch(() => {}); bar.style.width = '25%'; await new Promise(r => setTimeout(r, 30));
  try { Tex.dress(document.documentElement, Art.materials().woodCanvas); bar.style.width = '45%'; await new Promise(r => setTimeout(r, 30)); View.init($('sea')); } catch (e) { console.error(e); return fail('Trình duyệt này chưa bật WebGL nên không vẽ được cảnh 3D. Hãy thử trình duyệt khác.'); }
  View.hooks.frame = placeTags; View.hooks.sound = (n, ...a) => Sound.play(n, ...a); View.hooks.coin = (p, n) => { shown[p]++; Sound.play('coin', n); for (const q of s.teams ? [p, p + 1] : [p]) { const el = seatEls[q]?.querySelector('[data-n=gold]'); if (el) { el.textContent = goldOf(q); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } } };
  View.hooks.prize = (g, at, big) => { const d = document.createElement('b'); d.className = 'prize' + (big ? ' big' : ''); d.textContent = '+' + g; d.style.left = at.x + 'px'; d.style.top = at.y + 'px'; body.append(d); setTimeout(() => d.remove(), (big ? 1700 : 900) / View.opt.speed); };
  View.hooks.lost = () => toast('Trình duyệt vừa ngắt cảnh 3D. Tải lại trang để chơi tiếp, ván đã được lưu.');
  applyPrefs(); title(); View.opt.hold = true; await photograph(k => { bar.style.width = 45 + k * 55 + '%'; }); View.opt.hold = false; if (saved?.game?.actions && !saved.tut) resume(saved.game); bar.style.width = '100%'; $('load').classList.add('done'); setTimeout(() => $('load').remove(), 600);
}
const hot = window.claude?.hot; hot?.snapshot?.(() => (game && s?.phase !== 'over' ? { game, tut: !!tut } : {}));
hot?.ready ? hot.ready(boot) : boot(hot?.data);
window.denBao = { get state() { return s; }, get level() { return game?.level; }, get waiting() { return canMove(); }, get botMs() { return lastBotMs; }, info: () => View.info() }; // read-only, for the play-through test
}
