// tests/hap.test.js — HAP (Hap1/DXT1) y el .wav aparte: se codifican aquí y, si hay ffmpeg en el
// equipo, se decodifican con él (un reproductor de verdad) y se comparan píxel a píxel.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { test, report } from "./harness.js";
import { dxt1Block, dxt1Decode, encodeHapFrame, hapSize, encodeWav } from "../web/js/hap.js";
import { Mp4Muxer, MemorySink } from "../web/js/mp4mux.js";
import { snappyDecompress, hapSection, decodeHapFrame, decompressTexture, toRGBA, parseMoov, hapInfo, textureBytes } from "../web/js/happlay.js";
import { VARIANTS, source, W as FW, H as FH, N as FN, FPS as FFPS } from "./fixtures/make-hap.mjs";

const ffmpeg = (() => { for (const p of [process.env.FFMPEG, "/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg"]) if (p && fs.existsSync(p)) return p; return null; })();
const frame = (w, h, t) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; d[i] = (x * 255 / w + t * 40) % 256; d[i + 1] = y * 255 / h; d[i + 2] = 128 + 100 * Math.sin((x + y) / 9); d[i + 3] = 255; } return d; };
const psnr = (a, b) => { let e = 0, n = 0; for (let i = 0; i < a.length; i += 4) for (let c = 0; c < 3; c++) { const d = a[i + c] - b[i + c]; e += d * d; n++; } return 10 * Math.log10(255 * 255 / (e / n)); };

console.log("== HAP y audio aparte ==");
await test("DXT1: un bloque de un color sale exacto y un degradado se parece mucho", () => {
  const out = new Uint8Array(8), px = new Uint8Array(64);
  for (let i = 0; i < 64; i += 4) { px[i] = 255; px[i + 1] = 0; px[i + 2] = 0; px[i + 3] = 255; }
  dxt1Block(px, out, 0);
  assert.deepEqual(dxt1Decode(out)[5].map(Math.round), [255, 0, 0]);
  for (let i = 0; i < 16; i++) { px[i * 4] = i * 16; px[i * 4 + 1] = 255 - i * 16; px[i * 4 + 2] = 60; }
  dxt1Block(px, out, 0);
  const dec = dxt1Decode(out), err = dec.reduce((s, c, i) => s + Math.abs(c[0] - i * 16) + Math.abs(c[1] - (255 - i * 16)), 0) / 32;
  assert.ok(err < 20, "error medio por canal (4 colores para 240 niveles: ~15 es lo mínimo): " + err.toFixed(1));
});
await test("fotograma HAP: cabecera de sección (tamaño + 0xAB) y bloques; tamaños que no son múltiplo de 4", () => {
  const f = encodeHapFrame(frame(10, 6, 0), 10, 6);
  const [W, H] = hapSize(10, 6), size = (W / 4) * (H / 4) * 8;
  assert.deepEqual([W, H], [12, 8]);
  assert.equal(f.length, 4 + size); assert.equal(f[3], 0xab); assert.equal(f[0] | (f[1] << 8) | (f[2] << 16), size);
});
await test("audio aparte: .wav PCM de 16 bits", () => {
  const n = 4800, l = new Float32Array(n).map((_, i) => Math.sin(i / 10)), wav = encodeWav([l, l], 48000);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), "RIFF"); assert.equal(wav.length, 44 + n * 4);
  const dv = new DataView(wav.buffer); assert.equal(dv.getUint16(22, true), 2); assert.equal(dv.getUint32(24, true), 48000);
});
await test("un .mov HAP de 1 s que ffmpeg (el de un reproductor) lee: 30 fotogramas, Hap1, y la imagen se parece (PSNR > 30 dB)", () => {
  if (!ffmpeg) return console.log("    (sin ffmpeg en este equipo: solo lo de arriba)");
  const w = 160, h = 90, fps = 30, sink = new MemorySink();
  const mux = new Mp4Muxer({ video: { codec: "hap", width: w, height: h, fps }, sink });
  const frames = [];
  for (let i = 0; i < fps; i++) { const f = frame(w, h, i); frames.push(f); mux.addVideo(encodeHapFrame(f, w, h), { key: true, timestamp: i * 1e6 / fps, duration: 1e6 / fps }); }
  const { head, moov } = mux.finish();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hap-")), file = path.join(dir, "prueba.mov");
  fs.writeFileSync(file, Buffer.concat([head, ...sink.parts, moov]));
  let probe = "";
  try { execFileSync(ffmpeg, ["-hide_banner", "-i", file], { stdio: "pipe" }); } catch (e) { probe = String(e.stderr || ""); }
  assert.match(probe, /Video: hap.*160x90/i, probe.slice(0, 400));
  const raw = execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-i", file, "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { maxBuffer: 1 << 26 });
  assert.equal(raw.length, w * h * 4 * fps, "30 fotogramas enteros");
  const p = psnr(frames[7], raw.subarray(7 * w * h * 4, 8 * w * h * 4));
  assert.ok(p > 30, "PSNR " + p.toFixed(1) + " dB");
  fs.rmSync(dir, { recursive: true, force: true });
});
console.log("== Reproducir HAP ==");
await test("Snappy: literales cortos y largos, copias de 1, 2 y 4 bytes, y copias que se solapan (RLE)", () => {
  const long = new Uint8Array(70).map((_, i) => i);
  const src = new Uint8Array([
    84,                                  // longitud total = 84 (varint)
    (3 - 1) << 2, 65, 66, 67,             // literal «ABC»
    1 | ((5 - 4) << 2) | (0 << 5), 3,     // copia de 1 byte: 5 bytes desde 3 atrás → «ABCAB»
    2 | ((4 - 1) << 2), 1, 0,             // copia de 2 bytes: 4 bytes desde 1 atrás (se solapa) → «BBBB»
    3 | ((2 - 1) << 2), 12, 0, 0, 0,      // copia de 4 bytes: 2 bytes desde 12 atrás → «AB»
    60 << 2, 70 - 1, ...long,             // literal largo (longitud en 1 byte más)
  ]);
  const out = snappyDecompress(src);
  assert.equal(new TextDecoder().decode(out.subarray(0, 14)), "ABCABCABBBBBAB");
  assert.deepEqual([...out.subarray(14)], [...long]);
  assert.throws(() => snappyDecompress(new Uint8Array([10, 1 | (1 << 2), 9])), /fuera de rango/);
  assert.throws(() => snappyDecompress(new Uint8Array([5, 0, 65])), /faltan/);
});
await test("secciones HAP: tamaño corto y largo (0 + 4 bytes)", () => {
  assert.deepEqual(hapSection(new Uint8Array([3, 0, 0, 0xab, 1, 2, 3]), 0), { type: 0xab, start: 4, end: 7 });
  assert.deepEqual(hapSection(new Uint8Array([0, 0, 0, 0xbb, 2, 0, 0, 0, 9, 9]), 0), { type: 0xbb, start: 8, end: 10 });
  assert.throws(() => hapSection(new Uint8Array([9, 0, 0, 0xab, 1]), 0), /no cabe/);
});
const psnrRGB = (a, b) => { let e = 0, n = 0; for (let i = 0; i < a.length; i += 4) for (let c = 0; c < 3; c++) { const d = a[i + c] - b[i + c]; e += d * d; n++; } return e ? 10 * Math.log10(255 * 255 / (e / n)) : 99; };
const maxAlphaErr = (a, b) => { let m = 0; for (let i = 3; i < a.length; i += 4) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
const fx = (n) => new URL("./fixtures/hap/" + n, import.meta.url);
for (const [name, format, comp, chunks] of VARIANTS) {
  await test(`.mov de ffmpeg «${name}» (${format}, ${comp}, ${chunks} trozo/s): índice, fotograma igual al de ffmpeg y parecido a la fuente`, async () => {
    const buf = fs.readFileSync(fx(name + ".mov"));
    const info = await hapInfo(new Blob([buf]));
    assert.ok(info, "es HAP");
    assert.equal(info.codec, { hap: "Hap1", hap_alpha: "Hap5", hap_q: "HapY" }[format]);
    assert.deepEqual([info.width, info.height, info.frames.length], [FW, FH, FN]);
    assert.ok(Math.abs(info.duration - FN / FFPS) < 1e-6, "duración " + info.duration);
    assert.ok(Math.abs(info.frames[1].t - 1 / FFPS) < 1e-6);
    const f = info.frames[1], fr = decodeHapFrame(new Uint8Array(buf.buffer, buf.byteOffset + f.off, f.size));
    assert.equal(fr.color.format, { hap: "dxt1", hap_alpha: "dxt5", hap_q: "ycocg" }[format]);
    assert.equal(fr.color.data.length, textureBytes(fr.color.format, FW, FH));
    const mine = toRGBA(fr, FW, FH), theirs = new Uint8Array(fs.readFileSync(fx(name + ".f1.rgba")));
    const same = psnrRGB(mine, theirs), src = psnrRGB(mine, source(1));
    assert.ok(same > 45, `igual que ffmpeg: PSNR ${same.toFixed(1)} dB`);
    assert.ok(src > 28, `parecido a la fuente: PSNR ${src.toFixed(1)} dB`);
    if (format === "hap_alpha") assert.ok(maxAlphaErr(mine, source(1)) <= 12, "alfa " + maxAlphaErr(mine, source(1)));
    else assert.ok(mine.every((v, i) => i % 4 !== 3 || v === 255), "opaco");
  });
}
await test("el .mov HAP que exporta LumaMap se reproduce aquí: índice (co64) y fotogramas", async () => {
  const w = 48, h = 20, fps = 25, sink = new MemorySink();
  const mux = new Mp4Muxer({ video: { codec: "hap", width: w, height: h, fps }, sink });
  const frames = [];
  for (let i = 0; i < 5; i++) { const f = frame(w, h, i); frames.push(f); mux.addVideo(encodeHapFrame(f, w, h), { key: true, timestamp: i * 1e6 / fps, duration: 1e6 / fps }); }
  const { head, moov } = mux.finish();
  const buf = Buffer.concat([head, ...sink.parts, moov]);
  const info = await hapInfo(new Blob([buf]));
  assert.deepEqual([info.codec, info.width, info.height, info.frames.length], ["Hap1", w, h, 5]);
  assert.ok(Math.abs(info.fps - fps) < 0.01);
  assert.deepEqual(parseMoov(moov).frames.map(f => f.size), info.frames.map(f => f.size), "el átomo moov entero también vale");
  const f = info.frames[3], px = toRGBA(decodeHapFrame(new Uint8Array(buf.buffer, buf.byteOffset + f.off, f.size)), w, h);
  assert.ok(psnrRGB(px, frames[3]) > 30);
});
await test("lo que no es HAP no se toma por HAP (MP4 H.264, archivo vacío o cualquiera)", async () => {
  const sink = new MemorySink(), mux = new Mp4Muxer({ video: { codec: "avc", width: 16, height: 16, fps: 30 }, sink });
  mux.addVideo(new Uint8Array(10), { key: true, timestamp: 0, duration: 33333 });
  const { head, moov } = mux.finish();
  assert.equal(await hapInfo(new Blob([head, ...sink.parts, moov])), null);
  assert.equal(await hapInfo(new Blob([])), null);
  assert.equal(await hapInfo(new Blob([new Uint8Array(4096).fill(7)])), null);
});
await test("Hap Q Alpha (color YCoCg + alfa RGTC1 en una sección de varias imágenes) y Hap R sin GPU", () => {
  // Un bloque 4×4 (Co y Cg en 565 no son exactamente 0.5, de ahí la tolerancia): color YCoCg plano (Co = Cg = 0.5, escala 0, Y = 200) y alfa plano 77.
  const ycocg = new Uint8Array(16), alpha = new Uint8Array(8);
  ycocg[0] = 200; ycocg[1] = 200;                 // alfa de DXT5 (= Y) 200
  const c565 = ((128 >> 3) << 11) | ((128 >> 2) << 5);   // R = Co ≈ 0.5, G = Cg ≈ 0.5, B = escala 0
  ycocg[8] = ycocg[10] = c565 & 255; ycocg[9] = ycocg[11] = c565 >> 8;
  alpha[0] = alpha[1] = 77;
  const sec = (type, data) => new Uint8Array([data.length, 0, 0, type, ...data]);
  const inner = [...sec(0xaf, ycocg), ...sec(0xa1, alpha)];
  const fr = decodeHapFrame(new Uint8Array([inner.length, 0, 0, 0x0d, ...inner]));
  assert.deepEqual([fr.color.format, fr.alpha.format], ["ycocg", "rgtc1"]);
  const px = toRGBA(fr, 4, 4);
  for (let i = 0; i < 64; i += 4) { assert.ok(Math.abs(px[i] - 200) <= 10 && Math.abs(px[i + 1] - 200) <= 10 && Math.abs(px[i + 2] - 200) <= 10, `gris ${px[i]},${px[i + 1]},${px[i + 2]}`); assert.equal(px[i + 3], 77); }
  assert.throws(() => decompressTexture({ format: "bc7", data: new Uint8Array(16) }, 4, 4), /BC7/);
});
report();
