/* ───────────── ÂM THANH ───────────── synthesised, starts on the first touch */
const Sound = (() => {
  let ac, out, sea, on = true;
  const wake = () => {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ac = new C(); out = ac.createGain(); out.gain.value = on ? .8 : 0;
    const lim = ac.createDynamicsCompressor(); out.connect(lim).connect(ac.destination);
    // two slow swells of filtered noise: the sea under the table
    sea = ac.createGain(); sea.gain.value = .05; sea.connect(out);
    for (const [f, rate] of [[420, .11], [900, .07]]) { const n = noise(4, true), b = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), a = ac.createGain(); b.type = 'lowpass'; b.frequency.value = f; g.gain.value = .5; l.frequency.value = rate; a.gain.value = .4; l.connect(a).connect(g.gain); n.connect(b).connect(g).connect(sea); n.start(); l.start(); }
  };
  let buf; function noise(sec, loop) { if (!buf) { buf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const n = ac.createBufferSource(); n.buffer = buf; n.loop = loop; return n; }
  const env = (g, t, peak, dur, attack = .004) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur); };
  function tone(f, dur, peak, { type = 'sine', at = 0, to = f, attack } = {}) { const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); env(g, t, peak, dur, attack); o.connect(g).connect(out); o.start(t); o.stop(t + dur + .05); }
  function hiss(f, dur, peak, { type = 'bandpass', q = 1, at = 0, to = f, attack } = {}) { const t = ac.currentTime + at, n = noise(1), b = ac.createBiquadFilter(), g = ac.createGain(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + dur); env(g, t, peak, dur, attack); n.connect(b).connect(g).connect(out); n.start(t, Math.random() * 2); n.stop(t + dur + .05); }
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  const play = {
    card: () => hiss(2600, .11, .22, { q: .7, to: 1200 }),
    pick: () => tone(520, .07, .1, { type: 'triangle', to: 640 }),
    no: () => { tone(170, .16, .22, { type: 'triangle', to: 120 }); },
    splash: () => { hiss(900, .32, .3, { q: .6, to: 380 }); tone(150, .16, .28, { to: 70 }); },
    cannon: v => { tone(92, .34, .3 + v * .07, { to: 38 }); hiss(320, .3, .3, { type: 'lowpass', to: 90 }); },
    stamp: () => { tone(130, .3, .55, { to: 48 }); [523, 659, 784].forEach((f, i) => tone(f, .5, .09, { type: 'triangle', at: .05 + i * .05 })); },
    turn: () => { tone(880, .55, .13, { at: 0 }); tone(1320, .7, .08, { at: .07 }); },
    capture: (g, big) => { const b = big ? 1 : .45; [[1, .5], [2.76, .22], [5.4, .1]].forEach(([m, a]) => tone(392 * m, 1.1 / m + .3, a * .3 * b, { attack: .002 })); hiss(500, .6, .2 * b, { q: .5, to: 1800, attack: .2 }); },
    coin: i => { const f = 1180 * Math.pow(2, PENTA[Math.min(9, i)] / 12); tone(f, .16, .11, { type: 'triangle' }); tone(f * 2.41, .09, .05); },
    win: () => [392, 494, 587, 784, 988].forEach((f, i) => tone(f, .6, .16, { type: 'triangle', at: i * .11 })),
    lose: () => [392, 349, 294].forEach((f, i) => tone(f, .6, .14, { type: 'triangle', at: i * .17 })),
  };
  return { wake, play(name, ...a) { if (ac && on && ac.state === 'running') play[name]?.(...a); }, set(v) { on = v; if (out) out.gain.setTargetAtTime(v ? .8 : 0, ac.currentTime, .03); } };
})();
