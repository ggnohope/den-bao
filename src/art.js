/* ───────────── MÔ HÌNH ─────────────
   Everything on the table is built here from code: hulls, sails, dolls, lanterns, coins, textures.
   Kit merges painted parts into one mesh; a vertex colour above 1 glows. */
const FACTIONS = [
  { name: 'Đinh Ba', tone: 'đỏ', hex: '#c93a22', dark: '#6e1c10', sail: 'lateen', at: .34, size: .40,
    fill: 'M14.4 30V16C8.700 15.500 5.500 11.900 5.500 6.200V2.500L9.300 6.800C9.400 10.300 11.200 12.500 14.400 13V5.800L16 1l1.600 4.800V13c3.200-.5 5-2.700 5.100-6.200l3.800-4.300v3.700c0 5.700-3.200 9.300-8.900 9.800V30z' },
  { name: 'Mỏ Neo', tone: 'xanh dương', hex: '#2c6cb8', dark: '#143a66', sail: 'square', at: .5, size: .56,
    fill: 'M16 1.500a4.300 4.300 0 0 0-1.900 8.200V12H9v3.200h5.100v10.300c-3.600-.6-6.200-2.900-6.900-6l2.900.5L6 13.600 1.900 20l2.500-.4C5.200 26 10 30.500 16 30.500S26.800 26 27.600 19.600l2.500.4L26 13.600 21.900 20l2.900-.5c-.7 3.100-3.300 5.400-6.900 6V15.200H23V12h-5.100V9.700A4.300 4.300 0 0 0 16 1.500zm0 2.700a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200z' },
  { name: 'Mắt Thần', tone: 'xanh lá', hex: '#3a9862', dark: '#164a30', sail: 'junk', at: .5, size: .56, // the eyes painted on Vietnamese boats
    fill: 'M1 16C6.500 7.300 11 4.500 16 4.500S25.500 7.300 31 16C25.500 24.700 21 27.500 16 27.500S6.500 24.700 1 16zM16 8a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM16 11.200a4.800 4.800 0 1 1 0 9.600 4.800 4.800 0 0 1 0-9.600z' },
  { name: 'Trăng Khuyết', tone: 'tím', hex: '#9450ad', dark: '#4a2059', sail: 'claw', at: .68, size: .4,
    fill: 'M20.500 2.500A14 14 0 1 0 29.600 21 11.400 11.400 0 1 1 20.500 2.500z' },
];
const PAINT = { shell: '#f3e4c4', lamp: '#ffc45a', leaf: '#eeb23f', ink: '#24110f', lac: '#2b1216', hull: '#94592f', plank: '#a8703d', deck: '#c99a5c', keel: '#4a2718', iron: '#2a2523', rope: '#c9ab78' };
const DOLLS = [
  { coat: '#b5812a', trim: '#f0d48a', hat: 'tricorn', hatColor: '#352026', skin: '#dba577', hair: '#4a2a1a', look: 'goatee' },
  { coat: '#5d4a3f', trim: '#e2cfa6', hat: 'bandana', hatColor: '#e2cfa6', skin: '#bd8356', hair: '#2a1a14', look: 'patch' },
  { coat: '#4b6068', trim: '#d9a24a', hat: 'cone', hatColor: '#dcbb78', skin: '#b87b50', hair: '#ece6da', look: 'elder' },
  { coat: '#efe2c4', trim: '#2f4a66', hat: 'beanie', hatColor: '#8a4a2c', skin: '#e2b086', hair: '#6a4022', look: 'striped' },
  { coat: '#7d3a48', trim: '#f0dcae', hat: 'brim', hatColor: '#cba268', skin: '#d49c70', hair: '#231713', look: 'lady' },
  { coat: '#4f7567', trim: '#efe2c4', hat: 'none', hatColor: '#b5402a', skin: '#c08a5e', hair: '#1c1210', look: 'bald' },
];

const Art = (() => {
  const T = THREE, TAU = Math.PI * 2, rand = Engine.rng(77), TOP = .3; // TOP: height of the table above the water
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
  const tint = new T.Color();

  class Kit {
    constructor() { this.pos = []; this.nor = []; this.col = []; }
    // color: '#hex', or a function (face, x, y, z) → '#hex'; glow multiplies it past 1
    add(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], glow = 1, wear = .05 } = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo; if (!g.attributes.normal) g.computeVertexNormals();
      const m = new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), new T.Vector3(...[].concat(s, s, s).slice(0, 3))), nm = new T.Matrix3().getNormalMatrix(m);
      const a = g.attributes.position, b = g.attributes.normal, v = new T.Vector3(), n = new T.Vector3();
      for (let i = 0; i < a.count; i++) {
        if (i % 3 === 0) { tint.set(typeof color === 'function' ? color(i / 3, (a.getX(i) + a.getX(i + 1) + a.getX(i + 2)) / 3, (a.getY(i) + a.getY(i + 1) + a.getY(i + 2)) / 3, (a.getZ(i) + a.getZ(i + 1) + a.getZ(i + 2)) / 3) : color); tint.multiplyScalar(glow * (1 + (rand() - .5) * wear * 2)); }
        v.fromBufferAttribute(a, i).applyMatrix4(m); n.fromBufferAttribute(b, i).applyMatrix3(nm).normalize(); this.pos.push(v.x, v.y, v.z); this.nor.push(n.x, n.y, n.z); this.col.push(tint.r, tint.g, tint.b);
      }
      return this;
    }
    tris(points, color, opt) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3)); return this.add(g, color, opt); }
    done() {
      const g = new T.BufferGeometry(), set = (k, a) => g.setAttribute(k, new T.Float32BufferAttribute(a, 3)); set('position', this.pos); set('normal', this.nor); set('color', this.col); g.computeBoundingSphere(); return g;
    }
  }
  const box = (x, y, z) => new T.BoxGeometry(x, y, z), rod = (a, b, h, n = 10) => new T.CylinderGeometry(a, b, h, n), ball = (r, a = 14, b = 10) => new T.SphereGeometry(r, a, b);

  /* ── painted marks ── */
  function emblem(c, f, x, y, size, color) { c.save(); c.translate(x - size / 2, y - size / 2); c.scale(size / 32, size / 32); c.fillStyle = color; c.fill(new Path2D(f.fill), 'evenodd'); c.restore(); }
  const sailMaps = {};
  function sailMap(key) {
    if (sailMaps[key]) return sailMaps[key]; let c;
    if (key[0] === 'f') { const f = FACTIONS[key[1]]; c = Tex.sail(f.hex, f.dark, (g, N) => { if (f.sail === 'junk') { g.fillStyle = f.dark; for (let i = 1; i < 5; i++) g.fillRect(0, i * N / 5 - 7, N, 14); g.fillStyle = f.hex; g.beginPath(); g.ellipse(N / 2, N / 2, N * .31, N * .235, 0, 0, TAU); g.fill(); } emblem(g, f, N / 2 + 5, N * (1 - f.at) + 6, N * f.size, f.dark); emblem(g, f, N / 2, N * (1 - f.at), N * f.size, '#fff0cf'); }); }
    else { const n = key.slice(1), rich = +n > 5; c = Tex.sail('#f0dfb8', '#8a5f2c', (g, N) => {
      g.fillStyle = rich ? '#9c2f1c' : '#b5702c'; g.fillRect(0, 0, N, 44); g.fillRect(0, N - 44, N, 44); g.fillStyle = '#e9b64e'; g.fillRect(0, 44, N, 9); g.fillRect(0, N - 53, N, 9);
      const m = N / 2; g.beginPath(); g.arc(m, m, 172, 0, TAU); g.fillStyle = '#7a4212'; g.fill(); g.beginPath(); g.arc(m, m, 162, 0, TAU); g.fillStyle = '#eaa92e'; g.fill(); g.lineWidth = 7; g.strokeStyle = '#8f5216'; g.beginPath(); g.arc(m, m, 138, 0, TAU); g.stroke(); for (let i = 0; i < 40; i++) { g.save(); g.translate(m, m); g.rotate(i / 40 * TAU); g.fillStyle = '#8f5216'; g.fillRect(146, -3, 11, 6); g.restore(); }
      g.fillStyle = '#3b1a0a'; g.font = '800 268px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, m, m + 16);
    }); }
    return sailMaps[key] = Tex.map(c);
  }

  /* ── materials ── wooden parts get plank or grain detail from three sides, so no part needs its own unwrap */
  const painted = (detail, scale, rough) => {
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 }), u = { uDetail: { value: null }, uScale: { value: scale } }; m.userData.u = u; m.userData.make = () => { u.uDetail.value ??= Tex.map(detail(), { data: true }); };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vFace = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDetail; uniform float uScale; varying vec3 vAt, vFace;')
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 w3 = pow(abs(normalize(vFace)), vec3(5.)); w3 /= w3.x + w3.y + w3.z; vec3 at = vAt * uScale;
        vec3 det = texture2D(uDetail, at.zy).rgb * w3.x + texture2D(uDetail, at.xz).rgb * w3.y + texture2D(uDetail, at.xy).rgb * w3.z;
        float hot = max(vColor.r, max(vColor.g, vColor.b)); bool lit = hot > 1.;
        if (lit) diffuseColor.rgb = vColor.rgb / hot * .3; else { diffuseColor.rgb *= det.r * 1.32; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .16, .075) * det.r * 1.3, det.g * .62); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (.7 - det.r) * .7 + det.g * .3, .2, 1.);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = normalize(dFdx(-vViewPosition)), sy = normalize(dFdy(-vViewPosition)), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1) * faceDirection; vec2 dh = vec2(dFdx(det.r), dFdy(det.r)) * .85; normal = normalize(abs(dt) * normal - sign(dt) * (dh.x * r1 + dh.y * r2)); }`)
        .replace('#include <emissivemap_fragment>', 'if (lit) totalEmissiveRadiance += vColor.rgb * .34;');
    };
    m.customProgramCacheKey = () => 'painted'; return m;
  };
  const paint = painted(() => Tex.shipWood(), 2.1, .56), peg = painted(() => Tex.grain(), 1.7, .5);
  const metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .45 });
  const brass = new T.MeshStandardMaterial({ color: '#c9923f', roughness: .3, metalness: .9 });
  const gold = new T.MeshStandardMaterial({ color: '#ffc23d', roughness: .3, metalness: .8, emissive: '#6b3a00', emissiveIntensity: .5 });
  const sails = {}; let weaveMap;
  const sailMat = key => sails[key] ??= new T.MeshStandardMaterial({ map: sailMap(key), normalMap: weaveMap ??= Tex.map(Tex.weave(), { data: true, repeat: [3, 3] }), normalScale: new T.Vector2(.7, .7), roughness: .88, emissive: '#ffffff', emissiveMap: sailMap(key), emissiveIntensity: .17 });

  /* ── hull ── x runs stern → bow */
  function hull(k, L, W, D, c) {
    const N = 15, M = 13, ring = [];
    const half = t => W / 2 * (t < .45 ? mix(.72, 1, Math.sin(t / .45 * Math.PI / 2)) : Math.max(.03, Math.pow(1 - Math.pow((t - .45) / .55, 2.3), .62)));
    const top = t => D * (.55 + .42 * Math.pow(1 - t, 3) + .38 * Math.pow(t, 4)), low = t => -D * .45 + D * .75 * Math.pow(t, 6);
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), row = [];
      for (let j = 0; j < M; j++) { const a = j / (M - 1) * Math.PI; row.push([(t - .5) * L + (j > 1 && j < M - 2 ? 0 : t * t * .03 * L), top(t) + (low(t) - top(t)) * Math.pow(Math.sin(a), .75), half(t) * Math.cos(a)]); }
      ring.push(row);
    }
    const strip = [c.rail, c.band, c.side, c.side, c.keel, c.keel, c.keel, c.keel, c.side, c.side, c.band, c.rail], skin = new T.BufferGeometry(), idx = [];
    skin.setAttribute('position', new T.Float32BufferAttribute(ring.flat(2), 3));
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + M; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    skin.setIndex(idx); skin.computeVertexNormals(); k.add(skin, f => strip[Math.floor(f / 2) % (M - 1)], { wear: .02 });
    for (let i = 0; i < N - 1; i++) for (const [j, r, col] of [[0, .017, c.cap], [M - 1, .017, c.cap], [2, .011, c.cap], [M - 3, .011, c.cap]]) line(k, ring[i][j], ring[i + 1][j], r * (.7 + L * .22), col, 6);
    for (let j = 1; j < M - 1; j++) k.tris([ring[0][0], ring[0][j + 1], ring[0][j]], c.band);
    for (let i = 0; i < N - 1; i++) {
      const t = i / (N - 1), u = (i + 1) / (N - 1), f = (q, z, dy) => [(q - .5) * L, top(q) - dy, half(q) * z];
      k.tris([f(t, 1, 0), f(u, 1, 0), f(t, .84, D * .16), f(t, .84, D * .16), f(u, 1, 0), f(u, .84, D * .16)], c.rail);
      k.tris([f(t, -1, 0), f(t, -.84, D * .16), f(u, -1, 0), f(u, -1, 0), f(t, -.84, D * .16), f(u, -.84, D * .16)], c.rail);
      k.tris([f(t, .84, D * .16), f(u, .84, D * .16), f(t, -.84, D * .16), f(t, -.84, D * .16), f(u, .84, D * .16), f(u, -.84, D * .16)], PAINT.deck);
    }
    return { top, half, deck: t => top(t) - D * .16 };
  }

  /* ── sails ── each shape maps (u,v) in 0..1 to a point across and up the sail */
  const SHAPES = {
    square: (u, v) => [(u - .5) * (1 - v * .14), v],
    lateen: (u, v) => [(u - .5) * (1 - v) * 1.35 + v * .16 - .04, v * 1.18],
    junk: (u, v) => [(u - .5) * (.84 + .3 * v) + .02 * Math.cos(v * 5 * TAU) * Math.sign(u - .5), v * .94 + (u - .5) * .34 * (.3 + v)],
    claw: (u, v) => { const a = (u - .5) * 1.75, r = v * 1.12 * (1 - .42 * Math.cos(Math.PI * (u - .5))); return [Math.sin(a) * r * 1.1, Math.cos(a) * r * 1.12]; },
  };
  function sail(out, shape, x, y, w, h, yaw, belly = .2) {
    const nu = 10, nv = 9, f = SHAPES[shape], cs = Math.cos(yaw), sn = Math.sin(yaw);
    const at = (i, j) => { const u = i / nu, v = j / nv, [a, b] = f(u, v), g = belly * w * Math.sin(Math.PI * clamp(u, .02, .98)) * Math.sin(Math.PI * clamp(v * .92 + .08, 0, 1)); return { p: [x + g * cs + a * w * sn, y + b * h, a * w * cs - g * sn], uv: [u, v] }; };
    const put = (q, back) => { out.pos.push(q.p[0] + (back ? -.012 * cs : 0), q.p[1], q.p[2] + (back ? .012 * sn : 0)); out.uv.push(back ? 1 - q.uv[0] : q.uv[0], q.uv[1]); };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      // front faces +x (toward the bow); u runs left → right as seen from each side
      [a, c, b, b, c, d].forEach(q => put({ p: q.p, uv: [1 - q.uv[0], q.uv[1]] }, false));
      [a, b, c, b, d, c].forEach(q => put({ p: q.p, uv: [1 - q.uv[0], q.uv[1]] }, true));
    }
  }
  function sailGeometry(out) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out.pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(out.uv, 2)); g.computeVertexNormals(); return g; }
  const pennant = (k, x, y, len, color, yaw) => { const c = Math.cos(yaw) * len, s = -Math.sin(yaw) * len, h = len * .27; const a = [x, y + h, 0], b = [x, y - h, 0], t = [x + c, y, s]; k.tris([a, b, t, a, t, b], color, { glow: 1.12 }); };
  const line = (k, a, b, r = .0045, color = '#3a281c', n = 3) => { const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())); return k.add(rod(r, r, d.length() * 1.04, n), color, { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: [e.x, e.y, e.z] }); };
  const mast = (k, x, y, h, r = .028) => k.add(rod(r * .6, r, h), PAINT.plank, { p: [x, y + h / 2, 0] });

  /* ── ships ── yaw turns the sails on their masts so all of them catch the same wind */
  const cache = {};
  function merchant(g, yaw) {
    const key = `m${g}/${yaw.toFixed(2)}`; if (cache[key]) return cache[key];
    const L = 1.3 + g * .2, W = L * .37, D = .3 + g * .045, k = new Kit(), s = { pos: [], uv: [] };
    const h = hull(k, L, W, D, { rail: g > 5 ? '#8f2c1b' : '#7a4524', band: g > 5 ? '#a8351f' : '#c07a35', side: PAINT.hull, keel: PAINT.keel, cap: '#e0aa4c' });
    const at = t => (t - .5) * L;
    // stern castle with lit windows
    const cw = L * .22, ch = D * (.5 + g * .05), cy = h.deck(.1);
    k.add(box(cw, ch, W * .66), '#a2623a', { p: [at(.12), cy + ch / 2, 0] }).add(box(cw * 1.14, .05, W * .78), '#e4b155', { p: [at(.12), cy + ch + .02, 0] });
    for (const z of [-1, 0, 1]) k.add(box(.03, ch * .4, W * .12), PAINT.lamp, { p: [at(.12) - cw / 2 - .006, cy + ch * .52, z * W * .2], glow: 2.6 });
    for (const z of [-1, 1]) for (const x of [-.25, .25]) k.add(box(cw * .2, ch * .38, .03), PAINT.lamp, { p: [at(.12) + x * cw, cy + ch * .52, z * W * .33], glow: 2.4 });
    if (g > 5) k.add(box(cw * .7, ch * .5, W * .5), '#b06c3e', { p: [at(.1), cy + ch * 1.28, 0] }).add(box(cw * .84, .05, W * .62), '#e4b155', { p: [at(.1), cy + ch * 1.55, 0] });
    k.add(rod(.02, .03, L * .3, 6), PAINT.plank, { p: [at(1.06), h.top(1) + .06, 0], r: [0, 0, -1.15] });
    const masts = g <= 3 ? [.52] : g <= 5 ? [.38, .72] : [.3, .54, .79], sw = W * (g <= 3 ? 1.55 : 1.42);
    masts.forEach((t, i) => {
      const y = h.deck(t), mh = L * (.62 + (i === (masts.length > 1 ? 1 : 0) ? .1 : 0)), big = mh * .56;
      mast(k, at(t), y, mh);
      sail(s, 'square', at(t) + .04, y + mh * .2, sw, big, yaw);
      for (const e of [.2, .76]) k.add(rod(.014, .014, sw * 1.04, 5), PAINT.keel, { p: [at(t) + .02, y + mh * e, 0], r: [Math.PI / 2, 0, -yaw] });
      pennant(k, at(t), y + mh + .02, .2 + g * .012, '#e4b155', yaw + .5);
    });
    // rigging, stern lantern, railings, figurehead
    masts.forEach((t, i) => { const y = h.deck(t), mh = L * (.62 + (i === (masts.length > 1 ? 1 : 0) ? .1 : 0)); for (const z of [-1, 1]) for (const q of [-.09, .02]) line(k, [at(t), y + mh * .86, 0], [at(t + q - .03), h.top(t + q), z * h.half(t + q) * .96]); });
    line(k, [at(masts.at(-1)), h.deck(masts.at(-1)) + L * .55, 0], [at(1.17), h.top(1) + .15, 0]);
    const roof = cy + ch * (g > 5 ? 1.6 : 1.04); for (let i = 0; i < 4; i++) for (const z of [-1, 1]) k.add(rod(.012, .012, .09, 5), '#e4b155', { p: [at(.12) + (i / 3 - .5) * cw * .9, roof + .045 - (g > 5 ? ch * .52 : 0), z * W * .36] });
    k.add(rod(.012, .012, .2, 5), PAINT.iron, { p: [at(.12) - cw * .42, roof + .08, 0] }).add(box(.075, .1, .075), PAINT.lamp, { p: [at(.12) - cw * .42, roof + .2, 0], glow: 3 }).add(rod(.01, .06, .04, 6), PAINT.iron, { p: [at(.12) - cw * .42, roof + .27, 0] });
    k.add(ball(.055, 8, 6), PAINT.leaf, { p: [at(1.01), h.top(1) - .02, 0], glow: 1.25 }).add(box(cw * 1.02, ch * .16, W * .68), g > 5 ? '#a63a26' : '#7d4a2a', { p: [at(.12), cy + ch * .14, 0] });
    // cargo grows with the gold on board
    const spots = [[.26, .18], [.26, -.2], [.46, .22], [.46, -.22], [.62, .2], [.62, -.18], [.88, 0], [.38, .24], [.68, -.05]];
    for (let i = 0; i < Math.min(spots.length, g + 1); i++) {
      const [t, z] = spots[i], y = h.deck(t), zz = z * W * 1.15, kind = i % 3;
      if (kind === 0) k.add(rod(.055, .055, .13, 8), '#b8793f', { p: [at(t), y + .065, zz] }).add(rod(.058, .058, .025, 8), PAINT.iron, { p: [at(t), y + .065, zz] });
      else if (kind === 1) k.add(box(.13, .12, .12), '#cf9a5a', { p: [at(t), y + .06, zz], r: [0, i, 0] }).add(box(.135, .02, .125), '#8a5a2e', { p: [at(t), y + .06, zz], r: [0, i, 0] });
      else k.add(ball(.075, 7, 5), '#d9c08c', { p: [at(t), y + .05, zz], s: [1, .8, 1] });
    }
    return cache[key] = { body: k.done(), sail: sailGeometry(s), mat: sailMat('m' + g), L, W, height: L * .72 + D, deck: h.deck(.5), castle: [at(.12), cy + ch * (g > 5 ? 1.55 : 1) + .03, 0], hold: [at(.63), h.deck(.63)] };
  }
  function pirate(color, v, yaw) {
    const key = `p${color}${v}/${yaw.toFixed(2)}`; if (cache[key]) return cache[key];
    const f = FACTIONS[color], L = .82 + v * .16, W = L * .36, D = .24 + v * .03, k = new Kit(), s = { pos: [], uv: [] };
    const h = hull(k, L, W, D, { rail: '#3a2219', band: f.hex, side: f.dark, keel: '#20120d', cap: f.hex }), at = t => (t - .5) * L;
    k.add(box(L * .17, D * .4, W * .6), '#3a221a', { p: [at(.1), h.deck(.1) + D * .2, 0] }).add(box(.02, D * .16, W * .3), PAINT.lamp, { p: [at(.1) - L * .087, h.deck(.1) + D * .2, 0], glow: 2.4 });
    for (let i = 0; i < v; i++) for (const z of [-1, 1]) k.add(rod(.018, .022, .1, 6), PAINT.iron, { p: [at(.34 + i * .13), h.top(.4) - .05, z * h.half(.34 + i * .13) * .98], r: [Math.PI / 2, 0, 0] });
    const masts = v <= 2 ? [.5] : [.34, .68], tall = L * (v <= 2 ? .95 : .9);
    masts.forEach((t, i) => {
      const y = h.deck(t), m = tall * (i ? .82 : 1), w = W * (v <= 2 ? 2 : 1.75) * (i ? .85 : 1);
      mast(k, at(t), y, m, .022);
      if (f.sail === 'square') { sail(s, 'square', at(t) + .03, y + m * .1, w, m * .5, yaw); sail(s, 'square', at(t) + .03, y + m * .63, w * .7, m * .26, yaw); }
      else sail(s, f.sail, at(t) + .03, y + m * (f.sail === 'claw' ? .02 : .12), w * (f.sail === 'claw' ? 1.02 : 1.05), m * (f.sail === 'claw' ? .84 : .72), yaw);
    });
    masts.forEach((t, i) => { const y = h.deck(t), m = tall * (i ? .82 : 1); for (const z of [-1, 1]) line(k, [at(t), y + m * .9, 0], [at(t - .06), h.top(t), z * h.half(t) * .96], .004); });
    k.add(rod(.014, .02, L * .24, 5), PAINT.plank, { p: [at(1.05), h.top(1) + .04, 0], r: [0, 0, -1.2] });
    // one pale pennant per point of strength
    const y0 = h.deck(masts[0]) + tall;
    k.add(rod(.012, .012, v * .13 + .05, 5), PAINT.plank, { p: [at(masts[0]), y0 + v * .065, 0] });
    for (let i = 0; i < v; i++) pennant(k, at(masts[0]), y0 + .06 + i * .13, .25, PAINT.shell, .35);
    return cache[key] = { body: k.done(), sail: sailGeometry(s), mat: sailMat('f' + color), L, W, height: y0 + v * .13, deck: h.deck(.3), castle: [at(.12), h.deck(.1) + D * .4, 0] };
  }

  /* ── dolls ── turned, painted wooden pegs with a face each */
  function doll({ coat, trim, hat, hatColor, skin, hair, look }) {
    const k = new Kit(), pts = new T.CatmullRomCurve3([[.02, 0], [.27, .005], [.285, .06], [.225, .15], [.25, .31], [.235, .46], [.155, .57], [.1, .64]].map(p => new T.Vector3(...p, 0))).getPoints(30).map(p => new T.Vector2(Math.max(.001, p.x), p.y)), dark = '#1d110d';
    k.add(new T.LatheGeometry(pts, 26), (i, x, y, z) => { const v = z > .06 && y > .27 && Math.abs(x) < (y - .24) * .34; if (y < .075) return trim; if (y > .2 && y < .25) return '#3a2016'; if (look === 'striped') return Math.floor(y / .052) % 2 ? coat : trim; if (v) return '#f1e6cf'; return coat; }, { wear: .03 });
    k.add(box(.075, .06, .03), PAINT.leaf, { p: [0, .225, .235], glow: 1.05 }); if (look !== 'striped') for (const y of [.33, .4]) k.add(ball(.016, 8, 6), PAINT.leaf, { p: [.085, y, .222] });
    k.add(ball(.205, 24, 18), skin, { p: [0, .755, 0], wear: 0 }).add(ball(.036, 10, 8), skin, { p: [0, .735, .203], wear: 0 });
    for (const x of [-1, 1]) { k.add(ball(.038, 10, 8), skin, { p: [x * .2, .75, 0], wear: 0, s: [.6, 1, .8] }).add(ball(.034, 10, 8), '#d2705a', { p: [x * .115, .69, .155], s: [1, .7, .35], wear: 0 }); if (look === 'patch' && x === 1) continue; k.add(ball(.031, 12, 10), dark, { p: [x * .075, .775, .178], wear: 0 }).add(ball(.009, 6, 6), '#ffffff', { p: [x * .075 + .01, .787, .207], wear: 0, glow: 1.02 }).add(box(.062, .014, .02), hair, { p: [x * .078, .822, .183], r: [0, 0, x * -.12] }); }
    k.add(new T.TorusGeometry(.042, .008, 6, 12, Math.PI), '#6a2c1e', { p: [0, .69, .194], r: [.25, 0, Math.PI] });
    if (look === 'patch') k.add(rod(.045, .045, .02, 14), dark, { p: [.075, .775, .185], r: [Math.PI / 2, 0, -.3] }).add(new T.TorusGeometry(.207, .008, 6, 26), dark, { p: [0, .79, 0], r: [1.25, .28, 0] }).add(ball(.19, 18, 12), '#8f6242', { p: [0, .725, .02], s: [1, .82, .98], wear: .12 });
    if (look === 'elder' || look === 'sea') { const c = look === 'sea' ? hair : '#f2ede2'; k.add(ball(.15, 16, 12), c, { p: [0, .62, .105], s: [1, 1.05, .72], wear: .04 }).add(ball(.09, 12, 10), c, { p: [0, .5, .15], s: [.8, 1.2, .6], wear: .04 }); for (const x of [-1, 1]) k.add(ball(.05, 10, 8), c, { p: [x * .05, .7, .2], s: [1.25, .5, .6], r: [0, 0, x * -.35], wear: .03 }); }
    if (look === 'goatee') k.add(ball(.04, 10, 8), hair, { p: [0, .605, .16], s: [.8, 1.1, .7] });
    if (look === 'lady') { k.add(ball(.225, 20, 14), hair, { p: [0, .765, -.045], wear: .04 }).add(ball(.085, 12, 10), hair, { p: [.15, .56, -.09], s: [.8, 1.7, .8] }); for (const x of [-1, 1]) k.add(ball(.02, 8, 8), PAINT.leaf, { p: [x * .215, .685, .02], glow: 1.05 }); }
    else if (look === 'bald') { // no hat: a big moustache, an earring and a red neckerchief
      for (const x of [-1, 1]) k.add(ball(.06, 12, 10), hair, { p: [x * .062, .695, .185], s: [1.5, .62, .6], r: [0, 0, x * -.42], wear: .04 }).add(ball(.032, 10, 8), hair, { p: [x * .15, .672, .16], s: [1.2, .7, .7], r: [0, 0, x * .5] });
      k.add(new T.TorusGeometry(.034, .009, 8, 16), PAINT.leaf, { p: [.216, .69, .02], r: [0, 1.2, 0], glow: 1.05 }).add(new T.TorusGeometry(.135, .045, 10, 24), hatColor, { p: [0, .575, .01], r: [Math.PI / 2 + .1, 0, 0] }).add(new T.ConeGeometry(.1, .17, 4), hatColor, { p: [0, .5, .19], r: [Math.PI + .25, .78, 0], s: [1, 1, .4] });
    } else if (look !== 'patch') k.add(new T.SphereGeometry(.214, 20, 12, 0, TAU, 0, 1.75), hair, { p: [0, .76, -.022], r: [-.42, 0, 0], wear: .05 });
    if (look === 'gentle') for (const x of [-1, 1]) for (const y of [.7, .77]) k.add(rod(.035, .035, .1, 10), '#f4f0e6', { p: [x * .2, y, -.03], r: [Math.PI / 2, 0, 0] });
    if (hat === 'tricorn') { k.add(ball(.165, 18, 12), hatColor, { p: [0, .93, 0], s: [1, .8, 1] }).add(rod(.2, .21, .035, 24), hatColor, { p: [0, .875, 0] });
      // three upturned flaps meeting in points, each edged with braid
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + Math.PI, at = (t, o, y) => { const b = a + t * 1.047, r = o * (1 + .62 * Math.pow(Math.abs(t), 2.2)); return [Math.sin(b) * r, y + .05 * (1 - t * t) * (y > .9 ? 1 : 0), Math.cos(b) * r]; }; for (let j = -6; j < 6; j++) { const t = j / 6, u = (j + 1) / 6, l = [at(t, .2, .875), at(u, .2, .875), at(t, .275, .965), at(u, .275, .965)]; k.tris([l[0], l[1], l[2], l[1], l[3], l[2]], hatColor).tris([l[0], l[2], l[1], l[1], l[2], l[3]], hatColor); line(k, l[2], l[3], .008, trim, 5); } } }
    if (hat === 'bandana') { k.add(new T.SphereGeometry(.219, 24, 12, 0, TAU, 0, 1.42), (i, x, y, z) => (Math.hypot((x * 9 + 90) % 1 - .5, (z * 9 + 90) % 1 - .5) < .3 ? '#8a3324' : hatColor), { p: [0, .768, -.005], r: [-.18, 0, 0] }).add(new T.TorusGeometry(.214, .02, 8, 26), '#8a3324', { p: [0, .805, 0], r: [Math.PI / 2 - .18, 0, 0] }); for (const q of [-.5, .3]) k.add(box(.05, .17, .02), hatColor, { p: [-.17, .7, -.13], r: [.3, .6, q] }); }
    if (hat === 'cone') k.add(new T.ConeGeometry(.37, .24, 32, 9, false), (i, x, y) => (Math.floor((y + .12) / .0267) % 2 ? hatColor : '#c79f56'), { p: [0, .985, 0], wear: .06 }).add(new T.TorusGeometry(.366, .012, 6, 32), '#9c7434', { p: [0, .866, 0], r: [Math.PI / 2, 0, 0] });
    if (hat === 'beanie') k.add(new T.SphereGeometry(.224, 24, 14, 0, TAU, 0, 1.5), (i, x) => (Math.floor((Math.atan2(x, .1) + 9) * 6) % 2 ? hatColor : '#7a3f24'), { p: [0, .79, -.008], r: [-.12, 0, 0] }).add(new T.TorusGeometry(.205, .042, 10, 26), '#efe0ba', { p: [0, .84, -.004], r: [Math.PI / 2 - .12, 0, 0], wear: .1 }).add(ball(.062, 12, 10), '#efe0ba', { p: [0, 1.03, -.03], wear: .12 });
    if (hat === 'brim') k.add(new T.CylinderGeometry(.36, .37, .022, 32), (i, x, y, z) => (Math.floor(Math.hypot(x, z) / .03) % 2 ? hatColor : '#b58a4e'), { p: [0, .885, 0] }).add(ball(.19, 20, 12), hatColor, { p: [0, .92, 0], s: [1, .85, 1] }).add(rod(.196, .2, .05, 24), '#8d2f22', { p: [0, .92, 0] }).add(ball(.03, 8, 8), '#8d2f22', { p: [.18, .93, .09] });
    if (hat === 'admiral') { k.add(ball(.19, 18, 12), hatColor, { p: [0, .9, 0], s: [1, .7, 1] }); for (const z of [-1, 1]) k.add(new T.CylinderGeometry(.31, .31, .035, 26, 1, false, -Math.PI / 2, Math.PI), hatColor, { p: [0, .855, z * .1], r: [-Math.PI / 2, 0, 0], s: [1, 1, .8] }).add(new T.TorusGeometry(.31, .014, 6, 26, Math.PI), PAINT.leaf, { p: [0, .855, z * .118], glow: 1.1, s: [1, .8, 1] }); k.add(rod(.05, .05, .02, 16), PAINT.leaf, { p: [0, 1.0, .128], r: [Math.PI / 2, 0, 0], glow: 1.1 }); for (const x of [-1, 1]) k.add(rod(.085, .085, .04, 14), PAINT.leaf, { p: [x * .2, .535, 0], r: [0, 0, x * -.4], glow: 1.05 }); }
    return k.done();
  }
  const captainDoll = c => cache['cap' + c] ??= doll({ coat: FACTIONS[c].hex, trim: PAINT.leaf, hat: 'tricorn', hatColor: FACTIONS[c].dark, skin: '#d39a6c', hair: ['#1f1512', '#6a3a1c', '#33201a', '#8a8078'][c], look: 'sea' });
  const admiralDoll = () => cache.adm ??= doll({ coat: '#26385c', trim: PAINT.leaf, hat: 'admiral', hatColor: '#182540', skin: '#e0b089', hair: '#f4f0e6', look: 'gentle' });

  /* ── đèn bão ── */
  function glowTexture() { const c = Tex.canvas(128, 128), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.45)'); r.addColorStop(.6, 'rgba(255,255,255,.1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return Tex.map(c); }
  let glowMap; const glow = () => glowMap ??= glowTexture();
  function lantern() {
    const k = new Kit(), g = new T.Group(), c = '#8f2d1c', m = '#d39a45';
    k.add(rod(.27, .31, .13, 14), c, { p: [0, .065, 0] }).add(rod(.2, .27, .06, 14), c, { p: [0, .16, 0] }).add(rod(.12, .15, .07, 12), m, { p: [0, .215, 0] })
      .add(rod(.13, .17, .09, 12), c, { p: [0, .79, 0] }).add(rod(.17, .17, .03, 12), m, { p: [0, .735, 0] }).add(rod(.07, .12, .08, 10), c, { p: [0, .87, 0] }).add(rod(.13, .06, .03, 10), c, { p: [0, .925, 0] });
    for (const x of [-1, 1]) k.add(rod(.022, .022, .74, 6), m, { p: [x * .26, .5, 0] }).add(rod(.022, .022, .14, 6), m, { p: [x * .2, .87, 0], r: [0, 0, x * 1.1] });
    for (const y of [.34, .6]) k.add(new T.TorusGeometry(.205, .009, 5, 18), m, { p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
    k.add(new T.TorusGeometry(.24, .013, 5, 18, Math.PI), m, { p: [0, .9, 0] });
    const body = new T.Mesh(k.done(), metal); body.castShadow = true;
    const glassMat = new T.MeshStandardMaterial({ color: '#d9e6dc', transparent: true, opacity: .28, roughness: .1, emissive: '#ffb142', emissiveIntensity: 0, depthWrite: false });
    const glass = new T.Mesh(new T.LatheGeometry([[.12, .24], [.19, .32], [.205, .46], [.17, .6], [.12, .73]].map(p => new T.Vector2(...p)), 14), glassMat);
    const flameMat = new T.MeshBasicMaterial({ color: new T.Color('#ffd27a').multiplyScalar(2) }), flame = new T.Mesh(ball(.055, 8, 8), flameMat); flame.scale.set(1, 2.1, 1); flame.position.y = .42;
    const halo = new T.Sprite(new T.SpriteMaterial({ map: glow(), color: '#ffac3d', transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); halo.position.y = .48; halo.scale.setScalar(3);
    g.add(body, glass, flame, halo);
    let lit = 0; // eased 0..1
    return { g, set(target, dt) { lit += (target - lit) * Math.min(1, dt * 9); flame.visible = lit > .05; flame.scale.set(lit, 2.1 * lit, lit); glassMat.emissiveIntensity = lit * 1.5; glassMat.opacity = .28 + lit * .4; halo.material.opacity = lit * .75; halo.visible = lit > .02; } };
  }

  /* ── table ── walnut planks, a brass bearing ring, a rope border, a chart and tools */
  // The pond is a rounded rectangle (|x/A|^P + |z/B|^P = 1), so it fills the screen better than an oval
  const P = 3.4, reach = (c, s) => 1 / Math.pow(Math.pow(Math.abs(c), P) + Math.pow(Math.abs(s), P), 1 / P);
  const edge = (x, z, A, B) => Math.pow(Math.abs(x / A), P) + Math.pow(Math.abs(z / B), P); // 1 on the rim
  function rimAt(A, B, t) { // point and outward normal in direction t
    const c = Math.cos(t), s = Math.sin(t), k = reach(c, s), x = c * k, z = s * k, nx = Math.sign(x) * Math.pow(Math.abs(x), P - 1) / A, nz = Math.sign(z) * Math.pow(Math.abs(z), P - 1) / B, l = Math.hypot(nx, nz);
    return { x: x * A, z: z * B, nx: nx / l, nz: nz / l };
  }
  function rim(A, B, n) { // n points evenly spaced along the rim, starting in the east and running clockwise seen from above
    const fine = Array.from({ length: 1441 }, (_, i) => rimAt(A, B, i / 1440 * TAU)), run = [0]; for (let i = 1; i < fine.length; i++) run.push(run[i - 1] + Math.hypot(fine[i].x - fine[i - 1].x, fine[i].z - fine[i - 1].z));
    const out = []; let j = 0; for (let i = 0; i < n; i++) { const d = i / n * run.at(-1); while (run[j + 1] < d) j++; const f = (d - run[j]) / (run[j + 1] - run[j]), a = fine[j], b = fine[j + 1], q = { x: mix(a.x, b.x, f), z: mix(a.z, b.z, f), nx: mix(a.nx, b.nx, f), nz: mix(a.nz, b.nz, f) }, l = Math.hypot(q.nx, q.nz); q.nx /= l; q.nz /= l; out.push(q); }
    out.length_ = run.at(-1); return out;
  }
  let stuff; // textures and materials shared by every table size
  function materials() {
    if (stuff) return stuff; paint.userData.make(); peg.userData.make();
    const w = Tex.planks(1024, 1024, 6, 7, '#2b1509', '#6b3d22', '#a9713f'), rep = [.13, .13], rp = Tex.rope(), band = Tex.brassBand(), pap = Tex.map(Tex.paper(), { repeat: [2, 1] });
    return stuff = { woodCanvas: w.color, wood: new T.MeshStandardMaterial({ map: Tex.map(w.color, { repeat: rep }), normalMap: Tex.map(w.normal, { data: true, repeat: rep }), normalScale: new T.Vector2(1.1, 1.1), roughnessMap: Tex.map(w.rough, { data: true, repeat: rep }), roughness: 1, metalness: 0 }),
      rope: new T.MeshStandardMaterial({ map: Tex.map(rp.color, { repeat: [150, 1] }), normalMap: Tex.map(rp.normal, { data: true, repeat: [150, 1] }), roughness: .95 }), coil: new T.MeshStandardMaterial({ map: Tex.map(rp.color, { repeat: [26, 1] }), normalMap: Tex.map(rp.normal, { data: true, repeat: [26, 1] }), roughness: .95 }),
      band: new T.MeshStandardMaterial({ map: Tex.map(band), bumpMap: Tex.map(band, { data: true }), bumpScale: 1.6, roughness: .38, metalness: .72 }), chart: new T.MeshStandardMaterial({ map: Tex.map(Tex.chart(1024, 768)), roughness: .93 }), paper: new T.MeshStandardMaterial({ map: pap, roughness: .93, side: T.DoubleSide }) };
  }
  function strip(A, B, w0, w1, y, n = 220, drop = 0) { // flat ring along the rim; its picture reads upright from the near side. drop: hang down as a wall instead
    const pos = [], uv = [], idx = [], nor = [], R = rim(A, B, n); for (let i = 0; i <= n; i++) { const { x, z, nx, nz } = R[i % n]; for (const [w, v] of [[w0, 1], [w1, 0]]) { pos.push(x + nx * w, y - (v ? 0 : drop), z + nz * w); uv.push(1 - i / n, v); drop ? nor.push(-nx, 0, -nz) : nor.push(0, 1, 0); } if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  const around = (A, B, w, y) => new T.CatmullRomCurve3(rim(A, B, 96).map(q => new T.Vector3(q.x + q.nx * w, y, q.z + q.nz * w)), true);
  function compass() { const g = new T.Group(), c = Tex.canvas(256, 256), x = c.getContext('2d'); x.drawImage(Tex.paper(256, 256, 171), 0, 0); x.translate(128, 128); x.strokeStyle = x.fillStyle = '#3d1a0e'; for (let i = 0; i < 72; i++) { x.save(); x.rotate(i / 72 * TAU); x.fillRect(100, -1, i % 6 ? 8 : 16, 2); x.restore(); } for (let i = 0; i < 8; i++) { x.save(); x.rotate(i / 8 * TAU); const l = i % 2 ? 52 : 88; x.fillStyle = i ? '#3d1a0e' : '#a32a19'; x.beginPath(); x.moveTo(0, -l); x.lineTo(12, 0); x.lineTo(0, 0); x.fill(); x.fillStyle = '#c79a5a'; x.beginPath(); x.moveTo(0, -l); x.lineTo(-12, 0); x.lineTo(0, 0); x.fill(); x.restore(); }
    const add = (geo, m, y, r) => { const q = new T.Mesh(geo, m); q.position.y = y; if (r) q.rotation.x = r; q.castShadow = q.receiveShadow = true; g.add(q); return q; }; add(rod(.5, .54, .2, 40), brass, .1); add(new T.TorusGeometry(.49, .05, 10, 40), brass, .21, Math.PI / 2); add(new T.CircleGeometry(.45, 40), new T.MeshStandardMaterial({ map: Tex.map(c), roughness: .5 }), .206, -Math.PI / 2); return g; }
  function table(A, B, padX, padZ, tall) {
    const g = new T.Group(), M = materials(), put = (geo, mat, cast = true) => { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
    const shape = new T.Shape(), n = 80, ox = A + padX, oz = B + padZ, pw = .34;
    for (let i = 0; i <= n; i++) { const t = i / n * TAU, c = Math.cos(t), s = Math.sin(t), x = Math.sign(c) * Math.pow(Math.abs(c), pw) * ox, y = Math.sign(s) * Math.pow(Math.abs(s), pw) * oz; i ? shape.lineTo(x, y) : shape.moveTo(x, y); }
    shape.holes.push(new T.Path(rim(A, B, 120).map(q => new T.Vector2(q.x, q.z)).reverse()));
    const top = put(new T.ExtrudeGeometry(shape, { depth: .7, bevelEnabled: true, bevelThickness: .12, bevelSize: .12, bevelOffset: -.12, bevelSegments: 3, curveSegments: 1 }), M.wood, false); top.rotation.x = -Math.PI / 2; top.position.y = TOP - .82;
    put(new T.TubeGeometry(around(A, B, .03, TOP), 150, .11, 10, true), brass); put(strip(A, B, .1, .74, TOP + .014), M.band, false); put(new T.TubeGeometry(around(A, B, .86, TOP + .05), 170, .115, 9, true), M.rope);
    const wall = new T.Mesh(strip(A, B, 0, 0, TOP, 160, .9), new T.MeshStandardMaterial({ color: '#5a3a1c', roughness: .45, metalness: .5, side: T.DoubleSide })); g.add(wall);
    // the chart lies under the discard pile; tools stand in the far corners
    const lay = (m, x, z, r, y = .008) => { m.position.set(x, TOP + y, z); m.rotation.y = r; return m; }, cx = tall ? ox - 1.5 : ox - 2.1, cz = tall ? oz - 1.3 : oz - 1.5;
    const sheet = new T.PlaneGeometry(4.6, 3.45, 16, 12).rotateX(-Math.PI / 2), sp = sheet.attributes.position; for (let i = 0; i < sp.count; i++) { const u = sp.getX(i) / 2.3, v = sp.getZ(i) / 1.72; sp.setY(i, Math.pow(Math.max(0, Math.abs(u) - .72) / .28, 2) * .16 + Math.pow(Math.max(0, Math.abs(v) - .8) / .2, 2) * .07); } sheet.computeVertexNormals();
    const big = lay(put(sheet, M.chart), -cx + .4, cz - .1, tall ? .5 : .24, .012); if (tall) big.scale.setScalar(.7);
    const dial = compass(); dial.position.set(cx + .3, TOP, -cz + .1); dial.rotation.y = .5; dial.scale.setScalar(tall ? .75 : 1); g.add(dial);
    for (let i = 0; i < 5; i++) { const q = put(new T.TorusGeometry(.62 - (i % 2) * .05 - (i > 2 ? .22 : 0), .1, 8, 40), M.coil); q.rotation.x = Math.PI / 2; q.position.set(-cx - .2, TOP + .1 + (i % 3) * .17, -cz - .05); if (tall) q.scale.setScalar(.75); }
    const roll = put(new T.CylinderGeometry(.17, .17, 2.5, 20, 1, false), M.paper); roll.rotation.set(Math.PI / 2, 0, tall ? .5 : 1.15); roll.position.set(cx - (tall ? .5 : 1.4), TOP + .17, -cz - .2); if (tall) roll.scale.setScalar(.7); const tie = put(new T.TorusGeometry(.18, .028, 8, 20), new T.MeshStandardMaterial({ color: '#8d2a1a', roughness: .8 })); tie.position.copy(roll.position); tie.rotation.set(0, (tall ? .5 : 1.15), 0); if (tall) tie.scale.setScalar(.7);
    return g;
  }

  /* ── biển ── carved, lacquered water: facets come from flat shading over moving vertices */
  const WAVES = [[1.05, .35, .85, .034], [-.45, 1.65, 1.15, .024], [2.3, -1.9, 1.7, .011]]; // kx, kz, speed, height
  const waterUniforms = { uTime: { value: 0 }, uCalm: { value: 1 }, uSize: { value: new T.Vector2(9, 5.6) }, uNorm: { value: null }, uFoam: { value: null } };
  const waterMaps = () => { if (waterUniforms.uNorm.value) return; const w = Tex.water(); waterUniforms.uNorm.value = Tex.map(w.normal, { data: true }); waterUniforms.uFoam.value = Tex.map(w.foam, { data: true }); };
  function waterHeight(x, z) {
    const t = waterUniforms.uTime.value, A = waterUniforms.uSize.value.x, B = waterUniforms.uSize.value.y, e = Math.min(1, Math.max(0, 1 - edge(x, z, A, B)) * 4 + .15);
    let h = 0; for (const [kx, kz, s, a] of WAVES) h += Math.sin(x * kx + z * kz + t * s) * a; return h * e * waterUniforms.uCalm.value;
  }
  function sea(A, B) {
    waterUniforms.uSize.value.set(A, B);
    const nx = Math.round(A * 5), nz = Math.round(B * 5), g = new T.PlaneGeometry(2, 2, nx, nz), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i), r = Math.max(Math.abs(u), Math.abs(v)), k = r ? reach(u / r, v / r) : 0; p.setXYZ(i, u * k * A, 0, -v * k * B); }
    waterMaps(); const m = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .2, metalness: 0 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, waterUniforms);
      const sum = f => WAVES.map(([a, b, c, d], i) => f(`w${i}`, d.toFixed(4), a.toFixed(3), b.toFixed(3))).join(' + ');
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uCalm; uniform vec2 uSize; varying vec3 vSea; varying float vEdge;')
        .replace('#include <beginnormal_vertex>', `vec2 q = abs(position.xz / uSize); vEdge = pow(q.x, ${P.toFixed(1)}) + pow(q.y, ${P.toFixed(1)}); float e = min(1., max(0., 1. - vEdge) * 4. + .15) * uCalm;
        ${WAVES.map(([a, b, c], i) => `float w${i} = position.x*${a.toFixed(3)} + position.z*${b.toFixed(3)} + uTime*${c.toFixed(3)};`).join(' ')}
        vec3 objectNormal = normalize(vec3(-(${sum((w, d, a) => `cos(${w})*${d}*${a}`).replaceAll('*-', '*-')}) * e, 1., -(${sum((w, d, a, b) => `cos(${w})*${d}*(${b})`)}) * e));`)
        .replace('#include <begin_vertex>', `float hh = ${sum((w, d) => `sin(${w})*${d}`)}; vec3 transformed = position + vec3(0., hh * e, 0.); vSea = vec3(position.x, hh, position.z);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime, uCalm; uniform sampler2D uNorm, uFoam; varying vec3 vSea; varying float vEdge;')
        .replace('#include <color_fragment>', `vec2 p2 = vSea.xz; vec3 n1 = texture2D(uNorm, p2 * .085 + uTime * vec2(.0075, .0045)).xyz * 2. - 1., n2 = texture2D(uNorm, p2.yx * .19 + uTime * vec2(-.011, .009)).xyz * 2. - 1.;
        vec2 rip = n1.xy * .62 + n2.yx * .42; float k = smoothstep(-.06, .06, vSea.y), cloud = texture2D(uFoam, p2 * .035 + uTime * .002).g, shore = vEdge + (cloud - .5) * .10;
        vec3 paintC = mix(vec3(.0025, .022, .034), vec3(.008, .078, .092), .12 + k * .38 + smoothstep(.1, 1., vEdge) * .30 + (cloud - .5) * .5);
        float lace = texture2D(uFoam, p2 * .17 + rip * .035 + uTime * vec2(.003, -.004)).r, foam = clamp(lace * (smoothstep(.80, 1., shore) * 1.35 + smoothstep(.66, .98, cloud + k * .16) * .16), 0., 1.);
        diffuseColor.rgb = mix(paintC, vec3(.50, .62, .58), foam);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.17, .85, foam);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(rip.x * .62, 0., rip.y * .62, 0.)).xyz);');
    };
    const mesh = new T.Mesh(g, m); mesh.receiveShadow = true; return mesh;
  }

  /* ── đêm ── */
  function night() {
    waterMaps();
    const g = new T.Group(), dir = new T.Vector3(-.50, .062, -1).normalize();
    const sky = new T.Mesh(new T.SphereGeometry(150, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { moon: { value: dir } },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 moon; float h(vec3 p){ return fract(sin(dot(p, vec3(12.9,78.2,37.7)))*43758.5); }
        void main(){ vec3 v = normalize(d); float y = max(v.y, 0.); vec3 c = mix(vec3(.010,.026,.036), vec3(.0016,.0028,.008), smoothstep(0.,.30,y));
        float a = dot(v, moon); c += vec3(.95,.86,.66) * smoothstep(.99972,.99980,a) + vec3(.10,.09,.065) * pow(max(a,0.), 160.) + vec3(.012,.018,.020) * pow(max(a,0.), 9.);
        vec3 q = floor(v * 95.); float s = h(q); c += step(.9965, s) * smoothstep(.03,.3,y) * smoothstep(.5,.1,length(fract(v*95.)-.5)) * vec3(.75,.8,.85); gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }` }));
    const sea = new T.Mesh(new T.CircleGeometry(150, 48), new T.ShaderMaterial({ uniforms: { t: waterUniforms.uTime, moon: { value: dir }, uNorm: waterUniforms.uNorm },
      vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec3 w; uniform float t; uniform vec3 moon; uniform sampler2D uNorm;
        void main(){ vec3 v = normalize(w - cameraPosition); float d = length(w.xz), far = smoothstep(12., 110., d);
        vec3 a = texture2D(uNorm, w.xz * .022 + t * vec2(.004, .007)).xyz * 2. - 1., b = texture2D(uNorm, w.zx * .06 - t * vec2(.008, -.006)).xyz * 2. - 1.;
        vec2 r = (a.xy + b.yx) * mix(.42, .16, far); vec3 n = normalize(vec3(r.x, 1., r.y)), h = reflect(v, n); float f = .03 + .97 * pow(1. - max(dot(-v, n), 0.), 5.), y = max(h.y, 0.);
        vec3 sky = mix(vec3(.014,.034,.046), vec3(.002,.004,.011), smoothstep(0., .5, y)), c = mix(vec3(.0012,.0050,.0075), sky, clamp(f * 1.5, 0., 1.));
        c += vec3(1., .80, .50) * pow(max(dot(h, moon), 0.), 260.) * 1.6 + vec3(.5,.4,.25) * pow(max(dot(h, moon), 0.), 40.) * .07;
        gl_FragColor = vec4(mix(c, vec3(.008,.020,.028), smoothstep(70., 150., d)), 1.);
        #include <colorspace_fragment>
      }` })); sea.rotation.x = -Math.PI / 2; sea.position.y = -5.5;
    g.add(sky, sea); return g;
  }

  /* ── bài úp ── */
  const cardFace = () => { const c = Tex.paper(192, 272, 181), g = c.getContext('2d'); g.strokeStyle = '#7a4a22'; g.lineWidth = 7; g.strokeRect(13, 13, 166, 246); g.lineWidth = 2; g.strokeRect(22, 22, 148, 228); g.fillStyle = '#7a4a22'; g.globalAlpha = .75; g.fill(new Path2D('M96 86c26 0 42 18 42 42 0 14-7 23-15 29v17H69v-17c-8-6-15-15-15-29 0-24 16-42 42-42zM78 122a11 11 0 1 0 .1 0zM114 122a11 11 0 1 0 .1 0zM96 142l-7 13h14z'), 'evenodd'); return Tex.map(c); };
  const cardBack = () => { const c = Tex.leather(256), o = Tex.canvas(192, 272), g = o.getContext('2d'); g.drawImage(c, 0, 0, 192, 256, 0, 0, 192, 272); g.strokeStyle = '#e0a748'; g.lineWidth = 6; g.strokeRect(12, 12, 168, 248); g.lineWidth = 2; g.strokeRect(21, 21, 150, 230); for (let i = 0; i < 5; i++) { g.globalAlpha = 1 - i * .16; g.beginPath(); g.arc(96, 136, 24 + i * 11, 0, TAU); g.stroke(); } g.globalAlpha = 1; g.fillStyle = '#ffcc66'; g.beginPath(); g.ellipse(96, 136, 9, 18, 0, 0, TAU); g.fill(); return Tex.map(o); };
  return { T, TOP, edge, rimAt, Kit, box, rod, ball, clamp, mix, paint, peg, metal, brass, gold, materials, sailMat, glow, merchant, pirate, doll, captainDoll, admiralDoll, lantern, table, sea, night, cardBack, cardFace, waterHeight, waterUniforms, emblem, rand };
})();
