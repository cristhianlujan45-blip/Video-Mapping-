// web/js/spout.js
// SALIDA SPOUT (app de Windows): la imagen limpia (sin la interfaz) va a OBS (plugin Spout2),
// TouchDesigner (Spout In TOP), Resolume, MadMapper, Millumin, Unity, Unreal… al instante y en la
// GPU del que recibe. El editor dibuja en un lienzo aparte, lee los píxeles SIN parar la GPU (dos
// búferes PBO de WebGL2: se lee el fotograma anterior mientras se dibuja este) y los manda al
// proceso spoutsend.exe (desktop/spout.js). En Mac (Syphon) y Android no hay: se dice claro.

/** ¿Hay salida Spout en esta app? (solo la de Windows; el estado real lo da status()). */
export const spoutBridge = () => (typeof window !== "undefined" && window.LumaDesktop?.spout) || null;
export async function spoutStatus() {
  const b = spoutBridge();
  if (!b) return { available: false, why: "La salida Spout es de la app de Windows (en el navegador o en Android no existe)." };
  try { const s = await b.status(); return s.available ? s : { ...s, why: s.platform === "darwin" ? "Spout es de Windows; en Mac el equivalente es Syphon (EN DESARROLLO)." : "Falta spoutsend.exe: reinstala LumaMap." }; }
  catch (e) { return { available: false, why: e.message }; }
}

/**
 * Lee los píxeles de un contexto WebGL2 sin parar la GPU: el fotograma va a un PBO con una «fence»
 * y se recoge en una vuelta siguiente, cuando la GPU ya lo copió. Una lectura pendiente a la vez
 * (no se acumulan); si tras 3 vueltas aún no está, se recoge igual (solo entonces espera).
 */
export class PixelReader {
  constructor(gl) {
    this.gl = gl; this.pbo = [gl.createBuffer(), gl.createBuffer()]; this.size = [[0, 0], [0, 0]];
    this.fence = null; this.pend = 0; this.waits = 0;
  }
  /** Devuelve el fotograma pendiente si ya está ({ w, h, data }) o null; y pide el actual si no queda nada pendiente. */
  read(w, h) {
    const gl = this.gl;
    let out = null;
    if (this.fence) {
      const st = gl.clientWaitSync(this.fence, 0, 0);
      const ready = st === gl.ALREADY_SIGNALED || st === gl.CONDITION_SATISFIED;
      if (!ready && ++this.waits < 3) return null;          // aún copiando: no se pide otro
      const [pw, ph] = this.size[this.pend];
      const data = new Uint8Array(pw * ph * 4);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo[this.pend]);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.deleteSync(this.fence); this.fence = null; this.waits = 0;
      out = { w: pw, h: ph, data };
    }
    const k = this.pend = 1 - this.pend;                      // el otro búfer (el anterior quizá aún se lee)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo[k]);
    if (this.size[k][0] !== w || this.size[k][1] !== h) { gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 4, gl.STREAM_READ); this.size[k] = [w, h]; }
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return out;
  }
  dispose() {
    const gl = this.gl;
    if (this.fence) gl.deleteSync(this.fence);
    for (const b of this.pbo) gl.deleteBuffer(b);
  }
}

/**
 * Arranca un sender. make(height) → { canvas, gl, render(now), dispose() } (el mismo dibujo que la
 * grabación y la salida por red). Devuelve el estado (tick(now) en cada fotograma, stop()).
 */
export async function startSpout(make, { name = "LumaMap", height = 1080, fps = 60 } = {}) {
  const b = spoutBridge();
  if (!b) throw new Error("La salida Spout es de la app de Windows.");
  const r = await b.start(name);
  if (!r?.ok) throw new Error(r?.error || "No se pudo abrir Spout");
  const off = make(height);
  const reader = new PixelReader(off.gl);
  const st = { name: r.name, adapter: r.adapter || "", fps, height, sent: 0, last: 0, t0: performance.now(), w: off.canvas.width, h: off.canvas.height };
  st.tick = (now) => {
    if (st.stopped || now - st.last < 1000 / st.fps - 2) return;
    st.last = now;
    off.render(now);
    const fr = reader.read(off.canvas.width, off.canvas.height);
    if (fr) { b.frame(st.name, fr.w, fr.h, fr.data, true); st.sent++; st.w = fr.w; st.h = fr.h; }
  };
  st.stop = () => { if (st.stopped) return; st.stopped = true; try { b.stop(st.name); } catch {} reader.dispose(); off.dispose(); };
  return st;
}
