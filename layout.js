// Dữ liệu mã QR và cách dựng cây mai già (không phụ thuộc Three.js)

// Mã QR lấy từ ảnh mẫu (37x37)
const DEFAULT_QR = `
1111111001101011111110010010101111111
1000001000100000101010011000001000001
1011101011001000001101000110001011101
1011101011111111011111101100101011101
1011101001000101110001010100001011101
1000001001111001101111000110001000001
1111111010101010101010101010101111111
0000000001000010101000011011100000000
0001101100100101010001101110000001100
1101010000111100110111110110100010100
0111111100110100000011101101111101101
1100010101001111100100010010111100111
0000001001001000100111011001101100001
0111010101011011011010111011010110100
0010001010100110001011011011010111111
0111110100010010011011100011011011111
1101001111111110101010111100101000110
0111110101110001010010000001010000110
0001101001000111111111010101000110101
0000000101110001100011010110100101000
1001001001110111101101010011111011011
1101110001111110100011100011100110010
1101111100011000001011011011000011011
0101100101010101001010100011100101101
0001011101100111011011010110111000000
1100000000100100010010101100101110010
1110111100111001110010000110101111111
1010100000111011001101101011010010111
1000001111000010110110011100111110110
0000000010011000011101101010100011100
1111111011010101100100011000101011101
1000001001000001001011000101100011011
1011101010010011101011001011111110011
1011101011101100001110100011101001000
1011101000100011111111001001100111111
1000001001000110011001100010001101111
1111111001100101100001000000111011001`.trim().split('\n');

// Tạo mã 37x37 (version 5) cho nội dung bất kỳ, để cây luôn giữ đúng dáng.
// Trả về null nếu nội dung quá dài.
function makeMatrix(text) {
  qrcode.stringToBytes = t => Array.from(new TextEncoder().encode(t));   // hỗ trợ tiếng Việt
  for (const level of ['M', 'L']) {
    try {
      const qr = qrcode(5, level);
      qr.addData(text);
      qr.make();
      return Array.from({ length: 37 }, (_, r) =>
        Array.from({ length: 37 }, (_, c) => (qr.isDark(r, c) ? '1' : '0')).join(''));
    } catch (e) { /* không vừa thì thử mức sửa lỗi thấp hơn */ }
  }
  return null;
}
// Link mặc định khi mở trang; có ?qr=... thì dùng nội dung đó
const DEFAULT_LINK = 'https://duyanh-dev.github.io/something-is-coming/';

function getMatrix() {
  const text = new URLSearchParams(location.search).get('qr') || DEFAULT_LINK;
  return (typeof qrcode === 'function' && makeMatrix(text)) || DEFAULT_QR;
}

// Nội dung lấy từ địa chỉ trang (?qr=...), không có thì dùng mã mẫu
function getMatrix() {
  const text = new URLSearchParams(location.search).get('qr');
  return (text && typeof qrcode === 'function' && makeMatrix(text)) || DEFAULT_QR;
}

// Toàn bộ cây và mặt đất. Thân, rễ và cành lớn được "đúc" thành MỘT khối liền
// (trường khoảng cách + surface nets); cành nhỏ, lá, hoa dựng bằng tam giác.
// Mỗi cụm tán nằm đúng trên một ô tối của mã QR.
const SPECIES = {
  mai: {
    seed: 2027, flowers: 7, hang: [1.3, 2.7], size: [.4, .52], buds: 2, along: 0,
    edge: ['#ffe21a', '#ffd400', '#ffee55', '#ffc800'], heart: '#ee7600', body: '#ffb000', bodyMix: .45,
    filament: ['#c85a00', '#8a3b00'], anther: null, budColors: ['#b9a21c', '#d8bd10', '#8a8a1e'],
    bark: ['#24160d', '#6a4c36', '#98846c'],
    leaf: ['#1d4716', '#27561a', '#31611d', '#173d14', '#3a641b'], young: ['#5b3b12', '#6a4514'],
  },
  dao: {
    seed: 1789, flowers: 2, hang: [.4, 1.3], size: [.44, .58], buds: 4, along: .4,
    edge: ['#ffc9da', '#ffbbd0', '#ffd6e3', '#ffadc6', '#ffc2d6'], heart: '#d6456f', body: '#f286a8', bodyMix: .4,
    filament: ['#cf3f6c', '#ffd8e2'], anther: ['#ffd96a', '#d9a21a'], budColors: ['#d9487a', '#ee7ea2', '#b92c5c'],
    bark: ['#22110f', '#66423a', '#98807a'],
    leaf: ['#274a1c', '#325a21', '#3d6624', '#1f401a', '#486b22'], young: ['#6b3030', '#74402c'],
  },
};

function buildWorld(matrix, kind) {
  const sp = SPECIES[kind] || SPECIES.mai;
  const n = matrix.length, half = (n - 1) / 2, R = half * 1.25, SPAN = n + 8;
  let seed = sp.seed;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const between = (a, b) => a + rand() * (b - a);
  const pick = list => list[Math.floor(rand() * list.length)];
  const mesh = () => ({ pos: [], nor: [], col: [], w: [], axis: [] });
  const wood = mesh(), leaves = mesh(), flowers = mesh(), soil = mesh(), grass = mesh();

  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
  const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  const sub = (a, b) => add(a, b, -1);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
  const along = d => { const u = unit(d).map(v => v * v * v * v); const s = u[0] + u[1] + u[2] || 1; return u.map(v => v / s); };
  const STILL = [1, 0, 0];        // [uốn theo gió, rung riêng, pha]
  const tri = (m, a, b, c, ca, cb = ca, cc = ca, w = STILL) => {
    const nor = unit(cross(sub(b, a), sub(c, a)));
    [[a, ca], [b, cb], [c, cc]].forEach(([p, k]) => {
      m.pos.push(...p); m.nor.push(...nor); m.col.push(...(typeof k === 'string' ? rgb(k) : k));
      m.w.push(...w); m.axis.push(0, 1, 0);
    });
  };

  // Nhiễu 3D cho độ sần của vỏ
  const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  function noise(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    const f = t => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), L = (a, b, t) => a + (b - a) * t;
    const face = k => L(L(hash(X, Y, k), hash(X + 1, Y, k), u), L(hash(X, Y + 1, k), hash(X + 1, Y + 1, k), u), v);
    return L(face(Z), face(Z + 1), w);
  }
  const bark = (q, groove) => {
    const tone = noise(q[0] * .9, q[1] * .7, q[2] * .9);
    return mixc(rgb(sp.bark[0]), mixc(rgb(sp.bark[1]), rgb(sp.bark[2]), tone * 1.6 - .3), .25 + groove * .85);
  };

  function smooth(ctrl, steps) {
    const out = [];
    for (let i = 0; i + 1 < ctrl.length; i++) {
      const [a, b, c, d] = [ctrl[Math.max(i - 1, 0)], ctrl[i], ctrl[i + 1], ctrl[Math.min(i + 2, ctrl.length - 1)]];
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        out.push(b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
      }
    }
    out.push(ctrl[ctrl.length - 1]);
    return out;
  }

  // Ống mảnh cho cành nhỏ
  function tube(points, radii, sides) {
    const rings = points.map((p, i) => {
      const dir = unit(sub(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]));
      const u = unit(cross(dir, Math.abs(dir[0]) < .9 ? [1, 0, 0] : [0, 0, 1])), v = cross(dir, u);
      return Array.from({ length: sides }, (_, s) => {
        const a = s / sides * Math.PI * 2, nor = add(u.map(k => k * Math.cos(a)), v, Math.sin(a));
        const q = add(p, nor, radii[i]);
        return { q, nor, c: bark(q, .7), ax: along(dir) };
      });
    });
    const put = v => { wood.pos.push(...v.q); wood.nor.push(...v.nor); wood.col.push(...v.c); wood.w.push(...STILL); wood.axis.push(...v.ax); };
    for (let i = 0; i + 1 < rings.length; i++) for (let s = 0; s < sides; s++) {
      const t = (s + 1) % sides;
      [rings[i][s], rings[i][t], rings[i + 1][t], rings[i][s], rings[i + 1][t], rings[i + 1][s]].forEach(put);
    }
  }

  // ---------- Khung xương cây ----------
  const limbs = [];
  // một cành: đường cong qua các điểm, bán kính giảm dần từ r0 tới r1
  function limb(ctrl, r0, r1, steps = 9, power = .85) {
    const path = smooth(ctrl, steps), last = path.length - 1;
    const rad = path.map((_, i) => r0 + (r1 - r0) * Math.pow(i / last, power));
    limbs.push({ path, rad });
    return { path, rad, at: t => Math.round(t * last) };
  }
  const bump = (x, z) => .14 * Math.sin(x * .9 + Math.sin(z * .7)) * Math.cos(z * 1.1) + .08 * Math.sin(x * 2.3 + z * 1.7) +
    .5 * Math.exp(-(x * x + z * z) / 14);
  const height = (x, z) => 15 + 10 * Math.max(0, 1 - (x * x + z * z) / (R * R)) +
    Math.sin(x * .55 + 1) * Math.cos(z * .5) * 1.7 + Math.sin(x * .95) * Math.sin(z * .85) * 1.1;

  // Thân: ngắn, mập, uốn chữ S, có các thớ gỗ xoắn nổi quanh thân
  const trunk = limb([[.5, -.5, .3], [-.6, 1.8, .2], [-.9, 3.8, -.4], [.1, 5.8, -.2], [.7, 7.8, .2], [.2, 10, .4], [-.2, 12.2, 0]], 1.4, .92, 12, .75);
  for (let s = 0; s < 4; s++) {
    const path = trunk.path.filter((_, i) => i % 4 === 0).map((p, i, all) => {
      const t = i / (all.length - 1), a = s * 1.6 + t * 4.4, out = 1.5 - t * .72;
      return [p[0] + Math.cos(a) * out, p[1], p[2] + Math.sin(a) * out];
    });
    limb(path, .62, .34, 6);
    limbs[limbs.length - 1].blend = .2;
  }

  // Rễ nổi: to, u nần, bò ngoằn ngoèo trên mặt đất rồi chia rễ con, rễ tơ
  function rootLimb(start, angle, len, r0, level, arch) {
    const steps = 6, pts = [start];
    let a = angle, x = start[0], z = start[2];
    for (let k = 1; k <= steps; k++) {
      a += between(-.45, .45);
      x += Math.cos(a) * len / steps; z += Math.sin(a) * len / steps;
      const t = k / steps, r = r0 * (1 - t * .85);
      const lift = (start[1] - bump(start[0], start[2])) * Math.pow(1 - t, 3);
      pts.push([x, bump(x, z) + r * .5 + lift + Math.sin(Math.PI * t) * arch - (k === steps ? .25 : 0), z]);
    }
    const path = smooth(pts, 6);
    const rad = path.map((_, i) => {
      const t = i / (path.length - 1);
      return r0 * (1 - t * .88) * (1 + .2 * Math.sin(t * 23 + angle * 5));   // nổi u, thắt khúc
    });
    const fine = r0 < .24;
    if (fine) tube(path, rad, 6);
    else limbs.push({ path, rad, blend: r0 * .3 });
    if (level) for (let j = 0; j < 3; j++) {
      const at = 8 + j * 8 + Math.floor(between(-2, 3));
      rootLimb(path[at], a + (j % 2 ? 1 : -1) * between(.6, 1.3), len * between(.35, .55), rad[at] * .75, level - 1, 0);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + between(-.25, .25);
    rootLimb([.5 + Math.cos(a) * .95, between(1.4, 3), .3 + Math.sin(a) * .95], a, between(5, 7.4), between(.74, 1.08), 2, i % 3 === 0 ? .75 : .1);
  }

  // ---------- Hệ cành phân cấp: thân → cành cha → cành con → nhánh tăm ----------
  // Mỗi ô tối của mã là một đầu nhánh. Gom các đầu nhánh thành cụm, chia đôi dần;
  // cành càng đỡ nhiều cụm tán thì càng to, nên luôn thuôn dần tự nhiên.
  const targets = [];
  matrix.forEach((row, r) => [...row].forEach((bit, c) => {
    if (bit === '1') targets.push([c - half, height(c - half, r - half) - .5, r - half]);
  }));
  const radiusOf = count => .058 * Math.pow(count, .46);
  const onTwigs = [];
  const mean = set => [0, 1, 2].map(k => set.reduce((s, p) => s + p[k], 0) / set.length);
  const bezier = (a, b, c, d, t) => a.map((_, k) => {
    const u = 1 - t;
    return u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
  });
  // Một đoạn cành: nối tiếp mượt theo hướng cành cha rồi mới rẽ, hơi khúc khuỷu
  function segment(from, dir, to, r0, r1) {
    const len = Math.hypot(...sub(to, from)), wild = Math.min(.9, len * .16);
    const c1 = add(from, dir, len * .38);
    const c2 = [to[0] - (to[0] - from[0]) * .3 + between(-wild, wild), to[1] - (to[1] - from[1]) * .12 + between(-wild, wild),
      to[2] - (to[2] - from[2]) * .3 + between(-wild, wild)];
    const big = r0 >= .2, steps = big ? 10 : len > 2 ? 5 : 3;
    const path = Array.from({ length: steps + 1 }, (_, i) => {
      const p = bezier(from, c1, c2, to, i / steps);
      // gập khuỷu nhẹ như gỗ già
      return i && i < steps ? p.map(v => v + between(-.07, .07) * Math.min(1, len / 2)) : p;
    });
    const rad = path.map((_, i) => r0 + (r1 - r0) * Math.pow(i / steps, .7));
    if (big) limbs.push({ path, rad });
    else {
      tube(path, rad, r0 > .09 ? 6 : 4);
      onTwigs.push(path[Math.floor(steps / 2)]);
    }
    return unit(sub(to, c2));
  }
  // Chia cụm đầu nhánh theo chiều trải rộng nhất, hai nửa không bằng nhau
  function split(set) {
    const m = mean(set);
    let xx = 0, zz = 0, xz = 0;
    set.forEach(p => { const x = p[0] - m[0], z = p[2] - m[2]; xx += x * x; zz += z * z; xz += x * z; });
    const a = .5 * Math.atan2(2 * xz, xx - zz) + between(-.3, .3), ux = Math.cos(a), uz = Math.sin(a);
    const sorted = [...set].sort((p, q) => (p[0] * ux + p[2] * uz) - (q[0] * ux + q[2] * uz));
    const cut = Math.max(1, Math.min(set.length - 1, Math.round(set.length * between(.36, .64))));
    return [sorted.slice(0, cut), sorted.slice(cut)];
  }
  function grow(from, dir, set, parentR) {
    if (set.length === 1) {
      segment(from, dir, set[0], Math.min(parentR, .075), .026);
      return;
    }
    const m = mean(set), r = Math.min(parentR * .93, radiusOf(set.length));
    const reach = set.length > 5 ? .5 : .7;
    const node = [from[0] + (m[0] - from[0]) * reach + between(-.25, .25),
      from[1] + (m[1] - from[1]) * (set.length > 24 ? .66 : .55) - (set.length > 5 ? .2 : .1),
      from[2] + (m[2] - from[2]) * reach + between(-.25, .25)];
    const next = segment(from, dir, node, Math.min(parentR * .95, r * 1.22), r);
    split(set).forEach(part => grow(node, next, part, r));
  }
  // Một thân lớn vươn lên, tách dần: hai cành lớn ở hai tầng, ngọn thân chẻ đôi
  const sectors = [[], [], []], middle = [];
  const turn0 = between(0, 1);
  targets.forEach(p => {
    if (Math.hypot(p[0], p[2]) < 6.5) return middle.push(p);
    const a = (Math.atan2(p[2], p[0]) - turn0 + Math.PI * 4) % (Math.PI * 2);
    sectors[Math.floor(a / (Math.PI * 2 / 3)) % 3].push(p);
  });
  sectors.forEach((set, i) => {
    if (!set.length) return;
    const from = trunk.path[trunk.at([.66, .83, 1][i])], m = mean(set);
    const out = unit([m[0] - from[0], 0, m[2] - from[2]]);
    grow(from, unit([out[0] * .6, .85, out[2] * .6]), set, [.8, .76, .74][i]);
  });
  if (middle.length) grow(trunk.path[trunk.path.length - 1], [0, 1, 0], middle, .74);

  // U sần
  [[.2, 2.4, .7], [.45, 5.2, .55], [.68, 1.1, .5], [.1, .4, .75]].forEach(([t, a, r]) => {
    const p = trunk.path[trunk.at(t)], c = [p[0] + Math.cos(a) * 1.15, p[1], p[2] + Math.sin(a) * 1.15];
    limbs.push({ path: [c, add(c, [0, .35, 0])], rad: [r * .8, r * .65] });
  });
  // Bọng cây: khoét hốc vào thân
  const hollows = [[.42, 1.9, .55], [.74, .5, .34]].map(([t, a, r]) => {
    const p = trunk.path[trunk.at(t)];
    return { c: [p[0] + Math.cos(a) * 1.75, p[1], p[2] + Math.sin(a) * 1.75], r };
  });

  // ---------- Đúc khối gỗ liền mạch ----------
  (function cast() {
    const V = .16, x0 = -16, y0 = -.8, z0 = -16;
    const nx = 201, ny = 172, nz = 201, total = nx * ny * nz;
    const field = new Float32Array(total).fill(9), scratch = new Float32Array(total).fill(9);
    const near = new Uint16Array(total), id = (i, j, k) => i + nx * (j + ny * k);
    const segs = [];
    const clampI = (v, max) => Math.max(1, Math.min(max - 2, v));
    limbs.forEach(({ path, rad, blend: soft }) => {
      const touched = [], blend = soft || Math.max(.1, Math.min(.45, rad[0] * .5));
      for (let s = 0; s + 1 < path.length; s++) {
        const a = path[s], b = path[s + 1], ab = sub(b, a), L = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1e-6;
        const segId = segs.push(along(ab)) - 1, pad = Math.max(rad[s], rad[s + 1]) + blend + V * 2;
        const lo = [0, 1, 2].map(d => Math.floor((Math.min(a[d], b[d]) - pad - [x0, y0, z0][d]) / V));
        const hi = [0, 1, 2].map(d => Math.ceil((Math.max(a[d], b[d]) + pad - [x0, y0, z0][d]) / V));
        for (let k = clampI(lo[2], nz); k <= clampI(hi[2], nz); k++)
          for (let j = clampI(lo[1], ny); j <= clampI(hi[1], ny); j++)
            for (let i = clampI(lo[0], nx); i <= clampI(hi[0], nx); i++) {
              const px = x0 + i * V - a[0], py = y0 + j * V - a[1], pz = z0 + k * V - a[2];
              const t = Math.max(0, Math.min(1, (px * ab[0] + py * ab[1] + pz * ab[2]) / L));
              const d = Math.hypot(px - ab[0] * t, py - ab[1] * t, pz - ab[2] * t) - (rad[s] + (rad[s + 1] - rad[s]) * t);
              const at = id(i, j, k);
              if (d < scratch[at]) {
                if (scratch[at] === 9) touched.push(at);
                scratch[at] = d;
                if (d < field[at]) near[at] = segId;
              }
            }
      }
      // hoà mềm cành này vào phần đã có, chỗ phân nhánh liền như gỗ thật
      touched.forEach(at => {
        const a = field[at], b = scratch[at], h = Math.max(blend - Math.abs(a - b), 0) / blend;
        field[at] = Math.min(a, b) - h * h * blend * .25;
        scratch[at] = 9;
      });
    });
    // vỏ sần: rãnh dọc và gợn; khoét bọng cây
    const dark = new Uint8Array(total);
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const at = id(i, j, k), d = field[at];
      if (d > .45 || d < -.45) continue;
      const x = x0 + i * V, y = y0 + j * V, z = z0 + k * V, thick = y < 9 ? 1 : .35;
      const ridge = Math.abs(noise(x * 2.3, y * .75, z * 2.3) * 2 - 1);
      let v = d + ((.32 - ridge) * .3 + (noise(x * 1.1, y * 1.3, z * 1.1) - .5) * .34 +
        (noise(x * 3, y * 2.4, z * 3) - .5) * .12) * thick;
              for (const h of hollows) {
        const q = h.r - Math.hypot(x - h.c[0], (y - h.c[1]) * .55, z - h.c[2]);
        if (q > v) v = q;
        if (q > -.16) dark[at] = 1;
      }
      field[at] = v;
    }
    // surface nets
    const cell = new Int32Array(total).fill(-1), verts = [];
    const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
    const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const value = new Array(8);
    const sample = (x, y, z) => {
      const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k, o = id(i, j, k);
      const L = (a, b, t) => a + (b - a) * t;
      return L(L(L(field[o], field[o + 1], u), L(field[o + nx], field[o + nx + 1], u), v),
        L(L(field[o + nx * ny], field[o + nx * ny + 1], u), L(field[o + nx * ny + nx], field[o + nx * ny + nx + 1], u), v), w);
    };
    for (let k = 1; k < nz - 2; k++) for (let j = 1; j < ny - 2; j++) for (let i = 1; i < nx - 2; i++) {
      const o = id(i, j, k);
      let mask = 0;
      for (let c = 0; c < 8; c++) { value[c] = field[o + corner[c]]; if (value[c] < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, count = 0;
      for (const [a, b] of edges) {
        if ((value[a] < 0) === (value[b] < 0)) continue;
        const t = value[a] / (value[a] - value[b]);
        sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t;
        sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; count++;
      }
      const gx = i + sx / count, gy = j + sy / count, gz = k + sz / count;
      const p = [x0 + gx * V, y0 + gy * V, z0 + gz * V];
      const nor = unit([sample(gx + .7, gy, gz) - sample(gx - .7, gy, gz), sample(gx, gy + .7, gz) - sample(gx, gy - .7, gz),
        sample(gx, gy, gz + .7) - sample(gx, gy, gz - .7)]);
      const ridge = Math.abs(noise(p[0] * 2.3, p[1] * .75, p[2] * 2.3) * 2 - 1);
      let near8 = o, hole = 0;
      for (const c of corner) { if (field[o + c] < field[near8]) near8 = o + c; hole |= dark[o + c]; }
      cell[o] = verts.push({ p, nor, c: hole ? rgb('#1a0d07') : bark(p, Math.min(1, ridge * 2)), ax: segs[near[near8]] || [0, 1, 0] }) - 1;
    }
    const put = v => { wood.pos.push(...v.p); wood.nor.push(...v.nor); wood.col.push(...v.c); wood.w.push(...STILL); wood.axis.push(...v.ax); };
    const step = [1, nx, nx * ny];
    for (let k = 2; k < nz - 2; k++) for (let j = 2; j < ny - 2; j++) for (let i = 2; i < nx - 2; i++) {
      const o = id(i, j, k);
      for (let d = 0; d < 3; d++) {
        if ((field[o] < 0) === (field[o + step[d]] < 0)) continue;
        const u = step[(d + 1) % 3], v = step[(d + 2) % 3];
        const q = [cell[o - u - v], cell[o - v], cell[o], cell[o - u]];
        if (q.some(c => c < 0)) continue;
        [q[0], q[1], q[2], q[0], q[2], q[3]].forEach(c => put(verts[c]));
      }
    }
  })();

  // ---------- Lá, hoa, nụ ----------
  // Lá: gân giữa sáng, phiến gập nhẹ hình chữ V, chót lá rủ (8 tam giác)
  function leaf(c, angle, len, color) {
    const f = [Math.cos(angle), 0, Math.sin(angle)], s = [-f[2], 0, f[0]];
    const p = (u, v, y) => [c[0] + (f[0] * u + s[0] * v) * len, c[1] + y * len, c[2] + (f[2] * u + s[2] * v) * len];
    const lift = between(-.3, .3), droop = between(.05, .18), w = [1, .35, rand() * 6.3];
    const base = rgb(color), vein = mixc(base, [.62, .74, .24], .32), side = mixc(base, [0, 0, 0], .12);
    const a = p(0, 0, 0), m1 = p(.34, 0, lift * .34), m2 = p(.68, 0, lift * .68), tip = p(1.04, 0, lift - droop);
    [1, -1].forEach(d => {
      const e1 = p(.28, .26 * d, lift * .28 + .09), e2 = p(.63, .27 * d, lift * .63 + .07);
      const k = d > 0 ? base : side;          // hai nửa lá đậm nhạt khác nhau
      tri(leaves, a, e1, m1, vein, k, vein, w);
      tri(leaves, m1, e1, e2, vein, k, k, w);
      tri(leaves, m1, e2, m2, vein, k, vein, w);
      tri(leaves, m2, e2, tip, vein, k, k, w);
    });
  }

  // Hoa 5 cánh: mỗi cánh là một mặt cong mịn (pháp tuyến mượt, màu chuyển dần)
  function flower(c, yaw, pitch, size, w) {
    const normal = [Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)];
    const u = [-Math.sin(yaw), 0, Math.cos(yaw)], v = cross(normal, u);
    const dao = !!sp.anther, spin = rand() * 6;
    size *= .68;                       // chỉnh cỡ hoa tại đây
    const fine = rand() < .5;          // một nửa số hoa dựng mịn, nửa còn lại nhẹ hơn
    const edge = rgb(pick(sp.edge)), heart = rgb(sp.heart), body = mixc(edge, rgb(sp.body), sp.bodyMix);
    const pale = mixc(edge, [1, 1, 1], dao ? .45 : .25);
    const at = (a, r, lift) => add(add(add(c, u, Math.cos(a) * r * size), v, Math.sin(a) * r * size), normal, lift * size);
    const put = q => { flowers.pos.push(...q.p); flowers.nor.push(...q.n); flowers.col.push(...q.c); flowers.w.push(...w); flowers.axis.push(0, 1, 0); };
    // t: từ gốc tới đỉnh cánh; s: từ mép trái sang mép phải
    const S = fine ? [-1, -.6, 0, .6, 1] : [-1, 0, 1], T = fine ? [.06, .3, .58, .84, 1] : [.06, .42, .78, 1];
    const wide = fine
      ? (dao ? [.05, .3, .52, .54, .3] : [.035, .22, .47, .52, .29])
      : (dao ? [.05, .42, .56, .3] : [.035, .33, .54, .29]);
    const R = T.length - 1, C = S.length - 1;
    for (let i = 0; i < 5; i++) {
      const a = spin + i * Math.PI * 2 / 5 + between(-.09, .09), grow = between(.9, 1.08);
      const cup = between(.2, .46), twist = between(-.035, .035), wave = rand() * 6;
      const grid = T.map((t, j) => S.map(s => {
        // đỉnh cánh bo tròn, giữa hơi lõm nhẹ
        const round = j === R ? .17 * s * s + .06 * s * s * s * s + (s === 0 ? (dao ? .07 : .03) : 0)
          : j === R - 1 ? .05 * s * s : 0;
        const x = t * (1 - round) * 1.05 * grow, y = s * wide[j] * grow;
        // khum ở giữa cánh, đỉnh hơi ngả ra
        const lift = cup * Math.sin(t * 2.1) + .13 * s * s * t + twist * s * t +
          .022 * Math.sin(s * 4 + wave) * t * t * t + i * .008;
        const p = at(a + Math.atan2(y, x), Math.hypot(x, y), lift);
        let col = mixc(heart, body, (t - .06) / .3);
        if (t > .36) col = mixc(body, edge, (t - .36) / .3);
        if (t > .66) col = mixc(edge, pale, (t - .66) / .34 * .7);
        if (s === 0) col = mixc(col, heart, .12 * (1 - t));   // gân giữa rất nhẹ
        return { p, c: col };
      }));
      grid.forEach((row, j) => row.forEach((q, k) => {
        const du = sub(grid[Math.min(j + 1, R)][k].p, grid[Math.max(j - 1, 0)][k].p);
        const dv = sub(row[Math.min(k + 1, C)].p, row[Math.max(k - 1, 0)].p);
        // pha với hướng mặt hoa để sáng tối chuyển êm, không gắt
        q.n = unit(add(unit(cross(du, dv)), normal, .5));
      }));
      for (let j = 0; j < R; j++) for (let k = 0; k < C; k++) {
        const q00 = grid[j][k], q01 = grid[j][k + 1], q10 = grid[j + 1][k], q11 = grid[j + 1][k + 1];
        [q00, q10, q11, q00, q11, q01].forEach(put);
      }
      const b = a + Math.PI / 5, green = dao ? '#8e3440' : '#8fa51e';
      tri(flowers, at(b - .6, .13, -.05), at(b, .58, -.01), at(b + .6, .13, -.05), green, green, green, w);
    }
    // chùm nhị dài ngắn khác nhau, bao phấn hình thoi
    const anther = sp.anther || ['#ffa200', '#b85a00'];
    for (let i = 0; i < 8; i++) {
      const a = spin + i * 2.4 + between(-.2, .2);
      const r = between(.14, dao ? .48 : .4), h = between(.34, dao ? .78 : .62), tip = at(a, r, h);
      tri(flowers, at(a - .7, .045, .03), tip, at(a + .7, .045, .03), sp.filament[0], sp.filament[1], sp.filament[0], w);
      const l = at(a - .13, r + .02, h + .02), rt = at(a + .13, r + .02, h + .02);
      tri(flowers, at(a, r - .05, h), l, rt, anther[0], anther[1], anther[1], w);
    }
    tri(flowers, at(spin, .09, .03), at(spin + 2.1, .09, .03), at(spin + 4.2, .06, .68), '#a9b926', '#a9b926', '#e8d84a', w);
  }

  // Nụ thon 5 múi, có đài ôm gốc
  function bud(c, r, w) {
    const tip = add(c, [0, r * 1.7, 0]), low = add(c, [0, -r, 0]);
    const color = rgb(pick(sp.budColors)), light = mixc(color, rgb(sp.edge[0]), .45);
    const ring = [0, 1, 2, 3, 4].map(i => add(c, [Math.cos(i * 1.2566) * r, 0, Math.sin(i * 1.2566) * r]));
    ring.forEach((q, i) => {
      const next = ring[(i + 1) % 5];
      tri(flowers, tip, q, next, light, color, color, w);
      tri(flowers, low, next, q, color, color, color, w);
    });
    const green = sp.anther ? '#7c2c34' : '#6f8a1c';
    for (let i = 0; i < 5; i += 2)
      tri(flowers, low, add(ring[i], [0, r * .6, 0]), ring[(i + 1) % 5], green, green, green, w);
  }

  const blooms = [];
  matrix.forEach((row, r) => [...row].forEach((bit, c) => {
    if (bit !== '1') return;
    const x = c - half, z = r - half, y = height(x, z);
    const color = () => (rand() < .08 ? pick(sp.young) : pick(sp.leaf));
    // Đệm lá: giữ cho mã QR đọc được
    for (let i = 0; i < 4; i++) {
      leaf([x, y + between(-.15, .15), z], Math.PI / 4 + i * Math.PI / 2 + between(-.15, .15), between(.6, .68), color());
      leaf([x, y + between(0, .3), z], i * Math.PI / 2 + between(-.25, .25), between(.46, .54), color());
    }
    for (let i = 0; i < 3; i++) {
      const a = rand() * 6.3;
      leaf([x - Math.cos(a) * .25, y + .3 + i * .05, z - Math.sin(a) * .25], a, .55, color());
    }
    const core = Array.from({ length: 10 }, (_, i) => {
      const a = i / 10 * Math.PI * 2, rad = between(.52, .59) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** .85;
      return [x + Math.cos(a) * rad, y - .08 + between(-.1, .1), z + Math.sin(a) * rad];
    });
    const deep = pick(sp.leaf);
    core.forEach((q, i) => tri(leaves, [x, y, z], core[(i + 1) % 10], q, deep));

    // 3 nhánh ngắn gập khúc, toả ngang rồi vươn lên
    const turn = rand() * 6.3, root = [x, y - .5, z];
    const twigs = [0, 1, 2].map(k => {
      const a = turn + k * 2.1 + between(-.4, .4), reach = between(.55, .85), rise = between(-.1, .8);
      const mid = [x + Math.cos(a + .35) * reach * .5, y - .5 + rise * .3, z + Math.sin(a + .35) * reach * .5];
      const end = [x + Math.cos(a) * reach, y - .5 + rise, z + Math.sin(a) * reach];
      tube([root, mid, end], [.05, .032, .014], 3);
      return { a, mid, end };
    });
    // hoa mọc ở mắt và đầu nhánh, cuống ngắn, mặt hoa quay ra ngoài hoặc ngửa lên
    for (let i = 0; i < sp.flowers; i++) {
      const tw = twigs[i % 3], t = i < 3 ? 1 : between(.2, .85);
      const node = tw.mid.map((v, k) => v + (tw.end[k] - v) * t);
      const yaw = tw.a + between(-1.5, 1.5), pitch = between(-.15, .95);
      const at = add(node, [Math.cos(yaw) * .15, between(0, .22), Math.sin(yaw) * .15]);
      tube([node, at], [.014, .01], 3);
      flower(at, yaw, pitch, between(...sp.size), [1, .3, rand() * 6.3]);
      if (i === 0) blooms.push(at);
    }
    for (let i = 0; i < sp.buds; i++) {
      const tw = twigs[(i + 1) % 3];
      bud(add(tw.end, [between(-.15, .15), between(.05, .25), between(-.15, .15)]), .09, [1, .3, rand() * 6.3]);
    }
  }));
  // Đào thật: hoa và nụ bám dọc theo cành
  onTwigs.forEach(p => {
    if (rand() >= sp.along) return;
    flower(add(p, [0, .12, 0]), rand() * 6.3, between(-.2, .8), between(.3, .42), [1, .3, rand() * 6.3]);
    bud(add(p, [between(-.3, .3), between(0, .2), between(-.3, .3)]), .09, [1, .3, rand() * 6.3]);
  });

  // Mặt đất gồ ghề nhẹ
  const e = SPAN / 2, S = 92, step = SPAN / S;
  const g = (i, j) => [-e + i * step, bump(-e + i * step, -e + j * step), -e + j * step];
  for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
    tri(soil, g(i, j), g(i, j + 1), g(i + 1, j + 1), '#e8d2a2');
    tri(soil, g(i, j), g(i + 1, j + 1), g(i + 1, j), '#e8d2a2');
  }
  // Vách đất phân tầng
  for (let s = 0; s < 4; s++) for (let i = 0; i < S; i++) {
    const rim = k => [[g(k, S), g(k + 1, S)], [g(S, S - k), g(S, S - k - 1)], [g(S - k, 0), g(S - k - 1, 0)], [g(0, k), g(0, k + 1)]][s];
    const [a, b] = rim(i);
    [[0, -1, '#8a5f3b'], [-1, -2.2, '#6b4529'], [-2.2, -3.4, '#4a2f1d']].forEach(([top, bottom, color], k) => {
      const at = (p, h) => [p[0], h === 0 ? p[1] : h, p[2]];
      tri(soil, at(a, top), at(a, bottom), at(b, bottom), color);
      tri(soil, at(a, top), at(b, bottom), at(b, top), color);
    });
  }
  // Sỏi nhỏ
  for (let i = 0; i < 260; i++) {
    const x = between(-e + .5, e - .5), z = between(-e + .5, e - .5), r = between(.06, .17), y = bump(x, z);
    const color = pick(['#c3a677', '#d8c094', '#b59a72', '#ead9b5']);
    const ring = [0, 1, 2, 3, 4].map(k => [x + Math.cos(k * 1.257) * r, y, z + Math.sin(k * 1.257) * r]);
    ring.forEach((q, k) => tri(soil, [x, y + r * .6, z], ring[(k + 1) % 5], q, color));
  }
  // Đá cuội nằm kẹp giữa rễ
  for (let i = 0; i < 22; i++) {
    const a = rand() * 6.3, d = between(2.6, 6.5), x = .6 + Math.cos(a) * d, z = .4 + Math.sin(a) * d, r = between(.18, .55);
    const y = bump(x, z), color = pick(['#c9bba0', '#d9ccb0', '#ab9d85']);
    const ring = (h, k) => Array.from({ length: 7 }, (_, j) => {
      const u = j / 7 * 6.283 + k, s = r * between(.75, 1.15) * (h ? .65 : 1);
      return [x + Math.cos(u) * s, y + h * r, z + Math.sin(u) * s];
    });
    const low = ring(0, 0), mid = ring(.45, .3);
    low.forEach((q, j) => {
      const m = (j + 1) % 7;
      tri(soil, q, low[m], mid[j], color); tri(soil, low[m], mid[m], mid[j], color);
      tri(soil, mid[j], mid[m], [x, y + r * .68, z], color);
    });
  }
  // Cỏ non quanh gốc và viền đất
  function tuft(x, z, tall) {
    for (let i = 0; i < 6; i++) {
      const a = rand() * 6.3, h = tall * between(.5, 1), y = bump(x, z), lean = between(.15, .5);
      const bx = x + between(-.25, .25), bz = z + between(-.25, .25), p = rand() * 6.3;
      tri(grass, [bx - .07, y, bz], [bx + .07, y, bz], [bx + Math.cos(a) * lean, y + h, bz + Math.sin(a) * lean],
        '#5f8a22', '#5f8a22', '#b5d453', [0, .5, p]);
    }
  }
  for (let i = 0; i < 70; i++) {
    const a = rand() * 6.3, d = between(2.2, 5.5);
    tuft(Math.cos(a) * d, Math.sin(a) * d, .8);
  }
  for (let i = 0; i < 150; i++) {
    const t = between(-e + .4, e - .4), o = between(e - 1.6, e - .4), s = i % 4;
    tuft(s < 2 ? t : (s === 2 ? o : -o), s < 2 ? (s ? o : -o) : t, 1.1);
  }

  // Lá khô và cành gãy
  for (let i = 0; i < 130; i++) {
    const a = rand() * 6.3, d = 2 + rand() * (half - 3), x = Math.cos(a) * d, z = Math.sin(a) * d;
    const t = rand() * 6.3, l = between(.2, .45), twig = i % 4 === 0;
    const at = (u, v, h) => {
      const px = x + Math.cos(t) * u - Math.sin(t) * v, pz = z + Math.sin(t) * u + Math.cos(t) * v;
      return [px, bump(px, pz) + h, pz];
    };
    if (twig) tri(soil, at(-l * 1.6, 0, .05), at(l * 1.6, .02, .07), at(-l * 1.6, .07, .05), '#8b6a48');
    else {
      const color = pick(['#c29a4e', '#b5874a', '#a9a056']);
      tri(soil, at(-l, 0, .05), at(0, l * .45, .09), at(l, 0, .06), color);
      tri(soil, at(-l, 0, .05), at(l, 0, .06), at(0, -l * .45, .08), color);
    }
  }

  // Hoa rụng nằm trên đất
  for (let i = 0; i < 70; i++) {
    const a = rand() * 6.3, d = Math.sqrt(rand()) * half, x = Math.cos(a) * d, z = Math.sin(a) * d;
    flower([x, bump(x, z) + .08, z], a, 1.5, between(.2, .32), [0, 0, 0]);
  }
  return { parts: { wood, leaves, flowers, soil, grass }, blooms, SPAN };
}

if (typeof module !== 'undefined') module.exports = { getMatrix, buildWorld };
