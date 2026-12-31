// Mã GLSL: gió, ánh sáng, nắng xuyên cánh, đất ướt, gợn mưa, bóng tán
const SHADERS = {};

SHADERS.worldVert = `
uniform float uKind, uQR;
attribute vec3 aColor, aW, aAxis;
varying vec3 vAxis;
uniform float uTime, uWind, uGrow;
varying vec3 vColor, vNormal, vPos;
void main() {
  vec3 p = position;
  // cả cây uốn theo cùng một hàm vị trí nên cành, lá, hoa không rời nhau
  float h = clamp((p.y - 3.0) / 22.0, 0.0, 1.0);
  float bend = h * h * aW.x * uWind;
  float wave = sin(uTime * 1.3 - p.x * 0.11 - p.z * 0.07);
  float gust = sin(uTime * 0.47 - p.x * 0.05) * 0.5 + 0.5;
  p.x += bend * (wave * 0.55 + gust * 0.8);
  p.z += bend * sin(uTime * 1.05 + p.x * 0.13) * 0.45;
  p.y += bend * sin(uTime * 1.9 + p.x * 0.2 + p.z * 0.17) * 0.18;
  // hoa và lá rung nhanh quanh cuống
  float f = aW.y * uWind * 0.09;
  p += f * vec3(sin(uTime * 7.0 + aW.z), sin(uTime * 8.3 + aW.z * 2.0), cos(uTime * 6.1 + aW.z));
    // nhìn từ trên: khoảng một nửa số hoa trồi lên mặt lá
  if (uKind > 1.5 && uKind < 2.5 && p.y > 5.0 && sin(aW.z * 13.0) > 0.0) p.y += uQR * 0.9;
  p.y *= uGrow;
  vColor = aColor;
  vAxis = aAxis;
  vNormal = normal;
  vPos = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

SHADERS.worldFrag = `
uniform float uKind, uQR, uTime, uWet, uRain, uFlash, uShade, uSpan;
uniform vec3 uSunDir, uSun, uAmb;
uniform sampler2D uShadow;
uniform sampler2D uMap;
uniform float uPeach;
varying vec3 vColor, vNormal, vPos, vAxis;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float z = i.z * 37.0;
  vec2 o = i.xy + vec2(z, z * 1.7);
  float a = mix(mix(hash(o), hash(o + vec2(1.0, 0.0)), f.x), mix(hash(o + vec2(0.0, 1.0)), hash(o + vec2(1.0, 1.0)), f.x), f.y);
  o += vec2(37.0, 62.9);
  float b = mix(mix(hash(o), hash(o + vec2(1.0, 0.0)), f.x), mix(hash(o + vec2(0.0, 1.0)), hash(o + vec2(1.0, 1.0)), f.x), f.y);
  return mix(a, b, f.z);
}
// độ nổi của vỏ: thớ chạy dọc theo hướng từng cành
float grain(vec3 p, vec3 wide, vec3 cut) {
  float ridge = abs(noise3(p * wide) * 2.0 - 1.0);
  float crack = abs(noise3(p * cut + 11.0) * 2.0 - 1.0);
  return smoothstep(0.0, 0.35, ridge) * 0.75 + smoothstep(0.0, 0.18, crack) * 0.25;
}
float barkHeight(vec3 p) {
  vec3 w = vAxis / max(vAxis.x + vAxis.y + vAxis.z, 0.001);
  float h = 0.0;
  if (w.y > 0.02) h += w.y * grain(p, vec3(4.2, 1.1, 4.2), vec3(2.0, 4.5, 2.0));
  if (w.x > 0.02) h += w.x * grain(p, vec3(1.1, 4.2, 4.2), vec3(4.5, 2.0, 2.0));
  if (w.z > 0.02) h += w.z * grain(p, vec3(4.2, 4.2, 1.1), vec3(2.0, 2.0, 4.5));
  return h;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

// khoảng cách giữa hai tâm ô gần nhất, dùng để tạo vết nứt
float cells(vec3 p) {
  vec3 i = floor(p - 0.5);
  float a = 9.0, b = 9.0;
  for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) for (int z = 0; z < 2; z++) {
    vec3 c = i + vec3(float(x), float(y), float(z));
    vec3 o = c + 0.2 + 0.6 * vec3(hash(c.xy + c.z * 17.0), hash(c.yz + c.x * 31.0), hash(c.zx + c.y * 47.0));
    float d = distance(p, o);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return b - a;
}

void main() {
      if (uQR > 0.0 && vPos.y > 5.0) {
    float n = uSpan - 8.0;
    vec2 g = vPos.xz + n * 0.5, cell = floor(g), p = fract(g) - 0.5;
    vec2 side = vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
    bool inside = cell.x >= 0.0 && cell.y >= 0.0 && cell.x < n && cell.y < n;
    if (!inside || texture2D(uMap, (cell + 0.5) / n).r < 0.5) {
      float gap = 1.0;   // khoảng cách tới ô tối bên cạnh
      if (texture2D(uMap, (cell + vec2(side.x, 0.0) + 0.5) / n).r > 0.5) gap = min(gap, 0.5 - abs(p.x));
      if (texture2D(uMap, (cell + vec2(0.0, side.y) + 0.5) / n).r > 0.5) gap = min(gap, 0.5 - abs(p.y));
      float reach = 0.06 + noise(vPos.xz * 6.0) * 0.15;   // lá chìa ra lởm chởm
      if (gap > mix(1.6, reach, smoothstep(0.35, 0.95, uQR))) discard;
    }
  }
  vec3 base = vColor;
  vec3 V = normalize(cameraPosition - vPos);
  vec3 n = normalize(vNormal);
  if (uKind > 0.5 && dot(n, V) < 0.0) n = -n;
  vec3 extra = vec3(0.0);
  if (uKind < 0.5) {                           // vỏ cây già
    float h = barkHeight(vPos);
    vec3 slope = vec3(barkHeight(vPos + vec3(0.06, 0.0, 0.0)), barkHeight(vPos + vec3(0.0, 0.06, 0.0)),
                      barkHeight(vPos + vec3(0.0, 0.0, 0.06))) - h;
    n = normalize(n - (slope - n * dot(slope, n)) * 1.3);
    base *= 0.55 + 0.65 * h + 0.2 * (noise3(vPos * 17.0) - 0.5);
        float crack = smoothstep(0.02, 0.14, cells(vPos * vec3(2.6, 1.1, 2.6) + noise3(vPos * 2.0) * 0.6));
    crack = mix(crack, 1.0, uPeach * 0.6);   // vỏ đào nhẵn hơn
    base *= mix(0.45, 1.0, crack);
    base *= 1.0 + 0.3 * crack * smoothstep(0.55, 0.8, noise3(vPos * vec3(5.0, 1.5, 5.0)));
    if (uPeach > 0.5) {                        // vỏ đào: lỗ bì ngang và giọt nhựa hổ phách
      float dash = smoothstep(0.7, 0.78, noise3(vPos * vec3(3.0, 16.0, 3.0))) * step(vPos.y, 14.0);
      base = mix(base, vec3(0.72, 0.56, 0.48), dash * 0.5);
      float gum = smoothstep(0.85, 0.89, noise3(vPos * 3.4 + 23.0)) * step(1.0, vPos.y) * step(vPos.y, 11.0);
      base = mix(base, vec3(0.8, 0.42, 0.1), gum);
      extra += gum * pow(max(dot(n, normalize(uSunDir + V)), 0.0), 30.0) * 0.7 * (1.0 - uQR);
    }
    // địa y bạc loang lổ trên thân, rêu xanh bám gốc và mặt trên của rễ
    float lichen = smoothstep(0.66, 0.74, noise3(vPos * 1.9 + 5.0)) * smoothstep(0.35, 0.6, noise3(vPos * 8.0));
    base = mix(base, vec3(0.62, 0.66, 0.52), lichen * 0.6 * step(vPos.y, 13.0));
    float moss = smoothstep(0.54, 0.74, noise3(vPos * 1.3) * 0.7 + noise3(vPos * 6.0) * 0.3 + n.y * 0.18)
               * (1.0 - smoothstep(1.0, 6.5, vPos.y));
    base = mix(base, mix(vec3(0.2, 0.32, 0.05), vec3(0.48, 0.58, 0.12), noise3(vPos * 11.0)), moss);
    // đất bụi phủ chỗ rễ chạm đất, tạo cảm giác rễ mọc lên từ đất
    float dust = 1.0 - smoothstep(0.0, 0.55, vPos.y - 0.5 * exp(-dot(vPos.xz, vPos.xz) / 14.0));
    base = mix(base, vec3(0.72, 0.58, 0.37), dust * (0.45 + 0.4 * noise3(vPos * 5.0)));
    // nhìn từ trên: thân và rễ dịu về màu đất để mã QR rõ
    base = mix(base, vec3(0.86, 0.76, 0.56), uQR * 0.92);
  }
  float diff = max(dot(n, uSunDir), 0.0);
  vec3 light = uAmb + uSun * diff;

  if (uKind > 2.5 && uKind < 3.5) {          // đất
    float grain = noise(vPos.xz * 6.0) * 0.5 + noise(vPos.xz * 1.7) * 0.3 + noise(vPos.xz * 0.35) * 0.4 - 0.6;
    base *= 1.0 + grain * mix(0.42, 0.08, uQR);
    light = mix(uAmb + uSun * (0.35 + diff * 0.65), uAmb + uSun * 0.7, uQR);
    base *= 1.0 - uWet * 0.3 * (1.0 - uQR);

        if (vPos.y > -0.2) {
      vec2 q = vPos.xz;
      float k = 1.0 - uQR;
      float tone = smoothstep(0.45, 0.75, noise(q * 0.45 + 3.0) * 0.7 + noise(q * 2.0) * 0.3);
      base = mix(base, base * vec3(0.72, 0.62, 0.5), tone * 0.8 * k);
      float split = 1.0 - smoothstep(0.0, 0.06, cells(vec3(q * 0.9, 0.5)));
      base *= 1.0 - split * 0.3 * (1.0 - tone) * k;
      base *= 1.0 + (smoothstep(0.7, 0.9, noise(q * 14.0)) - smoothstep(0.7, 0.9, noise(q * 11.0 + 7.0))) * 0.3 * k;
      float mossy = smoothstep(0.55, 0.75, noise(q * 1.3) * 0.6 + noise(q * 5.0) * 0.4) * (1.0 - smoothstep(4.0, 11.0, length(q)));
      base = mix(base, mix(vec3(0.25, 0.34, 0.08), vec3(0.5, 0.56, 0.18), noise(q * 9.0)), mossy * k);
    }
    
    if (vPos.y > -0.2) {
      // bóng tán lốm đốm, lay theo gió
      vec2 at = vPos.xz + uSunDir.xz / max(uSunDir.y, 0.3) * 9.0;
      at += vec2(sin(uTime * 1.3), cos(uTime * 1.05)) * 0.3;
      vec2 uv = vec2(at.x / uSpan + 0.5, 0.5 - at.y / uSpan);
      float shade = texture2D(uShadow, uv).r;
      base *= 1.0 - shade * uShade * (1.0 - uQR);
      // vòng gợn khi mưa
      vec2 cell = floor(vPos.xz * 0.8), local = fract(vPos.xz * 0.8) - 0.5;
      float t = fract(uTime * 1.4 + hash(cell));
      float ring = smoothstep(0.07, 0.0, abs(length(local) - t * 0.45)) * (1.0 - t);
      extra += ring * uRain * 0.4 * (1.0 - uQR) * step(0.45, hash(cell + 7.0));
    }
  } else if (uKind > 1.5 && uKind < 2.5) {   // hoa: nắng xuyên qua cánh
    float back = pow(max(dot(-V, uSunDir), 0.0), 3.0);
    light = uAmb * 0.85 + uSun * (0.18 + diff * 0.6);

    vec3 glow = mix(vec3(0.07, 0.04, 0.0), vec3(0.06, 0.01, 0.03), uPeach);

    light *= mix(1.0, 0.96, uPeach);            // giữ sắc hồng phấn, không bị cháy trắng
    extra += base * (glow + uSun * back * mix(0.3, 0.18, uPeach));
  } else if (uKind > 0.5 && uKind < 1.5) {   // lá
    float back = max(dot(-n, uSunDir), 0.0);
    extra += base * uSun * back * vec3(0.5, 0.7, 0.1);
  }
  vec3 c = base * light + extra;
  if (uWet > 0.0 && uKind < 2.5) {           // bóng nước trên vỏ và lá
    c += pow(max(dot(n, normalize(uSunDir + V)), 0.0), 24.0) * uWet * 0.2 * (1.0 - uQR);
  }
  // nhìn từ trên: ánh sáng trung tính để mã luôn rõ, bất kể thời tiết
  vec3 flatColor = base * (0.93 + 0.12 * diff);
  if (uKind > 1.5 && uKind < 2.5) flatColor = base;
    if (vPos.y > 5.0) {
    float speck = noise(vPos.xz * 4.0);
    float mid = 1.0 - smoothstep(0.15, 0.35, length(fract(vPos.xz + (uSpan - 8.0) * 0.5) - 0.5));
    if (uKind < 0.5) flatColor = vec3(0.3, 0.18, 0.09) * (0.75 + 0.5 * speck);               // nhánh
    else if (uKind < 1.5) flatColor = min(base * (0.6 + 0.5 * diff + 0.5 * speck), vec3(0.3, 0.44, 0.14));  // lá
    else flatColor = base * mix(vec3(0.8, 0.57, 0.1), vec3(0.76, 0.3, 0.5), uPeach) * (1.0 - 0.35 * mid);   // hoa
  }
     c = mix(c, flatColor, uQR);
  c += uFlash * (1.0 - uQR) * (base * 0.9 + 0.12);
  gl_FragColor = vec4(c, 1.0);
}`;

SHADERS.rainVert = `
attribute vec2 aDrop;            // đầu/đuôi, tốc độ
uniform float uTime, uSlant;
void main() {
  vec3 p = position;
  p.y = mod(p.y - uTime * aDrop.y, 46.0);
  p.x += (p.y - 23.0) * -uSlant;
  p.y += aDrop.x * 1.6;
  p.x -= aDrop.x * 1.6 * uSlant;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
SHADERS.rainFrag = `
uniform float uAlpha;
void main() { gl_FragColor = vec4(0.82, 0.88, 1.0, uAlpha); }`;

SHADERS.moteVert = `
uniform float uTime, uPixel;
varying float vGlow;
void main() {
  vec3 p = position;
  float s = position.x * 3.1 + position.z * 1.7;
  p += vec3(sin(uTime * 0.6 + s), sin(uTime * 0.9 + s * 2.0), cos(uTime * 0.5 + s)) * 1.6;
  vGlow = 0.5 + 0.5 * sin(uTime * 3.0 + s * 5.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = (4.0 + 5.0 * vGlow) * uPixel;
}`;
SHADERS.moteFrag = `
uniform float uAlpha;
uniform vec3 uColor;
varying float vGlow;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(uColor, max(0.0, 1.0 - d) * uAlpha * (0.3 + 0.7 * vGlow));
}`;

SHADERS.boltFrag = `
uniform float uAlpha;
void main() { gl_FragColor = vec4(0.95, 0.96, 1.0, uAlpha); }`;
SHADERS.boltVert = `
void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
