/* ───────────── BOT ─────────────
   pick(view, level, rand): `view` comes from Engine.view(), so a bot sees its own hand,
   the table, the discard pile and card counts, and in partnership games the partner's hand, as the
   rules allow. It never receives another hand or the deck order. */
globalThis.Bots = (() => {
  const { CARDS, leader, strength, same, sideOf } = Engine;

  // Weights found by self-play (tools/tune.mjs)
  const W = {
    hard:   { will: .258, pirate: .77, captain: 1.403, admiral: 2.3, draw: .635, rival: .477, hold: .915, late: 1.1, tie: .197, noise: 0 },
    medium: { will: .50, pirate: .15, captain: 1.2, admiral: 1.0, draw: 1.40, rival: .10, hold: .30, late: .60, tie: .25, noise: 1.3 },
  };

  // Chance that a hand of h cards holds at least one of k useful cards out of u unseen ones
  function chance(k, u, h) {
    if (k <= 0 || h <= 0) return 0;
    let miss = 1;
    for (let i = 0; i < h; i++) miss *= Math.max(0, (u - k - i) / (u - i));
    return 1 - miss;
  }

  function unseenCards(v) {
    const seen = new Set([...v.hand, ...v.mateHand, ...v.discard, ...v.captured.flat()]);
    for (const b of v.battles) {
      seen.add(b.ship);
      if (b.admiral) seen.add(Engine.ADMIRAL);
      for (const s of b.sides) for (const id of s.cards) seen.add(id);
    }
    return CARDS.filter(c => !seen.has(c.id));
  }

  const copy = b => ({ ...b, sides: b.sides.map(s => ({ ...s, cards: s.cards.slice() })) });

  function applied(b, card, me) {
    const n = copy(b);
    if (card.type === 'admiral') { n.admiral = 1e9; return n; }
    let side = sideOf(n, me);
    if (!side) n.sides.push(side = { player: me, color: card.color, cards: [], captain: 0 });
    side.cards.push(card.id);
    if (card.type === 'captain') side.captain = 1e9;
    return n;
  }

  // Chance that player q, moving once, can take the lead from the current leader of b
  function canTake(b, q, v, unseen, w) {
    const lead = leader(b), mine = sideOf(b, q), h = v.handSizes[q];
    if (lead.player !== null && same(v.teams, lead.player, q)) return 0;
    const trumped = lead.by === 'captain' || lead.by === 'admiral';
    const top = Math.max(0, ...b.sides.map(strength));
    const used = new Set(b.sides.map(s => s.color));
    let useful = 0;
    for (const c of unseen) {
      if (c.type === 'admiral') useful += same(v.teams, b.owner, q) ? 1 : 0;
      else if (c.type === 'captain') useful += mine && mine.color === c.color ? 1 : 0;
      else if (c.type === 'pirate' && !trumped) {
        if (mine ? mine.color === c.color && strength(mine) + c.value > top : !used.has(c.color) && c.value > top) useful++;
      }
    }
    // Rivals fight harder for more gold, and when they already have ships there
    const eager = Math.min(1, w.will + CARDS[b.ship].value * .045 + (mine || same(v.teams, b.owner, q) ? .15 : 0));
    return chance(useful, unseen.length, h) * eager;
  }

  // Expected share of this ship's gold for me, counted after my move
  function worth(b, v, unseen, w) {
    const me = v.me, gold = CARDS[b.ship].value, lead = leader(b).player, ours = q => same(v.teams, q, me);
    let mineP = lead !== null && ours(lead) ? 1 : 0, rivalP = lead !== null && !mineP ? 1 : 0;
    if (mineP) {
      for (let i = 1; i < v.players; i++) {
        const q = (me + i) % v.players;
        if (ours(q)) continue;
        const t = canTake(b, q, v, unseen, w) * mineP;
        mineP -= t; rivalP += t;
      }
      // I may win it back later with the cards I still hold
      mineP += (1 - mineP) * (v.teams ? .2 : .12);
    } else {
      // Nobody but me may stop the leader before their next turn
      let stop = 0;
      if (lead !== null) for (let q = (me + 1) % v.players; q !== lead; q = (q + 1) % v.players) if (q !== me) stop = 1 - (1 - stop) * (1 - canTake(b, q, v, unseen, w));
      rivalP *= 1 - stop * .8;
      if (lead === null) { mineP = sideOf(b, me) ? w.tie : .05; rivalP = .5; }
    }
    return gold * (mineP - rivalP * w.rival);
  }

  function evaluate(v, w, rand) {
    const unseen = unseenCards(v), me = v.me;
    const base = new Map(v.battles.map(b => [b.id, worth(b, v, unseen, w)]));
    const hand = v.hand.map(id => CARDS[id]);
    const turnsLeft = v.deckSize / v.players + Math.min(...v.handSizes);
    const urgent = Math.max(0, 1 - turnsLeft / 12);            // 0 early → 1 at the end
    const guards = hand.filter(c => c.type === 'pirate' && c.value >= 3).length
      + hand.filter(c => c.type === 'admiral').length * 1.5;
    const cost = c => (c.type === 'pirate' ? c.value * w.pirate : c.type === 'captain' ? w.captain : w.admiral)
      * (1 - urgent * .85);
    return v.actions.map(a => {
      let score;
      if (a.t === 'draw') {
        const merch = unseen.filter(c => c.type === 'merchant').length / Math.max(1, unseen.length);
        score = w.draw * (1 - urgent) - urgent * merch * 3 + (hand.length < 4 ? .5 : 0) - Math.max(0, hand.length - 9) * .12;
      } else if (a.t === 'discard') {
        const c = CARDS[a.card];
        score = -.4 - cost(c) - (hand.some(x => x.type === 'merchant') ? .8 : 0);
      } else if (a.t === 'merchant') {
        const c = CARDS[a.card];
        const b = { id: 0, ship: a.card, owner: me, sides: [], admiral: 0 };
        score = worth(b, v, unseen, w) + guards * w.hold * Math.min(1, c.value / 5) * .5
          - c.value * .25 * (1 - urgent) + c.value * w.late * urgent;
      } else {
        const c = CARDS[a.card], b = v.battles.find(x => x.id === a.battle), after = applied(b, c, me);
        score = worth(after, v, unseen, w) - base.get(b.id) - cost(c);
        const now = leader(b).player;
        if (now !== null && same(v.teams, now, me)) score -= .35;              // already ahead: only reinforce if it matters
      }
      return { a, score: score + (w.noise ? (rand() - .5) * 2 * w.noise : rand() * 1e-3) };
    }).sort((x, y) => y.score - x.score);
  }

  function easy(v, rand) {
    const plays = v.actions.filter(a => a.t !== 'draw' && a.t !== 'discard');
    const ours = b => { const l = leader(b).player; return l !== null && same(v.teams, l, v.me); };
    const takesLead = plays.filter(a => { const b = a.battle && v.battles.find(x => x.id === a.battle); return b && !ours(b) && ours(applied(b, CARDS[a.card], v.me)); });
    const ships = plays.filter(a => a.t === 'merchant');
    const any = list => list[Math.floor(rand() * list.length)];
    if (takesLead.length && rand() < .45) return any(takesLead);
    if (ships.length && rand() < .3) return any(ships);
    const draw = v.actions.find(a => a.t === 'draw');
    if (draw && rand() < .6) return draw;
    return any(plays.length ? plays : v.actions);
  }

  function pick(v, level, rand) {
    if (!v.actions.length) throw new Error('no legal action');
    if (level === 0) return easy(v, rand);
    return evaluate(v, level === 1 ? W.medium : W.hard, rand)[0].a;
  }
  return { pick, W, evaluate };
})();
