// tests/fixtures/fake-spoutsend.mjs — hace de spoutsend.exe para las pruebas (sin Windows ni DirectX):
// lee el MISMO protocolo por stdin (LMF1 + ancho + alto + opciones + RGBA) y al terminar escribe en
// FAKE_SPOUT_OUT lo que recibió. --fail: responde «ERR …» como si no hubiera DirectX 11.
//   --slow: tarda en leer cada fotograma (para ver que LumaMap salta fotogramas en vez de acumular).
import fs from "node:fs";
const args = process.argv.slice(2);
const name = args[args.indexOf("--name") + 1] || "";
if (args.includes("--fail")) { process.stdout.write("ERR No se pudo abrir DirectX 11\n"); process.exit(2); }
process.stdout.write(`READY ${name}|Tarjeta de prueba\n`);
const slow = args.includes("--slow");
const frames = [];
let buf = Buffer.alloc(0), paused = false;
const parse = () => {
  for (;;) {
    if (buf.length < 16) return;
    if (buf.toString("latin1", 0, 4) !== "LMF1") { process.stdout.write("ERR Datos no válidos\n"); process.exit(3); }
    const w = buf.readUInt32LE(4), h = buf.readUInt32LE(8), opt = buf.readUInt32LE(12), n = 16 + w * h * 4;
    if (buf.length < n) return;
    const px = buf.subarray(16, n);
    frames.push({ w, h, flip: opt & 1, first: [...px.subarray(0, 4)], last: [...px.subarray(px.length - 4)] });
    buf = buf.subarray(n);
    process.stdout.write(`STAT ${frames.length} ${w}x${h}\n`);
  }
};
process.stdin.on("data", (d) => {
  buf = Buffer.concat([buf, d]); parse();
  if (slow && !paused) { paused = true; process.stdin.pause(); setTimeout(() => { paused = false; process.stdin.resume(); }, 300); }
});
process.stdin.on("end", () => {
  if (process.env.FAKE_SPOUT_OUT) fs.writeFileSync(process.env.FAKE_SPOUT_OUT, JSON.stringify({ name, frames }));
  process.exit(0);
});
