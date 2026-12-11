// web/js/shaderlib.js
// Biblioteca de fábrica del Estudio de shaders: 25 shaders listos para el show, todos al ritmo.
// Están escritos como en Shadertoy (mainImage) con controles anotados (// @param, // @color…)
// y se convierten a ISF con shaderlab.toISF. Cada uno trae «Lo mueve»: qué sonido lo empuja
// (graves, medios, agudos, volumen, golpe o una de las pistas de audio 1-8) y «Reacción».

/** Lo que llevan todos: qué sonido lo mueve y cuánto. */
const COMMON = `uniform int uSrc;     // @list 0 "Graves,Medios,Agudos,Volumen,Golpe,Pista 1,Pista 2,Pista 3,Pista 4,Pista 5,Pista 6,Pista 7,Pista 8" "Lo mueve"
uniform float uReact; // @param 0 2 1 "Reacción al sonido"
uniform float uSpeed; // @param 0 3 1 "Velocidad"
float snd() {
  float v = uSrc == 0 ? iBass : uSrc == 1 ? iMid : uSrc == 2 ? iHigh : uSrc == 3 ? iLevel : uSrc == 4 ? iBeat : iTrack[clamp(uSrc - 5, 0, 7)];
  return clamp(v * uReact, 0.0, 2.0);
}
float T() { return iTime * uSpeed; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
vec3 pal(float t, vec3 a, vec3 b) { return mix(a, b, 0.5 + 0.5 * cos(6.28318 * t)); }
`;

const S = [
  ["tunel-neon", "Túnel de neón", "Túneles", `
uniform vec3 uCol1; // @color #00e5ff "Color 1"
uniform vec3 uCol2; // @color #ff2bd6 "Color 2"
uniform float uRings; // @param 2 30 12 "Anillos"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float s = snd(), r = length(uv), a = atan(uv.y, uv.x);
  float z = 0.35 / max(r, 0.02) + T() * 1.5;
  float ring = smoothstep(0.08 + 0.1 * s, 0.0, abs(fract(z * uRings * 0.1) - 0.5));
  float spokes = smoothstep(0.92, 1.0, cos(a * 8.0 + T()));
  vec3 c = mix(uCol1, uCol2, fract(z * 0.2)) * (ring * (1.2 + 2.0 * s) + spokes * 0.3);
  fragColor = vec4(c * smoothstep(0.0, 0.25, r), 1.0);
}`],
  ["plasma", "Plasma líquido", "Líquidos", `
uniform float uScale; // @param 1 10 4 "Tamaño"
uniform vec3 uCol1; // @color #3a0ca3 "Color 1"
uniform vec3 uCol2; // @color #f72585 "Color 2"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.y * uScale;
  float t = T(), s = snd();
  float v = sin(uv.x + t) + sin(uv.y * 1.3 - t * 0.7) + sin(length(uv - uScale * 0.5) * (2.0 + s * 3.0) - t * 1.4);
  vec3 c = pal(v * 0.25 + t * 0.05, uCol1, uCol2) * (0.7 + 0.6 * s);
  fragColor = vec4(c, 1.0);
}`],
  ["espectro-circular", "Espectro circular", "Sonido", `
uniform vec3 uCol; // @color #7cff6b "Color"
uniform float uRadius; // @param 0.1 0.45 0.25 "Radio"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float a = atan(uv.y, uv.x) / 6.28318 + 0.5, r = length(uv);
  int k = min(int(floor(a * 8.0)), 7);
  float bar = iTrack[k] * 0.6 + (k < 3 ? iBass : k < 6 ? iMid : iHigh) * 0.4;
  float h = uRadius + 0.25 * bar * uReact;
  float m = step(r, h) * step(uRadius * 0.8, r) * smoothstep(0.02, 0.06, abs(fract(a * 8.0) - 0.5) * 2.0 * 0.12 + 0.02);
  float glow = 0.02 / abs(r - uRadius * 0.78);
  vec3 c = uCol * m + uCol * glow * (0.3 + snd());
  fragColor = vec4(c, 1.0);
}`],
  ["estrellas-warp", "Viaje por las estrellas", "Espacio", `
uniform float uDensity; // @param 0.2 1 0.6 "Cantidad"
uniform vec3 uTint; // @color #bcd7ff "Color"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  vec3 c = vec3(0.0);
  float sp = T() * (0.6 + 2.0 * snd());
  for (int i = 0; i < 4; i++) {
    float d = fract(float(i) * 0.25 + sp * 0.2);
    float sc = mix(20.0, 0.5, d);
    vec2 g = uv * sc + float(i) * 7.3;
    vec2 id = floor(g), f = fract(g) - 0.5;
    float h = hash(id);
    if (h > uDensity) continue;
    vec2 o = vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5;
    float star = 0.02 / length(f - o * 0.6);
    c += uTint * star * smoothstep(0.0, 0.3, d) * smoothstep(1.0, 0.8, d);
  }
  fragColor = vec4(c, 1.0);
}`],
  ["caleidoscopio", "Caleidoscopio", "Geometría", `
uniform float uSides; // @param 3 16 8 "Lados"
uniform vec3 uCol1; // @color #ffbe0b "Color 1"
uniform vec3 uCol2; // @color #3a86ff "Color 2"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float a = atan(uv.y, uv.x), r = length(uv), seg = 6.28318 / floor(uSides);
  a = abs(mod(a + T() * 0.2, seg) - seg * 0.5);
  vec2 p = vec2(cos(a), sin(a)) * r * (3.0 + snd());
  float v = fbm(p * 2.0 + T() * 0.3);
  vec3 c = pal(v + r - T() * 0.1, uCol1, uCol2) * smoothstep(1.2, 0.0, r) * (0.8 + snd());
  fragColor = vec4(c, 1.0);
}`],
  ["synthwave", "Atardecer synthwave", "Retro", `
uniform vec3 uSun; // @color #ff9e00 "Sol"
uniform vec3 uGrid; // @color #ff00c8 "Rejilla"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  vec3 c = mix(vec3(0.05, 0.0, 0.12), vec3(0.35, 0.0, 0.3), uv.y + 0.5);
  vec2 sp = uv - vec2(0.0, 0.12);
  float sun = smoothstep(0.26 + 0.03 * snd(), 0.25, length(sp));
  float stripes = step(0.0, sin(sp.y * 60.0 + 3.0)) + step(0.05, sp.y);
  c = mix(c, mix(uSun, vec3(1.0, 0.2, 0.5), 0.5 - sp.y * 2.0), sun * clamp(stripes, 0.0, 1.0));
  if (uv.y < -0.02) {
    float z = 0.3 / (-uv.y + 0.02);
    vec2 g = vec2(uv.x * z, z + T() * 2.0);
    vec2 f = abs(fract(g) - 0.5);
    float line = smoothstep(0.06 * z * 0.2, 0.0, min(f.x, f.y) * 0.5);
    c = mix(vec3(0.02, 0.0, 0.05), uGrid * (1.0 + 2.0 * snd()), line * smoothstep(12.0, 1.0, z));
  }
  fragColor = vec4(c, 1.0);
}`],
  ["julia", "Fractal de Julia", "Fractales", `
uniform float uZoom; // @param 0.5 3 1.2 "Zoom"
uniform vec3 uCol1; // @color #06d6a0 "Color 1"
uniform vec3 uCol2; // @color #118ab2 "Color 2"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 z = (fragCoord - 0.5 * iResolution.xy) / iResolution.y * 2.5 / uZoom;
  vec2 k = vec2(-0.8 + 0.1 * cos(T() * 0.3), 0.156 + 0.1 * sin(T() * 0.23) + 0.05 * snd());
  float n = 0.0;
  for (int i = 0; i < 96; i++) { z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + k; if (dot(z, z) > 16.0) break; n += 1.0; }
  float t = n / 96.0;
  vec3 c = pal(t * 3.0 + T() * 0.05, uCol1, uCol2) * sqrt(t) * (1.0 + snd());
  fragColor = vec4(c, 1.0);
}`],
  ["metabolas", "Metabolas", "Líquidos", `
uniform float uBalls; // @param 2 12 6 "Bolas"
uniform vec3 uCol; // @color #ff006e "Color"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float f = 0.0;
  for (int i = 0; i < 12; i++) {
    if (float(i) >= uBalls) break;
    float fi = float(i);
    vec2 p = 0.35 * vec2(sin(T() * (0.5 + fi * 0.13) + fi), cos(T() * (0.4 + fi * 0.11) + fi * 2.0));
    f += (0.012 + 0.01 * snd()) / dot(uv - p, uv - p);
  }
  float edge = smoothstep(0.9, 1.0, f);
  vec3 c = uCol * edge + uCol * 0.3 * smoothstep(0.3, 1.0, f) + vec3(1.0) * smoothstep(2.5, 4.0, f) * 0.5;
  fragColor = vec4(c, 1.0);
}`],
  ["voronoi", "Células de Voronoi", "Geometría", `
uniform float uScale; // @param 2 20 7 "Tamaño"
uniform vec3 uCol1; // @color #8338ec "Color 1"
uniform vec3 uCol2; // @color #00f5d4 "Color 2"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.y * uScale;
  vec2 i = floor(uv), f = fract(uv);
  float d1 = 9.0, d2 = 9.0; vec2 best = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = vec2(hash(i + g), hash(i + g + 9.1));
    o = 0.5 + 0.45 * sin(T() + 6.28 * o);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; best = i + g; } else if (d < d2) d2 = d;
  }
  float edge = smoothstep(0.0, 0.06 + 0.05 * snd(), d2 - d1);
  vec3 c = mix(uCol1, uCol2, hash(best)) * (0.4 + 0.6 * edge) * (0.8 + snd() * hash(best + 1.0));
  fragColor = vec4(c * edge + (1.0 - edge) * vec3(1.0) * snd(), 1.0);
}`],
  ["anillos-golpe", "Anillos al compás", "Sonido", `
uniform vec3 uCol; // @color #ffffff "Color"
uniform float uWidth; // @param 0.002 0.05 0.012 "Grosor"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float r = length(uv), c = 0.0;
  for (int i = 0; i < 4; i++) {
    float ph = fract(iPhase + float(i) * 0.25);
    c += smoothstep(uWidth, 0.0, abs(r - ph * 0.8)) * (1.0 - ph);
  }
  c += snd() * 0.4 * smoothstep(0.3, 0.0, r);
  fragColor = vec4(uCol * c, 1.0);
}`],
  ["glitch-rgb", "Glitch RGB", "Glitch", `
uniform float uAmount; // @param 0 1 0.5 "Cantidad"
uniform vec3 uCol; // @color #ff2e63 "Color"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float t = floor(T() * 12.0), s = snd() * uAmount;
  float band = step(0.8 - s * 0.5, hash(vec2(floor(uv.y * 24.0), t)));
  float sh = band * (hash(vec2(t, floor(uv.y * 24.0))) - 0.5) * 0.3;
  vec3 c;
  for (int k = 0; k < 3; k++) {
    vec2 q = uv + vec2(sh + float(k - 1) * 0.01 * s, 0.0);
    float v = step(0.5, fract(q.x * 6.0 + q.y * 2.0 + T() * 0.2)) * 0.6 + fbm(q * 5.0 + t) * 0.6;
    c[k] = v;
  }
  c *= mix(vec3(1.0), uCol, 0.5) * (0.8 + s);
  c += band * 0.15;
  fragColor = vec4(c, 1.0);
}`],
  ["lluvia-digital", "Lluvia digital", "Retro", `
uniform vec3 uCol; // @color #00ff66 "Color"
uniform float uCols; // @param 20 120 60 "Columnas"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float col = floor(uv.x * uCols), sp = 0.3 + hash(vec2(col, 1.0)) * 0.8;
  float y = fract(uv.y + T() * sp * (0.5 + snd()) + hash(vec2(col, 2.0)));
  vec2 cell = vec2(col, floor(uv.y * uCols * iResolution.y / iResolution.x));
  float glyph = step(0.5, hash(cell + floor(T() * 8.0) * 0.01));
  float trail = pow(y, 6.0);
  vec3 c = uCol * glyph * trail * 1.5 + vec3(0.8, 1.0, 0.9) * glyph * smoothstep(0.97, 1.0, y);
  fragColor = vec4(c, 1.0);
}`],
  ["aurora", "Aurora boreal", "Naturaleza", `
uniform vec3 uCol1; // @color #00ffa3 "Color 1"
uniform vec3 uCol2; // @color #7b2ff7 "Color 2"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec3 c = vec3(0.0, 0.01, 0.04);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float y = 0.55 + 0.12 * fi * 0.5 + 0.1 * fbm(vec2(uv.x * 3.0 + T() * 0.2 + fi, fi));
    float band = exp(-abs(uv.y - y) * (18.0 - 8.0 * snd()));
    float stripes = 0.6 + 0.4 * fbm(vec2(uv.x * 40.0, T() + fi));
    c += mix(uCol1, uCol2, fi / 3.0) * band * stripes * 0.6;
  }
  c += vec3(1.0) * step(0.997, hash(floor(fragCoord * 0.5))) * 0.6;
  fragColor = vec4(c, 1.0);
}`],
  ["fuego", "Fuego", "Naturaleza", `
uniform float uHeight; // @param 0.3 1.5 0.8 "Altura"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec2 q = vec2(uv.x * 3.0, uv.y * 2.0 - T() * 1.5);
  float n = fbm(q + fbm(q + T() * 0.3));
  float f = clamp((n * (1.0 + snd() * 0.8) - uv.y / uHeight) * 2.0, 0.0, 1.0);
  vec3 c = vec3(1.5, 0.5, 0.1) * f + vec3(1.0, 0.9, 0.3) * pow(f, 3.0);
  fragColor = vec4(c, 1.0);
}`],
  ["hexagonos", "Panal de hexágonos", "Geometría", `
uniform float uScale; // @param 3 30 10 "Tamaño"
uniform vec3 uCol; // @color #ffd60a "Color"
vec4 hexc(vec2 p) { vec2 s = vec2(1.0, 1.732); vec2 a = mod(p, s) - s * 0.5, b = mod(p - s * 0.5, s) - s * 0.5;
  return dot(a, a) < dot(b, b) ? vec4(a, p - a) : vec4(b, p - b); }
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y * uScale;
  vec4 h = hexc(uv);
  vec2 q = abs(h.xy);
  float d = max(dot(q, normalize(vec2(1.0, 1.732))), q.x);
  float wave = sin(length(h.zw) * 0.6 - T() * 3.0) * 0.5 + 0.5;
  float lit = smoothstep(0.5, 0.45, d) * wave * (0.4 + snd());
  float edge = smoothstep(0.03, 0.0, abs(d - 0.47));
  fragColor = vec4(uCol * (lit + edge * 0.7), 1.0);
}`],
  ["esfera-viva", "Esfera viva (3D)", "3D", `
uniform vec3 uCol; // @color #4cc9f0 "Color"
uniform float uBumps; // @param 0 0.4 0.15 "Relieve"
float map(vec3 p) { p.xz *= rot(T() * 0.4); p.xy *= rot(T() * 0.3);
  return length(p) - 1.0 - uBumps * (0.5 + snd()) * sin(p.x * 6.0 + T()) * sin(p.y * 6.0) * sin(p.z * 6.0); }
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  vec3 ro = vec3(0.0, 0.0, -3.2), rd = normalize(vec3(uv, 1.3));
  float t = 0.0; bool hit = false;
  for (int i = 0; i < 80; i++) { float d = map(ro + rd * t); if (d < 0.001) { hit = true; break; } t += d * 0.6; if (t > 8.0) break; }
  vec3 c = vec3(0.01, 0.0, 0.03);
  if (hit) {
    vec3 p = ro + rd * t; vec2 e = vec2(0.002, 0.0);
    vec3 n = normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
    float dif = max(dot(n, normalize(vec3(0.6, 0.8, -0.5))), 0.0), fr = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
    c = uCol * (0.15 + dif) + vec3(1.0) * fr * (0.5 + snd());
  }
  fragColor = vec4(c, 1.0);
}`],
  ["toroide-neon", "Toroide de neón (3D)", "3D", `
uniform vec3 uCol; // @color #f15bb5 "Color"
float map(vec3 p) { p.yz *= rot(T() * 0.5); p.xy *= rot(T() * 0.3); vec2 q = vec2(length(p.xz) - 1.0, p.y); return length(q) - 0.25 - 0.08 * snd(); }
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  vec3 ro = vec3(0.0, 0.0, -3.5), rd = normalize(vec3(uv, 1.2));
  float t = 0.0, glow = 0.0;
  for (int i = 0; i < 70; i++) { float d = map(ro + rd * t); glow += 0.012 / (0.02 + abs(d)); if (d < 0.001 || t > 8.0) break; t += d * 0.8; }
  vec3 c = uCol * glow * (0.4 + snd() * 0.8);
  fragColor = vec4(c, 1.0);
}`],
  ["espiral", "Espiral hipnótica", "Geometría", `
uniform float uArms; // @param 1 12 5 "Brazos"
uniform vec3 uCol1; // @color #ffffff "Color 1"
uniform vec3 uCol2; // @color #000000 "Color 2"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float a = atan(uv.y, uv.x), r = length(uv);
  float v = sin(a * floor(uArms) + log(r + 0.001) * (8.0 + 4.0 * snd()) - T() * 3.0);
  fragColor = vec4(mix(uCol2, uCol1, smoothstep(-0.1, 0.1, v)), 1.0);
}`],
  ["barras-pistas", "Barras de las pistas", "Sonido", `
uniform vec3 uCol1; // @color #00f5ff "Abajo"
uniform vec3 uCol2; // @color #ff00a8 "Arriba"
uniform float uGap; // @param 0 0.4 0.15 "Separación"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  int k = min(int(floor(uv.x * 8.0)), 7);
  float v = max(iTrack[k], k == 0 ? iBass : k == 1 ? iMid : k == 2 ? iHigh : 0.0) * uReact;
  float x = fract(uv.x * 8.0);
  float bar = step(uGap * 0.5, x) * step(x, 1.0 - uGap * 0.5) * step(uv.y, v);
  float seg = step(0.2, fract(uv.y * 24.0));
  vec3 c = mix(uCol1, uCol2, uv.y) * bar * seg;
  fragColor = vec4(c + mix(uCol1, uCol2, uv.y) * 0.04, 1.0);
}`],
  ["moire", "Moiré", "Geometría", `
uniform float uFreq; // @param 20 200 80 "Líneas"
uniform vec3 uCol; // @color #e0e0e0 "Color"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  vec2 a = uv + 0.1 * vec2(sin(T() * 0.7), cos(T() * 0.5)) * (1.0 + snd()), b = uv - 0.1 * vec2(cos(T() * 0.6), sin(T() * 0.4));
  float v = step(0.0, sin(length(a) * uFreq)) * step(0.0, sin(length(b) * uFreq));
  fragColor = vec4(uCol * v, 1.0);
}`],
  ["causticas", "Agua (cáusticas)", "Líquidos", `
uniform vec3 uDeep; // @color #003049 "Fondo"
uniform vec3 uLight; // @color #8ecae6 "Luz"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.y * 1.5;
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0, i = p;
  float c = 1.0, t = T() * 0.5 + 23.0;
  for (int n = 0; n < 5; n++) { float tt = t * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005))); }
  c /= 5.0; c = 1.17 - pow(c, 1.4);
  float v = pow(abs(c), 8.0) * (1.0 + snd());
  fragColor = vec4(mix(uDeep, uLight, clamp(v, 0.0, 1.0)), 1.0);
}`],
  ["galaxia", "Galaxia espiral", "Espacio", `
uniform vec3 uCore; // @color #ffd6a5 "Centro"
uniform vec3 uArm; // @color #9b5de5 "Brazos"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y * 2.2;
  uv *= rot(T() * 0.1);
  float r = length(uv), a = atan(uv.y, uv.x);
  float arms = pow(0.5 + 0.5 * sin(a * 2.0 - log(r) * 4.0), 3.0);
  float dust = fbm(uv * 4.0 + T() * 0.05);
  vec3 c = uArm * arms * dust * exp(-r * 1.3) * (1.5 + snd()) + uCore * exp(-r * 6.0) * (1.0 + snd());
  c += vec3(1.0) * step(0.996, hash(floor(fragCoord))) * 0.8;
  fragColor = vec4(c, 1.0);
}`],
  ["laseres", "Láseres", "Luces", `
uniform float uBeams; // @param 2 16 8 "Rayos"
uniform vec3 uCol; // @color #39ff14 "Color"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - vec2(0.5 * iResolution.x, 0.0)) / iResolution.y;
  vec3 c = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    if (float(i) >= uBeams) break;
    float fi = float(i), ang = sin(T() * (0.4 + fi * 0.07) + fi * 1.7) * 0.9;
    vec2 dir = vec2(sin(ang), cos(ang));
    float d = abs(uv.x * dir.y - uv.y * dir.x);
    c += uCol * (0.0015 + 0.002 * snd()) / (d + 0.001) * smoothstep(1.2, 0.0, length(uv));
  }
  c += uCol * 0.05 * fbm(uv * 3.0 + T() * 0.2);
  fragColor = vec4(c, 1.0);
}`],
  ["truchet", "Laberinto Truchet", "Geometría", `
uniform float uScale; // @param 4 40 14 "Tamaño"
uniform vec3 uCol; // @color #00bbf9 "Color"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.y * uScale + vec2(T() * 0.3, 0.0);
  vec2 id = floor(uv), f = fract(uv) - 0.5;
  if (hash(id + floor(T() * 0.5 + snd())) > 0.5) f.x = -f.x;
  float d = abs(abs(f.x + f.y) - 0.5) / 1.414;
  float line = smoothstep(0.08 + 0.04 * snd(), 0.0, d);
  fragColor = vec4(uCol * line * (0.6 + snd()), 1.0);
}`],
  ["cubos-infinitos", "Cubos infinitos (3D)", "3D", `
uniform vec3 uCol1; // @color #ff9f1c "Color 1"
uniform vec3 uCol2; // @color #2ec4b6 "Color 2"
float sdBox(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float map(vec3 p) { vec3 q = mod(p, 2.0) - 1.0; q.xy *= rot(T() * 0.5); return sdBox(q, vec3(0.25 + 0.15 * snd())); }
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  vec3 ro = vec3(0.0, 0.0, T() * 2.0), rd = normalize(vec3(uv, 1.0));
  rd.xy *= rot(T() * 0.1);
  float t = 0.0; int it = 0;
  for (int i = 0; i < 80; i++) { float d = map(ro + rd * t); if (d < 0.001 || t > 30.0) break; t += d; it = i; }
  float fog = exp(-t * 0.09);
  vec3 c = mix(uCol1, uCol2, fract(t * 0.05)) * fog * (1.0 - float(it) / 80.0) * (0.8 + snd());
  fragColor = vec4(c, 1.0);
}`],
];

/** La biblioteca: [{ id, name, cat, code }] (code es el código como en Shadertoy, con COMMON). */
export const FACTORY = S.map(([id, name, cat, body]) => ({ id: "sk-" + id, name, cat, code: `// Name: ${name}\n// Author: LumaMap\n` + COMMON + body.trim() + "\n" }));
export const CATEGORIES = [...new Set(FACTORY.map(s => s.cat))];
