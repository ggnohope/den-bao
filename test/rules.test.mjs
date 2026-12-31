import fs from 'node:fs'; import vm from 'node:vm'; import test from 'node:test'; import assert from 'node:assert/strict';
import { Engine as E, Bots, play } from './load.mjs';
const C = E.CARDS, find = (type, value, color, skip = 0) => C.filter(c => c.type === type && (value == null || c.value === value) && (color == null || c.color === color))[skip].id;
const M = (g, k) => find('merchant', g, null, k), P = (c, v, k) => find('pirate', v, c, k), CAP = c => find('captain', null, c), ADM = E.ADMIRAL;

// Build a position: given hands first, every other card goes to the deck (or the discard pile when deck:false)
function setup(hands, { deck = true, first = 0, need = [], teams = false } = {}) {
  const s = E.create({ seed: 1, players: hands.length, first, teams });
  const used = new Set(hands.flat());
  const rest = C.map(c => c.id).filter(id => !used.has(id) && !need.includes(id));
  s.hands = hands.map(h => h.slice()); s.deck = deck ? [...need, ...rest] : []; s.discard = deck ? [] : [...need, ...rest];
  assert.ok(E.audit(s)); return s;
}
const turn = (s, a) => { const caps = E.begin(s); if (a) { const b = a.on; E.act(s, b ? { t: a.t, card: a.card, battle: b === true ? s.battles[0].id : b } : a); assert.ok(E.audit(s)); } return caps; };
const draw = { t: 'draw' };

test('every script in the built page parses', () => {
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8'), scripts = [...html.matchAll(/<script id="(\w+)">([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length >= 7); for (const [, id, code] of scripts) new vm.Script(code, { filename: id });
});
test('deck: 78 cards, 25 merchants worth 100 gold, 48 pirates, 4 captains, 1 admiral', () => {
  assert.equal(C.length, 78);
  const m = C.filter(c => c.type === 'merchant');
  assert.equal(m.length, 25); assert.equal(m.reduce((t, c) => t + c.value, 0), 100);
  const count = g => m.filter(c => c.value === g).length;
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8].map(count), [5, 6, 5, 5, 2, 1, 1]);
  for (let k = 0; k < 4; k++) assert.deepEqual([1, 2, 3, 4].map(v => C.filter(c => c.type === 'pirate' && c.color === k && c.value === v).length), [2, 4, 4, 2]);
  assert.equal(C.filter(c => c.type === 'captain').length, 4); assert.equal(C.filter(c => c.type === 'admiral').length, 1);
});
test('deal: 6 cards each, same seed gives the same deal', () => {
  for (let n = 2; n <= 6; n++) { const s = E.create({ seed: 9, players: n }); assert.ok(s.hands.every(h => h.length === 6)); assert.equal(s.deck.length, 78 - 6 * n); assert.deepEqual(s, E.create({ seed: 9, players: n })); }
  assert.notDeepEqual(E.create({ seed: 1, players: 3 }).deck, E.create({ seed: 2, players: 3 }).deck);
});
test('an unopposed merchant ship is captured by its owner next turn', () => {
  const s = setup([[M(5), M(2)], [P(0, 1)]]);
  turn(s, { t: 'merchant', card: M(5) }); assert.equal(turn(s, draw).length, 0);
  const caps = turn(s, draw); assert.equal(caps.length, 1); assert.equal(caps[0].gold, 5); assert.deepEqual(s.captured[0], [M(5)]);
});
test('the strongest attacker captures at the start of their turn, and battle cards are discarded', () => {
  const s = setup([[M(5)], [P(0, 2)], [P(1, 3)]]);
  turn(s, { t: 'merchant', card: M(5) }); turn(s, { t: 'pirate', card: P(0, 2), on: true }); turn(s, { t: 'pirate', card: P(1, 3), on: true });
  assert.equal(turn(s, draw).length, 0); assert.equal(turn(s, draw).length, 0);
  assert.equal(turn(s)[0].player, 2); assert.deepEqual(s.captured[2], [M(5)]);
  assert.ok([P(0, 2), P(1, 3)].every(id => s.discard.includes(id)));
});
test('tie: the ship stays until someone pulls ahead', () => {
  const s = setup([[M(4), M(2)], [P(0, 3), P(0, 1)], [P(1, 3)]]);
  turn(s, { t: 'merchant', card: M(4) }); turn(s, { t: 'pirate', card: P(0, 3), on: true }); turn(s, { t: 'pirate', card: P(1, 3), on: true });
  assert.equal(E.leader(s.battles[0]).player, null);
  for (let i = 0; i < 3; i++) assert.equal(turn(s, draw).length, 0);
  turn(s, draw); assert.equal(turn(s, { t: 'pirate', card: P(0, 1), on: true }).length, 0);
  assert.equal(E.leader(s.battles[0]).player, 1); turn(s, draw); turn(s, draw); assert.equal(turn(s)[0].player, 1);
});
test('a weaker third side does not break a tie, a stronger one takes the lead', () => {
  const s = setup([[M(4)], [P(0, 2)], [P(1, 2)], [P(2, 1), P(2, 2)]]);
  turn(s, { t: 'merchant', card: M(4) }); turn(s, { t: 'pirate', card: P(0, 2), on: true }); turn(s, { t: 'pirate', card: P(1, 2), on: true }); turn(s, { t: 'pirate', card: P(2, 1), on: true });
  assert.equal(E.leader(s.battles[0]).player, null);
  turn(s, draw); turn(s, draw); turn(s, draw); turn(s, { t: 'pirate', card: P(2, 2), on: true }); assert.equal(E.leader(s.battles[0]).player, 3);
});
test('one color per player, and no shared colors', () => {
  const s = setup([[M(4), P(0, 3)], [P(0, 2), P(1, 4)], [P(0, 4), P(1, 1)]]);
  turn(s, { t: 'merchant', card: M(4) }); turn(s, { t: 'pirate', card: P(0, 2), on: true });
  const b = s.battles[0];
  assert.equal(E.blocked(b, 1, C[P(1, 4)]).why, 'otherColor'); assert.equal(E.blocked(b, 2, C[P(0, 4)]).why, 'colorTaken'); assert.equal(E.blocked(b, 2, C[P(1, 1)]), null);
  E.begin(s); assert.throws(() => E.act(s, { t: 'pirate', card: P(0, 4), battle: b.id }));
});
test('all 4 colors used: a fifth player cannot join, but can still play elsewhere', () => {
  const s = setup([[M(8), M(2)], [P(0, 1)], [P(1, 2)], [P(2, 3)], [P(3, 4)]]);
  turn(s, { t: 'merchant', card: M(8) }); [0, 1, 2, 3].forEach(k => turn(s, { t: 'pirate', card: P(k, k + 1), on: true }));
  for (let k = 0; k < 4; k++) assert.equal(E.blocked(s.battles[0], 0, C[P(k, 4, 1)]).why, 'colorTaken');
  E.begin(s); assert.deepEqual(E.legal(s).map(a => a.t), ['draw', 'merchant']);
});
test('captain needs your own ship of the same color, and beats any strength', () => {
  const s = setup([[M(6)], [P(0, 1), CAP(0), CAP(1)], [P(1, 4), P(1, 4, 1), CAP(2)]]);
  turn(s, { t: 'merchant', card: M(6) });
  assert.equal(E.blocked(s.battles[0], 1, C[CAP(0)]).why, 'captainNeedsShip');
  turn(s, { t: 'pirate', card: P(0, 1), on: true }); turn(s, { t: 'pirate', card: P(1, 4), on: true });
  assert.equal(E.blocked(s.battles[0], 1, C[CAP(1)]).why, 'captainColor');
  turn(s, draw); turn(s, { t: 'captain', card: CAP(0), on: true }); assert.equal(E.leader(s.battles[0]).player, 1);
  turn(s, { t: 'pirate', card: P(1, 4, 1), on: true }); assert.equal(E.leader(s.battles[0]).player, 1);
  turn(s, draw); assert.equal(turn(s)[0].player, 1);
});
test('captain vs captain: the last one played wins', () => {
  const s = setup([[M(6)], [P(0, 4), CAP(0)], [P(1, 4), CAP(1)]]);
  turn(s, { t: 'merchant', card: M(6) }); turn(s, { t: 'pirate', card: P(0, 4), on: true }); turn(s, { t: 'pirate', card: P(1, 4), on: true });
  turn(s, draw); turn(s, { t: 'captain', card: CAP(0), on: true }); turn(s, { t: 'captain', card: CAP(1), on: true });
  assert.deepEqual(E.leader(s.battles[0]), { player: 2, by: 'captain' });
});
test('captain vs admiral: the last one played wins, both ways round', () => {
  let s = setup([[M(7), ADM], [P(0, 2), CAP(0)]]);
  turn(s, { t: 'merchant', card: M(7) }); turn(s, { t: 'pirate', card: P(0, 2), on: true }); turn(s, { t: 'admiral', card: ADM, on: true });
  assert.deepEqual(E.leader(s.battles[0]), { player: 0, by: 'admiral' });
  turn(s, { t: 'captain', card: CAP(0), on: true }); assert.equal(E.leader(s.battles[0]).player, 1);
  turn(s, draw); assert.equal(turn(s)[0].player, 1); assert.ok(s.discard.includes(ADM) && s.discard.includes(CAP(0)));
  s = setup([[M(7), M(2), ADM], [P(0, 2), CAP(0)], []]); s.hands[2] = [s.deck.pop()];
  turn(s, { t: 'merchant', card: M(7) }); turn(s, { t: 'pirate', card: P(0, 2), on: true }); turn(s, draw); turn(s, { t: 'merchant', card: M(2) });
  // player 1 already leads and captures, so replay with a tie to keep the ship in place
  s = setup([[M(7), ADM], [P(0, 2), CAP(0)], [P(1, 2)]]);
  turn(s, { t: 'merchant', card: M(7) }); turn(s, { t: 'pirate', card: P(0, 2), on: true }); turn(s, { t: 'pirate', card: P(1, 2), on: true });
  turn(s, draw); turn(s, { t: 'captain', card: CAP(0), on: true }); turn(s, draw); turn(s, { t: 'admiral', card: ADM, on: true });
  assert.deepEqual(E.leader(s.battles[0]), { player: 0, by: 'admiral' });
});
test('admiral: own ship only, no pirate ship needed', () => {
  const s = setup([[M(3), ADM], [ADM === 0 ? 1 : P(0, 1)]]);
  turn(s, { t: 'merchant', card: M(3) }); assert.equal(E.blocked(s.battles[0], 1, C[ADM]).why, 'admiralOwnOnly'); assert.equal(E.blocked(s.battles[0], 0, C[ADM]), null);
});
test('defending your own ship with pirate ships', () => {
  const s = setup([[M(5), P(1, 3), P(1, 2)], [P(0, 2), P(0, 2, 1)]]);
  turn(s, { t: 'merchant', card: M(5) }); turn(s, { t: 'pirate', card: P(0, 2), on: true }); turn(s, { t: 'pirate', card: P(1, 3), on: true });
  assert.equal(E.leader(s.battles[0]).player, 0); turn(s, { t: 'pirate', card: P(0, 2, 1), on: true }); assert.equal(E.leader(s.battles[0]).player, 1);
  turn(s, { t: 'pirate', card: P(1, 2), on: true }); assert.equal(E.leader(s.battles[0]).player, 0); assert.equal(turn(s, draw).length, 0); assert.equal(turn(s)[0].player, 0);
});
test('empty draw pile: play or discard only, merchant ships cannot be discarded', () => {
  const s = setup([[M(3), P(0, 1), CAP(2)], [M(2), M(4)]], { deck: false });
  E.begin(s); const kinds = E.legal(s).map(a => a.t + a.card);
  assert.deepEqual(kinds.sort(), ['merchant' + M(3), 'discard' + P(0, 1), 'discard' + CAP(2)].sort());
  assert.throws(() => E.act(s, { t: 'discard', card: M(3) })); assert.throws(() => E.act(s, { t: 'draw' }));
  const t = setup([[P(0, 1), P(0, 2)], [M(2)]]); E.begin(t); assert.throws(() => E.act(t, { t: 'discard', card: P(0, 1) }));
});
test('game end: draw pile empty and any hand empty; uncaptured ships score nothing', () => {
  const s = setup([[P(0, 1)], [M(4), M(3)]], { deck: false });
  turn(s, { t: 'discard', card: P(0, 1) }); assert.equal(s.phase, 'over');
  assert.deepEqual(E.scores(s).map(r => r.total), [0, -7]);
  const t = setup([[M(8)], [M(4), M(3)]], { deck: false }); turn(t, { t: 'merchant', card: M(8) });
  assert.equal(t.phase, 'over'); assert.ok(t.discard.includes(M(8))); assert.equal(E.scores(t)[0].total, 0);
});
test('empty hand with cards left in the pile: the only move is to draw', () => {
  const s = setup([[M(2)], [P(0, 1), P(0, 2)]]);
  turn(s, { t: 'merchant', card: M(2) }); assert.equal(s.phase, 'begin'); turn(s, draw); E.begin(s); assert.deepEqual(E.legal(s), [draw]);
});
test('empty hand when someone else draws the last card: the game ends, nobody is stuck', () => {
  const s = setup([[M(2)], [P(0, 1), P(0, 2)]]); s.discard = s.deck.splice(1);
  turn(s, { t: 'merchant', card: M(2) }); turn(s, draw); assert.equal(s.phase, 'over');
});
test('score = gold captured − gold on merchant ships in hand; ties share the win', () => {
  const s = setup([[P(0, 1)], [M(3)]], { deck: false }); s.discard = s.discard.filter(id => id !== M(5) && id !== M(8)); s.captured = [[M(5)], [M(8)]];
  assert.deepEqual(E.scores(s).map(r => [r.won, r.lost, r.total, r.winner]), [[5, 0, 5, true], [8, 3, 5, true]]);
});
test('6 players on their own: four can fight over a ship, the other two are told why not', () => {
  const s = setup([[M(8)], [P(0, 1)], [P(1, 2)], [P(2, 3)], [P(3, 4)], [P(0, 4), M(2)]]);
  turn(s, { t: 'merchant', card: M(8) }); [0, 1, 2, 3].forEach(k => turn(s, { t: 'pirate', card: P(k, k + 1), on: true }));
  E.begin(s); assert.equal(E.blocked(s.battles[0], 5, C[P(0, 4)]).why, 'colorTaken'); assert.deepEqual(E.legal(s).map(a => a.t), ['draw', 'merchant']);
});
const pairs = (hands, opt) => setup(hands, { teams: true, ...opt });
test('partners share one faction and add up their strength', () => {
  const s = pairs([[M(6)], [P(3, 1)], [P(0, 3), P(1, 1)], [P(0, 2), P(1, 4)], [P(1, 4, 1)], [P(2, 1)]]);
  turn(s, { t: 'merchant', card: M(6) }); turn(s, draw); turn(s, { t: 'pirate', card: P(0, 3), on: true });
  const b = s.battles[0];
  assert.equal(E.blocked(b, 3, C[P(1, 4)]).why, 'otherColor'); assert.equal(E.blocked(b, 3, C[P(0, 2)]), null);
  turn(s, { t: 'pirate', card: P(0, 2), on: true }); turn(s, { t: 'pirate', card: P(1, 4, 1), on: true });
  assert.equal(b.sides.length, 2); assert.equal(E.strength(b.sides[0]), 5); assert.deepEqual(b.sides[0].by, [2, 3]); assert.equal(E.leader(b).player, 2);
});
test('only the first of a pair collects, for both', () => {
  const s = pairs([[P(3, 1)], [M(7)], [P(0, 1)], [P(0, 2)], [P(1, 1)], [P(1, 2)]]);
  turn(s, draw); turn(s, { t: 'merchant', card: M(7) }); for (let i = 0; i < 4; i++) assert.equal(turn(s, draw).length, 0);
  const caps = turn(s); assert.equal(caps.length, 1); assert.equal(caps[0].player, 0);
  const t = pairs([[M(7)], [P(3, 1)], [P(2, 1)], [P(0, 2)], [P(1, 1)], [P(1, 2)]]);
  turn(t, { t: 'merchant', card: M(7) }); turn(t, draw); turn(t, draw); turn(t, { t: 'pirate', card: P(0, 2), on: true }); for (let i = 0; i < 4; i++) turn(t, draw);
  const c2 = turn(t); assert.equal(c2.length, 1); assert.equal(c2[0].player, 2);
});
test('the admiral and the captain work for the partner too', () => {
  const s = pairs([[M(6)], [ADM], [P(0, 3)], [CAP(0)], [P(1, 1)], [P(2, 1)]]);
  turn(s, { t: 'merchant', card: M(6) }); assert.equal(E.blocked(s.battles[0], 1, C[ADM]), null); assert.equal(E.blocked(s.battles[0], 3, C[ADM]).why, 'admiralOwnOnly');
  turn(s, draw); turn(s, { t: 'pirate', card: P(0, 3), on: true }); turn(s, { t: 'captain', card: CAP(0), on: true }); assert.equal(E.leader(s.battles[0]).player, 2);
});
test('partnership end: a partner without cards sits out, the game ends when a whole pair is out', () => {
  const s = pairs([[P(0, 1)], [P(0, 2), P(0, 2, 1)], [M(2), M(3)], [M(4), P(1, 1)], [P(1, 2), P(1, 3)], [P(2, 1), P(2, 2)]], { deck: false });
  turn(s, { t: 'discard', card: P(0, 1) }); assert.equal(s.phase, 'begin'); turn(s, { t: 'discard', card: P(0, 2) });
  turn(s, { t: 'merchant', card: M(2) }); turn(s, { t: 'discard', card: P(1, 1) }); turn(s, { t: 'discard', card: P(1, 2) }); turn(s, { t: 'discard', card: P(2, 1) });
  E.begin(s); assert.equal(s.turn, 0); assert.equal(s.phase, 'begin'); assert.deepEqual(E.legal(s), []);
  turn(s, { t: 'discard', card: P(0, 2, 1) }); assert.equal(s.phase, 'over');
  const rows = E.scores(s); assert.equal(rows.length, 3); assert.deepEqual(rows.map(r => r.members), [[0, 1], [2, 3], [4, 5]]); assert.deepEqual(rows.map(r => r.total), [0, -7, 0]);
});
test('bots cannot see hidden cards: swapping them never changes the choice', () => {
  let compared = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const teams = seed % 6 === 5, s = E.create({ seed, players: teams ? 6 : 2 + seed % 5, teams }), rand = E.rng(seed), T = s.teams;
    while (s.phase !== 'over') {
      E.begin(s); if (s.phase === 'begin') continue;
      const p = s.turn, alt = structuredClone(s), known = q => E.same(T, p, q);
      const pool = E.shuffle([...alt.deck, ...alt.hands.flatMap((h, q) => known(q) ? [] : h)], E.rng(seed + s.turns));
      alt.hands = alt.hands.map((h, q) => known(q) ? h : pool.splice(0, h.length)); alt.deck = pool; assert.ok(E.audit(alt));
      for (const l of [0, 1, 2]) { assert.deepEqual(Bots.pick(E.view(s, p), l, E.rng(s.turns)), Bots.pick(E.view(alt, p), l, E.rng(s.turns))); compared++; }
      E.act(s, Bots.pick(E.view(s, p), 2, rand));
    }
  }
  assert.ok(compared > 5000);
});
test('1,500 bot-vs-bot games finish at every table size, all 78 cards accounted for after every step', () => {
  let steps = 0, max = 0; const sizes = {};
  for (let seed = 1; seed <= 1500; seed++) {
    const teams = seed % 6 === 5, n = teams ? 6 : 2 + seed % 6, levels = Array.from({ length: n }, (_, i) => (seed + i) % 3);
    const r = play(seed, levels, { teams, check: s => { if (!E.audit(s)) throw new Error('cards lost, seed ' + seed); if (s.phase === 'act' && !E.legal(s).length) throw new Error('no move, seed ' + seed); } });
    const key = teams ? '3 pairs' : String(n); steps += r.steps; max = Math.max(max, r.steps); sizes[key] = (sizes[key] || 0) + 1;
    const inPlay = E.scores(r.s).reduce((t, x) => t + x.won + x.lost, 0) + E.gold(r.s.discard) + E.gold(r.s.deck); assert.equal(inPlay, 100);
  }
  console.log(`1500 games, avg ${(steps / 1500).toFixed(1)} turns, longest ${max}, by table`, sizes);
});
