/* ───────────── LUẬT CHƠI ─────────────
   Pure rules: no DOM, no Three.js, no Math.random. Runs in the page and in Node.
   Turn = begin(state) → captures, then act(state, action) → exactly one action. */
globalThis.Engine = (() => {
  const COLORS = 4;
  const CARDS = [];
  const add = (type, value, color, copies) => {
    for (let i = 0; i < copies; i++) CARDS.push(Object.freeze({ id: CARDS.length, type, value, color }));
  };
  [[2, 5], [3, 6], [4, 5], [5, 5], [6, 2], [7, 1], [8, 1]].forEach(([gold, n]) => add('merchant', gold, -1, n));
  for (let c = 0; c < COLORS; c++) [[1, 2], [2, 4], [3, 4], [4, 2]].forEach(([str, n]) => add('pirate', str, c, n));
  for (let c = 0; c < COLORS; c++) add('captain', 0, c, 1);
  add('admiral', 0, -1, 1);
  Object.freeze(CARDS);

  // mulberry32: small seeded generator, so one seed always gives one deal
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rand) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // order (optional): card ids, first card dealt first. Used by the tutorial and the tests.
  function create({ seed = 1, players = 2, first = null, order = null }) {
    if (players < 2 || players > 5) throw new Error('2–5 players');
    const rand = rng(seed);
    const deck = order ? order.slice() : shuffle(CARDS.map(c => c.id), rand);
    const hands = Array.from({ length: players }, () => deck.splice(0, 6));
    const start = first ?? Math.floor(rand() * players);
    return {
      seed, players, deck, hands,
      captured: hands.map(() => []), discard: [], battles: [],
      turn: (start + players - 1) % players, // begin() moves on to `start`
      phase: 'begin', stamp: 0, turns: 0, nextBattle: 1,
    };
  }

  /* battle = { id, ship, owner, sides:[{ player, color, cards:[ids], captain: stamp|0 }], admiral: stamp|0 }
     A stamp is the moment a captain or the admiral was played; the highest stamp wins. */
  const sideOf = (b, p) => b.sides.find(s => s.player === p);
  const strength = side => side.cards.reduce((sum, id) => sum + CARDS[id].value, 0);

  // → { player, by } ; player is null on a tie
  function leader(b) {
    let top = b.admiral ? { player: b.owner, stamp: b.admiral } : null;
    for (const s of b.sides) if (s.captain && (!top || s.captain > top.stamp)) top = { player: s.player, stamp: s.captain };
    if (top) return { player: top.player, by: top.stamp === b.admiral ? 'admiral' : 'captain' };
    if (!b.sides.length) return { player: b.owner, by: 'unopposed' };
    let best = -1, who = null;
    for (const s of b.sides) {
      const v = strength(s);
      if (v > best) { best = v; who = s.player; } else if (v === best) who = null;
    }
    return { player: who, by: who === null ? 'tie' : 'strength' };
  }

  // null when card can go on battle b, otherwise a reason the interface can explain
  function blocked(b, p, card) {
    const mine = sideOf(b, p);
    if (card.type === 'pirate') {
      if (mine) return mine.color === card.color ? null : { why: 'otherColor', color: mine.color };
      const taken = b.sides.find(s => s.color === card.color);
      return taken ? { why: 'colorTaken', player: taken.player, color: card.color } : null;
    }
    if (card.type === 'captain') {
      if (!mine) return { why: 'captainNeedsShip', color: card.color };
      return mine.color === card.color ? null : { why: 'captainColor', color: mine.color };
    }
    if (card.type === 'admiral') return b.owner === p ? null : { why: 'admiralOwnOnly' };
    return { why: 'merchantOnBattle' };
  }

  function legal(s) {
    const p = s.turn, out = [];
    if (s.phase !== 'act') return out;
    if (s.deck.length) out.push({ t: 'draw' });
    for (const id of s.hands[p]) {
      const card = CARDS[id];
      if (card.type === 'merchant') { out.push({ t: 'merchant', card: id }); continue; }
      for (const b of s.battles) if (!blocked(b, p, card)) out.push({ t: card.type, card: id, battle: b.id });
      if (!s.deck.length) out.push({ t: 'discard', card: id });
    }
    return out;
  }

  // Next player starts: collect every ship they have won. Returns the captures.
  function begin(s) {
    if (s.phase !== 'begin') throw new Error('begin() in phase ' + s.phase);
    s.turn = (s.turn + 1) % s.players;
    s.turns++;
    const p = s.turn, won = s.battles.filter(b => leader(b).player === p);
    for (const b of won) {
      s.captured[p].push(b.ship);
      for (const side of b.sides) s.discard.push(...side.cards);
      if (b.admiral) s.discard.push(ADMIRAL);
    }
    s.battles = s.battles.filter(b => !won.includes(b));
    s.phase = 'act';
    return won.map(b => ({ player: p, battle: b, gold: CARDS[b.ship].value }));
  }
  const ADMIRAL = CARDS.length - 1;

  function act(s, a) {
    if (s.phase !== 'act') throw new Error('act() in phase ' + s.phase);
    const p = s.turn, hand = s.hands[p];
    const take = () => {
      const i = hand.indexOf(a.card);
      if (i < 0) throw new Error('card not in hand');
      hand.splice(i, 1);
      return CARDS[a.card];
    };
    if (a.t === 'draw') {
      if (!s.deck.length) throw new Error('empty draw pile');
      hand.push(s.deck.shift());
    } else if (a.t === 'discard') {
      if (s.deck.length) throw new Error('discard only when the draw pile is empty');
      if (CARDS[a.card].type === 'merchant') throw new Error('merchant ships cannot be discarded');
      take(); s.discard.push(a.card);
    } else if (a.t === 'merchant') {
      if (CARDS[a.card].type !== 'merchant') throw new Error('not a merchant ship');
      take(); s.battles.push({ id: s.nextBattle++, ship: a.card, owner: p, sides: [], admiral: 0 });
    } else {
      const b = s.battles.find(x => x.id === a.battle), card = CARDS[a.card];
      if (!b || card.type !== a.t) throw new Error('bad action');
      const no = blocked(b, p, card);
      if (no) throw new Error(no.why);
      take();
      if (card.type === 'admiral') b.admiral = ++s.stamp;
      else {
        let side = sideOf(b, p);
        if (!side) b.sides.push(side = { player: p, color: card.color, cards: [], captain: 0 });
        side.cards.push(a.card);
        if (card.type === 'captain') side.captain = ++s.stamp;
      }
    }
    s.phase = 'begin';
    if (!s.deck.length && s.hands.some(h => !h.length)) finish(s);
  }

  function finish(s) {
    for (const b of s.battles) {
      s.discard.push(b.ship);
      for (const side of b.sides) s.discard.push(...side.cards);
      if (b.admiral) s.discard.push(ADMIRAL);
    }
    s.battles = [];
    s.phase = 'over';
  }

  const gold = ids => ids.reduce((sum, id) => sum + (CARDS[id].type === 'merchant' ? CARDS[id].value : 0), 0);
  function scores(s) {
    const rows = s.hands.map((h, p) => {
      const won = gold(s.captured[p]), lost = gold(h);
      return { player: p, won, lost, total: won - lost, ships: s.captured[p].length };
    });
    const best = Math.max(...rows.map(r => r.total));
    rows.forEach(r => { r.winner = r.total === best; });
    return rows;
  }

  // All 78 cards, each exactly once
  function audit(s) {
    const all = [...s.deck, ...s.discard, ...s.hands.flat(), ...s.captured.flat(),
      ...s.battles.flatMap(b => [b.ship, ...(b.admiral ? [ADMIRAL] : []), ...b.sides.flatMap(x => x.cards)])];
    return all.length === CARDS.length && new Set(all).size === CARDS.length;
  }

  // What the player in seat p can know. Bots get this and nothing else.
  function view(s, p) {
    return JSON.parse(JSON.stringify({
      me: p, players: s.players, hand: s.hands[p], handSizes: s.hands.map(h => h.length),
      deckSize: s.deck.length, battles: s.battles, discard: s.discard, captured: s.captured,
      actions: s.turn === p ? legal(s) : [],
    }));
  }

  return { CARDS, COLORS, ADMIRAL, rng, shuffle, create, begin, act, legal, blocked, leader, strength, sideOf, scores, gold, audit, view };
})();
