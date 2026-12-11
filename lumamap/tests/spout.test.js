// tests/spout.test.js — salida Spout: el proceso spoutsend (aquí uno falso con el mismo protocolo),
// nombres seguros, fotogramas que se saltan si el otro va lento, errores claros, y la lectura de
// píxeles sin parar la GPU (dos PBO). En Windows (CI) además se prueba el spoutsend.exe REAL.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { test, report } from "./harness.js";
import { PixelReader } from "../web/js/spout.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const SP = require("../desktop/spout.js");
const FAKE = path.join(here, "fixtures", "fake-spoutsend.mjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lumamap-spout-"));
const waitExit = (s) => new Promise(r => s.proc.exitCode !== null ? r() : s.proc.once("exit", r));

console.log("== Salida Spout ==");
await test("cabecera del fotograma: LMF1, ancho, alto y «de abajo arriba»", () => {
  const b = SP.frameHeader(1920, 1080, true);
  assert.equal(b.length, 16); assert.equal(b.toString("latin1", 0, 4), "LMF1");
  assert.deepEqual([b.readUInt32LE(4), b.readUInt32LE(8), b.readUInt32LE(12)], [1920, 1080, 1]);
  assert.equal(SP.frameHeader(2, 2, false).readUInt32LE(12), 0);
});

await test("nombre del sender: letras, números y poco más; si no vale, «LumaMap»", () => {
  assert.equal(SP.cleanName("LumaMap Estudio"), "LumaMap Estudio");
  assert.equal(SP.cleanName("Proyección #2 (izq)"), "Proyección #2 (izq)");
  assert.equal(SP.cleanName("a\"; rm -rf"), "LumaMap");
  assert.equal(SP.cleanName(""), "LumaMap");
  assert.equal(SP.cleanName("x".repeat(80)).length, 60);
});

await test("envía fotogramas al proceso y llegan enteros, en orden y con su tamaño", async () => {
  const out = path.join(tmp, "a.json");
  process.env.FAKE_SPOUT_OUT = out;
  const stats = [];
  const s = new SP.SpoutSender("LumaMap", { cmd: [process.execPath, FAKE], onStat: (x) => stats.push(x) });
  assert.equal(await s.ready, true);
  assert.equal(s.adapter, "Tarjeta de prueba");
  const w = 4, h = 3, px = new Uint8Array(w * h * 4);
  for (let k = 0; k < 3; k++) {
    px.fill(k * 10); px[0] = 200 + k; px[px.length - 1] = 100 + k;
    assert.equal(s.frame(w, h, px), true);
    await new Promise(r => setTimeout(r, 30));
  }
  assert.throws(() => s.frame(w, h, new Uint8Array(5)), /ancho × alto × 4/);
  assert.throws(() => s.frame(0, h, px), /Tamaño/);
  s.close(); await waitExit(s);
  const got = JSON.parse(fs.readFileSync(out, "utf8"));
  assert.equal(got.name, "LumaMap");
  assert.deepEqual(got.frames.map(f => [f.w, f.h, f.flip, f.first[0], f.last[3]]), [[4, 3, 1, 200, 100], [4, 3, 1, 201, 101], [4, 3, 1, 202, 102]]);
  assert.ok(stats.length >= 1 && stats.at(-1).size === "4x3");
  assert.equal(s.info().sent, 3);
});

await test("si el que recibe va lento, se saltan fotogramas (nunca se acumula memoria ni retraso)", async () => {
  const s = new SP.SpoutSender("Lento", { cmd: [process.execPath, FAKE, "--slow"] });
  await s.ready;
  const w = 512, h = 512, px = new Uint8Array(w * h * 4);
  let ok = 0;
  for (let k = 0; k < 40; k++) if (s.frame(w, h, px)) ok++;
  assert.ok(s.info().dropped > 0, "saltó alguno");
  assert.ok(s.proc.stdin.writableLength <= 2 * w * h * 4 + 64, "como mucho un fotograma de más en la cola");
  assert.equal(ok + s.info().dropped, 40);
  s.close(); await waitExit(s);
});

await test("sin DirectX (o sin el programa): error claro, no se cuelga", async () => {
  const s = new SP.SpoutSender("X", { cmd: [process.execPath, FAKE, "--fail"] });
  assert.equal(await s.ready, false);
  assert.match(s.error, /DirectX 11/);
  await waitExit(s);
  assert.equal(s.frame(2, 2, new Uint8Array(16)), false, "cerrado: no manda");
  const n = new SP.SpoutSender("Y", { cmd: [path.join(tmp, "no-existe.exe")] });
  assert.equal(await n.ready, false);
  assert.match(n.error, /spoutsend/);
});

await test("leer píxeles sin parar la GPU: el primer fotograma no devuelve nada, el segundo da el anterior", () => {
  // WebGL2 de mentira: solo lo que usa PixelReader.
  let pixels = 1, reads = 0, deleted = 0;
  const gl = {
    PIXEL_PACK_BUFFER: 1, STREAM_READ: 2, RGBA: 3, UNSIGNED_BYTE: 4, FRAMEBUFFER: 5, SYNC_GPU_COMMANDS_COMPLETE: 6, ALREADY_SIGNALED: 7, CONDITION_SATISFIED: 8,
    bufs: new Map(), bound: null,
    createBuffer() { const b = { data: null, size: 0 }; return b; },
    bindBuffer(_t, b) { this.bound = b; }, bufferData(_t, n) { this.bound.size = n; this.bound.data = new Uint8Array(n); },
    bindFramebuffer() {}, flush() {},
    readPixels(_x, _y, w, h) { reads++; this.bound.data.fill(pixels); },
    getBufferSubData(_t, _o, dst) { dst.set(this.bound.data.subarray(0, dst.length)); },
    fenceSync() { return { done: true }; }, clientWaitSync(f) { return f.done ? 7 : 0; }, deleteSync() { deleted++; }, deleteBuffer() {},
  };
  const r = new PixelReader(gl);
  pixels = 11; assert.equal(r.read(2, 2), null, "el primero aún no está");
  pixels = 22; const a = r.read(2, 2);
  assert.deepEqual([a.w, a.h, a.data.length, a.data[0]], [2, 2, 16, 11], "devuelve el fotograma ANTERIOR");
  pixels = 33; assert.equal(r.read(4, 2).data[0], 22);
  assert.equal(reads, 3);
  r.dispose();
  assert.ok(deleted >= 2);
});

// En Windows (CI): el spoutsend.exe REAL — sender, receptor en el mismo proceso y píxeles comparados.
await test("spoutsend.exe real: envía y recibe por Spout (Windows)", async () => {
  if (process.platform !== "win32") { console.log("    (se omite: Spout es de Windows)"); return; }
  const { buildSpout } = await import("../desktop/spout/build.mjs");
  let exe;
  try { exe = (await buildSpout({ log: true })).exe; }
  catch (e) { if (e.code === "NO_COMPILER" && !process.env.CI) { console.log("    (se omite: " + e.message + ")"); return; } throw e; }
  let out;
  try { out = execFileSync(exe, ["--selftest"], { encoding: "utf8", timeout: 60000 }); }
  catch (e) { throw new Error(`spoutsend --selftest terminó con ${e.status}: ${String(e.stdout || "").trim()} ${String(e.stderr || "").trim()}`); }
  console.log("    " + out.trim());
  assert.match(out, /SELFTEST OK 64x32 diff=0 listed=1/);
  // Y el mismo camino que la app: proceso, fotogramas por stdin, cierre limpio.
  const s = new SP.SpoutSender("LumaMap prueba", { cmd: [exe] });
  assert.equal(await s.ready, true, s.error || "");
  const px = new Uint8Array(320 * 180 * 4).fill(128);
  for (let k = 0; k < 5; k++) { s.frame(320, 180, px); await new Promise(r => setTimeout(r, 40)); }
  s.close(); await waitExit(s);
  assert.equal(s.proc.exitCode, 0);
});

fs.rmSync(tmp, { recursive: true, force: true });
report();
