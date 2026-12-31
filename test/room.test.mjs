// The room without sockets: a hand-turned clock and connections that write down what they are sent.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Lobby } from '../server/lobby.mjs';
import { AWAY_MS, HOST_MS } from '../server/room.mjs';

const { Engine: E, Bots } = globalThis;

class Page {
  constructor(lobby) { Object.assign(this, { lobby, open: true, got: [], room: null, game: null, seq: 0 }); }
  send(m) {
    m = JSON.parse(JSON.stringify(m));
    this.got.push(m);
    if (m.t === 'joined') this.token = m.token;
    if (m.t === 'room') this.room = m;
    if (m.t === 'step') { assert.equal(m.seq, this.seq + 1, 'a step was lost'); }
    if (m.t === 'step' || m.t === 'sync') { this.seq = m.seq; this.game = E.inflate(m.game); this.left = m.left; secrets(m.game); }
  }
  close() { this.open = false; }
  say(t, more = {}) { this.got.length = 0; this.lobby.message(this, { t, ...more }); return this.got.find(m => m.t === 'error')?.code ?? null; }
  drop() { this.open = false; this.lobby.close(this); }
}
// Seat 0 is always the reader. Nobody else's cards may be there, except a partner's.
function secrets(g) {
  g.hands.forEach((h, q) => { const may = g.phase === 'over' || E.same(g.teams, 0, q); assert.equal(Array.isArray(h), may, `hand of seat ${q}`); });
  assert.equal(typeof g.deck, 'number');
}
function table(people, { bots = 0, timer = 0, teams = false } = {}) {
  let t = 1_000_000; const lobby = new Lobby(() => t), pages = [];
  const tick = ms => { for (let left = ms; left > 0; left -= 200) { t += Math.min(200, left); lobby.tick(); } };
  const join = (code, name, token) => { const p = new Page(lobby); p.say(code ? 'join' : 'create', { code, name, token }); pages.push(p); return p; };
  const host = join(null, 'Chủ'), code = host.room.code; for (let i = 1; i < people; i++) join(code, `Khách ${i}`);
  for (let i = 0; i < bots; i++) assert.equal(host.say('addBot', { level: i % 3 }), null);
  assert.equal(host.say('settings', { timer, teams }), null);
  return { lobby, pages, host, code, tick, join, get room() { return lobby.rooms.get(code); } };
}
const myMove = p => Bots.pick(E.view({ ...p.game, turn: 0 }, 0), 1, Math.random);
function playOut({ pages, tick, room }, max = 4000) {
  for (let i = 0; i < max && room.game.phase !== 'over'; i++) {
    const p = pages.find(x => x.open && x.game?.turn === 0 && x.game.phase === 'act');
    if (p) assert.equal(p.say('act', { a: myMove(p) }), null); else tick(400);
    assert.ok(E.audit(room.game));
  }
  assert.equal(room.game.phase, 'over');
}

test('a room: code, names, up to six seats, host only', () => {
  const T = table(3); assert.match(T.code, /^[A-Z2-9]{5}$/); assert.deepEqual(T.host.room.seats.map(s => s.name), ['Chủ', 'Khách 1', 'Khách 2']);
  assert.equal(T.pages[1].say('start'), 'host_only'); assert.equal(T.pages[1].say('addBot'), 'host_only'); assert.equal(T.pages[1].say('settings', { timer: 30 }), 'host_only');
  for (let i = 0; i < 3; i++) assert.equal(T.host.say('addBot'), null); assert.equal(T.host.say('addBot'), 'room_full'); assert.equal(T.join(T.code, 'Trễ').got.find(m => m.t === 'error').code, 'room_full');
  const lone = table(1); assert.equal(lone.host.say('start'), 'need_players'); assert.equal(lone.join('XXXXX', 'A').got[0].code, 'no_room');
});
test('names are cleaned, and an empty one gets a number', () => {
  const T = table(1), a = T.join(T.code, '  <b>"Lan"</b>  & co  '), b = T.join(T.code, '   '); assert.equal(a.room.seats[1].name, 'bLan/b co'); assert.equal(b.room.seats[2].name, 'Khách 3');
});
test('the smallest room codes and names never let markup through', () => { const T = table(1); T.host.say('rename', { name: '<img src=x onerror=1>' }); assert.ok(!/[<>&"']/.test(T.host.room.seats[0].name)); });
test('whole games: only people, people with bots, six in pairs; nobody is sent a hidden card', () => {
  for (const [people, bots, teams] of [[2, 0], [3, 2], [6, 0], [4, 2, true], [6, 0, true], [1, 3]]) {
    const T = table(people, { bots, teams }); assert.equal(T.host.say('start'), null); T.tick(100); playOut(T);
    const totals = T.pages.map(p => JSON.stringify(E.scores(p.game).map(r => [r.members.map(m => (m + p.game.base) % (people + bots)).sort(), r.total]).sort()));
    assert.equal(new Set(totals).size, 1, 'every page counts the same result'); assert.ok(T.host.room.over);
  }
});
test('each page sees itself in seat 0, partners stay partners, and the rules read the same', () => {
  const T = table(6, { teams: true }); T.host.say('start');
  T.pages.forEach((p, i) => { const g = T.room.game; assert.deepEqual(p.game.hands[0], g.hands[i]); const m = E.mate(p.game.teams, 0); assert.deepEqual(p.game.hands[m], g.hands[i ^ 1]); assert.equal(p.game.turn, (g.turn - i + 6) % 6); });
});
test('only the player on turn may move, and only legally', () => {
  const T = table(3); T.host.say('start'); const on = T.pages.find(p => p.game.turn === 0), off = T.pages.find(p => p.game.turn !== 0), before = JSON.stringify(T.room.game);
  assert.equal(off.say('act', { a: { t: 'draw' } }), 'not_your_turn');
  for (const a of [null, {}, { t: 'fly' }, { t: 'merchant' }, { t: 'merchant', card: 999 }, { t: 'pirate', card: 30, battle: 5 }, { t: 'discard', card: on.game.hands[0][0] }, { t: 'merchant', card: off.game.hands[0][0] }, { t: 'constructor', card: 1 }]) assert.ok(['bad_param', 'bad_move'].includes(on.say('act', { a })), JSON.stringify(a));
  assert.equal(JSON.stringify(T.room.game), before); assert.equal(on.say('act', { a: { t: 'draw' } }), null);
});
test('a dropped player takes the same seat back and sees the present table', () => {
  const T = table(2, { bots: 1 }); T.host.say('start'); const p = T.pages[1], hand = p.game.hands[0].slice(); p.drop(); assert.equal(T.host.room.seats[1].online, false);
  const q = T.join(T.code, 'khác', p.token); assert.equal(q.room.you, 1); assert.equal(q.room.seats[1].name, 'Khách 1'); assert.deepEqual(q.game.hands[0].slice(0, hand.length), hand);
  assert.equal(T.join(T.code, 'người lạ').got.find(m => m.t === 'error').code, 'game_started');
  const twice = T.join(T.code, '', q.token); assert.ok(q.got.some(m => m.t === 'replaced')); assert.equal(q.open, false); assert.equal(twice.room.you, 1);
});
test('somebody away for 15 seconds is played for; an empty table waits', () => {
  const T = table(2); T.host.say('start'); while (T.room.game.turn !== 1) T.host.say('act', { a: { t: 'draw' } });
  const turns = T.room.game.turns; T.pages[1].drop(); T.tick(AWAY_MS - 2000); assert.equal(T.room.game.turns, turns); T.tick(6000); assert.equal(T.room.game.turns, turns + 1);
  T.host.say('act', { a: { t: 'draw' } }); const now = T.room.game.turns; T.host.drop(); T.tick(120_000); assert.equal(T.room.game.turns, now); assert.ok(T.room.asleep);
  const back = T.join(T.code, '', T.pages[1].token); assert.equal(back.game.turns, now);
});
test('the clock: when time is up the table moves for you', () => {
  const T = table(2, { timer: 20 }); T.host.say('start'); const turns = T.room.game.turns; assert.ok(T.host.left > 20_000 && T.host.left < 23_000); T.tick(18_000); assert.equal(T.room.game.turns, turns); T.tick(5000); assert.equal(T.room.game.turns, turns + 1);
  assert.ok(T.host.got.some(m => m.kind === 'act' && m.auto));
});
test('the host: kick, hand over when gone, back to the lobby for another game', () => {
  const T = table(3, { bots: 1 }); T.host.say('kick', { seat: 2 }); assert.equal(T.host.room.seats.length, 3); assert.ok(T.pages[2].got.some(m => m.t === 'kicked'));
  T.host.say('start'); assert.equal(T.host.say('restart'), 'host_only'); T.host.say('kick', { seat: 1 }); assert.equal(T.host.room.seats[1].out, true); assert.equal(T.join(T.code, '', T.pages[1].token).got.find(m => m.t === 'error').code, 'kicked');
  playOut({ pages: [T.host], tick: T.tick, room: T.room }); assert.equal(T.host.say('restart'), null); assert.equal(T.host.room.started, false); assert.deepEqual(T.host.room.seats.map(s => s.name), ['Chủ', 'Tư Lửa']);
  const U = table(3); U.host.drop(); U.tick(HOST_MS - 2000); assert.equal(U.pages[1].room.host, 0); U.tick(4000); assert.equal(U.pages[1].room.host, 1);
});
test('pairs need six seats and follow the seating', () => {
  const T = table(3, { bots: 2 }); T.host.say('settings', { teams: true }); assert.equal(T.host.room.settings.teams, false); T.host.say('addBot'); T.host.say('settings', { teams: true }); assert.equal(T.host.room.settings.teams, true);
  assert.equal(T.host.say('swap', { seat: 1, with: 5 }), null); assert.equal(T.host.room.seats[5].name, 'Khách 1'); assert.equal(T.host.room.host, 0); T.host.say('swap', { seat: 0, with: 3 }); assert.equal(T.host.room.host, 3); assert.equal(T.host.room.you, 3);
  T.host.say('kick', { seat: 0 }); assert.equal(T.host.room.settings.teams, false);
});
test('chat reaches everyone, trimmed; bad messages change nothing', () => {
  const T = table(2); T.pages[1].say('chat', { text: ' Chào \n cả nhà ' + 'x'.repeat(300) }); const line = T.host.room.chat.at(-1); assert.equal(line.seat, 1); assert.ok(line.text.startsWith('Chào') && line.text.length <= 160); assert.equal(T.pages[1].say('chat', { text: '  ' }), 'bad_param');
  for (const m of [null, 5, {}, { t: 'start', seat: {} }, { t: 'kick', seat: 'x' }, { t: 'act', a: { t: 'draw' } }]) T.lobby.message(T.pages[1], m); assert.equal(T.host.room.seats.length, 2);
});
