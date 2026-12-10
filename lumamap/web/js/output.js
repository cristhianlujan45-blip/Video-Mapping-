// web/js/output.js
// Ventana / pantalla de salida: solo la composición final, sin interfaz.
// Recibe el proyecto y el estado del editor por el Link y carga los medios
// desde IndexedDB. En Android se muestra en el proyector vía Presentation.
import { Renderer, webgl2Supported } from "./renderer.js";
import { Compositor, sceneLayers } from "./compose.js";
import { MediaPool } from "./sources.js";
import { Link } from "./link.js";
import { drawPattern, drawGuides, applyOutputCSS, drawSoftEdge } from "./overlay.js";
import { normalizeProject, usedMediaIds, screenFilter, defaultScreen, mosaicGrid, mosaicTiles } from "./model.js";
import { applyModList } from "./params.js";
import { recordLoss, readGuard, LOOP_LOSSES } from "./gpuguard.js";

const glCanvas = document.getElementById("out");
/** Número de pantalla de esta salida (?screen=N); la de Android/Presentation es la 1. */
const SCREEN = Math.max(1, +new URLSearchParams(location.search).get("screen") || 1);
if (SCREEN > 1) document.title = `LumaMap · Pantalla ${SCREEN}`;
const ov = document.getElementById("ov");
const octx = ov.getContext("2d");
const hud = document.getElementById("hud");

let project = null;
let st = { playing: true, master: 1, blackout: false, pattern: null, guides: false, sel: null, point: -1, levels: null, muted: true };
let timeOffset = 0;      // tiempo del editor - tiempo local (s)
let frozenTime = 0;      // tiempo del editor cuando está en pausa
let levelsAt = 0;        // cuándo llegaron los últimos niveles de audio
let lastDraw = 0, ovk = 1; // último fotograma dibujado · escala de la capa de guías

/** Extrapola el ritmo entre mensajes (llegan ~30 veces/s) para que el compás no salte. */
function liveLevels(now) {
  const L = st.levels;
  if (!L) return null;
  const age = now - levelsAt, P = 60000 / (L.bpm || 120);
  const phase = Math.min(1, (L.phase || 0) + age / P);
  return { ...L, beat: (L.beat || 0) * Math.exp(-age / 140), phase, pos: (L.count || 0) - 1 + (1 - (1 - phase) ** 3) };
}
let tr = null;           // transición {fromId, start, dur}

if (!webgl2Supported()) {
  hud.innerHTML = "WebGL2 no disponible en esta pantalla.";
  throw new Error("WebGL2");
}
const renderer = new Renderer(glCanvas);
// La GPU se reinició (controlador, memoria, cambio de pantalla): la salida se recarga sola
// en un momento y vuelve a pedir el proyecto al editor, en vez de quedarse en negro.
// Cada caída sube la protección (shaders a menos resolución); si se cae en bucle, no recarga sin fin.
glCanvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  const r = recordLoss("salida: contexto WebGL perdido");
  if (r.loop) {
    hud.innerHTML = "La tarjeta gráfica se reinició varias veces seguidas. Mira el aviso en el editor (no se recarga sola para no caer en bucle)."; hud.style.display = "block";
    // Cuando en el editor eligen «Seguir con la protección» (borra las caídas), esta salida vuelve sola.
    addEventListener("storage", (ev) => { if (ev.key === "lumamap:gpuguard" && readGuard().losses.length < LOOP_LOSSES) location.reload(); });
    return;
  }
  setTimeout(() => location.reload(), 400);
});
const QS = new URLSearchParams(location.search);
/**
 * Motor compartido: si esta ventana la abrió el editor (mismo proceso), se
 * dibuja con las fuentes del editor (videos, cámaras, dibujos y textos ya
 * decodificados) y con su reloj. Así cada video se decodifica una sola vez
 * aunque haya varias salidas y todas las pantallas van exactamente a la par.
 * Sin editor accesible (Android, otra pestaña) se usa el canal Link.
 */
const host = (() => { if (QS.has("solo")) return null; try { return window.opener && window.opener.__lumaHost || null; } catch { return null; } })();
const pool = host ? null : new MediaPool();
const comp = new Compositor(renderer, pool, host ? host.comp : null);
if (host) {
  host.attach(SCREEN, window);
  addEventListener("pagehide", () => { try { host.detach(SCREEN, window); } catch {} });
}
window.__lumaOut = { comp, renderer, shared: !!host };   // depuración y pruebas

/** El editor se cerró o recargó: esta salida pasa a funcionar por su cuenta. */
function hostLost() {
  QS.set("solo", "1");
  location.replace(location.pathname + "?" + QS.toString());
}

const link = new Link("output", async (m) => {
  if (host) return;   // con motor compartido el estado se lee directamente del editor
  if (m.t === "project") {
    const prevScene = project?.sceneId;
    project = normalizeProject(m.project);
    if (prevScene && prevScene !== project.sceneId && m.tr) tr = { fromId: m.tr.fromId, start: performance.now() - (m.tr.elapsed || 0), dur: m.tr.dur, mode: m.tr.mode };
    for (const id of usedMediaIds(project)) pool.ensure(id);
    for (const id of [...pool.items.keys()]) if (!project.media.some(md => md.id === id)) pool.remove(id);
    hud.querySelector("small").textContent = hudText();
    resize();
  } else if (m.t === "geom") {
    // Arrastrando en el editor: solo cambian los puntos de una superficie (sin rehacer el proyecto).
    const s = project?.surfaces.find(x => x.id === m.id);
    if (s && Array.isArray(m.points) && m.points.length === s.points.length) m.points.forEach((q, i) => { s.points[i].x = q.x; s.points[i].y = q.y; });
  } else if (m.t === "state") {
    const wasPlaying = st.playing;
    st = { ...st, ...m.state };
    levelsAt = performance.now();
    if (typeof m.time === "number") { timeOffset = m.time - performance.now() / 1000; frozenTime = m.time; }
    if (m.tr) tr = { fromId: m.tr.fromId, start: performance.now() - m.tr.elapsed, dur: m.tr.dur, mode: m.tr.mode };
    if (st.playing !== wasPlaying) pool.setPlaying(st.playing);
  } else if (m.t === "media") {
    pool.remove(m.id);
    pool.ensure(m.id);
  } else if (m.t === "vsync") {
    for (const it of m.items) {
      const rt = pool.get(it.id);
      if (!rt || rt.kind !== "video") continue;
      const d = Math.abs(rt.el.currentTime - it.time);
      if (d > 0.25 && d < (rt.el.duration || 1e9) - 0.25) { try { rt.el.currentTime = it.time; } catch {} }
    }
  } else if (m.t === "restart") {
    pool.restart();
  } else if (m.t === "restartMedia") {
    const rt = pool.items.get(m.id);
    if (rt?.el && rt.kind === "video") { try { rt.el.currentTime = 0; } catch {} }
  }
});
if (!host) { link.send({ t: "hello" }); pool.setPlaying(true); }

function outCfg() { return project?.settings?.output || {}; }
function hudText() {
  const g = grid();
  return `${SCREEN > 1 ? "Pantalla " + SCREEN + " · " : ""}${g ? `Mosaico ${g.cols}×${g.rows} (P1…P${g.cols * g.rows}) · ` : ""}${project.name} · ${project.width}×${project.height}`;
}
/** Mosaico (solo la salida 1): varias pantallas en casillas, para un video wall controller. */
function grid() { return SCREEN === 1 ? mosaicGrid(outCfg().mosaic) : null; }
function resize() {
  const g = grid();
  const W = (project?.width || 1920) * (g?.cols || 1), H = (project?.height || 1080) * (g?.rows || 1);
  const k = renderer.fitScale(W, H, outCfg().renderScale || 1); // escala de render (calidad / rendimiento)
  renderer.resize(W * k, H * k);
  ovk = Math.min(1, 2048 / Math.max(W, H));            // guías y patrones no necesitan 8K
  const ow = Math.round(W * ovk), oh = Math.round(H * ovk);
  if (ov.width !== ow || ov.height !== oh) { ov.width = ow; ov.height = oh; }
}
resize();

/* ---------------- HUD y pantalla completa ---------------- */
let hudTimer = 0;
function showHud() {
  hud.classList.remove("hide");
  document.body.style.cursor = "default";
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => { hud.classList.add("hide"); document.body.style.cursor = "none"; }, 3500);
}
const isNative = new URLSearchParams(location.search).has("native");
if (isNative) hud.classList.add("hide"); else showHud();
addEventListener("pointermove", () => { if (!isNative) showHud(); });
function toggleFs() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
document.getElementById("fs").onclick = toggleFs;
addEventListener("dblclick", toggleFs);
addEventListener("keydown", (e) => { if (e.key === "f" || e.key === "F") toggleFs(); });

/* ---------------- Bucle de render ---------------- */
function tick() {
  requestAnimationFrame(tick);
  let hostFrame = null;
  if (host) {
    try { hostFrame = host.frame(SCREEN); } catch { hostLost(); return; }
    if (!hostFrame) { hostLost(); return; }
    if (project !== hostFrame.project) {
      project = hostFrame.project;
      hud.querySelector("small").textContent = hudText();
    }
    st = hostFrame.state;
  }
  if (!project) return;
  const now = performance.now();
  // Con el canal Link llegan las modulaciones del motor de parámetros (audio, tracking…).
  const RP = hostFrame ? { project, master: st.master } : applyModList(project, st.master, st.mods);
  const oc = outCfg();
  // Límite de fotogramas por segundo (como el «frame rate» de la composición).
  if (oc.fps && oc.fps < 120 && now - lastDraw < 1000 / oc.fps - 2) return;
  lastDraw = now;
  resize();
  const time = hostFrame ? hostFrame.time : st.playing ? now / 1000 + timeOffset : frozenTime;
  // Control de esta pantalla: encendida, brillo, estrobo y efecto propio.
  const scOf = (n) => RP.project.settings.screens?.[n] || defaultScreen();
  const offOf = (c) => c.strobe > 0 && Math.floor(now / 1000 * c.strobe * 2) % 2 === 1;
  const sc = scOf(SCREEN), g = grid();
  // (en mosaico, el efecto de color de cada pantalla no se puede: es un filtro de toda la ventana)
  applyOutputCSS([glCanvas], oc, g ? "" : screenFilter(sc.fx, now / 1000));
  applyOutputCSS([ov], oc);
  const W = project.width, H = project.height;
  if (tr && now - tr.start > tr.dur) tr = null;
  const layers = hostFrame ? hostFrame.layers : sceneLayers(RP.project, tr, now), levels = hostFrame ? hostFrame.levels : liveLevels(now);
  // Casillas: una sola (toda la ventana) o una por pantalla del mosaico (P1, P2… en orden de lectura).
  const cw = renderer.canvas.width, chh = renderer.canvas.height;
  const tiles = g ? mosaicTiles(g, cw, chh) : [{ screen: SCREEN, x: 0, y: 0, w: cw, h: chh }];
  const gl = renderer.gl;
  if (g) { renderer.begin([0, 0, 0, 1]); gl.enable(gl.SCISSOR_TEST); }
  tiles.forEach((t, i) => {
    const c = scOf(t.screen), k = Math.min(t.w / W, t.h / H);
    if (g) gl.scissor(t.x, chh - t.y - t.h, t.w, t.h);
    comp.frame(RP.project, {
      layers, time, levels, view: { sx: k, sy: k, tx: t.x + (t.w - W * k) / 2, ty: t.y + (t.h - H * k) / 2 },
      master: RP.master * (c.master ?? 1), blackout: st.blackout || !!st.pattern || !c.on || offOf(c), clear: [0, 0, 0, 1], live: st.live || null, screen: t.screen, sameFrame: i > 0,
    });
  });
  if (g) gl.disable(gl.SCISSOR_TEST);
  // Guías, patrones y bordes suaves: en cada casilla (en unidades de la composición).
  const cols = g?.cols || 1, rows = g?.rows || 1;
  octx.setTransform(1, 0, 0, 1, 0, 0);
  octx.clearRect(0, 0, ov.width, ov.height);
  for (const t of g ? mosaicTiles(g, W * cols, H * rows) : [{ screen: SCREEN, x: 0, y: 0 }]) {
    const c = scOf(t.screen);
    octx.setTransform(ovk, 0, 0, ovk, t.x * ovk, t.y * ovk);
    if (st.pattern) drawPattern(octx, st.pattern, W, H);
    if (g && st.pattern) drawTileLabel(octx, t.screen, W, H);
    if (st.guides) drawGuides(octx, project, { sx: 1, sy: 1, tx: 0, ty: 0 }, { selectedId: st.sel, pointIdx: st.point, scale: W / 1280, screen: t.screen });
    // Bordes suaves: los generales de la salida y los propios de esta pantalla (proyectores unidos).
    drawSoftEdge(octx, c.edge ? { ...oc.softEdge, left: Math.max(oc.softEdge?.left || 0, c.edge.left || 0), right: Math.max(oc.softEdge?.right || 0, c.edge.right || 0) } : oc.softEdge, 0, 0, W, H);
  }
  if (pool) {
    const looks = sceneLayers(project, null, now).flatMap(l => Object.values(l.scene.looks));
    pool.applyLookAudio(looks, st.muted);
    pool.transport(looks, Math.min(0.1, (now - (lastTick || now)) / 1000) * (project.settings?.speed ?? 1), project.settings?.bpm || 120, st.playing);
  }
  lastTick = now;
}
let lastTick = 0;
/** «P2» grande en el centro de la casilla (con un patrón puesto): para saber qué monitor es cuál. */
function drawTileLabel(c, n, W, H) {
  const sz = Math.round(Math.min(W, H) * 0.28);
  c.save();
  c.font = `900 ${sz}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  c.lineWidth = sz / 10; c.strokeStyle = "#000"; c.fillStyle = "#ffd400";
  c.strokeText("P" + n, W / 2, H / 2); c.fillText("P" + n, W / 2, H / 2);
  c.restore();
}
tick();
