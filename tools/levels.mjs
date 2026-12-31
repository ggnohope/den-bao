import { Engine as E, Bots, play } from '../test/load.mjs';
// One player of level `a` against opponents of level `b`; seat rotates with the seed
export function duel(a, b, n, games, from = 1) {
  let wins = 0, margin = 0;
  for (let g = 0; g < games; g++) {
    const seat = g % n, r = play(from + g, Array.from({ length: n }, (_, i) => i === seat ? a : b)), sc = E.scores(r.s);
    const w = sc.filter(x => x.winner).length; if (sc[seat].winner) wins += 1 / w;
    margin += sc[seat].total - sc.filter(x => x.player !== seat).reduce((t, x) => t + x.total, 0) / (n - 1);
  }
  return { win: wins / games, margin: margin / games };
}
if (process.argv[1].endsWith('levels.mjs')) for (const n of [2, 3, 4, 5, 6]) for (const [a, b] of [[1, 0], [2, 1], [2, 0]]) {
  const r = duel(a, b, n, 1000, 50000); console.log(`${n} players: level ${a} vs level ${b}: wins ${(r.win * 100).toFixed(0)}% (even = ${(100 / n).toFixed(0)}%), margin ${r.margin.toFixed(1)}`);
}
if (process.argv[1].endsWith('levels.mjs')) for (const [a, b] of [[1, 0], [2, 1], [2, 0]]) { // one pair of level a against two pairs of level b
  let wins = 0; for (let g = 0; g < 1000; g++) { const t = g % 3, sc = E.scores(play(50000 + g, Array.from({ length: 6 }, (_, i) => i >> 1 === t ? a : b), { teams: true }).s); if (sc[t].winner) wins += 1 / sc.filter(x => x.winner).length; }
  console.log(`3 pairs: level ${a} vs level ${b}: wins ${(wins / 10).toFixed(0)}% (even = 33%)`);
}
