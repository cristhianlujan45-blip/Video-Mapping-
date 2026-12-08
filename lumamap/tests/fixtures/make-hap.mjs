// tests/fixtures/make-hap.mjs — crea los .mov HAP de prueba con ffmpeg (un codificador de otros,
// no el de LumaMap): Hap, Hap Alpha y Hap Q, con y sin Snappy y en 1 o 4 trozos. Para cada uno
// guarda también el fotograma 1 tal como lo decodifica ffmpeg (.rgba) para comparar.
// Uso (solo hace falta al cambiarlos): node tests/fixtures/make-hap.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, "hap");
export const W = 64, H = 32, N = 4, FPS = 10;
/** Fotograma k de la fuente: degradados de color y un alfa que baja de izquierda a derecha. */
export function source(k) {
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    d[i] = (x * 4 + k * 30) & 255; d[i + 1] = y * 8; d[i + 2] = 255 - x * 3; d[i + 3] = 255 - x * 4;
  }
  return d;
}
export const VARIANTS = [
  ["hap", "hap", "none", 1], ["hap-snappy4", "hap", "snappy", 4],
  ["alpha-snappy", "hap_alpha", "snappy", 1], ["q-snappy4", "hap_q", "snappy", 4], ["q-none", "hap_q", "none", 1],
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(out, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hapsrc-")), raw = path.join(tmp, "src.rgba");
  fs.writeFileSync(raw, Buffer.concat(Array.from({ length: N }, (_, k) => source(k))));
  for (const [name, format, comp, chunks] of VARIANTS) {
    const mov = path.join(out, name + ".mov");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", raw,
      "-c:v", "hap", "-format", format, "-compressor", comp, "-chunks", String(chunks), mov]);
    const dec = execFileSync("ffmpeg", ["-loglevel", "error", "-i", mov, "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { maxBuffer: 1 << 24 });
    fs.writeFileSync(path.join(out, name + ".f1.rgba"), dec.subarray(W * H * 4, W * H * 8));
    console.log(name, fs.statSync(mov).size, "bytes");
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}
