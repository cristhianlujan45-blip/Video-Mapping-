// desktop/spout.js
// SALIDA SPOUT (Windows): cada «sender» es un proceso spoutsend.exe (spout/spoutsend.cpp) que
// recibe los fotogramas RGBA por su entrada estándar. Si el proceso se cae, LumaMap sigue y lo dice.
// Si el que recibe va lento, se salta el fotograma (nunca se acumula retraso ni memoria).
// Sin Electron: lo usan main.js y las pruebas (tests/spout.test.js, con un spoutsend falso).
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");

const MAX_SIDE = 8192;
const NAME_RE = /^[\p{L}\p{N} _.\-()#]{1,60}$/u;

/** spoutsend.exe junto a la app (fuera del .asar) o el compilado en spout/bin. */
function findSender(base = __dirname) {
  const unpacked = base.replace(/app\.asar(?=[\\/]|$)/, "app.asar.unpacked");
  const cands = [process.env.LUMAMAP_SPOUTSEND, path.join(unpacked, "spout", "spoutsend.exe"), path.join(unpacked, "spout", "bin", "spoutsend.exe")];
  return cands.find(f => f && fs.existsSync(f)) || null;
}

/** Cabecera de un fotograma: "LMF1", ancho, alto, opciones (bit 0: de abajo arriba). */
function frameHeader(w, h, flipY) {
  const b = Buffer.alloc(16);
  b.write("LMF1", 0, "latin1"); b.writeUInt32LE(w, 4); b.writeUInt32LE(h, 8); b.writeUInt32LE(flipY ? 1 : 0, 12);
  return b;
}

const cleanName = (s) => { const n = String(s || "").trim().slice(0, 60); return NAME_RE.test(n) ? n : "LumaMap"; };

class SpoutSender {
  /** cmd: [ejecutable, ...argumentos] (las pruebas usan uno falso). */
  constructor(name, { cmd, onExit, onStat } = {}) {
    this.name = cleanName(name);
    const exe = cmd || [findSender()];
    if (!exe[0]) throw new Error("No está spoutsend.exe (la salida Spout es de la app de Windows)");
    this.proc = spawn(exe[0], [...exe.slice(1), "--name", this.name], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    this.sent = 0; this.dropped = 0; this.stat = null; this.adapter = ""; this.error = null; this.closed = false;
    this.ready = new Promise((resolve) => {
      let buf = "";
      this.proc.stdout.on("data", (d) => {
        buf += d.toString();
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (line.startsWith("READY ")) { this.adapter = line.slice(6).split("|")[1] || ""; resolve(true); }
          else if (line.startsWith("ERR ")) { this.error = line.slice(4); resolve(false); }
          else if (line.startsWith("STAT ")) { const [n, wh] = line.slice(5).split(" "); this.stat = { frames: +n, size: wh }; onStat?.(this.stat); }
        }
      });
      this.proc.on("error", (e) => { this.error = e.code === "ENOENT" ? "No se encuentra spoutsend.exe" : e.message; resolve(false); });
      this.proc.on("exit", (code) => {
        if (!this.closed && !this.error) this.error = code === 0 ? "La salida Spout se cerró" : `La salida Spout se cerró (código ${code})`;
        this.closed = true; resolve(false); onExit?.(this);
      });
    });
    this.proc.stdin.on("error", () => {});
    this.proc.stderr.on("data", () => {});
  }
  /** Manda un fotograma RGBA. Devuelve false si se saltó (el proceso aún no acabó el anterior). */
  frame(width, height, rgba, { flipY = true } = {}) {
    if (this.closed || !this.proc.stdin.writable) return false;
    const w = width | 0, h = height | 0;
    if (w < 1 || h < 1 || w > MAX_SIDE || h > MAX_SIDE) throw new Error("Tamaño no válido");
    const data = Buffer.isBuffer(rgba) ? rgba : Buffer.from(rgba.buffer || rgba, rgba.byteOffset || 0, rgba.byteLength);
    if (data.length !== w * h * 4) throw new Error("El fotograma no mide ancho × alto × 4");
    // Va con retraso (queda más de un fotograma por escribir): se salta este.
    if (this.proc.stdin.writableLength > w * h * 4) { this.dropped++; return false; }
    this.proc.stdin.write(frameHeader(w, h, flipY));
    this.proc.stdin.write(data);
    this.sent++;
    return true;
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    try { this.proc.stdin.end(); } catch {}
    const p = this.proc;
    setTimeout(() => { try { p.kill(); } catch {} }, 1500).unref?.();
  }
  info() { return { name: this.name, adapter: this.adapter, sent: this.sent, dropped: this.dropped, stat: this.stat, error: this.error, closed: this.closed }; }
}

/** ¿Hay Spout en este equipo? (Windows y el ejecutable presente). */
function available() { return process.platform === "win32" && !!findSender(); }

module.exports = { SpoutSender, findSender, frameHeader, cleanName, available, MAX_SIDE };
