// web/js/compose.js
// Compositor: resuelve el contenido de cada superficie (medios, cámara, texto,
// dibujo) y lo dibuja con el Renderer. Lo comparten el editor y la salida, así
// que lo que ves al editar es exactamente lo que sale por el proyector.
import { DrawingCache } from "./drawing.js";
import { TextCache, cameraIfReady, getCamera, camKey, cameraLost, offlineImage } from "./sources.js";
import { BodyCache } from "./body.js";
import { Model3DCache } from "./render3d.js";
import { surfaceAspect } from "./math.js";
import { ShaderCache, spectrumFromLevels, liveFrom } from "./isf.js";
import { getShader, onPluginsChange } from "./plugins.js";
import { FFGLCache } from "./ffgl.js";
import { DEFAULT_FX, groupAlpha, screenLook } from "./model.js";
import { guardCap } from "./gpuguard.js";
/** La cámara de una superficie no se pudo abrir (permiso denegado, no está, ocupada): se dice una vez por cámara
 *  (solo en el editor, que tiene dónde avisar; la ventana de salida no muestra avisos). */
const camWarned = new Set();
function camFailed(ck, e) {
  console.warn(e);
  if (camWarned.has(ck) || typeof document === "undefined" || !document.getElementById("toast")) return;
  camWarned.add(ck);
  const why = e?.name === "NotAllowedError" ? "no hay permiso para usarla (actívalo en Windows → Configuración → Privacidad → Cámara)"
    : e?.name === "NotFoundError" || e?.name === "OverconstrainedError" ? "no está conectada" : e?.name === "NotReadableError" ? "la está usando otra app" : (e?.message || String(e));
  import("./ui.js").then(m => m.toast(`📷 No se pudo abrir la cámara: ${why}`, "err")).catch(() => {});
}
import { drawable } from "./happlay.js";
// El motor de las redes de nodos (three.js) se carga solo cuando una superficie usa una red.
let TD = null, tdLoading = null;
function tdModule() {
  if (TD) return TD;
  tdLoading ||= import("./td/engine.js").then(m => { TD = m; }).catch(e => { console.warn("redes", e); tdLoading = null; });
  return null;
}
const MOBILE = typeof navigator !== "undefined" && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || "");
/** Alto máximo de los shaders de plugins: lo elegido en Calidad, o 4K en PC y 1080p en móvil. */
export function shaderCap(project) {
  const r = project?.settings?.output?.shaderRes;
  const cap = [720, 1080, 1440, 2160].includes(+r) ? +r : (MOBILE ? 1080 : 2160);
  // Protección de la tarjeta gráfica (gpuguard.js): tras una caída del controlador, menos resolución.
  const g = guardCap();
  return g ? Math.min(cap, g) : cap;
}
const NEUTRAL_FX = DEFAULT_FX();
const STACK_FX = DEFAULT_FX();   // las capas de dentro van sin efectos salvo que se les pongan

export class Compositor {
  /** shared: Compositor de otra ventana (el editor) del que tomar las fuentes. */
  constructor(renderer, pool, shared = null) {
    this.r = renderer;
    this.pool = pool;
    this.shared = shared;
    this.drawings = new DrawingCache();
    this.texts = new TextCache();
    this.bodies = new BodyCache();
    this.models3d = new Model3DCache();
    this.shaders = new ShaderCache();
    // Un plugin reinstalado o actualizado: se recompila (no se queda el programa viejo o el error).
    this.offPlugins = onPluginsChange(() => { for (const id of [...this.shaders.progs.keys()]) this.shaders.forget(id); });
    this.ffgl = new FFGLCache();
    this.drawVersion = new Map();
    this.cameraWanted = new Set();
  }

  /**
   * Fuente de imagen de una superficie: { id, el, key } (elemento de video,
   * cámara o lienzo + clave de fotograma). Las ventanas de salida abiertas por
   * el editor usan las fuentes del editor (ver `shared`): cada video y cada
   * cámara se decodifica una sola vez aunque haya varias salidas.
   */
  sourceFor(scene, s, look, o, k = "") {
    const src = look.source;
    switch (src.type) {
      case "media": {
        const rt = this.pool.get(src.mediaId);
        if (!rt) { this.pool.ensure(src.mediaId); return null; }
        // «Quitar el fondo» de un video de una persona (holograma tipo Tupac): la IA de cuerpo
        // recorta a la persona fotograma a fotograma y el resto queda en negro puro.
        if (src.cutout && rt.kind === "video") {
          rt.frameKey(o.time);
          const el = drawable(rt.source(o.time));       // (un HAP, en un lienzo para la IA de cuerpo)
          if (!el || (el.readyState !== undefined && el.readyState < 2)) return null;
          const key = scene.id + ":" + s.id + k;
          const fx = this.bodies.get(key, el, { bodyMode: "persona", bodySens: src.cutoutSens ?? 0.5, bodyGlow: src.cutoutGlow || 0, media: true }, "media:" + rt.id);
          return { id: "b:" + key, el: fx.out, key: fx.version };
        }
        return { id: "m:" + rt.id, el: rt.source(o.time), key: rt.frameKey(o.time) };
      }
      case "projector3d": {
        // Lo que ve un proyector del espacio 3D (lo pinta three3d.js cada fotograma).
        const pv = globalThis.__lumaProjectorView?.(src.projectorId);
        return pv ? { id: "p3:" + src.projectorId, el: pv.el, key: pv.key } : null;
      }
      case "camera":
      case "body": {
        const ck = camKey(src);
        const cam = cameraIfReady(ck);
        if (!cam) {
          if (!this.cameraWanted.has(ck)) { this.cameraWanted.add(ck); getCamera(ck).catch(e => camFailed(ck, e)).finally(() => setTimeout(() => this.cameraWanted.delete(ck), 3000)); }
          // Nunca se congela: si la cámara se perdió se ve el aviso hasta que vuelva.
          return cameraLost(ck) ? { id: "offline", el: offlineImage(), key: 1 } : null;
        }
        if (src.type === "body") {
          if (cam.el.readyState < 2) return null;
          const key = scene.id + ":" + s.id + k;
          const fx = this.bodies.get(key, cam.el, src, ck);
          return { id: "b:" + key, el: fx.out, key: fx.version };
        }
        return { id: "cam:" + ck, el: cam.el, key: cam.frameKey() };
      }
      case "model3d": {
        // Objeto 3D creado con «Crear objeto 3D» (three.js; se carga la primera vez).
        const { aspect } = surfaceAspect(s);
        const key = scene.id + ":" + s.id + k;
        const e = this.models3d.get(key, src, aspect, o.time);
        return e ? { id: "o3:" + key, el: e.canvas, key: e.version } : null;
      }
      case "shader": {
        // Shader ISF de un plugin: se dibuja a la medida de la superficie, hasta 4K (Calidad de la salida).
        const sh = getShader(src.shaderId);
        if (!sh) return null;
        const sa = surfaceAspect(s);
        const cap = shaderCap(this.project);
        const hgt = Math.round(Math.max(144, Math.min(cap, sa.h || 540)));
        const wid = Math.round(Math.max(64, Math.min(4096, hgt * sa.aspect)));
        const key = scene.id + ":" + s.id + k;
        if (!k) this.shaders.adopt(key, key + ":B", sh.id);
        // Entradas del shader: la cámara (o un video de la biblioteca) y el sonido.
        const images = {};
        for (const inp of sh.isf.inputs) {
          if (inp.type !== "image") continue;
          const b = (src.shaderParams || {})[inp.name];
          if (b?.kind === "media") { const rt = this.pool.get(b.id); if (rt) { rt.frameKey(o.time); images[inp.name] = drawable(rt.source(o.time)); } else this.pool.ensure(b.id); continue; }
          const ck = b?.camId || globalThis.__lumaDefaultCam?.() || "default";
          const cam = cameraIfReady(ck);
          if (cam) images[inp.name] = cam.el;
          else if (!this.cameraWanted.has(ck)) { this.cameraWanted.add(ck); getCamera(ck).catch(e => camFailed(ck, e)).finally(() => setTimeout(() => this.cameraWanted.delete(ck), 3000)); }
        }
        const audio = sh.isf.usesAudio ? (globalThis.__lumaAudio?.() || { fft: spectrumFromLevels(o.levels || {}, this._fft ||= new Uint8Array(256)), wave: null }) : null;
        const live = sh.isf.live ? liveFrom(o.levels || {}, this.project?.settings?.tracks?.list, this._live ||= { tracks: new Float32Array(8) }) : null;
        const e = this.shaders.draw(key, sh.id, sh.isf, src.shaderParams || {}, { width: wid, height: hgt, time: o.time * (src.speed ?? 1), images, audio, live });
        return e ? { id: "sh:" + key, el: e.canvas, key: e.version } : null;
      }
      case "net": {
        // Red de nodos (como TouchDesigner): la imagen de su Salida (Out TOP) o del TOP elegido.
        if (!src.netId || !(this.project || {}).networks?.some(n => n.id === src.netId)) return null;
        const TDm = tdModule();
        if (!TDm) return null;
        const eng = TDm.engineIfAny() || TDm.netEngine({ project: () => this.project, pool: this.pool });
        const sa = surfaceAspect(s), cap = shaderCap(this.project);
        const hgt = Math.round(Math.max(144, Math.min(cap, sa.h || 540))), wid = Math.round(Math.max(64, Math.min(4096, hgt * sa.aspect)));
        const e = eng.output(src.netId, src.netNode || "", { time: o.time, levels: o.levels, w: wid, h: hgt });
        return e ? { id: "net:" + src.netId + ":" + (src.netNode || ""), el: e.el, key: e.key } : null;
      }
      case "ffgl": {
        // Plugin FFGL de Resolume (solo app de Windows): lo dibuja su propio proceso, como mucho
        // 960×540 a 30 fps. Los efectos procesan la imagen elegida (un video de la biblioteca o la cámara).
        let input = null;
        const b = src.ffglInput;
        if (b?.kind === "media") { const rt = this.pool?.get(b.id); if (rt) { rt.frameKey(o.time); input = drawable(rt.source(o.time)); } else this.pool?.ensure(b.id); }
        else if (b?.kind === "camera") {
          const ck = b.camId || "default";
          const cam = cameraIfReady(ck);
          if (cam) input = cam.el;
          else if (!this.cameraWanted.has(ck)) { this.cameraWanted.add(ck); getCamera(ck).catch(e => camFailed(ck, e)).finally(() => setTimeout(() => this.cameraWanted.delete(ck), 3000)); }
        }
        const key = scene.id + ":" + s.id + k;
        const e = this.ffgl.get(key, src, { aspect: surfaceAspect(s).aspect, time: o.time * (src.speed ?? 1), bpm: o.levels?.bpm, phase: o.levels?.phase, input });
        return e ? { id: "ff:" + key, el: e.canvas, key: e.version } : null;
      }
      case "text": {
        const { aspect } = surfaceAspect(s);
        const key = scene.id + ":" + s.id + k;
        const e = this.texts.get(key, src, aspect, o.time, o.levels?.beat || 0);
        return { id: "t:" + key, el: e.canvas, key: e.version };
      }
      case "drawing": {
        const sa = surfaceAspect(s);
        const h = Math.round(Math.max(256, Math.min(1440, sa.h)));
        const w = Math.round(Math.max(64, Math.min(2560, h * sa.aspect)));
        const key = scene.id + ":" + s.id + k;
        const live = o.live && o.live.surfaceId === s.id && o.live.sceneId === scene.id ? o.live.stroke : null;
        const { canvas, changed } = this.drawings.get(key, src.strokes || [], w, h, o.time, live, o.levels?.beat || 0);
        let ver = this.drawVersion.get(key) || 0;
        if (changed) this.drawVersion.set(key, ++ver);
        return { id: "d:" + key, el: canvas, key: ver };
      }
      default: return null;
    }
  }

  /** Igual que sourceFor, pero memoriza el resultado durante un fotograma (varias salidas, un solo repintado). */
  sharedSource(scene, s, look, o, k = "") {
    if (this._memoF !== this.frameNo) { this._memoF = this.frameNo; this._memo = new Map(); }
    const mk = scene.id + ":" + s.id + k + ":" + look.source.type;
    if (this._memo.has(mk)) return this._memo.get(mk);
    const r = this.sourceFor(scene, s, look, o, k);
    this._memo.set(mk, r);
    return r;
  }

  textureFor(scene, s, look, o, k = "") {
    const f = this.shared ? this.shared.sharedSource(scene, s, look, o, k) : this.sharedSource(scene, s, look, o, k);
    return f ? this.r.texture(f.id, f.el, f.key) : null;
  }

  /**
   * Tiempo de las animaciones con la «Velocidad global» (Ajustes del proyecto): al cambiarla, sigue
   * desde donde iba (sin saltos). Los fundidos y la música siguen el reloj normal.
   */
  animTime(project, time) {
    const sp = project.settings?.speed ?? 1;
    const A = this._anim;
    if (!A || time < A.t0) { this._anim = { t0: time, a0: time, sp }; return time; }
    if (sp !== A.sp) { const a = A.a0 + (time - A.t0) * A.sp; this._anim = { t0: time, a0: a, sp }; return a; }
    return A.a0 + (time - A.t0) * A.sp;
  }

  /** Lienzos temporales (captura, grabación): suelta el contexto de shaders y el aviso de plugins. */
  dispose() { this.offPlugins?.(); this.shaders.dispose(); for (const k of [...this.ffgl.map.keys()]) this.ffgl.drop(k); }

  /**
   * Dibuja un fotograma.
   * o = { layers:[{scene, alpha}], time, levels, view, live, master, clear, solo, screen }
   */
  frame(project, o) {
    o = { ...o, atime: o.atime ?? this.animTime(project, o.time) };   // (el editor manda su reloj: todas las salidas en la misma fase)
    // (sameFrame: otra casilla del mismo fotograma, en el mosaico: los videos no se vuelven a subir)
    if (!this.shared && !o.sameFrame) this.frameNo = (this.frameNo || 0) + 1;   // las salidas compartidas siguen el fotograma del editor
    this.project = project;
    this.r.begin(o.clear || [0, 0, 0, 1]);
    if (o.blackout) return;
    // Efecto de color de la pantalla que se dibuja (P1, P2…): dentro del dibujo, igual en todas las salidas.
    const sfx = o.screen ? project.settings.screens?.[o.screen]?.fx : null;
    for (const s of project.surfaces) {
      if (s.hidden) continue;
      const solo = o.solo || project.solo;   // «S» de una capa: solo se ve esa (también en la salida)
      if (solo && solo !== s.id && project.surfaces.some(x => x.id === solo)) continue;
      if (o.screen && s.screen && s.screen !== o.screen) continue;   // sale por otra pantalla
      // Rectángulo de la salida en el lienzo (para cortinillas e iris), y desde abajo como gl_FragCoord.
      const ch = this.r.canvas?.height || 0, v = o.view || { sx: 1, sy: 1, tx: 0, ty: 0 };
      const fw = project.width * v.sx, fh = project.height * v.sy;
      const frameRect = [v.tx, ch - v.ty - fh, fw, fh];
      const ga = groupAlpha(project, s);   // fader del grupo (como en Resolume)
      if (ga <= 0) continue;
      for (const { scene, alpha: a0, tr } of o.layers) {
        const look = sfx && sfx !== "none" ? screenLook(scene.looks[s.id], sfx, o.time) : scene.looks[s.id], alpha = a0 * ga;
        if (!look || look.hidden || alpha <= 0) continue;
        // Mezcla en vivo: «siguiente» (B) se funde encima de lo actual (A).
        const m = look.next ? mixOf(look, o.time) : 0;
        const opts = { view: o.view, time: o.time, atime: o.atime, levels: o.levels, master: o.master, react: project.settings.react, tr, frameRect };
        // Comparador antes/después (solo en el editor): a la izquierda de la línea, sin efectos.
        if (o.compare?.id === s.id && !tr && m < 0.001) {
          const tex = this.textureFor(scene, s, look, o);
          this.r.drawSurface(s, { ...look, fx: NEUTRAL_FX }, { ...opts, alpha, tex, tr: { mode: "wipe", p: o.compare.x, role: 1 } });
          this.r.drawSurface(s, look, { ...opts, alpha, tex, tr: { mode: "wipe", p: o.compare.x, role: 0 } });
          continue;
        }
        if (m < 0.999) this.r.drawSurface(s, look, { ...opts, alpha, tex: this.textureFor(scene, s, look, o) });
        if (m > 0.001) {
          const b = deckB(look);
          this.r.drawSurface(s, b, { ...opts, alpha: alpha * m, tex: this.textureFor(scene, s, b, o, ":B") });
        }
        // Capas encima, dentro de la misma superficie (varias imágenes en una), de abajo arriba.
        if (look.stack?.length) for (const L of look.stack) {
          if (L.hidden || L.opacity <= 0) continue;
          const sl = stackLook(look, L);
          this.r.drawSurface(s, sl, { ...opts, alpha, tex: this.textureFor(scene, s, sl, o, ":S" + L.id) });
        }
      }
    }
  }
}

/** Una capa de dentro como «look» para dibujarla con la misma forma, máscara y deformación. */
export function stackLook(look, L) {
  // Los efectos de la superficie van también a sus capas de dentro (los efectos son de lo que se ve).
  return { ...look, source: L.source, fit: L.fit, opacity: L.opacity, blend: L.blend, fx: L.fx || look.fx || STACK_FX, next: null, stack: null, layerId: L.id,
    audio: { ...look.audio, enabled: false } };
}

/**
 * Contenido de las caras 3D en un atlas: cada cara (superficie virtual) se dibuja
 * con su look de la escena actual dentro de su casilla. tiles: [{ face, x, y, w, h }]
 * (píxeles del lienzo, y desde arriba).
 */
Compositor.prototype.drawFaces = function (project, o, tiles) {
  this.project = project;
  if (!this.shared) this.frameNo = (this.frameNo || 0) + 1;
  const gl = this.r.gl, H = this.r.canvas.height;
  this.r.begin([0, 0, 0, 1]);
  gl.enable(gl.SCISSOR_TEST);
  for (const t of tiles) {
    const f = t.face;
    const fw = f.points[f.points.length - 1].x, fh = f.points[f.points.length - 1].y;
    const view = { sx: t.w / fw, sy: t.h / fh, tx: t.x, ty: t.y };
    gl.scissor(t.x, H - t.y - t.h, t.w, t.h);
    for (const { scene, alpha, tr } of o.layers) {
      const look = scene.looks[f.id];
      if (!look || look.hidden || alpha <= 0) continue;
      const m = look.next ? mixOf(look, o.time) : 0;
      const opts = { view, time: o.time, atime: o.atime ?? this.animTime(project, o.time), levels: o.levels, master: o.master, react: project.settings.react, tr, frameRect: [t.x, H - t.y - t.h, t.w, t.h] };
      if (m < 0.999) this.r.drawSurface(f, look, { ...opts, alpha, tex: this.textureFor(scene, f, look, o) });
      if (m > 0.001) { const b = deckB(look); this.r.drawSurface(f, b, { ...opts, alpha: alpha * m, tex: this.textureFor(scene, f, b, o, ":B") }); }
    }
  }
  gl.disable(gl.SCISSOR_TEST);
};

/** Capas a dibujar según la transición en curso (fundido o corte). */
/** Transiciones de escena disponibles. */
export const TRANSITIONS = [["fade", "Fundido"], ["cut", "Corte"], ["dissolve", "Disolver"], ["wipe", "Cortinilla →"], ["wipeV", "Cortinilla ↓"], ["iris", "Iris"], ["flash", "Destello"], ["glitch", "Glitch"]];

export function sceneLayers(project, tr, now) {
  const cur = project.scenes.find(s => s.id === project.sceneId) || project.scenes[0];
  if (!tr) return [{ scene: cur, alpha: 1 }];
  const from = project.scenes.find(s => s.id === tr.fromId);
  const p = Math.min(1, (now - tr.start) / Math.max(1, tr.dur));
  if (!from || p >= 1) return [{ scene: cur, alpha: 1 }];
  const e = p * p * (3 - 2 * p);
  const mode = tr.mode || "fade";
  // Fundido, destello y glitch mezclan por opacidad; disolver, cortinillas e iris por zonas (en el shader).
  if (mode === "fade" || mode === "flash" || mode === "glitch")
    return [{ scene: from, alpha: 1 - e, tr: { mode, p, role: 0 } }, { scene: cur, alpha: e, tr: { mode, p, role: 1 } }];
  return [{ scene: from, alpha: 1, tr: { mode, p: e, role: 0 } }, { scene: cur, alpha: 1, tr: { mode, p: e, role: 1 } }];
}

/** Cuánto de «siguiente» se ve (0..1): fader manual o fundido automático en curso. */
export function mixOf(look, time) {
  const f = look.fade;
  if (f && f.dur > 0) return Math.max(0, Math.min(1, (time - f.t0) / f.dur));
  return Math.max(0, Math.min(1, look.mix || 0));
}

/** El «look» que se ve en la cubierta B (lo preparado para entrar). */
export function deckB(look) {
  const n = look.next;
  return { ...look, source: { ...look.source, ...n.source }, fx: n.fx || look.fx, fit: n.fit || look.fit, next: null };
}
