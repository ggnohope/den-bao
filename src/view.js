/* ───────────── SÂN KHẤU 3D ─────────────
   Shows the state; never changes the rules. main.js calls play…() and capture() and awaits them. */
const View = (() => {
  const T = THREE, TOP = Art.TOP, { clamp, mix, waterHeight: water, waterUniforms: wave } = Art, TAU = Math.PI * 2, V = (x, y, z) => new T.Vector3(x, y, z);
  let gl, scene, cam, el, world, W = 1, H = 1, A = 9, B = 5.6, S = 1.2, tall = false, players = 0, teams = false, key, lamp, piles = {};
  const opt = { looks: null, speed: 1, reduced: false, auto: true, quality: 'auto', free: { x: 0, y: 0, w: 1, h: 1 } };
  const seats = [], battles = new Map(), units = new Set(), hooks = { frame: null };
  let tweens = [], active = -1, mode = 'title';

  /* ── time ── */
  const ease = { out: t => 1 - Math.pow(1 - t, 3), io: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, in: t => t * t, line: t => t, back: t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2) };
  const tween = (ms, fn, e = ease.out) => new Promise(done => { fn?.(e(0)); tweens.push({ t: 0, ms: Math.max(1, ms), fn, e, done }); });
  const wait = ms => tween(ms, null);

  /* ── setup ── */
  function init(canvas) {
    el = canvas;
    gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene(); cam = new T.PerspectiveCamera(32, 1, .5, 400);
    scene.add(new T.HemisphereLight('#a9c4d2', '#6b4630', 1.35), Art.night());
    key = new T.DirectionalLight('#ffe0b8', 3.0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .03; key.shadow.radius = 5;
    const moon = new T.DirectionalLight('#9cc4e6', .42); moon.position.set(-7, 7, -16);
    lamp = new T.PointLight('#ffab45', 0, 17, 1.6); lamp.position.set(0, 1.7, 6); scene.add(key, key.target, moon, lamp);
    // a small lit room, only for reflections in brass, gold and water
    const room = new T.Scene(), glowBox = (c, k, p, s) => { const m = new T.Mesh(Art.box(...s), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k) })); m.position.set(...p); room.add(m); };
    room.add(new T.Mesh(Art.ball(20, 16, 12), new T.MeshBasicMaterial({ color: '#0d1c26', side: T.BackSide })));
    glowBox('#ffb766', 9, [-6, 9, 4], [5, .5, 5]); glowBox('#ffcf90', 5, [9, 5, 6], [1, 5, 3]); glowBox('#8fb9e0', 3, [-4, 6, -14], [8, 4, .5]); glowBox('#5a2c18', 1.4, [0, -9, 0], [30, .5, 30]);
    const pm = new T.PMREMGenerator(gl), env = pm.fromScene(room, .04).texture; pm.dispose();
    for (const [m, k] of [[Art.brass, 1.3], [Art.gold, 1.4], [Art.metal, .8], [Art.paint, .22], [Art.peg, .35], [Art.materials().band, 1.1], [Art.materials().wood, .35]]) { m.envMap = env; m.envMapIntensity = k; } hooks.env = env;
    makeCoins(); makeSparks(); makeRipples(); makeWakes();
    el.addEventListener('webglcontextlost', e => { e.preventDefault(); hooks.lost?.(); });
    let last = performance.now();
    const loop = now => { const dt = Math.min(.5, (now - last) / 1000); last = now; frame(dt, now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // The pond takes the shape of the free part of the screen, and more water when five or six sit down
  function pond(t) {
    const f = opt.free, m = margin(t), r = Math.min(2.2, Math.max(.4, f.h / f.w / Math.sin(home(t).pitch))), water = (t ? 46 : 58) * (players > 4 ? 1.22 : 1);
    const b = r * m.x - m.z, a = (-b + Math.sqrt(b * b + 4 * r * water)) / (2 * r); // a * (r * (a + m.x) - m.z) = water
    return [a, Math.max(a * .42, water / a)];
  }
  const margin = t => (t ? { x: .35, z: 1.55 } : { x: 2, z: 2 }); // rim and seats that must stay in view
  const ANGLES = {
    wide: { 1: [270], 2: [226, 314], 3: [188, 270, 352], 4: [180, 238, 302, 360], 5: [172, 219, 270, 321, 368] },
    tall: { 1: [270], 2: [238, 302], 3: [208, 270, 332], 4: [196, 247, 293, 344], 5: [196, 238, 270, 302, 344] },
  };
  function layout() {
    W = innerWidth; H = innerHeight; gl.setSize(W, H, false); cam.aspect = W / H;
    const t = H > W * 1.05, size = pond(t);
    const looks = String(opt.looks || ''); // which doll sits where
    if (world && t === tall && world.n === players && world.looks === looks && Math.abs(Math.log(size[0] / A)) < .06 && Math.abs(Math.log(size[1] / B)) < .06) return fit();
    const turned = world && t !== tall; tall = t; [A, B] = size; if (turned) resetCamera(); // a turned phone gets the whole table back in view
    const keep = [...battles.values()], stacks = seats.map(s => s.gold);
    if (world) scene.remove(world.g);
    const g = new T.Group(); world = { g, n: players, looks }; scene.add(g);
    const padX = tall ? 2.7 : 3.4, padZ = 3;
    g.add(Art.table(A, B, padX, padZ, tall)); const s = Art.sea(A, B); s.material.envMap = hooks.env; s.material.envMapIntensity = .6; g.add(s);
    key.position.set(-6.5, 13, 5.5); const c = key.shadow.camera, r = Math.max(A, B) + 2.6; c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 2; c.far = 34; c.updateProjectionMatrix();
    seats.length = 0;
    const angles = [90, ...(ANGLES[tall ? 'tall' : 'wide'][players - 1] || [])];
    angles.forEach((deg, i) => {
      const a = deg * Math.PI / 180, q = Art.rimAt(A, B, a), out = V(q.nx, 0, q.nz), side = V(-out.z, 0, out.x);
      const at = V(q.x, TOP, q.z).addScaledVector(out, 1.62);
      const doll = new T.Mesh(Art.doll(DOLLS[opt.looks?.[i] ?? i]), Art.peg); doll.castShadow = doll.receiveShadow = true; doll.scale.setScalar(1.3); doll.position.copy(at); doll.rotation.y = i ? Math.atan2(-at.x * .5, 6 - at.z) : Math.PI;
      const lan = Art.lantern(); lan.g.position.copy(at).addScaledVector(side, (i ? -1 : 1) * .86); lan.g.scale.setScalar(1.1);
      g.add(doll, lan.g); seats.push({ i, a, out, side: side.clone().multiplyScalar(i ? 1 : -1), at, doll, lan, gold: stacks[i] || 0 });
    });
    const back = new T.MeshStandardMaterial({ map: piles.map ??= Art.cardBack(), roughness: .5 }), edge = new T.MeshStandardMaterial({ map: Art.materials().paper.map, color: '#d8c49c', roughness: .85 });
    const front = new T.MeshStandardMaterial({ map: piles.front ??= Art.cardFace(), roughness: .7 });
    const pile = (x, top) => { const m = new T.Mesh(Art.box(1, 1, 1.42), [edge, edge, top, edge, edge, edge]); m.castShadow = m.receiveShadow = true; m.position.set(x, TOP, 0); m.scale.set(.85, 1, .85); g.add(m); return m; };
    const px = tall ? A * .84 : A * .8, pz = B * (tall ? .93 : .96);
    piles.deck = pile(px, back); piles.deck.position.z = pz + .95; piles.deck.rotation.y = -.35; piles.drop = pile(-px, front); piles.drop.position.z = pz + .95; piles.drop.rotation.y = .4;
    setPiles(piles.n?.[0] ?? 0, piles.n?.[1] ?? 0);
    // the table was rebuilt (rotated phone, resized window): move every piece onto the new one
    for (const u of units) g.add(u.g); for (const c of coins) if (c.seat) c.seat = seats[c.seat.i];
    fit(); settle();
    for (const u of units) if (!u.busy) { u.g.position.copy(u.to); u.h = u.hTo; }
  }
  function setPiles(deck, drop) { piles.n = [deck, drop]; for (const [m, n] of [[piles.deck, deck], [piles.drop, drop]]) if (m) { m.visible = n > 0; m.scale.y = Math.max(.02, n * .014); m.position.y = TOP + m.scale.y / 2; } }

  /* ── camera ── fit the table into the space the interface leaves free */
  const eye = { yaw: 0, pitch: .8, zoom: 1, dist: 30, focus: V(0, 0, 0), k: 0, kTo: 0, focusTo: V(0, 0, 0), cur: null, sx: 0, sy: 0, moved: false };
  const home = (t = tall) => ({ yaw: 0, pitch: t ? 1.1 : .88, zoom: 1 });
  function place(yaw, pitch, dist, target) { cam.position.set(target.x + dist * Math.sin(yaw) * Math.cos(pitch), target.y + dist * Math.sin(pitch), target.z + dist * Math.cos(yaw) * Math.cos(pitch)); cam.lookAt(target); cam.updateMatrixWorld(); /* labels ask where things are before the picture is drawn */ }
  function fit() {
    cam.clearViewOffset(); cam.updateProjectionMatrix();
    const h = home(), pts = [], ax = A + margin(tall).x, bz = B + margin(tall).z;
    for (let i = 0; i < 40; i++) { const q = Art.rimAt(ax, bz, i / 40 * TAU); pts.push(V(q.x, TOP, q.z)); }
    for (const s of seats) if (s.i) pts.push(s.at.clone().setY(tall ? 1.6 : 2.1).setX(clamp(s.at.x, -ax, ax)));
    let lo = 6, hi = 90, box; const f = opt.free;
    for (let i = 0; i < 22; i++) {
      const d = (lo + hi) / 2; place(h.yaw, h.pitch, d, V(0, 0, 0)); cam.updateMatrixWorld(true);
      box = pts.reduce((b, p) => { const q = p.clone().project(cam); return [Math.min(b[0], q.x), Math.max(b[1], q.x), Math.min(b[2], q.y), Math.max(b[3], q.y)]; }, [9, -9, 9, -9]);
      if ((box[1] - box[0]) / 2 * W > f.w || (box[3] - box[2]) / 2 * H > f.h) lo = d; else hi = d;
    }
    eye.dist = hi; eye.sx = f.x + f.w / 2 - ((box[0] + box[1]) / 2 + 1) / 2 * W; eye.sy = f.y + f.h / 2 - (1 - (box[2] + box[3]) / 2) / 2 * H;
    if (!eye.moved) Object.assign(eye, h); if (!eye.now) eye.now = [eye.dist, eye.sx, eye.sy];
    applyOffset();
  }
  function applyOffset() { const t = mode === 'title' ? opt.titleShift || [0, 0] : eye.now ? [eye.now[1], eye.now[2]] : [0, 0]; cam.setViewOffset(W, H, -t[0], -t[1], W, H); }
  function focus(v, k = 1) { if (!v || opt.reduced || !opt.auto) { eye.kTo = 0; return; } eye.focusTo.copy(v); if (eye.k < .05) eye.focus.copy(v); eye.kTo = k; }
  let clock = 0;
  function moveCamera(dt) {
    const s = 1 - Math.exp(-dt * 4.5);
    if (mode === 'title') { const y = opt.reduced ? .38 : .38 + Math.sin(clock * .07) * .16; const b = tall && battles.get(1); place(y, tall ? .3 : .235, tall ? 18.5 : 14.5, b ? V(b.pos.x * .8, 1, b.pos.z) : V(0, 1.15, 0)); return; }
    eye.k += (eye.kTo - eye.k) * s; eye.focus.lerp(eye.focusTo, s);
    const c = eye.cur ??= { yaw: eye.yaw, pitch: eye.pitch, zoom: eye.zoom };
    for (const p of ['yaw', 'pitch', 'zoom']) c[p] += (eye[p] - c[p]) * (opt.reduced ? 1 : 1 - Math.exp(-dt * 11));
    const q = eye.now, z = [eye.dist, eye.sx, eye.sy]; for (let i = 0; i < 3; i++) q[i] += (z[i] - q[i]) * (opt.reduced ? 1 : s); applyOffset();
    const target = V(0, 0, 0).lerp(eye.focus, eye.k * .62);
    place(c.yaw, c.pitch - eye.k * .05, q[0] * c.zoom * (1 - .3 * eye.k), target);
  }
  function orbit(dx, dy) { eye.yaw -= dx * .0055; eye.pitch = clamp(eye.pitch + dy * .0045, .2, 1.45); eye.moved = true; }
  function zoom(f) { eye.zoom = clamp(eye.zoom * f, .4, 1.5); eye.moved = true; }
  function resetCamera() { eye.moved = false; eye.yaw = Math.atan2(Math.sin(eye.yaw), Math.cos(eye.yaw)); if (eye.cur) eye.cur.yaw = Math.atan2(Math.sin(eye.cur.yaw), Math.cos(eye.cur.yaw)); Object.assign(eye, home()); eye.kTo = 0; }
  function setMode(m) { mode = m; seats.forEach((q, i) => { q.doll.visible = q.lan.g.visible = m !== 'title' || i > 1; }); if (m === 'play') eye.cur = opt.reduced ? null : { yaw: .35, pitch: .4, zoom: .8 }; applyOffset(); }

  const tmp = V(0, 0, 0);
  function toScreen(v) { tmp.copy(v).project(cam); return { x: (tmp.x + 1) / 2 * W, y: (1 - tmp.y) / 2 * H, ok: tmp.z < 1 }; }
  const ray = new T.Raycaster();
  function pick(x, y) {
    let best = null, near = 1e9;
    for (const b of battles.values()) { if (b.leaving) continue; const c = toScreen(b.unit.g.position), e = toScreen(tmp2.copy(b.unit.g.position).setX(b.unit.g.position.x + b.L * .5 + .5)); const r = Math.max(34, Math.hypot(e.x - c.x, e.y - c.y) * 1.05), d = Math.hypot(x - c.x, y - c.y); if (d < r && d < near) { near = d; best = b.id; } }
    if (best !== null) return { battle: best };
    ray.setFromCamera(new T.Vector2(x / W * 2 - 1, 1 - y / H * 2), cam);
    if (piles.deck?.visible && ray.intersectObject(piles.deck).length) return { deck: true };
    if (piles.drop?.visible && ray.intersectObject(piles.drop).length) return { drop: true };
    const o = ray.ray.origin, d = ray.ray.direction, t = -o.y / d.y, px = o.x + d.x * t, pz = o.z + d.z * t;
    return t > 0 && Art.edge(px, pz, A, B) < 1.05 ? { sea: true } : {};
  }
  const tmp2 = V(0, 0, 0);

  /* ── floating pieces ── */
  function unit(geo, pos, heading) {
    const g = new T.Group(), hull = new T.Group(); g.rotation.order = 'YXZ'; hull.scale.setScalar(S); // eased in floatUnits when the pond fills up
    const body = new T.Mesh(geo.body, Art.paint), sail = new T.Mesh(geo.sail, geo.mat); body.castShadow = sail.castShadow = body.receiveShadow = sail.receiveShadow = true; hull.add(body, sail); g.add(hull);
    g.position.copy(pos); g.rotation.y = heading; world.g.add(g);
    const u = { g, hull, to: pos.clone(), h: heading, hTo: heading, busy: false, sink: 0, geo, L: geo.L * S }; units.add(u); return u;
  }
  // foam skirts, one per floating ship, drawn together
  let wakes; const wm = new T.Matrix4(), wq = new T.Quaternion(), wp = V(0, 0, 0), ws = V(1, 1, 1), up = V(0, 1, 0);
  function makeWakes() { wakes = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: Tex.map(Tex.wake()), transparent: true, depthWrite: false, roughness: .9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 80); wakes.frustumCulled = false; wakes.receiveShadow = true; wakes.renderOrder = 1; scene.add(wakes); }
  function moveWakes() { let n = 0; for (const u of units) { if (n >= 80 || u.busy === true || u.sink > .5) continue; const p = u.g.position, k = 1 + (opt.reduced ? 0 : Math.sin(clock * 1.7 + n) * .03), fade = Math.max(.01, 1 - u.sink * 1.6) * u.g.scale.x; wq.setFromAxisAngle(up, u.h); wp.set(p.x, .045, p.z); ws.set(u.L * 1.62 * k * fade, 1, u.geo.W * S * 3.3 * k * fade); wakes.setMatrixAt(n++, wm.compose(wp, wq, ws)); } wakes.count = n; wakes.instanceMatrix.needsUpdate = true; }
  const headingTo = (dx, dz) => Math.atan2(-dz, dx), near = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
  function sailYaw(h) { // brace the sails so their painted side faces the player
    let y = Math.atan2(Math.sin(-Math.PI / 2 + .2 - h), Math.cos(-Math.PI / 2 + .2 - h)); if (y > Math.PI / 2) y -= Math.PI; if (y < -Math.PI / 2) y += Math.PI;
    return Math.round(clamp(y, -1.1, 1.1) / .22) * .22;
  }
  function floatUnits(dt) {
    const s = 1 - Math.exp(-dt * 5);
    for (const u of units) {
      const p = u.g.position, size = u.hull.scale.x; if (Math.abs(size - S) > .001) u.hull.scale.setScalar(size + (S - size) * s); u.L = u.geo.L * S;
      if (!u.busy) { p.x += (u.to.x - p.x) * s; p.z += (u.to.z - p.z) * s; u.h += (near(u.h, u.hTo) - u.h) * s; p.y = water(p.x, p.z) - u.sink; }
      const hx = (water(p.x + .5, p.z) - water(p.x - .5, p.z)), hz = (water(p.x, p.z + .5) - water(p.x, p.z - .5)), c = Math.cos(u.h), n = Math.sin(u.h), k = u.busy ? .25 : 1.1;
      u.g.rotation.set((u.roll || 0) + (hx * n + hz * c) * -k * -1, u.h, (u.pitch || 0) + (hx * c - hz * n) * k);
    }
  }
  function remove(u) { units.delete(u); u.g.removeFromParent(); }

  /* ── where battles sit ── */
  // Every battle gets a cell of its own on the water. More battles: more cells, smaller ships, no overlap.
  function cells(n) {
    const w = 2 * A * .86, h = 2 * B * .84; let best;
    for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), k = Math.min(w / c, h / r * 1.18); if (!best || k > best.k) best = { k, r }; }
    // Rows are spread evenly on the screen, not on the water: the far side looks shorter. Each row keeps room for masts and a label above the ship.
    let widest = 1; for (let i = 0; i < best.r; i++) widest = Math.max(widest, Math.round((i + 1) * n / best.r) - Math.round(i * n / best.r));
    const size = clamp(Math.min(w / widest, h / best.r * 1.2) / 3.9, .86, tall ? 1.5 : 1.46), p = home().pitch, sin = Math.sin(p), cos = Math.cos(p), d = eye.dist;
    const seen = z => z * sin / (d - z * cos), back = y => y * d / (sin + y * cos), top = seen(-B * .95), low = seen(B * .9), label = (n > (tall ? 1 : 3) ? 36 : 56) * Math.tan(cam.fov * Math.PI / 360) * 2 / H, head = Math.min((low - top) / best.r * .32, (size * 1.9 * cos / d + label) / 2);
    const out = [];
    for (let i = 0; i < best.r; i++) { const m = Math.round((i + 1) * n / best.r) - Math.round(i * n / best.r), z = back(top + (low - top) * (i + .5) / best.r + head); for (let j = 0; j < m; j++) out.push(V(w * ((j + .5) / m - .5), 0, z)); }
    return { out, size };
  }
  function plan(extra) { // extra: owner of a ship about to be launched
    const list = [...battles.values()].filter(b => !b.leaving).map(b => ({ b, at: b.slot, w: b.slot ? 1 : 0, seat: seats[b.owner].at })); if (extra !== undefined) list.push({ b: null, at: null, w: 0, seat: seats[extra].at });
    if (!list.length) return { list, size: tall ? 1.5 : 1.46 };
    const { out, size } = cells(list.length), cost = (q, c) => (q.at ? (q.at.x - c.x) ** 2 + (q.at.z - c.z) ** 2 : 0) * q.w + ((q.seat.x - c.x) ** 2 + (q.seat.z - c.z) ** 2) * .3;
    list.forEach((q, i) => { q.cell = out[i]; });
    for (let more = true, it = 0; more && it < 30; it++) { more = false; for (const p of list) for (const q of list) if (p !== q && cost(p, q.cell) + cost(q, p.cell) < cost(p, p.cell) + cost(q, q.cell) - .01) { [p.cell, q.cell] = [q.cell, p.cell]; more = true; } }
    return { list, size };
  }
  const slotFor = owner => plan(owner).list.at(-1).cell;
  function settle() { const p = plan(); S = p.size; for (const { b, cell } of p.list) { b.pos.copy(cell); b.slot = b.pos; b.L = b.unit.geo.L * S; b.unit.to.copy(cell); } for (const { b } of p.list) arrange(b); }
  function arrange(b) {
    const c = b.pos, list = [...b.fleets.values()];
    list.forEach(f => { const s = seats[f.player].at; f.a = Math.atan2(s.z - c.z, s.x - c.x); });
    list.sort((x, y) => x.a - y.a); const gap = Math.min(1.12, TAU / Math.max(1, list.length) - .05);
    if (list.length > 1) for (let it = 0; it < 24; it++) for (let i = 0; i < list.length; i++) { const p = list[i], q = list[(i + 1) % list.length]; let d = q.a - p.a; while (d <= 0) d += TAU; if (list.length === 2 && d > Math.PI) continue; if (d < gap) { p.a -= (gap - d) / 2; q.a += (gap - d) / 2; } }
    for (const f of list) f.ships.forEach((u, i) => {
      const n = f.ships.length, row = Math.floor(i / 2), last = n % 2 && i === n - 1, lat = (last ? 0 : (i % 2 ? .42 : -.42)) * S, rad = b.L * .5 + .56 * S + row * .84 * S;
      const p = V(c.x + Math.cos(f.a) * rad - Math.sin(f.a) * lat, 0, c.z + (Math.sin(f.a) * rad + Math.cos(f.a) * lat) * .84), e = Math.pow(Art.edge(p.x, p.z, A, B), 1 / 3.4); if (e > .92) { p.x *= .92 / e; p.z *= .92 / e; }
      u.to.copy(p); u.hTo = headingTo(c.x - p.x, c.z - p.z);
    });
  }

  /* ── placing pieces ── each one is lifted from its owner's seat and set on the water, like a hand would */
  async function setDown(u, seat, ms, height = 2.6) {
    if (!ms) { u.g.position.copy(u.to); return; }
    const a = seat.at.clone().setY(1.2), b = u.to, g = u.g; u.busy = true; g.scale.setScalar(.6);
    await tween(ms, t => { g.position.set(mix(a.x, b.x, t), mix(a.y, water(b.x, b.z), t * t) + Math.sin(t * Math.PI) * height, mix(a.z, b.z, t)); g.scale.setScalar(mix(.6, 1, Math.min(1, t * 1.6))); }, ease.io);
    u.busy = false; splash(b.x, b.z, 16, .9); ripple(b.x, b.z, 1.5); hooks.sound?.('splash');
  }
  function addMerchant(b, ms) {
    const gold = Engine.CARDS[b.ship].value, pos = slotFor(b.owner), dir = V(pos.x > .4 ? -1 : pos.x < -.4 ? 1 : (b.id % 2 ? 1 : -1), 0, b.owner ? .62 : -.42), h = headingTo(dir.x, dir.z);
    const geo = Art.merchant(gold, sailYaw(h)), u = unit(geo, pos, h);
    const vb = { id: b.id, owner: b.owner, gold, pos: pos.clone(), slot: null, L: u.L, unit: u, fleets: new Map(), admiral: null, ring: null }; battles.set(b.id, vb); vb.slot = vb.pos; settle();
    let n = 0; for (const c of coins) if (c.mode === 'off' && n < gold) { c.mode = 'ship'; c.b = vb; c.i = n++; }
    return setDown(u, seats[b.owner], ms, 3);
  }
  async function addPirate(id, player, card, ms) {
    const b = battles.get(id), c = Engine.CARDS[card]; let f = b.fleets.get(player);
    if (!f) b.fleets.set(player, f = { player, color: c.color, ships: [], captain: null });
    const geo0 = { x: seats[player].at.x - b.pos.x, z: seats[player].at.z - b.pos.z }, h = headingTo(-geo0.x, -geo0.z), geo = Art.pirate(c.color, c.value, sailYaw(h)), u = unit(geo, b.pos, h); u.value = c.value;
    f.ships.push(u); arrange(b); u.h = u.hTo;
    await setDown(u, seats[player], ms);
    if (ms) { const s = b.unit; hooks.sound?.('cannon', c.value); smoke(u); tween(420, t => { s.roll = Math.sin(t * 9) * .1 * (1 - t); }, ease.line); }
  }
  async function addDoll(id, player, type, color, ms) {
    const b = battles.get(id), fleet = b.fleets.get(player) || [...b.fleets.values()].find(f => f.color === color), host = type === 'admiral' ? b.unit : fleet.ships.reduce((x, y) => (y.value > x.value ? y : x));
    const m = new T.Mesh(type === 'admiral' ? Art.admiralDoll() : Art.captainDoll(color), Art.peg); m.castShadow = true; const s = type === 'admiral' ? .78 : .72; m.scale.setScalar(s);
    const [x, y, z] = host.geo.castle; m.position.set(x, y, z); host.hull.add(m); if (type === 'admiral') b.admiral = m;
    const halo = new T.Sprite(new T.SpriteMaterial({ map: Art.glow(), color: '#ffc45a', transparent: true, opacity: .5, depthWrite: false, blending: T.AdditiveBlending })); halo.scale.setScalar(1.7); halo.position.set(x, y + .4, z); host.hull.add(halo);
    if (!ms) return;
    await tween(ms, t => { m.position.y = y + (1 - t) * 3.2; m.rotation.y = (1 - t) * 7; halo.material.opacity = t * .5; }, ease.in);
    host.sink = 0; hooks.sound?.('stamp'); splash(host.g.position.x, host.g.position.z, 16, 1); ripple(host.g.position.x, host.g.position.z, 2.4);
    tween(380, t => { host.sink = Math.sin(t * Math.PI) * .12; m.scale.set(s * (1 + .18 * Math.sin(t * Math.PI)), s * (1 - .22 * Math.sin(t * Math.PI)), s * (1 + .18 * Math.sin(t * Math.PI))); }, ease.line);
  }
  async function flyCard(player, ms, drop) {
    const back = piles.deck.material[2], m = new T.Mesh(Art.box(1, .03, 1.42), [back, back, back, back, back, back]); world.g.add(m); m.castShadow = true;
    const p = (drop ? piles.drop : piles.deck).position.clone(), s = seats[player].at.clone().setY(1.4), a = drop ? s : p, b = drop ? p : s;
    await tween(ms, t => { m.position.lerpVectors(a, b, t); m.position.y += Math.sin(t * Math.PI) * 1.6; m.rotation.set(t * .6, t * 2.2, 0); m.scale.setScalar(drop ? 1 : mix(1, .35, t * t)); }, ease.io); m.removeFromParent();
  }

  /* ── thu thuyền ── the signature moment: the winner's lantern flares, losers go down, every coin flies across the table */
  async function capture(list, player, ms, big) {
    const s = seats[player], after = []; let order = 0;
    for (const c of list) {
      const b = battles.get(c.battle.id), p = b.unit.g.position; b.leaving = true; b.slot = null;
      if (big) focus(p.clone().lerp(s.at, .25), 1);
      shock(p, b.L, ms, big); sparkle(p.x, p.y + .6, p.z, big ? 110 : 34); if (big || c.gold > 5) flare.at = p; flare.k = big ? 1 : .55; hooks.prize?.(c.gold, toScreen(tmp2.copy(p).setY(b.unit.geo.height * S * .8)), big); hooks.sound?.('capture', c.gold, big);
      for (const f of b.fleets.values()) f.ships.forEach((u, i) => {
        if (!Engine.same(teams, f.player, player)) { u.busy = false; const way = i % 2 ? 1 : -1; after.push(tween(ms * .62, t => { u.sink = t * 1.7; u.roll = way * t * 1.25; u.pitch = t * .5; }, ease.in).then(() => remove(u))); if (big || !i) splash(u.g.position.x, u.g.position.z, 8, .6); }
        else after.push(sailHome(u, s, ms * .95, .5 + i * .3));
      });
      if (big) await tween(ms * .16, t => { b.unit.sink = -Math.sin(t * Math.PI) * .25; }, ease.line);
      const fly = big ? 720 : ms * .55, gap = big ? Math.min(85, ms * .3 / c.gold) : ms * .22 / c.gold; let n = 0;
      for (const k of coins) if (k.mode === 'ship' && k.b === b) { const i = s.gold++; k.mode = 'fly'; k.t = -(n++) * gap / 1000; k.dur = fly / 1000; k.from = coinOnShip(k, V(0, 0, 0)); k.to = coinSpot(s, i); k.arc = (big ? 2.8 : 2) + (n % 3) * .35; k.spin = 6 + n; k.land = () => { k.mode = 'stack'; k.seat = seats[player]; k.i = i; hooks.coin?.(player, order++); }; }
      after.push(wait((n - 1) * gap + fly)); after.push(sailHome(b.unit, s, ms * (big ? .84 : .95), 0, big ? ms * .12 : 0).then(() => battles.delete(b.id)));
    }
    if (big) wait(ms * .45).then(() => { flare.at = null; }); else wait(ms * .5).then(() => { flare.at = null; });
    await Promise.all(after); if (big) focus(null);
  }
  const softRing = () => { const c = Tex.canvas(256, 256), g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [t, a] of [[0, .10], [.55, .05], [.78, .25], [.90, 1], [.94, .35], [1, 0]]) r.addColorStop(t, `rgba(255,255,255,${a})`); g.fillStyle = r; g.fillRect(0, 0, 256, 256); return Tex.map(c); };
  const flare = { at: null, k: 0 };
  function shock(p, L, ms, big) { // gold rings racing out over the water
    if (opt.reduced) return; for (let i = 0; i < (big ? 3 : 1); i++) { const m = new T.Mesh(shockGeo, ringMat('#ffb64a')); m.material.map = hooks.halo ??= softRing(); m.position.set(p.x, .1 + i * .01, p.z); scene.add(m); wait(i * 130).then(() => tween(big ? 950 : 620, t => { m.scale.setScalar(L * 1.1 + (big ? 11 : 6) * t); m.material.opacity = (1 - t) * .9; })).then(() => { m.removeFromParent(); m.material.dispose(); }); }
  }
  async function sailHome(u, s, ms, off, delay = 0) {
    if (delay) await wait(delay); const a = u.g.position.clone(), b = V(s.at.x, 0, s.at.z).multiplyScalar(.84).addScaledVector(s.side, off), h0 = u.h, h1 = near(h0, headingTo(b.x - a.x, b.z - a.z)); u.busy = 'sail';
    await tween(ms, t => { u.g.position.set(mix(a.x, b.x, t), water(mix(a.x, b.x, t), mix(a.z, b.z, t)), mix(a.z, b.z, t)); u.h = mix(h0, h1, Math.min(1, t * 2.4)); const k = 1 - Math.pow(clamp((t - .68) / .32, 0, 1), 2); u.g.scale.setScalar(Math.max(.001, k)); }, ease.io); remove(u);
  }

  /* ── 100 coins ── the whole game's gold, each coin always somewhere */
  const coins = []; let coinMesh; const cm = new T.Matrix4(), cq = new T.Quaternion(), ce = new T.Euler(), one = V(1, 1, 1), two = V(1, 1, 1), zero = V(0, 0, 0), cp = V(0, 0, 0);
  function makeCoins() { coinMesh = new T.InstancedMesh(new T.CylinderGeometry(.15, .15, .05, 14), Art.gold, 100); coinMesh.castShadow = true; coinMesh.frustumCulled = false; scene.add(coinMesh); for (let i = 0; i < 100; i++) coins.push({ mode: 'off' }); }
  function coinOnShip(k, out) { const [x, y] = k.b.unit.geo.hold, st = Math.floor(k.i / 3), z = [0, -.16, .16][st % 3]; out.set(x + (st > 2 ? -.2 : 0) + Math.sin(k.i * 5) * .02, y + .03 + (k.i % 3) * .05, z * k.b.unit.geo.W * 1.7); return k.b.unit.hull.localToWorld(out); }
  function coinSpot(s, i) { const st = Math.floor(i / 5), col = st % 4, row = Math.floor(st / 4); return s.at.clone().addScaledVector(s.side, .74 + col * .33).addScaledVector(s.out, -.3 + row * .33).setY(TOP + .03 + (i % 5) * .052); }
  function moveCoins(dt) {
    coins.forEach((k, i) => {
      let sc = zero; cq.identity(); cp.set(0, -50, 0);
      if (k.mode === 'ship') { coinOnShip(k, cp); sc = one; cq.copy(k.b.unit.g.quaternion); }
      else if (k.mode === 'stack') { cp.copy(coinSpot(k.seat, k.i)); sc = one; ce.set(0, i, 0); cq.setFromEuler(ce); }
      else if (k.mode === 'fly') { k.t += dt * opt.speed; const t = clamp(k.t / k.dur, 0, 1), e = ease.io(t); cp.lerpVectors(k.from, k.to, e); cp.y += Math.sin(e * Math.PI) * k.arc; sc = one; ce.set(t * k.spin, i, t * k.spin * .6); cq.setFromEuler(ce); sc = two.setScalar(1 + Math.sin(t * Math.PI) * 1.15); if (k.t > 0 && !opt.reduced && Math.random() < dt * 45) spark(cp.x, cp.y, cp.z, R() * .5, R() * .5, R() * .5, .45, [2.4, 1.4, .35], .6); if (t >= 1) k.land(); }
      coinMesh.setMatrixAt(i, cm.compose(cp, cq, sc));
    }); coinMesh.instanceMatrix.needsUpdate = true;
  }

  /* ── spray, sparks, ripples, target rings ── */
  const N = 320, sp = { p: new Float32Array(N * 3), c: new Float32Array(N * 3), v: Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, life: 0, max: 1, g: 6, c: [0, 0, 0] })), at: 0 }; let sparks, ripples = [];
  function makeSparks() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(sp.p, 3)); g.setAttribute('color', new T.BufferAttribute(sp.c, 3)); sp.p.fill(-99); sparks = new T.Points(g, new T.PointsMaterial({ size: .3, map: Art.glow(), vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); sparks.frustumCulled = false; scene.add(sparks); }
  function spark(x, y, z, vx, vy, vz, life, c, g) { const i = sp.at = (sp.at + 1) % N, q = sp.v[i]; sp.p.set([x, y, z], i * 3); Object.assign(q, { x: vx, y: vy, z: vz, life, max: life, g, c }); }
  const R = () => Math.random() - .5;
  function splash(x, z, n, k) { if (opt.reduced) return; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = (.6 + Math.random()) * k; spark(x + Math.cos(a) * .4, .1, z + Math.sin(a) * .3, Math.cos(a) * s, 1.8 + Math.random() * 1.8 * k, Math.sin(a) * s, .5 + Math.random() * .3, [.45, .8, .75], 8); } }
  function sparkle(x, y, z, n) { if (opt.reduced) return; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = 1 + Math.random() * 3; spark(x, y, z, Math.cos(a) * s, 2 + Math.random() * 4, Math.sin(a) * s, .6 + Math.random() * .8, [2.6, 1.5, .4], 6); } }
  function smoke(u) { if (opt.reduced) return; const c = Math.cos(u.h), s = -Math.sin(u.h), p = u.g.position; for (let i = 0; i < 10; i++) spark(p.x + c * .5, .35, p.z + s * .5, c * (1 + Math.random() * 2) + R(), .3 + Math.random(), s * (1 + Math.random() * 2) + R(), .45, i < 4 ? [1.3, .6, .2] : [.3, .3, .3], .4); }
  function moveSparks(dt) { sp.v.forEach((q, i) => { if (q.life <= 0) return; q.life -= dt; const j = i * 3; if (q.life <= 0) { sp.p[j + 1] = -99; return; } q.y -= q.g * dt; sp.p[j] += q.x * dt; sp.p[j + 1] += q.y * dt; sp.p[j + 2] += q.z * dt; const f = q.life / q.max; sp.c[j] = q.c[0] * f; sp.c[j + 1] = q.c[1] * f; sp.c[j + 2] = q.c[2] * f; }); sparks.geometry.attributes.position.needsUpdate = sparks.geometry.attributes.color.needsUpdate = true; }
  const ringGeo = new T.RingGeometry(.93, 1, 56).rotateX(-Math.PI / 2), shockGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), discGeo = new T.RingGeometry(.92, 1, 56).rotateX(-Math.PI / 2);
  const ringMat = (c, solid) => new T.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: solid ? T.NormalBlending : T.AdditiveBlending, toneMapped: !solid, opacity: 0, side: T.DoubleSide });
  function makeRipples() { for (let i = 0; i < 10; i++) { const m = new T.Mesh(ringGeo, ringMat('#bfe8df')); m.visible = false; scene.add(m); ripples.push({ m, free: true }); } }
  async function ripple(x, z, r, color = '#9fd8cc', delay = 0) { if (opt.reduced) return; const k = ripples.find(q => q.free); if (!k) return; k.free = false; if (delay) await wait(delay); k.m.material.color.set(color); k.m.position.set(x, .1, z); k.m.visible = true; await tween(800, t => { k.m.scale.setScalar(.3 + r * t); k.m.material.opacity = (1 - t) * .8; }); k.m.visible = false; k.free = true; }
  const target = { map: {}, hover: null, harbor: null };
  function setTargets(map = {}, harbor = false) {
    target.map = map; target.hover = null;
    if (harbor) { const p = slotFor(0); target.harbor ??= new T.Mesh(discGeo, ringMat('#ffc45a', true)); target.harbor.position.set(p.x, .13, p.z); scene.add(target.harbor); target.harbor.visible = true; } else if (target.harbor) target.harbor.visible = false;
    for (const b of battles.values()) { const on = map[b.id]; if (on && !b.ring) { b.ring = new T.Mesh(discGeo, ringMat('#ffc45a', true)); scene.add(b.ring); } if (b.ring) b.ring.visible = !!on; }
  }
  function moveRings() {
    const k = opt.reduced ? .75 : .8 + Math.sin(clock * 5) * .2;
    for (const b of battles.values()) if (b.ring?.visible) { if (b.leaving) { b.ring.visible = false; continue; } const h = target.hover === b.id, p = b.unit.g.position; b.ring.position.set(p.x, .13, p.z); b.ring.scale.setScalar(b.L * .5 + (h ? .72 : .52)); b.ring.material.opacity = h ? 1 : k; }
    if (target.harbor?.visible) { target.harbor.scale.setScalar(target.hover === 'sea' ? 1.6 : 1.3); target.harbor.material.opacity = target.hover === 'sea' ? 1 : k; }
  }

  /* ── state → table, without animation (resume, tutorial, title picture) ── */
  function clear() { tweens = []; flare.at = null; for (const b of battles.values()) b.ring?.removeFromParent(); battles.clear(); for (const u of [...units]) remove(u); coins.forEach(c => { c.mode = 'off'; c.b = null; }); seats.forEach(s => { s.gold = 0; }); ripples.forEach(r => { r.free = true; r.m.visible = false; }); if (target.harbor) target.harbor.visible = false; eye.kTo = eye.k = 0; }
  function show(state) {
    clear(); players = state.players; teams = state.teams; layout();
    for (const b of state.battles) { addMerchant(b, 0); for (const s of b.sides) s.cards.forEach((id, i) => { const c = Engine.CARDS[id], who = s.by?.[i] ?? s.player; c.type === 'pirate' ? addPirate(b.id, who, id, 0) : addDoll(b.id, who, 'captain', c.color, 0); }); if (b.admiral) addDoll(b.id, b.owner, 'admiral', -1, 0); }
    for (const u of units) { u.g.position.copy(u.to); u.h = u.hTo; }
    state.captured.forEach((ids, p) => { let g = Engine.gold(ids); for (const c of coins) if (c.mode === 'off' && g-- > 0) { c.mode = 'stack'; c.seat = seats[p]; c.i = seats[p].gold++; } });
    setPiles(state.deck.length, state.discard.length); active = -1;
  }

  /* ── portraits ── the same models, photographed for the cards and the name plates */
  const shots = []; let studio;
  function portrait(kind, w, h, done) { shots.push({ kind, w, h, done }); }
  function shoot({ kind, w, h, done }) {
    if (!studio) {
      studio = { s: new T.Scene(), c: new T.PerspectiveCamera(24, 1, .1, 60) }; const sun = new T.DirectionalLight('#fff0d4', 3.4), fill = new T.DirectionalLight('#9fc6e0', 1.1); sun.position.set(-3, 5, 5); fill.position.set(5, 2, 1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: .5, far: 16 }); sun.shadow.normalBias = .02; sun.shadow.bias = -.0005;
      studio.s.add(new T.HemisphereLight('#fff4dc', '#5b6a62', 1.7), sun, fill); studio.sky = tone => { const c = Tex.paper(256, 256, 191, tone), g = c.getContext('2d'), n = Tex.noise(256, 256, 3, 5, 5, 192), q = document.createElement('canvas'); q.width = q.height = 256; const x = q.getContext('2d'), d = x.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = Tex.step(.5, .72, n[i]) * (i / 65536) * 130; d.data.set([255, 250, 232, v], i * 4); } x.putImageData(d, 0, 0); g.drawImage(q, 0, 0); const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, 'rgba(70,40,24,.42)'); l.addColorStop(.6, 'rgba(255,236,190,0)'); g.fillStyle = l; g.fillRect(0, 0, 256, 256); return Tex.map(c); };
      studio.water = new T.Mesh(new T.PlaneGeometry(60, 40).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#14606a', normalMap: Tex.map(Tex.water().normal, { data: true, repeat: [18, 12] }), normalScale: new T.Vector2(1.1, 1.1), roughness: .3, envMap: hooks.env, envMapIntensity: .5 })); studio.water.receiveShadow = true; studio.skies = {};
      studio.foam = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), wakes.material); studio.foam.position.y = .012;
    }
    const { s, c } = studio, g = new T.Group(), [type, value, color] = kind, ship = type === 'merchant' || type === 'pirate', tone = type === 'merchant' ? ['#c99a52', '#f6e2b0'] : type === 'pirate' ? ['#b98d58', '#efdcb2'] : type === 'face' ? ['#3f6a70', '#8fb0a8'] : ['#8a5a34', '#e6c891'];
    const sky = studio.skies[tone] ??= studio.sky(tone); s.background = sky; c.aspect = w / h; g.rotation.order = 'YXZ';
    if (ship) {
      const yaw = .5, geo = type === 'merchant' ? Art.merchant(value, .22) : Art.pirate(color, value, .22), a = new T.Mesh(geo.body, Art.paint), b = new T.Mesh(geo.sail, geo.mat); a.castShadow = b.castShadow = a.receiveShadow = b.receiveShadow = true; g.add(a, b, studio.water, studio.foam); g.rotation.y = -Math.PI / 2 + yaw; studio.foam.scale.set(geo.L * 1.6, 1, geo.W * 3.2);
      if (type === 'merchant') for (let i = 0; i < value; i++) { const k = new T.Mesh(coinMesh.geometry, Art.gold); k.position.set(geo.hold[0] + (i > 2 ? -.2 : 0), geo.hold[1] + .03 + (i % 3) * .05, [0, -.16, .16][Math.floor(i / 3) % 3] * geo.W * 1.7); g.add(k); }
      const r = Math.max(geo.height * .53, geo.L * .47), d = r / Math.tan(12 * Math.PI / 180); c.position.set(0, geo.height * .5 + d * .055, d); c.lookAt(0, geo.height * .455, 0);
    } else { const m = new T.Mesh(type === 'face' ? Art.doll(DOLLS[value]) : type === 'captain' ? Art.captainDoll(color) : Art.admiralDoll(), Art.peg); m.castShadow = m.receiveShadow = true; g.add(m); g.rotation.y = type === 'face' ? .28 : .36; const f = type === 'face'; c.position.set(0, f ? .86 : .78, f ? 2.25 : 2.75); c.lookAt(0, f ? .8 : .66, 0); }
    s.add(g); c.updateProjectionMatrix(); const ratio = gl.getPixelRatio(), vw = w / ratio, vh = h / ratio, view = new T.Vector4(); gl.getViewport(view); gl.setViewport(0, 0, vw, vh); gl.setScissor(0, 0, vw, vh); gl.setScissorTest(true); gl.render(s, c);
    const out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d').drawImage(gl.domElement, 0, gl.domElement.height - h, w, h, 0, 0, w, h); gl.setScissorTest(false); gl.setViewport(view); s.remove(g); done(out.toDataURL('image/jpeg', .88));
  }

  /* ── frame ── */
  const STEPS = [[2, 2048], [1.5, 1024], [1.15, 1024], [1, 0], [.8, 0]], perf = { level: 0 }, pace = Pace.create(STEPS.length - 1);
  function setQuality(level) { perf.level = clamp(level, 0, STEPS.length - 1); const [ratio, shadow] = STEPS[perf.level]; gl.setPixelRatio(Math.min(devicePixelRatio || 1, ratio)); gl.setSize(W, H, false); const on = shadow > 0; if (key.shadow.mapSize.x !== shadow && on) { key.shadow.mapSize.set(shadow, shadow); key.shadow.map?.dispose(); key.shadow.map = null; } if (key.castShadow !== on) key.castShadow = on; pace.wait(); }
  function adapt(dt) { if (opt.quality !== 'auto') return; const level = pace.next(dt, perf.level); if (level !== perf.level) setQuality(level); }
  function frame(dt) {
    clock += dt; if (!world) return;
    for (const t of tweens.slice()) { t.t += dt * 1000 * opt.speed; const k = Math.min(1, t.t / t.ms); t.fn?.(t.e(k)); if (k >= 1) { tweens.splice(tweens.indexOf(t), 1); t.done(); } }
    wave.uTime.value += opt.reduced ? 0 : dt; wave.uCalm.value = opt.reduced ? .45 : 1;
    floatUnits(dt); moveWakes(); moveCoins(dt); moveSparks(dt); moveRings(); moveCamera(dt);
    const s = seats[active]; seats.forEach((q, i) => { q.lan.set(mode === 'title' ? 1 : i === active ? 1 : 0, dt); if (!opt.reduced) q.doll.position.y = q.at.y + (i === active && mode === 'play' ? Math.abs(Math.sin(clock * 5)) * .07 : 0); });
    const L = s || (mode === 'title' ? seats[0] : null), hot = flare.at && mode === 'play'; if (hot) lamp.position.lerp(tmp.set(flare.at.x, 2.4, flare.at.z + 1), 1 - Math.exp(-dt * 26)); else if (L) { const p = L.lan.g.position; lamp.position.lerp(tmp.set(p.x * .88, 1.9, p.z * .88), 1 - Math.exp(-dt * 7)); } lamp.intensity += ((hot ? 30 + 30 * flare.k : L ? (mode === 'title' ? 16 : 30) : 0) - lamp.intensity) * Math.min(1, dt * (hot ? 14 : 6)); if (!opt.reduced && L) lamp.intensity *= 1 + Math.sin(clock * 11) * .012;
    hooks.frame?.(dt); if (shots.length) { const t = performance.now(); do shoot(shots.shift()); while (shots.length && performance.now() - t < 40); pace.wait(); } if (opt.hold) return; gl.render(scene, cam); adapt(dt);
  }

  return { portrait, init, layout, get ready() { return !!gl; }, fit: () => world && fit(), show, clear, addMerchant, addPirate, addDoll, flyCard, capture, setPiles, setTargets, target, focus, orbit, zoom, resetCamera, setMode, toScreen, pick, wait, tween, battles, seats, opt, hooks, setQuality, perf,
    setActive: p => { active = p; }, info: () => ({ calls: gl.info.render.calls, tris: gl.info.render.triangles, level: perf.level, ms: pace.ms, tall }) };
})();
