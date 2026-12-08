// web/js/happlay.js
// Reproducir videos HAP (.mov), el códec de los programas de VJ (Resolume, MadMapper,
// TouchDesigner…): cada fotograma ya es una textura comprimida (DXT/BC) que la tarjeta gráfica
// descomprime sola, así que se pueden reproducir muchos videos a la vez sin esfuerzo.
//
//   · Formatos: Hap (DXT1), Hap Alpha (DXT5), Hap Q (YCoCg-DXT5), Hap Q Alpha (YCoCg + alfa
//     RGTC1), Hap Alpha-Only (RGTC1) y Hap R (BC7). Con compresión Snappy y en trozos («chunks»).
//   · En la GPU: el fotograma se sube comprimido y una pasada lo convierte a RGBA (Hap Q es
//     YCoCg). Sin la extensión de compresión (muchos Android) se descomprime en el procesador;
//     Hap R (BC7) necesita la tarjeta gráfica.
//   · El reproductor (HapVideo) se comporta como un <video>: play, pause, currentTime,
//     playbackRate, loop, duration, «seeked»… así lo usan igual la mezcla, el transporte,
//     las escenas y las miniaturas.
//   · Sin sonido: el audio de un .mov HAP no se reproduce (en los shows de VJ va aparte).
// Sin dependencias; las partes de datos se prueban en Node (tests/hap.test.js).

/* ------------------------------------------------------------------ Snappy */

/** Descomprime un bloque Snappy «crudo» (sin el formato de tramas). */
export function snappyDecompress(src, start = 0, end = src.length) {
  let p = start, len = 0, mul = 1;
  for (;;) {
    if (p >= end) throw new Error("Snappy: cabecera cortada");
    const b = src[p++];
    len += (b & 0x7f) * mul;
    if (b < 0x80) break;
    mul *= 128;
    if (mul > 2 ** 35) throw new Error("Snappy: tamaño no válido");
  }
  const out = new Uint8Array(len);
  let o = 0;
  while (p < end) {
    const tag = src[p++], kind = tag & 3;
    if (kind === 0) {                                   // literal
      let n = tag >> 2;
      if (n >= 60) { const k = n - 59; n = 0; for (let i = 0; i < k; i++) n += src[p++] * 2 ** (8 * i); }
      n += 1;
      if (p + n > end || o + n > len) throw new Error("Snappy: literal fuera de rango");
      out.set(src.subarray(p, p + n), o); o += n; p += n;
      continue;
    }
    let n, off;                                         // copia de lo ya escrito
    if (kind === 1) { n = ((tag >> 2) & 7) + 4; off = ((tag >> 5) << 8) | src[p++]; }
    else if (kind === 2) { n = (tag >> 2) + 1; off = src[p] | (src[p + 1] << 8); p += 2; }
    else { n = (tag >> 2) + 1; off = (src[p] | (src[p + 1] << 8) | (src[p + 2] << 16) | (src[p + 3] << 24)) >>> 0; p += 4; }
    if (off === 0 || off > o || o + n > len) throw new Error("Snappy: copia fuera de rango");
    if (off >= n) out.copyWithin(o, o - off, o - off + n);
    else for (let i = 0; i < n; i++) out[o + i] = out[o - off + i];   // se solapa: byte a byte
    o += n;
  }
  if (o !== len) throw new Error("Snappy: faltan datos");
  return out;
}

/* ------------------------------------------------------------- Fotogramas HAP */

const TEX = { 0x0b: "dxt1", 0x0e: "dxt5", 0x0f: "ycocg", 0x0c: "bc7", 0x01: "rgtc1" };
/** Bytes por bloque de 4×4. */
const BLOCK = { dxt1: 8, dxt5: 16, ycocg: 16, bc7: 16, rgtc1: 8 };

/** Cabecera de una sección: { type, start, end } (tamaño de 3 bytes, o 0 y 4 bytes más). */
export function hapSection(b, p, limit = b.length) {
  if (p + 4 > limit) throw new Error("HAP: sección cortada");
  let size = b[p] | (b[p + 1] << 8) | (b[p + 2] << 16), head = 4;
  const type = b[p + 3];
  if (size === 0) {
    if (p + 8 > limit) throw new Error("HAP: sección cortada");
    size = (b[p + 4] | (b[p + 5] << 8) | (b[p + 6] << 16) | (b[p + 7] << 24)) >>> 0; head = 8;
  }
  const start = p + head, end = start + size;
  if (end > limit) throw new Error("HAP: la sección no cabe en el fotograma");
  return { type, start, end };
}

/** Una textura (sección de formato + compresión) → { format, data }. */
function decodeTexture(b, s) {
  const format = TEX[s.type & 0x0f], comp = s.type >> 4;
  if (!format) throw new Error(`HAP: formato de textura desconocido (0x${s.type.toString(16)})`);
  if (comp === 0x0a) return { format, data: b.subarray(s.start, s.end) };
  if (comp === 0x0b) return { format, data: snappyDecompress(b, s.start, s.end) };
  if (comp !== 0x0c) throw new Error(`HAP: compresión desconocida (0x${comp.toString(16)})`);
  // Compleja: instrucciones (0x01: compresores 0x02, tamaños 0x03, posiciones 0x04) y los trozos.
  const ins = hapSection(b, s.start, s.end);
  if (ins.type !== 0x01) throw new Error("HAP: faltan las instrucciones de los trozos");
  let comps = null, sizes = null, offs = null;
  for (let p = ins.start; p < ins.end;) {
    const x = hapSection(b, p, ins.end);
    const u32s = (q) => { const a = []; for (let i = q.start; i + 4 <= q.end; i += 4) a.push((b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0); return a; };
    if (x.type === 0x02) comps = Array.from(b.subarray(x.start, x.end));
    else if (x.type === 0x03) sizes = u32s(x);
    else if (x.type === 0x04) offs = u32s(x);
    p = x.end;
  }
  if (!comps || !sizes || comps.length !== sizes.length) throw new Error("HAP: tabla de trozos no válida");
  const base = ins.end, parts = [];
  let at = 0, total = 0;
  for (let i = 0; i < sizes.length; i++) {
    const from = base + (offs ? offs[i] : at), to = from + sizes[i];
    if (to > s.end) throw new Error("HAP: trozo fuera del fotograma");
    const part = comps[i] === 0x0b ? snappyDecompress(b, from, to) : comps[i] === 0x0a ? b.subarray(from, to) : null;
    if (!part) throw new Error("HAP: compresión de trozo desconocida");
    parts.push(part); total += part.length; at += sizes[i];
  }
  const data = new Uint8Array(total);
  let o = 0; for (const x of parts) { data.set(x, o); o += x.length; }
  return { format, data };
}

/**
 * Un fotograma HAP → { color: {format, data}, alpha?: {format, data} }.
 * Hap Q Alpha (varias imágenes, 0x0D) trae el color YCoCg y el alfa RGTC1 por separado.
 */
export function decodeHapFrame(b) {
  const s = hapSection(b, 0);
  if (s.type !== 0x0d) {
    const t = decodeTexture(b, s);
    return t.format === "rgtc1" ? { color: null, alpha: t } : { color: t };
  }
  const out = { color: null, alpha: null };
  for (let p = s.start; p < s.end;) {
    const x = hapSection(b, p, s.end), t = decodeTexture(b, x);
    if (t.format === "rgtc1") out.alpha = t; else out.color = t;
    p = x.end;
  }
  if (!out.color && !out.alpha) throw new Error("HAP: fotograma sin imágenes");
  return out;
}

/** Tamaño de la textura (múltiplos de 4) y bytes que debe tener. */
export const padded = (w, h) => [Math.ceil(w / 4) * 4, Math.ceil(h / 4) * 4];
export const textureBytes = (format, w, h) => { const [W, H] = padded(w, h); return (W / 4) * (H / 4) * BLOCK[format]; };

/* ------------------------------------------------- Descomprimir en el procesador */

function color565(c, out, i) { out[i] = ((c >> 11) & 31) * 255 / 31 + 0.5 | 0; out[i + 1] = ((c >> 5) & 63) * 255 / 63 + 0.5 | 0; out[i + 2] = (c & 31) * 255 / 31 + 0.5 | 0; }
const pal = new Uint8Array(16);
/** Bloque de color DXT (8 bytes) → 16 píxeles RGB en px (RGBA). fourAlways: DXT5 (siempre 4 colores). */
function colorBlock(b, o, px, fourAlways) {
  const c0 = b[o] | (b[o + 1] << 8), c1 = b[o + 2] | (b[o + 3] << 8);
  color565(c0, pal, 0); color565(c1, pal, 4);
  const four = fourAlways || c0 > c1;
  for (let k = 0; k < 3; k++) {
    pal[8 + k] = four ? (2 * pal[k] + pal[4 + k] + 1) / 3 | 0 : (pal[k] + pal[4 + k] + 1) >> 1;
    pal[12 + k] = four ? (pal[k] + 2 * pal[4 + k] + 1) / 3 | 0 : 0;
  }
  const bits = (b[o + 4] | (b[o + 5] << 8) | (b[o + 6] << 16) | (b[o + 7] << 24)) >>> 0;
  for (let i = 0; i < 16; i++) { const c = ((bits >>> (i * 2)) & 3) * 4; px[i * 4] = pal[c]; px[i * 4 + 1] = pal[c + 1]; px[i * 4 + 2] = pal[c + 2]; }
}
/** Bloque de un canal (alfa de DXT5 o RGTC1/BC4, 8 bytes) → 16 valores en px[i*4+ch]. */
function channelBlock(b, o, px, ch) {
  const a0 = b[o], a1 = b[o + 1], v = [a0, a1];
  if (a0 > a1) for (let k = 1; k < 7; k++) v.push(((7 - k) * a0 + k * a1 + 3) / 7 | 0);
  else { for (let k = 1; k < 5; k++) v.push(((5 - k) * a0 + k * a1 + 2) / 5 | 0); v.push(0, 255); }
  // 48 bits de índices (3 por píxel), en dos mitades de 24 bits.
  const lo = b[o + 2] | (b[o + 3] << 8) | (b[o + 4] << 16), hi = b[o + 5] | (b[o + 6] << 8) | (b[o + 7] << 16);
  for (let i = 0; i < 16; i++) px[i * 4 + ch] = v[i < 8 ? (lo >> (i * 3)) & 7 : (hi >> ((i - 8) * 3)) & 7];
}
/**
 * Textura comprimida → RGBA de W×H (relleno a múltiplos de 4), con los canales tal cual
 * (Hap Q queda en YCoCg: lo convierte después la misma pasada que en la GPU).
 */
export function decompressTexture(t, w, h) {
  const [W, H] = padded(w, h), out = new Uint8Array(W * H * 4), px = new Uint8Array(64), bs = BLOCK[t.format];
  if (t.format === "bc7") throw new Error("Hap R (BC7) necesita una tarjeta gráfica que lo admita");
  if (t.data.length < textureBytes(t.format, w, h)) throw new Error("HAP: faltan datos de la textura");
  let o = 0;
  for (let by = 0; by < H / 4; by++) for (let bx = 0; bx < W / 4; bx++, o += bs) {
    px.fill(255);
    if (t.format === "dxt1") colorBlock(t.data, o, px, false);
    else if (t.format === "rgtc1") { channelBlock(t.data, o, px, 0); for (let i = 0; i < 16; i++) px[i * 4 + 1] = px[i * 4 + 2] = 0; }
    else { channelBlock(t.data, o, px, 3); colorBlock(t.data, o + 8, px, true); }
    for (let y = 0; y < 4; y++) out.set(px.subarray(y * 16, y * 16 + 16), ((by * 4 + y) * W + bx * 4) * 4);
  }
  return out;
}
/** Canales → color de verdad (en el procesador, para miniaturas y para los nodos). */
export function toRGBA(frame, w, h) {
  const [W] = padded(w, h), out = new Uint8ClampedArray(w * h * 4);
  const c = frame.color ? decompressTexture(frame.color, w, h) : null, a = frame.alpha ? decompressTexture(frame.alpha, w, h) : null;
  const ycocg = frame.color?.format === "ycocg";
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = (y * W + x) * 4, d = (y * w + x) * 4;
    if (!c) { out[d] = out[d + 1] = out[d + 2] = 255; out[d + 3] = a[s]; continue; }
    if (ycocg) {
      const scale = (c[s + 2] / 255) * (255 / 8) + 1, co = (c[s] / 255 - 0.50196078) / scale, cg = (c[s + 1] / 255 - 0.50196078) / scale, Y = c[s + 3] / 255;
      out[d] = (Y + co - cg) * 255 + 0.5; out[d + 1] = (Y + cg) * 255 + 0.5; out[d + 2] = (Y - co - cg) * 255 + 0.5; out[d + 3] = 255;
    } else { out[d] = c[s]; out[d + 1] = c[s + 1]; out[d + 2] = c[s + 2]; out[d + 3] = frame.color.format === "dxt1" ? 255 : c[s + 3]; }
    if (a) out[d + 3] = a[s];
  }
  return out;
}

/* ------------------------------------------------------------------ .mov */

export const HAP_CODECS = { Hap1: "Hap", Hap5: "Hap Alpha", HapY: "Hap Q", HapM: "Hap Q Alpha", HapA: "Hap Alpha-Only", Hap7: "Hap R", HapH: "Hap HDR" };

/** Lee los átomos de un trozo: [{ type, start (contenido), end }]. */
function atoms(dv, start, end) {
  const out = [];
  for (let p = start; p + 8 <= end;) {
    let size = dv.getUint32(p), head = 8;
    const type = String.fromCharCode(dv.getUint8(p + 4), dv.getUint8(p + 5), dv.getUint8(p + 6), dv.getUint8(p + 7));
    if (size === 1) { size = Number(dv.getBigUint64(p + 8)); head = 16; }
    else if (size === 0) size = end - p;
    if (size < head || p + size > end) break;
    out.push({ type, start: p + head, end: p + size });
    p += size;
  }
  return out;
}
const child = (dv, a, type) => a && atoms(dv, a.start, a.end).find(x => x.type === type);
const path = (dv, a, ...types) => types.reduce((x, t) => child(dv, x, t), a);

/**
 * Índice de la pista HAP de un moov: { codec, name, width, height, duration, fps,
 * frames: [{ off, size, t }] } o null si no hay video HAP.
 */
export function parseMoov(buf) {
  const dv = new DataView(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength);
  let moov = { start: 0, end: dv.byteLength };
  const top = atoms(dv, 0, dv.byteLength);
  if (top.length === 1 && top[0].type === "moov") moov = top[0];     // (el átomo entero, no solo su contenido)
  for (const trak of atoms(dv, moov.start, moov.end).filter(a => a.type === "trak")) {
    const mdia = child(dv, trak, "mdia"), hdlr = child(dv, mdia, "hdlr");
    if (!hdlr || String.fromCharCode(...new Uint8Array(dv.buffer, dv.byteOffset + hdlr.start + 8, 4)) !== "vide") continue;
    const stbl = path(dv, mdia, "minf", "stbl"), stsd = child(dv, stbl, "stsd");
    if (!stsd) continue;
    const e = stsd.start + 8, codec = String.fromCharCode(dv.getUint8(e + 4), dv.getUint8(e + 5), dv.getUint8(e + 6), dv.getUint8(e + 7));
    if (!HAP_CODECS[codec]) continue;
    const width = dv.getUint16(e + 32), height = dv.getUint16(e + 34);
    const mdhd = child(dv, mdia, "mdhd"), v1 = dv.getUint8(mdhd.start) === 1;
    const timescale = dv.getUint32(mdhd.start + (v1 ? 20 : 12)) || 1;
    const get = (t) => child(dv, stbl, t);
    // Tamaños
    const stsz = get("stsz"), fixed = dv.getUint32(stsz.start + 4), count = dv.getUint32(stsz.start + 8);
    const sizes = Array.from({ length: count }, (_, i) => fixed || dv.getUint32(stsz.start + 12 + i * 4));
    // Posiciones: bloques (stco/co64) y muestras por bloque (stsc)
    const co = get("co64") || get("stco"), big = co.type === "co64", nChunks = dv.getUint32(co.start + 4);
    const chunkOff = Array.from({ length: nChunks }, (_, i) => big ? Number(dv.getBigUint64(co.start + 8 + i * 8)) : dv.getUint32(co.start + 8 + i * 4));
    const stsc = get("stsc"), nsc = dv.getUint32(stsc.start + 4);
    const sc = Array.from({ length: nsc }, (_, i) => [dv.getUint32(stsc.start + 8 + i * 12), dv.getUint32(stsc.start + 12 + i * 12)]);
    const offs = [];
    for (let c = 0, k = 0, s = 0; c < nChunks && s < count; c++) {
      while (k + 1 < sc.length && sc[k + 1][0] <= c + 1) k++;
      let p = chunkOff[c];
      for (let j = 0; j < sc[k][1] && s < count; j++, s++) { offs.push(p); p += sizes[s]; }
    }
    // Tiempos (stts)
    const stts = get("stts"), nts = dv.getUint32(stts.start + 4), times = [];
    let acc = 0;
    for (let i = 0; i < nts && times.length < count; i++) {
      const n = dv.getUint32(stts.start + 8 + i * 8), d = dv.getUint32(stts.start + 12 + i * 8);
      for (let j = 0; j < n && times.length < count; j++) { times.push(acc / timescale); acc += d; }
    }
    while (times.length < count) times.push(acc / timescale);
    const duration = acc / timescale || count / 30;
    const frames = sizes.map((size, i) => ({ off: offs[i], size, t: times[i] })).filter(f => f.off !== undefined);
    if (!frames.length) return null;
    return { codec, name: HAP_CODECS[codec], width, height, duration, fps: frames.length / duration, frames };
  }
  return null;
}

/** Busca el moov de un .mov (en un Blob, sin leer el archivo entero) y devuelve su índice HAP o null. */
export async function hapInfo(blob) {
  if (!blob || blob.size < 16) return null;
  const read = async (a, b) => new Uint8Array(await blob.slice(a, b).arrayBuffer());
  try {
    for (let p = 0, n = 0; p + 8 <= blob.size && n < 64; n++) {
      const h = await read(p, p + 16), dv = new DataView(h.buffer);
      let size = dv.getUint32(0), head = 8;
      const type = String.fromCharCode(h[4], h[5], h[6], h[7]);
      if (n === 0 && !/^(ftyp|moov|mdat|wide|free|skip|pnot)$/.test(type)) return null;   // no es un QuickTime/MP4
      if (size === 1) { size = Number(dv.getBigUint64(8)); head = 16; } else if (size === 0) size = blob.size - p;
      if (size < head) return null;
      if (type === "moov") return size > 64 * 1048576 ? null : parseMoov(await read(p + head, p + size));
      p += size;
    }
  } catch { /* archivo raro: no es HAP */ }
  return null;
}

/* ------------------------------------------------------------- En la GPU */

const VS = `#version 300 es
out vec2 uv;
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D colorTex, alphaTex; uniform int mode, hasAlpha; uniform vec2 crop;
void main() {
  vec2 st = uv * crop;
  vec4 c = texture(colorTex, st);
  if (mode == 1) {                         // Hap Q: YCoCg escalado → RGB
    vec4 y = c + vec4(-0.50196078, -0.50196078, 0.0, 0.0);
    float s = y.z * (255.0 / 8.0) + 1.0, co = y.x / s, cg = y.y / s;
    c = vec4(y.w + co - cg, y.w + cg, y.w - co - cg, 1.0);
  } else if (mode == 2) c = vec4(1.0);     // solo alfa
  else if (mode == 3) c.a = 1.0;           // Hap (DXT1): opaco
  if (hasAlpha == 1) c.a = texture(alphaTex, st).r;
  o = clamp(c, 0.0, 1.0);
}`;

const glState = new WeakMap();
function gpu(gl) {
  let g = glState.get(gl);
  if (g) return g;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("HAP: " + gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("HAP: " + gl.getProgramInfoLog(prog));
  const s3tc = gl.getExtension("WEBGL_compressed_texture_s3tc"), bptc = gl.getExtension("EXT_texture_compression_bptc"), rgtc = gl.getExtension("EXT_texture_compression_rgtc");
  g = {
    prog, vao: gl.createVertexArray(), fb: gl.createFramebuffer(),
    u: Object.fromEntries(["colorTex", "alphaTex", "mode", "hasAlpha", "crop"].map(n => [n, gl.getUniformLocation(prog, n)])),
    fmt: {
      dxt1: s3tc?.COMPRESSED_RGB_S3TC_DXT1_EXT, dxt5: s3tc?.COMPRESSED_RGBA_S3TC_DXT5_EXT, ycocg: s3tc?.COMPRESSED_RGBA_S3TC_DXT5_EXT,
      bc7: bptc?.COMPRESSED_RGBA_BPTC_UNORM_EXT, rgtc1: rgtc?.COMPRESSED_RED_RGTC1_EXT,
    },
    targets: new WeakMap(),
  };
  glState.set(gl, g);
  return g;
}
/** ¿Puede esta tarjeta gráfica subir ese formato comprimido? (si no, se descomprime en el procesador) */
export function gpuFormats(gl) { const f = gpu(gl).fmt; return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, !!v])); }

/** Sube una textura (comprimida o, sin extensión, descomprimida) a «tex» en la unidad activa. */
function putTexture(gl, g, x, t, w, h, forceCpu) {
  const [W, H] = padded(w, h), internal = forceCpu ? null : g.fmt[t.format];
  gl.bindTexture(gl.TEXTURE_2D, x.tex);
  const kind = internal ? t.format : "rgba";
  if (x.kind !== kind || x.W !== W || x.H !== H) {
    gl.deleteTexture(x.tex); x.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_2D, 1, internal || gl.RGBA8, W, H);
    Object.assign(x, { kind, W, H });
  }
  const need = textureBytes(t.format, w, h);
  if (internal) gl.compressedTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, internal, t.data.subarray(0, need));
  else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, decompressTexture(t, w, h));
}

/**
 * Dibuja un fotograma decodificado en «target» (RGBA8 de w×h, fila 0 = arriba, como un video
 * subido con texImage2D). Deja el estado de WebGL como estaba. Devuelve true si lo dibujó.
 */
export function drawHapFrame(gl, target, frame, w, h, { forceCpu = false } = {}) {
  const g = gpu(gl);
  if (frame.color?.format === "bc7" && (forceCpu || !g.fmt.bc7)) throw new Error("Este equipo no puede reproducir Hap R (BC7): conviértelo a Hap o Hap Q.");
  const st = {
    draw: gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING), read: gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), vp: gl.getParameter(gl.VIEWPORT),
    prog: gl.getParameter(gl.CURRENT_PROGRAM), vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING), active: gl.getParameter(gl.ACTIVE_TEXTURE),
    unpack: gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING), align: gl.getParameter(gl.UNPACK_ALIGNMENT),
    flip: gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL), premul: gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL),
    caps: [gl.SCISSOR_TEST, gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.STENCIL_TEST].map(c => [c, gl.isEnabled(c)]),
  };
  const units = [6, 7].map(u => { gl.activeTexture(gl.TEXTURE0 + u); return [u, gl.getParameter(gl.TEXTURE_BINDING_2D)]; });
  try {
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    let x = g.targets.get(target);
    if (!x) { x = { color: { tex: gl.createTexture() }, alpha: { tex: gl.createTexture() }, w: 0, h: 0 }; g.targets.set(target, x); }
    gl.activeTexture(gl.TEXTURE6);
    if (frame.color) putTexture(gl, g, x.color, frame.color, w, h, forceCpu);
    gl.activeTexture(gl.TEXTURE7);
    if (frame.alpha) putTexture(gl, g, x.alpha, frame.alpha, w, h, forceCpu || !g.fmt.rgtc1);
    else gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE6);
    if (!frame.color) gl.bindTexture(gl.TEXTURE_2D, x.alpha.tex);   // solo alfa: el color no se usa
    // Destino del tamaño del video
    if (x.w !== w || x.h !== h) {
      gl.bindTexture(gl.TEXTURE_2D, target);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      x.w = w; x.h = h;
      gl.bindTexture(gl.TEXTURE_2D, frame.color ? x.color.tex : x.alpha.tex);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, g.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    gl.viewport(0, 0, w, h);
    for (const [c] of st.caps) gl.disable(c);
    gl.useProgram(g.prog); gl.bindVertexArray(g.vao);
    const [W, H] = padded(w, h);
    gl.uniform1i(g.u.colorTex, 6); gl.uniform1i(g.u.alphaTex, 7);
    gl.uniform1i(g.u.mode, !frame.color ? 2 : frame.color.format === "ycocg" ? 1 : frame.color.format === "dxt1" ? 3 : 0);
    gl.uniform1i(g.u.hasAlpha, frame.alpha ? 1 : 0);
    gl.uniform2f(g.u.crop, w / W, h / H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
    return true;
  } finally {
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, st.draw); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, st.read);
    gl.viewport(st.vp[0], st.vp[1], st.vp[2], st.vp[3]);
    for (const [c, on] of st.caps) if (on) gl.enable(c); else gl.disable(c);
    gl.useProgram(st.prog); gl.bindVertexArray(st.vao);
    for (const [u, t] of units) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); }
    gl.activeTexture(st.active);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, st.unpack);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, st.align); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, st.flip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, st.premul);
  }
}

/* ------------------------------------------------------------- Reproductor */

const CACHE = 6, AHEAD = 3;

/**
 * Un video HAP que se usa como un <video>. Lee cada fotograma del archivo cuando hace falta
 * (no carga el .mov entero en memoria) y adelanta los siguientes mientras reproduce.
 */
export class HapVideo extends EventTarget {
  constructor(blob, info) {
    super();
    this.blob = blob; this.info = info;
    this.videoWidth = info.width; this.videoHeight = info.height; this.duration = info.duration;
    this.loop = true; this.muted = true; this.volume = 0; this.paused = true; this.ended = false; this.seeking = false;
    this._rate = 1; this._pos = 0; this._t0 = 0;
    this.cache = new Map();      // índice → fotograma decodificado (o la promesa)
    this.shown = -1;             // el fotograma listo que se está mostrando
    this.readyState = 0; this.error = null;
    this.stats = { decoded: 0, dropped: 0 };
    this._canvas = null; this._canvasKey = -2;
  }
  static async open(blob) {
    const info = await hapInfo(blob);
    if (!info) throw new Error("No es un video HAP");
    const v = new HapVideo(blob, info);
    await v._load(v._index(0));
    v.shown = 0; v.readyState = 4;
    v.dispatchEvent(new Event("loadeddata"));
    return v;
  }
  get playbackRate() { return this._rate; }
  set playbackRate(r) { const t = this.currentTime; this._rate = +r || 1; this._rebase(t); }
  get currentTime() {
    if (this.paused) return this._pos;
    let t = this._pos + (performance.now() - this._t0) / 1000 * this._rate;
    const d = this.duration;
    if (d > 0) {
      if (this.loop) t = ((t % d) + d) % d;
      else if (t >= d) { this._pos = d; this.paused = true; this.ended = true; this.dispatchEvent(new Event("ended")); return d; }
    }
    return Math.max(0, t);
  }
  set currentTime(t) {
    const d = this.duration;
    t = Math.max(0, Math.min(d || 0, +t || 0));
    this.ended = false;
    this._rebase(t);
    const i = this._index(t);
    this.seeking = true;
    const done = () => { this.seeking = false; this.dispatchEvent(new Event("seeked")); };
    this._load(i).then(() => { this.shown = i; done(); }, done);
  }
  _rebase(t) { this._pos = t; this._t0 = performance.now(); }
  play() { if (this.paused) { if (this.ended) this._pos = 0; this.paused = false; this.ended = false; this._t0 = performance.now(); this.dispatchEvent(new Event("play")); } return Promise.resolve(); }
  pause() { if (!this.paused) { this._pos = this.currentTime; this.paused = true; this.dispatchEvent(new Event("pause")); } }
  load() {}
  removeAttribute() { this.cache.clear(); this.blob = null; }
  getVideoPlaybackQuality() { return { totalVideoFrames: this.stats.decoded, droppedVideoFrames: this.stats.dropped }; }

  /** Fotograma que toca en el tiempo t (búsqueda binaria). */
  _index(t) {
    const f = this.info.frames;
    let lo = 0, hi = f.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (f[m].t <= t + 1e-6) lo = m; else hi = m - 1; }
    return lo;
  }
  _load(i) {
    const c = this.cache.get(i);
    if (c) return c instanceof Promise ? c : Promise.resolve(c);
    if (!this.blob) return Promise.reject(new Error("cerrado"));
    const f = this.info.frames[i];
    const p = this.blob.slice(f.off, f.off + f.size).arrayBuffer().then((ab) => {
      const fr = decodeHapFrame(new Uint8Array(ab));
      this.cache.set(i, fr); this.stats.decoded++;
      return fr;
    }).catch((e) => { this.cache.delete(i); this.error = e; throw e; });
    this.cache.set(i, p);
    // Memoria acotada: se olvidan los más lejanos al que se pide.
    if (this.cache.size > CACHE + AHEAD) {
      const n = this.info.frames.length, dist = (k) => { const d = Math.abs(k - i); return Math.min(d, n - d); };
      for (const k of [...this.cache.keys()].sort((a, b) => dist(b) - dist(a)).slice(0, this.cache.size - CACHE - AHEAD)) if (k !== this.shown) this.cache.delete(k);
    }
    return p;
  }
  /**
   * Lo llama el renderer en cada fotograma: pide el que toca (y los siguientes) y dice cuál está
   * listo para mostrar. Si el que toca aún no llegó, sigue el anterior (no se congela la app).
   */
  frameKey() {
    if (!this.blob) return -1;
    const i = this._index(this.currentTime), n = this.info.frames.length;
    const c = this.cache.get(i);
    if (c && !(c instanceof Promise)) { if (this.shown !== i && this.shown >= 0 && !this.paused && (i - this.shown + n) % n > 1) this.stats.dropped += (i - this.shown + n) % n - 1; this.shown = i; }
    else this._load(i).catch(() => {});
    if (!this.paused) for (let k = 1; k <= AHEAD; k++) { const j = this.loop ? (i + k) % n : i + k; if (j < n) this._load(j).catch(() => {}); }
    return this.shown;
  }
  /** Para el renderer: dibuja el fotograma que se muestra en la textura «target». */
  uploadTo(gl, target) {
    const fr = this.cache.get(this.shown);
    if (!fr || fr instanceof Promise) return false;
    return drawHapFrame(gl, target, fr, this.videoWidth, this.videoHeight);
  }
  /** El fotograma que se muestra, en un lienzo 2D (miniaturas, nodos, ISF): se descomprime en el procesador. */
  canvas() {
    const fr = this.cache.get(this.shown);
    if (!this._canvas) { this._canvas = document.createElement("canvas"); this._canvas.width = this.videoWidth; this._canvas.height = this.videoHeight; }
    if (fr && !(fr instanceof Promise) && this._canvasKey !== this.shown) {
      try {
        const px = toRGBA(fr, this.videoWidth, this.videoHeight);
        this._canvas.getContext("2d").putImageData(new ImageData(px, this.videoWidth, this.videoHeight), 0, 0);
      } catch { /* Hap R sin tarjeta que lo admita: queda negro */ }
      this._canvasKey = this.shown;
    }
    return this._canvas;
  }
}

/** Lo que se puede dibujar con drawImage / texImage2D a partir de lo que da rt.source(). */
export const drawable = (x) => (x && typeof x.uploadTo === "function" ? x.canvas() : x);
