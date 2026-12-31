/* ───────────── CHẤT LIỆU ─────────────
   Every surface is painted here from noise: wood, planks, cloth, rope, brass, parchment, leather, water.
   No image files. Heights become normal maps for the 3D scene, or baked light for the interface. */
const Tex = (() => {
  const T = THREE, TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  // Tileable layered noise, 0..1. px and py: cells across and down in the first layer
  function noise(W, H, px, py, layers, seed, gain = .5) {
    const out = new Float32Array(W * H), rand = Engine.rng(seed); let amp = 1, sum = 0;
    for (let o = 0; o < layers; o++) {
      const g = new Float32Array(px * py); for (let i = 0; i < g.length; i++) g[i] = rand();
      const X0 = new Int32Array(W), X1 = new Int32Array(W), FX = new Float32Array(W);
      for (let x = 0; x < W; x++) { const u = x / W * px, i = Math.floor(u), f = u - i; X0[x] = i % px; X1[x] = (i + 1) % px; FX[x] = f * f * (3 - 2 * f); }
      for (let y = 0; y < H; y++) { const v = y / H * py, j = Math.floor(v), f = v - j, fy = f * f * (3 - 2 * f), a = (j % py) * px, b = ((j + 1) % py) * px; for (let x = 0; x < W; x++) { const l = g[a + X0[x]], r = g[a + X1[x]], m = g[b + X0[x]], n = g[b + X1[x]], fx = FX[x], t = l + (r - l) * fx; out[y * W + x] += amp * (t + (m + (n - m) * fx - t) * fy); } }
      sum += amp; amp *= gain; px = Math.min(W, px * 2); py = Math.min(H, py * 2);
    }
    for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
  }
  // Cracked cells: small near the border between two cells
  function cells(N, n, seed) {
    const r = Engine.rng(seed), p = Array.from({ length: n * n }, () => [r(), r()]), out = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * n, v = y / N * n, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9; for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { const q = p[((j + dj + n) % n) * n + (i + di + n) % n], dx = i + di + q[0] - u, dy = j + dj + q[1] - v, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } out[y * N + x] = Math.sqrt(b) - Math.sqrt(a); }
    return out;
  }
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  function pixels(W, H, fn) { const c = canvas(W, H), x = c.getContext('2d'), d = x.createImageData(W, H), a = d.data, o = [0, 0, 0, 255]; for (let i = 0, y = 0; y < H; y++) for (let k = 0; k < W; k++, i++) { o[3] = 255; fn(i, k, y, o); const j = i * 4; a[j] = o[0]; a[j + 1] = o[1]; a[j + 2] = o[2]; a[j + 3] = o[3]; } x.putImageData(d, 0, 0); return c; }
  const slope = (h, W, H, x, y) => [h[y * W + (x + 1) % W] - h[y * W + (x + W - 1) % W], h[((y + 1) % H) * W + x] - h[((y + H - 1) % H) * W + x]];
  const normals = (h, W, H, k) => pixels(W, H, (i, x, y, o) => { const [a, b] = slope(h, W, H, x, y), dx = -a * k, dy = b * k, l = 1 / Math.hypot(dx, dy, 1); o[0] = (dx * l * .5 + .5) * 255; o[1] = (dy * l * .5 + .5) * 255; o[2] = (l * .5 + .5) * 255; });
  function map(c, { data = false, repeat = [1, 1], aniso = 8 } = {}) { const t = new T.CanvasTexture(c); if (!data) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = aniso; return t; }

  /* ── gỗ óc chó: the captain's table ── */
  function planks(W, H, rows, seed, dark, mid, light) {
    const warp = noise(W, H, 3, 10, 3, seed), fibre = noise(W, H, 10, 220, 3, seed + 1, .6), blot = noise(W, H, 4, 4, 4, seed + 2), pore = noise(W, H, 40, 512, 1, seed + 3), r = Engine.rng(seed + 4);
    const row = Array.from({ length: rows }, () => ({ tone: .82 + r() * .32, off: r() * 9, join: r(), knots: Array.from({ length: r() < .7 ? 1 : 2 }, () => [r(), .25 + r() * .5, .5 + r() * .7]) })), ph = H / rows, h = new Float32Array(W * H), rough = new Float32Array(W * H), D = rgb(dark), M = rgb(mid), L = rgb(light);
    const color = pixels(W, H, (i, x, y, o) => {
      const k = Math.floor(y / ph), p = row[k], v = (y - k * ph) / ph, u = x / W; let g = v * 3.2 + p.off + (warp[i] - .5) * 3.4, knot = 0;
      for (const [kx, ky, s] of p.knots) { let dx = Math.abs(u - kx); dx = Math.min(dx, 1 - dx) * (W / ph); const d = Math.hypot(dx * .55, v - ky) / (.17 * s); g += 1.9 * Math.exp(-d * d * .5); knot = Math.max(knot, step(1, .25, d)); }
      const ring = .5 + .5 * Math.sin(g * TAU * 1.6), f = fibre[i], t = clamp(ring * .30 + f * .66 + .02), edge = Math.min(v, 1 - v) * ph, jn = Math.abs(u - p.join) * W, gap = Math.min(step(1.2, 4.2, edge), step(.8, 3, jn)), nail = Math.min(Math.hypot(jn - 13, edge - 15), 99), pit = pore[i] > .78 ? .8 : 1;
      let s = p.tone * (.74 + blot[i] * .5) * pit * mix(.14, 1, gap) * mix(1, .42, knot) * mix(1, .86, step(16, 4, edge)); if (nail < 4.5) s *= nail < 3.6 ? .4 : .7;
      for (let c = 0; c < 3; c++) o[c] = clamp((t < .5 ? mix(D[c], M[c], t * 2) : mix(M[c], L[c], t * 2 - 1)) * s, 0, 255);
      h[i] = gap * 1.6 + f * .30 + ring * .10 - knot * .2 - (nail < 4 ? .7 : 0); rough[i] = clamp(.30 + f * .26 + (1 - gap) * .5 + (blot[i] - .5) * .5, .16, 1);
    });
    return { color, normal: normals(h, W, H, 1.5), rough: pixels(W, H, (i, x, y, o) => { o[0] = 0; o[1] = rough[i] * 255; o[2] = 0; }) };
  }

  /* ── ván tàu: grey detail that multiplies the paint on hulls, decks, castles ── */
  function shipWood(N = 512) {
    const fibre = noise(N, N, 8, 128, 3, 31, .6), wear = noise(N, N, 6, 10, 4, 32), rows = 8, ph = N / rows, r = Engine.rng(33), tone = Array.from({ length: rows }, () => .86 + r() * .24), join = Array.from({ length: rows }, () => r());
    return pixels(N, N, (i, x, y, o) => { const k = Math.floor(y / ph), v = y - k * ph, e = Math.min(v, ph - v), j = Math.abs(x / N - join[k]) * N, seam = Math.min(step(.6, 4.5, e), step(.4, 2.6, j)); let s = tone[k] * (.62 + fibre[i] * .62) * mix(.3, 1, seam); if (Math.hypot(j - 9, v - ph * .5) < 2.4) s *= .45; const chip = step(.60, .68, wear[i]) * step(.35, .6, fibre[i]); o[0] = clamp(s * 200, 0, 255); o[1] = chip * 255; o[2] = 0; });
  }
  function grain(N = 256) { const f = noise(N, N, 60, 4, 3, 41, .6), b = noise(N, N, 5, 5, 3, 42); return pixels(N, N, (i, x, y, o) => { o[0] = clamp((.66 + f[i] * .42 + b[i] * .18) * 190, 0, 255); o[1] = step(.70, .78, b[i]) * 160; o[2] = 0; }); }

  /* ── vải buồm ── */
  let threads; const weave = () => { const N = 256; threads ??= noise(N, N, 64, 64, 2, 51); const h = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = .5 * Math.sin(x / N * TAU * 32) * (((y >> 2) % 2) ? 1 : -1) + .5 * Math.sin(y / N * TAU * 32) + threads[y * N + x] * 1.2; return normals(h, N, N, .55); };
  let stain, fray;
  function sail(base, dark, draw, { panels = 6, stripes = null } = {}) {
    const N = 512; stain ??= noise(N, N, 4, 5, 5, 61); fray ??= noise(N, N, 48, 48, 3, 62); const B = rgb(base), K = rgb(dark), S = stripes && rgb(stripes), pw = N / panels;
    const c = pixels(N, N, (i, x, y, o) => { const e = Math.min(x % pw, pw - x % pw), seam = step(0, 2.4, e), stitch = Math.abs(e - 5) < 1.3 && y % 13 < 7 ? .74 : 1, edge = Math.min(x, N - x, y, N - y), hem = step(4, 26, edge), s = (.72 + stain[i] * .44) * (.86 + fray[i] * .28) * mix(.62, 1, seam) * stitch * mix(.74, 1, hem), col = S && Math.floor(x / pw) % 2 ? S : B, t = step(.62, .84, stain[i]) * .5; for (let k = 0; k < 3; k++) o[k] = clamp(mix(col[k], K[k], t * .6) * s * 1.12, 0, 255); });
    // the mark is painted on its own layer, then worn away with noise before it goes on the cloth
    const p = canvas(N, N), g = p.getContext('2d'); draw(g, N); const d = g.getImageData(0, 0, N, N); for (let i = 0; i < N * N; i++) { const w = step(.24, .36, fray[i]) * (.80 + .2 * step(.3, .5, stain[i])), j = i * 4, sh = .84 + fray[i] * .26; d.data[j] *= sh; d.data[j + 1] *= sh; d.data[j + 2] *= sh; d.data[j + 3] *= w; } g.putImageData(d, 0, 0); c.getContext('2d').drawImage(p, 0, 0); return c;
  }

  /* ── thừng, đồng ── */
  function rope() { const W = 128, H = 128, f = noise(W, H, 24, 24, 3, 71), h = new Float32Array(W * H), at = (x, y) => Math.abs(Math.sin((x / W * 2 + y / H) * Math.PI * 1)); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) h[y * W + x] = Math.pow(at(x, y), .6) * 3 + .5 * Math.sin((x / W * 14 - y / H * 6) * TAU) * .5 + f[y * W + x]; return { color: pixels(W, H, (i, x, y, o) => { const s = (.34 + .72 * Math.pow(at(x, y), .7)) * (.72 + f[i] * .5); o[0] = 196 * s; o[1] = 158 * s; o[2] = 104 * s; }), normal: normals(h, W, H, .9) }; }
  function brassBand() { // the bearing ring around the sea
    const W = 4096, H = 128, c = canvas(W, H), g = c.getContext('2d'), n = noise(512, 64, 24, 2, 4, 81), t = pixels(512, 64, (i, x, y, o) => { const s = .62 + n[i] * .62; o[0] = 214 * s; o[1] = 160 * s; o[2] = 78 * s; }); for (let x = 0; x < W; x += 512) g.drawImage(t, x, 0, 512, H);
    g.fillStyle = '#2c1809'; g.strokeStyle = '#2c1809'; g.globalAlpha = .92; g.fillRect(0, 7, W, 3); g.fillRect(0, H - 11, W, 3);
    for (let i = 0; i < 360; i++) { const x = i / 360 * W, l = i % 10 === 0 ? 44 : i % 5 === 0 ? 32 : 18; g.fillRect(x - 1.2, 10, i % 10 ? 2.4 : 4, l); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; const names = { 0: 'Đông', 90: 'Nam', 180: 'Tây', 270: 'Bắc' };
    for (let i = 0; i < 360; i += 15) { const x = i / 360 * W, big = names[i]; g.save(); g.translate(x, 86); g.font = big ? '600 50px "Grenze Gotisch Variable", serif' : '800 30px "Alegreya Sans", sans-serif'; if (i === 0) { g.fillText(big, 0, 0); g.fillText(big, W, 0); } else g.fillText(big || i, 0, 0); g.restore(); }
    return c;
  }

  /* ── nước ── */
  function water() {
    const N = 512, a = noise(N, N, 7, 7, 5, 91, .52), b = noise(N, N, 5, 9, 4, 92, .5), h = new Float32Array(N * N); for (let i = 0; i < h.length; i++) h[i] = (1 - Math.abs(a[i] * 2 - 1)) * 5 + b[i] * 5;
    const F = 512, w = cells(F, 26, 93), w2 = cells(F, 58, 94), fn = noise(F, F, 5, 5, 4, 95), br = noise(F, F, 22, 22, 4, 96);
    const foam = pixels(F, F, (i, x, y, o) => { const l = step(.26, .0, w[i]) * step(.38, .62, br[i]) + step(.34, .02, w2[i]) * step(.30, .60, br[i]) * .7; o[0] = clamp(l, 0, 1) * 255; o[1] = fn[i] * 255; o[2] = 0; });
    return { normal: normals(h, N, N, 1.25), foam };
  }
  function wake() { // foam skirt under each ship; bow points to +x
    const N = 256, w = cells(N, 20, 101), n = noise(N, N, 9, 9, 4, 102); return pixels(N, N, (i, x, y, o) => { const u = x / N * 2 - 1, v = y / N * 2 - 1, half = .34 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, u + .1) / .85, 2))) * (u < -.1 ? 1 + (-.1 - u) * .3 : 1), out = u > .76 ? Math.hypot(u - .72, v) : Math.max(Math.abs(v) - half, 0), m = step(.27, .0, out) * step(-.90, -.56, u) * step(.94, .70, u) * step(.92, .62, Math.abs(v)), lace = step(.30, .0, w[i]) * .7 * step(.3, .55, n[i]) + step(.10, .0, out) * .75; o[0] = 226; o[1] = 240; o[2] = 232; o[3] = clamp(m * lace * (.55 + n[i] * .9), 0, 1) * 235; });
  }

  /* ── giấy, da ── baked for CSS, and as a chart on the table ── */
  function lit(h, W, H, k, fn) { return pixels(W, H, (i, x, y, o) => { const [a, b] = slope(h, W, H, x, y), l = clamp(1 - (a + b) * k, .45, 1.7); fn(i, x, y, o); for (let c = 0; c < 3; c++) o[c] = clamp(o[c] * l, 0, 255); }); }
  function paper(W = 512, H = 512, seed = 111, tone = ['#d9bd85', '#f3e3bd'], soft = .2) { const a = noise(W, H, 4, 4, 5, seed), f = noise(W, H, 90, 60, 3, seed + 1), s = noise(W, H, 150, 150, 1, seed + 2), h = new Float32Array(W * H), D = rgb(tone[0]), L = rgb(tone[1]); for (let i = 0; i < h.length; i++) h[i] = f[i] * 1.1 + a[i] * 2; return lit(h, W, H, soft, (i, x, y, o) => { const t = clamp(.12 + a[i] * 1.35), sp = s[i] > .955 ? .84 : 1; for (let c = 0; c < 3; c++) o[c] = mix(D[c], L[c], t) * (.93 + f[i] * .13) * sp; }); }
  function leather(N = 512) { const c = cells(N, 40, 121), a = noise(N, N, 3, 3, 5, 122), f = noise(N, N, 60, 60, 3, 123), h = new Float32Array(N * N); for (let i = 0; i < h.length; i++) h[i] = Math.min(.34, c[i]) * 4 + f[i] * .9; const D = rgb('#26140f'), L = rgb('#452618'); return lit(h, N, N, .17, (i, x, y, o) => { const t = clamp(a[i] * 1.5 - .3); for (let k = 0; k < 3; k++) o[k] = mix(D[k], L[k], t) * (.82 + Math.min(.3, c[i]) * .75); }); }

  // Panels with torn or metal edges, cut in nine for CSS border-image
  function torn(tone) { const N = 256, m = 13, n = noise(N, N, 22, 22, 4, 131), p = paper(N, N, 132, tone, .1).getContext('2d').getImageData(0, 0, N, N).data; return pixels(N, N, (i, x, y, o) => { const e = Math.min(x, y, N - 1 - x, N - 1 - y) - (n[i] - .28) * m * 1.5, j = i * 4, burn = step(26, 2, e), k = mix(1, .52, burn); o[0] = p[j] * mix(1, .72, burn * .8) * mix(1, k, .5); o[1] = p[j + 1] * k; o[2] = p[j + 2] * k * mix(1, .8, burn); o[3] = step(0, 1.6, e) * 255; }); }
  function plaque(face, hot) { // wood or gilt face inside a bevelled brass frame with a screw in each corner
    const N = 192, c = canvas(N, N), g = c.getContext('2d'), r = (x, y, w, q, s) => { g.beginPath(); g.roundRect(x, y, w, w, q); g.fillStyle = s; g.fill(); }, b = noise(N, N, 40, 3, 3, 141), metal = pixels(N, N, (i, x, y, o) => { const s = (hot ? .98 : .70) + b[i] * .42, k = 1.12 - (x + y) / N * .24; o[0] = 222 * s * k; o[1] = 166 * s * k; o[2] = 84 * s * k; });
    r(0, 0, N, 20, '#150a06'); g.save(); g.beginPath(); g.roundRect(3, 3, N - 6, N - 6, 18); g.clip(); g.drawImage(metal, 0, 0); g.strokeStyle = '#ffeab8'; g.lineWidth = 3; g.globalAlpha = .8; g.beginPath(); g.roundRect(4.500, 4.500, N - 9, N - 9, 17); g.stroke(); g.globalAlpha = 1; g.restore();
    r(17, 17, N - 34, 9, '#1a0c07'); g.save(); g.beginPath(); g.roundRect(20, 20, N - 40, N - 40, 7); g.clip(); g.drawImage(face, 0, 0, N, N, 0, 0, N, N); const s = g.createLinearGradient(0, 20, 0, 70); s.addColorStop(0, 'rgba(0,0,0,.5)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, 0, N, 70); g.restore(); return c;
  }
  function gilt(N = 256) { const a = noise(N, N, 4, 4, 5, 151), f = noise(N, N, 70, 4, 3, 152), h = new Float32Array(N * N); for (let i = 0; i < h.length; i++) h[i] = a[i] * 6 + f[i] * .7; return lit(h, N, N, .24, (i, x, y, o) => { const s = .86 + f[i] * .26; o[0] = 250 * s; o[1] = 196 * s; o[2] = 98 * s; }); }
  function chart(W, H) { // an invented bay
    const c = paper(W, H, 161, ['#c9a869', '#ecd8a8']), g = c.getContext('2d'), n = noise(W, H, 3, 2, 6, 162), d = g.getImageData(0, 0, W, H), p = d.data; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, v = n[i], j = i * 4, land = v > .56, line = land !== n[i + 1] > .56 || land !== n[i + W] > .56, k = line ? .25 : land ? .80 + ((x + y) % 7 < 1 ? -.13 : 0) : v > .50 && (v * 100 | 0) !== (n[i + W] * 100 | 0) ? .74 : 1; p[j] *= k; p[j + 1] *= k * (land ? .95 : 1); p[j + 2] *= k * (land ? .85 : 1); } g.putImageData(d, 0, 0);
    const X = W * .36, Y = H * .56; g.strokeStyle = 'rgba(92,42,20,.38)'; g.lineWidth = 1.2; for (let i = 0; i < 32; i++) { g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(i / 32 * TAU) * W * 1.3, Y + Math.sin(i / 32 * TAU) * W * 1.3); g.stroke(); } for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, l = i % 4 ? i % 2 ? 40 : 58 : 88; g.beginPath(); g.moveTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); g.lineTo(X + Math.cos(a + .2) * 17, Y + Math.sin(a + .2) * 17); g.lineTo(X, Y); g.fillStyle = '#7a2a1a'; g.fill(); g.beginPath(); g.moveTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); g.lineTo(X + Math.cos(a - .2) * 17, Y + Math.sin(a - .2) * 17); g.lineTo(X, Y); g.fillStyle = '#e3c88f'; g.fill(); g.stroke(); }
    g.fillStyle = '#4a2010'; g.font = `600 ${H * .1}px "Grenze Gotisch Variable", serif`; g.textAlign = 'center'; g.fillText('Vịnh Đèn Bão', W * .7, H * .2); g.strokeStyle = '#4a2010'; g.lineWidth = 4; g.strokeRect(18, 18, W - 36, H - 36); g.lineWidth = 1.500; g.strokeRect(27, 27, W - 54, H - 54); return c;
  }

  // Give the interface the same materials as the table
  function dress(root, wood) {
    const url = (c, q) => `url(${q ? c.toDataURL('image/jpeg', q) : c.toDataURL()})`, set = (k, v) => root.style.setProperty(k, v), dark = canvas(384, 384), g = dark.getContext('2d'); g.drawImage(wood, 0, 0, 640, 640, 0, 0, 384, 384); g.fillStyle = 'rgba(30,12,8,.42)'; g.fillRect(0, 0, 384, 384); const gold = gilt();
    set('--t-paper', url(paper(384, 384, 111, ['#dcc18a', '#f5e7c4'], .13), .88)); set('--t-leather', url(leather(384), .86)); set('--t-wood', url(dark, .86)); set('--t-gilt', url(gold, .9)); set('--t-torn', url(torn(['#d6b87c', '#f6e8c6']))); set('--t-plaque', url(plaque(dark, false))); set('--t-lit', url(plaque(gold, true)));
  }
  return { noise, cells, canvas, pixels, normals, map, planks, shipWood, grain, weave, sail, rope, brassBand, water, wake, paper, leather, gilt, chart, dress, torn, plaque, step };
})();
