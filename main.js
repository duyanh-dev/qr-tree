(() => {
  if (!window.THREE || !window.gsap) {
    document.getElementById('error').hidden = false;
    return;
  }
  const { lerp, smoothstep, clamp } = THREE.MathUtils;
  const $ = id => document.getElementById(id);
  const canvas = $('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const pixel = Math.min(devicePixelRatio, 1.75);
  renderer.setPixelRatio(pixel);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .5, 3000);
  camera.rotation.order = 'YXZ';

  const matrix = getMatrix();
  const SPAN = matrix.length + 8;
  let world = null, species = 'mai';

  // Ảnh bóng cây: hàng nghìn đốm lá mềm gom thành từng chùm, có lỗ nắng,
  // cộng bóng thân và cành. Hình bóng tròn tự nhiên, không theo ô vuông của mã.
  function shadowTexture() {
    const S = 1024, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d'), k = S / SPAN;
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    let seed = 41;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const blob = (x, z, rx, rz, angle, alpha) => {
      g.save();
      g.translate((x + SPAN / 2) * k, (z + SPAN / 2) * k);
      g.rotate(angle);
      g.scale(rx * k, rz * k);
      const fill = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      fill.addColorStop(0, `rgba(255,255,255,${alpha})`);
      fill.addColorStop(.55, `rgba(255,255,255,${alpha * .75})`);
      fill.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = fill;
      g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill();
      g.restore();
    };
    const edge = a => 16.5 * (1 + .14 * Math.sin(a * 3 + 1) + .09 * Math.sin(a * 5 + 2.5) + .06 * Math.sin(a * 11));
    for (let i = 0; i < 95; i++) {
      const a = i * 2.39996, d = Math.sqrt((i + .5) / 95) * edge(a) * (.9 + rand() * .2);
      const x = Math.cos(a) * d, z = Math.sin(a) * d, r = 1.3 + rand() * 1.9;
      blob(x, z, r * 1.2, r, rand() * 3, .16);
      for (let j = 0; j < 30; j++) {
        const b = rand() * 6.3, e = Math.pow(rand(), .7) * r * 1.5;
        blob(x + Math.cos(b) * e, z + Math.sin(b) * e, .28 + rand() * .42, .14 + rand() * .2, rand() * 3, .62);
      }
    }
    // Thân và cành: bóng bắt đầu đúng ở gốc (bù độ lệch theo hướng nắng)
    const at = (x, z, h) => [x + .5 * (9 - h), z + .56 * (9 - h)];
    const limb = (a, b, r0, r1) => {
      for (let i = 0; i <= 60; i++) {
        const t = i / 60, r = r0 + (r1 - r0) * t;
        blob(a[0] + (b[0] - a[0]) * t + Math.sin(t * 9) * .35, a[1] + (b[1] - a[1]) * t, r, r, 0, .5);
      }
    };
    limb(at(.3, .3, 0), at(0, 0, 14), 2, .9);
    for (let i = 0; i < 7; i++) {
      const a = i * .9 + .3;
      limb(at(0, 0, 13), at(Math.cos(a) * 11, Math.sin(a) * 11, 19), .7, .2);
    }
    return new THREE.CanvasTexture(c);
  }

    function qrTexture() {
    const n = matrix.length, data = new Uint8Array(n * n * 4);
    matrix.forEach((row, r) => [...row].forEach((bit, c) => data.fill(bit === '1' ? 255 : 0, (r * n + c) * 4, (r * n + c) * 4 + 4)));
    const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    tex.needsUpdate = true;
    return tex;
  }

  const vec = (x, y, z) => new THREE.Vector3(x, y, z);
  const shared = {
        uMap: { value: qrTexture() },
    uTime: { value: 0 }, uWind: { value: 1 }, uGrow: { value: 1 }, uQR: { value: 0 },
    uWet: { value: 0 }, uRain: { value: 0 }, uFlash: { value: 0 }, uShade: { value: .5 },
    uSpan: { value: SPAN }, uPeach: { value: 0 }, uShadow: { value: shadowTexture() },
    uSunDir: { value: vec(.4, .8, .45) }, uSun: { value: vec(.6, .55, .45) }, uAmb: { value: vec(.6, .58, .55) },
  };

  function geometry(attrs) {
    const geo = new THREE.BufferGeometry();
    Object.entries(attrs).forEach(([name, [data, size]]) =>
      geo.setAttribute(name, new THREE.Float32BufferAttribute(data, size)));
    return geo;
  }
  function material(kind) {
    return new THREE.ShaderMaterial({
      uniforms: Object.assign({ uKind: { value: kind } }, shared),
      vertexShader: SHADERS.worldVert, fragmentShader: SHADERS.worldFrag, side: THREE.DoubleSide,
    });
  }
  function addMesh(geo, mat, Type = THREE.Mesh) {
    const obj = new Type(geo, mat);
    obj.frustumCulled = false;
    scene.add(obj);
    return obj;
  }
  const KIND = { wood: 0, leaves: 1, flowers: 2, soil: 3, grass: 1 };
  const gardens = {};                           // mỗi loài dựng một lần rồi giữ lại
  function garden(kind) {
    if (gardens[kind]) return gardens[kind];
    const data = buildWorld(matrix, kind);
    data.meshes = Object.entries(data.parts).map(([name, d]) => addMesh(geometry({
      position: [d.pos, 3], normal: [d.nor, 3], aColor: [d.col, 3], aW: [d.w, 3], aAxis: [d.axis, 3],
    }), material(KIND[name])));
    delete data.parts;
    return (gardens[kind] = data);
  }

  // ---------- Cánh mai lìa cành ----------
  const MAX = 500;
  const petalData = { position: new Float32Array(MAX * 45), normal: new Float32Array(MAX * 45) };
  const petalColor = [], petalW = new Array(MAX * 45).fill(0);
  for (let i = 0; i < MAX * 15; i++) petalColor.push(1, i % 3 ? .86 : .66, .05);
  const petalGeo = geometry({ position: [petalData.position, 3], normal: [petalData.normal, 3], aColor: [petalColor, 3], aW: [petalW, 3] });
  addMesh(petalGeo, material(2));
  const petals = Array.from({ length: MAX }, () => ({ alive: false, rest: 0 }));
  function spawn(q) {
    const b = world.blooms[Math.random() * world.blooms.length | 0];
    Object.assign(q, {
      alive: true, rest: 0, x: b[0], y: b[1], z: b[2], v: 1.3 + Math.random() * 1.8,
      k: Math.random() * 6.3, s: .17 + Math.random() * .13,
    });
  }
  const OUTLINE = [[-.2, .65], [.55, .75], [1, .35], [1, -.35], [.55, -.75], [-.2, -.65]];
  let budget = 0;
  function updatePetals(dt, t, wind, qr) {
    budget = Math.min(8, budget + dt * now.fall);
    const pos = petalGeo.attributes.position, nor = petalGeo.attributes.normal;
    petals.forEach((q, i) => {
      if (!q.alive && budget >= 1) { spawn(q); budget--; }
      let s = 0;
      if (q.alive) {
        if (q.y > .3) {
          q.y -= q.v * dt;
          q.x += (wind * 2.2 + Math.sin(t * 2 + q.k) * 1.4) * dt;
          q.z += Math.cos(t * 1.6 + q.k) * 1.2 * dt;
        } else q.rest += dt;
        if (q.rest > 5 || Math.abs(q.x) > SPAN / 2) q.alive = false;
        // cánh bay sát ống kính thì thu nhỏ để không che khung hình
        else s = q.s * (1 - qr) * clamp((camera.position.distanceTo(q) - 5) / 7, 0, 1);
      }
      const flying = q.y > .3, a = flying ? t * 3 + q.k : q.k, tilt = flying ? Math.sin(t * 4 + q.k) : 0;
      const ux = Math.cos(a) * s, uz = Math.sin(a) * s, vx = -uz, vz = ux, vy = tilt * s * .7;
      const at = ([u, v]) => [q.x + ux * u + vx * v, q.y + vy * v + (flying ? 0 : .08), q.z + uz * u + vz * v];
      for (let e = 0; e < 5; e++) [[-.8, 0], OUTLINE[e], OUTLINE[e + 1]].forEach((uv, j) => {
        const id = i * 15 + e * 3 + j;
        pos.array.set(q.alive ? at(uv) : [0, -50, 0], id * 3);
        nor.array.set([0, 1, 0], id * 3);
      });
    });
    pos.needsUpdate = nor.needsUpdate = true;
  }

  // ---------- Đổi giữa mai và đào ----------
  const PETAL = { mai: [[1, .86, .05], [1, .66, .05]], dao: [[1, .80, .87], [1, .62, .75]] };
  function plant(kind) {
    species = kind;
    world = garden(kind);
    Object.entries(gardens).forEach(([k, g]) => g.meshes.forEach(o => (o.visible = k === kind)));
    shared.uPeach.value = kind === 'dao' ? 1 : 0;
    const color = petalGeo.attributes.aColor;
    for (let i = 0; i < MAX * 15; i++) color.array.set(PETAL[kind][i % 3 ? 0 : 1], i * 3);
    color.needsUpdate = true;
    petals.forEach(q => (q.alive = false));
    document.body.classList.toggle('dao', kind === 'dao');
    // $('title').textContent = document.title = kind === 'dao' ? 'Lão Đào' : 'Lão Mai';
    document.querySelectorAll('[data-tree]').forEach(b => b.classList.toggle('active', b.dataset.tree === kind));
    try {
      const url = new URL(location.href);
      url.searchParams.set('cay', kind);
      history.replaceState(null, '', url);
    } catch (e) { /* một số trình duyệt không cho đổi địa chỉ khi mở bằng file */ }
  }
  let swapping = false;
  function swap(kind) {
    if (kind === species || swapping) return;
    swapping = true;
    if (move) { stop(); view = isQR ? qrView() : Object.assign(treeView(), { az: view.az }); }
    document.body.classList.add('loading');
    // chờ lớp che hiện ra rồi mới dựng cây (lần đầu tốn vài giây)
    setTimeout(() => {
      plant(kind);
      gsap.fromTo(shared.uGrow, { value: .02 }, { value: 1, duration: 2.2, ease: 'power3.out', overwrite: true });
      document.body.classList.remove('loading');
      swapping = false;
    }, 350);
  }
  document.querySelectorAll('[data-tree]').forEach(b => (b.onclick = () => swap(b.dataset.tree)));

  // ---------- Mưa, đom đóm / bụi nắng, sét ----------
  const rainPos = [], drop = [];
  for (let i = 0; i < 2600; i++) {
    const x = (Math.random() - .5) * 80, y = Math.random() * 46, z = (Math.random() - .5) * 60, v = 28 + Math.random() * 16;
    rainPos.push(x, y, z, x, y, z);
    drop.push(0, v, 1, v);
  }
  const rainU = { uTime: { value: 0 }, uSlant: { value: .1 }, uAlpha: { value: 0 } };
  addMesh(geometry({ position: [rainPos, 3], aDrop: [drop, 2] }), new THREE.ShaderMaterial({
    uniforms: rainU, vertexShader: SHADERS.rainVert, fragmentShader: SHADERS.rainFrag,
    transparent: true, depthWrite: false,
  }), THREE.LineSegments);

  const motePos = [];
  for (let i = 0; i < 220; i++) motePos.push((Math.random() - .5) * 44, 1 + Math.random() * 24, (Math.random() - .5) * 44);
  const moteU = { uTime: shared.uTime, uPixel: { value: pixel }, uAlpha: { value: 0 }, uColor: { value: vec(1, .85, .4) } };
  addMesh(geometry({ position: [motePos, 3] }), new THREE.ShaderMaterial({
    uniforms: moteU, vertexShader: SHADERS.moteVert, fragmentShader: SHADERS.moteFrag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), THREE.Points);

  const boltGeo = geometry({ position: [new Float32Array(16 * 6), 3] });
  const boltU = { uAlpha: { value: 0 } };
  addMesh(boltGeo, new THREE.ShaderMaterial({
    uniforms: boltU, vertexShader: SHADERS.boltVert, fragmentShader: SHADERS.boltFrag,
    transparent: true, depthWrite: false,
  }), THREE.LineSegments);
  let flash = 0, nextBolt = 2;
  function strike() {
    const pos = boltGeo.attributes.position, a = view.az, side = (Math.random() - .5) * 50;
    // đặt tia sét phía sau cây theo hướng nhìn
    let x = Math.cos(a) * side - Math.sin(a) * 25, z = -Math.sin(a) * side - Math.cos(a) * 25, y = 46;
    for (let i = 0; i < 16; i++) {
      const nx = x + (Math.random() - .5) * 5, ny = y - 2.9, nz = z + (Math.random() - .5) * 2;
      pos.array.set([x, y, z, nx, ny, nz], i * 6);
      x = nx; y = ny; z = nz;
    }
    pos.needsUpdate = true;
    flash = 1;
  }

  // ---------- Thời tiết ----------
  // sky1/sky2: trời; sun/amb: ánh sáng
  const WEATHER = {
    sun:   { sky1: '#fff6dc', sky2: '#9fd0ee', sun: [.62, .55, .4], amb: [.6, .58, .56], wind: .8, speed: 1, rain: 0, wet: 0, shade: .62, fall: 7, motes: .55, mote: [1, .82, .35], orb: 1, night: 0 },
    rain:  { sky1: '#aebbc6', sky2: '#56687a', sun: [.2, .23, .28], amb: [.56, .6, .66], wind: 1.2, speed: 1.3, rain: .42, wet: 1, shade: .14, fall: 14, motes: 0, mote: [1, 1, 1], orb: 0, night: 0 },
    storm: { sky1: '#4d5468', sky2: '#141826', sun: [.15, .16, .24], amb: [.38, .4, .5], wind: 3, speed: 2.3, rain: .6, wet: 1, shade: .08, fall: 90, motes: 0, mote: [1, 1, 1], orb: 0, night: 0 },
    gold:  { sky1: '#ffd9a0', sky2: '#6f7fb8', sun: [.98, .66, .3], amb: [.5, .45, .48], wind: .7, speed: .8, rain: 0, wet: 0, shade: .55, fall: 16, motes: .9, mote: [1, .78, .35], orb: 1, night: 0 },
    night: { sky1: '#2b3d70', sky2: '#060a1c', sun: [.22, .3, .52], amb: [.34, .37, .52], wind: .5, speed: .8, rain: 0, wet: 0, shade: .3, fall: 4, motes: 1, mote: [.8, 1, .35], orb: 1, night: 1 },
  };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function flatten(w) {
    const out = {};
    Object.entries(w).forEach(([k, v]) => {
      if (typeof v === 'number') out[k] = v;
      else (typeof v === 'string' ? hex(v) : v).forEach((c, i) => (out[k + i] = c));
    });
    return out;
  }
  const now = flatten(WEATHER.sun);
  let mode = 'sun';
  function tweenWeather(name) {
    gsap.to(now, Object.assign(flatten(WEATHER[name]), { duration: 2.2, ease: 'power2.inOut', overwrite: true }));
  }
  function setWeather(name) {
    mode = name;
    tweenWeather(name);
    document.querySelectorAll('[data-weather]').forEach(b => b.classList.toggle('active', b.dataset.weather === name));
    nextBolt = 1;
  }
  document.querySelectorAll('[data-weather]').forEach(b => (b.onclick = () => setWeather(b.dataset.weather)));

  // ---------- Camera ----------
  // view: hướng, độ ngẩng, điểm nhìn, chiều cao khung (world), góc ống kính
  const size = { w: 1, h: 1 };
  const treeView = () => ({
    az: .5, el: .12, tx: 0, tz: 0, ty: 13, h: Math.max(41, 57 * size.h / size.w), fov: 32,
  });
  const qrView = () => ({
    az: 0, el: Math.PI / 2, tx: 0, tz: 0, ty: 0,
    h: Math.max((SPAN + 2) * size.h / size.w, (SPAN + 1) * size.h / Math.max(size.h - 310, 220)), fov: 1.2,
  });
  let view = null, move = null, isQR = false;

  function applyCamera() {
    const half = Math.tan(view.fov * Math.PI / 360), d = view.h / 2 / half;
    camera.position.set(
      view.tx + Math.sin(view.az) * Math.cos(view.el) * d,
      view.ty + Math.sin(view.el) * d,
      view.tz + Math.cos(view.az) * Math.cos(view.el) * d);
    camera.rotation.set(-view.el, view.az, roll);
    camera.fov = view.fov;
    camera.near = Math.max(.4, d - 110);
    camera.far = d + 140;
    camera.updateProjectionMatrix();
  }
  const nearestTurn = a => Math.round(a / (Math.PI * 2)) * Math.PI * 2;

  function setUI(qr) {
    isQR = qr;
    $('btnQR').classList.toggle('active', qr);
    $('btnTree').classList.toggle('active', !qr);
    $('hint').textContent = qr ? 'Mở camera điện thoại để quét mã' : 'Kéo để xoay · chọn thời tiết bên phải';
  }
  // Ống kính thu hẹp dần theo cấp số nhân để phối cảnh chuyển mượt
  function shot(from, to, t) {
    const k = f => Math.tan(f * Math.PI / 360);
    view.az = lerp(from.az, to.az, t);
    view.el = lerp(from.el, to.el, t);
    view.ty = lerp(from.ty, to.ty, t);
    view.tx = lerp(from.tx, to.tx, t);
    view.tz = lerp(from.tz, to.tz, t);
    view.h = lerp(from.h, to.h, t);
    view.fov = Math.atan(k(from.fov) * Math.pow(k(to.fov) / k(from.fov), t)) * 360 / Math.PI;
  }
  // Chạy lần lượt qua các cảnh
  function play(shots) {
    stop();
    move = gsap.timeline({ onComplete: () => { move = null; } });
    let from = Object.assign({}, view);
    shots.forEach(([to, duration, ease]) => {
      const start = from, step = { t: 0 };
      move.to(step, { t: 1, duration, ease, onUpdate: () => shot(start, to, step.t) });
      from = to;
    });
  }
  function stop() { if (move) move.kill(); move = null; endFilm(); }

  let filming = false, roll = 0;
  function endFilm() {
    if (!filming) return;
    filming = false;
    roll = 0;
    document.body.classList.remove('cine');
    $('focus').style.opacity = 0;
    if (mode === 'sun') tweenWeather('sun');
  }

  // Đường cong mượt qua các mốc (Hermite đơn điệu: không giật, không vọt lố)
  function curve(times, values) {
    const n = times.length;
    const slope = i => (values[i + 1] - values[i]) / (times[i + 1] - times[i]);
    const m = values.map((_, i) => {
      if (i === 0 || i === n - 1) return 0;          // khởi đầu và kết thúc êm
      const a = slope(i - 1), b = slope(i);
      if (a * b <= 0) return 0;
      const h0 = times[i] - times[i - 1], h1 = times[i + 1] - times[i];
      return 3 * (h0 + h1) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b);
    });
    return t => {
      let i = 0;
      while (i < n - 2 && t > times[i + 1]) i++;
      const h = times[i + 1] - times[i], u = clamp((t - times[i]) / h, 0, 1), u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * values[i] + (u3 - 2 * u2 + u) * h * m[i] +
        (-2 * u3 + 3 * u2) * values[i + 1] + (u3 - u2) * h * m[i + 1];
    };
  }

  // Một cú máy duy nhất: [giây, phần vòng quay, ngẩng, x, y, z, khung, ống kính, nghiêng, mờ rìa]
  function oneShot() {
    const fit = h => Math.max(h, h * 1.1 * size.h / size.w);
    const from = view, a = from.az;
    const end = Math.ceil((a + 5.8) / (Math.PI * 2)) * Math.PI * 2;   // luôn quay một chiều
    const top = qrView();
    // chùm hoa ngoài rìa tán, đúng hướng máy đang lượn tới, để quay cận
    const heading = a + (end - a) * .65;
    const score = p => Math.cos(Math.atan2(p[0], p[2]) - heading) * 14 - Math.abs(Math.hypot(p[0], p[2]) - 18);
    const [bx, by, bz] = world.blooms.reduce((best, p) => (score(p) > score(best) ? p : best));
    const keys = [
      [0,    0,   from.el, from.tx, from.ty, from.tz, from.h,  from.fov, 0,     0],
      [4,    .17, .17,     .5,      1.9,     .3,      9,       38,       -.07,  1],   // sà xuống gốc
      [8,    .33, -.04,    0,       8,       0,       10,      46,       .03,   .6],  // xoắn theo thân
      [12,   .49, -.27,    0,       16.5,    0,       16,      64,       .09,   0],   // ngửa mặt dưới tán
      [16,   .65, -.06,    bx,      by,      bz,      7.5,     30,       .02,   1],  // lướt qua chùm hoa
      [20.5, .79, .13,     0,       13,      0,       fit(37), 24,       -.04,  0],   // lùi ra toàn cảnh
      [24.5, .92, .82,     0,       6,       0,       (fit(37) + top.h) / 2, 14, 0, 0],
      [28,   1,   top.el,  0,       0,       0,       top.h,   top.fov,  0,     0],   // thành mã QR
    ];
    const lens = f => Math.log(Math.tan(f * Math.PI / 360));
    const times = keys.map(k => k[0]);
    const track = fn => curve(times, keys.map(fn));
    const spin = track(k => k[1]), el = track(k => k[2]), tx = track(k => k[3]), ty = track(k => k[4]),
      tz = track(k => k[5]), h = track(k => Math.log(k[6])), fov = track(k => lens(k[7])),
      bank = track(k => k[8]), blur = track(k => k[9]);
    const total = times[times.length - 1];
    return { total, at(t) {
      return {
        view: { az: a + (end - a) * spin(t), el: el(t), tx: tx(t), ty: ty(t), tz: tz(t),
          h: Math.exp(h(t)), fov: Math.atan(Math.exp(fov(t))) * 360 / Math.PI },
        roll: bank(t), blur: blur(t),
      };
    } };
  }

  function showQR() {
    if (isQR) return;
    setUI(true);
    stop();
    filming = true;
    document.body.classList.add('cine');
    if (mode === 'sun') tweenWeather('gold');
    const path = oneShot(), clock = { t: 0 };
    move = gsap.timeline({ onComplete: () => { move = null; endFilm(); } });
    move.to(clock, { t: path.total, duration: path.total, ease: 'none', onUpdate: () => {
      const f = path.at(clock.t);
      Object.assign(view, f.view);
      roll = f.roll;
      $('focus').style.opacity = f.blur;
      document.body.classList.toggle('cine', clock.t < path.total - 4);
    } });
  }
  function showTree() {
    setUI(false);
    const to = treeView();
    to.az = nearestTurn(view.az) + .5;
    play([[to, 2.4, 'power2.inOut']]);
  }
  $('btnQR').onclick = showQR;
  $('btnTree').onclick = showTree;

  // ---------- Tạo mã từ nội dung người dùng nhập ----------
  const maker = $('maker'), input = $('qrText');
  input.value = new URLSearchParams(location.search).get('qr') || '';
  $('btnNew').onclick = () => { maker.hidden = !maker.hidden; if (!maker.hidden) input.focus(); };
  $('btnClose').onclick = () => (maker.hidden = true);
  maker.onsubmit = e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    if (typeof qrcode !== 'function') $('makerMsg').textContent = 'Chưa tải được thư viện tạo mã. Hãy kiểm tra mạng.';
    else if (!makeMatrix(text)) $('makerMsg').textContent = 'Nội dung quá dài. Hãy rút gọn (khoảng 100 ký tự).';
    else location.search = '?cay=' + species + '&qr=' + encodeURIComponent(text);   // tải lại, cây mọc theo mã mới
  };

  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    // chạm khi đang chiếu cảnh: bỏ qua tới đích
    if (move && isQR) { stop(); view = qrView(); return; }

    stop();
    drag = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const low = treeView(), high = qrView();
    const p = clamp((view.el - low.el) / (high.el - low.el) + (e.clientY - drag.y) / 320, 0, 1);
    const az = view.az - (e.clientX - drag.x) * .008 * (1 - p);
    low.az = az; high.az = nearestTurn(az);
    shot(low, high, p);
    drag = { x: e.clientX, y: e.clientY };
  });
  const release = () => {
    if (!drag) return;
    drag = null;
    const qr = view.el > .85;
    setUI(qr);
    const to = qr ? Object.assign(qrView(), { az: nearestTurn(view.az) }) : Object.assign(treeView(), { az: view.az });
    play([[to, 1.2, 'power2.inOut']]);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  function resize() {
    size.w = innerWidth; size.h = innerHeight;
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    if (!move) {
      const az = view ? view.az : .5;
      view = isQR ? qrView() : Object.assign(treeView(), { az });
    }
  }
  addEventListener('resize', resize);
  resize();
  setUI(false);
  plant(new URLSearchParams(location.search).get('cay') === 'dao' ? 'dao' : 'mai');

  gsap.fromTo(shared.uGrow, { value: .02 }, { value: 1, duration: 2.4, ease: 'power3.out' });

    const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 256;
  const pen = glowCanvas.getContext('2d');
  const glow = pen.createRadialGradient(128, 128, 0, 128, 128, 128);
  [[0, 1], [.2, 1], [.24, .5], [.5, .14], [1, 0]].forEach(([stop, a]) => glow.addColorStop(stop, `rgba(255,255,255,${a})`));
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 256, 256);
  const orb = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(glowCanvas), transparent: true, depthWrite: false,
  }));
  // vị trí cố định trong không gian: phía sau cây, lệch trái so với góc nhìn ban đầu
  orb.position.set(-Math.sin(.5) * 90 - Math.cos(.5) * 30, 38, -Math.cos(.5) * 90 + Math.sin(.5) * 30);
  orb.scale.set(24, 24, 1);
  scene.add(orb);

  // ---------- Vòng lặp ----------
  const clock = new THREE.Clock();
  let elapsed = 0, windTime = 0;
  const root = document.documentElement.style;
  const css = (a, b, t) => `rgb(${[0, 1, 2].map(i => Math.round(lerp(a[i], b[i], t))).join(',')})`;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), .05);
    elapsed += dt;
    windTime += dt * now.speed;
    if (!drag && !move && !isQR) view.az += dt * .1;
    applyCamera();

    const qr = smoothstep(view.el, .6, 1.5), calm = 1 - smoothstep(view.el, .45, 1.35);
    shared.uQR.value = qr;
    shared.uTime.value = windTime;
    shared.uWind.value = now.wind * calm;
    shared.uWet.value = now.wet;
    shared.uRain.value = now.rain * 1.6;
    shared.uShade.value = now.shade;
    shared.uSun.value.set(now.sun0, now.sun1, now.sun2);
    shared.uAmb.value.set(now.amb0, now.amb1, now.amb2);

    nextBolt -= dt;
    if (mode === 'storm' && nextBolt <= 0 && qr < .2) { strike(); nextBolt = 1.5 + Math.random() * 3.5; }
    flash = Math.max(0, flash - dt * 3.5);
    const flicker = flash * (.6 + .4 * Math.sin(elapsed * 55));
    shared.uFlash.value = flicker * .7;
    boltU.uAlpha.value = flicker * (1 - qr);

    rainU.uTime.value = elapsed;
    rainU.uSlant.value = .06 + now.wind * .12;
    rainU.uAlpha.value = now.rain * (1 - qr);
    moteU.uAlpha.value = now.motes * (1 - qr);
    moteU.uColor.value.set(now.mote0, now.mote1, now.mote2);
    updatePetals(dt, windTime, now.wind * calm, qr);

    const cream = [252, 244, 224];
    root.setProperty('--sky1', css([now.sky10, now.sky11, now.sky12], cream, qr));
    root.setProperty('--sky2', css([now.sky20, now.sky21, now.sky22], cream, qr));
    root.setProperty('--flash', (flicker * .35 * (1 - qr)).toFixed(3));
        orb.material.opacity = now.orb * (1 - qr);
    orb.material.color.setRGB(lerp(1, .85, now.night), lerp(.93, .9, now.night), lerp(.7, 1, now.night));
    document.body.classList.toggle('dark', qr < .5 && (now.sky20 < 110));
    document.body.classList.toggle('night', now.night > .5);
    renderer.render(scene, camera);
  });
})();
