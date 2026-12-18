// web/js/editor.js
// Editor táctil de LumaMap: estado, gestos sobre el escenario, proyección,
// archivos, audio, MIDI y bucle de render. Los paneles están en panels.js.
import { applyTheme } from "./theme.js";
applyTheme();
import * as M from "./model.js";
import * as Obj3D from "./objects3d.js";
import * as Store from "./store.js";
import { TrackEngine } from "./tracks.js";
import * as Vis from "./visuals.js";
import { encodeHapFrame, hapSize, encodeWav } from "./hap.js";
import { History } from "./history.js";
import { Renderer, webgl2Supported } from "./renderer.js";
import { Compositor, sceneLayers, deckB } from "./compose.js";
import { MediaPool, createRuntime, kindOf, getCamera, stopCamera, cameraIfReady, watchCameras, cameraName } from "./sources.js";
import { drawable, hapInfo } from "./happlay.js";
import { motionSensor } from "./body.js";
import { AudioEngine } from "./audio.js";
import { Link, nativeBridge } from "./link.js";
import { drawGuides, drawPattern, applyOutputCSS, drawSoftEdge, ROT_OFF } from "./overlay.js";
import { roundPt, newStrokeId, hitStroke } from "./drawing.js";
import { icon } from "./icons.js";
import { renderLayerbar, paint as paintLayerbar } from "./layerbar.js";
import { h, btn, toast, notice, closeNotice, dialog, closeDialog, prompt, confirmDlg, tiles, hint, setDropTarget, slider } from "./ui.js";
import { PANELS, TABS, showHelp } from "./panels.js";
import { buildCommands, keymap, keyOf, openPalette, openContextMenu, closeContextMenu } from "./commands.js";
import {
  pointInPolygon, surfaceOutline, centroid, transformPoints, screenToUV, uvToScreen,
  simplify, bbox, gridCornerIdx, surfaceCorners, gridFromCorners, resampleGrid, surfaceAspect, edgeHandles, dragEdge, rotateHandle,
} from "./math.js";
import { detectFromImageFile } from "./automap.js";
import { MidiDriver } from "./midi.js";
import { renderCtlstrip, paintCtlstrip, loadMpkMap, autoMapMpk } from "./ctlstrip.js";
import { GamepadHub, basicPadMap, padControlName } from "./gamepad.js";
import { openGifSearch } from "./panels-gif.js";
import { openHologram } from "./panels-hologram.js";
import { openCreate3D } from "./panels-create3d.js";
import { exportOBJ } from "./render3d.js";
import { warmThumbs } from "./thumbs.js";
import { startPhoneCams } from "./phonecam.js";
import { createVJ, VJ_STYLES } from "./autovj.js";
import { spectrum256 } from "./isf.js";
import { startDeviceNotices, cameraPlugged } from "./phoneusb-ui.js";
import { openMediaLibrary } from "./panels-library.js";
import { openDeck } from "./panels-deck.js";
import { openNodes } from "./panels-nodes.js";
import { openNetworkEditor, closeNetworkEditor, networkEditorOpen, handleNetKey } from "./panels-network.js";
import { openStudio, closeStudio, studioOpen, registerShaderParams } from "./studio.js";
import { registerNetParams } from "./td/params-net.js";
import { panelState } from "./mypanel.js";
import { loadPlugins, getShader, installPlugin } from "./plugins.js";
import { createLfoClock, newLfo, LFO_SHAPES, LFO_BEATS, SOUND_SHAPES, isSoundShape } from "./lfo.js";
import { quantizeAt, nextCol, cleanClip } from "./deck.js";
import { setupQueue, maybeQueue, canConvert, resumePending, cancelJob, IMAGE_CONVERT } from "./convqueue.js";
import { ParamEngine, describe, applyModList, registerParams } from "./params.js";
import { DmxEngine } from "./dmx.js";
import { ShowEngine, parseTc, fmtTc } from "./show.js";
import { ensure3d, handle3dKey, closeWorkspace } from "./panels-3d.js";
import { TrackingManager } from "./tracking.js";
import { runAction } from "./rules.js";
import { whatNow, aiOf, downloadModel, useSong } from "./panels-assistant.js";
import { LIGHT_FX, prepareFx } from "./lightfx.js";
import { InteractiveFX } from "./interactive.js";
import { analyzeProject } from "./ai/analyzer.js";
import { TimerEngine } from "./timers.js";
import { buildProjectContext } from "./ai/context.js";
import { Remote } from "./remote.js";
import { startNetOut, netOutAvailable } from "./netout.js";
import { startSpout, spoutStatus } from "./spout.js";
import { planShow, frameAt, videoTimeAt, OfflineAnalyser, pickVideoCodec, pickAudioCodec, bitrateFor } from "./exportshow.js";
import { Mp4Muxer, MemorySink } from "./mp4mux.js";
import { openNews, maybeShowNews } from "./whatsnew.js";
import { recordLoss, readGuard, resetGuard, Watchdog, GUARD_CAPS } from "./gpuguard.js";
import * as Updater from "./updater.js";

const $ = (s) => document.querySelector(s);
const native = nativeBridge();
const DPR = () => Math.min(window.devicePixelRatio || 1, 2);

/* ======================================================================
   Estado
   ====================================================================== */
const S = {
  project: M.createProject(),
  sel: null,            // id de superficie seleccionada
  group: [],            // otras superficies seleccionadas a la vez (Ctrl+clic, recuadro, Ctrl+A)
  point: -1,            // índice del punto seleccionado (empujar con flechas)
  mode: "edit",         // edit | draw | shape | mask | preview
  shapeKind: "trace",   // trace | points
  draft: [],            // puntos del polígono en creación (px de proyecto)
  tab: null,            // panel abierto
  view: { zoom: 1, panX: 0, panY: 0 },
  playing: true,
  clock: 0,             // segundos de animación (avanza solo en reproducción)
  liveFade: 2,          // duración del fundido del mezclador en vivo (s)
  autoMix: 0, autoMixCount: 0,
  master: 1, blackout: false, pattern: null, guides: false, muted: false,
  tr: null,             // transición de escena {fromId, start, dur}
  sceneStart: 0,        // reloj en que empezó la escena actual (auto-avance)
  draw: { tool: "neon", color: "#00e5ff", width: 0.012, glow: 0.7, anim: "none", fill: false },
  live: null,           // trazo en curso
  linkCorners: true,    // arrastrar juntas las esquinas que coinciden
  fine: false,          // empuje fino
  projecting: false,    // salida a pantalla completa en este mismo dispositivo
  output: null,         // null | "window" | "native"
  outWin: null,
  extDisplays: 0,
  levels: { bass: 0, mid: 0, high: 0, level: 0, beat: 0 },
  ref: { url: null, opacity: 0.5, camera: false },
  dirty: true, saveDue: 0, lastState: 0, lastSync: 0, lastCount: 0, beatsInScene: 0,
  pro: (() => { try { return localStorage.getItem("lumamap:pro") === "1"; } catch { return false; } })(),
  ...(() => { try { const p = JSON.parse(localStorage.getItem("lumamap:preview") || "{}"); return { previewScale: p.scale || 1, previewFps: p.fps || 0 }; } catch { return { previewScale: 1, previewFps: 0 }; } })(),
};

const history = new History();
let renderer, pool, comp, link, audio, params, midi, dmx, show, pads;
// Plugins (incluidos y del usuario): sus efectos y animaciones entran en las bibliotecas antes del primer panel.
try { loadPlugins(); } catch (e) { console.warn("plugins", e); }
const app = { S, M, history }; // API para los paneles
let KEYS = new Map();

/* ======================================================================
   Utilidades del proyecto
   ====================================================================== */
const scene = () => M.currentScene(S.project);
/** Superficie por id; también las caras de los objetos 3D (superficies virtuales). */
const surf = (id = S.sel) => (id && (S.project.surfaces.find(s => s.id === id) || S.project.stage3d?.faces.find(f => f.id === id))) || null;
const lookSel = () => (S.sel ? M.lookOf(scene(), S.sel) : null);
app.scene = scene; app.surf = surf; app.lookSel = lookSel;

function changed({ panel = false, geom = null } = {}) {
  // Arrastrando una superficie solo cambia su geometría: a la salida van sus puntos (ligero) y
  // no el proyecto entero en cada movimiento del ratón (eso daba tirones en el proyector).
  // (varias superficies a la vez al mover un grupo: se juntan hasta el próximo fotograma)
  if (geom) { S.geomDirty ||= new Set(); for (const g of [].concat(geom)) S.geomDirty.add(g); } else S.dirty = true;
  S.saveDue = performance.now() + 1200;
  if (panel) renderPanel();
  if (!geom) updateChrome();
}
let commitTimer = 0;
function commit() {
  clearTimeout(commitTimer);
  history.commit(S.project);
  updateChrome();
}
function commitSoon() { clearTimeout(commitTimer); commitTimer = setTimeout(commit, 350); }
app.changed = changed; app.commit = commit; app.commitSoon = commitSoon;
/** Cambio en vivo desde un control: actualiza y registra en el historial al soltar. */
app.edit = (fn) => { fn(); changed(); commitSoon(); };



function setProject(p, { keepHistory = false } = {}) {
  S.project = M.normalizeProject(p);
  S.sel = S.project.surfaces.at(-1)?.id || null; S.group = [];
  S.point = -1; S.tr = null; S.sceneStart = S.clock;
  setMode("edit");
  if (!keepHistory) history.reset(S.project);
  for (const id of M.usedMediaIds(S.project)) pool.ensure(id);
  for (const id of [...pool.items.keys()]) if (!S.project.media.some(m => m.id === id)) pool.remove(id);
  resumePending();   // conversiones que quedaron a medias
  renderer.meshCache.clear();
  fitView();
  changed({ panel: true });
  // Tiempos de pantallas: se paran los del proyecto anterior; arrancan solos si este lo pide.
  if (app.timers) { app.timers.stop(); const tm = S.project.settings.timers; if (tm.autoStart && tm.steps.length) app.timers.start(); }
  // Tracking: se para el del proyecto anterior; se arranca solo si este lo pide.
  if (app.tracking) { app.tracking.stop(); const tc = S.project.settings.tracking; if (tc.autoStart) app.tracking.ensure(tc.camId || "default"); }
  const st3 = S.project.stage3d;
  if (st3.objects.length || st3.projectors.length) ensure3d(app).catch(e => console.warn("3D", e));
  else if (app.stage3d) { closeWorkspace(app); }
}
app.setProject = setProject;
app.templates = M.TEMPLATES;   // pruebas

/** Añade una superficie; si se está editando una pantalla (P1, P2…), sale solo por esa. */
const A_late = [];   // acciones que se registran cuando ya existe «A»
function addSurf(P, s, source) {
  if (S.viewScreen && !s.screen) s.screen = S.viewScreen;
  return M.addSurface(P, s, source);
}
/** ¿Se ve esta superficie en la pantalla que se edita? (0 = todas; las de «Todas» salen en cualquiera) */
const onViewScreen = (s) => !S.viewScreen || !s.screen || s.screen === S.viewScreen;
app.onViewScreen = onViewScreen;

function select(id, { point = -1, keepGroup = false } = {}) {
  const was = S.group.length;
  if (!keepGroup) S.group = [];
  if (S.sel !== id) { S.sel = id; S.point = point; renderPanel(); }
  else if (was !== S.group.length) renderPanel();
  else S.point = point;
  updateChrome();
}
app.select = select;
/** Todas las superficies seleccionadas (la principal primero). */
function selIds() {
  if (!S.sel || !surf()) return [];
  // Solo las que se ven en la pantalla que se edita (al cambiar de P1 a P2 no se mueven a ciegas).
  return [S.sel, ...S.group.filter(i => { const x = i !== S.sel && surf(i); return x && !x.hidden && onViewScreen(x); })];
}
app.selIds = selIds;
/** Selección de varias: el resto de seleccionadas sin la principal. */
function setSelection(ids) {
  ids = [...new Set(ids)].filter(i => S.project.surfaces.some(x => x.id === i));
  const main = ids.includes(S.sel) ? S.sel : ids.at(-1) || null;
  const before = S.group.length;
  select(main, { keepGroup: true });
  S.group = ids.filter(i => i !== main);
  if (S.group.length !== before) renderPanel();   // («va a las N seleccionadas» al día)
  updateChrome();
}
app.setSelection = setSelection;
/** Ctrl/Mayús + clic: añade o quita una superficie de la selección. */
function toggleInSelection(id) {
  const ids = selIds();
  setSelection(ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id]);
  if (ids.includes(id) && S.sel === null) select(null);
}
A_late.push(() => {
  A.selectAll = () => {
    const ids = S.project.surfaces.filter(x => !x.hidden && !x.face3d && onViewScreen(x)).map(x => x.id);
    if (!ids.length) return;
    setSelection(ids);
    toast(`${ids.length} superficies seleccionadas · arrastra una para moverlas todas`);
  };
  A.selectOnly = (id) => select(id);
});

/* ======================================================================
   Acciones
   ====================================================================== */
const A = {};
app.actions = A;
for (const f of A_late) f();

/* ----------------------------------------------------------------------
   Motor de parámetros: cambios que llegan de MIDI, OSC, DMX, teclado…
   ---------------------------------------------------------------------- */
const touchedIds = new Set();
let syncTimer = 0;
/** Un controlador externo cambió un parámetro: guardar, deshacer y reflejarlo en la pantalla. */
app.paramTouched = (id) => {
  S.dirty = true;
  S.saveDue = performance.now() + 1200;
  commitSoon();
  touchedIds.add(id);
  if (!syncTimer) syncTimer = setTimeout(syncParamsToUI, 80);
};
function syncParamsToUI() {
  syncTimer = 0;
  for (const id of touchedIds) {
    const d = describe(app, id);
    if (!d) continue;
    for (const el of document.querySelectorAll(`[data-param="${CSS.escape(id)}"]`)) el._sync?.(d.get());
  }
  touchedIds.clear();
  updateChrome();
}
app.paramMappingsChanged = () => {
  changed(); commitSoon();
  if (S.tab === "control" || S.tab === "live") renderPanel(); else markMappedControls();
};
/** Marca en el panel los controles que tienen un control físico asignado. */
function markMappedControls() {
  const maps = S.project.settings.control.mappings.filter(m => m.enabled !== false);
  for (const el of document.querySelectorAll("#panelBody [data-param]")) {
    const id = el.dataset.param, selId = S.sel && id.startsWith("surf/" + S.sel + "/") ? "surf/sel/" + id.slice(6 + S.sel.length) : null;
    const ms = maps.filter(m => m.target === id || m.target === selId);
    el.classList.toggle("mapped", ms.length > 0);
    el.title = ms.length ? "Controlado por: " + ms.map(mappingLabel).join(", ") + " · clic derecho para cambiarlo" : "Clic derecho: aprender MIDI / OSC / DMX / tecla";
  }
}
function mappingLabel(m) {
  if (m.src === "gamepad") return `${m.device && m.device !== "*" ? m.device : "Cualquier mando"} · ${padControlName(m.key, pads?.kindOf(m.device))}`;
  const src = { midi: "MIDI", osc: "OSC", dmx: "DMX", key: "Tecla", audio: "Audio", tracking: "Tracking" }[m.src] || m.src;
  return `${src} ${m.device && m.device !== "*" ? m.device + " " : ""}${m.key}`;
}
app.mappingLabel = mappingLabel;

/** Aprender: espera a que se mueva un control físico y lo asigna al parámetro. */
A.learn = async (id) => {
  const d = describe(app, id);
  if (!d) return;
  // MIDI arranca en segundo plano: el diálogo sale al momento aunque el sistema tarde en dar acceso
  // (o no lo dé nunca); en cuanto llega, un knob/fader también vale para aprender.
  if (midi.supported && !midi.active) A.midi({ quiet: true }).catch(() => {});
  const content = h("div", { class: "learn" },
    h("div", { class: "learn-pulse" }),
    h("p", {}, "Pulsa ahora el botón que quieras usar: una tecla, un botón o stick del mando (Xbox, PlayStation…), o mueve un knob/fader MIDI. También vale OSC o DMX."),
    h("p", { class: "hint" }, "Cada dispositivo es distinto: el botón A del Mando 1 y el del Mando 2 pueden hacer cosas diferentes."),
    h("p", { class: "hint" }, `Destino: ${d.name}`));
  const waiting = params.learn(id);
  const dlg = dialog({ title: "Aprender control", content, buttons: [{ label: "Cancelar", value: null }] });
  const m = await Promise.race([waiting, dlg]);
  if (m && m.id) { closeDialog(); toast(`Asignado: ${mappingLabel(m)} → ${d.name}`); }
  else params.cancelLearn();
};
/** Menú de un control: aprender, ver y quitar sus asignaciones. */
/* ---- «Animar al ritmo» (LFO al tempo) ---- */
const lfoClock = createLfoClock();
app.lfoBeat = () => lfoClock.beat;
app.lfoValues = () => lfoClock.values;
function lfoEditor(d) {
  const box = h("div", { class: "lfoed" });
  const lfos = () => S.project.settings.lfos;
  const save = () => { changed(); commitSoon(); };
  const chips = (opts, val, set) => h("div", { class: "chips" }, ...opts.map(([v, label]) => h("button", { class: `chip ${val === v ? "on" : ""}`, onclick: () => { set(v); save(); draw(); } }, label)));
  const draw = () => {
    const l = lfos().find(x => x.param === d.id);
    if (!l) {
      box.replaceChildren(btn({ label: "〰 Animar al ritmo", kind: "block", title: "Sube y baja solo con el tempo (como un LFO)", onClick: () => { lfos().push(newLfo(d.id)); save(); draw(); } }));
      return;
    }
    const pct = (v) => Math.round(v * 100) + "%";
    const sound = isSoundShape(l.shape);
    box.replaceChildren(
      h("div", { class: "lbl" }, "〰 Animar al ritmo"),
      chips(LFO_SHAPES, l.shape, (v) => { l.shape = v; }),
      h("div", { class: "lbl" }, "…o que siga el sonido (micrófono o música)"),
      chips(SOUND_SHAPES, l.shape, (v) => { l.shape = v; if (!audio.active) A.toggleMic(); }),
      sound ? slider({ label: "Sensibilidad", min: 0.25, max: 4, step: 0.05, value: l.gain || 1, def: 1, fmt: (v) => v.toFixed(2) + "×", onInput: (v) => { l.gain = v; save(); } })
        : h("div", {}, h("div", { class: "lbl" }, "Un ciclo cada (golpes)"), chips(LFO_BEATS, l.beats, (v) => { l.beats = v; })),
      slider({ label: "Suavizado (sin saltos)", min: 0, max: 1, step: 0.01, value: l.smooth || 0, def: 0, fmt: (v) => v ? Math.round(v * 600) + " ms" : "no", onInput: (v) => { l.smooth = v; save(); } }),
      d.kind === "float" ? slider({ label: "Desde", min: 0, max: 1, step: 0.01, value: l.lo, def: 0, fmt: pct, onInput: (v) => { l.lo = v; save(); } }) : null,
      d.kind === "float" ? slider({ label: "Hasta", min: 0, max: 1, step: 0.01, value: l.hi, def: 1, fmt: pct, onInput: (v) => { l.hi = v; save(); } }) : null,
      h("div", { class: "row" },
        btn({ label: l.on ? "⏸ Pausar" : "▶ Seguir", onClick: () => { l.on = !l.on; save(); draw(); } }),
        btn({ label: "Quitar", kind: "danger", onClick: () => { S.project.settings.lfos = lfos().filter(x => x !== l); save(); draw(); } })));
  };
  draw();
  return box;
}
async function paramMenu(id) {
  const d = describe(app, id);
  if (!d) return;
  const selId = S.sel && id.startsWith("surf/" + S.sel + "/") ? "surf/sel/" + id.slice(6 + S.sel.length) : null;
  const C = S.project.settings.control;
  const maps = C.mappings.filter(m => m.target === id || m.target === selId);
  const list = h("div", { class: "list" });
  for (const m of maps) list.append(h("div", { class: "item" }, h("span", {}, mappingLabel(m), h("small", {}, ` · ${m.mode}${m.bank ? " · banco " + m.bank : ""}`)),
    btn({ ic: "trash", kind: "icon", title: "Quitar", onClick: () => { C.mappings.splice(C.mappings.indexOf(m), 1); params.dropMods(m.id); app.paramMappingsChanged(); closeDialog(); } })));
  const r = await dialog({ title: d.name, content: h("div", {}, maps.length ? list : hint("Sin control físico asignado."), d.kind !== "trigger" ? lfoEditor(d) : null),
    buttons: [{ label: "Panel Control", value: "panel" }, { label: "Aprender…", kind: "primary", value: "learn" }] });
  if (r === "learn") A.learn(id);
  if (r === "panel") { setPro(true); openTab("control"); }
}
document.addEventListener("contextmenu", (e) => {
  const el = e.target.closest?.("[data-param]");
  if (!el) return;
  e.preventDefault(); e.stopPropagation();
  paramMenu(el.dataset.param);
}, true);

/**
 * Deshacer/rehacer cambia lo que hiciste, no el estado de los archivos: un video que ya terminó de
 * convertirse sigue listo (si no, volvería a «Convirtiendo…» para siempre).
 */
function restoreProject(p) {
  const ready = new Map(S.project.media.filter(m => !m.pending).map(m => [m.id, m]));
  const next = M.normalizeProject(p);
  for (const m of next.media) if (m.pending && ready.has(m.id)) { Object.assign(m, ready.get(m.id)); delete m.pending; }
  S.project = next;
}
A.undo = () => {
  const p = history.undo();
  if (p) { restoreProject(p); fixSelection(); changed({ panel: true }); toast("Deshecho"); }
};
A.redo = () => {
  const p = history.redo();
  if (p) { restoreProject(p); fixSelection(); changed({ panel: true }); toast("Rehecho"); }
};
function fixSelection() {
  if (S.sel && !surf()) S.sel = null;
  S.group = S.group.filter(id => S.project.surfaces.some(x => x.id === id));
  const s = surf();
  if (!s || S.point >= s.points.length) S.point = -1;
}

A.togglePlay = () => {
  S.playing = !S.playing;
  pool.setPlaying(S.playing);
  sendState(true);
  updateChrome();
};
A.restart = () => { pool.restart(); S.clock = 0; S.sceneStart = 0; link.send({ t: "restart" }); };
/** Un video concreto desde el principio (reglas interactivas: «al entrar alguien, empieza el video»). */
A.restartMedia = (id) => {
  const rt = pool.items.get(id);
  if (rt?.el && rt.kind === "video") { rt.tp = null; try { rt.el.currentTime = 0; } catch {} if (S.playing) rt.el.play().catch(() => {}); }
  else pool.ensure(id);
  link.send({ t: "restartMedia", id });
};

/** Centro del encuadre visible en coordenadas de proyecto. */
function viewCenter() {
  const v = currentView(), st = $("#stage").getBoundingClientRect(), d = DPR();
  const x = (st.width * d / 2 - v.tx) / v.sx, y = (st.height * d / 2 - v.ty) / v.sy;
  const P = S.project;
  return { x: Math.max(0, Math.min(P.width, x)), y: Math.max(0, Math.min(P.height, y)) };
}

A.addShape = (kind, { big = false } = {}) => {
  const c = viewCenter(), r = S.project.height * (big ? 0.4 : 0.22);
  const s = M.SHAPES[kind].make(c.x, c.y, r);
  s.name = uniqueName(s.name);
  addSurf(S.project, s, { type: "gen", gen: "calib" });
  select(s.id);
  changed({ panel: true }); commit();
  toast(`${s.name} añadido · arrastra sus puntos`);
};

/** Escala los puntos (desde una copia) alrededor de c; las líneas cambian de largo, no de grosor. */
function scaleInto(s, start, c, k) {
  transformPoints(start, c, k, 0).forEach((q, i) => { s.points[i].x = q.x; s.points[i].y = q.y; });
  if (s.lineW) { const [a, b] = M.lineEnds(s); M.rebuildLine(s, a, b); }
}
/** Marco, ventana, marco neón o línea, listos para poner en la pared. */
A.addFrame = (kind) => {
  const F = M.FRAMES[kind]; if (!F) return;
  const c = viewCenter(), r = S.project.height * 0.22;
  const s = F.make(c.x, c.y, r);
  s.name = uniqueName(s.name);
  addSurf(S.project, s, F.source());
  if (F.fx) Object.assign(lookOfId(s.id).fx, F.fx);
  select(s.id);
  changed({ panel: true }); commit();
  toast(s.lineW ? `${s.name} añadida · arrastra sus extremos; grosor en los ajustes` : `${s.name} añadido · lleva sus esquinas a las de la pared`);
};
/** Más grande o más pequeña (k=1.1 / 0.9); con varias elegidas, todas alrededor de su centro común. */
A.scaleBy = (k, { soft = false } = {}) => {
  const list = selIds().map(surf).filter(x => x && !x.locked);
  if (!list.length || !(k > 0)) return;
  const all = list.flatMap(x => x.points), c = list.length > 1 ? centroid(all) : centroid(list[0].points);
  for (const s of list) scaleInto(s, s.points.map(q => ({ ...q })), c, k);
  changed({ geom: list.length === 1 ? list[0] : null }); if (list.length > 1) changed();
  soft ? commitSoon() : commit();
};
/** Gira lo elegido (una o varias, alrededor de su centro común). */
A.rotateSel = (deg) => {
  const list = selIds().map(surf).filter(x => x && !x.locked);
  if (!list.length) return;
  const c = list.length > 1 ? centroid(list.flatMap(x => x.points)) : centroid(list[0].points);
  for (const s of list) transformPoints(s.points.map(q => ({ ...q })), c, 1, deg * Math.PI / 180).forEach((q, i) => { s.points[i].x = q.x; s.points[i].y = q.y; });
  changed(); commit();
};
/** Grosor (px de la salida) y largo de una línea. */
A.setLineWidth = (px, id = S.sel) => { const s = surf(id); if (!s?.lineW || s.locked) return; M.rebuildLine(s, undefined, undefined, Math.max(1, px)); changed({ geom: s }); commitSoon(); };
A.setLineLength = (px, id = S.sel) => {
  const s = surf(id); if (!s?.lineW || s.locked) return;
  const [a, b] = M.lineEnds(s), c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, L = Math.hypot(b.x - a.x, b.y - a.y) || 1, k = Math.max(2, px) / 2 / L;
  M.rebuildLine(s, { x: c.x + (a.x - c.x) * 2 * k, y: c.y + (a.y - c.y) * 2 * k }, { x: c.x + (b.x - c.x) * 2 * k, y: c.y + (b.y - c.y) * 2 * k });
  changed({ geom: s }); commitSoon();
};

/**
 * Cambia la forma de la superficie elegida (círculo, corazón, estrella…) sin perder su contenido:
 * la animación, el video o la foto quedan recortados con la forma nueva, en el mismo sitio y tamaño.
 */
A.setShape = (kind, id = S.sel) => {
  const s = surf(id), sh = M.SHAPES[kind];
  if (!s || !sh || s.face3d) return;
  const o = surfaceOutline(s), xs = o.map(p => p.x), ys = o.map(p => p.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, hh = Math.max(...ys) - y0;
  const cx = x0 + w / 2, cy = y0 + hh / 2;
  let n;
  if (kind === "rect") n = M.createQuad({ corners: M.rectCorners(x0, y0, w, hh) });
  else {
    // La forma entera dentro del recuadro que ocupaba, sin deformarla.
    n = sh.make(0, 0, 1);
    const nx = n.points.map(p => p.x), ny = n.points.map(p => p.y);
    const nw = Math.max(...nx) - Math.min(...nx), nh = Math.max(...ny) - Math.min(...ny), k = Math.min(w / nw, hh / nh);
    const mx = (Math.max(...nx) + Math.min(...nx)) / 2, my = (Math.max(...ny) + Math.min(...ny)) / 2;
    n.points = n.points.map(p => ({ x: cx + (p.x - mx) * k, y: cy + (p.y - my) * k }));
  }
  // El nombre de una forma («Círculo 2») pasa a ser el de la nueva; uno puesto a mano se queda.
  const auto = Object.values(M.SHAPES).some(x => s.name === x.name || s.name.startsWith(x.name + " ")) || /^(Superficie|Malla|Forma)( \d+)?$/.test(s.name);
  Object.assign(s, { type: n.type, cols: n.cols, rows: n.rows, points: n.points });
  if (auto) { s.name = ""; s.name = uniqueName(sh.name); }
  changed({ panel: true }); commit();
  toast(`Forma: ${sh.name}`);
};

A.addMesh = () => {
  const c = viewCenter(), W = S.project.height * 0.6;
  const s = M.createQuad({ name: uniqueName("Malla"), corners: M.rectCorners(c.x - W * 0.66, c.y - W / 2, W * 1.33, W), cols: 4, rows: 3 });
  addSurf(S.project, s, { type: "gen", gen: "calib" });
  select(s.id); changed({ panel: true }); commit();
  toast("Malla añadida · mueve cualquier punto para curvar la imagen");
};

A.startShape = (kind) => {
  S.shapeKind = kind; S.draft = [];
  setMode("shape");
};

/** Objeto 3D listo (cubo, pirámide, casa…): sus caras en un grupo para cambiar los colores de todo a la vez. */
A.addObject3D = (kind, opts = {}) => {
  const before = S.project.surfaces.length;
  const used = new Set((S.project.groups || []).map(g => g.name));
  const base = (Obj3D.OBJECTS_3D[kind] || Obj3D.OBJECTS_3D.cube).name;
  let name = base, i = 2; while (used.has(name)) name = `${base} ${i++}`;
  const { group, surfaces } = Obj3D.addObject3D(S.project, kind, { ...opts, name });
  for (const sf of surfaces) {
    sf.name = S.project.surfaces.slice(0, before).some(x => x.name === sf.name) ? uniqueName(`${sf.name} (${name})`) : sf.name;
    if (S.viewScreen && !sf.screen) sf.screen = S.viewScreen;
  }
  select(surfaces[0].id);
  changed({ panel: true }); commit();
  toast(`«${name}» añadido: cambia sus colores en Ajustes → «Colores de todo el objeto»`);
  return group;
};
/** Paleta y/o estilo para todas las caras de un objeto 3D (o de cualquier grupo). */
A.recolorObject = (gid, patch) => {
  const n = Obj3D.recolorGroup(S.project, gid, patch);
  if (n) { changed({ panel: true }); commit(); }
  return n;
};
A.addTemplate = (key) => {
  const t = M.TEMPLATES[key].build();
  for (const s of t.surfaces) {
    s.name = uniqueName(s.name);
    if (S.viewScreen && !s.screen) s.screen = S.viewScreen;
    S.project.surfaces.push(s);
    for (const other of S.project.scenes) other.looks[s.id] = JSON.parse(JSON.stringify(t.scenes[0].looks[s.id]));
  }
  if (t.surfaces.length) select(t.surfaces.at(-1).id);
  changed({ panel: true }); commit();
  toast(`${M.TEMPLATES[key].name} añadido`);
};

function uniqueName(base) {
  const names = new Set(S.project.surfaces.map(s => s.name));
  if (!names.has(base)) return base;
  let i = 2; while (names.has(`${base} ${i}`)) i++;
  return `${base} ${i}`;
}

A.duplicate = () => {
  const ids = selIds();
  if (ids.length > 1) {
    const made = ids.map(id => M.duplicateSurface(S.project, id, S.project.height * 0.04)).filter(Boolean);
    setSelection(made.map(c => c.id)); changed({ panel: true }); commit(); toast(`${made.length} duplicadas`);
    return;
  }
  const c = M.duplicateSurface(S.project, S.sel, S.project.height * 0.04);
  if (c) { select(c.id); changed({ panel: true }); commit(); toast("Duplicado"); }
};
A.remove = async (id) => {
  if (id === undefined && selIds().length > 1) {
    const ids = selIds().filter(i => !surf(i)?.locked);
    for (const i of ids) { M.removeSurface(S.project, i); renderer.forgetSurface(i); }
    S.group = []; S.sel = S.project.surfaces.at(-1)?.id || null; S.point = -1;
    changed({ panel: true }); commit();
    toast(`${ids.length} superficies eliminadas · Deshacer para recuperarlas`);
    return;
  }
  id ??= S.sel;
  const s = surf(id);
  if (!s) return;
  M.removeSurface(S.project, id);
  renderer.forgetSurface(id);
  if (S.sel === id) { S.sel = S.project.surfaces.at(-1)?.id || null; S.point = -1; }
  changed({ panel: true }); commit();
  toast(`«${s.name}» eliminado · Deshacer para recuperarlo`);
};
A.toggleLock = (id = S.sel) => { const s = surf(id); if (s) { s.locked = !s.locked; changed({ panel: true }); commit(); } };
A.toggleHide = (id = S.sel) => { const s = surf(id); if (s) { s.hidden = !s.hidden; changed({ panel: true }); commit(); } };
A.moveLayer = (id, dir) => {
  const arr = S.project.surfaces, i = arr.findIndex(s => s.id === id);
  if (M.moveItem(arr, i, i + dir)) { changed({ panel: true }); commit(); }
};
A.rename = async (id = S.sel) => {
  const s = surf(id);
  if (!s) return;
  const n = await prompt("Nombre de la superficie", s.name);
  if (n && n.trim()) { s.name = n.trim(); changed({ panel: true }); commit(); }
};

/* ---- geometría ---- */
A.setMesh = (cols, rows) => {
  const s = surf();
  if (!s || s.type !== "quad") return;
  s.points = resampleGrid(s.points, s.cols, s.rows, cols, rows);
  s.cols = cols; s.rows = rows; S.point = -1;
  changed(); commitSoon();
};
A.straighten = () => {
  const s = surf();
  if (!s) return;
  const b = bbox(s.points);
  if (s.type === "quad") s.points = gridFromCorners(M.rectCorners(b.x, b.y, b.w, b.h), s.cols, s.rows);
  changed(); commit(); toast("Rectángulo restaurado");
};
A.flip = (axis) => {
  const s = surf();
  if (!s) return;
  const c = centroid(s.points);
  s.points = s.points.map(p => axis === "h" ? { x: 2 * c.x - p.x, y: p.y } : { x: p.x, y: 2 * c.y - p.y });
  if (s.type === "quad") {
    // Reordena la rejilla para que la imagen se refleje (no solo la forma).
    const out = [];
    for (let r = 0; r < s.rows; r++) for (let col = 0; col < s.cols; col++) {
      const rr = axis === "v" ? s.rows - 1 - r : r, cc = axis === "h" ? s.cols - 1 - col : col;
      out.push(s.points[rr * s.cols + cc]);
    }
    s.points = out;
  }
  changed(); commit();
};
A.rotate90 = () => {
  const s = surf();
  if (!s) return;
  s.points = transformPoints(s.points, centroid(s.points), 1, Math.PI / 2);
  changed(); commit();
};
/** Gira la superficie `deg` grados alrededor de su centro (cualquier ángulo). */
A.rotateBy = (deg) => {
  const s = surf();
  if (!s || s.locked) return;
  s.points = transformPoints(s.points, centroid(s.points), 1, deg * Math.PI / 180);
  changed(); commit();
};
/** Gira solo la imagen dentro de la superficie. */
A.rotateContent = (deg, absolute = false) => {
  const l = lookSel();
  if (!l) return;
  let r = absolute ? deg : (l.fx.rotate || 0) + deg;
  r = ((r + 540) % 360) - 180;
  if (r === -180 && deg > 0) r = 180;
  l.fx.rotate = r;
  changed({ panel: true }); commit();
};
/**
 * Cuadrar: las esquinas torcidas vuelven a un rectángulo recto con el mismo centro y el tamaño medio
 * de sus lados (para empezar a ajustar desde algo limpio, o enderezar tras mover a mano).
 */
A.squareUp = () => {
  const s = surf();
  if (!s || s.locked || s.type !== "quad") return;
  const [tl, tr, br, bl] = surfaceCorners(s).map(([x, y]) => ({ x, y }));
  const w = (Math.hypot(tr.x - tl.x, tr.y - tl.y) + Math.hypot(br.x - bl.x, br.y - bl.y)) / 2;
  const hgt = (Math.hypot(bl.x - tl.x, bl.y - tl.y) + Math.hypot(br.x - tr.x, br.y - tr.y)) / 2;
  const c = { x: (tl.x + tr.x + br.x + bl.x) / 4, y: (tl.y + tr.y + br.y + bl.y) / 4 };
  s.points = gridFromCorners(M.rectCorners(c.x - w / 2, c.y - hgt / 2, w, hgt), s.cols, s.rows);
  changed({ panel: true }); commit(); toast("Cuadrada: esquinas rectas");
};
/** Un toque: la superficie ocupa toda la pantalla de salida y la imagen la llena. */
A.fillFrame = () => {
  const s = surf();
  if (!s) return;
  const W = S.project.width, H = S.project.height;
  if (s.type === "quad") {
    s.points = gridFromCorners(M.rectCorners(0, 0, W, H), s.cols, s.rows);
  } else {
    const b = bbox(s.points);
    s.points = s.points.map(q => ({ x: (q.x - b.x) / b.w * W, y: (q.y - b.y) / b.h * H }));
  }
  changed({ panel: true }); commit(); toast("Pantalla completa");
};

/** Por qué pantalla de salida sale una superficie (0 = todas). */
A.setScreen = (id, n) => {
  const s = S.project.surfaces.find(x => x.id === id);
  if (!s) return;
  s.screen = n || 0;
  changed({ panel: true }); commit();
};
/** Qué pantalla se ve en el editor (0 = todas). */
A.setViewScreen = (n) => {
  S.viewScreen = n || 0;
  S.group = S.group.filter(id => { const x = surf(id); return x && onViewScreen(x); });
  // Lo seleccionado tiene que estar en esa pantalla (si no, el contenido iría a otra).
  const cur = surf();
  if (S.viewScreen && (!cur || !onViewScreen(cur))) {
    const P = S.project, mine = P.surfaces.filter(x => !x.hidden && x.screen === S.viewScreen);
    S.sel = (mine.at(-1) || P.surfaces.filter(x => !x.hidden && onViewScreen(x)).at(-1))?.id || null; S.point = -1;
  }
  changed({ panel: true }); updateChrome();
};
const SPLIT_GENS = ["plasma", "tunnel", "rainbow", "fire", "stars", "clouds", "spiral", "rings", "sweep"];
/**
 * Editar una pantalla (P1, P2…): lo que se ponga después (video, foto, animación, texto…) sale solo
 * por ella. Si aún no tiene superficie propia, se crea una a pantalla completa.
 */
A.editScreen = (n) => {
  const P = S.project;
  n = Math.max(0, Math.min(M.MAX_SCREENS, +n || 0));
  // Mosaico con todo en «Todas» (un proyecto de antes): primero, una superficie por pantalla.
  const g = M.mosaicGrid(P.settings.output.mosaic);
  if (n && g && !P.surfaces.some(x => !x.hidden && x.screen)) A.splitScreens(g.cols * g.rows);
  if (n && !P.surfaces.some(x => !x.hidden && x.screen === n)) {
    const s = M.createQuad({ name: uniqueName("P" + n), corners: M.rectCorners(0, 0, P.width, P.height) });
    s.screen = n;
    M.addSurface(P, s, { type: "gen", gen: SPLIT_GENS[(n - 1) % SPLIT_GENS.length] });
    commit();
    S.sel = s.id;
  }
  A.setViewScreen(n);
  if (n) toast(`Editando P${n}: lo que pongas ahora sale solo en P${n}`);
};
/**
 * Una superficie por pantalla del mosaico: las que salían por «Todas» pasan a P1 (por eso se veía
 * lo mismo en todas) y cada pantalla sin superficie recibe una a pantalla completa con su animación.
 */
A.splitScreens = (count) => {
  const P = S.project;
  const all = P.surfaces.filter(x => !x.hidden && !x.screen);
  if (all.length && !P.surfaces.some(x => x.screen === 1)) for (const s of all) s.screen = 1;
  const made = [];
  for (let k = 1; k <= count; k++) {
    if (P.surfaces.some(x => !x.hidden && x.screen === k)) continue;
    const s = M.createQuad({ name: uniqueName("P" + k), corners: M.rectCorners(0, 0, P.width, P.height) });
    s.screen = k;
    M.addSurface(P, s, { type: "gen", gen: SPLIT_GENS[(k - 1) % SPLIT_GENS.length] });
    made.push("P" + k);
  }
  changed({ panel: true }); commit();
  return made;
};
/** «Solo en P1»: las superficies que salen por todas las pantallas pasan a una sola. */
A.moveAllToScreen = (n) => {
  for (const s of S.project.surfaces) if (!s.hidden && !s.screen) s.screen = n;
  changed({ panel: true }); commit();
};
/** Identificar pantallas: P1, P2… grandes en cada casilla durante unos segundos (no se queda puesto). */
let identifyTimer = 0;
A.identifyScreens = (secs = 6) => {
  clearTimeout(identifyTimer);
  if (S.pattern !== "grid") A.setPattern("grid");
  identifyTimer = setTimeout(() => { if (S.pattern === "grid") A.setPattern("grid"); renderPanel(); }, secs * 1000);
  renderPanel();
};

/* ---- «Toda la salida» (como la composición de Resolume): para todas las pantallas a la vez ---- */
let blackFade = 0;
/** Apagón con fundido: baja a negro en `secs` (y al quitarlo vuelve al brillo de antes). */
A.fadeBlack = (secs = S.project.settings.deck.fade ?? 0.5) => {
  cancelAnimationFrame(blackFade);
  const going = !S.blackout && !S.blackFading;
  const keep = S.blackKeep ?? S.master ?? 1;
  if (going) S.blackKeep = S.master;
  if (!going && S.blackout) { S.blackout = false; S.master = 0; }
  const from = S.master, to = going ? 0 : keep, t0 = performance.now(), dur = Math.max(0, secs) * 1000;
  S.blackFading = going;
  const step = () => {
    const k = dur ? Math.min(1, (performance.now() - t0) / dur) : 1;
    S.master = from + (to - from) * k;
    sendState(true);
    if (k < 1) { blackFade = requestAnimationFrame(step); return; }
    if (going) { S.blackout = true; S.master = keep; }
    S.blackFading = false;
    if (!going) S.blackKeep = null;
    sendState(true); updateChrome(); renderBar();
  };
  step();
  renderBar();
};
/** Estrobo en todas las pantallas (Hz; 0 = quitar). Recuerda el de cada pantalla para devolverlo. */
A.strobeAll = (hz) => {
  const sc = S.project.settings.screens;
  for (const n of Object.keys(sc)) {
    if (hz) { if (sc[n].strobeKeep == null) sc[n].strobeKeep = sc[n].strobe || 0; sc[n].strobe = hz; }
    else { sc[n].strobe = sc[n].strobeKeep ?? 0; delete sc[n].strobeKeep; }
  }
  S.strobeAll = hz || 0;
  changed(); renderBar();
};
/** Un efecto de color para todas las pantallas a la vez (blanco y negro, invertir, sepia…). */
A.screenFxAll = (fx) => {
  for (const c of Object.values(S.project.settings.screens)) c.fx = fx;
  changed(); commitSoon(); renderBar();
};

/* ---- pantallas de salida: encender/apagar, brillo, efecto ---- */
A.setScreenCfg = (n, patch, live = false) => {
  const sc = S.project.settings.screens[n];
  Object.assign(sc, patch);
  if (live) { changed(); commitSoon(); } else { changed({ panel: true }); commit(); }
};
/** Cuántas pantallas tiene el proyecto (1…16). No baja de las que usa alguna superficie o el mosaico. */
A.setScreenCount = (n) => {
  const P = S.project;
  P.settings.screenCount = Math.max(1, Math.min(M.MAX_SCREENS, Math.round(n) || 1));
  const real = M.screenCount(P);
  if (real > P.settings.screenCount) toast(`No se puede bajar de ${real}: hay superficies o un mosaico que usan P${real}`);
  P.settings.screenCount = real;
  if (S.viewScreen > real) S.viewScreen = 0;
  changed({ panel: true }); commit();
};
A.allScreens = (on) => { for (const n of M.ALL_SCREENS) S.project.settings.screens[n].on = on; changed({ panel: true }); commit(); };

/* ---- sensores de cámara (interacción) ---- */
const sensorFired = new Map();       // id -> último disparo (ms)
const sensorWanted = new Set();
S.sensorLevels = {};
A.addSensor = () => {
  S.project.settings.sensors.push({ id: M.uid("sen"), camId: "", zone: "all", sens: 0.5, action: "next", target: "all", cooldown: 2 });
  changed({ panel: true }); commit();
};
A.updateSensor = (id, patch, live = false) => {
  const r = S.project.settings.sensors.find(x => x.id === id);
  if (!r) return;
  Object.assign(r, patch);
  if (live) { changed(); commitSoon(); } else { changed({ panel: true }); commit(); }
};
A.removeSensor = (id) => {
  S.project.settings.sensors = S.project.settings.sensors.filter(x => x.id !== id);
  changed({ panel: true }); commit();
};
function fireSensor(r) {
  const ids = r.target === "all" ? S.project.surfaces.filter(x => !x.hidden).map(x => x.id) : [r.target];
  switch (r.action) {
    case "next": for (const id of ids) if (S.project.surfaces.some(x => x.id === id)) A.randomNext(id, true); break;
    case "go": for (const id of ids) if (S.project.surfaces.some(x => x.id === id)) A.go(id); break;
    case "beat": audio.fire(); break;
    case "scene": A.stepScene(1); break;
    case "black": for (const id of ids) if (S.project.surfaces.some(x => x.id === id)) A.toggleSurfaceBlack(id); break;
  }
}
function tickSensors(now) {
  const list = S.project.settings.sensors;
  if (!list || !list.length) return;
  for (const r of list) {
    const ck = r.camId || "default";
    const cam = cameraIfReady(ck);
    if (!cam) {
      if (!sensorWanted.has(ck)) { sensorWanted.add(ck); getCamera(ck).catch(e => toast("Cámara del sensor: " + e.message, "err")).finally(() => setTimeout(() => sensorWanted.delete(ck), 4000)); }
      continue;
    }
    const lv = motionSensor(ck).update(cam.el)[r.zone || "all"] || 0;
    S.sensorLevels[r.id] = lv;
    if (lv > M.sensorThreshold(r) && now - (sensorFired.get(r.id) || 0) > (r.cooldown ?? 2) * 1000) {
      sensorFired.set(r.id, now);
      S.sensorHit = { id: r.id, at: now };
      fireSensor(r);
    }
  }
}

/* ---- mezclador en vivo (cubierta A = lo que suena, B = lo siguiente) ---- */
const lookOfId = (id) => M.lookOf(scene(), id);
const takeTimers = new Map();
/** Prepara lo siguiente que entrará en una superficie. */
A.setNext = (id, next) => {
  clearTimeout(takeTimers.get(id)); takeTimers.delete(id);   // un GO a medias no debe meter lo nuevo de golpe
  const l = lookOfId(id);
  l.next = { source: { ...M.DEFAULT_SOURCE(), ...next.source }, fx: next.fx ? { ...M.DEFAULT_FX(), ...next.fx } : null, fit: next.fit || null };
  l.mix = 0; l.fade = null;
  changed({ panel: true }); commit();
};
/** B pasa a ser A (en la escena dada: si mientras tanto se cambió de escena, termina en la suya). */
A.take = (id, l = lookOfId(id)) => {
  clearTimeout(takeTimers.get(id)); takeTimers.delete(id);
  if (!l?.next) return;
  const b = deckB(l);
  l.source = b.source; l.fx = b.fx; l.fit = b.fit;
  l.next = null; l.mix = 0; l.fade = null;
  changed({ panel: true }); commit();
};
/** Fader manual A↔B. */
A.setMix = (id, v) => {
  const l = lookOfId(id);
  if (!l.next) return;
  clearTimeout(takeTimers.get(id)); takeTimers.delete(id);
  l.fade = null; l.mix = v;
  if (v >= 0.999) A.take(id); else changed();
};
/** Fundido automático hacia lo siguiente (dur en segundos; 0 = corte). */
A.go = (id, dur = S.liveFade) => {
  const l = lookOfId(id);
  if (!l.next) return false;
  if (!dur || !S.playing) { A.take(id); return true; }
  l.fade = { t0: S.clock, dur }; l.mix = 0;
  changed();
  clearTimeout(takeTimers.get(id));
  takeTimers.set(id, setTimeout(() => A.take(id, l), dur * 1000 + 30));
  return true;
};
A.goAll = (dur = S.liveFade) => {
  let n = 0;
  for (const s of S.project.surfaces) if (!s.hidden && A.go(s.id, dur)) n++;
  if (!n) toast("Prepara primero lo «siguiente» en alguna pantalla");
};
/** Animación al azar del catálogo como siguiente (y opcionalmente entra ya). */
A.randomNext = (id, goNow = false) => {
  const cur = lookOfId(id).source;
  // En una superficie interactiva (cuerpo) solo valen generadores (la animación de dentro), no shaders.
  const body = cur.type === "body" && cur.bodyMode !== "persona";
  const list = M.ANIM_LIBRARY.filter(a => a.cat !== "Calibración" && (a.shader ? !body && !getShader(a.shader)?.isf?.usesCamera : true));
  let a;
  do a = list[Math.floor(Math.random() * list.length)]; while (list.length > 1 && (a.shader ? a.shader === cur.shaderId : a.gen === cur.gen && a.color === cur.color));
  if (body) A.setNext(id, { source: { ...cur, gen: a.gen, color: a.color, color2: a.color2, speed: a.speed, scale: a.scale } });
  else A.setNext(id, { source: M.sourceOfAnim(a), fx: a.fx || null });
  if (goNow) A.go(id);
  return a;
};
A.randomAll = () => {
  for (const s of S.project.surfaces) if (!s.hidden) A.randomNext(s.id, true);
};
A.toggleSurfaceBlack = (id) => {
  const l = lookOfId(id);
  l.hidden = !l.hidden;
  changed({ panel: true }); commit();
};
/* ---- Mesa de clips (deck.js): lanzar clips por superficie o por columnas, al ritmo ---- */
/* ---------------- Capas dentro de una superficie y grupos (como Resolume) ---------------- */
/** Añade una capa encima del contenido de la superficie elegida (varias imágenes en una). */
A.addStackLayer = (source, name = "Capa", id = S.sel) => {
  const l = id && lookOfId(id);
  if (!l) return null;
  l.stack ||= [];
  if (l.stack.length >= M.STACK_MAX) { toast(`Como mucho ${M.STACK_MAX} capas dentro de una superficie`, "err"); return null; }
  const L = M.createStackLayer(source, name);
  l.stack.push(L);
  if (source.type === "media") A.restartMedia?.(source.mediaId);
  changed({ panel: true }); commit();
  toast(`Capa «${name}» añadida encima · ajusta su transparencia en «Capas de dentro»`);
  return L;
};
A.updateStackLayer = (lid, patch, id = S.sel) => {
  const L = lookOfId(id)?.stack?.find(x => x.id === lid);
  if (!L) return;
  Object.assign(L, patch);
  changed(); commitSoon();
};
A.removeStackLayer = (lid, id = S.sel) => {
  const l = lookOfId(id);
  if (!l?.stack) return;
  l.stack = l.stack.filter(x => x.id !== lid);
  renderer.forgetSurface?.(id);
  changed({ panel: true }); commit();
};
A.moveStackLayer = (lid, dir, id = S.sel) => {
  const st = lookOfId(id)?.stack, i = st ? st.findIndex(x => x.id === lid) : -1;
  if (i < 0) return;
  if (M.moveItem(st, i, i + dir)) { changed({ panel: true }); commit(); }
};
/** Agrupa las superficies seleccionadas: un fader para todas (y apagarlas juntas). */
A.groupSelected = (name) => {
  const ids = selIds();
  if (ids.length < 2) { toast("Selecciona 2 o más (Ctrl+clic o recuadro) para agruparlas"); return null; }
  S.project.groups ||= [];
  const g = { id: "G" + Math.random().toString(36).slice(2, 8), name: name || `Grupo ${S.project.groups.length + 1}`, opacity: 1, hidden: false };
  S.project.groups.push(g);
  for (const id of ids) surf(id).group = g.id;
  changed({ panel: true }); commit();
  toast(`«${g.name}»: ${ids.length} superficies con un solo fader`);
  return g;
};
A.ungroup = (gid) => {
  for (const s of S.project.surfaces) if (s.group === gid) delete s.group;
  S.project.groups = (S.project.groups || []).filter(g => g.id !== gid);
  changed({ panel: true }); commit();
};
A.setGroup = (gid, patch) => {
  const g = S.project.groups?.find(x => x.id === gid);
  if (!g) return;
  Object.assign(g, patch);
  changed(); commitSoon();
};
/** Opacidad de la superficie (el fader de su capa). */
A.setLayerOpacity = (id, v) => { const l = lookOfId(id); if (l) { l.opacity = Math.max(0, Math.min(1, v)); changed(); commitSoon(); } };

const deckState = { playing: {}, pending: [], autoAt: null, col: -1, fxLive: {} };   // fxLive: superficie → columnas de efecto puestas   // superficie → columna sonando; lanzamientos en espera
app.deckState = deckState;
function deckSource(c) {
  if (c.kind === "media") return { type: "media", mediaId: c.mediaId };
  if (c.kind === "shader") return { type: "shader", shaderId: c.shaderId, shaderParams: { ...(c.params || {}) }, speed: 1 };
  if (c.kind === "color") return { type: "color", color: c.color };
  return { type: "gen", gen: c.gen, color: c.color, color2: c.color2, speed: c.speed ?? 1, scale: c.scale ?? 1 };
}
const transportDefault = () => ({ mode: "loop", in: 0, out: 1, beats: 0 });
/** Lo que se ve ahora en una superficie, como clip de la mesa (con sus efectos y su reproducción). */
function clipOfLook(sid) {
  const l = lookOfId(sid), src = l?.source;
  if (!src) return null;
  // Solo los efectos que cambian algo (el resto es lo de siempre): el proyecto no crece de más.
  const D0 = M.DEFAULT_FX(), fx = {};
  for (const [k, v] of Object.entries(l.fx || {})) if (JSON.stringify(v) !== JSON.stringify(D0[k])) fx[k] = JSON.parse(JSON.stringify(v));
  if (src.type === "media") {
    const m = S.project.media.find(x => x.id === src.mediaId);
    if (!m) return null;
    return { kind: "media", name: m.name, mediaId: m.id, fx, play: { ...(l.play || transportDefault()) }, rate: l.rate || 1, fit: l.fit, saved: true };
  }
  if (src.type === "gen") return { kind: "anim", name: M.GENERATORS.find(g => g.id === src.gen)?.name || "Animación", gen: src.gen, color: src.color, color2: src.color2, speed: src.speed ?? 1, scale: src.scale ?? 1, fx, saved: true };
  if (src.type === "color") return { kind: "color", name: "Color " + src.color, color: src.color, fx, saved: true };
  if (src.type === "shader") return { kind: "shader", name: "Shader", shaderId: src.shaderId, params: { ...(src.shaderParams || {}) }, saved: true };
  return null;
}
/**
 * «📌 Guardar en la mesa»: lo que se ve ahora en la superficie (con sus efectos, su tramo y cómo se
 * reproduce) va a una casilla: la indicada o la primera vacía de su fila.
 */
A.saveLookToCell = (sid = S.sel, col = null) => {
  const clip = clipOfLook(sid);
  if (!clip) { toast("Esto no se puede guardar en una casilla (cámara, texto, dibujo…)", "err"); return -1; }
  const D = S.project.settings.deck;
  const row = D.cells[sid] || [];
  if (col == null) { col = 0; while (col < D.cols && row[col]) col++; }
  if (col >= D.cols) { if (D.cols >= 32) { toast("La fila está llena", "err"); return -1; } D.cols++; }
  const clean = cleanClip(clip);
  D.cells[sid] = row; row[col] = clean;
  for (let i = 0; i < D.cols; i++) if (row[i] === undefined) row[i] = null;
  deckState.playing[sid] = col;
  changed({ panel: true }); commit();
  toast(`📌 Guardado en la casilla ${col + 1}: al lanzarlo vuelve igual (efectos y reproducción)`);
  return col;
};
/**
 * Efecto arrastrado a la mesa: se SUMA a los efectos que ya guarda la casilla (si estaba vacía,
 * primero se guarda en ella lo que se ve ahora). Si esa casilla es la que suena, se ve al momento.
 */
A.deckAddFx = (sid, col, fx, name = "Efecto", { quiet = false } = {}) => {
  const D = S.project.settings.deck;
  if (!fx || !surf(sid) || col < 0) return false;
  let clip = D.cells[sid]?.[col];
  // Casilla vacía: se vuelve una casilla de solo efecto (al lanzarla, el efecto se suma a lo que suena).
  if (!clip) {
    if (col >= D.cols) { if (D.cols >= 32) return false; D.cols = col + 1; }
    const row = D.cells[sid] ||= [];
    for (let i = 0; i < D.cols; i++) if (row[i] === undefined) row[i] = null;
    clip = row[col] = { kind: "fx", name: String(name).slice(0, 80), fx: {} };
  }
  const add = JSON.parse(JSON.stringify(fx)), clear = !Object.keys(add).length;   // «Limpio» quita los efectos del clip
  clip.fx = clear ? {} : { ...(clip.fx || {}), ...add };
  clip.fxNames = clear ? [] : [...new Set([...(clip.fxNames || []), String(name).slice(0, 40)])].slice(-8);
  if (deckLive(sid, col)) { const l = lookOfId(sid); if (l) { l.fx = clear ? M.DEFAULT_FX() : { ...l.fx, ...add }; if (l.next?.fx) l.next.fx = clear ? M.DEFAULT_FX() : { ...l.next.fx, ...add }; } }
  changed({ panel: true }); commit();
  if (!quiet) toast(clear ? `Casilla ${col + 1} de «${surf(sid).name}» sin efectos` : `✨ ${name} → casilla ${col + 1} de «${surf(sid).name}» (${clip.fxNames.length} efecto${clip.fxNames.length > 1 ? "s" : ""})`);
  return true;
};
/** Efecto arrastrado al botón de una columna: va a todas las casillas llenas de esa columna. */
A.deckColFx = (col, fx, name = "Efecto") => {
  const D = S.project.settings.deck;
  const ids = S.project.surfaces.filter(s => D.cells[s.id]?.[col]).map(s => s.id);
  if (!ids.length) { toast(`La columna ${col + 1} está vacía: suelta el efecto en una casilla y se guarda ahí lo que se ve`, "err"); return 0; }
  for (const sid of ids) A.deckAddFx(sid, col, fx, name, { quiet: true });
  toast(`✨ ${name} → columna ${col + 1} (${ids.length} casilla${ids.length > 1 ? "s" : ""})`);
  return ids.length;
};
/** «S» (Solo) de una capa: solo se ve esa, también en la salida. Otra vez: se ven todas. */
A.toggleSolo = (sid) => {
  S.project.solo = S.project.solo === sid ? null : sid;
  if (!S.project.solo) delete S.project.solo;
  changed({ panel: true }); sendState?.(true); renderBar();
  toast(S.project.solo ? `Solo «${surf(sid)?.name}»: las demás capas no se ven` : "Se ven todas las capas");
};
/** Velocidad global de todo lo que se mueve (animaciones y videos). */
A.setSpeed = (v) => { S.project.settings.speed = Math.max(0, Math.min(4, +v || 0)); changed(); commitSoon(); };
/** «Ignorar columna»: esta capa no cambia al lanzar una columna entera. */
A.setNoCol = (sid, v) => { const s = surf(sid); if (!s) return; if (v) s.noCol = true; else delete s.noCol; changed({ panel: true }); commit(); renderBar(); };
/** Lanza ya una casilla: entra con el fundido en vivo (sin llenar el deshacer: en directo se lanza mucho). */
function deckFire(sid, col) {
  const clip = S.project.settings.deck.cells[sid]?.[col];
  const l = S.project.surfaces.some(s => s.id === sid) && lookOfId(sid);
  if (!clip || !l) return false;
  if (clip.kind === "media" && !S.project.media.some(m => m.id === clip.mediaId && !m.pending)) return false;
  // Casilla de solo efecto: se suma a lo que suena (el contenido no cambia).
  if (clip.kind === "fx") {
    const add = clip.fx || {};
    l.fx = Object.keys(add).length ? { ...l.fx, ...add } : M.DEFAULT_FX();
    if (l.next?.fx) l.next.fx = { ...l.next.fx, ...add };
    (deckState.fxLive[sid] ||= new Set()).add(col);
    changed();
    return true;
  }
  if (l.next) vjTake(sid);
  delete deckState.fxLive[sid];   // el clip nuevo trae sus propios efectos
  l.next = { source: { ...M.DEFAULT_SOURCE(), ...deckSource(clip) }, fx: clip.fx ? { ...M.DEFAULT_FX(), ...clip.fx } : null, fit: clip.fit || (clip.kind === "media" ? "cover" : null) };
  // El clip trae cómo se reproduce (bucle, una vez, ida y vuelta, tramo, al ritmo) y su velocidad.
  if (clip.kind === "media" && (clip.play || clip.rate)) { l.play = { ...transportDefault(), ...(clip.play || {}) }; l.rate = clip.rate || 1; }
  l.mix = 0; l.fade = null;
  if (clip.kind === "media") A.restartMedia(clip.mediaId);   // como en Resolume: el clip empieza desde su entrada
  clearTimeout(takeTimers.get(sid));
  // Transición del clip (Mesa → «Cómo entra»): corte o fundido; con el show parado entra al instante.
  const dur = S.playing ? (S.project.settings.deck.fade ?? S.liveFade) : 0;
  if (!dur) vjTake(sid);
  else { l.fade = { t0: S.clock, dur }; takeTimers.set(sid, setTimeout(() => vjTake(sid, l), dur * 1000 + 30)); }
  deckState.playing[sid] = col;
  changed();
  return true;
}
/** ¿Suena ahora esta casilla? (un clip o una casilla de efecto puesta) */
const deckLive = (sid, col) => deckState.playing[sid] === col || !!deckState.fxLive[sid]?.has(col);
app.deckLive = deckLive;
/**
 * Quitar una casilla que suena (Alternar o Piano, como en Resolume): una de efecto quita su efecto;
 * un clip se funde a nada (la casilla sigue ahí para lanzarla otra vez).
 */
A.deckEject = (sid, col) => {
  const clip = S.project.settings.deck.cells[sid]?.[col], l = surf(sid) && lookOfId(sid);
  if (!clip || !l) return false;
  if (clip.kind === "fx") {
    if (!deckState.fxLive[sid]?.has(col)) return false;
    const D0 = M.DEFAULT_FX();
    for (const k of Object.keys(clip.fx || {})) l.fx[k] = D0[k];
    deckState.fxLive[sid].delete(col);
    changed();
    return true;
  }
  if (deckState.playing[sid] !== col) return false;
  if (l.next) vjTake(sid);
  l.next = { source: { ...M.DEFAULT_SOURCE(), type: "none" }, fx: null, fit: null };
  l.mix = 0; l.fade = null;
  clearTimeout(takeTimers.get(sid));
  const dur = S.playing ? (S.project.settings.deck.fade ?? S.liveFade) : 0;
  if (!dur) vjTake(sid);
  else { l.fade = { t0: S.clock, dur }; takeTimers.set(sid, setTimeout(() => vjTake(sid, l), dur * 1000 + 30)); }
  delete deckState.playing[sid];
  changed();
  return true;
};
/** Lanza una casilla (al instante o en el siguiente golpe/compás según la mesa). */
A.deckLaunch = (sid, col, { press = false } = {}) => {
  const D = S.project.settings.deck;
  if (!D.cells[sid]?.[col]) return false;
  // «Alternar»: tocar la que suena la quita. (En «Piano» la quita soltar el botón.)
  if (D.trigger === "toggle" && !press && deckLive(sid, col)) return A.deckEject(sid, col);
  if (D.quantize === "off" || !S.playing) return deckFire(sid, col);
  deckState.pending = deckState.pending.filter(p => p.sid !== sid);
  deckState.pending.push({ sid, col, at: quantizeAt(lfoClock.beat, D.quantize) });
  return true;
};
/** Lanza toda una columna (cada superficie con su casilla). */
A.deckLaunchCol = (col) => {
  const D = S.project.settings.deck;
  let n = 0;
  // «Ignorar columna» (como en Resolume): esa capa sigue con lo suyo.
  for (const s of S.project.surfaces) if (!s.noCol && D.cells[s.id]?.[col] && A.deckLaunch(s.id, col, { press: true })) n++;
  if (n) { deckState.col = col; deckState.autoAt = null; }
  return n;
};
function deckTick() {
  const beat = lfoClock.beat, D = S.project.settings.deck;
  if (deckState.pending.length) {
    const due = deckState.pending.filter(p => beat >= p.at);
    deckState.pending = deckState.pending.filter(p => beat < p.at);
    for (const p of due) deckFire(p.sid, p.col);
  }
  // Autopiloto: cada N golpes, la siguiente columna con algo (o una al azar).
  if (D.autopilot && S.playing) {
    if (deckState.autoAt === null) deckState.autoAt = beat + D.autopilot;
    else if (beat >= deckState.autoAt) {
      deckState.autoAt = beat + D.autopilot;
      const rows = S.project.surfaces.map(s => s.id), c = nextCol(D, rows, deckState.col);
      if (c >= 0) { for (const sid of rows) if (D.cells[sid]?.[c]) deckFire(sid, c); deckState.col = c; }
    }
  } else deckState.autoAt = null;
}
app.openDeck = () => openDeck(app);
app.openNodes = () => openNodes(app);
// Redes de nodos (como TouchDesigner): el motor (three.js) se carga la primera vez que hace falta.
let tdLoad = null;
app.ensureTd = () => tdLoad ||= import("./td/engine.js").then(m => { app.td = m.netEngine({ project: () => S.project, app, pool }); return app.td; }).catch(e => { tdLoad = null; console.warn("redes", e); return null; });
app.openNetwork = (o) => openNetworkEditor(app, o);
app.closeNetwork = () => closeNetworkEditor();
app.openStudio = (o) => openStudio(app, o);
app.closeStudio = () => closeStudio();
registerShaderParams();
registerNetParams();
// MIDI/OSC/teclado: lanzar columnas o casillas y el autopiloto.
registerParams("deck", (app, id, p) => {
  const D = S.project.settings.deck, mk = (o) => ({ id, group: "Mesa de clips", min: 0, max: 1, def: 0, ...o });
  if (p[1] === "col" && +p[2] >= 0 && +p[2] < D.cols) return mk({ name: `Mesa · columna ${+p[2] + 1}`, kind: "trigger", set: () => A.deckLaunchCol(+p[2]) });
  if (p[1] === "cell") {
    const s = S.project.surfaces.find(x => x.id === p[2]), c = +p[3];
    if (!s || !(c >= 0 && c < D.cols)) return null;
    return mk({ name: `Mesa · ${s.name} · casilla ${c + 1}`, kind: "trigger", set: () => { if (D.cells[s.id]?.[c]) A.deckLaunch(s.id, c); } });
  }
  if (p[1] === "next") return mk({ name: "Mesa · columna siguiente", kind: "trigger", set: () => { const c = nextCol(D, S.project.surfaces.map(s => s.id), deckState.col); if (c >= 0) A.deckLaunchCol(c); } });
  if (p[1] === "autopilot") return mk({ name: "Mesa · autopiloto", kind: "bool", get: () => !!D.autopilot, set: (v) => { D.autopilot = v ? (D.autopilot || 16) : 0; changed({ panel: true }); } });
  return null;
}, (app) => [{ group: "Mesa de clips", items: [...Array.from({ length: S.project.settings.deck.cols }, (_, i) => "deck/col/" + i), "deck/next", "deck/autopilot",
  ...S.project.surfaces.flatMap(s => Array.from({ length: S.project.settings.deck.cols }, (_, c) => `deck/cell/${s.id}/${c}`))].map(id => describe(app, id)).filter(Boolean).map(d => ({ id: d.id, name: d.name, kind: d.kind })) }]);

/* ---- VJ automático (autovj.js decide; aquí se aplica sin llenar el historial) ---- */
let vj = null;
const vjBase = new Map();      // «escena:superficie» → { escena, superficie, fx propio del clip, audio original }
const vjKey = (sid) => S.project.sceneId + ":" + sid;
/** Proyecto para guardar: con el VJ en marcha, cada pantalla con sus efectos y audio propios (no los del VJ). */
function savable() {
  if (!vjBase.size) return S.project;
  const P = JSON.parse(JSON.stringify(S.project));
  for (const b of vjBase.values()) {
    const l = P.scenes.find(sc => sc.id === b.scene)?.looks[b.sid];
    if (!l) continue;
    if (l.next) { const n = deckB(l); l.source = n.source; l.fit = n.fit; l.next = null; l.mix = 0; l.fade = null; }
    l.fx = { ...b.fx }; l.audio = { ...b.orig.audio };
  }
  return P;
}
const VJ_SKIP = new Set(["body", "camera", "text", "drawing", "model3d", "projector3d"]);
/** Clips del set (o, si está vacío, todo el catálogo de animaciones menos las de calibrar). */
function vjClips() {
  const V = S.project.settings.vj;
  if (V.clips.length) return V.clips.filter(c => c.on !== false && (c.kind !== "media" || S.project.media.some(m => m.id === c.mediaId && !m.pending)));
  // Sin set: todo el catálogo menos calibración y los shaders que necesitan cámara/video
  // (sin cámara quedarían en negro; con cámara proyectarían la cabina). Esos, solo si los eliges.
  return M.ANIM_LIBRARY.filter(a => a.cat !== "Calibración" && !(a.shader && getShader(a.shader)?.isf?.usesCamera)).map(a => a.shader ? { id: a.id, name: a.name, kind: "shader", shaderId: a.shader } : { id: a.id, name: a.name, kind: "anim", gen: a.gen, color: a.color, color2: a.color2, speed: a.speed, scale: a.scale, fx: a.fx || null });
}
/** Superficies que lleva el VJ: las visibles con animación, video, shader o color (no toca cámara, interactivo, texto ni dibujo). */
const vjSurfaces = () => S.project.surfaces.filter(s => !s.hidden && !VJ_SKIP.has(lookOfId(s.id).source.type)).map(s => s.id);
function vjSource(c, palette) {
  const V = S.project.settings.vj;
  if (c.kind === "media") return { type: "media", mediaId: c.mediaId };
  if (c.kind === "shader") return { type: "shader", shaderId: c.shaderId, shaderParams: c.params || {}, speed: 1 };
  const pal = Array.isArray(V.palette) && V.palette.length === 2 ? V.palette : palette;   // colores propios del set, si los hay
  const recolor = V.recolor && pal;
  return { type: "gen", gen: c.gen, color: recolor ? pal[0] : c.color, color2: recolor ? pal[1] : c.color2, speed: c.speed ?? 1, scale: c.scale ?? 1 };
}
/** B pasa a A sin tocar el historial (el VJ cambia mucho: deshacer no debe llenarse de clips). */
function vjTake(sid, l = lookOfId(sid)) {
  clearTimeout(takeTimers.get(sid)); takeTimers.delete(sid);
  if (!l?.next) return;
  const b = deckB(l);
  l.source = b.source; l.fx = b.fx; l.fit = b.fit;
  l.next = null; l.mix = 0; l.fade = null;
  changed();
}
function vjApply(actions) {
  const beatSec = 60 / Math.max(40, S.levels?.bpm || S.project.settings.bpm || 120);
  const flash = new Set();
  for (const a of actions) {
    if (a.type === "section") { S.vjSection = a.section; continue; }
    if (!a.surface || !S.project.surfaces.some(s => s.id === a.surface)) continue;
    const l = lookOfId(a.surface);
    const k = vjKey(a.surface);
    if (!vjBase.has(k)) vjBase.set(k, { scene: S.project.sceneId, sid: a.surface, fx: { ...l.fx }, audio: { ...l.audio }, orig: { fx: { ...l.fx }, audio: { ...l.audio } } });
    const b = vjBase.get(k);
    if (a.type === "clip") {
      if (l.next) vjTake(a.surface);
      const fx = { ...M.DEFAULT_FX(), ...(a.clip.fx || {}) };
      l.next = { source: { ...M.DEFAULT_SOURCE(), ...vjSource(a.clip, a.palette) }, fx: { ...fx }, fit: "cover" };
      l.mix = 0; l.fade = null;
      b.fx = fx;
      if (a.flash) flash.add(a.surface);
      if (!a.beats) vjTake(a.surface);
      else { l.fade = { t0: S.clock, dur: a.beats * beatSec }; takeTimers.set(a.surface, setTimeout(() => vjTake(a.surface, l), a.beats * beatSec * 1000 + 30)); }
    } else if (a.type === "fx") {
      const fx = { ...b.fx, ...a.fx };
      if (flash.has(a.surface)) fx.brightness = (fx.brightness || 1) * 2.2;   // destello al entrar el drop
      l.fx = fx;
      if (l.next?.fx) l.next.fx = { ...l.next.fx, ...a.fx };
    } else if (a.type === "audio") l.audio = { ...b.orig.audio, ...a.audio };
  }
  changed();
}
A.vjStart = () => {
  const V = S.project.settings.vj;
  if (!vjSurfaces().length) { toast("Pon primero una superficie con animación o video (el VJ no toca cámara, interactivo, texto ni dibujo)", "err"); return false; }
  vj = createVJ({ style: V.style, intensity: V.intensity });
  vjBase.clear();
  if (!S.playing) A.togglePlay();
  S.autoMix = 0;
  S.vjOn = true; S.vjSection = "calm";
  vjApply(vj.beat(S.levels || {}, performance.now(), { clips: vjClips(), surfaces: vjSurfaces(), variety: V.variety }));
  toast(`🤖 VJ automático: ${VJ_STYLES[V.style]?.name || V.style}${audio.active ? " · escuchando la música" : " · al tempo (activa el micrófono para que siga la música)"}`);
  renderPanel();
  return true;
};
A.vjStop = () => {
  if (!vj) return;
  vj = null; S.vjOn = false;
  // Cada pantalla se queda con su clip actual y recupera sus efectos y su audio.
  // (también en las escenas por las que pasó el VJ, no solo en la actual)
  for (const b of vjBase.values()) {
    const l = S.project.scenes.find(sc => sc.id === b.scene)?.looks[b.sid];
    if (!l) continue;
    clearTimeout(takeTimers.get(b.sid));
    if (l.next) { const n = deckB(l); l.source = n.source; l.fit = n.fit; l.next = null; l.mix = 0; l.fade = null; }
    l.fx = b.fx; l.audio = b.orig.audio;
  }
  vjBase.clear();
  changed({ panel: true }); commit();
  toast("VJ automático parado");
};
A.vjSkip = () => { vj?.skip(); };
A.vjSet = (patch) => { Object.assign(S.project.settings.vj, patch); if (vj) { if (patch.style) vj.setStyle(patch.style); if ("intensity" in patch) vj.setIntensity(patch.intensity); } changed(); commitSoon(); };
app.vjStatus = () => vj ? vj.status() : null;
app.audioActive = () => !!audio.active;
// Sonido para los shaders ISF que lo piden (espectro y onda); sin micrófono, el compositor lo hace con los niveles.
{
  const fft = new Uint8Array(256), wave = new Uint8Array(256);
  globalThis.__lumaAudio = () => audio.active && audio.bins ? { fft: spectrum256(audio.bins, fft), wave: audio.wave(wave) } : null;
  globalThis.__lumaDefaultCam = () => S.project.settings.interactive?.camId || "default";
}
/** Mezcla automática: cada N golpes, una animación nueva al azar en cada pantalla. */
A.setAutoMix = (beats) => { if (beats && vj) A.vjStop(); S.autoMix = beats; S.autoMixCount = 0; renderPanel(); toast(beats ? `Mezcla automática cada ${beats} golpes` : "Mezcla automática apagada"); };

/* ---- máscara ---- */
A.editMask = () => {
  const s = surf();
  if (!s) return;
  s.mask.enabled = true;
  setMode("mask");
  changed();
};
A.clearMask = () => {
  const s = surf();
  if (!s) return;
  s.mask.points = []; s.mask.enabled = false;
  changed({ panel: true }); commit();
};

/* ---- contenido ---- */
A.setSource = (patch) => {
  const l = lookSel();
  if (!l) return;
  Object.assign(l.source, patch);
  if (patch.mediaId) pool.ensure(patch.mediaId);
  changed({ panel: true }); commit();
};
A.applyToAllScenes = () => {
  const l = lookSel();
  if (!l) return;
  for (const sc of S.project.scenes) sc.looks[S.sel] = JSON.parse(JSON.stringify(l));
  changed(); commit(); toast("Aplicado en todas las escenas");
};

/* ---- escenas ---- */
A.goScene = (id, { instant = false } = {}) => {
  if (id === S.project.sceneId) return;
  const target = S.project.scenes.find(s => s.id === id);
  if (!target) return;
  const mode = target.transition || "fade";
  const dur = instant || mode === "cut" ? 0 : (target.trMs ?? S.project.settings.transitionMs);
  S.tr = dur ? { fromId: S.project.sceneId, start: performance.now(), dur, mode } : null;
  S.project.sceneId = id;
  S.sceneStart = S.clock;
  // La escena puede llevar su efecto de luces (lo usa el plan de show): se aplica al entrar.
  if (target.lights) { try { runAction(app, { type: "lightfx", fx: target.lights }); } catch (e) { console.warn(e); } }
  changed({ panel: true });
  link.send({ t: "project", project: outProject(), tr: S.tr ? { fromId: S.tr.fromId, elapsed: 0, dur, mode } : null });
  S.dirty = false;
  commitSoon();
};
A.stepScene = (d) => {
  const arr = S.project.scenes, i = arr.findIndex(s => s.id === S.project.sceneId);
  let j = i + d;
  if (j >= arr.length) j = S.project.settings.loopScenes ? 0 : arr.length - 1;
  if (j < 0) j = S.project.settings.loopScenes ? arr.length - 1 : 0;
  A.goScene(arr[j].id);
};
A.addScene = () => {
  const c = M.duplicateScene(S.project, S.project.sceneId);
  A.goScene(c.id, { instant: true });
  commit();
  toast(`${c.name} creada (copia de la anterior)`);
};
A.removeScene = async (id) => {
  if (S.project.scenes.length < 2) return toast("Debe quedar al menos una escena");
  const sc = S.project.scenes.find(s => s.id === id);
  if (!(await confirmDlg("Eliminar escena", `¿Eliminar «${sc.name}»?`, "Eliminar"))) return;
  const i = S.project.scenes.indexOf(sc);
  S.project.scenes.splice(i, 1);
  if (S.project.sceneId === id) S.project.sceneId = S.project.scenes[Math.max(0, i - 1)].id;
  changed({ panel: true }); commit();
};
A.renameScene = async (id) => {
  const sc = S.project.scenes.find(s => s.id === id);
  const n = await prompt("Nombre de la escena", sc.name);
  if (n && n.trim()) { sc.name = n.trim(); changed({ panel: true }); commit(); }
};

/* ---- salida ---- */
A.blackout = () => { S.blackout = !S.blackout; sendState(true); updateChrome(); renderPanel(); };
/** Saca lo que ve un proyector 3D por una pantalla: superficie a pantalla completa en todas las escenas. */
A.projectorToScreen = (pid, n = 1) => {
  const P = S.project, pr = P.stage3d.projectors.find(p => p.id === pid);
  if (!pr) return;
  let s = P.surfaces.find(x => P.scenes.some(sc => sc.looks[x.id]?.source?.type === "projector3d" && sc.looks[x.id].source.projectorId === pid));
  if (!s) {
    s = M.createQuad({ name: pr.name, corners: M.rectCorners(0, 0, P.width, P.height) });
    P.surfaces.push(s);
  }
  s.screen = n;
  for (const sc of P.scenes) sc.looks[s.id] = M.createLook({ type: "projector3d", projectorId: pid });
  pr.screen = n;
  // El proyector usa la resolución de la salida (mismo aspecto, sin deformar).
  if (pr.res[0] / pr.res[1] !== P.width / P.height) pr.res = [P.width, P.height];
  changed({ panel: true }); commit();
  toast(`«${pr.name}» sale por P${n}`);
};

/**
 * Holograma de pirámide: 4 vistas del objeto (frente, derecha, detrás, izquierda) en cruz
 * sobre la Pantalla 1, con la cabeza de cada vista hacia fuera. La pirámide transparente
 * va boca abajo en el centro de la pantalla.
 */
A.hologram = (pids) => {
  const P = S.project, W = P.width, H = P.height, c = Math.min(W, H) / 3, cx = W / 2, cy = H / 2;
  // Celdas: abajo (frente), derecha, arriba (detrás), izquierda; ángulo para que mire hacia fuera.
  const cells = [[cx - c / 2, cy + c / 2, 180], [cx + c / 2, cy - c / 2, -90], [cx - c / 2, cy - 1.5 * c, 0], [cx - 1.5 * c, cy - c / 2, 90]];
  pids.slice(0, 4).forEach((pid, i) => {
    const [x, y, deg] = cells[i];
    const s = M.createQuad({ name: `Holograma ${["frente", "derecha", "detrás", "izquierda"][i]}`, corners: M.rectCorners(x, y, c, c) });
    const pts = transformPoints(s.points, { x: x + c / 2, y: y + c / 2 }, 1, deg * Math.PI / 180);
    pts.forEach((q, k) => { s.points[k].x = q.x; s.points[k].y = q.y; });
    s.screen = 1;
    P.surfaces.push(s);
    for (const sc of P.scenes) { sc.looks[s.id] = M.createLook({ type: "projector3d", projectorId: pid }); sc.looks[s.id].fx.flipX = true; }
  });
  changed({ panel: true }); commit();
};

/** EMERGENCIA: salida segura inmediata (escena elegida o negro) y luces a su snapshot o apagadas. */
A.emergency = () => {
  S.emergency = !S.emergency;
  S.tr = null;
  sendState(true);
  link.send({ t: "project", project: outProject() });
  document.body.classList.toggle("emergency", !!S.emergency);
  updateChrome(); updatePerfHud();
  toast(S.emergency ? "EMERGENCIA activada" : "Emergencia desactivada", S.emergency ? "err" : "");
};
/** Modo actuación: pantalla limpia, sin ediciones accidentales ni avisos; prioridad a las salidas. */
A.togglePerfMode = (on = !S.perfMode) => {
  S.perfMode = !!on;
  document.body.classList.toggle("perfmode", S.perfMode);
  if (S.perfMode) {
    openTab(null); closeDialog(); setMode("edit"); S.sel = null; S.point = -1;
    S.prePerfPreview = { scale: S.previewScale, fps: S.previewFps };
    // La vista previa del editor se aligera para dejar la GPU a las salidas.
    S.previewScale = Math.min(S.previewScale || 1, 0.5); S.previewFps = 30;
  } else if (S.prePerfPreview) { S.previewScale = S.prePerfPreview.scale; S.previewFps = S.prePerfPreview.fps; }
  updateChrome(); updatePerfHud();
};
function updatePerfHud() {
  const hud = $("#perfhud");
  if (!hud) return;
  hud.classList.toggle("show", !!S.perfMode);
  if (!S.perfMode) return;
  const P = S.project, i = P.scenes.findIndex(s => s.id === P.sceneId), next = P.scenes[(i + 1) % P.scenes.length];
  hud.querySelector(".cue").textContent = `${i + 1}. ${P.scenes[i]?.name || ""}`;
  hud.querySelector(".next").textContent = next && P.scenes.length > 1 ? `Siguiente: ${next.name}` : "";
  hud.querySelector(".tc").textContent = fmtTc(S.tcNow, show.fps()) + `  ·  ${Math.round(fpsAvg)} fps`;
  hud.querySelector('[data-h="play"]').textContent = S.playing ? "⏸" : "▶";
  hud.querySelector('[data-h="black"]').classList.toggle("on", !!S.blackout);
  hud.querySelector('[data-h="emerg"]').classList.toggle("on", !!S.emergency);
}
setInterval(() => { if (S.perfMode) updatePerfHud(); }, 250);
function buildPerfHud() {
  const hud = h("div", { id: "perfhud" },
    h("div", { class: "info" }, h("b", { class: "cue" }), h("small", { class: "next" }), h("span", { class: "tc" })),
    h("div", { class: "acts" },
      h("button", { "data-h": "back", onclick: () => A.stepScene(-1) }, "◀ BACK"),
      h("button", { "data-h": "go", class: "go", onclick: () => A.stepScene(1) }, "GO ▶"),
      h("button", { "data-h": "play", onclick: () => A.togglePlay() }, "⏸"),
      h("button", { "data-h": "black", class: "warn", onclick: () => A.blackout() }, "APAGÓN"),
      h("button", { "data-h": "emerg", class: "danger", onclick: () => A.emergency() }, "EMERGENCIA"),
      h("button", { "data-h": "exit", class: "exit", title: "Mantén pulsado para salir del modo actuación" }, "Salir")));
  // Salir exige mantener pulsado 1 s: un toque accidental no rompe el show.
  const ex = hud.querySelector('[data-h="exit"]');
  let t = 0;
  ex.addEventListener("pointerdown", () => { ex.classList.add("hold"); t = setTimeout(() => { ex.classList.remove("hold"); A.togglePerfMode(false); }, 1000); });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) ex.addEventListener(ev, () => { clearTimeout(t); ex.classList.remove("hold"); });
  document.getElementById("app").append(hud);
}

A.setPattern = (p) => { S.pattern = S.pattern === p ? null : p; sendState(true); renderPanel(); };
/** Muestra (o quita) un patrón en todas las salidas sin alternar: lo usa la alineación de la cámara. */
A.showPattern = (p) => { S.pattern = p || null; sendState(true); };

/* ======================================================================
   Medios
   ====================================================================== */
async function makeThumb(rt) {
  const c = document.createElement("canvas");
  c.width = 192; c.height = 120;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, 192, 120);
  try {
    if (rt.kind === "video") {
      const v = rt.el;
      await new Promise(res => {
        const t = Math.min(1, (v.duration || 2) / 3);
        v.addEventListener("seeked", res, { once: true });
        setTimeout(res, 1500);
        try { v.currentTime = t; } catch { res(); }
      });
    }
    rt.frameKey?.(0);
    const src = drawable(rt.source(0));
    const w = rt.width || 192, hh = rt.height || 120, k = Math.max(192 / w, 120 / hh);
    ctx.drawImage(src, (192 - w * k) / 2, (120 - hh * k) / 2, w * k, hh * k);
    if (rt.kind === "video") rt.el.currentTime = 0;
  } catch {}
  return c.toDataURL("image/jpeg", 0.7);
}

/* Optimización automática de video al importar (versión de escritorio, con ffmpeg).
   En Android la hace la parte nativa antes de entregar el archivo. */
const OPT_KEY = "lumamap:autoOptimize";
app.autoOptimize = () => { try { return localStorage.getItem(OPT_KEY) !== "0"; } catch { return true; } };
app.setAutoOptimize = (on) => { try { localStorage.setItem(OPT_KEY, on ? "1" : "0"); } catch {} native?.setAutoOptimize?.(on); };
let progressHooked = false;
async function optimizeIfNeeded(file) {
  const D = window.LumaDesktop;
  if (!D?.optimizeVideo || !app.autoOptimize()) return file;
  if (!progressHooked) {
    progressHooked = true;
    D.onVideoProgress(({ pct }) => toast(`Optimizando video… ${Math.round(pct * 100)} %`));
  }
  toast(`Analizando ${file.name}…`);
  try {
    const r = await D.optimizeVideo(file, { width: S.project.width, height: S.project.height });
    if (!r.url) return file;
    const blob = await (await fetch(r.url)).blob();
    D.releaseVideo(r.url);
    const name = file.name.replace(/\.[^.]+$/, "") + ".mp4";
    const out = new File([blob], name, { type: "video/mp4" });
    const saved = file.size ? Math.round((1 - out.size / file.size) * 100) : 0;
    toast(`Video optimizado en ${(r.ms / 1000).toFixed(1)} s · ${r.reason}${saved > 0 ? ` · ${saved} % más liviano` : ""}`);
    return out;
  } catch (e) {
    toast("No se pudo optimizar, se usa el original: " + e.message, "err");
    return file;
  }
}

/** Guarda un archivo en la biblioteca (IndexedDB) y crea su reproductor. id: el de una entrada que ya existe (cola de conversión). */
async function importOne(file, id = null) {
  const kind = kindOf(file.type, file.name);
  if (!kind) throw new Error(`Formato no soportado: ${file.name}`);
  const rec = { id: id || M.uid("med"), name: file.name, kind, mime: file.type, blob: file, size: file.size };
  const rt = await createRuntime(rec);
  rec.kind = rt.kind === "anim" ? "image" : rt.kind;
  if (rt.hap) rec.codec = "hap";
  rec.width = rt.width; rec.height = rt.height; rec.duration = rt.duration || 0;
  rec.thumb = await makeThumb(rt);
  await Store.putMedia(rec);
  pool.add(rt);
  const meta = { id: rec.id, name: rec.name, kind: rt.kind, mime: rec.mime, width: rec.width, height: rec.height, duration: rec.duration, size: rec.size, thumb: rec.thumb, ...(rt.hap ? { codec: rt.hap } : {}) };
  const cur = id && S.project.media.find(m => m.id === id);
  if (cur) Object.assign(cur, meta); else S.project.media.push(meta);
  link.send({ t: "media", id: rec.id });
  return rec;
}

async function importMediaFiles(files) {
  const added = [];
  for (let file of files) {
    // HAP (.mov de Resolume, MadMapper…): se queda HAP. Convertirlo a H.264 le quitaría lo bueno
    // (la GPU lo descomprime sola); lo reproduce happlay.js.
    const hap = /\.mov$/i.test(file.name) ? await hapInfo(file) : null;
    if (hap) {
      toast(`Importando ${file.name} (${hap.name}, ${hap.width}×${hap.height}, sin convertir)…`);
      try { added.push(await importOne(file)); } catch (e) { toast(e.message || String(e), "err"); }
      continue;
    }
    // Escritorio: lo pesado o en otro formato entra ya y se convierte en segundo plano (convqueue.js).
    const heavy = kindOf(file.type, file.name) === "video" || IMAGE_CONVERT.test(file.name);
    if (heavy && canConvert() && app.autoOptimize()) {
      const q = await maybeQueue(file, { width: S.project.width, height: S.project.height }, () => M.uid("med"));
      if (q) { added.push(q); toast(`${file.name}: se convierte en segundo plano (ya está en la biblioteca)`); continue; }
    } else if (kindOf(file.type, file.name) === "video") file = await optimizeIfNeeded(file);
    toast(`Importando ${file.name}…`);
    try { added.push(await importOne(file)); }
    catch (e) { toast(e.message || String(e), "err"); }
  }
  return added;
}
setupQueue(app, { finish: (id, file) => importOne(file, id) });
/** Importa un archivo a la biblioteca (lo usan, por ejemplo, las grabaciones del editor de redes). */
app.importFile = (file) => importOne(file);
app.openMediaLibrary = (o) => openMediaLibrary(app, o);

/** Importa y coloca: sobre la superficie seleccionada o en una nueva con la proporción del archivo. */
A.importMedia = async (target = "auto") => {
  const files = await pickFiles("#fileMedia");
  if (!files.length) return;
  const added = await importMediaFiles(files);
  if (!added.length) return;
  const first = added[0];
  if (target === "library") { changed({ panel: true }); commit(); toast(`${added.length} archivo(s) en la biblioteca`); return; }
  const l = lookSel();
  // Editando una pantalla (P1, P2…): el archivo va a su superficie y sale solo por ella.
  const inScreen = S.viewScreen && surf()?.screen === S.viewScreen;
  if (l && (target !== "new" || inScreen)) {
    l.source.type = "media"; l.source.mediaId = first.id;
    if (inScreen) { changed({ panel: true }); commit(); toast(`Listo · sale en P${S.viewScreen}`); return; }
  } else {
    const c = viewCenter(), hgt = S.project.height * 0.5, ar = (first.width || 16) / (first.height || 9);
    const s = M.createQuad({ name: uniqueName(first.name.replace(/\.[^.]+$/, "").slice(0, 24) || "Video"), corners: M.rectCorners(c.x - hgt * ar / 2, c.y - hgt / 2, hgt * ar, hgt) });
    addSurf(S.project, s, { type: "media", mediaId: first.id });
    select(s.id);
  }
  changed({ panel: true }); commit();
  toast(added.length > 1 ? `${added.length} archivos importados` : "Listo · ajusta las esquinas a la pared");
};

/**
 * Añade un GIF descargado (Buscar GIF animado). mode: "go" = entra ya con fundido en la
 * superficie · "next" = queda preparado · "layer" = capa nueva encima · "library".
 */
A.addGif = async (file, { mode = "layer", surfaceId = S.sel, credit = "" } = {}) => {
  const [rec] = await importMediaFiles([file]);
  if (!rec) return null;
  const med = S.project.media.find(m => m.id === rec.id);
  if (med && credit) med.credit = credit;
  const target = S.project.surfaces.find(s => s.id === surfaceId);
  if ((mode === "go" || mode === "next") && target) {
    A.setNext(target.id, { source: { type: "media", mediaId: rec.id }, fit: "cover" });
    if (mode === "go") { if (!S.playing) A.togglePlay(); A.go(target.id); }
    return mode === "go" ? `GIF en «${target.name}»` : `GIF preparado: pulsa GO en «${target.name}»`;
  }
  if (mode === "library") { changed({ panel: true }); commit(); return "GIF en la biblioteca"; }
  // Capa nueva encima, a un tercio de la proyección, centrada y con la proporción del GIF.
  const c = viewCenter(), hgt = S.project.height / 3, ar = (rec.width || 1) / (rec.height || 1);
  const s = M.createQuad({ name: uniqueName("GIF " + rec.name.replace(/\.[^.]+$/, "").slice(0, 18)), corners: M.rectCorners(c.x - hgt * ar / 2, c.y - hgt / 2, hgt * ar, hgt) });
  addSurf(S.project, s, { type: "media", mediaId: rec.id });
  if (!S.playing) A.togglePlay();
  select(s.id);
  changed({ panel: true }); commit();
  return "GIF añadido encima · arrástralo o mueve sus esquinas";
};
A.searchGifs = (opts = {}) => openGifSearch(app, opts);
/** Asistente de holograma (escenario como Tupac, tela/tul o pirámide; 1-4 proyectores). */
A.hologramWizard = (preset = {}) => openHologram(app, preset);
/** «Crear objeto 3D»: opts.prompt («un carro rojo») lo crea al abrir. */
A.create3D = (opts = {}) => openCreate3D(app, opts);
/**
 * Proyecta un objeto 3D. look = fuente model3d. mode: "new" (superficie nueva centrada),
 * "sel" (la superficie elegida) o "space3d" (al espacio 3D, para mapearlo con proyectores).
 */
A.add3DObject = async (look, mode = "new") => {
  const P = S.project, name = look.model?.name || "Objeto 3D";
  if (mode === "space3d") {
    const st = await ensure3d(app);
    const file = new File([exportOBJ(look.model)], `${name.replace(/[^\wáéíóúñ -]+/gi, "").trim() || "Objeto"}.obj`, { type: "model/obj" });
    await st.importModel(file);
    openTab("3d");
    changed({ panel: true }); commit();
    toast(`«${name}» en el espacio 3D: pon animaciones en sus caras y elige 1-4 proyectores`);
    return;
  }
  const l = mode === "sel" ? lookSel() : null;
  if (l) { l.source = { ...l.source, ...look }; select(S.sel); }
  else {
    const c = viewCenter(), hh = P.height * 0.7, ww = Math.min(P.width * 0.7, hh * 4 / 3);
    const s = M.createQuad({ name: uniqueName(name.slice(0, 24)), corners: M.rectCorners(c.x - ww / 2, c.y - hh / 2, ww, hh) });
    addSurf(P, s, look);
    select(s.id);
  }
  if (!S.playing) A.togglePlay();
  changed({ panel: true }); commit();
  toast(`🧊 «${name}» proyectándose · arrastra sus esquinas para colocarlo`);
};

A.removeMedia = async (id) => {
  const m = S.project.media.find(x => x.id === id);
  if (!m) return;
  const used = M.usedMediaIds(S.project).has(id);
  if (!(await confirmDlg("Quitar de la biblioteca", used ? `«${m.name}» se usa en alguna superficie. ¿Quitarlo igualmente?` : `¿Quitar «${m.name}»?`, "Quitar"))) return;
  S.project.media = S.project.media.filter(x => x.id !== id);
  cancelJob(id);
  for (const sc of S.project.scenes) for (const l of Object.values(sc.looks))
    if (l.source.mediaId === id) { l.source.mediaId = null; l.source.type = "none"; }
  pool.remove(id); renderer.releaseTexture("m:" + id);
  changed({ panel: true }); commit();
};

function pickFiles(sel) {
  // Android optimiza los videos al elegirlos: necesita saber el tamaño de la salida.
  if (sel === "#fileMedia") { native?.setVideoTarget?.(S.project.width, S.project.height); native?.setAutoOptimize?.(app.autoOptimize()); }
  return new Promise((resolve) => {
    const input = $(sel);
    input.value = "";
    const onChange = () => { input.removeEventListener("change", onChange); resolve([...input.files]); };
    input.addEventListener("change", onChange);
    input.click();
  });
}
app.pickFiles = pickFiles;

/* ======================================================================
   Proyectos: guardar, abrir, exportar, importar
   ====================================================================== */
A.save = async (asNew = false) => {
  let name = S.project.name;
  const before = name;
  if (asNew) {
    const n = await prompt("Guardar como", name + " copia");
    if (!n) return;
    name = S.project.name = n.trim();
  }
  try {
    await Store.saveProject(name, savable());
    storageOk();
    changed();
    toast(`Guardado «${name}»`);
  } catch (e) { S.project.name = before; toast("No se pudo guardar: " + e.message, "err"); }
};

A.open = async () => {
  let list = [], readErr = null;
  try { list = await Store.listProjects(); } catch (e) { readErr = e; }
  const body = h("div", { class: "list" });
  if (readErr) body.append(h("p", { class: "hint err" }, `No se pudieron leer los proyectos guardados (${readErr?.message || readErr}). Puede que el almacenamiento esté bloqueado o lleno: exporta tu proyecto para no perderlo.`));
  else if (!list.length) body.append(h("p", { class: "hint" }, "Aún no hay proyectos guardados. Usa Menú → Guardar."));
  for (const p of list) {
    body.append(h("div", { class: "item" },
      h("div", { class: "badge", html: icon("folder") }),
      h("div", { class: "name" }, p.name, h("small", {}, `${p.surfaces} superficies · ${p.scenes} escenas · ${new Date(p.savedAt).toLocaleString()}`)),
      btn({ label: "Abrir", kind: "primary", onClick: async () => { closeDialog(); await openSaved(p.name); } }),
      btn({ ic: "trash", kind: "icon", title: "Eliminar", onClick: async (e) => {
        const row = e.target.closest(".item");
        try { await Store.deleteProject(p.name); row.remove(); }
        catch (err) { toast(`No se pudo eliminar «${p.name}»: ${err?.message || err}`, "err"); }
      } })));
  }
  await dialog({ title: "Abrir proyecto", content: body, wide: true });
};

/** Guarda el proyecto actual antes de reemplazarlo (nada se pierde). Si no se puede guardar
 *  (disco o almacenamiento lleno), lo dice y pregunta antes de seguir: devuelve false si no. */
async function keepCurrent() {
  if (!S.project.surfaces.length) return true;
  try { await Store.saveProject(S.project.name, savable()); return true; }
  catch (e) {
    return confirmDlg("No se pudo guardar el proyecto actual",
      `«${S.project.name}» no se pudo guardar (${e?.message || "almacenamiento lleno o bloqueado"}). Si sigues, se pierde lo que no estaba guardado. Puedes cancelar y exportarlo antes (Menú → Exportar proyecto .lumamap).`,
      "Seguir sin guardar");
  }
}
app.openSavedForTest = (n) => openSaved(n);   // pruebas
/** Abre un proyecto guardado; si no está o está dañado, lo dice. */
async function openSaved(name) {
  let doc = null;
  try { doc = await Store.loadProject(name); }
  catch (e) { toast(`No se pudo abrir «${name}»: ${e?.message || e}`, "err"); return false; }
  if (!doc) { toast(`No se pudo abrir «${name}»: no se encontró o está dañado`, "err"); return false; }
  if (!(await keepCurrent())) return false;
  setProject(doc); toast(`Abierto «${name}»`);
  return true;
}

A.newProject = async () => {
  const pick = await startScreen({ title: "Nuevo proyecto" });
  if (pick) await startFrom(pick);
};
A.home = () => A.newProject();
app.renameProject = () => renameProject();

/** Un nombre que aún no existe: «Mi proyecto 1», «Mi proyecto 2»… */
async function freshName() {
  const used = new Set((await Store.listProjects().catch(() => [])).map(p => p.name));
  used.add(S.project.name);
  let i = 1; while (used.has(`Mi proyecto ${i}`)) i++;
  return `Mi proyecto ${i}`;
}

/** Plantillas del inicio, por categorías (el id es la plantilla o una acción del inicio). */
const START_GROUPS = [
  ["Empezar rápido", "Lo más sencillo: una superficie y a proyectar.", [
    { id: "screen", label: "Pantalla", ic: "screen", desc: "Una superficie con 4 esquinas para ajustar a la pared" },
    { id: "anim", label: "Animación con forma", ic: "star", desc: "Elige una forma (círculo, corazón, estrella…) y una animación" },
    { id: "draw", label: "Dibujar en la pared", ic: "pen", desc: "Lienzo a pantalla completa con pinceles de neón" },
    { id: "blank", label: "Vacío", ic: "plus", desc: "Empieza desde cero" }]],
  ["Objetos y edificios", "Para mapear volúmenes reales.", [
    { id: "cube", label: "Cubo 3D", ic: "cube", desc: "Tres caras de una caja (arriba, izquierda, derecha)" },
    { id: "facade", label: "Fachada", ic: "building", desc: "Ventanas y paredes de un edificio" },
    { id: "stage", label: "Escenario", ic: "stage", desc: "Fondo y laterales de un escenario" }]],
  ["Formas 3D", "Objetos ya armados: solo ajusta sus esquinas al objeto real y cambia los colores.",
    Obj3D.OBJECT_KEYS.filter(k => k !== "cube").map(k => ({ id: "obj:" + k, label: Obj3D.OBJECTS_3D[k].name, img: Obj3D.objectIcon(k), desc: Obj3D.OBJECTS_3D[k].desc }))],
  ["Especiales", "Varias pantallas y efectos de sala.", [
    { id: "mosaic", label: "Varias pantallas", ic: "grid", desc: "Un HDMI con algo distinto en cada pantalla (mosaico)" },
    { id: "holo", label: "Holograma", ic: "body", desc: "Asistente para holograma con tela o pirámide" }]],
];

/**
 * Inicio: nombre del proyecto, plantillas por categorías, recientes y tutorial.
 * Devuelve { tpl, name } | { open } | { learn, name } | { import: true } | null.
 */
function startScreen({ title = "Inicio", first = false } = {}) {
  // La ventana sale al momento; el nombre libre y los recientes se rellenan al leer los guardados.
  const name = h("input", { type: "text", class: "text-in", value: "Mi proyecto 1", maxlength: 60, "aria-label": "Nombre del proyecto" });
  let typed = false;
  name.addEventListener("input", () => { typed = true; });
  freshName().then((n) => { if (!typed) name.value = n; });
  const nm = () => (name.value || "").trim() || "Mi proyecto";
  name.addEventListener("keydown", (e) => { if (e.key === "Enter") closeDialog({ tpl: "screen", name: nm() }); });
  const content = h("div", { class: "start" });
  if (first) content.append(
    h("div", { class: "welcome-hero" }, h("div", { class: "logo" }, "LumaMap"), h("p", {}, "Video mapping fácil: elige, ajusta las esquinas y proyecta")),
    h("div", { class: "steps" },
      h("div", {}, h("b", {}, "1"), "Elige una plantilla"), h("div", {}, h("b", {}, "2"), "Ajusta las esquinas"),
      h("div", {}, h("b", {}, "3"), "Pon contenido"), h("div", {}, h("b", {}, "4"), "Proyecta")));
  content.append(
    h("label", { class: "start-name" }, h("span", {}, "1 · Nombre del proyecto"), name),
    h("div", { class: "start-learn" },
      btn({ label: "🎓 Ver el tutorial", kind: "primary", onClick: () => closeDialog({ learn: true, name: nm() }) }),
      h("small", { class: "hint" }, "Paso a paso, con actividades cortas. Funciona sin IA. También en ☰ → Tutorial.")),
    h("p", { class: "start-step" }, "2 · Elige con qué empezar"));
  for (const [gt, gd, items] of START_GROUPS)
    content.append(h("div", { class: "start-group" }, h("h4", {}, gt), h("small", { class: "hint" }, gd),
      tiles(items, { onPick: (id) => closeDialog({ tpl: id, name: nm() }), cols: 4 })));
  const more = h("div", { class: "start-group" }, h("h4", {}, "O sigue con uno guardado"));
  const list = h("div", { class: "list" });
  Store.listProjects().catch((e) => { list.append(h("p", { class: "hint err" }, `No se pudieron leer los proyectos guardados (${e?.message || e}).`)); return null; }).then((all) => {
    if (!all) return;
    const recent = all.slice(0, 4);
    for (const p of recent) list.append(h("div", { class: "item" },
      h("div", { class: "badge", html: icon("folder") }),
      h("div", { class: "name" }, p.name, h("small", {}, `${p.surfaces} superficies · ${new Date(p.savedAt).toLocaleDateString()}`)),
      btn({ label: "Abrir", onClick: () => closeDialog({ open: p.name }) })));
    if (!recent.length) list.append(h("p", { class: "hint" }, "Aún no hay proyectos guardados. Se guardan solos al empezar otro."));
  });
  more.append(list, h("div", { class: "row" },
    btn({ label: "📂 Ver todos los guardados", kind: "small", onClick: () => closeDialog({ openList: true }) }),
    btn({ label: "Abrir archivo .lumamap", kind: "small", onClick: () => closeDialog({ import: true }) })));
  content.append(more);
  if (!first) content.append(h("p", { class: "hint" }, "El proyecto actual se guarda solo; lo encuentras en «O sigue con uno guardado»."));
  return dialog({ title, content, buttons: [], wide: true });
}

/** Aplica lo elegido en el inicio. */
async function startFrom(pick) {
  if (pick.open) { await openSaved(pick.open); return; }
  if (pick.openList) return A.open();
  if (pick.import) return A.importProject();
  const tpl = pick.learn ? "blank" : pick.tpl;
  if (!(await keepCurrent())) return;
  const objKind = String(tpl || "").startsWith("obj:") ? tpl.slice(4) : null;
  const doc = M.TEMPLATES[M.TEMPLATES[tpl] ? tpl : "blank"].build();
  if (objKind) { Obj3D.addObject3D(doc, objKind); doc.name = Obj3D.OBJECTS_3D[objKind]?.name || doc.name; }
  doc.name = pick.name || doc.name;
  setProject(doc);
  toast(`Proyecto «${S.project.name}» creado`);
  if (pick.learn) setTimeout(() => app.startTutorial({ restart: true }), 50);
  else if (tpl === "holo") setTimeout(() => A.hologramWizard(), 50);
  else if (tpl === "draw") openTab("draw");
  else if (tpl === "anim") { S.sel = null; openTab("anim"); }
  else if (tpl === "mosaic") import("./whatsnew.js").then(m => m.goToSection(app, "output", "un solo HDMI"));
  else openTab("add");
}

async function exportProject() {
  toast("Preparando archivo…");
  const media = [];
  for (const m of S.project.media) {
    const rec = await Store.getMedia(m.id);
    if (rec?.blob) media.push({ ...m, dataUrl: await Store.blobToDataURL(rec.blob) });
  }
  const P = savable();
  const doc = { format: "lumamap", version: M.VERSION, exportedAt: new Date().toISOString(), project: { ...P, media: P.media.map(({ thumb, ...m }) => m) }, media };
  const text = JSON.stringify(doc);
  const name = (S.project.name || "proyecto").replace(/[^\w\- áéíóúñÁÉÍÓÚÑ]/g, "_") + ".lumamap";
  if (native?.saveBegin) {
    native.saveBegin(name, "application/json");
    const CH = 512 * 1024;
    for (let i = 0; i < text.length; i += CH) native.saveChunk(text.slice(i, i + CH));
    native.saveEnd();
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = h("a", { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast("Proyecto exportado con sus medios");
}
A.exportProject = () => exportProject().catch(e => toast("Error al exportar: " + e.message, "err"));

A.importProject = async () => {
  const [file] = await pickFiles("#fileProject");
  if (file) await openProjectFile(file);
};
/** Abre un proyecto (.lumamap o .json): elegido en el menú o soltado sobre la ventana. */
async function openProjectFile(file) {
  try {
    const json = JSON.parse(await file.text());
    const doc = json.format === "lumamap" ? json.project : json;
    const media = json.format === "lumamap" ? json.media : (json.media || []);
    const metas = [];
    for (const m of media || []) {
      if (!m.dataUrl) continue;
      const blob = Store.dataURLToBlob(m.dataUrl);
      const rec = { id: m.id, name: m.name, kind: m.kind, mime: m.mime || blob.type, blob, width: m.width, height: m.height, duration: m.duration, size: blob.size };
      try {
        const rt = await createRuntime(rec);
        rec.thumb = await makeThumb(rt);
        pool.remove(rec.id); pool.add(rt);
      } catch {}
      await Store.putMedia(rec);
      metas.push({ id: rec.id, name: rec.name, kind: rec.kind, mime: rec.mime, width: rec.width, height: rec.height, duration: rec.duration, size: rec.size, thumb: rec.thumb });
    }
    doc.media = metas;
    if (!(await keepCurrent())) return;
    setProject(doc);
    for (const m of metas) link.send({ t: "media", id: m.id });
    toast(`Importado «${S.project.name}»`);
  } catch (e) {
    toast("No se pudo importar: " + e.message, "err");
  }
}

A.setResolution = async () => {
  const P = S.project;
  const groups = M.RESOLUTIONS.map(g => ({ ...g, list: [...g.list] }));
  const extra = [];
  const ext = native?.externalSize ? native.externalSize() : "";
  if (ext && /^\d+x\d+$/.test(ext)) { const [w, hh] = ext.split("x").map(Number); extra.push([w, hh, "Proyector conectado"]); }
  const scr = [Math.round(screen.width * DPR()), Math.round(screen.height * DPR())].sort((a, b) => b - a);
  extra.push([scr[0], scr[1], "Esta pantalla"]);
  groups.unshift({ group: "Tus pantallas", list: extra });
  const wIn = h("input", { type: "number", class: "text-in", min: 64, max: 16384, value: P.width });
  const hIn = h("input", { type: "number", class: "text-in", min: 64, max: 16384, value: P.height });
  const content = h("div", {},
    h("p", { class: "hint" }, `Actual: ${P.width}×${P.height}. Usa la resolución nativa del proyector para la máxima nitidez; con varios proyectores, la suma de todos. Las superficies se reescalan solas.`),
    ...groups.map(g => h("div", {}, h("h4", { class: "res-group" }, g.group),
      tiles(g.list.map(([w, hh, label]) => ({ id: `${w}x${hh}`, label: `${label} · ${w}×${hh}`, ic: "screen" })), { value: `${P.width}x${P.height}`, onPick: (id) => closeDialog(id), cols: 2 }))),
    h("h4", { class: "res-group" }, "Personalizada"),
    h("div", { class: "row" }, wIn, h("span", {}, "×"), hIn,
      btn({ label: "Usar", kind: "primary", onClick: () => closeDialog(`${Math.round(+wIn.value)}x${Math.round(+hIn.value)}`) })));
  const pick = await dialog({ title: "Resolución de la composición", content, buttons: [{ label: "Cancelar", value: null }], wide: true });
  if (!pick) return;
  const [w, hh] = pick.split("x").map(Number);
  A.applyResolution(w, hh);
};
/** Cambia la resolución reescalando las superficies (lo usan el diálogo y el asistente). */
A.applyResolution = (w, hh) => {
  const P = S.project;
  if (!(w >= 64 && hh >= 64 && w <= 16384 && hh <= 16384)) { toast("Resolución no válida (64 a 16384 px)", "err"); return "Resolución no válida"; }
  const kx = w / P.width, ky = hh / P.height;
  for (const s of P.surfaces) s.points = s.points.map(p => ({ x: p.x * kx, y: p.y * ky }));
  P.width = w; P.height = hh;
  renderer.meshCache.clear();
  fitView(); changed({ panel: true }); commit();
  const fit = renderer.fitScale(w, hh, 1);
  const msg = fit < 1 ? `Resolución ${w}×${hh} · tu GPU dibuja a ${Math.round(w * fit)}×${Math.round(hh * fit)} como máximo` : `Resolución ${w}×${hh}`;
  toast(msg);
  return msg;
};

A.detectFromPhoto = async () => {
  const [file] = await pickFiles("#filePhoto");
  if (!file) return;
  try {
    const quads = await detectFromImageFile(file);
    if (!quads.length) return toast("No se encontraron superficies claras. Prueba otra foto con buen contraste.", "err");
    const P = S.project;
    quads.slice(0, 6).forEach((q, i) => {
      const s = M.createQuad({ name: uniqueName("Detectada " + (i + 1)), corners: q.points.map(p => [p.x * P.width, p.y * P.height]) });
      addSurf(P, s, { type: "gen", gen: "calib" });
      S.sel = s.id;
    });
    changed({ panel: true }); commit();
    toast(`${Math.min(6, quads.length)} superficie(s) detectada(s) · ajústalas a mano`);
  } catch (e) { toast(e.message, "err"); }
};

/* ---- foto / cámara de referencia (solo en el editor) ---- */
A.refPhoto = async () => {
  const [file] = await pickFiles("#filePhoto");
  if (!file) return;
  if (S.ref.url) URL.revokeObjectURL(S.ref.url);
  S.ref.url = URL.createObjectURL(file);
  $("#refImg").src = S.ref.url;
  renderPanel(); toast("Foto de referencia: dibuja encima las formas de la pared");
};
A.refClear = () => {
  if (S.ref.url) URL.revokeObjectURL(S.ref.url);
  S.ref.url = null; $("#refImg").removeAttribute("src");
  if (S.ref.camera) A.refCamera(false);
  renderPanel();
};
A.refCamera = async (on) => {
  try {
    if (on) { const cam = await getCamera(); $("#refCam").srcObject = cam.stream; $("#refCam").play().catch(() => {}); }
    else { $("#refCam").srcObject = null; if (!S.project.scenes.some(sc => Object.values(sc.looks).some(l => l.source.type === "camera" || l.source.type === "body")) && !(S.project.settings.sensors || []).length) stopCamera("default"); }
    S.ref.camera = on;
  } catch (e) { toast("Cámara no disponible: " + e.message, "err"); S.ref.camera = false; }
  renderPanel();
};

/* ======================================================================
   Audio y MIDI
   ====================================================================== */
A.toggleMic = async () => {
  try {
    if (audio.active) audio.stop();
    else {
      await audio.start();
      const R = S.project.settings.react;
      if (!R.enabled) { R.enabled = true; changed(); commit(); }
    }
    toast(audio.active ? (audio.fellBack ? "No se encontró el micrófono elegido (¿desenchufado u ocupado por otra app?): se usa el predeterminado" : "Micrófono activo · todo el mapping sigue el ritmo") : "Micrófono apagado (pulso por BPM)", audio.fellBack ? "warn" : "");
  } catch (e) { toast("Micrófono no disponible: " + e.message, "err"); }
  renderPanel();
};
/* ---- Show con una canción: suena desde la app, el mapping la sigue y las escenas cambian en su sitio ---- */
let song = null;   // { el, url, name }
A.loadSong = (file) => {
  A.stopSong();
  const el = new Audio(); const url = URL.createObjectURL(file);
  el.src = url; el.preload = "auto";
  song = { el, url, name: file.name.replace(/\.[^.]+$/, "") };
  el.addEventListener("ended", () => { S.songShow = null; toast("Fin de la canción"); updateChrome(); });
  return song;
};
/** Empieza el show: canción desde el principio y cada escena en el segundo exacto de su parte. */
A.playSongShow = async (ids, starts) => {
  if (!song) return toast("Elige primero una canción", "err");
  try { await audio.startElement(song.el); } catch (e) { console.warn(e); }
  const R = S.project.settings.react; R.enabled = true;
  S.project.settings.autoAdvance = false;   // manda la canción, no el reloj
  S.songShow = { ids, starts };
  song.el.currentTime = 0;
  A.goScene(ids[0]);
  if (!S.playing) A.togglePlay();
  await song.el.play().catch((e) => toast("No se pudo reproducir: " + e.message, "err"));
  changed({ panel: true });
};
A.stopSong = () => { if (!song) return; song.el.pause(); if (audio.element === song.el) audio.stop(); URL.revokeObjectURL(song.url); song = null; S.songShow = null; };
A.songState = () => song ? { name: song.name, playing: !song.el.paused, time: song.el.currentTime, duration: song.el.duration || 0 } : null;
A.tap = () => { const bpm = audio.tap(); S.project.settings.bpm = bpm; changed(); return bpm; };
A.scaleTempo = (k) => { const b = audio.scaleTempo(k); S.project.settings.bpm = Math.round(b); changed(); toast(`${Math.round(b)} BPM`); };
A.setBpm = (v) => { S.project.settings.bpm = Math.round(audio.setBpm(Math.round(v))); changed(); toast(`${S.project.settings.bpm} BPM`); };
/** Activa los controladores MIDI (detección automática y conexión en caliente). */
A.midi = async ({ quiet = false } = {}) => {
  const ok = await midi.start();
  if (!ok) { if (!quiet) toast(midi.error, "err"); return false; }
  params.feedback = (m, v) => midi.sendFeedback(m, v);
  const n = midi.ports().inputs.filter(p => p.state === "connected").length;
  if (!quiet) toast(n ? `MIDI activo · ${n} controlador(es) conectado(s)` : "MIDI activo · conecta un controlador (se detecta solo)");
  if (S.tab === "control") renderPanel();
  return true;
};
/** Mapa MIDI básico (el de LumaMap 2): notas 36-51 = escenas, 60-64 transporte, CC1 brillo, CC21 opacidad. */
A.loadBasicMidiMap = () => {
  const C = S.project.settings.control, add = (key, target, mode = "trigger") => C.mappings.push(M.normalizeMapping({ src: "midi", device: "*", key, target, mode, name: "Mapa básico" }));
  for (let i = 0; i < 16; i++) add("note:" + (36 + i), "scene/" + i);
  add("note:60", "global/play", "toggle"); add("note:62", "global/restart"); add("note:63", "global/next"); add("note:64", "global/prev");
  add("cc:1", "global/master", "absolute"); add("cc:21", "surf/sel/opacity", "absolute");
  app.paramMappingsChanged();
  toast("Mapa MIDI básico cargado (puedes editarlo en Control)");
};
/** Mapa listo para un mando: A = GO, B = anterior, X = play, Y = apagón, LB/RB = escenas, RT = bajar brillo… */
A.loadBasicPadMap = (device = "*") => {
  const C = S.project.settings.control;
  C.mappings = C.mappings.filter(m => !(m.src === "gamepad" && m.device === device && m.name === "Mapa de mando"));
  for (const m of basicPadMap(device)) C.mappings.push(M.normalizeMapping(m));
  app.paramMappingsChanged();
  toast(`${device === "*" ? "Todos los mandos" : device}: A = GO · B = anterior · X = play · Y = apagón · LB/RB = escenas · RT = bajar brillo`);
};
/** Mapa listo del MPK mini (pads → columnas, banco B → directo, perillas → brillo, capa y efectos). */
A.loadMpkMap = () => {
  loadMpkMap(app, M.normalizeMapping);
  if (liveOn()) drawCtlstrip();
  toast("Mapa MPK mini cargado: pads 1-8 lanzan las columnas, perillas = brillo, capa y efectos");
};
/** Modo directo (F9): la mesa de clips grande arriba, la vista y la salida debajo, y tu controlador en pantalla. */
const liveOn = () => document.body.classList.contains("live");
function drawCtlstrip() {
  renderCtlstrip(app, { onMap: () => A.loadMpkMap(), onEdit: () => { if (!S.pro) A.togglePro(); openTab("control"); } });
}
function setLive(on) {
  document.body.classList.toggle("live", on);
  try { localStorage.setItem("lumamap:live", on ? "1" : "0"); } catch {}
  const b = document.querySelector('#top [data-act="live"]');
  if (b) { b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
  if (on) {
    if (midi?.supported && !midi.active) A.midi({ quiet: true }).catch(() => {});
    drawCtlstrip();
  }
  renderBar();
  dispatchEvent(new Event("resize"));   // la vista cambia de tamaño
}
A.toggleLive = () => {
  if (!bigLayout()) return toast("El modo directo necesita una ventana grande (1100 × 640 o más)");
  setLive(!liveOn());
};
app.audio = () => audio;

/* ======================================================================
   Proyección
   ====================================================================== */
function outProject() {
  const P = S.project;
  return { ...P, media: P.media.map(m => ({ id: m.id, name: m.name, kind: m.kind })) };
}

function sendState(force = false) {
  const now = performance.now();
  if (!force && now - S.lastState < 33) return;
  S.lastState = now;
  link.send({
    t: "state", time: S.clock,
    state: {
      playing: S.playing, master: S.master, blackout: S.blackout, pattern: S.pattern, guides: S.guides,
      sel: S.sel, point: S.point, levels: { ...S.levels }, muted: S.muted, mods: S.mods || null,
      live: S.live ? { surfaceId: S.live.surfaceId, sceneId: S.live.sceneId, stroke: S.live.stroke } : null,
    },
  });
}

/** Capas a dibujar: la escena (y su transición) o, en EMERGENCIA, la escena segura (o negro). */
function currentLayers(project, now) {
  if (S.emergency) {
    const sc = project.scenes.find(x => x.id === project.settings.show.emergency.sceneId);
    return sc ? [{ scene: sc, alpha: 1 }] : [];
  }
  return sceneLayers(project, S.tr, now);
}

/* ----------------------------------------------------------------------
   Motor compartido para las ventanas de salida (ver output.js): leen el
   proyecto, el reloj y las fuentes ya decodificadas directamente de aquí.
   ---------------------------------------------------------------------- */
const hosted = new Map();   // pantalla -> ventana de salida enganchada
let hostCache = null;       // estado del fotograma actual (se construye una vez por fotograma)
function hostFrame() {
  if (hostCache) return hostCache;
  const now = performance.now();
  hostCache = {
    project: S.renderProject || S.project, time: S.clock, atime: S.atime, levels: S.levels,
    layers: currentLayers(S.renderProject || S.project, now),
    state: {
      playing: S.playing, master: S.renderMaster ?? S.master, blackout: S.blackout, pattern: S.pattern, guides: S.guides,
      sel: S.sel, point: S.point, muted: true,
      live: S.live ? { surfaceId: S.live.surfaceId, sceneId: S.live.sceneId, stroke: S.live.stroke } : null,
    },
  };
  return hostCache;
}
window.__lumaHost = {
  get comp() { return comp; },
  attach(screen, win) {
    hosted.set(screen, win);
    if (screen === 1 && !S.output && !native) S.output = "window";
    updateChrome();
  },
  detach(screen, win) { if (hosted.get(screen) === win) hosted.delete(screen); },
  frame: () => hostFrame(),
};
/** ¿Hay una salida que reproduce el sonido por su cuenta? (entonces el editor calla para no duplicarlo) */
function outputPlaysAudio() {
  if (S.output === "native") return true;
  if (S.output === "window") { const w = hosted.get(1); return !(w && !w.closed); }
  return false;
}

function onLinkMsg(m) {
  if (m.t === "hello") {
    link.send({ t: "project", project: outProject() });
    sendState(true);
    if (!S.output && !native) S.output = "window";
    updateChrome();
  }
}

A.projectionSheet = () => openTab("output");

A.projectExternal = () => {
  if (!native) return;
  if (S.output === "native") { native.stopExternal(); S.output = null; updateChrome(); renderPanel(); return; }
  if (native.startExternal()) {
    S.output = "native";
    native.keepScreenOn?.(true);
    toast("Proyectando en la pantalla externa");
  } else toast("No hay pantalla externa. Conecta el proyector por HDMI / USB-C.", "err");
  updateChrome(); renderPanel();
};

A.openWindow = (n = 1) => {
  if (typeof n !== "number" || n < 1) n = 1;
  if (n > 1) {
    S.outWins = S.outWins || {};
    const w = S.outWins[n];
    if (w && !w.closed) { w.focus(); return; }
    S.outWins[n] = window.open(`output.html?screen=${n}`, `lumamap-output-${n}`, "popup,width=1280,height=720");
    if (!S.outWins[n]) return toast("El navegador bloqueó la ventana emergente. Permite ventanas emergentes.", "err");
    if (!S.project.surfaces.some(x => x.screen === n)) toast(`Pantalla ${n} abierta: en «En vivo» elige qué superficies salen por P${n}`);
    return;
  }
  if (S.outWin && !S.outWin.closed) { S.outWin.focus(); return; }
  S.outWin = window.open("output.html?screen=1", "lumamap-output", "popup,width=1280,height=720");
  if (!S.outWin) return toast("El navegador bloqueó la ventana emergente. Permite ventanas emergentes.", "err");
  S.output = "window";
  toast("Arrastra la ventana al proyector y pulsa «Pantalla completa»");
  updateChrome();
};

A.projectHere = async (on = true) => {
  S.projecting = on;
  document.body.classList.toggle("projecting", on);
  if (on) {
    S.preMode = S.mode; setMode("preview");
    try { await document.documentElement.requestFullscreen?.(); } catch {}
    native?.setImmersive?.(true); native?.keepScreenOn?.(true);
    showProjbar();
    toast("Pantalla completa · toca para ver controles");
  } else {
    S.guides = false;
    setMode("edit");
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    native?.setImmersive?.(false);
    if (!S.output) native?.keepScreenOn?.(false);
  }
  fitView();
  updateChrome();
};

let projbarTimer = 0;
function showProjbar() {
  const bar = $("#projbar");
  bar.innerHTML = "";
  bar.append(
    btn({ ic: S.playing ? "pause" : "play", kind: "", onClick: () => { A.togglePlay(); showProjbar(); } }),
    btn({ ic: "left", onClick: () => { A.stepScene(-1); showProjbar(); } }),
    btn({ ic: "right", onClick: () => { A.stepScene(1); showProjbar(); } }),
    Object.assign(btn({ ic: "shape", title: "Ajustar en vivo", onClick: () => { S.guides = !S.guides; setMode(S.guides ? "edit" : "preview"); showProjbar(); } }), { className: S.guides ? "on" : "" }),
    btn({ ic: "close", title: "Salir", onClick: () => A.projectHere(false) }));
  bar.classList.add("show");
  clearTimeout(projbarTimer);
  projbarTimer = setTimeout(() => bar.classList.remove("show"), 3500);
}

/* ======================================================================
   Más acciones: copiar/pegar, alinear, orden, grabar, capturar
   ====================================================================== */
let clipSurface = null, clipLook = null;
A.copy = () => {
  const s = surf();
  if (!s) return;
  clipSurface = { surface: JSON.parse(JSON.stringify(s)), look: JSON.parse(JSON.stringify(lookSel())) };
  toast(`Copiado «${s.name}»`);
};
A.paste = () => {
  if (!clipSurface) return toast("Nada copiado (Ctrl+C sobre una superficie)");
  const c = JSON.parse(JSON.stringify(clipSurface.surface));
  c.id = M.uid("surf");
  c.name = uniqueName(c.name);
  const off = S.project.height * 0.04;
  c.points = c.points.map(p => ({ x: p.x + off, y: p.y + off }));
  addSurf(S.project, c, clipSurface.look.source);
  for (const sc of S.project.scenes) sc.looks[c.id] = JSON.parse(JSON.stringify(clipSurface.look));
  select(c.id); changed({ panel: true }); commit();
  toast("Pegado");
};
A.copyStyle = () => {
  const l = lookSel();
  if (!l) return;
  clipLook = JSON.parse(JSON.stringify({ fx: l.fx, audio: l.audio, opacity: l.opacity, blend: l.blend }));
  toast("Estilo copiado (efectos, mezcla y audio)");
};
A.pasteStyle = () => {
  const l = lookSel();
  if (!l || !clipLook) return toast(clipLook ? "Selecciona una superficie" : "Copia primero un estilo");
  Object.assign(l, JSON.parse(JSON.stringify(clipLook)));
  changed({ panel: true }); commit(); toast("Estilo pegado");
};
A.center = (axis = "both") => {
  const s = surf();
  if (!s || s.locked) return;
  const b = bbox(s.points), P = S.project;
  const dx = axis === "v" ? 0 : P.width / 2 - (b.x + b.w / 2), dy = axis === "h" ? 0 : P.height / 2 - (b.y + b.h / 2);
  for (const q of s.points) { q.x += dx; q.y += dy; }
  changed(); commit();
};
A.toFront = () => { const arr = S.project.surfaces, i = arr.findIndex(x => x.id === S.sel); if (i >= 0 && M.moveItem(arr, i, arr.length - 1)) { changed({ panel: true }); commit(); } };
A.toBack = () => { const arr = S.project.surfaces, i = arr.findIndex(x => x.id === S.sel); if (i >= 0 && M.moveItem(arr, i, 0)) { changed({ panel: true }); commit(); } };
A.selectNext = (d = 1) => {
  const arr = S.project.surfaces;
  if (!arr.length) return;
  const i = arr.findIndex(x => x.id === S.sel);
  select(arr[(i + d + arr.length) % arr.length].id);
};
A.zoom = (k) => { S.view.zoom = Math.max(0.3, Math.min(12, S.view.zoom * k)); };
/* ---- actualizaciones ---- */
A.checkUpdates = async (silent = false) => {
  const cur = Updater.currentVersion();
  if (cur.platform === "web") { if (!silent) { toast("Recargando la última versión…"); setTimeout(() => location.reload(), 600); } return; }
  if (!silent) toast("Buscando actualizaciones…");
  let remote;
  try { remote = await Updater.fetchLatest(); }
  catch (e) { if (!silent) toast("No se pudo buscar: " + e.message, "err"); return; }
  if (!Updater.isNewer(remote, cur)) { if (!silent) toast(`Ya tienes la última versión (${cur.version})`); return; }
  // Actualizar sola: se descarga sin preguntar y se instala al cerrar (Windows) o al salir (Android).
  if (Updater.autoUpdateOn() && Updater.canAutoUpdate(cur)) {
    let ready = await Updater.pendingUpdate();
    if (!ready || ready.version !== remote.version) {
      try { ready = await Updater.downloadInBackground(remote); }
      catch (e) { window.LumaDesktop?.log?.("update", "Descarga automática: " + e.message); if (!silent) toast("No se pudo descargar: " + e.message, "err"); return; }
    }
    return A.offerPendingUpdate(remote.version, silent);
  }
  const go = await dialog({
    title: "Nueva versión disponible",
    content: h("div", {}, h("p", {}, `Tienes la ${cur.version} y está disponible la ${remote.version}.`),
      remote.notes ? h("p", { class: "hint" }, remote.notes) : null,
      h("p", { class: "hint" }, cur.platform === "android"
        ? "Se descargará y Android te pedirá confirmar con «Actualizar». Tus proyectos se conservan."
        : "Se descargará e instalará sola; LumaMap se reiniciará. Tus proyectos se conservan.")),
    buttons: [{ label: "Más tarde", value: false }, { label: "Actualizar", kind: "primary", value: true }],
  });
  if (!go) return;
  if (!(await readyForUpdate())) return;
  toast("Descargando actualización…");
  try { await Updater.install(remote, (p) => toast(`Descargando actualización… ${Math.round(p * 100)} %`)); }
  catch (e) { toast("No se pudo actualizar: " + e.message, "err"); }
};
/** Versión nueva ya descargada: se instala sola al cerrar/salir; «Instalar ahora» si se quiere ya. */
A.offerPendingUpdate = async (version, silent = true) => {
  const cur = Updater.currentVersion(), android = cur.platform === "android";
  const busy = S.projecting || S.perfMode || S.rec || S.exporting;
  // Android la primera vez pide confirmar: se ofrece (sin interrumpir un show).
  const needsTap = android && !Updater.silentOnAndroid();
  if (silent && !needsTap) {
    toast(android ? `LumaMap ${version} descargada: se instalará sola cuando salgas de la app` : `LumaMap ${version} descargada: se instalará sola al cerrar LumaMap (☰ → Buscar actualizaciones para instalarla ya)`);
    return;
  }
  if (busy) { toast(`LumaMap ${version} lista para instalar: ☰ → Buscar actualizaciones cuando acabes`); return; }
  const go = await dialog({
    title: "Actualización lista",
    content: h("div", {}, h("p", {}, `LumaMap ${version} ya está descargada (tienes la ${cur.version}).`),
      h("p", { class: "hint" }, android
        ? (needsTap ? "Android te pedirá confirmar con «Actualizar» esta vez; después se actualizará sola al salir de la app (Android 12 o más)." : "Se instala y LumaMap se vuelve a abrir.")
        : "Si no, se instalará sola la próxima vez que cierres LumaMap. Tus proyectos se conservan.")),
    buttons: [{ label: "Más tarde", value: false }, { label: "Instalar ahora", kind: "primary", value: true }],
  });
  if (!go) return;
  if (!(await readyForUpdate())) return;
  try { await Updater.installPending(); } catch (e) { toast("No se pudo instalar: " + e.message, "err"); }
};
A.toggleAutoUpdate = () => {
  const on = !Updater.autoUpdateOn();
  Updater.setAutoUpdate(on);
  toast(on ? "Actualizar sola: activado (se descarga sola y se instala al cerrar)" : "Actualizar sola: desactivado (te preguntará antes)");
  if (on) A.checkUpdates(true);
};
app.version = () => Updater.currentVersion();

/**
 * Antes de actualizar: guardar el proyecto y una copia, y liberar cámaras, LTC,
 * MIDI Clock, grabación y salidas. Lo demás (DMX, mando, GPU) lo cierra el
 * proceso principal antes de lanzar el actualizador independiente.
 */
/** Guarda y libera antes de actualizar; si no se pudo guardar, lo dice y no se actualiza. */
async function readyForUpdate() {
  try { await A.prepareForUpdate(); return true; }
  catch (e) { toast((e?.message || String(e)) + " · Actualización cancelada para no perder tu trabajo", "err"); return false; }
}
A.prepareForUpdate = async () => {
  // Si no se puede guardar, no se sigue: quien llama cancela la actualización y lo dice.
  try { await Store.saveProject(Store.AUTOSAVE, savable()); await saveBackup(true); }
  catch (e) { storageFailed(e); throw new Error("No se pudo guardar el proyecto antes de actualizar: " + (e?.message || e)); }
  if (S.rec) { try { A.record(); } catch {} }
  try { stopCamera(); } catch {}
  try { show?.stopLtc(); } catch {}
  try { midi?.setClockOut(null); } catch {}
  for (const w of [S.outWin, ...Object.values(S.outWins || {})]) { try { w?.close(); } catch {} }
  window.LumaDesktop?.log?.("update", "Proyecto guardado y dispositivos liberados antes de actualizar");
};
A.rollbackUpdate = async () => {
  const ok = await confirmDlg("Volver a la versión anterior", "Se guardará tu proyecto, LumaMap se cerrará y se abrirá la versión que tenías antes de la última actualización.", "Volver");
  if (!ok) return;
  if (!(await readyForUpdate())) return;
  try { await window.LumaDesktop.rollbackUpdate(); } catch (e) { toast(e.message, "err"); }
};
A.repairInstall = async () => {
  const ok = await confirmDlg("Reparar instalación", "Se guardará tu proyecto y se reinstalará esta versión de LumaMap (sin tocar tus proyectos). La app se reiniciará.", "Reparar");
  if (!ok) return;
  if (!(await readyForUpdate())) return;
  let remote = null;
  try { remote = await Updater.fetchLatest(); } catch {}
  try { await window.LumaDesktop.repairInstall(remote?.windows?.url || Updater.RELEASE_BASE + "/LumaMap-Setup.exe", remote?.windows || {}); } catch (e) { toast("No se pudo reparar: " + e.message, "err"); }
};
A.openLogs = () => window.LumaDesktop?.openLogs?.();

/* ---------------- Perfil de hardware y calidad recomendada ---------------- */
// Solo afecta a lo que no es la salida final: vista previa del editor, resolución
// del muestreo de luces y del contenido de las caras 3D. La salida conserva siempre
// la resolución y los fps configurados.
const QUALITY = {
  low: { label: "BAJA", preview: 0.5, fps: 30, faceRes: 256, sampleRes: 160 },
  balanced: { label: "EQUILIBRADA", preview: 0.75, fps: 0, faceRes: 512, sampleRes: 320 },
  high: { label: "ALTA", preview: 1, fps: 0, faceRes: 1024, sampleRes: 320 },
  ultra: { label: "ULTRA", preview: 1, fps: 0, faceRes: 2048, sampleRes: 640 },
};
function recommendQuality(hw) {
  const g = (hw.gpu || "").toLowerCase(), active = hw.gpuDevices?.find(d => d.active) || hw.gpuDevices?.[0];
  if (/swiftshader|llvmpipe|basic render|microsoft basic/.test(g)) return "low";
  const dedicated = /nvidia|geforce|quadro|rtx|radeon(?! graphics)|amd radeon rx|arc a/.test(g) || [0x10de].includes(active?.vendor) || (active?.vendor === 0x1002 && !/radeon\(tm\) graphics|vega \d graphics/.test(g));
  const ramGB = hw.ram / 2 ** 30, vram = Math.max(0, ...(hw.wmi?.gpus || []).map(x => +x.AdapterRAM || 0)) / 2 ** 30;
  if (dedicated && ramGB >= 31 && hw.cores >= 12 && (vram >= 8 || vram >= 3.9)) return "ultra";
  if (dedicated) return "high";
  if (ramGB >= 8 && hw.cores >= 4) return "balanced";
  return "low";
}
A.applyQuality = (level) => {
  const q = QUALITY[level] || QUALITY.balanced;
  try { localStorage.setItem("lumamap:quality", level); } catch {}
  A.setPreview({ scale: q.preview, fps: q.fps });
  S.project.stage3d.faceRes = Math.min(S.project.stage3d.faceRes || 512, q.faceRes) || q.faceRes;
  S.project.settings.dmx.sampleRes = q.sampleRes;
  changed();
  toast(`Calidad ${q.label}: vista previa ${Math.round(q.preview * 100)} %${q.fps ? " a " + q.fps + " fps" : ""} (la salida no cambia)`);
};
A.hardwareProfile = async (first = false) => {
  const box = h("div", { class: "hwprof" }, hint("Analizando tu equipo…"));
  const dlg = dialog({ title: first ? "Bienvenido a LumaMap para Windows" : "Perfil del equipo", content: box, wide: true, buttons: [] });
  let hw = {};
  try { hw = await window.LumaDesktop.hardwareProfile(); } catch (e) { box.innerHTML = ""; box.append(hint("No se pudo analizar: " + e.message)); }
  // Decodificación por hardware (lo que el navegador puede reproducir con fluidez y eficiencia).
  const codecs = [["H.264 4K60", 'video/mp4; codecs="avc1.640033"'], ["H.265/HEVC 4K60", 'video/mp4; codecs="hvc1.1.6.L153.B0"'], ["VP9 4K60", 'video/webm; codecs="vp09.00.51.08"'], ["AV1 4K60", 'video/mp4; codecs="av01.0.12M.08"']];
  const dec = await Promise.all(codecs.map(async ([n, type]) => {
    try { const r = await navigator.mediaCapabilities.decodingInfo({ type: "file", video: { contentType: type, width: 3840, height: 2160, bitrate: 40e6, framerate: 60 } }); return [n, r.supported ? (r.powerEfficient ? "por hardware" : r.smooth ? "por software (fluido)" : "por software") : "no soportado"]; }
    catch { return [n, "desconocido"]; }
  }));
  let cams = 0; try { cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput").length; } catch {}
  const rec = recommendQuality(hw);
  const GB = (b) => (b / 2 ** 30).toFixed(1) + " GB";
  const rows = [
    ["Procesador", `${hw.cpu || "?"} · ${hw.cores || "?"} núcleos`], ["Memoria", hw.ram ? GB(hw.ram) : "?"],
    ["GPU en uso", hw.gpu || "?"], ...(hw.wmi?.gpus || []).map((g, i) => [`GPU ${i + 1}`, `${g.Name}${+g.AdapterRAM ? " · " + GB(+g.AdapterRAM) + (+g.AdapterRAM >= 4294967295 - 1 ? "+" : "") + " VRAM" : ""}`]),
    ["Equipo", hw.wmi?.laptop ? "Portátil (se usa la GPU dedicada si existe)" : "Sobremesa"],
    ["Pantallas", (hw.displays || []).map(d => `${d.label} ${d.w}×${d.h}${d.hz ? " " + d.hz + " Hz" : ""}${d.primary ? " (principal)" : ""}`).join(" · ") || "?"],
    ["Cámaras", cams ? String(cams) : "ninguna detectada"],
    ["Codificación por hardware", hw.encoders?.length ? hw.encoders.map(e => ({ h264_nvenc: "NVIDIA NVENC", h264_qsv: "Intel Quick Sync", h264_amf: "AMD AMF", h264_videotoolbox: "VideoToolbox" }[e] || e)).join(", ") : "no disponible (se usa la CPU)"],
    ...dec.map(([n, v]) => ["Decodificación " + n, v]),
  ];
  box.innerHTML = "";
  box.append(h("div", { class: "perf" }, ...rows.map(([k, v]) => h("div", { class: "pc" }, h("small", {}, k), h("b", {}, v)))),
    h("p", {}, "Calidad recomendada: ", h("b", {}, QUALITY[rec].label)),
    hint("La calidad solo cambia la vista previa del editor y el muestreo interno; lo que sale al proyector mantiene siempre la resolución y los fps configurados."),
    h("div", { class: "row" }, ...Object.entries(QUALITY).map(([k, q]) => btn({ label: q.label + (k === rec ? " ★" : ""), kind: k === rec ? "primary" : "", onClick: () => { A.applyQuality(k); closeDialog(); } }))));
  await dlg;
  if (first && !localStorage.getItem("lumamap:quality")) A.applyQuality(rec);
};

/* ---------------- Prueba de velocidad (cualquier equipo: Windows, Android, navegador) ---------------- */
// Mide de verdad lo que este equipo tarda en: el bucle de la app, los efectos de
// luces (2000 LED), un efecto interactivo y el diagnóstico del proyecto. Con eso
// recomienda la calidad de la vista previa (la salida no cambia nunca).
const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)] || 0; };
function timeIt(fn, n) { const ts = []; for (let i = 0; i < n; i++) { const t0 = performance.now(); fn(i); ts.push(performance.now() - t0); } return median(ts); }
function speedBench() {
  // Luces: 2000 LED con un efecto que se mueve (por fotograma).
  const out = [0, 0, 0], fx = LIGHT_FX.find(f => /arco|rainbow/i.test(f.name)) || LIGHT_FX[0];
  const lightsMs = timeIt((i) => { const run = prepareFx({ id: fx.id }, i / 60, {}, 120); for (let k = 0; k < 2000; k++) run(k, 2000, (k % 50) / 50, Math.floor(k / 50) / 40, out); }, 15);
  // Interactivo: una máscara de 480×270 con una persona simulada → efecto «Ondas».
  const W = 480, H = 270, mask = document.createElement("canvas"), dst = document.createElement("canvas");
  mask.width = dst.width = W; mask.height = dst.height = H;
  const mk = mask.getContext("2d"), ifx = new InteractiveFX();
  const interMs = timeIt((i) => { mk.clearRect(0, 0, W, H); mk.fillStyle = "#fff"; mk.fillRect(100 + i * 8, 60, 60, 180); ifx.render(dst, mask, "ondas", W, H, 1 / 30, 0.5); }, 12);
  // Diagnóstico del proyecto (lo que usa «¿Qué hago ahora?»).
  let analyzeMs = 0;
  try { analyzeMs = timeIt(() => analyzeProject(buildProjectContext(app)), 5); } catch {}
  // CPU pura (cálculo fijo): referencia entre equipos.
  const cpuMs = timeIt(() => { let x = 0; for (let k = 0; k < 2e6; k++) x += Math.sin(k) * 1e-3; return x; }, 5);
  return { lightsMs, interMs, analyzeMs, cpuMs };
}
function recommendFromSpeed(r) {
  const slowLoop = r.workMs > 12 || (r.refreshHz >= 55 && r.fps < 40);
  if (slowLoop || r.lightsMs > 6 || r.interMs > 20 || r.cpuMs > 120) return "low";
  if (r.workMs > 6 || r.fps < 55 || r.lightsMs > 2.5 || r.interMs > 8 || r.cpuMs > 50) return "balanced";
  return "high";
}
A.speedTest = async ({ silent = false } = {}) => {
  const box = h("div", { class: "hwprof" }, hint("Midiendo la velocidad de este equipo (3 segundos)…"));
  const dlg = silent ? null : dialog({ title: "Prueba de velocidad", content: box, wide: true, buttons: [] });
  perf.reset();
  await new Promise(r => setTimeout(r, 2500));
  const loop = perf.snapshot();
  const r = { fps: loop.fps, workMs: loop.workMs, refreshHz: loop.refreshHz, dropped: loop.dropped, ...speedBench() };
  r.rec = recommendFromSpeed(r);
  app.lastSpeedTest = r;
  if (silent) return r;
  const ms = (v) => v < 1 ? v.toFixed(2) + " ms" : v.toFixed(1) + " ms";
  const mark = (ok) => ok ? "✓ " : "⚠ ";
  const rows = [
    ["Fotogramas por segundo", mark(r.fps >= 50) + Math.round(r.fps) + " fps" + (r.refreshHz ? ` (pantalla ${Math.round(r.refreshHz)} Hz)` : "")],
    ["Trabajo por fotograma", mark(r.workMs <= 8) + ms(r.workMs)],
    ["Luces (2000 LED)", mark(r.lightsMs <= 2.5) + ms(r.lightsMs)],
    ["Efecto interactivo", mark(r.interMs <= 8) + ms(r.interMs)],
    ["Diagnóstico del proyecto", mark(r.analyzeMs <= 20) + ms(r.analyzeMs)],
    ["Procesador (cálculo fijo)", mark(r.cpuMs <= 50) + ms(r.cpuMs)],
  ];
  box.innerHTML = "";
  box.append(h("div", { class: "perf" }, ...rows.map(([k, v]) => h("div", { class: "pc" }, h("small", {}, k), h("b", {}, v)))),
    h("p", {}, "Calidad recomendada para que vaya fluido: ", h("b", {}, QUALITY[r.rec].label)),
    hint("Solo cambia la vista previa del editor y el muestreo interno; lo que sale al proyector mantiene su resolución y sus fps."),
    h("div", { class: "row" },
      btn({ label: `Aplicar ${QUALITY[r.rec].label}`, kind: "primary", onClick: () => { A.applyQuality(r.rec); closeDialog(); } }),
      btn({ label: "Dejarlo como está", onClick: () => closeDialog() })));
  await dlg;
  return r;
};

/* ---------------- Copias de seguridad automáticas (cada 5 minutos si hubo cambios) ---------------- */
let lastBackupSig = "";
async function saveBackup(force = false) {
  const sig = history.last || JSON.stringify(S.project);
  if (!force && sig === lastBackupSig) return;
  lastBackupSig = sig;
  const name = "__backup__" + new Date().toISOString().replace(/[:.]/g, "-");
  await Store.saveProject(name, savable());
  const all = (await Store.listBackups()).sort((a, b) => b.savedAt - a.savedAt);
  for (const old of all.slice(12)) await Store.deleteProject(old.name);
}
setInterval(() => { saveBackup().then(storageOk, storageFailed); }, 5 * 60 * 1000);
/** El autoguardado o la copia no se pudo escribir: aviso fijo (una vez) hasta que vuelva a funcionar. */
let storageWarned = false;
function storageFailed(e) {
  if (storageWarned) return;
  storageWarned = true;
  notice({ id: "autosave", kind: "err", text: "⚠ No se pudo autoguardar el proyecto",
    sub: `${e?.message || "Almacenamiento lleno o bloqueado"}. Libera espacio (borra videos o copias que no uses) o exporta el proyecto (Menú → Exportar proyecto .lumamap) para no perder cambios.`,
    actions: [{ label: "Exportar ahora", onClick: () => A.exportProject() }] });
}
function storageOk() { if (storageWarned) { storageWarned = false; closeNotice("autosave"); } }
A.backups = async () => {
  const all = (await Store.listBackups()).sort((a, b) => b.savedAt - a.savedAt);
  const list = h("div", { class: "list" });
  for (const b of all) list.append(h("button", { class: "item", style: { width: "100%", textAlign: "left" }, onclick: () => closeDialog(b.name) },
    h("div", { class: "name" }, new Date(b.savedAt).toLocaleString(), h("small", {}, ` · ${b.surfaces} superficies · ${b.scenes} escenas`))));
  if (!all.length) list.append(hint("Todavía no hay copias: se hacen solas cada 5 minutos mientras trabajas."));
  const pick = await dialog({ title: "Copias de seguridad", content: h("div", {}, hint("LumaMap guarda una copia cada 5 minutos (las 12 últimas). Elige una para recuperarla; el proyecto actual se guarda antes como copia."), list) });
  if (!pick) return;
  try { await saveBackup(true); }
  catch (e) { if (!(await confirmDlg("No se pudo guardar el proyecto actual", `No se pudo hacer una copia del proyecto actual (${e?.message || e}). Si recuperas la copia elegida, se pierde lo que no estaba guardado.`, "Recuperar igualmente"))) return; }
  const p = await Store.loadProject(pick).catch(() => null);
  if (p) { setProject(p); toast("Copia recuperada"); }
  else toast("No se pudo abrir esa copia (no se encontró o está dañada)", "err");
};
A.help = () => showHelp(app);
A.palette = () => openPalette(app);
A.toggleGuides = () => { S.guides = !S.guides; sendState(true); renderPanel(); toast(S.guides ? "Guías en el proyector" : "Guías ocultas"); };
A.toggleMute = () => { S.muted = !S.muted; renderPanel(); toast(S.muted ? "Sonido apagado" : "Sonido activado"); };
A.toggleReact = () => { const R = S.project.settings.react; R.enabled = !R.enabled; changed({ panel: true }); commit(); toast(R.enabled ? "Modo ritmo activado" : "Modo ritmo apagado"); };

/** Guarda un archivo: selector del sistema en Android, descarga en navegador/PC. */
async function saveBlob(name, blob) {
  if (native?.saveBegin && native.saveChunkBase64) {
    native.saveBegin(name, blob.type || "application/octet-stream");
    const CH = 3 * 256 * 1024; // múltiplo de 3: cada trozo es base64 válido por sí solo
    for (let i = 0; i < blob.size; i += CH) {
      const du = await Store.blobToDataURL(blob.slice(i, i + CH));
      native.saveChunkBase64(du.slice(du.indexOf(",") + 1));
    }
    native.saveEnd();
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
app.saveBlob = saveBlob;
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");

/** Renderizador aparte a la resolución de salida (para grabar o capturar sin la interfaz). */
function offscreenRenderer(preserve, height = 0) {
  const P = S.project;
  // Grabación: altura elegida (720p…4K) · captura: resolución completa (lo que admita la GPU).
  const k = Math.min(height ? height / P.height : 1, 4096 / P.width, 4096 / P.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(P.width * k / 2) * 2; canvas.height = Math.round(P.height * k / 2) * 2;
  const r = new Renderer(canvas, { preserve });
  return { canvas, r, comp: new Compositor(r, pool), view: { sx: canvas.width / P.width, sy: canvas.height / P.height, tx: 0, ty: 0 } };
}
/**
 * Qué pantalla sacan la grabación, la salida por red, Spout y las capturas: la que se edita (P1, P2…);
 * en «Todas», P1 si el proyecto reparte por pantallas (antes salía P1 y P2 encimadas) y si no, todo.
 */
function offScreen() { return S.viewScreen || (S.project.surfaces.some(s => (s.screen || 0) >= 2) ? 1 : 0); }
function renderOff(o, now) {
  // Lo mismo que el proyector: con lo que mueven MIDI, OSC y «Animar al ritmo» (antes no salía),
  // y con el brillo, el encendido y el efecto de color de su pantalla.
  const fresh = S.renderProject && S.renderProject.surfaces === S.project.surfaces;   // (no uno de antes de abrir otro proyecto)
  const P = fresh ? S.renderProject : S.project, master = fresh ? S.renderMaster ?? S.master : S.master, screen = offScreen();
  const sc = screen ? P.settings.screens?.[screen] : null;
  o.comp.frame(P, { layers: sceneLayers(P, S.tr, now), time: S.clock, atime: S.atime, levels: S.levels, view: o.view, screen,
    master: master * (sc?.master ?? 1), blackout: S.blackout || (sc ? sc.on === false : false), clear: [0, 0, 0, 1], live: S.live });
}
app.offScreen = offScreen;

/** La proyección como imagen (PNG, data URL) de `height` píxeles de alto: para el agente (MCP). */
app.grabOutput = (height = 360) => {
  const o = offscreenRenderer(true, height);
  try { renderOff(o, performance.now()); return o.canvas.toDataURL("image/png"); }
  finally { o.comp.dispose(); o.r.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
};
A.snapshot = () => {
  const o = offscreenRenderer(true);
  renderOff(o, performance.now());
  o.canvas.toBlob((b) => { saveBlob(`lumamap-${stamp()}.png`, b); toast("Imagen guardada"); o.comp.dispose(); o.r.gl.getExtension("WEBGL_lose_context")?.loseContext(); }, "image/png");
};

/* ---- Protección de la tarjeta gráfica (gpuguard.js) ---- */
/** ¿Hay algo pesado para la GPU en pantalla? (shaders de plugins, objetos 3D). */
let heavyMemo = { at: 0, v: false };
function heavyOnScreen() {
  const now = performance.now();
  if (now - heavyMemo.at < 500) return heavyMemo.v;   // se mira dos veces por segundo
  const sc = S.project.scenes.find(s => s.id === S.project.sceneId);
  const v = !!sc && S.project.surfaces.some(s => !s.hidden && ["shader", "model3d", "projector3d"].includes(sc.looks[s.id]?.source?.type));
  heavyMemo = { at: now, v };
  return v;
}
const gpuWatch = new Watchdog({ onStep: (level) => {
  window.LumaDesktop?.log?.("gpu", `Tirones serios con shaders: protección de la tarjeta al nivel ${level} (máx. ${GUARD_CAPS[level]}p)`);
  toast(`🛡 La tarjeta gráfica iba al límite: bajé los shaders a ${GUARD_CAPS[level]}p para que no se reinicie. Proyectar → Calidad para cambiarlo.`);
} });
app.gpuGuard = { read: readGuard, reset: () => { resetGuard(); toast("Protección de la tarjeta quitada: shaders a la resolución elegida"); }, watch: gpuWatch };

/** Salida por red (MJPEG): la proyección para OBS, vMix, TouchDesigner o un navegador de la red. */
const NETOUT_KEY = "lumamap:netout";
A.netOutCfg = () => { try { return { height: 720, fps: 25, ...JSON.parse(localStorage.getItem(NETOUT_KEY) || "{}") }; } catch { return { height: 720, fps: 25 }; } };
A.netOut = (on, opts = {}) => {
  if (S.netOut) { S.netOut.stop(); S.netOut = null; }
  if (on) {
    if (!netOutAvailable(app)) { toast(native ? "En Android no hay servidor local: la salida por red es de la app de Windows/Mac (o el navegador abierto desde LumaMap)." : "La salida por red necesita la app de escritorio o abrir LumaMap desde su servidor.", "err"); return false; }
    const cfg = { ...A.netOutCfg(), ...opts };
    try { localStorage.setItem(NETOUT_KEY, JSON.stringify({ height: cfg.height, fps: cfg.fps })); } catch {}
    S.netOut = startNetOut(app, (hgt) => {
      const o = offscreenRenderer(false, hgt);
      return { canvas: o.canvas, render: (now) => renderOff(o, now), dispose: () => { o.comp.dispose(); o.r.gl.getExtension("WEBGL_lose_context")?.loseContext(); } };
    }, cfg);
  }
  return !!S.netOut;
};
/** Salida Spout (app de Windows): la proyección limpia para OBS, TouchDesigner, Resolume… en la GPU. */
const SPOUT_KEY = "lumamap:spout";
A.spoutCfg = () => { try { return { name: "LumaMap", height: 1080, fps: 30, ...JSON.parse(localStorage.getItem(SPOUT_KEY) || "{}") }; } catch { return { name: "LumaMap", height: 1080, fps: 30 }; } };
A.spoutStatus = spoutStatus;
A.spout = async (on, opts = {}) => {
  if (S.spout) { S.spout.stop(); S.spout = null; }
  if (!on) return false;
  const cfg = { ...A.spoutCfg(), ...opts };
  cfg.name = String(cfg.name || "LumaMap").replace(/[^\p{L}\p{N} _.\-()#]/gu, "").trim().slice(0, 60) || "LumaMap";
  try { localStorage.setItem(SPOUT_KEY, JSON.stringify({ name: cfg.name, height: cfg.height, fps: cfg.fps })); } catch {}
  try {
    S.spout = await startSpout((hgt) => {
      const o = offscreenRenderer(false, hgt);
      return { canvas: o.canvas, gl: o.r.gl, render: (now) => renderOff(o, now), dispose: () => { o.comp.dispose(); o.r.gl.getExtension("WEBGL_lose_context")?.loseContext(); } };
    }, cfg);
    toast(`Spout: «${S.spout.name}» enviando (${S.spout.w}×${S.spout.h})`);
    return true;
  } catch (e) { toast("Spout: " + e.message, "err"); return false; }
};
/** Direcciones para ver la salida por red desde otro programa o equipo. */
A.netOutUrls = async () => {
  let port = location.port || "80", ips = [], pin = "";
  if (window.LumaDesktop?.remoteInfo) { const i = await window.LumaDesktop.remoteInfo(); port = String(i.port || port); ips = (i.urls || []).map(u => u.ip); pin = i.pin || ""; }
  else { try { const r = await (await fetch("api/ping", { cache: "no-store" })).json(); ips = r.ips || []; } catch {} }
  const q = pin ? `?pin=${encodeURIComponent(pin)}` : "";
  return [...new Set(["127.0.0.1", ...ips])].map(ip => `http://${ip}:${port}/stream.mjpg${q}`);
};

A.record = () => {
  if (S.rec) {
    S.rec.mr.stop();
    return;
  }
  if (typeof MediaRecorder === "undefined") return toast("Este dispositivo no puede grabar video", "err");
  const rec = S.project.settings.record;
  const o = offscreenRenderer(false, rec.height);
  const stream = o.canvas.captureStream(rec.fps || 30);
  // El sonido: lo que escucha LumaMap (micrófono o canción) y las pistas elegidas, mezclados.
  const mix = recAudioMix(rec);
  if (mix?.track) stream.addTrack(mix.track);
  const AUTO = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  const WANT = {
    mp4: ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4;codecs=avc1", "video/mp4"],
    h265: ["video/mp4;codecs=hvc1.1.6.L123.B0,mp4a.40.2", "video/mp4;codecs=hev1.1.6.L123.B0,mp4a.40.2", "video/mp4;codecs=hvc1", "video/mp4;codecs=hev1"],
    webm: ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"],
  }[rec.format] || [];
  let mime = WANT.find(t => MediaRecorder.isTypeSupported?.(t)) || "";
  if (WANT.length && !mime) toast(`Este equipo no graba ${{ mp4: "MP4 H.264", h265: "H.265", webm: "WebM" }[rec.format]}: se graba en el formato que sí puede`, "warn");
  mime ||= AUTO.find(t => MediaRecorder.isTypeSupported?.(t)) || "";
  let mr;
  try { mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: (rec.mbps || 12) * 1e6 }); }
  catch (e) { return toast("No se pudo grabar: " + e.message, "err"); }
  const chunks = [];
  mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  mr.onstop = () => {
    const blob = new Blob(chunks, { type: mime.split(";")[0] || "video/webm" });
    const base = `lumamap-${stamp()}`;
    const pcm = mix?.stop();
    if (pcm && rec.wav && pcm.n) saveBlob(base + ".wav", new Blob([encodeWav(pcm.ch, pcm.rate)], { type: "audio/wav" }));
    S.rec = null;
    o.comp.dispose();
    o.r.gl.getExtension("WEBGL_lose_context")?.loseContext();
    updateChrome();
    if (!blob.size) return toast("La grabación salió vacía: el equipo no llegó a codificar el video. Prueba a grabar algo más largo o con menos resolución", "err");
    saveBlob(`${base}.${blob.type.includes("mp4") ? "mp4" : "webm"}`, blob);
    toast(`Video guardado (${(blob.size / 1048576).toFixed(1)} MB)`);
  };
  mr.start(1000);
  S.rec = { mr, o, chunks, start: performance.now() };
  updateChrome();
  toast(`Grabando ${o.canvas.width}×${o.canvas.height} a ${rec.fps} fps… vuelve a pulsar Grabar para terminar`);
};


/**
 * El sonido de Grabar: lo que escucha LumaMap (micrófono o canción) y las pistas elegidas (stems y
 * entradas, como suenan), mezclados en una pista de audio para el video y, si se pide, en PCM para
 * el .wav aparte. Devuelve { track, stop() → { ch, rate, n } } o null si no hay nada que grabar.
 */
function recAudioMix(rec) {
  const T = app.tracks, ctx = T?.ensureCtx?.();
  if (!ctx) return audio.stream ? { track: audio.stream.getAudioTracks()[0], stop: () => null } : null;
  const dest = ctx.createMediaStreamDestination(), bus = ctx.createGain(), links = [];
  bus.connect(dest);
  let n = 0;
  // Lo que escucha LumaMap vive en otro AudioContext: llega por un MediaStream.
  if (rec.heard !== false && audio.src && audio.ctx) {
    try { const d = audio.ctx.createMediaStreamDestination(); audio.src.connect(d); const s = ctx.createMediaStreamSource(d.stream); s.connect(bus); links.push(() => { try { audio.src?.disconnect(d); } catch {} s.disconnect(); }); n++; } catch (e) { console.warn("grabar: sonido", e); }
  }
  for (const t of S.project.settings.tracks?.list || []) {
    if (t.kind === "master" || !(rec.tracks === "all" || (Array.isArray(rec.tracks) && rec.tracks.includes(t.id)))) continue;
    const x = T.nodes.get(t.id), node = x?.gain || x?.src;
    if (!node) continue;
    node.connect(bus); links.push(() => { try { node.disconnect(bus); } catch {} }); n++;
  }
  if (!n) { bus.disconnect(); return null; }
  // PCM para el .wav aparte.
  let sp = null, mute = null; const L = [], R = [];
  if (rec.wav && ctx.createScriptProcessor) {
    sp = ctx.createScriptProcessor(4096, 2, 2); mute = ctx.createGain(); mute.gain.value = 0;
    sp.onaudioprocess = (e) => { L.push(new Float32Array(e.inputBuffer.getChannelData(0))); R.push(new Float32Array(e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : e.inputBuffer.getChannelData(0))); };
    bus.connect(sp); sp.connect(mute); mute.connect(ctx.destination);
  }
  return {
    track: dest.stream.getAudioTracks()[0],
    stop() {
      for (const f of links) f();
      try { bus.disconnect(); sp?.disconnect(); mute?.disconnect(); } catch {}
      if (!sp) return null;
      const cat = (parts) => { const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
      const ch = [cat(L), cat(R)];
      return { ch, rate: ctx.sampleRate, n: ch[0].length };
    },
  };
}

/* ---- Exportar el show a video (exportshow.js + mp4mux.js) ----
   No es una grabación de la pantalla: cada fotograma se dibuja en su instante exacto (escena,
   transición, automatización, LFO, videos en su posición, sonido de la canción) y se codifica,
   tarde lo que tarde. Así sale un 4K sin saltos aunque el equipo no pueda moverlo en directo. */
A.exportInfo = () => {
  const songDur = song?.el.duration || 0;
  const plan = planShow(S.project, { songShow: S.songShow && song ? S.songShow : null, songDuration: songDur });
  const cams = S.project.scenes.some(sc => Object.values(sc.looks).some(l => l.source?.type === "camera"));
  return { plan, song: song ? { name: song.name, duration: songDur } : null, can: typeof VideoEncoder !== "undefined", maxH: /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 1080 : 2160, cams };
};
/** Archivo donde ir escribiendo (escritorio y navegador de PC): así un show largo en 4K no llena la memoria. */
A.exportPickFile = async (name) => {
  if (!window.showSaveFilePicker || window.LumaAndroid) return null;
  const mov = /\.mov$/i.test(name);
  const handle = await window.showSaveFilePicker({ suggestedName: name, types: [mov ? { description: "Video HAP (QuickTime)", accept: { "video/quicktime": [".mov"] } } : { description: "Video MP4", accept: { "video/mp4": [".mp4"] } }] });
  return handle;
};
A.exportShow = async ({ height = 2160, fps = 30, quality = "high", withSong = true, file = null, onProgress = () => {}, signal = null, codec = "auto", wav = false } = {}) => {
  if (S.exporting) throw new Error("Ya hay una exportación en marcha");
  if (S.rec) A.record();
  const P = S.project, info = A.exportInfo(), plan = info.plan;
  if (!(plan.total > 0) || !plan.blocks.length) throw new Error("El show está vacío");
  const N = Math.max(1, Math.round(plan.total * fps));
  // Medios de todas las escenas, cargados antes de empezar.
  await Promise.all([...M.usedMediaIds(P)].map(id => pool.ensure(id)));
  const o = offscreenRenderer(true, Math.min(height, info.maxH));
  const W = o.canvas.width, H = o.canvas.height;
  // HAP (.mov, para Resolume/TouchDesigner/MadMapper): DXT1 aquí mismo, sin VideoEncoder. H.265: si el equipo sabe.
  const hap = codec === "hap";
  const vc = hap ? { kind: "hap", config: { codec: "Hap1" } } : await pickVideoCodec(W, H, fps, bitrateFor(W, H, fps, quality), codec === "h265" ? "hevc" : "auto");
  if (!vc) { o.comp.dispose(); o.r.gl.getExtension("WEBGL_lose_context")?.loseContext(); throw new Error(codec === "h265" ? `Este equipo no puede codificar H.265 a ${W}×${H} (depende de la tarjeta gráfica). Usa H.264 o HAP.` : `Este equipo no puede codificar video a ${W}×${H}. Prueba con menos resolución.`); }
  const [HW, HH] = hap ? hapSize(W, H) : [W, H];
  const read2d = hap ? (() => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c.getContext("2d", { willReadFrequently: true }); })() : null;
  // La canción: decodificada entera (a 48 kHz) para el sonido del video y para que lo que reacciona al ritmo reaccione igual.
  let pcm = null, ac = null;
  if (song && withSong) {
    try {
      const buf = await (await fetch(song.url)).arrayBuffer();
      const ab = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(buf);
      pcm = [ab.getChannelData(0), ab.numberOfChannels > 1 ? ab.getChannelData(1) : ab.getChannelData(0)];
      ac = hap ? null : await pickAudioCodec(48000, 2);   // HAP: el sonido va aparte (.wav), como en los programas de VJ
    } catch (e) { console.warn(e); pcm = null; }
  }
  // Dónde se guarda: en el archivo elegido (por partes) o en memoria (móvil).
  let sink, writable = null, wq = Promise.resolve(), wErr = null;
  if (file) {
    writable = await file.createWritable();
    sink = { bytes: 0, write(d) { this.bytes += d.length; wq = wq.then(() => writable.write(d)).catch((e) => { wErr = e; }); } };
  } else sink = new MemorySink();
  const mux = new Mp4Muxer({ video: { codec: vc.kind, codecString: vc.config.codec, width: HW, height: HH, fps }, audio: ac && pcm ? { codec: ac.kind, sampleRate: 48000, channels: 2 } : null, sink });
  if (writable) wq = wq.then(() => writable.write(mux.head()));
  let encErr = null;
  const copy = (chunk) => { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); return d; };
  // Estado del directo: se guarda y se devuelve al terminar.
  const saved = { sceneId: P.sceneId, clock: S.clock, sceneStart: S.sceneStart, tr: S.tr, levels: S.levels, lumaAudio: globalThis.__lumaAudio, chase: show?.cfg?.chase, mods: S.mods };
  const vids = new Map();
  S.exporting = { n: N, i: 0 };
  updateChrome();
  try {
    // 1) Sonido (rápido): toda la duración del show.
    if (ac && pcm) {
      const aenc = new AudioEncoder({ output: (chunk, meta) => { if (meta?.decoderConfig?.description) mux.setAudioDescription(meta.decoderConfig.description); mux.addAudio(copy(chunk), { duration: chunk.duration }); }, error: (e) => { encErr = e; } });
      aenc.configure(ac.config);
      const total = Math.min(pcm[0].length, Math.ceil(plan.total * 48000));
      for (let s0 = 0; s0 < total && !encErr; s0 += 4800) {
        const n = Math.min(4800, total - s0), data = new Float32Array(n * 2);
        data.set(pcm[0].subarray(s0, s0 + n), 0); data.set(pcm[1].subarray(s0, s0 + n), n);
        const ad = new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(s0 * 1e6 / 48000), data });
        aenc.encode(ad); ad.close();
        while (aenc.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 1));
      }
      await aenc.flush(); aenc.close();
    }
    // 2) Video, fotograma a fotograma.
    const venc = hap ? null : new VideoEncoder({ output: (chunk, meta) => { if (meta?.decoderConfig?.description) mux.setVideoDescription(meta.decoderConfig.description); mux.addVideo(copy(chunk), { key: chunk.type === "key", timestamp: chunk.timestamp, duration: chunk.duration }); }, error: (e) => { encErr = e; } });
    venc?.configure(vc.config);
    const ae = new AudioEngine(), bpm = P.settings.bpm || 120;
    ae.setBpm(bpm, 10000);
    if (pcm) { ae.analyser = new OfflineAnalyser(pcm, 48000); ae.ctx = { state: "running", sampleRate: 48000, resume: () => Promise.resolve() }; ae.bins = new Uint8Array(512); }
    const fftB = new Uint8Array(256), waveB = new Uint8Array(256);
    globalThis.__lumaAudio = () => ae.analyser ? { fft: spectrum256(ae.bins, fftB), wave: ae.wave(waveB) } : null;
    if (show?.cfg) show.cfg.chase = false;
    const lfo = createLfoClock();
    for (const r of pool.videos()) { vids.set(r.id, !r.el.paused); r.el.pause(); }
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      if (signal?.aborted) throw new DOMException("Exportación cancelada", "AbortError");
      if (encErr) throw encErr;
      if (wErr) throw wErr;
      const T = i / fps, f = frameAt(plan, P, T);
      P.sceneId = f.sceneId; S.clock = T; S.sceneStart = f.sceneStart; S.tr = f.tr;
      if (ae.analyser) ae.analyser.setTime(T);
      S.levels = ae.update(10000 + T * 1000);
      show?.tick();
      lfo.tick(T, S.levels.bpm || bpm, P.settings.lfos, (l, w) => {
        const d = describe(app, l.param);
        if (d && d.kind !== "trigger") params.modulateExt("lfo:" + l.id, l.param, d.kind === "bool" ? (w >= 0.5 ? 1 : 0) : d.min + (d.max - d.min) * w, "lfo");
      }, true, S.levels);
      S.mods = params.modList();
      const RP = applyModList(P, S.master, S.mods);
      const layers = sceneLayers(RP.project, S.tr, T * 1000);
      // Videos en su sitio: cada uno desde que empezó su escena (con su transporte).
      const waits = [];
      for (const ly of layers) {
        const el0 = ly.scene.id === f.sceneId ? f.elapsed : Math.max(0, T - f.prevStart);
        for (const l of Object.values(ly.scene.looks)) {
          if (l.source?.type !== "media") continue;
          const rt = pool.items.get(l.source.mediaId);
          if (rt?.kind !== "video" || !(rt.el.duration > 0)) continue;
          const want = videoTimeAt(l.play, rt.el.duration, el0, l.rate || 1, S.levels.bpm || bpm);
          if (Math.abs(rt.el.currentTime - want) > 0.25 / fps) waits.push(new Promise((res) => {
            const done = () => { clearTimeout(tm); res(); };
            const tm = setTimeout(done, 4000);
            rt.el.addEventListener("seeked", done, { once: true });
            try { rt.el.currentTime = want; } catch { done(); }
          }));
        }
      }
      if (waits.length) await Promise.all(waits);
      if (app.stage3d) { try { app.stage3d.tick({ project: RP.project, layers, time: T, levels: S.levels, master: RP.master }); } catch (e) { console.error("3D", e); } }
      o.comp.frame(RP.project, { layers, time: T, levels: S.levels, view: o.view, master: RP.master, blackout: false, clear: [0, 0, 0, 1], live: null });
      if (hap) {
        read2d.drawImage(o.canvas, 0, 0);
        mux.addVideo(encodeHapFrame(read2d.getImageData(0, 0, W, H).data, W, H), { key: true, timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      } else {
        const vf = new VideoFrame(o.canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
        venc.encode(vf, { keyFrame: i % (fps * 2) === 0 });
        vf.close();
        while (venc.encodeQueueSize > 2 && !encErr) await new Promise(r => setTimeout(r, 1));
      }
      S.exporting.i = i + 1;
      const el = (performance.now() - t0) / 1000;
      onProgress({ i: i + 1, n: N, t: T, total: plan.total, eta: el / (i + 1) * (N - i - 1), w: W, h: H, codec: vc.kind, audio: !!(ac && pcm) });
      await new Promise(r => setTimeout(r, 0));   // que la interfaz respire (progreso, Cancelar)
    }
    if (venc) { await venc.flush(); venc.close(); }
    if (encErr) throw encErr;
    const { head, moov } = mux.finish();
    const base = `${(P.name || "show").replace(/[^\w\- áéíóúñÁÉÍÓÚÑ]+/g, "").trim() || "show"}-${H}p${hap ? "-hap" : vc.kind === "hevc" ? "-h265" : ""}`;
    const name = base + (hap ? ".mov" : ".mp4");
    // El sonido aparte (.wav): siempre con HAP (como lo usan los programas de VJ) o si se pide.
    if (pcm && (wav || hap)) {
      const n = Math.min(pcm[0].length, Math.ceil(plan.total * 48000));
      saveBlob(base + ".wav", new Blob([encodeWav([pcm[0].subarray(0, n), pcm[1].subarray(0, n)], 48000)], { type: "audio/wav" }));
    }
    let size;
    if (writable) {
      wq = wq.then(() => writable.write(moov)).then(() => writable.write({ type: "write", position: 0, data: head }));
      await wq; if (wErr) throw wErr;
      await writable.close(); writable = null;
      size = sink.bytes + head.length + moov.length;
    } else {
      const blob = new Blob([head, ...sink.parts, moov], { type: hap ? "video/quicktime" : "video/mp4" }); size = blob.size;
      await saveBlob(name, blob);
    }
    return { width: W, height: H, fps, frames: N, seconds: plan.total, codec: { avc: "H.264", hevc: "H.265", hap: "HAP", vp9: "VP9" }[vc.kind] || vc.kind, audio: ac && pcm ? (ac.kind === "aac" ? "AAC" : "Opus") : (pcm && (wav || hap) ? "WAV aparte" : null), wav: !!(pcm && (wav || hap)), size, name: file?.name || name };
  } finally {
    if (writable) { try { await writable.abort?.(); } catch {} }
    P.sceneId = saved.sceneId; S.clock = saved.clock; S.sceneStart = saved.sceneStart; S.tr = saved.tr; S.levels = saved.levels; S.mods = saved.mods;
    globalThis.__lumaAudio = saved.lumaAudio;
    if (show?.cfg && saved.chase !== undefined) show.cfg.chase = saved.chase;
    for (const [id, was] of vids) { const r = pool.items.get(id); if (r && was && S.playing) r.el.play().catch(() => {}); }
    o.comp.dispose(); o.r.gl.getExtension("WEBGL_lose_context")?.loseContext();
    S.exporting = null;
    updateChrome();
    changed({ panel: true });
  }
};

/* ======================================================================
   Modos y vista
   ====================================================================== */
function setMode(mode) {
  if (S.mode === "shape" && mode !== "shape") S.draft = [];
  if (S.mode === "mask" && mode !== "mask") { const s = surf(); if (s && s.mask.points.length < 3) s.mask.enabled = false; commit(); }
  S.mode = mode;
  S.live = null;
  updateModebar();
  updateChrome();
}
app.setMode = setMode;

/** Superficie de dibujo activa: la seleccionada si es de dibujo, otra existente o una nueva. */
function ensureDrawingSurface() {
  const sc = scene();
  const isDraw = (s) => sc.looks[s.id]?.source.type === "drawing" && !s.hidden;
  let s = surf();
  if (!s || !isDraw(s)) s = [...S.project.surfaces].reverse().find(isDraw) || null;
  if (!s) {
    s = M.createQuad({ name: uniqueName("Dibujo"), corners: M.rectCorners(0, 0, S.project.width, S.project.height) });
    addSurf(S.project, s, { type: "drawing" });
    changed(); commit();
    toast("Lienzo de dibujo creado sobre toda la salida");
  }
  select(s.id);
  return s;
}
app.ensureDrawingSurface = ensureDrawingSurface;

A.newCanvas = () => {
  const s = M.createQuad({ name: uniqueName("Dibujo"), corners: M.rectCorners(0, 0, S.project.width, S.project.height) });
  addSurf(S.project, s, { type: "drawing" });
  select(s.id); changed({ panel: true }); commit();
};
A.drawOn = () => { // convierte la superficie seleccionada en lienzo
  const l = lookSel();
  if (!l) return;
  l.source.type = "drawing";
  changed(); commit(); openTab("draw");
};
A.undoStroke = () => {
  const l = lookSel();
  if (l?.source.strokes?.length) { l.source.strokes.pop(); changed(); commit(); }
};
A.clearDrawing = async () => {
  const l = lookSel();
  if (!l?.source.strokes?.length) return;
  if (!(await confirmDlg("Borrar dibujo", "¿Borrar todos los trazos de este lienzo?", "Borrar"))) return;
  l.source.strokes = []; changed(); commit();
};

function currentView() {
  const st = $("#stage"), d = DPR();
  const cw = st.clientWidth * d, ch = st.clientHeight * d;
  const P = S.project;
  if (S.projecting) return { sx: cw / P.width, sy: ch / P.height, tx: 0, ty: 0, cw, ch };
  const base = Math.min(cw / P.width, ch / P.height) * 0.92;
  const s = base * S.view.zoom;
  return { sx: s, sy: s, tx: (cw - P.width * s) / 2 + S.view.panX * d, ty: (ch - P.height * s) / 2 + S.view.panY * d, cw, ch };
}
function fitView() { S.view = { zoom: 1, panX: 0, panY: 0 }; }
A.fitView = fitView;

/* ======================================================================
   Gestos sobre el escenario
   ====================================================================== */
const pointers = new Map();
let G = null; // gesto en curso

/** Punto del proyecto → coordenadas de la ventana (lo inverso de toProject; para pruebas y ayudas). */
app.toClient = (pt) => {
  const r = $("#ov").getBoundingClientRect(), d = DPR(), v = currentView();
  return { x: r.left + (pt.x * v.sx + v.tx) / d, y: r.top + (pt.y * v.sy + v.ty) / d };
};
function toProject(clientX, clientY) {
  const r = $("#ov").getBoundingClientRect(), d = DPR(), v = currentView();
  let cx = clientX - r.left, cy = clientY - r.top;
  if (S.projecting) {
    // La imagen está espejada/girada para el proyector: el toque también.
    const O = S.project.settings.output, rot = O.rotate === 180;
    if (O.flipH !== rot) cx = r.width - cx;
    if (O.flipV !== rot) cy = r.height - cy;
  }
  return { x: (cx * d - v.tx) / v.sx, y: (cy * d - v.ty) / v.sy };
}
/** Punto del proyecto → punto de la ventana (lo contrario de toProject, sin el espejo del proyector). */
app.projectToClient = (x, y) => { const r = $("#ov").getBoundingClientRect(), d = DPR(), v = currentView(); return [r.left + (x * v.sx + v.tx) / d, r.top + (y * v.sy + v.ty) / d]; };
const hitRadius = (css = 26) => (css * DPR()) / currentView().sx;

/** Asa de giro: por fuera del lado superior; si ahí no se ve (pantalla completa,
 *  barra de botones), por dentro. */
app.rotHandle = (s) => rotHandle(s);   // pruebas: dónde está de verdad el asa
function rotHandle(s) {
  const v = currentView(), d = DPR(), off = ROT_OFF * d / v.sx;
  const out = rotateHandle(s, off);
  if (!out) return null;
  const c = $("#ov"), sy = out.y * v.sy + v.ty, sx = out.x * v.sx + v.tx;
  const ok = sy > 100 * d && sy < c.height - 30 * d && sx > 30 * d && sx < c.width - 30 * d;
  return ok ? out : rotateHandle(s, -off * 1.4);
}

/* ---- Imán: alinear con los bordes y el centro de la salida y con otras superficies ---- */
function snapTargets(except) {
  const ex = except instanceof Set ? except : new Set([except]);
  const P = S.project, xs = [0, P.width / 2, P.width], ys = [0, P.height / 2, P.height], pts = [
    { x: 0, y: 0 }, { x: P.width, y: 0 }, { x: P.width, y: P.height }, { x: 0, y: P.height }, { x: P.width / 2, y: P.height / 2 }];
  for (const o of P.surfaces) {
    if (ex.has(o) || o.hidden) continue;
    const b = bbox(o.points);
    xs.push(b.x, b.x + b.w, b.x + b.w / 2); ys.push(b.y, b.y + b.h, b.y + b.h / 2);
    for (const q of o.points) pts.push(q);
  }
  return { xs, ys, pts };
}
/** Superficie entera: el borde o el centro más cercano a una guía se engancha. */
function snapMove(start, dx, dy, s) {
  const r = hitRadius(9), T = snapTargets(s);
  const b = bbox(start), cand = (v0, list) => {
    let best = null;
    for (const v of [v0[0], v0[1], v0[2]]) for (const t of list) { const d = t - v; if (Math.abs(d) < r && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, t }; }
    return best;
  };
  const sx = cand([b.x + dx, b.x + b.w / 2 + dx, b.x + b.w + dx], T.xs), sy = cand([b.y + dy, b.y + b.h / 2 + dy, b.y + b.h + dy], T.ys);
  S.snapLines = { x: sx ? sx.t : null, y: sy ? sy.t : null };
  return [dx + (sx ? sx.d : 0), dy + (sy ? sy.d : 0)];
}
/** Esquina: se engancha a esquinas de la salida y de otras superficies, o a sus bordes. */
function snapPoint(np, s, linked) {
  const r = hitRadius(9), T = snapTargets(s);
  let best = null;
  for (const q of T.pts) { if (linked.includes(q)) continue; const d = Math.hypot(q.x - np.x, q.y - np.y); if (d < r && (!best || d < best.d)) best = { d, q }; }
  if (best) { S.snapLines = { x: best.q.x, y: best.q.y }; return { x: best.q.x, y: best.q.y }; }
  const nx = T.xs.find(t => Math.abs(t - np.x) < r * 0.7), ny = T.ys.find(t => Math.abs(t - np.y) < r * 0.7);
  S.snapLines = { x: nx ?? null, y: ny ?? null };
  return { x: nx ?? np.x, y: ny ?? np.y };
}

function hitPoint(s, p, r) {
  if (!M.pointsEditable(s)) return -1;
  let best = -1, bd = r;
  s.points.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = i; } });
  return best;
}
function hitSurface(p) {
  for (let i = S.project.surfaces.length - 1; i >= 0; i--) {
    const s = S.project.surfaces[i];
    if (s.hidden || !onViewScreen(s)) continue;
    if (pointInPolygon(p, surfaceOutline(s))) return s;
  }
  return null;
}

function haptic() { try { native?.haptic ? native.haptic() : navigator.vibrate?.(8); } catch {} }

function bindStage() {
  const ov = $("#ov");
  ov.addEventListener("pointerdown", onDown);
  ov.addEventListener("pointermove", queueMove);
  ov.addEventListener("pointerup", onUp);
  ov.addEventListener("pointercancel", onUp);
  ov.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") onUp(e); });
  ov.addEventListener("wheel", (e) => {
    e.preventDefault();
    // Alt + rueda sobre la forma elegida: más grande o más pequeña (sin mover la vista).
    if (e.altKey && S.mode === "edit" && !S.projecting) {
      const s = surf(), p = toProject(e.clientX, e.clientY);
      if (s && !s.locked && pointInPolygon(p, surfaceOutline(s))) { A.scaleBy(Math.exp(-(e.deltaY || e.deltaX) * 0.0012), { soft: true }); return; }
    }
    zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });
  ov.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    if (lastPointerType === "mouse" && !S.projecting) contextAt(e.clientX, e.clientY);
  });
  let lastTap = 0;
  ov.addEventListener("pointerup", (e) => {
    const now = Date.now();
    if (now - lastTap < 300 && S.mode === "edit" && !G?.moved) {
      const p = toProject(e.clientX, e.clientY);
      if (!hitSurface(p) && !S.projecting) { fitView(); }
    }
    lastTap = now;
  });
}

function zoomAt(cx, cy, k) {
  const r = $("#ov").getBoundingClientRect();
  const before = toProject(cx, cy);
  S.view.zoom = Math.max(0.3, Math.min(12, S.view.zoom * k));
  const v = currentView(), d = DPR();
  // Mantiene fijo el punto bajo el cursor.
  S.view.panX += ((cx - r.left) * d - (before.x * v.sx + v.tx)) / d;
  S.view.panY += ((cy - r.top) * d - (before.y * v.sy + v.ty)) / d;
}

function twoFinger() {
  const [a, b] = [...pointers.values()];
  return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x) };
}

let lastPointerType = "mouse", pressTimer = 0, pressAt = null;
/** Menú contextual sobre la superficie bajo el puntero (o general si no hay ninguna). */
function contextAt(cx, cy) {
  const hit = hitSurface(toProject(cx, cy));
  // Sobre una del grupo, el grupo se mantiene (Eliminar, Duplicar… van a todas); sobre otra, solo esa.
  if (hit && selIds().includes(hit.id)) { if (hit.id !== S.sel) select(hit.id, { keepGroup: true }); }
  else if (hit) select(hit.id);
  openContextMenu(app, cx, cy);
}

function onDown(e) {
  if (S.perfMode) return;   // modo actuación: el escenario no se edita
  $("#ov").setPointerCapture(e.pointerId);
  lastPointerType = e.pointerType;
  closeContextMenu();
  clearTimeout(pressTimer);
  // Pulsación larga (táctil): menú contextual.
  if (e.pointerType !== "mouse" && S.mode === "edit" && !S.projecting) {
    pressAt = { x: e.clientX, y: e.clientY };
    pressTimer = setTimeout(() => {
      if (pointers.size !== 1 || !pressAt) return;
      if (G?.type === "move" || G?.type === "point") { G.moved = false; G = { type: "idle" }; }
      haptic();
      contextAt(pressAt.x, pressAt.y);
    }, 600);
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (S.projecting && !S.guides) { showProjbar(); return; }
  if (pointers.size === 2) return startTwoFinger();
  if (pointers.size > 2) return;
  const p = toProject(e.clientX, e.clientY);
  const s = surf();

  if (S.tab === "lights" && S.mode === "edit") {
    const g = dmxHit(p);
    if (g) { G = g; return; }
  }
  if (S.mode === "draw") {
    const ds = surf();
    if (!ds) return;
    const uv = screenToUV(ds, p.x, p.y);
    if (S.draw.tool === "eraser") { G = { type: "erase" }; eraseAt(ds, uv); return; }
    const d = S.draw;
    S.live = { surfaceId: ds.id, sceneId: scene().id, stroke: { id: newStrokeId(), tool: d.tool, color: d.color, width: d.width, glow: d.glow, anim: d.anim, fill: d.fill, pts: [roundPt(uv.u, uv.v)] } };
    if (["line", "rect", "ellipse"].includes(d.tool)) S.live.stroke.pts.push(roundPt(uv.u, uv.v));
    G = { type: "draw" };
    return;
  }
  if (S.mode === "shape") {
    if (S.shapeKind === "trace") { S.draft = [p]; G = { type: "trace" }; }
    else {
      if (S.draft.length >= 3 && Math.hypot(S.draft[0].x - p.x, S.draft[0].y - p.y) < hitRadius()) { finishShape(); return; }
      S.draft.push(p); updateModebar();
      G = { type: "draftPoint", idx: S.draft.length - 1 };
    }
    return;
  }
  if (S.mode === "mask" && s) {
    const pts = s.mask.points.map(q => uvToScreen(s, q.x, q.y));
    const idx = hitPoint({ points: pts }, p, hitRadius());
    if (idx >= 0) { G = { type: "mask", idx }; haptic(); return; }
    const uv = screenToUV(s, p.x, p.y);
    s.mask.points.push({ x: uv.u, y: uv.v });
    G = { type: "mask", idx: s.mask.points.length - 1 };
    changed(); updateModebar();
    return;
  }
  if (S.mode !== "edit") { G = { type: "pan", last: { x: e.clientX, y: e.clientY } }; return; }

  // Ctrl (o ⌘) + clic: añadir o quitar de la selección; si queda seleccionada, se puede arrastrar el grupo.
  const onHandle = () => s && !s.locked && !s.hidden && (hitPoint(s, p, hitRadius()) >= 0
    || (rotHandle(s) && Math.hypot(rotHandle(s).x - p.x, rotHandle(s).y - p.y) < hitRadius(22))
    || edgesOf(s).some(eh => Math.hypot(eh.x - p.x, eh.y - p.y) < hitRadius(22))
    || (moveHandle(s) && Math.hypot(moveHandle(s).x - p.x, moveHandle(s).y - p.y) < hitRadius(14))
    || (scaleHandle(s) && Math.hypot(scaleHandle(s).x - p.x, scaleHandle(s).y - p.y) < hitRadius(18))
    || lineEndsOf(s).some(q => Math.hypot(q.x - p.x, q.y - p.y) < hitRadius(18)));
  if (e.pointerType === "mouse" && (e.ctrlKey || e.metaKey || (e.shiftKey && !onHandle()))) {
    const hit = hitSurface(p);
    if (hit) {
      toggleInSelection(hit.id);
      if (selIds().includes(hit.id) && !hit.locked) G = groupMove(hit, p, e);
      return;
    }
    G = { type: "marquee", p0: p, p1: p, add: true, moved: false };
    return;
  }
  // Modo edición: punto de la seleccionada → superficie → vacío.
  if (s && !s.locked && !s.hidden) {
    const idx = hitPoint(s, p, hitRadius());
    if (idx >= 0) {
      S.point = idx;
      const grabbed = s.points[idx];
      const linked = [];
      if (S.linkCorners) {
        const tol = hitRadius(7);
        for (const o of S.project.surfaces) {
          if (o.id === s.id || o.locked || o.hidden) continue;
          o.points.forEach((q, i) => { if (Math.hypot(q.x - grabbed.x, q.y - grabbed.y) < tol) linked.push(o.points[i]); });
        }
      }
      G = { type: "point", s, idx, linked, off: { x: grabbed.x - p.x, y: grabbed.y - p.y }, sx: e.clientX, sy: e.clientY, armed: false, start: s.points.map(q => ({ ...q })), c: centroid(s.points) };
      haptic();
      updateChrome();
      return;
    }
  }
  // Línea: sus dos extremos se cogen y se llevan donde sea (el grosor se mantiene).
  if (s && !s.locked && !s.hidden && s.lineW) {
    const ends = lineEndsOf(s), k = ends.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < hitRadius(18));
    if (k >= 0) {
      G = { type: "lineEnd", s, k, other: ends[1 - k], off: { x: ends[k].x - p.x, y: ends[k].y - p.y }, start: s.points.map(q => ({ ...q })) };
      S.point = -1; haptic(); updateChrome();
      return;
    }
  }
  // Asa «⤡»: agrandar o achicar sin deformar (alrededor del centro).
  if (s && !s.locked && !s.hidden) {
    const sh = scaleHandle(s);
    if (sh && Math.hypot(sh.x - p.x, sh.y - p.y) < hitRadius(18)) {
      const c = centroid(s.points);
      G = { type: "scale", s, c, r0: Math.max(1e-3, Math.hypot(p.x - c.x, p.y - c.y)), start: s.points.map(q => ({ ...q })), k: 1 };
      S.point = -1; haptic(); updateChrome();
      return;
    }
  }
  // Asa central «✥»: coge la superficie entera de un clic, aunque sea pequeña y las asas la tapen.
  if (s && !s.locked && !s.hidden && onViewScreen(s)) {
    const mh = moveHandle(s);
    if (mh && Math.hypot(mh.x - p.x, mh.y - p.y) < hitRadius(14)) {
      S.point = -1; updateChrome();
      G = groupMove(s, p, e);
      haptic();
      return;
    }
  }
  // Asa de giro: girar la superficie a cualquier ángulo.
  if (s && !s.locked && !s.hidden) {
    const rh = rotHandle(s);
    if (rh && Math.hypot(rh.x - p.x, rh.y - p.y) < hitRadius(22)) {
      const c = centroid(s.points);
      G = { type: "rotate", s, start: s.points.map(q => ({ ...q })), c, a0: Math.atan2(p.y - c.y, p.x - c.x), deg: 0 };
      S.point = -1;
      haptic();
      updateChrome();
      return;
    }
  }
  // Asas de los lados: cambiar el tamaño sin girar.
  if (s && !s.locked && !s.hidden) {
    const r = hitRadius(22);
    const eh = edgesOf(s).find(e => Math.hypot(e.x - p.x, e.y - p.y) < r);
    if (eh) {
      // Esquinas de otras superficies que coinciden con los puntos que se mueven: van juntas.
      const links = [];
      if (S.linkCorners) {
        const tol = hitRadius(7);
        s.points.forEach((q, i) => {
          if (!eh.w[i]) return;
          for (const o of S.project.surfaces) {
            if (o.id === s.id || o.locked || o.hidden) continue;
            for (const op of o.points) if (Math.hypot(op.x - q.x, op.y - q.y) < tol) links.push({ i, op, x0: op.x, y0: op.y });
          }
        });
      }
      G = { type: "edge", s, h: eh, start: s.points.map(q => ({ ...q })), p0: p, links };
      S.point = -1;
      haptic();
      updateChrome();
      return;
    }
  }
  const hit = hitSurface(p);
  if (hit) {
    // Clic en una del grupo: se mueven todas; en otra, se selecciona solo esa.
    if (!selIds().includes(hit.id)) select(hit.id);
    else if (hit.id !== S.sel) select(hit.id, { keepGroup: true });
    S.point = -1;
    updateChrome();
    if (!hit.locked) G = groupMove(hit, p, e);
    return;
  }
  if (S.projecting) { if (S.sel) select(null); showProjbar(); G = { type: "pan", last: { x: e.clientX, y: e.clientY } }; return; }
  // Ratón en el vacío: recuadro para seleccionar varias (botón central o Alt: desplazar la vista).
  if (e.pointerType === "mouse" && e.button === 0 && !e.altKey) { G = { type: "marquee", p0: p, p1: p, add: false, moved: false }; return; }
  if (S.sel) { select(null); }
  G = { type: "pan", last: { x: e.clientX, y: e.clientY } };
}
/** Arrastre de la superficie tocada y, si está en la selección, de todas las seleccionadas. */
function groupMove(hit, p, e) {
  const ids = selIds().includes(hit.id) ? selIds() : [hit.id];
  const members = ids.map(i => surf(i)).filter(x => x && !x.locked && !x.hidden).map(x => ({ s: x, start: x.points.map(q => ({ ...q })) }));
  return { type: "move", s: hit, members, all: members.flatMap(m => m.start), ex: new Set(members.map(m => m.s)), p0: p, start: hit.points.map(q => ({ ...q })), moved: false, sx: e.clientX, sy: e.clientY, armed: false };
}
/** Asa central para mover toda la superficie (en el centro de su contorno). */
/** Asas de los lados (las líneas no: se estiran por sus extremos y su grosor va en los ajustes). */
const edgesOf = (s) => s.lineW ? [] : edgeHandles(s);
/** Asa «⤡» de tamaño: esquina de abajo a la derecha, por fuera; arrastrar agranda o achica sin deformar. */
function scaleHandle(s) {
  if (s.face3d || s.locked) return null;
  const v = currentView(), d = DPR(), b = bbox(surfaceOutline(s)), off = 16 * d / v.sx;
  let x = b.x + b.w + off, y = b.y + b.h + off;
  const c = $("#ov"), sx = x * v.sx + v.tx, sy = y * v.sy + v.ty;
  if (sx > c.width - 20 * d || sy > c.height - 20 * d) { x = b.x + b.w - off; y = b.y + b.h - off; }
  return { x, y };
}
app.scaleHandle = scaleHandle;
app.sendState = () => sendState(true);
app.dragKind = () => G?.type || null;   // pruebas
app.lineRebuild = (s, a, b) => M.rebuildLine(s, a, b);
/** Extremos de una línea (se arrastran libremente; Mayús = de 15 en 15°). */
const lineEndsOf = (s) => (s.lineW && !s.locked ? M.lineEnds(s) : []);
app.lineEnds = lineEndsOf;
function moveHandle(s) {
  if (s.face3d) return null;
  const v = currentView(), b = bbox(s.points), d = DPR();
  // Solo si la superficie es lo bastante grande en pantalla para que el asa no tape las esquinas.
  if (b.w * v.sx < 44 * d && b.h * v.sy < 44 * d) return null;
  return centroid(s.points);
}
app.moveHandle = moveHandle;

function startTwoFinger() {
  // Cancela el gesto de un dedo y empieza uno de dos dedos.
  if (G?.type === "draw") S.live = null;
  if (G?.type === "trace") S.draft = [];
  const tf = twoFinger();
  const s = surf();
  const mid = toProject(tf.cx, tf.cy);
  if (S.mode === "edit" && s && !s.locked && (G?.type === "move" || G?.type === "point" || pointInPolygon(mid, surfaceOutline(s)))) {
    G = { type: "pinch", s, start: s.points.map(p => ({ ...p })), c: centroid(s.points), tf0: tf, mid0: mid };
  } else {
    G = { type: "view", tf0: tf, zoom0: S.view.zoom, pan0: { ...S.view } };
  }
}

/**
 * Los ratones de 500-1000 Hz mandan muchos movimientos por fotograma: se atiende solo el último
 * de cada fotograma (la imagen se dibuja una vez por fotograma igualmente). Menos trabajo = el
 * arrastre va fluido y la superficie no se queda atrás del ratón.
 */
let movePending = null, moveRaf = 0, hoverPending = null;
function queueMove(e) {
  if (!pointers.has(e.pointerId)) {
    if (!hoverPending) requestAnimationFrame(() => { const h = hoverPending; hoverPending = null; if (h && !pointers.size) hoverCursor(h); });
    hoverPending = e; return;
  }
  // Con dos dedos cuenta la posición de cada uno: se guarda ya y el gesto se calcula en el fotograma.
  if (movePending && movePending.pointerId !== e.pointerId) onMove(movePending);
  movePending = e;
  if (!moveRaf) moveRaf = requestAnimationFrame(flushMove);
}
function flushMove() {
  moveRaf = 0;
  const e = movePending; movePending = null;
  if (e) onMove(e);
}
/** Ratón sin pulsar: el cursor dice qué se moverá (esquina, lado, giro o toda la superficie). */
let hoverWhat = "";
function hoverCursor(e) {
  if (e.pointerType !== "mouse" || S.mode !== "edit" || S.projecting || S.perfMode) { if (hoverWhat) { hoverWhat = ""; $("#ov").style.cursor = ""; } return; }
  const p = toProject(e.clientX, e.clientY), s = surf();
  let what = "";
  if (s && !s.locked && !s.hidden) {
    if (hitPoint(s, p, hitRadius()) >= 0) what = "crosshair";
    else if (moveHandle(s) && Math.hypot(moveHandle(s).x - p.x, moveHandle(s).y - p.y) < hitRadius(14)) what = "move";
    else if (lineEndsOf(s).some(q => Math.hypot(q.x - p.x, q.y - p.y) < hitRadius(18))) what = "crosshair";
    else if (scaleHandle(s) && Math.hypot(scaleHandle(s).x - p.x, scaleHandle(s).y - p.y) < hitRadius(18)) what = "nwse-resize";
    else { const rh = rotHandle(s); if (rh && Math.hypot(rh.x - p.x, rh.y - p.y) < hitRadius(22)) what = "grab"; }
    if (!what) { const eh = edgesOf(s).find(h => Math.hypot(h.x - p.x, h.y - p.y) < hitRadius(22)); if (eh) what = Math.abs(eh.nx) > Math.abs(eh.ny) ? "ew-resize" : "ns-resize"; }
  }
  if (!what) { const hit = hitSurface(p); what = hit ? (hit.locked ? "not-allowed" : "move") : ""; }
  if (what !== hoverWhat) { hoverWhat = what; $("#ov").style.cursor = what; }
}

function onMove(e) {
  if (!pointers.has(e.pointerId)) return;
  if (pressAt && Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 10) { clearTimeout(pressTimer); pressAt = null; }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!G) return;
  // Margen antes de mover: un toque para seleccionar nunca mueve nada (el dedo siempre tiembla un poco).
  if ((G.type === "point" || G.type === "move") && !G.armed) {
    if (Math.hypot(e.clientX - G.sx, e.clientY - G.sy) < (e.pointerType === "mouse" ? 3 : 9)) return;
    G.armed = true;
  }
  const p = toProject(e.clientX, e.clientY);
  S.snapLines = null;
  switch (G.type) {
    case "pixmap": case "fixture": {
      const dx = (p.x - G.p0.x) / S.project.width, dy = (p.y - G.p0.y) / S.project.height;
      if (G.type === "fixture") { G.f.x = G.start.x + dx; G.f.y = G.start.y + dy; }
      else if (G.mode === "resize") { G.pm.w = Math.max(0.005, G.start.w + dx); G.pm.h = Math.max(0.002, G.start.h + dy); }
      else { G.pm.x = G.start.x + dx; G.pm.y = G.start.y + dy; }
      G.moved = true;
      changed();
      break;
    }
    case "point": {
      let np = { x: p.x + G.off.x, y: p.y + G.off.y };
      // Mayús: escalar toda la superficie desde el centro (mantiene la forma).
      if (e.shiftKey) {
        const a = G.start[G.idx], k = Math.hypot(np.x - G.c.x, np.y - G.c.y) / Math.max(1, Math.hypot(a.x - G.c.x, a.y - G.c.y));
        transformPoints(G.start, G.c, k, 0).forEach((q, i) => { G.s.points[i].x = q.x; G.s.points[i].y = q.y; });
        G.moved = true; G.at = G.s.points[G.idx];
        changed({ geom: G.s });
        break;
      }
      if (!e.altKey) np = snapPoint(np, G.s, G.linked);
      const old = G.s.points[G.idx];
      const dx = np.x - old.x, dy = np.y - old.y;
      old.x = np.x; old.y = np.y;
      for (const q of G.linked) { q.x += dx; q.y += dy; }
      G.moved = true; G.at = np;
      changed(G.linked.length ? {} : { geom: G.s });
      break;
    }
    case "edge": {
      const pts = dragEdge(G.start, G.h, p.x - G.p0.x, p.y - G.p0.y);
      pts.forEach((q, i) => { G.s.points[i].x = q.x; G.s.points[i].y = q.y; });
      for (const l of G.links) { l.op.x = l.x0 + pts[l.i].x - G.start[l.i].x; l.op.y = l.y0 + pts[l.i].y - G.start[l.i].y; }
      G.moved = true; G.at = { x: G.h.x + (p.x - G.p0.x), y: G.h.y + (p.y - G.p0.y) };
      changed(G.links.length ? {} : { geom: G.s });
      break;
    }
    case "scale": {
      let k = Math.hypot(p.x - G.c.x, p.y - G.c.y) / G.r0;
      k = Math.max(0.03, Math.min(40, k));
      if (Math.abs(k - 1) < 0.03) k = 1;                  // se engancha al tamaño de partida
      scaleInto(G.s, G.start, G.c, k);
      G.k = k; G.moved = true;
      changed({ geom: G.s });
      break;
    }
    case "lineEnd": {
      let q = { x: p.x + G.off.x, y: p.y + G.off.y };
      const o = G.other, L = Math.hypot(q.x - o.x, q.y - o.y);
      let a = Math.atan2(q.y - o.y, q.x - o.x) * 180 / Math.PI;
      const step = e.shiftKey ? 15 : 90, snap = Math.round(a / step) * step;
      if (e.shiftKey || Math.abs(a - snap) < 3) { a = snap * Math.PI / 180; q = { x: o.x + Math.cos(a) * L, y: o.y + Math.sin(a) * L }; }   // recta: horizontal o vertical
      if (L > 2) G.k ? M.rebuildLine(G.s, o, q) : M.rebuildLine(G.s, q, o);
      G.moved = true; G.at = q;
      changed({ geom: G.s });
      break;
    }
    case "rotate": {
      let deg = (Math.atan2(p.y - G.c.y, p.x - G.c.x) - G.a0) * 180 / Math.PI;
      deg = ((deg + 540) % 360) - 180;
      const snap = Math.round(deg / 45) * 45;
      if (Math.abs(deg - snap) < 3) deg = snap;            // se «engancha» a 0°, 45°, 90°…
      const pts = transformPoints(G.start, G.c, 1, deg * Math.PI / 180);
      pts.forEach((q, i) => { G.s.points[i].x = q.x; G.s.points[i].y = q.y; });
      G.deg = deg; G.moved = true;
      changed({ geom: G.s });
      break;
    }
    case "move": {
      // Desde la posición inicial (sin acumular errores) y con imán a bordes, centro y otras superficies.
      let dx = p.x - G.p0.x, dy = p.y - G.p0.y;
      const many = G.members && G.members.length > 1;
      if (!e.altKey) [dx, dy] = many ? snapMove(G.all, dx, dy, G.ex) : snapMove(G.start, dx, dy, G.s);
      if (many) for (const m of G.members) m.start.forEach((q, i) => { m.s.points[i].x = q.x + dx; m.s.points[i].y = q.y + dy; });
      else G.start.forEach((q, i) => { G.s.points[i].x = q.x + dx; G.s.points[i].y = q.y + dy; });
      G.moved = true;
      changed({ geom: many ? G.members.map(m => m.s) : G.s });
      break;
    }
    case "marquee": {
      G.p1 = p;
      G.moved = G.moved || Math.hypot(p.x - G.p0.x, p.y - G.p0.y) > hitRadius(3);
      break;
    }
    case "pinch": {
      if (pointers.size < 2) break;
      const tf = twoFinger();
      const k = tf.d / Math.max(10, G.tf0.d), rot = tf.ang - G.tf0.ang;
      const mid = toProject(tf.cx, tf.cy);
      const pts = transformPoints(G.start, G.c, k, rot);
      for (let i = 0; i < pts.length; i++) { G.s.points[i].x = pts[i].x + mid.x - G.mid0.x; G.s.points[i].y = pts[i].y + mid.y - G.mid0.y; }
      G.moved = true;
      changed({ geom: G.s });
      break;
    }
    case "view": {
      if (pointers.size < 2) break;
      const tf = twoFinger();
      S.view.zoom = Math.max(0.3, Math.min(12, G.zoom0 * tf.d / Math.max(10, G.tf0.d)));
      S.view.panX = G.pan0.panX + (tf.cx - G.tf0.cx);
      S.view.panY = G.pan0.panY + (tf.cy - G.tf0.cy);
      break;
    }
    case "pan": {
      if (S.view.zoom === 1 && !S.projecting) break;
      S.view.panX += e.clientX - G.last.x; S.view.panY += e.clientY - G.last.y;
      G.last = { x: e.clientX, y: e.clientY }; G.moved = true;
      break;
    }
    case "draw": {
      const ds = surf(S.live?.surfaceId);
      if (!ds || !S.live) break;
      const uv = screenToUV(ds, p.x, p.y), pts = S.live.stroke.pts;
      if (["line", "rect", "ellipse"].includes(S.live.stroke.tool)) pts[1] = roundPt(uv.u, uv.v);
      else {
        const last = pts[pts.length - 1];
        if (Math.hypot(uv.u - last[0], uv.v - last[1]) > 0.0025) pts.push(roundPt(uv.u, uv.v));
      }
      G.at = p;
      break;
    }
    case "erase": { const ds = surf(); if (ds) eraseAt(ds, screenToUV(ds, p.x, p.y)); break; }
    case "trace": {
      const last = S.draft[S.draft.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) > hitRadius(4)) S.draft.push(p);
      G.at = p;
      break;
    }
    case "draftPoint": S.draft[G.idx] = p; G.at = p; break;
    case "mask": {
      const s = surf();
      const uv = screenToUV(s, p.x, p.y);
      s.mask.points[G.idx] = { x: uv.u, y: uv.v };
      G.at = p;
      changed();
      break;
    }
  }
}

function onUp(e) {
  if (movePending) { cancelAnimationFrame(moveRaf); moveRaf = 0; const m = movePending; movePending = null; onMove(m); }
  pointers.delete(e.pointerId);
  S.snapLines = null;
  clearTimeout(pressTimer); pressAt = null;
  if (!G) return;
  if (pointers.size === 1 && (G.type === "pinch" || G.type === "view")) {
    // Al levantar un dedo de dos, el gesto termina (no salta a mover).
    if (G.type === "pinch") { S.dirty = true; commit(); }
    G = { type: "idle" };
    return;
  }
  if (pointers.size > 0) return;
  switch (G.type) {
    case "point": case "move": case "pinch": case "edge": case "rotate": case "scale": case "lineEnd": if (G.moved) { S.dirty = true; commit(); } break;
    case "pixmap": case "fixture": if (G.moved) { commit(); renderPanel(); } break;
    case "marquee": {
      if (!G.moved) { if (!G.add && S.sel) select(null); break; }
      const x0 = Math.min(G.p0.x, G.p1.x), x1 = Math.max(G.p0.x, G.p1.x), y0 = Math.min(G.p0.y, G.p1.y), y1 = Math.max(G.p0.y, G.p1.y);
      // Entran las que el recuadro toca (no hace falta rodearlas enteras).
      const ids = S.project.surfaces.filter(x => !x.hidden && !x.face3d && onViewScreen(x)).filter(x => {
        const b = bbox(surfaceOutline(x)); return b.x <= x1 && b.x + b.w >= x0 && b.y <= y1 && b.y + b.h >= y0; }).map(x => x.id);
      setSelection(G.add ? [...selIds(), ...ids] : ids);
      if (ids.length > 1) toast(`${selIds().length} seleccionadas · arrastra una para moverlas todas`);
      break;
    }
    case "mask": commit(); break;
    case "draw": {
      if (S.live) {
        const ds = surf(S.live.surfaceId);
        const look = ds && M.lookOf(scene(), ds.id);
        const st = S.live.stroke;
        const tiny = ["line", "rect", "ellipse"].includes(st.tool) && Math.hypot(st.pts[1][0] - st.pts[0][0], st.pts[1][1] - st.pts[0][1]) < 0.004;
        if (look && !tiny) { look.source.strokes = look.source.strokes || []; look.source.strokes.push(st); changed(); commit(); }
      }
      S.live = null;
      if (S.tab === "draw") renderPanel();
      break;
    }
    case "erase": commit(); if (S.tab === "draw") renderPanel(); break;
    case "trace": {
      if (S.draft.length > 4) {
        S.draft = simplify(S.draft, hitRadius(3));
        if (S.draft.length >= 3) finishShape();
      } else S.draft = [];
      break;
    }
  }
  G = null;
  sendState(true);
}

function eraseAt(s, uv) {
  const look = M.lookOf(scene(), s.id);
  const strokes = look.source.strokes || [];
  const { aspect } = surfaceAspect(s);
  const i = hitStroke(strokes, uv.u, uv.v, 0.02, aspect);
  if (i >= 0) { strokes.splice(i, 1); changed(); haptic(); }
}

function finishShape() {
  if (S.draft.length < 3) { S.draft = []; return; }
  let pts = S.draft;
  if (pts.length > 64) pts = simplify(pts, hitRadius(6));
  if (pts.length > 64) pts = pts.filter((_, i) => i % Math.ceil(pts.length / 64) === 0);
  const s = M.createPoly({ name: uniqueName(S.shapeKind === "trace" ? "Forma libre" : "Polígono"), points: pts });
  addSurf(S.project, s, { type: "gen", gen: "plasma", color: "#00e5ff", color2: "#ff00aa" });
  S.draft = [];
  select(s.id);
  setMode("edit");
  changed({ panel: true }); commit();
  toast("Forma creada · elige su contenido");
  openTab("content");
}
A.finishShape = finishShape;
A.undoDraftPoint = () => { S.draft.pop(); updateModebar(); };

/* ---- empuje fino con flechas ---- */
function nudge(dx, dy) {
  const s = surf();
  if (!s || (s.locked && (S.point >= 0 || selIds().length < 2))) return;
  const step = (S.fine ? 0.25 : 2) * (S.project.width / 1920);
  const pts = S.point >= 0 ? [s.points[S.point]] : selIds().map(i => surf(i)).filter(x => x && !x.locked && !x.hidden).flatMap(x => x.points);
  for (const q of pts) { q.x += dx * step; q.y += dy * step; }
  changed(); commitSoon();
}
function cyclePoint(d = 1) {
  const s = surf();
  if (!s) return;
  const order = s.type === "quad" ? gridCornerIdx(s.cols, s.rows).concat(s.points.map((_, i) => i).filter(i => !gridCornerIdx(s.cols, s.rows).includes(i))) : s.points.map((_, i) => i);
  const at = order.indexOf(S.point);
  S.point = order[(at + d + order.length) % order.length];
  updateChrome();
}
A.nudge = nudge; A.cyclePoint = cyclePoint;

/* ======================================================================
   Interfaz: barra superior, dock, barras flotantes, panel
   ====================================================================== */
function buildChrome() {
  const set = (act, ic) => { const b = document.querySelector(`[data-act="${act}"]`); if (b) b.innerHTML = icon(ic); };
  set("menu", "menu"); set("undo", "undo"); set("redo", "redo"); set("play", "pause"); set("palette", "search");
  const nb = document.querySelector('[data-act="next"]');
  if (nb) nb.innerHTML = icon("ai") + "<span>¿Qué hago ahora?</span>";
  const gb = document.querySelector('[data-act="gif"]');
  if (gb) gb.innerHTML = icon("gif") + "<span>GIF</span>";
  const ndb = document.querySelector('[data-act="nodes"]');
  if (ndb) ndb.innerHTML = icon("nodes") + "<span>Nodos</span>";
  const nwb = document.querySelector('[data-act="news"]');
  if (nwb) nwb.innerHTML = icon("gift") + "<span>Novedades</span>";
  const tub = document.querySelector('[data-act="tutorial"]');
  if (tub) tub.innerHTML = icon("school") + "<span>Tutorial</span>";
  const lvb = document.querySelector('[data-act="live"]');
  if (lvb) lvb.innerHTML = icon("knob") + "<span>Directo</span>";
  document.querySelectorAll("#top [data-act]").forEach(b => b.addEventListener("click", () => {
    const a = b.dataset.act;
    if (a === "menu") openTab("menu");
    else if (a === "rename") renameProject();
    else if (a === "undo") A.undo();
    else if (a === "redo") A.redo();
    else if (a === "play") A.togglePlay();
    else if (a === "project") openTab("output");
    else if (a === "palette") openPalette(app);
    else if (a === "next") whatNow(app);
    else if (a === "gif") A.searchGifs();
    else if (a === "nodes") app.openNetwork();
    else if (a === "news") openNews(app);
    else if (a === "tutorial") app.startTutorial?.();
    else if (a === "record") A.record();
    else if (a === "live") A.toggleLive();
  }));
  buildDock();
  applyLayout();
  addEventListener("resize", () => applyLayout());
  setupSplit();
  renderMonitor();
  // Qué clip suena en la franja de capas (sin redibujarla entera).
  setInterval(() => { if (bigLayout()) paintLayerbar(document.getElementById("layerbar"), app); }, 200);
  // Perillas y pads del controlador en pantalla: ~16 veces por segundo para que el destello del pad se vea.
  setInterval(() => { if (liveOn() && !document.hidden) paintCtlstrip(app); }, 60);
  const vb = $("#viewbar");
  vb.append(
    Object.assign(btn({ ic: "fit", title: "Ajustar vista", onClick: () => fitView() }), { id: "vbFit" }),
    Object.assign(btn({ ic: "eye", title: "Vista previa sin guías", onClick: () => setMode(S.mode === "preview" ? "edit" : "preview") }), { id: "vbPreview" }));
  buildNudge();
}

/** Pestañas: en modo simple solo las de siempre; el modo profesional añade Control, Luces, 3D, Show…
 *  En el móvil no se amontonan: de pie caben 4 + «Más»; tumbado (o en pantallas medianas), 7 + «Más».
 *  El resto está en «Más» (una hoja con todas, grandes y con su nombre). */
function dockSlots() {
  const w = innerWidth, hgt = innerHeight;
  if (w < 600 && hgt > w) return 5;                 // teléfono de pie
  if (w < 1000 || hgt < 520) return 8;              // teléfono tumbado o tableta pequeña
  return Infinity;                                  // escritorio: todas
}
/** Grupo de cada pestaña en la barra lateral del escritorio. */
const DOCK_GROUPS = { add: "Crear", content: "Crear", fx: "Crear", shape: "Crear", layers: "Crear",
  scenes: "Show", live: "Show", audio: "Show", interactive: "Show", lights: "Show" };
const dockGroup = (id) => DOCK_GROUPS[id] || "Más";
const visibleTabs = () => TABS.filter(t => !(t.pro && !S.pro) && t.dock !== false);
function buildDock() {
  const dock = $("#dock");
  dock.innerHTML = "";
  const tabs = visibleTabs(), slots = dockSlots();
  const shown = tabs.length > slots ? tabs.slice(0, slots - 1) : tabs;
  const more = tabs.length > slots ? tabs.slice(slots - 1) : [];
  let grp = null;
  for (const t of shown) {
    const g = dockGroup(t.id);
    if (slots === Infinity && g !== grp) { grp = g; dock.append(h("i", { class: "dockgrp", "aria-hidden": "true" }, g)); }
    const b = h("button", { dataset: { tab: t.id }, class: t.pro ? "pro" : "", title: t.label, onclick: () => openTab(t.id) });
    b.innerHTML = icon(t.ic) + `<span>${t.label}</span>`;
    dock.append(b);
  }
  if (more.length) {
    const b = h("button", { class: "more", dataset: { more: more.map(t => t.id).join(" ") }, onclick: () => openMoreTabs(more) });
    b.innerHTML = icon("menu") + "<span>Más</span>";
    dock.append(b);
  }
  dock.classList.toggle("fit", more.length > 0);
  document.body.classList.toggle("pro", !!S.pro);
}
/** Hoja «Más»: el resto de pestañas, en rejilla. */
function openMoreTabs(list) {
  const grid = h("div", { class: "moretabs" }, ...list.map(t => {
    const b = h("button", { class: `moretab ${S.tab === t.id ? "on" : ""} ${t.pro ? "pro" : ""}`, onclick: () => { closeDialog(); if (S.tab !== t.id) openTab(t.id); } });
    b.innerHTML = icon(t.ic) + `<span>${t.label}</span>`;
    return b;
  }));
  dialog({ title: "Más", content: grid, buttons: [] });
}
let dockSlotsNow = 0;
addEventListener("resize", () => { const n = dockSlots(); if (n !== dockSlotsNow) { dockSlotsNow = n; buildDock(); updateChrome(); } });
function setPro(on) {
  S.pro = !!on;
  try { localStorage.setItem("lumamap:pro", S.pro ? "1" : "0"); } catch {}
  if (!S.pro && TABS.find(t => t.id === S.tab)?.pro) openTab(null);
  buildDock();
  updateChrome();
  if (S.tab === "menu") renderPanel();
}
app.setPro = setPro;
A.togglePro = () => { setPro(!S.pro); toast(S.pro ? "Modo profesional: + Tracking, Control, Rendimiento y Luces completas (pestañas marcadas PRO)" : "Modo simple: lo de siempre, sin lo técnico"); };
/** Calidad de la vista previa del editor (la salida conserva su calidad). */
A.setPreview = ({ scale, fps } = {}) => {
  if (scale) S.previewScale = scale;
  if (fps !== undefined) S.previewFps = fps;
  try { localStorage.setItem("lumamap:preview", JSON.stringify({ scale: S.previewScale || 1, fps: S.previewFps || 0 })); } catch {}
};

async function renameProject() {
  const n = await prompt("Nombre del proyecto", S.project.name);
  if (n && n.trim()) { S.project.name = n.trim(); changed(); commit(); }
}

function buildNudge() {
  const nd = $("#nudge");
  const mk = (ic, fn, cls = "") => {
    const b = h("button", { class: cls });
    b.innerHTML = ic.startsWith("<") ? ic : icon(ic);
    let timer = 0, rep = 0;
    const stop = () => { clearTimeout(timer); clearInterval(rep); };
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); fn(); timer = setTimeout(() => { rep = setInterval(fn, 50); }, 350); });
    b.addEventListener("pointerup", stop); b.addEventListener("pointerleave", stop); b.addEventListener("pointercancel", stop);
    return b;
  };
  nd.append(
    mk("target", () => cyclePoint(1), "mid"), mk("up", () => nudge(0, -1)), mk(`<span id="fineLbl">×1</span>`, () => { S.fine = !S.fine; updateChrome(); }, "mid"),
    mk("left", () => nudge(-1, 0)), h("span"), mk("right", () => nudge(1, 0)),
    mk("close", () => { S.point = -1; updateChrome(); }), mk("down", () => nudge(0, 1)), h("span"));
}

function updateChrome() {
  const s = surf();
  $("#projName").textContent = S.project.name;
  document.querySelector('[data-act="undo"]').disabled = !history.canUndo;
  document.querySelector('[data-act="redo"]').disabled = !history.canRedo;
  // Solo se reescribe lo que cambia (antes se rehacía en cada movimiento del ratón).
  const playBtn = document.querySelector('[data-act="play"]'), playK = S.playing ? "pause" : "play";
  if (playBtn.dataset.k !== playK) { playBtn.dataset.k = playK; playBtn.innerHTML = icon(playK); }
  const live = S.output || S.projecting;
  const cta = $("#btnProject");
  cta.classList.toggle("live", !!live);
  if (cta.dataset.k !== String(!!live)) { cta.dataset.k = String(!!live); cta.innerHTML = icon("project") + `<span>${live ? "EN VIVO" : "Proyectar"}</span>`; }
  document.querySelectorAll("#dock button").forEach(b => b.classList.toggle("on", b.dataset.tab ? b.dataset.tab === S.tab : !!S.tab && (b.dataset.more || "").split(" ").includes(S.tab)));
  // barra de selección
  const sb = $("#selbar");
  const showSel = s && !s.face3d && S.mode === "edit" && !S.projecting;
  sb.classList.toggle("show", !!showSel);
  const nSel = showSel ? selIds().length : 0;
  const selK = showSel ? s.id + ":" + !!s.locked + ":" + s.type + ":" + nSel : "";
  if (showSel && sb.dataset.k !== selK) {
    sb.dataset.k = selK;
    sb.innerHTML = "";
    if (nSel > 1) sb.append(h("span", { class: "selcount", title: "Ctrl+clic añade o quita · Esc deja solo una" }, `${nSel} seleccionadas`),
      btn({ label: "✕", kind: "icon", title: "Dejar solo una (Esc)", onClick: () => select(S.sel) }));
    else sb.append(btn({ label: "⬚", kind: "icon", title: "Seleccionar todas (Ctrl+A) · también: arrastra un recuadro en el vacío o Ctrl+clic", onClick: () => A.selectAll() }));
    sb.append(
      btn({ ic: "fit", kind: "icon", title: "Pantalla completa", onClick: A.fillFrame }),
      ...(s.type === "quad" ? [btn({ label: "⊡", kind: "icon", title: "Cuadrar: deja la superficie recta (rectángulo), en el mismo sitio · Mayús+Q", onClick: A.squareUp }) ] : []),
      btn({ label: "－", kind: "icon", title: "Más pequeña (o arrastra el cuadrito «⤡»; Alt + rueda)", onClick: () => A.scaleBy(0.9) }),
      btn({ label: "＋", kind: "icon", title: "Más grande (o arrastra el cuadrito «⤡»; Alt + rueda)", onClick: () => A.scaleBy(1.1) }),
      btn({ ic: "rotate", kind: "icon", title: "Girar 90°", onClick: () => A.rotateBy(90) }),
      btn({ ic: "copy", kind: "icon", title: "Duplicar", onClick: A.duplicate }),
      btn({ ic: s.locked ? "lock" : "unlock", kind: "icon", title: s.locked ? "Desbloquear" : "Bloquear", onClick: () => A.toggleLock() }),
      btn({ ic: "trash", kind: "icon", title: "Eliminar", onClick: () => A.remove() }));
  }
  // Con mosaico o varias pantallas: qué pantalla se edita, siempre a la vista (y se cambia con un toque).
  const scb = $("#scrbar");
  if (scb) {
    const g = M.mosaicGrid(S.project.settings.output.mosaic);
    const n = Math.max(g ? g.cols * g.rows : 0, ...S.project.surfaces.map(x => x.screen || 0));
    const showScr = n >= 2 && !S.projecting && S.mode !== "preview";
    scb.classList.toggle("show", showScr);
    const key = showScr ? n + ":" + (S.viewScreen || 0) : "";
    if (scb.dataset.k !== key) {
      scb.dataset.k = key;
      scb.replaceChildren(...(showScr ? [h("span", {}, "Editando"),
        ...[0, ...Array.from({ length: n }, (_, i) => i + 1)].map(k => h("button", { class: (S.viewScreen || 0) === k ? "on" : "", title: k ? `Poner contenido solo en P${k}` : "Ver todas las pantallas juntas", onclick: () => A.editScreen(k) }, k ? "P" + k : "Todas")),
        ...(n < M.MAX_SCREENS ? [h("button", { class: "add", title: `Añadir la pantalla P${n + 1} (hasta ${M.MAX_SCREENS})`, onclick: () => A.editScreen(n + 1) }, "＋")] : [])] : []));
    }
  }
  $("#nudge").classList.toggle("show", !!(s && S.point >= 0 && S.mode === "edit" && !s.locked && !S.projecting));
  const fl = document.getElementById("fineLbl");
  if (fl) fl.textContent = S.fine ? "fino" : "×1";
  $("#vbPreview")?.classList.toggle("on", S.mode === "preview");
  const empty = $("#empty");
  const isEmpty = !S.project.surfaces.length && !S.projecting && S.mode === "edit";
  empty.classList.toggle("show", isEmpty);
  if (isEmpty && !empty.firstChild) {
    empty.append(h("div", { class: "card" },
      h("h2", {}, "Empieza tu mapping"),
      h("p", {}, "Añade una superficie y ajusta sus esquinas sobre la pared, o dibuja directamente."),
      h("p", { class: "dropnote" }, matchMedia("(pointer: fine)").matches ? "O arrastra aquí fotos y videos desde una carpeta: cada uno sale en su superficie." : "O pulsa «Imagen o video» y elige de la galería."),
      h("div", { class: "row" },
        btn({ label: "Añadir", ic: "plus", kind: "primary wide", onClick: () => openTab("add") }),
        btn({ label: "Imagen o video", ic: "upload", kind: "wide", onClick: () => A.importMedia("new") }),
        btn({ label: "Dibujar", ic: "pen", kind: "wide", onClick: () => openTab("draw") }))));
  }
}
app.updateChrome = updateChrome;

function updateModebar() {
  const mb = $("#modebar");
  mb.innerHTML = "";
  let show = true;
  if (S.mode === "draw") {
    const s = surf();
    mb.append(h("span", {}, `✎ Dibujando en «${s?.name || "—"}»`),
      btn({ ic: "undo", kind: "icon", title: "Deshacer trazo", onClick: A.undoStroke }),
      btn({ label: "Listo", kind: "primary", onClick: () => openTab(null) }));
  } else if (S.mode === "shape") {
    mb.append(h("span", {}, S.shapeKind === "trace" ? "Traza el contorno con el dedo" : `Toca para añadir puntos (${S.draft.length})`));
    if (S.shapeKind === "points") {
      mb.append(btn({ ic: "undo", kind: "icon", onClick: A.undoDraftPoint }),
        btn({ label: "Listo", kind: "primary", onClick: finishShape, disabled: S.draft.length < 3 }));
    }
    mb.append(btn({ ic: "close", kind: "icon", title: "Cancelar", onClick: () => setMode("edit") }));
  } else if (S.mode === "mask") {
    const s = surf();
    mb.append(h("span", {}, `Máscara: toca para añadir puntos (${s?.mask.points.length || 0})`),
      btn({ ic: "undo", kind: "icon", onClick: () => { s?.mask.points.pop(); changed(); updateModebar(); } }),
      btn({ label: "Listo", kind: "primary", onClick: () => { setMode("edit"); renderPanel(); } }));
  } else show = false;
  mb.classList.toggle("show", show && !S.projecting);
}
app.updateModebar = updateModebar;

/* ---- Monitor de «Salida» (diseño grande): lo que sale de verdad, sin asas ni rejilla ---- */
const mon = { o: null, w: 0, h: 0, last: 0, on: true, cost: 0 };
try { mon.on = localStorage.getItem("lumamap:monitor") !== "0"; } catch {}
function monFree() { if (!mon.o) return; mon.o.comp.dispose(); mon.o.r.gl.getExtension("WEBGL_lose_context")?.loseContext(); mon.o.canvas.remove(); mon.o = null; }
function renderMonitor() {
  const box = $("#monitor");
  if (!box) return;
  box.innerHTML = "";
  box.classList.toggle("off", !mon.on);
  const tag = h("span", { class: "mscr" }, "");
  box.append(h("div", { class: "mhead" }, h("i", { class: "mdot" }), h("span", {}, "Salida"), tag, h("span", { class: "grow" }),
    h("button", { title: mon.on ? "Ocultar el monitor (ahorra tarjeta gráfica)" : "Ver lo que sale por el proyector", "data-mon": "toggle", onclick: () => {
      mon.on = !mon.on; try { localStorage.setItem("lumamap:monitor", mon.on ? "1" : "0"); } catch {}
      if (!mon.on) monFree();
      renderMonitor();
    } }, mon.on ? "Ocultar" : "Ver")),
    h("div", { class: "mview", title: "Lo que sale por el proyector ahora mismo (con el brillo general, el apagón y los efectos de pantalla)" }));
  box.style.setProperty("--mar", `${S.project.width}/${S.project.height}`);
}
/**
 * Un fotograma del monitor, como mucho 12 por segundo (4 con shaders o 3D pesados), y nunca más
 * del ~7 % del tiempo: mide lo que tarda y espera 14 veces eso (en un PC sin tarjeta gráfica, 1-2 por segundo).
 */
function tickMonitor(now) {
  const box = $("#monitor");
  if (!box || !bigLayout() || !mon.on || document.hidden) { if (mon.o && (!mon.on || !bigLayout())) monFree(); return; }
  if (now - mon.last < Math.min(1000, Math.max(heavyOnScreen() ? 250 : 83, mon.cost * 14))) return;
  mon.last = now;
  const P = S.project;
  if (mon.o && (mon.w !== P.width || mon.h !== P.height)) monFree();
  if (!mon.o) {
    const view = box.querySelector(".mview");
    if (!view) return;
    try { mon.o = offscreenRenderer(false, 200); } catch { mon.on = false; renderMonitor(); return; }
    mon.w = P.width; mon.h = P.height;
    box.style.setProperty("--mar", `${P.width}/${P.height}`);
    view.append(mon.o.canvas);
  }
  const t0 = performance.now();
  try { renderOff(mon.o, now); mon.o.r.gl.finish?.(); } catch (e) { console.warn("monitor", e); }
  mon.cost = mon.cost * 0.7 + (performance.now() - t0) * 0.3;
  const scr = offScreen();
  const tag = box.querySelector(".mscr");
  if (tag) tag.textContent = scr ? `· P${scr}` : "";
  box.classList.toggle("black", !!S.blackout || S.master <= 0);
}
app.monitorCanvas = () => mon.o?.canvas || null;

/* ---- Divisor entre la vista y la mesa de clips ---- */
function setupSplit() {
  const sp = $("#lbsplit"), bar = $("#layerbar");
  if (!sp || !bar) return;
  const setH = (px) => { bar.style.setProperty("--lbh", px + "px"); bar.classList.add("sized"); };
  try { const v = +localStorage.getItem("lumamap:lbh"); if (v > 0) setH(v); } catch {}
  sp.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); sp.setPointerCapture?.(e.pointerId); sp.classList.add("drag");
    const y0 = e.clientY, h0 = bar.getBoundingClientRect().height, max = $("#center").getBoundingClientRect().height * 0.75;
    const move = (ev) => setH(Math.round(Math.max(60, Math.min(max, h0 + (y0 - ev.clientY)))));
    const up = () => {
      sp.classList.remove("drag"); sp.removeEventListener("pointermove", move); sp.removeEventListener("pointerup", up); sp.removeEventListener("pointercancel", up);
      try { localStorage.setItem("lumamap:lbh", String(Math.round(bar.getBoundingClientRect().height))); } catch {}
      dispatchEvent(new Event("resize"));
    };
    sp.addEventListener("pointermove", move); sp.addEventListener("pointerup", up); sp.addEventListener("pointercancel", up);
  });
  sp.addEventListener("dblclick", () => { bar.classList.remove("sized"); bar.style.removeProperty("--lbh"); try { localStorage.removeItem("lumamap:lbh"); } catch {} dispatchEvent(new Event("resize")); });
}

/** Diseño grande (tipo Resolume): pantallas de ordenador a partir de 1100 × 640. */
const bigLayout = () => document.body.classList.contains("rlayout");
function applyLayout() {
  const big = matchMedia("(min-width:1100px) and (min-height:640px)").matches;
  if (big === bigLayout() && applyLayout.done) return;
  applyLayout.done = true;
  document.body.classList.toggle("rlayout", big);
  $("#panel").classList.toggle("open", !!S.tab || big);
  // El modo directo solo cabe en la pantalla grande; se recuerda entre sesiones.
  let wantLive = false;
  try { wantLive = localStorage.getItem("lumamap:live") === "1"; } catch {}
  if (big && wantLive && !liveOn()) setLive(true);
  else if (!big && liveOn()) document.body.classList.remove("live");
  renderPanel(); renderBar();
}
app.bigLayout = bigLayout;
function renderBar() { if (bigLayout()) renderLayerbar(app); }
app.renderLayerbar = renderBar;
function openTab(id) {
  if (id === "show") id = "scenes";   // Show y Escenas son una sola pestaña (las escenas son las cues)
  if (id && S.tab === id) id = null; // tocar la pestaña activa la cierra
  const prev = S.tab;
  S.tab = id;
  if (prev === "draw" && id !== "draw" && S.mode === "draw") setMode("edit");
  if (prev === "lights" && id !== "lights") dmx.monitoring = false;
  if (prev === "shape" && id !== "shape" && S.mode === "mask") setMode("edit");
  if (id === "draw") { ensureDrawingSurface(); setMode("draw"); }
  $("#panel").classList.toggle("open", !!id || bigLayout());
  renderPanel();
  updateChrome();
  requestAnimationFrame(() => {}); // el escenario se reajusta en el siguiente fotograma
}
app.openTab = openTab;
/** «🖥 Por pantalla»: el tablero con una columna por pantalla (En vivo). */
app.openBoard = () => { S.liveSub = "screens"; if (S.tab === "live") renderPanel(); else openTab("live"); };

function renderPanel() {
  // En el diseño grande, sin pestaña abierta, el panel de la derecha muestra los ajustes de lo elegido.
  const tab = S.tab || (bigLayout() ? "inspect" : null);
  renderBar();
  if (!tab) return;
  const def = PANELS[tab];
  if (!def) return;
  const head = $("#panelHead"), body = $("#panelBody");
  const scroll = body.dataset.tab === tab ? body.scrollTop : 0;   // otra pestaña: empieza arriba
  body.dataset.tab = tab;
  head.innerHTML = "";
  head.append(h("h2", {}, def.title(app)), ...(S.tab ? [btn({ ic: "close", kind: "icon", title: bigLayout() ? "Volver a los ajustes" : "Cerrar", onClick: () => openTab(null) })] : []));
  body.innerHTML = "";
  body.append(def.render(app));
  // El tablero «Por pantalla» necesita sitio: el panel se ensancha mientras se ve.
  $("#panel").classList.toggle("wide", !!body.querySelector(".sboard"));
  body.scrollTop = scroll;
  markMappedControls();
}
app.renderPanel = renderPanel;

/* ======================================================================
   Teclado (Bluetooth / USB / escritorio)
   ====================================================================== */
function bindKeys() {
  // Editor de redes abierto: sus atajos primero (Tab, Supr, Ctrl+C…), y nada llega al escenario.
  // Con el Estudio de shaders abierto, las teclas son suyas (salvo Esc, que lo cierra).
  addEventListener("keydown", (e) => { if (studioOpen() && e.key !== "Escape" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) e.stopImmediatePropagation(); }, true);
  addEventListener("keydown", (e) => { handleNetKey(app, e); }, true);
  addEventListener("keyup", (e) => { handleNetKey(app, e); }, true);
  // Atajos del 3D (Numpad, G/R/S…) antes que los del 2D mientras la ventana 3D está abierta.
  addEventListener("keydown", (e) => { if (!S.perfMode) handle3dKey(app, e); }, true);
  addEventListener("keyup", (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && document.activeElement.type !== "range") return;
    params.input({ src: "key", key: keyOf(e), on: false, label: "Soltar " + keyOf(e) });
  });
  addEventListener("keydown", (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && document.activeElement.type !== "range") return;
    // Modo actuación: solo teclas de show (GO, BACK, apagón, emergencia, play) y las asignadas.
    if (S.perfMode && !params.learning) {
      const k2 = keyOf(e);
      if (k2 === "Ctrl+Shift+E") { e.preventDefault(); A.emergency(); return; }
      if (!S.project.settings.control.mappings.some(m => m.src === "key" && m.key === k2)) {
        if (e.key === "Enter" || e.key === "PageDown" || e.key === "ArrowRight") { e.preventDefault(); A.stepScene(1); }
        else if (e.key === "PageUp" || e.key === "ArrowLeft") { e.preventDefault(); A.stepScene(-1); }
        else if (e.key === " ") { e.preventDefault(); A.togglePlay(); }
        else if (e.key === "b" || e.key === "B") A.blackout();
        else if ((e.key === "Escape" && e.shiftKey) || e.key === "F10") { e.preventDefault(); A.togglePerfMode(false); }
        if (!e.repeat) params.input({ src: "key", key: k2, on: true, label: k2 });
        return;
      }
    }
    // Teclas como fuente del motor de parámetros (aprender o teclas asignadas).
    if (!e.repeat && e.key !== "Escape" && !["Shift", "Control", "Alt", "Meta"].includes(e.key)) {
      if (params.learning) { e.preventDefault(); params.input({ src: "key", key: keyOf(e), on: true, label: keyOf(e) }); return; }
      if (!document.getElementById("modal").classList.contains("show") &&
        S.project.settings.control.mappings.some(m => m.src === "key" && m.key === keyOf(e) && m.enabled !== false)) {
        e.preventDefault(); params.input({ src: "key", key: keyOf(e), on: true, label: keyOf(e) }); return;
      }
    }
    if (document.getElementById("modal").classList.contains("show") && e.key !== "Escape") return;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    if (k === "Enter" && document.activeElement?.tagName === "BUTTON") return;   // Enter pulsa el botón enfocado
    // Movimiento fino y teclas de edición directa.
    const m = e.shiftKey ? 10 : 1;
    switch (k) {
      case "ArrowLeft": e.preventDefault(); for (let i = 0; i < m; i++) nudge(-1, 0); return;
      case "ArrowRight": e.preventDefault(); for (let i = 0; i < m; i++) nudge(1, 0); return;
      case "ArrowUp": e.preventDefault(); for (let i = 0; i < m; i++) nudge(0, -1); return;
      case "ArrowDown": e.preventDefault(); for (let i = 0; i < m; i++) nudge(0, 1); return;
      case "Tab": e.preventDefault(); cyclePoint(e.shiftKey ? -1 : 1); return;
      case "Escape": closeContextMenu(); back(); return;
      case "Backspace": if (S.sel) A.remove(); return;
    }
    if (ctrl && k.toLowerCase() === "z" && e.shiftKey) { e.preventDefault(); A.redo(); return; }
    // Atajos del registro de comandos.
    const cmd = KEYS.get(keyOf(e));
    if (cmd) {
      if (cmd.needsSel && !S.sel) return;
      e.preventDefault();
      cmd.run();
      return;
    }
    if (!ctrl && /^[1-9]$/.test(k) && S.project.scenes[+k - 1]) A.goScene(S.project.scenes[+k - 1].id);
  });
}

/** Botón atrás (Android) / Escape: cierra lo más reciente. Devuelve true si lo consumió. */
function back() {
  if (closeDialog()) return true;
  if (studioOpen()) { closeStudio(); return true; }
  if (networkEditorOpen()) { closeNetworkEditor(); return true; }
  if (S.projecting) { A.projectHere(false); return true; }
  if (S.mode === "shape" || S.mode === "mask") { setMode("edit"); return true; }
  if (S.tab) { openTab(null); return true; }
  if (S.point >= 0) { S.point = -1; updateChrome(); return true; }
  if (selIds().length > 1) { select(S.sel); renderPanel(); return true; }
  if (S.group.length) S.group = [];
  if (S.sel) { select(null); return true; }
  return false;
}
window.__lumaBack = back;

/* ======================================================================
   Bucle de render
   ====================================================================== */
let lastNow = 0;
let fpsAvg = 60;
const ovCtx = () => $("#ov").getContext("2d");

/** Escala de la vista previa del editor (no afecta a la salida ni a la grabación). */
const previewK = () => (S.projecting ? 1 : S.previewScale || 1);
function layoutStage(v) {
  const d = DPR(), P = S.project, pk = previewK();
  renderer.resize(v.cw * pk, v.ch * pk);
  const ov = $("#ov");
  if (ov.width !== Math.round(v.cw) || ov.height !== Math.round(v.ch)) { ov.width = Math.round(v.cw); ov.height = Math.round(v.ch); }
  const fr = $("#frame").style;
  const L = v.tx / d, T = v.ty / d, W = P.width * v.sx / d, H = P.height * v.sy / d;
  fr.left = L + "px"; fr.top = T + "px"; fr.width = W + "px"; fr.height = H + "px";
  for (const id of ["#refImg", "#refCam"]) {
    const el = $(id), on = id === "#refImg" ? !!S.ref.url : S.ref.camera;
    el.style.display = on && !S.projecting ? "block" : "none";
    if (on) Object.assign(el.style, { left: L + "px", top: T + "px", width: W + "px", height: H + "px", opacity: S.ref.opacity });
  }
}

/* ---------------- Medición de rendimiento (datos reales del bucle) ---------------- */
const perf = {
  dts: [], works: [], dropped: 0, frames: 0, since: performance.now(),
  add(dtMs, workMs) {
    this.frames++;
    this.dts.push(dtMs); this.works.push(workMs);
    if (this.dts.length > 240) { this.dts.shift(); this.works.shift(); }
    // Intervalo de la pantalla: se recalcula cada 60 fotogramas (antes se ordenaba todo en cada uno).
    if (!this.refresh || this.frames % 60 === 0) { const sorted = [...this.dts].sort((a, b) => a - b); this.refresh = sorted[Math.floor(sorted.length * 0.1)] || 16.7; }
    const refresh = this.refresh;
    if (dtMs > refresh * 1.6) this.dropped += Math.round(dtMs / refresh) - 1;
  },
  snapshot() {
    const n = this.dts.length || 1, avg = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
    const sorted = [...this.dts].sort((a, b) => a - b);
    return {
      fps: 1000 / avg(this.dts), frameMs: avg(this.dts), frameMax: Math.max(0, ...this.dts),
      workMs: avg(this.works), workMax: Math.max(0, ...this.works), dropped: this.dropped,
      refreshHz: 1000 / (sorted[Math.floor(n * 0.1)] || 16.7), frames: this.frames, seconds: (performance.now() - this.since) / 1000,
    };
  },
  reset() { this.dts = []; this.works = []; this.dropped = 0; this.frames = 0; this.refresh = 0; this.since = performance.now(); },
};
app.perf = () => ({
  ...perf.snapshot(),
  preview: { scale: previewK(), fps: S.previewFps || 0 },
  videos: pool.videos().map(r => {
    const q = r.el.getVideoPlaybackQuality?.() || {};
    return { name: S.project.media.find(m => m.id === r.id)?.name || r.id, w: r.el.videoWidth, h: r.el.videoHeight,
      decoded: q.totalVideoFrames || 0, dropped: q.droppedVideoFrames || 0, paused: r.el.paused };
  }),
  outputs: [...hosted.entries()].filter(([, w]) => !w.closed).map(([n]) => n),
  heap: performance.memory ? { used: performance.memory.usedJSHeapSize, limit: performance.memory.jsHeapSizeLimit } : null,
  midiMsgs: params.monitor.length,
});
app.perfReset = () => perf.reset();

/**
 * Bucle principal. Lo mueve requestAnimationFrame; si la ventana del editor se
 * minimiza o queda tapada el navegador deja de dar fotogramas, y entonces un
 * temporizador mantiene vivo el show (reloj, salidas, luces, MIDI, audio).
 */
let lastRun = 0, inFrame = false;
function rafLoop(t) { requestAnimationFrame(rafLoop); runFrame(t); }
/**
 * Fotogramas por segundo del editor: 60 por defecto (antes iba a los Hz de la pantalla:
 * 144 en un monitor de 144 Hz, sin ganar nada y gastando el doble). 30 = más ligero;
 * -1 = los de la pantalla. Las salidas al proyector van a sus propios fps (60).
 */
const editorFpsCap = () => S.previewFps === -1 ? 0 : S.previewFps === 30 ? 30 : 60;
let lastPreviewDraw = 0;
function runFrame(now) {
  if (inFrame || now - lastRun < 4 || window.__lumaPause || S.exporting) return;   // exportando: el render va fotograma a fotograma   // __lumaPause: pruebas (congelar para capturar)
  // Sin salidas abiertas, todo el editor va al límite; con salidas, la lógica sigue a su ritmo
  // (para que el proyector no dé saltos) y solo se limita el dibujo de la vista previa.
  const cap = editorFpsCap();
  if (cap && !hosted.size && now - lastRun < 1000 / cap - 2) return;
  inFrame = true;
  try { tick(now); } catch (e) { console.error(e); } finally { inFrame = false; lastRun = now; }
}
setInterval(() => { const t = performance.now(); if (lastRun && t - lastRun > 50) runFrame(t); }, 16);

function tick(now) {
  const dt = Math.min(0.1, (now - lastNow) / 1000);
  if (lastNow) perf.add(now - lastNow, perf.lastWork || 0);
  const workStart = performance.now();
  lastNow = now;
  fpsAvg = fpsAvg * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;
  if (S.playing) S.clock += dt;
  S.levels = audio.update(now);
  if (S.project.settings.tracks?.list.length) { S.levels.tracks = app.tracks.update(now); S.levels.trackNames = app.tracks.byName; }
  vj?.frame({ ...S.levels, live: audio.active }, now);
  // Audio como fuente del motor de parámetros (solo si hay mapeos de audio).
  if (S.project.settings.control.mappings.some(m => m.src === "audio" && m.enabled !== false)) for (const k of ["bass", "mid", "high", "level", "beat"]) params.input({ src: "audio", key: k, v: Math.max(0, Math.min(1, S.levels[k] || 0)) });
  // Cambio de escena al ritmo: cada N golpes.
  const R = S.project.settings.react;
  if (S.levels.count !== S.lastCount) {
    S.lastCount = S.levels.count;
    if (S.playing && R.enabled && R.sceneBeats > 0 && S.project.scenes.length > 1 && ++S.beatsInScene >= R.sceneBeats) { S.beatsInScene = 0; A.stepScene(1); }
    if (S.playing && S.autoMix > 0 && ++S.autoMixCount >= S.autoMix) { S.autoMixCount = 0; A.randomAll(); }
    if (vj && S.playing) vjApply(vj.beat(S.levels, now, { clips: vjClips(), surfaces: vjSurfaces(), variety: S.project.settings.vj.variety }));
  }

  tickSensors(now);
  if (S.tab === "live" && S.project.settings.sensors.length) {
    for (const m of document.querySelectorAll(".meter[data-sensor]")) {
      m.querySelector("i").style.width = Math.round((S.sensorLevels[m.dataset.sensor] || 0) * 100) + "%";
      m.classList.toggle("hit", !!S.sensorHit && S.sensorHit.id === m.dataset.sensor && now - S.sensorHit.at < 400);
    }
  }
  // Auto-avance de escenas
  const sc = scene();
  if (S.playing && S.project.settings.autoAdvance && sc.duration > 0 && S.clock - S.sceneStart >= sc.duration) A.stepScene(1);
  if (S.tr && now - S.tr.start > S.tr.dur) S.tr = null;

  const v = currentView();
  layoutStage(v);
  const view = { sx: v.sx, sy: v.sy, tx: v.tx, ty: v.ty };
  const pk = previewK();
  const glView = pk === 1 ? view : { sx: v.sx * pk, sy: v.sy * pk, tx: v.tx * pk, ty: v.ty * pk };
  // Vista previa al límite de fps del editor; la salida al proyector no cambia.
  const cap = editorFpsCap();
  S.previewSkip = !S.projecting && cap > 0 && now - lastPreviewDraw < 1000 / cap - 2;
  if (!S.previewSkip) lastPreviewDraw = now;
  // Show: timecode, cues por timecode y líneas de automatización.
  show.tick();
  app.timers?.tick(now);
  // Show con canción: la escena la decide el segundo de la canción (siempre en sincronía).
  if (S.songShow && song && !song.el.paused) {
    const t = song.el.currentTime, st = S.songShow.starts;
    let i = 0; while (i + 1 < st.length && st[i + 1] <= t) i++;
    const id = S.songShow.ids[i];
    if (id && S.project.sceneId !== id && !S.tr) A.goScene(id);
  }
  pads?.poll();
  // Modulaciones del motor de parámetros (audio, tracking, mezclas): solo en el render.
  // «Animar al ritmo»: cada LFO mueve su parámetro con el tempo (como modulación).
  lfoClock.tick(now / 1000, S.levels?.bpm || S.project.settings.bpm || 120, S.project.settings.lfos, (l, w) => {
    const d = describe(app, l.param);
    if (!d || d.kind === "trigger") return;
    params.modulateExt("lfo:" + l.id, l.param, d.kind === "bool" ? (w >= 0.5 ? 1 : 0) : d.min + (d.max - d.min) * w, "lfo");
  }, S.playing, S.levels);
  deckTick();
  // Redes de nodos: cocinan con su propio reloj (no se paran al pausar, como absTime) y lo que se
  // exporta a LumaMap («Exportar a LumaMap» CHOP) entra como modulación.
  if (S.project.networks?.length) {
    if (!app.td) app.ensureTd();
    else for (const ex of app.td.frame(now / 1000, S.levels)) {
      const d = describe(app, ex.target);
      if (d && d.kind !== "trigger") params.modulateExt("net:" + ex.node, ex.target, d.kind === "bool" ? (ex.value >= 0.5 ? 1 : 0) : ex.value, "net");
    }
  }
  S.mods = params.modList(now);
  const RP = applyModList(S.project, S.master, S.mods);
  S.renderProject = RP.project; S.renderMaster = RP.master;
  const layers = currentLayers(RP.project, now);
  // Reloj de animación (con «Velocidad»): uno solo, del editor, para la vista previa, las salidas, la red y las grabaciones.
  S.atime = comp.animTime(RP.project, S.clock);
  // 3D: contenido de las caras, proyectores (para las salidas) y visor.
  if (app.stage3d) { try { app.stage3d.tick({ project: RP.project, layers, time: S.clock, atime: S.atime, levels: S.levels, master: RP.master }); } catch (e) { console.error("3D", e); } }
  hostCache = null;
  // Editor oculto (minimizado): no se dibuja su vista previa, el resto sigue.
  if (S.previewSkip || document.hidden) comp.frameNo = (comp.frameNo || 0) + 1;
  else comp.frame(RP.project, {
    layers, time: S.clock, atime: S.atime, levels: S.levels, view: glView, screen: S.viewScreen || 0,
    master: RP.master * (S.viewScreen ? RP.project.settings.screens[S.viewScreen].master : 1),
    blackout: S.blackout || (S.viewScreen ? !S.project.settings.screens[S.viewScreen].on : false), clear: S.projecting ? [0, 0, 0, 1] : [0, 0, 0, 0],
    live: S.live, compare: compareNow(),
  });
  const allLooks = layers.flatMap(l => Object.values(l.scene.looks));
  pool.applyLookAudio(allLooks, S.muted || outputPlaysAudio());
  pool.transport(allLooks, dt * (S.project.settings.speed ?? 1), S.levels?.bpm || S.project.settings.bpm || 120, S.playing);
  // Luces: el video alimenta los pixel maps y los fixtures (muestreo en la GPU).
  dmx.tick(now, { project: RP.project, layers, time: S.clock, levels: S.levels, master: RP.master });
  if (!document.hidden && !S.previewSkip) { drawOverlay(v, view); drawCompare(ovCtx(), v, DPR()); drawLoupe(v, view); }
  if (thumbReqs.length && !S.previewSkip) for (const r of thumbReqs.splice(0)) r.resolve(captureSurface(r.s, v));
  params.tickFeedback(now);
  if (S.netOut) S.netOut.tick(now);   // salida por red: un fotograma cuando toca
  if (S.spout) S.spout.tick(now);     // salida Spout (Windows)
  // Protección de la tarjeta: con shaders en pantalla, tirones muy largos → menos resolución antes de que Windows la reinicie.
  gpuWatch.hidden = document.hidden;
  gpuWatch.frame(now, heavyOnScreen());
  tickMonitor(now);
  const rb = $("#recBadge");
  if (S.rec) {
    renderOff(S.rec.o, now);
    const sec = Math.floor((now - S.rec.start) / 1000);
    rb.textContent = `● REC ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
    rb.classList.add("show");
  } else rb.classList.remove("show");

  // El proyecto entero a las salidas, como mucho 20 veces por segundo: al mover un deslizador
  // ya no se copia en cada fotograma (con muchos trazos o escenas eran varios ms por fotograma).
  if (S.dirty && now - (S.lastFull || 0) >= 50) {
    S.dirty = false; S.geomDirty = null; S.lastFull = now;
    link.send({ t: "project", project: outProject() });
  } else if (S.dirty) {
    // (pendiente: sale en el próximo hueco)
  } else if (S.geomDirty) {
    const gs = S.geomDirty; S.geomDirty = null;
    // Por si una salida antigua no entiende «geom»: el proyecto entero, como mucho 4 veces por segundo.
    if (now - (S.lastFull || 0) > 250) { S.lastFull = now; link.send({ t: "project", project: outProject() }); }
    else for (const g of gs) link.send({ t: "geom", id: g.id, points: g.points.map(q => ({ x: q.x, y: q.y })) });
  }
  sendState();
  if (now - S.lastSync > 2000) {
    S.lastSync = now;
    const items = pool.videos().map(r => ({ id: r.id, time: r.el.currentTime }));
    if (items.length) link.send({ t: "vsync", items });
    if (S.outWin && S.outWin.closed) { S.outWin = null; if (S.output === "window") S.output = null; updateChrome(); }
  }
  if (S.saveDue && now > S.saveDue) {
    S.saveDue = 0;
    Store.saveProject(Store.AUTOSAVE, savable()).then(storageOk, storageFailed);
  }
  perf.lastWork = performance.now() - workStart;
}

/** Comparador antes/después de la pestaña Efectos (solo en el editor, nunca en la proyección). */
const compareNow = () => S.compare && S.tab === "fx" && S.compare.id === S.sel && !S.projecting ? S.compare : null;
function drawCompare(ctx, v, d) {
  const c = compareNow(), s = c && surf(c.id);
  if (!s) return;
  const P = S.project, x = v.tx + c.x * P.width * v.sx, y0 = v.ty, y1 = v.ty + P.height * v.sy;
  ctx.save();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 2 * d; ctx.shadowColor = "#000"; ctx.shadowBlur = 6 * d;
  ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, (y0 + y1) / 2, 9 * d, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0; ctx.font = `600 ${11 * d}px system-ui, sans-serif`; ctx.textBaseline = "top";
  const tag = (t, tx, al) => { ctx.textAlign = al; const w = ctx.measureText(t).width + 10 * d; ctx.fillStyle = "rgba(0,0,0,.65)"; ctx.fillRect(al === "right" ? tx - w : tx, y0 + 8 * d, w, 18 * d); ctx.fillStyle = "#fff"; ctx.fillText(t, al === "right" ? tx - 5 * d : tx + 5 * d, y0 + 11 * d); };
  tag("ANTES", x - 6 * d, "right"); tag("DESPUÉS", x + 6 * d, "left");
  ctx.restore();
}
function drawOverlay(v, view) {
  const ctx = ovCtx(), W = $("#ov").width, H = $("#ov").height, d = DPR(), P = S.project;
  ctx.clearRect(0, 0, W, H);
  // En pantalla completa se aplican los ajustes del proyector (color, espejo, bordes suaves).
  applyOutputCSS([$("#gl"), $("#ov")], S.projecting ? P.settings.output : {});
  if (S.pattern && S.projecting) {
    ctx.save(); ctx.setTransform(v.sx, 0, 0, v.sy, v.tx, v.ty); drawPattern(ctx, S.pattern, P.width, P.height); ctx.restore();
  }
  if (S.projecting) drawSoftEdge(ctx, P.settings.output.softEdge, v.tx, v.ty, P.width * v.sx, P.height * v.sy);
  // Atenúa lo que queda fuera de la salida.
  if (!S.projecting) {
    ctx.fillStyle = "rgba(5,6,10,.55)";
    const x0 = v.tx, y0 = v.ty, x1 = v.tx + P.width * v.sx, y1 = v.ty + P.height * v.sy;
    ctx.fillRect(0, 0, W, Math.max(0, y0)); ctx.fillRect(0, y1, W, H - y1);
    ctx.fillRect(0, y0, Math.max(0, x0), y1 - y0); ctx.fillRect(x1, y0, W - x1, y1 - y0);
  }
  const showGuides = S.mode === "edit" || S.mode === "mask" || S.mode === "shape" || (S.mode === "draw");
  if (showGuides && (!S.projecting || S.guides)) {
    drawGuides(ctx, P, view, {
      selectedId: S.mode === "edit" || S.mode === "mask" ? S.sel : null,
      pointIdx: S.point, scale: d, showAll: S.mode !== "draw", screen: S.viewScreen || 0,
      edges: S.mode === "edit", edgeActive: G?.type === "edge" ? G.h.side : null, rot: S.mode === "edit" && surf() ? rotHandle(surf()) : null, rotActive: G?.type === "rotate" ? G.deg : null,
    });
  }
  const X = (p) => p.x * v.sx + v.tx, Y = (p) => p.y * v.sy + v.ty;
  if (S.mode === "edit" && !S.projecting) drawSelectionExtras(ctx, v, d, X, Y);
  // Destino al arrastrar desde un panel: la superficie se resalta (o el hueco donde se creará una).
  if (S.dropHover && !S.projecting) {
    ctx.save(); ctx.lineWidth = 4 * d; ctx.strokeStyle = "#ff2d8a"; ctx.fillStyle = "rgba(255,45,138,.18)";
    const ds = S.dropHover !== "new" && surf(S.dropHover);
    if (ds) { const o = surfaceOutline(ds); ctx.beginPath(); o.forEach((q, i) => i ? ctx.lineTo(X(q), Y(q)) : ctx.moveTo(X(q), Y(q))); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if (S.dropAt) { const w = P.width / 3 * v.sx, hh = P.height / 3 * v.sy; ctx.setLineDash([8 * d, 6 * d]); ctx.strokeRect(X(S.dropAt) - w / 2, Y(S.dropAt) - hh / 2, w, hh); }
    ctx.restore();
  }
  // Guías del imán mientras se arrastra.
  if (S.snapLines && !S.projecting) {
    ctx.save(); ctx.strokeStyle = "#ff2d8a"; ctx.lineWidth = 1.5 * d; ctx.setLineDash([6 * d, 4 * d]);
    if (S.snapLines.x !== null && S.snapLines.x !== undefined) { const x = S.snapLines.x * v.sx + v.tx; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    if (S.snapLines.y !== null && S.snapLines.y !== undefined) { const y = S.snapLines.y * v.sy + v.ty; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.restore();
  }
  if (S.tab === "lights" && !S.projecting) drawDmxOverlay(ctx, v, d);
  if (S.autoMap?.length && !S.projecting) drawAutoMap(ctx, v, d);
  if (S.mode === "draw") {
    const s = surf();
    if (s) {
      ctx.setLineDash([8 * d, 6 * d]); ctx.lineWidth = 1.5 * d; ctx.strokeStyle = "rgba(0,229,255,.6)";
      const o = surfaceOutline(s);
      ctx.beginPath(); o.forEach((p, i) => i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p))); ctx.closePath(); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  if (S.mode === "mask") {
    const s = surf();
    if (s) {
      const pts = s.mask.points.map(q => uvToScreen(s, q.x, q.y));
      ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p)));
      if (pts.length > 2) ctx.closePath();
      ctx.lineWidth = 2 * d; ctx.strokeStyle = "#ff2d8a"; ctx.stroke();
      pts.forEach(p => { ctx.beginPath(); ctx.arc(X(p), Y(p), 8 * d, 0, Math.PI * 2); ctx.fillStyle = "#ff2d8a"; ctx.fill(); ctx.strokeStyle = "#000"; ctx.lineWidth = 2 * d; ctx.stroke(); });
    }
  }
  if (S.mode === "shape" && S.draft.length) {
    ctx.beginPath(); S.draft.forEach((p, i) => i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p)));
    ctx.lineWidth = 3 * d; ctx.strokeStyle = "#ffd60a"; ctx.stroke();
    if (S.shapeKind === "points") S.draft.forEach((p, i) => { ctx.beginPath(); ctx.arc(X(p), Y(p), (i ? 7 : 11) * d, 0, Math.PI * 2); ctx.fillStyle = i ? "#ffd60a" : "#34c759"; ctx.fill(); });
  }
}

/** Selección de varias (contorno de cada una), asa central «✥» y recuadro de selección. */
function drawSelectionExtras(ctx, v, d, X, Y) {
  ctx.save();
  const ids = selIds();
  if (ids.length > 1) {
    ctx.lineWidth = 3 * d; ctx.strokeStyle = "#ffd60a"; ctx.fillStyle = "rgba(255,214,10,.10)"; ctx.setLineDash([]);
    for (const id of ids) {
      const x = surf(id); if (!x || x.hidden || !onViewScreen(x)) continue;
      const o = surfaceOutline(x); ctx.beginPath(); o.forEach((q, i) => i ? ctx.lineTo(X(q), Y(q)) : ctx.moveTo(X(q), Y(q))); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  const s = surf();
  const mh = s && !s.locked && !s.hidden && onViewScreen(s) && moveHandle(s);
  if (mh) {
    const cx = X(mh), cy = Y(mh), r = 13 * d, on = G?.type === "move";
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = on ? "#ffd60a" : "rgba(10,12,20,.75)"; ctx.fill(); ctx.lineWidth = 2 * d; ctx.strokeStyle = "#ffd60a"; ctx.stroke();
    ctx.strokeStyle = on ? "#000" : "#ffd60a"; ctx.lineWidth = 2 * d; ctx.beginPath();
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(cx, cy); ctx.lineTo(cx + ax * r * 0.7, cy + ay * r * 0.7);
      ctx.moveTo(cx + ax * r * 0.7 - ay * r * 0.25 - ax * r * 0.25, cy + ay * r * 0.7 - ax * r * 0.25 - ay * r * 0.25); ctx.lineTo(cx + ax * r * 0.7, cy + ay * r * 0.7);
      ctx.lineTo(cx + ax * r * 0.7 + ay * r * 0.25 - ax * r * 0.25, cy + ay * r * 0.7 + ax * r * 0.25 - ay * r * 0.25);
    }
    ctx.stroke();
  }
  // Asa «⤡» (tamaño) y extremos de las líneas.
  const sh = s && !s.hidden && onViewScreen(s) && ids.length <= 1 && scaleHandle(s);
  if (sh) {
    const x = X(sh), y = Y(sh), r = 11 * d, on = G?.type === "scale";
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - r, y - r, 2 * r, 2 * r, 4 * d) : ctx.rect(x - r, y - r, 2 * r, 2 * r);
    ctx.fillStyle = on ? "#ff2d55" : "#ffffff"; ctx.fill(); ctx.lineWidth = 2 * d; ctx.strokeStyle = "#000"; ctx.stroke();
    ctx.beginPath(); const a = r * 0.55;
    ctx.moveTo(x - a, y - a); ctx.lineTo(x + a, y + a);
    ctx.moveTo(x - a, y - a + a * 0.8); ctx.lineTo(x - a, y - a); ctx.lineTo(x - a + a * 0.8, y - a);
    ctx.moveTo(x + a, y + a - a * 0.8); ctx.lineTo(x + a, y + a); ctx.lineTo(x + a - a * 0.8, y + a);
    ctx.stroke();
    if (on) {
      const txt = Math.round(G.k * 100) + "%";
      ctx.font = `bold ${14 * d}px system-ui, sans-serif`; ctx.textAlign = "center";
      ctx.lineWidth = 4 * d; ctx.strokeText(txt, x, y - 18 * d); ctx.fillStyle = "#fff"; ctx.fillText(txt, x, y - 18 * d);
    }
  }
  if (s && !s.hidden && onViewScreen(s)) for (const [i, q] of lineEndsOf(s).entries()) {
    const on = G?.type === "lineEnd" && G.k === i;
    ctx.beginPath(); ctx.arc(X(q), Y(q), 10 * d, 0, Math.PI * 2);
    ctx.fillStyle = on ? "#ff2d55" : "#ffd60a"; ctx.fill(); ctx.lineWidth = 2 * d; ctx.strokeStyle = "#000"; ctx.stroke();
  }
  if (G?.type === "marquee" && G.moved) {
    const x0 = X(G.p0), y0 = Y(G.p0), x1 = X(G.p1), y1 = Y(G.p1);
    ctx.setLineDash([6 * d, 4 * d]); ctx.lineWidth = 1.5 * d; ctx.strokeStyle = "#00e5ff"; ctx.fillStyle = "rgba(0,229,255,.10)";
    ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  }
  ctx.restore();
}

/** Superficies propuestas por el Auto Map (punteadas) hasta que se aplican o se cancelan. */
function drawAutoMap(ctx, v, d) {
  const P = S.project;
  ctx.save(); ctx.setLineDash([8 * d, 6 * d]); ctx.lineWidth = 2 * d;
  S.autoMap.forEach((s, i) => {
    const pts = s.points.map(([x, y]) => [x * P.width * v.sx + v.tx, y * P.height * v.sy + v.ty]);
    ctx.beginPath(); pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
    ctx.fillStyle = "rgba(0,229,255,.12)"; ctx.fill(); ctx.strokeStyle = "#00e5ff"; ctx.stroke();
    ctx.fillStyle = "#00e5ff"; ctx.font = `bold ${12 * d}px system-ui`; ctx.fillText(`${i + 1} · ${s.label || "Superficie"}`, pts[0][0] + 4 * d, pts[0][1] + 14 * d);
  });
  ctx.restore();
}

/** Pixel maps y fixtures sobre el escenario: LED con su color actual; el seleccionado con asas. */
function drawDmxOverlay(ctx, v, d) {
  const P = S.project, c = P.settings.dmx;
  const px = (x, y) => [x * P.width * v.sx + v.tx, y * P.height * v.sy + v.ty];
  for (const pm of c.pixelMaps) {
    const { pos } = dmx.patchOf(pm), col = dmx.ledColors.get(pm.id), sel = S.dmxSel === pm.id;
    const [x0, y0] = px(pm.x, pm.y), [x1, y1] = px(pm.x + pm.w, pm.y + pm.h);
    ctx.setLineDash(sel ? [] : [6 * d, 4 * d]); ctx.lineWidth = (sel ? 2 : 1) * d; ctx.strokeStyle = sel ? "#ffd60a" : "rgba(255,214,10,.5)";
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); ctx.setLineDash([]);
    const r = Math.max(1.5 * d, Math.min(6 * d, Math.abs(x1 - x0) / Math.max(1, pm.cols) / 3, 6 * d));
    pos.forEach(([x, y], i) => {
      const [sx, sy] = px(x, y);
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = col && pm.enabled ? `rgb(${col[i * 4]},${col[i * 4 + 1]},${col[i * 4 + 2]})` : "#333";
      ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = i === 0 ? "#34c759" : "rgba(0,0,0,.6)"; ctx.stroke();
    });
    ctx.fillStyle = "#ffd60a"; ctx.font = `${11 * d}px system-ui`; ctx.fillText(pm.name, x0, y0 - 5 * d);
    if (sel) { ctx.fillRect(x1 - 6 * d, y1 - 6 * d, 12 * d, 12 * d); }
  }
  for (const f of c.fixtures) {
    const [sx, sy] = px(f.x, f.y), col = dmx.ledColors.get("fx:" + f.id);
    ctx.beginPath(); ctx.arc(sx, sy, 9 * d, 0, Math.PI * 2);
    ctx.fillStyle = col ? `rgb(${col[0]},${col[1]},${col[2]})` : "#444"; ctx.fill();
    ctx.lineWidth = 2 * d; ctx.strokeStyle = "#ff2d8a"; ctx.stroke();
    ctx.fillStyle = "#ff2d8a"; ctx.font = `${11 * d}px system-ui`; ctx.fillText(f.name, sx + 12 * d, sy + 4 * d);
  }
}
/** ¿Toca el puntero un pixel map o un fixture? Devuelve el gesto o null. */
function dmxHit(p) {
  const P = S.project, c = P.settings.dmx, r = hitRadius();
  for (const f of c.fixtures) if (Math.hypot(f.x * P.width - p.x, f.y * P.height - p.y) < r) return { type: "fixture", f, p0: p, start: { x: f.x, y: f.y } };
  const order = [...c.pixelMaps].sort((a, b) => (a.id === S.dmxSel ? -1 : b.id === S.dmxSel ? 1 : 0));
  for (const pm of order) {
    const x0 = pm.x * P.width, y0 = pm.y * P.height, x1 = (pm.x + pm.w) * P.width, y1 = (pm.y + pm.h) * P.height;
    if (pm.id === S.dmxSel && Math.hypot(x1 - p.x, y1 - p.y) < r) return { type: "pixmap", pm, mode: "resize", p0: p, start: { ...pm } };
    const pad = r * 0.6;
    if (p.x > Math.min(x0, x1) - pad && p.x < Math.max(x0, x1) + pad && p.y > Math.min(y0, y1) - pad && p.y < Math.max(y0, y1) + pad) {
      if (S.dmxSel !== pm.id) { S.dmxSel = pm.id; renderPanel(); }
      return { type: "pixmap", pm, mode: "move", p0: p, start: { ...pm } };
    }
  }
  return null;
}

/**
 * Lupa de precisión: amplía la zona bajo el dedo al colocar puntos (esquinas,
 * bordes, máscara). Nunca aparece al dibujar ni al trazar a mano: el trazo debe
 * ser directo, sin nada alrededor del cursor.
 */
/* ---- «🎛 Mis visuales»: guardar y poner presets de una superficie ---- */
const thumbReqs = [];
/** Miniatura (192×108, JPEG) de lo que se ve en una superficie: se toma justo después de dibujar. */
function captureSurface(s, v) {
  try {
    const b = bbox(s.points), pk = previewK(), W = 192, H = 108;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    const x = (b.x * v.sx + v.tx) * pk, y = (b.y * v.sy + v.ty) * pk, w = Math.max(1, b.w * v.sx * pk), h = Math.max(1, b.h * v.sy * pk);
    const k = Math.min(W / w, H / h);
    g.drawImage($("#gl"), x, y, w, h, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k);
    return c.toDataURL("image/jpeg", 0.72);
  } catch { return ""; }
}
const thumbOf = (s) => new Promise((resolve) => { thumbReqs.push({ s, resolve }); setTimeout(() => resolve(""), 1500); });
let visCurrent = null;
A.visuals = () => Vis.loadVisuals();
/** Guarda lo de la superficie elegida (contenido, efectos y lo que se mueve solo) como un visual. */
A.visualSave = async (name = "", folder = "") => {
  const s = surf(), look = lookSel();
  if (!s || !look) { toast("Elige antes una superficie", "warn"); return null; }
  const thumb = await thumbOf(s);
  const list = Vis.loadVisuals();
  const v = Vis.makeVisual({ look, surfId: s.id, lfos: S.project.settings.lfos, name: name || `${s.name} ${new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}`, folder: folder || "General", thumb,
    mediaName: (id) => S.project.media.find(m => m.id === id)?.name || "" });
  try { Vis.saveVisuals([v, ...list]); } catch (e) { toast(e.message, "err"); return null; }
  visCurrent = v.id;
  toast(`🎛 Guardado en «${v.folder}»: ${v.name}`);
  return v;
};
/** Pone un visual en una superficie (la elegida si no se dice), sustituyendo lo que se movía solo en ella. */
A.visualApply = (id, sid = S.sel) => {
  const v = Vis.loadVisuals().find(x => x.id === id), s = S.project.surfaces.find(x => x.id === sid);
  if (!v || !s) { toast(!s ? "Elige antes una superficie" : "Ese visual ya no existe", "warn"); return false; }
  const missing = v.look.source?.mediaId && !S.project.media.some(m => m.id === v.look.source.mediaId);
  app.edit(() => {
    const sc = scene(), base = sc.looks[s.id] || M.createLook();
    const plan = Vis.applyPlan(v, s.id, base);
    sc.looks[s.id] = plan.look;
    const mine = new RegExp(`^surf/(?:${s.id}|sel)/`);
    S.project.settings.lfos = [...S.project.settings.lfos.filter(l => !(mine.test(l.param) && (s.id === S.sel || !l.param.startsWith("surf/sel/")))), ...plan.lfos];
  });
  visCurrent = v.id;
  toast(missing ? `🎛 ${v.name} · falta su video (${v.media[0] || "no está en este proyecto"})` : `🎛 ${v.name}`, missing ? "warn" : "");
  return true;
};
/** Siguiente / anterior visual (en la carpeta del actual), en la superficie elegida. */
A.visualStep = (dir = 1) => {
  const list = Vis.loadVisuals(), cur = list.find(v => v.id === visCurrent);
  const nx = Vis.stepVisual(list, visCurrent, dir, cur?.folder || "");
  if (!nx) { toast("Aún no tienes visuales guardados (Contenido → 🎛 Mis visuales)", "warn"); return; }
  if (!S.sel && S.project.surfaces[0]) select(S.project.surfaces[0].id);
  A.visualApply(nx.id);
};
app.visualCurrent = () => visCurrent;

function drawLoupe(v) {
  const lp = $("#loupe");
  const active = G && G.at && ["point", "edge", "draftPoint", "mask"].includes(G.type) && pointers.size === 1 && S.mode !== "draw";
  lp.style.display = active ? "block" : "none";
  if (!active) return;
  const ctx = lp.getContext("2d"), Z = 3, R = lp.width;
  const cx = G.at.x * v.sx + v.tx, cy = G.at.y * v.sy + v.ty;
  const srcW = R / Z * DPR() / 1.2;
  lp.classList.toggle("right", cx < v.cw * 0.35 && cy < v.ch * 0.4);
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, R, R);
  try {
    const pk = previewK();
    ctx.drawImage($("#gl"), (cx - srcW / 2) * pk, (cy - srcW / 2) * pk, srcW * pk, srcW * pk, 0, 0, R, R);
    ctx.drawImage($("#ov"), cx - srcW / 2, cy - srcW / 2, srcW, srcW, 0, 0, R, R);
  } catch {}
  ctx.strokeStyle = "#ff2d55"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(R / 2, R / 2 - 14); ctx.lineTo(R / 2, R / 2 + 14); ctx.moveTo(R / 2 - 14, R / 2); ctx.lineTo(R / 2 + 14, R / 2); ctx.stroke();
}

/* ======================================================================
   Integración nativa (Android) y control remoto
   ====================================================================== */
window.__lumaNativeEvent = (ev) => {
  if (typeof ev === "string") ev = JSON.parse(ev);
  if (ev.type === "displays") {
    const had = S.extDisplays;
    S.extDisplays = ev.count;
    if (ev.count > had) toast("Proyector detectado · toca «Proyectar»");
    if (!ev.count && S.output === "native") { S.output = null; toast("Proyector desconectado", "err"); }
    if (ev.count && ev.resumed) S.output = "native";
    updateChrome(); renderPanel();
  } else if (ev.type === "saved") toast(ev.ok ? "Archivo guardado" : "No se guardó el archivo", ev.ok ? "" : "err");
  else if (ev.type === "updateProgress") window.__lumaUpdateProgress?.(ev.pct);
  else if (ev.type === "updateDownloaded") window.__lumaUpdateDownloaded?.(ev.build);
  else if (ev.type === "updateError" && ev.quiet) { window.__lumaUpdateFailed?.(ev.msg); console.warn("actualización automática:", ev.msg); }
  else if (ev.type === "updateError") toast("No se pudo actualizar: " + ev.msg, "err");
  else if (ev.type === "updateReady") toast("Confirma «Actualizar» en la pantalla de Android");
  else if (ev.type === "optimize") {
    if (ev.stage === "probe") toast("Analizando video…");
    else if (ev.stage === "progress") toast(`Optimizando video… ${Math.round(ev.pct * 100)} %`);
    else if (ev.stage === "done") toast(ev.msg);
  }
};

/**
 * Mando remoto (teléfono / tablet / otro PC) y OSC. En la versión web el
 * servidor es el mismo que sirve la app; en la de escritorio es un servicio
 * propio de la app (remote-service.mjs) en este equipo.
 */
async function connectRemote() {
  if (native?.udpOpen) return startOscAndroid();
  if (native || location.protocol === "file:") return;
  let url = null;
  if (window.LumaDesktop?.remoteInfo) {
    let info = await window.LumaDesktop.remoteInfo();
    if (!info.port) { await new Promise(r => { window.LumaDesktop.onRemoteReady(r); setTimeout(r, 5000); }); info = await window.LumaDesktop.remoteInfo(); }
    if (!info.port) return;
    url = `ws://127.0.0.1:${info.port}/ws`;
  } else {
    try {
      const r = await fetch("api/ping", { cache: "no-store" });
      if (!r.ok) return;
    } catch { return; }
  }
  const remote = app.remote = new Remote({
    url, role: "display", name: "LumaMap",
    onControl: remoteControl,
    onOsc: (m) => oscIn(m.address, m.args),
    // Móviles como cámara (señalización WebRTC y lista de móviles conectados).
    // Órdenes de un agente de IA (Claude Code, Cursor…) por el servidor MCP (server/mcp.js → agent.js).
    onMessage: (m) => {
      if (m.type === "agent") {
        import("./agent.js").then(ag => ag.runTool(app, m.tool, m.args || {}))
          .then(result => remote.send({ type: "agentResult", id: m.id, result }), e => remote.send({ type: "agentResult", id: m.id, error: String(e?.message || e) }));
        return;
      }
      phoneCams.handle(m);
    },
    onBinary: (b) => phoneCams.frame(b),
  });
  const phoneCams = startPhoneCams(remote);
  remote.connect();
  setInterval(() => {
    const i = S.project.scenes.findIndex(s => s.id === S.project.sceneId);
    const C = S.project.settings.control, D = S.project.settings.dmx;
    remote.sendState({ project: S.project.name, scene: scene().name, sceneIndex: i, sceneCount: S.project.scenes.length,
      scenes: S.project.scenes.map(s => s.name), playing: S.playing, fps: Math.round(fpsAvg), resolution: `${S.project.width}×${S.project.height}`, blackout: S.blackout,
      master: S.master, sel: S.sel, mix: S.sel ? (lookSel()?.mix || 0) : 0, hasNext: !!lookSel()?.next,
      macros: C.macros.map(m => ({ id: m.id, name: m.name })),
      lights: { enabled: D.enabled, master: D.master, blackout: !!dmx?.blackout, snapshots: D.snapshots.map(s => ({ id: s.id, name: s.name })), active: dmx?.snapshot || null },
      timecode: S.timecode ? fmtTimecode(S.timecode) : null, cue: S.cueName || null,
      panel: panelState(S.project.settings.panel, (id) => describe(app, id)) });
  }, 500);
}

/** Órdenes del mando remoto (y de las direcciones OSC fijas /lumap/... en Android). */
function remoteControl(m) {
  const a = m.action;
  if (a === "play" && !S.playing) A.togglePlay();
  if (a === "pause" && S.playing) A.togglePlay();
  if (a === "stop") { if (S.playing) A.togglePlay(); A.restart(); }
  if (a === "next") A.stepScene(1);
  if (a === "prev") A.stepScene(-1);
  if (a === "goto" && S.project.scenes[m.value]) A.goScene(S.project.scenes[m.value].id);
  if (a === "brightness") { S.master = Number(m.value); sendState(true); }
  if (a === "blackout") A.blackout();
  // Cualquier parámetro del motor (crossfader, efectos, luces, macros, snapshots…)
  if (a === "param" && m.id) {
    const d = describe(app, m.id);
    if (!d) return;
    if (d.kind === "trigger") d.set(true);
    else if (d.kind === "bool") d.set(m.value === undefined ? !d.get() : !!m.value);
    else d.set(Math.max(d.min, Math.min(d.max, Number(m.value))));
    app.paramTouched(d.id);
  }
}

/**
 * Android: no hay servidor aparte; la app recibe OSC por UDP (puente nativo) en
 * el mismo puerto que Windows y lo interpreta aquí (osc-web.js).
 */
let oscAndroid = null;
async function startOscAndroid() {
  const { startAndroidOsc, OSC_PORT } = await import("./osc-web.js");
  const fixed = { "/lumap/play": "play", "/lumap/pause": "pause", "/lumap/stop": "stop", "/lumap/next": "next", "/lumap/prev": "prev", "/lumap/scene": "goto", "/lumap/brightness": "brightness", "/lumap/blackout": "blackout" };
  try {
    oscAndroid = await startAndroidOsc(native, (address, args) => {
      if (fixed[address]) remoteControl({ action: fixed[address], value: args[0] });
      oscIn(address, args);
    });
  } catch (e) { oscAndroid = { port: OSC_PORT, error: e.message }; }
}

/** Cómo conectar el mando del teléfono y OSC. */
A.remoteInfo = async () => {
  if (native?.udpOpen) {
    const { localAddresses, OSC_PORT } = await import("./osc-web.js");
    const ips = localAddresses(native), port = oscAndroid?.port || OSC_PORT;
    return dialog({ title: "OSC en este teléfono", content: h("div", { class: "remoteinfo" },
      oscAndroid?.error ? hint(`No se pudo abrir el puerto OSC ${port}: ${oscAndroid.error}`) : null,
      h("p", {}, "Desde la mesa o la app OSC (misma red Wi-Fi), envía por UDP a:"),
      ...(ips.length ? ips.map(i => h("p", {}, h("b", { class: "big" }, `${i.address} · puerto ${port}`), h("small", {}, " · " + i.name))) : [hint("El teléfono no tiene red local: conéctalo a Wi-Fi.")]),
      h("p", { class: "hint" }, "Cualquier dirección se puede asignar con «Aprender»; /lumamap/param/<parámetro> lo fija directamente (p. ej. /lumamap/param/global/master 0.5)."),
      h("p", { class: "hint" }, "El mando remoto desde el navegador de otro teléfono solo está en la app de Windows: en Android se controla por OSC.")) });
  }
  if (!window.LumaDesktop?.remoteInfo) {
    return dialog({ title: "Control desde el móvil", content: h("div", {}, hint(location.protocol.startsWith("http") ? `Abre ${location.origin}/controller.html en el teléfono (misma red Wi-Fi).` : "El mando remoto funciona con la app de Windows o con el servidor de LumaMap (npm start).")) });
  }
  const info = await window.LumaDesktop.remoteInfo();
  const content = h("div", { class: "remoteinfo" },
    h("p", {}, "En el teléfono, tablet u otro PC conectado a la misma red, abre:"),
    ...(info.urls.length ? info.urls.map(u => h("p", {}, h("b", { class: "big" }, u.url), h("small", {}, " · " + u.name))) : [hint("Este equipo no tiene red local: conéctalo a Wi-Fi o Ethernet.")]),
    h("p", {}, "PIN: ", h("b", { class: "big" }, info.pin)),
    h("p", { class: "hint" }, `OSC: envía a la IP de este equipo, puerto UDP ${info.oscPort}. Cualquier dirección se puede asignar con «Aprender»; /lumamap/param/<parámetro> lo fija directamente (p. ej. /lumamap/param/global/master 0.5).`),
    info.error ? h("p", { class: "hint" }, "Error: " + info.error) : null);
  const r = await dialog({ title: "Control desde el móvil y OSC", content, buttons: [{ label: "Nuevo PIN", value: "pin" }, { label: "Cerrar", kind: "primary", value: null }] });
  if (r === "pin") { await window.LumaDesktop.remoteNewPin(); setTimeout(A.remoteInfo, 1500); }
};

/** OSC entrante: /lumamap/param/<id> fija un parámetro; el resto va al motor (OSC LEARN y mapeos). */
function oscIn(address, args) {
  const nums = args.filter(v => typeof v === "number" || typeof v === "boolean").map(Number);
  if (address.startsWith("/lumamap/param/")) {
    const d = describe(app, address.slice(15));
    if (!d) return;
    if (d.kind === "trigger") { if (!nums.length || nums[0]) d.set(true); }
    else if (d.kind === "bool") d.set(nums.length ? !!nums[0] : !d.get());
    else if (nums.length) d.set(Math.max(d.min, Math.min(d.max, nums[0])));
    app.paramTouched(d.id);
    return;
  }
  if (address === "/lumamap/timecode") {   // "hh:mm:ss:ff" o segundos
    const sec = typeof args[0] === "string" ? parseTc(args[0], 30) : Number(args[0]);
    if (sec !== null && !isNaN(sec)) show.external_("osc", { seconds: sec, fps: 30 });
    return;
  }
  if (address === "/lumamap/go") { A.stepScene(1); return; }
  if (address.startsWith("/lumap/")) return;   // direcciones fijas de LumaMap 2 (ya atendidas)
  const v = nums.length ? Math.max(0, Math.min(1, nums[0])) : 1;
  params.input({ src: "osc", device: "OSC", key: address, v, on: nums.length ? nums[0] > 0 : true, raw: Math.round(v * 127), label: `${address} ${args.join(" ")}` });
}
app.oscIn = oscIn;
const fmtTimecode = (tc) => { const p = (n) => String(n).padStart(2, "0"); return `${p(tc.h)}:${p(tc.m)}:${p(tc.s)}:${p(tc.f)}`; };

/* ======================================================================
   Arranque
   ====================================================================== */
async function welcome() {
  const pick = await startScreen({ title: "Bienvenido", first: true });
  if (!pick) { setProject(M.TEMPLATES.screen.build()); return; }   // cerrada con la ✕: una pantalla, sin más
  await startFrom(pick);
}

/** Nombre de la tarjeta gráfica (para el informe de un error de GPU). */
function gpuName() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2") || document.createElement("canvas").getContext("webgl");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl ? String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : "sin WebGL";
  } catch { return "desconocida"; }
}
/**
 * La tarjeta no pudo con el motor de dibujo. En la app de escritorio se prueba sola el siguiente
 * modo gráfico (otro motor ANGLE) y se reinicia; si ya no quedan, o en el móvil/navegador, se
 * explica qué pasa con el detalle para copiarlo.
 */
async function gpuFailed(title, detail) {
  const G = window.LumaDesktop?.gpu;
  const st = G ? await G.status().catch(() => null) : null;
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  if (st?.next) {
    document.body.innerHTML = `<div class="fatal"><div><h1>Ajustando la tarjeta gráfica…</h1><p>Con el modo gráfico «${esc(st.name)}» tu tarjeta no pudo preparar el dibujo. LumaMap se reinicia sola con el modo «${esc(st.next)}».</p></div></div>`;
    G.fallback(`${title}: ${detail}`.slice(0, 400));
    return;
  }
  const info = `${title}\n${detail}\nTarjeta: ${gpuName()}${st ? `\nModo gráfico: ${st.name}` : ""}\nNavegador: ${navigator.userAgent}`;
  document.body.innerHTML = `<div class="fatal"><div><h1>${esc(title)}</h1>
    <p>${esc(detail)}</p><p><small>Tarjeta: ${esc(gpuName())}${st ? ` · modo gráfico: ${esc(st.name)}` : ""}</small></p>
    <p>${G ? "Se probaron todos los modos gráficos. Actualiza el controlador de la tarjeta gráfica (NVIDIA, AMD o Intel) y vuelve a abrir LumaMap." : "Actualiza «Android System WebView» y Chrome desde la Play Store, reinicia el móvil y vuelve a abrir LumaMap."}</p>
    <p><button class="btn primary" id="gpuCopy">Copiar el detalle del error</button> <button class="btn" id="gpuRetry">Reintentar</button>${G && st?.mode !== "normal" ? ' <button class="btn" id="gpuReset">Volver al modo gráfico normal</button>' : ""}</p></div></div>`;
  document.getElementById("gpuCopy").onclick = (ev) => { navigator.clipboard?.writeText(info).then(() => { ev.target.textContent = "✓ Copiado"; }).catch(() => window.prompt("Detalle del error", info)); };
  document.getElementById("gpuRetry").onclick = () => location.reload();
  document.getElementById("gpuReset")?.addEventListener("click", () => G.reset());
}

/** La tarjeta se cayó varias veces seguidas: en vez de recargar sin fin, se explica y se ofrece qué hacer. */
async function gpuLoopScreen() {
  const G = window.LumaDesktop?.gpu, st = G ? await G.status().catch(() => null) : null;
  const g = readGuard();
  document.body.innerHTML = `<div class="fatal"><div><h1>La tarjeta gráfica se reinició varias veces</h1>
    <p>Windows reinicia el controlador cuando un dibujo tarda demasiado. Tu proyecto está guardado. Ya bajé la resolución de los shaders a ${GUARD_CAPS[g.level]}p.</p>
    <p>Qué hacer: 1) actualiza el controlador de la tarjeta (NVIDIA, AMD o Intel); 2) cierra otros programas pesados; 3) si sigue, prueba el modo gráfico compatible.</p>
    <p><small>Tarjeta: ${String(gpuName()).replace(/[&<>]/g, "")}${st ? ` · modo gráfico: ${st.name}` : ""}</small></p>
    <p><button class="btn primary" id="gpuAgain">Seguir con la protección</button>${st?.next ? ` <button class="btn" id="gpuCompat">Probar el modo gráfico «${st.next}»</button>` : ""}</p></div></div>`;
  document.getElementById("gpuAgain").onclick = () => { const x = readGuard(); x.losses = []; writeGuardSafe(x); location.reload(); };
  document.getElementById("gpuCompat")?.addEventListener("click", () => G.fallback("La tarjeta se reinició varias veces con el modo " + st.name));
}
function writeGuardSafe(g) { try { localStorage.setItem("lumamap:gpuguard", JSON.stringify(g)); } catch {} }

async function init() {
  if (!webgl2Supported()) {
    gpuFailed("WebGL2 no disponible", "Este dispositivo o su controlador no ofrece WebGL2 (la aceleración por hardware puede estar desactivada).");
    return;
  }
  try {
    renderer = new Renderer($("#gl"));
  } catch (e) {
    gpuFailed("Error de GPU", e.message || String(e));
    return;
  }
  // Dibujo por software (SwiftShader, WARP, llvmpipe): no hay controlador que Windows pueda
  // reiniciar, así que el vigilante de tirones no baja nada (iría lento igual).
  try { const gl = renderer.gl, ext = gl.getExtension("WEBGL_debug_renderer_info");
    gpuWatch.soft = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))); } catch {}
  // Si la app tuvo que cambiar de modo gráfico, se dice (y se puede volver al normal desde aquí).
  window.LumaDesktop?.gpu?.status().then((st) => { if (st && st.mode !== "normal") setTimeout(() => toast(`Modo gráfico compatible activo (${st.name}): tu tarjeta no pudo con el normal.`), 2500); }).catch(() => {});
  pool = new MediaPool();
  pool.setPlaying(true);
  comp = new Compositor(renderer, pool);
  app.compositor = () => comp;   // pruebas: lo que dibujó cada fuente
  link = new Link("editor", onLinkMsg);
  audio = new AudioEngine();
  audio.onLost = () => { toast("Se desconectó el micrófono: las animaciones siguen el BPM. Vuelve a enchufarlo y enciéndelo en Audio.", "err"); renderPanel(); };
  // Pistas de audio (multipista): cada parte de la música, su señal con ADSR.
  app.tracks = new TrackEngine({
    project: () => S.project,
    media: async (id) => (await Store.getMedia(id))?.blob || null,
    masterBins: () => audio.analyser && audio.bins ? { bins: audio.bins, sampleRate: audio.ctx?.sampleRate || 44100 } : null,
  });
  params = app.params = new ParamEngine(app);
  // Mandos de juego: cada uno es un dispositivo propio (Mando 1, Mando 2…).
  pads = app.pads = new GamepadHub((ev) => params.input(ev), { learning: () => !!params.learning });
  pads.onChange = () => { if (S.tab === "control" || S.tab === "live") renderPanel(); };
  // Con la ventana del editor oculta (minimizada) no hay fotogramas: se siguen leyendo los mandos.
  setInterval(() => { if (document.hidden) pads.poll(); }, 50);
  midi = app.midiDriver = new MidiDriver({
    onInput: (ev) => params.input(ev),
    onStatus: () => {
      // Un MPK mini recién conectado en un proyecto sin mapeos MIDI: se le pone su mapa y listo para tocar.
      autoMapMpk(app, M.normalizeMapping, toast);
      if (liveOn()) drawCtlstrip();
      if (S.tab === "control") renderPanel();
    },
    onClock: ({ bpm }) => { const sy = S.project.settings.control.sync; if (sy?.clockIn && Math.abs(bpm - (S.project.settings.bpm || 120)) >= 0.5) { S.project.settings.bpm = Math.round(audio.setBpm(bpm) * 10) / 10; } },
    onTransport: (t) => { const sy = S.project.settings.control.sync; if (!sy?.transportIn) return; if (t === "start") { A.restart(); if (!S.playing) A.togglePlay(); } else if (t === "continue") { if (!S.playing) A.togglePlay(); } else if (t === "stop" && S.playing) A.togglePlay(); },
    onTimecode: (tc) => { S.timecode = tc; show?.external_("mtc", tc); },
  });
  app.sharedComp = () => comp;
  app.describeParam = (id) => describe(app, id);
  dmx = app.dmx = new DmxEngine(app);
  show = app.show = new ShowEngine(app);
  app.timers = new TimerEngine(app);
  app.timers.onChange = () => { if (S.tab === "live") renderPanel(); };
  if (S.project.settings.timers.autoStart && S.project.settings.timers.steps.length) app.timers.start();
  app.tracking = new TrackingManager(app);
  // Las miniaturas del catálogo empiezan a prepararse en segundo plano en un momento de calma.
  setTimeout(() => (window.requestIdleCallback || setTimeout)(() => warmThumbs(), { timeout: 3000 }), 2500);
  window.__lumaApp = app;
  app.commands = buildCommands(app);
  KEYS = keymap(app.commands);
  // Versión de escritorio: el menú de la ventana ejecuta los mismos comandos.
  if (window.LumaDesktop) {
    const byId = Object.fromEntries(app.commands.map(c => [c.id, c]));
    window.LumaDesktop.onCommand((id) => {
      const c = byId[id];
      if (!c) return;
      if (c.needsSel && !S.sel) return toast("Selecciona primero una superficie");
      closeDialog();
      c.run();
    });
    // Proyector (o pantalla) conectado: se detecta solo y se ofrece proyectar ahí con un toque.
    let known = null;
    const checkDisplays = async (announce) => {
      const list = await window.LumaDesktop.displays().catch(() => []);
      const fresh = known ? list.filter(d => !known.has(d.id) && !d.primary) : [];
      known = new Set(list.map(d => d.id));
      if (S.tab === "output") renderPanel();
      if (!announce || !fresh.length || S.perfMode) return;
      const d = fresh[0], name = d.name || "Proyector";
      const r = await dialog({ title: "Proyector conectado", content: h("p", {}, `${name} · ${Math.round(d.width)}×${Math.round(d.height)}. ¿Proyectar ahí?`),
        buttons: [{ label: "Ahora no", value: false }, { label: "Proyectar ahí", kind: "primary", value: true }] });
      if (!r) return;
      await window.LumaDesktop.setOutputDisplay(d.id);
      if (resDiffers(d)) toast(`Consejo: la resolución del proyector es ${Math.round(d.width)}×${Math.round(d.height)} (Salida → Resolución)`);
    };
    const resDiffers = (d) => Math.abs(d.width - S.project.width) > 2 || Math.abs(d.height - S.project.height) > 2;
    checkDisplays(false);
    window.LumaDesktop.onDisplaysChanged(() => checkDisplays(true));
  }
  // Cámara o sensor 3D enchufado: se avisa con su tipo y la pestaña Interactivo lo ofrece.
  // Con un botón para usarla en lo interactivo; los móviles (Wi-Fi o cable USB) avisan aparte.
  watchCameras((fresh) => {
    cameraPlugged(app, fresh);
    if (S.tab === "interactive") renderPanel();
  });
  startDeviceNotices(app);
  app.openNews = () => openNews(app);
  // 🎓 Tutorial interactivo con Luma (todo el curso o «Continuar» donde se quedó).
  app.startTutorial = (opts) => { aiOf(app); app.academy.startCourse(opts); };
  // Arrastrar y soltar desde los paneles: la superficie bajo el dedo/ratón recibe lo soltado;
  // en un hueco vacío se crea una superficie nueva ahí mismo.
  const stagePoint = (x, y) => {
    const r = $("#ov").getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
    return toProject(x, y);
  };
  // Efectos soltados en la franja de capas: en una casilla, en el botón de una columna o en una capa.
  // Imágenes, videos y animaciones (con su clip): en una casilla de la mesa o en una capa de la franja.
  const deckDropAt = (x, y, payload) => payload?.fx ? document.elementFromPoint(x, y)?.closest?.("#layerbar .lbcell, #layerbar .lbcolbtn, #layerbar .lbrow[data-surface]") || null
    : payload?.clip ? document.elementFromPoint(x, y)?.closest?.("#layerbar .lbcell[data-sid], #layerbar .lbrow[data-surface]") || null : null;
  let deckHov = null;
  setDropTarget((payload, x, y) => {
    S.dropHover = null;
    deckHov?.classList.remove("drophover"); deckHov = null;
    const t = deckDropAt(x, y, payload);
    if (t && payload.clip && !payload.fx) {
      if (t.classList.contains("lbcell")) {
        if (deckPut(t.dataset.sid, +t.dataset.col, payload.clip)) { changed({ panel: true }); commit(); toast(`🎬 «${payload.label}» en la casilla ${+t.dataset.col + 1} de «${surf(t.dataset.sid).name}» · tócala para lanzarla`); }
      } else { select(t.dataset.surface); payload.apply(app); changed({ panel: true }); commit(); toast(`${payload.label} → «${surf(t.dataset.surface).name}»`); }
      renderBar();
      return;
    }
    if (t) {
      if (t.classList.contains("lbcell")) A.deckAddFx(t.dataset.sid, +t.dataset.col, payload.fx, payload.label);
      else if (t.classList.contains("lbcolbtn")) A.deckColFx(+t.dataset.col, payload.fx, payload.label);
      else { const l = lookOfId(t.dataset.surface); if (l) { l.fx = Object.keys(payload.fx).length ? { ...l.fx, ...payload.fx } : M.DEFAULT_FX(); select(t.dataset.surface); changed({ panel: true }); commit(); toast(`${payload.label} → «${surf(t.dataset.surface).name}»`); } }
      renderBar();
      return;
    }
    const p = stagePoint(x, y);
    if (!p || !payload?.apply) return;
    let s = hitSurface(p);
    if (!s) {
      const P = S.project, w = P.width / 3, hh = P.height / 3;
      s = M.createQuad({ name: payload.label || "Superficie", corners: M.rectCorners(Math.max(0, Math.min(P.width - w, p.x - w / 2)), Math.max(0, Math.min(P.height - hh, p.y - hh / 2)), w, hh) });
      addSurf(P, s, { type: "gen", gen: "plasma" });
    }
    select(s.id);
    payload.apply(app);
    changed({ panel: true }); commit();
    toast(`${payload.label || "Hecho"} → «${s.name}»`);
  }, (x, y, payload) => {
    const t = x === null || x === undefined ? null : deckDropAt(x, y, payload);
    if (t !== deckHov) { deckHov?.classList.remove("drophover"); t?.classList.add("drophover"); deckHov = t; }
    const p = x === null || x === undefined || t ? null : stagePoint(x, y);
    const id = p ? hitSurface(p)?.id || "new" : null;
    if (id !== S.dropHover) { S.dropHover = id; S.dropAt = p; }
    else S.dropAt = p;
  });

  // ---- Archivos soltados desde fuera (una carpeta, el escritorio, otra app) ----
  // Imágenes y videos: sobre una superficie se ven en ella; en un hueco del escenario se crea una nueva
  // ahí, con la proporción del archivo; en una casilla de la mesa quedan como clips. También proyectos,
  // shaders ISF y canciones. Mientras se arrastra, un aviso dice dónde irá.
  const MEDIA_EXT = /\.(png|jpe?g|jfif|gif|webp|bmp|svg|avif|ico|tiff?|tga|psd|exr|dpx|heic|heif|jp2|hdr|dds|qoi|mp4|webm|mov|mkv|m4v|avi|wmv|flv|mpe?g|mts|m2ts|ts|3gp|mxf|ogv)$/i;
  const fileKind = (f) => {
    const n = f.name || "";
    if (/\.lumamap$/i.test(n)) return "project";
    if (/\.json$/i.test(n) || f.type === "application/json") return "json";
    if (/\.(fs|frag|isf|glsl)$/i.test(n)) return "shader";
    if (/^audio\//.test(f.type) || /\.(mp3|wav|ogg|oga|m4a|aac|flac|aiff?|opus)$/i.test(n)) return "audio";
    if (/^(image|video)\//.test(f.type) || MEDIA_EXT.test(n)) return "media";
    return "other";
  };
  /** Dónde cae lo soltado: una casilla de la mesa, una capa de la franja, una superficie, un hueco del escenario o un panel. */
  const fileTarget = (x, y) => {
    const el = x == null ? null : document.elementFromPoint(x, y);
    const cell = el?.closest?.("#layerbar .lbcell[data-sid]");
    if (cell && surf(cell.dataset.sid)) return { kind: "cell", sid: cell.dataset.sid, col: +cell.dataset.col || 0 };
    const row = el?.closest?.("#layerbar .lbrow[data-surface]");
    if (row && surf(row.dataset.surface)) return { kind: "surface", s: surf(row.dataset.surface) };
    const p = x == null ? null : stagePoint(x, y);
    if (p && (!el || el.closest("#stage, #ov, canvas"))) { const s = hitSurface(p); return s ? { kind: "surface", s, p } : { kind: "stage", p }; }
    return { kind: "panel" };
  };
  const firstFreeCol = (sid, from = 0) => { const row = S.project.settings.deck.cells[sid] || []; let c = from; while (row[c]) c++; return c; };
  /** Pone un clip en una casilla (agranda la mesa si hace falta). */
  const deckPut = (sid, col, clip) => {
    const D = S.project.settings.deck;
    if (!surf(sid) || col < 0 || col >= 32) return false;
    if (col >= D.cols) D.cols = col + 1;
    const row = D.cells[sid] ||= [];
    for (let i = 0; i < D.cols; i++) if (row[i] === undefined) row[i] = null;
    row[col] = cleanClip(clip);
    return !!row[col];
  };
  const mediaClip = (m) => ({ kind: "media", name: (m.name || "Video").replace(/\.[^.]+$/, "").slice(0, 60), mediaId: m.id });
  /** Lo soltado: archivos (de una carpeta) en el punto x, y de la ventana. Devuelve un resumen (también para las pruebas). */
  A.dropFiles = async (files, x = null, y = null) => {
    files = [...(files || [])];
    if (!files.length) return "";
    const by = { media: [], project: [], json: [], shader: [], audio: [], other: [] };
    for (const f of files) by[fileKind(f)].push(f);
    const t = fileTarget(x, y), out = [];
    // Proyecto: se abre (guardando antes el actual). Un .json puede ser también un plugin.
    for (const f of by.json) {
      let txt = ""; try { txt = await f.text(); } catch {}
      if (/"lumamap-plugin"/.test(txt)) by.shader.push(Object.assign(f, { _text: txt }));
      else by.project.push(f);
    }
    if (by.project.length) { await openProjectFile(by.project[0]); return "proyecto"; }
    // Shaders ISF y plugins: se instalan; un shader de animación se pone además donde se soltó.
    for (const f of by.shader) {
      try {
        if (f.size > 200000) throw new Error("archivo demasiado grande para un plugin");
        const p = installPlugin(f._text ?? await f.text(), f.name);
        const sid = p.shaders.length ? `${p.id}/0` : null, sh = sid && getShader(sid);
        const dest = t.kind === "surface" || t.kind === "cell" ? surf(t.s?.id || t.sid) : surf();
        if (sh && !sh.isf?.usesCamera && dest) { select(dest.id); A.setSource({ type: "shader", shaderId: sid }); }
        toast(`🧩 Instalado «${p.name}»${sh && dest && !sh.isf?.usesCamera ? ` → «${dest.name}»` : ""}`);
        out.push("shader");
      } catch (e) { toast(`${f.name}: ${e.message}`, "err"); }
    }
    // Canción: al Asistente, que la escucha y propone el show.
    if (by.audio.length) { useSong(app, by.audio[0]); out.push("canción"); }
    if (by.other.length && !by.media.length && !out.length) toast(`«${by.other[0].name}» no es una imagen, un video, una canción ni un proyecto`, "err");
    if (!by.media.length) return out.join(",");
    const added = (await importMediaFiles(by.media)).filter(Boolean);
    if (!added.length) return out.join(",");
    if (t.kind === "cell") {
      // En la mesa: la casilla soltada y las siguientes de la fila.
      let col = t.col;
      for (const m of added) deckPut(t.sid, col++, mediaClip(m));
      changed({ panel: true }); commit(); renderBar();
      toast(added.length > 1 ? `🎬 ${added.length} clips en «${surf(t.sid).name}», desde la casilla ${t.col + 1}` : `🎬 «${mediaClip(added[0]).name}» en la casilla ${t.col + 1} de «${surf(t.sid).name}» · tócala para lanzarla`);
      return "casilla";
    }
    const dest = t.kind === "surface" ? t.s : t.kind === "panel" ? surf() : null;
    if (dest) {
      // Sobre una superficie: el primero se ve ya; los demás quedan como clips en su fila de la mesa.
      select(dest.id);
      A.setSource({ type: "media", mediaId: added[0].id });
      let col = firstFreeCol(dest.id);
      for (const m of added.slice(1)) { if (deckPut(dest.id, col, mediaClip(m))) col = firstFreeCol(dest.id, col + 1); }
      changed({ panel: true }); commit(); renderBar();
      toast(added.length > 1 ? `«${dest.name}» muestra «${mediaClip(added[0]).name}»; los otros ${added.length - 1} están en su fila de la mesa` : `«${mediaClip(added[0]).name}» → «${dest.name}»`);
      return "superficie";
    }
    // En un hueco: una superficie nueva por archivo, con su proporción, centradas donde se soltó.
    const P = S.project, c = t.p || viewCenter(), n = added.length;
    const hgt = P.height * (n > 1 ? Math.max(0.2, 0.5 / Math.ceil(Math.sqrt(n))) : 0.5), gap = P.width * 0.02;
    const sizes = added.map(m => { const ar = Math.max(0.2, Math.min(5, (m.width || 16) / (m.height || 9))); return [hgt * ar, hgt]; });
    const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
    const cw = Math.max(...sizes.map(z => z[0])) + gap, chh = hgt + gap;
    let last = null;
    added.forEach((m, i) => {
      const [w, hh] = sizes[i], cx = c.x + ((i % cols) - (cols - 1) / 2) * cw, cy = c.y + (Math.floor(i / cols) - (rows - 1) / 2) * chh;
      const s = M.createQuad({ name: uniqueName(mediaClip(m).name.slice(0, 24) || "Video"), corners: M.rectCorners(cx - w / 2, cy - hh / 2, w, hh) });
      addSurf(P, s, { type: "media", mediaId: m.id });
      last = s;
    });
    select(last.id);
    changed({ panel: true }); commit(); renderBar();
    toast(n > 1 ? `${n} superficies nuevas · ajusta las esquinas a la pared` : "Listo · ajusta las esquinas a la pared");
    return "nueva";
  };
  {
    // Aviso a pantalla completa mientras se arrastra un archivo sobre la ventana.
    const veil = h("div", { id: "filedrop", "aria-hidden": "true" }, h("div", { class: "fdbox" }, h("b", {}, "Suelta para proyectar"), h("span", {}, "")));
    document.body.append(veil);
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].some(t => t === "Files" || t === "text/uri-list");
    let leaveT = 0;
    const say = (x, y) => {
      const t = fileTarget(x, y);
      const msg = t.kind === "cell" ? `En la casilla ${t.col + 1} de «${surf(t.sid).name}» (varios: las siguientes)`
        : t.kind === "surface" ? `En «${t.s.name}»` : t.kind === "stage" ? "Superficie nueva aquí"
        : surf() ? `En «${surf().name}» (la elegida) · o suéltalo sobre el escenario` : "Superficie nueva";
      veil.querySelector("span").textContent = msg + " · también proyectos, canciones y shaders";
      // La superficie (o el hueco) se resalta en el escenario, como al arrastrar desde un panel.
      const id = t.kind === "surface" ? t.s.id : t.kind === "stage" ? "new" : null;
      S.dropHover = id; S.dropAt = t.p || null;
      document.querySelectorAll("#layerbar .drophover").forEach(e => e.classList.remove("drophover"));
      if (t.kind === "cell") document.querySelector(`#layerbar .lbcell[data-sid="${CSS.escape(t.sid)}"][data-col="${t.col}"]`)?.classList.add("drophover");
    };
    const off = () => { veil.classList.remove("on"); S.dropHover = null; S.dropAt = null; document.querySelectorAll("#layerbar .drophover").forEach(e => e.classList.remove("drophover")); };
    // (siempre se evita lo que haría el navegador: abrir el archivo en lugar de la app y perder el trabajo)
    addEventListener("dragover", (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); e.dataTransfer.dropEffect = "copy";
      clearTimeout(leaveT); veil.classList.add("on"); say(e.clientX, e.clientY);
    });
    addEventListener("dragleave", () => { clearTimeout(leaveT); leaveT = setTimeout(off, 120); });
    addEventListener("drop", async (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); off();
      const files = [...(e.dataTransfer.files || [])];
      if (!files.length) {
        // Una imagen arrastrada desde una página web sin archivo: se intenta descargar.
        const url = (e.dataTransfer.getData("text/uri-list") || "").split(/\r?\n/).find(u => /^(https?|data):/i.test(u));
        if (!url) return;
        try {
          const r = await fetch(url); if (!r.ok) throw new Error(String(r.status));
          const b = await r.blob(); if (!/^(image|video)\//.test(b.type)) throw new Error("no es una imagen");
          files.push(new File([b], (url.split(/[?#]/)[0].split("/").pop() || "imagen").slice(0, 60) || "imagen", { type: b.type }));
        } catch { toast("Esa imagen de la web no se deja descargar: guárdala en el equipo y arrástrala desde la carpeta", "err"); return; }
      }
      try { await A.dropFiles(files, e.clientX, e.clientY); } catch (err) { toast("No se pudo usar lo soltado: " + (err.message || err), "err"); }
    });
  }
  buildChrome();
  buildPerfHud();
  bindStage();
  bindKeys();
  addEventListener("resize", () => updateChrome());
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && S.projecting && !native) A.projectHere(false); });

  if (native?.externalCount) S.extDisplays = native.externalCount();
  let restored = null;
  try { restored = await Store.loadProject(Store.AUTOSAVE); } catch {}
  if (restored && (restored.surfaces?.length || restored.scenes?.length > 1)) {
    setProject(restored);
    toast(`Proyecto restaurado: «${S.project.name}»`);
  } else {
    setProject(M.createProject());
    welcome();
  }
  // Lo nuevo, una vez después de actualizar: después de decidir si sale la bienvenida (si no, en un
  // equipo lento las novedades salían antes y la bienvenida las tapaba a medio usar).
  maybeShowNews(app);
  audio.bpm = S.project.settings.bpm || 120;
  requestAnimationFrame(rafLoop);
  connectRemote();
  // Busca actualizaciones al abrir y cada 4 horas (en silencio: con «Actualizar sola», se
  // descarga y se instala al cerrar; si no, avisa).
  Updater.setAutoUpdate(Updater.autoUpdateOn());
  setTimeout(() => A.checkUpdates(true), 5000);
  setInterval(() => A.checkUpdates(true), 4 * 3600 * 1000);
  if ("serviceWorker" in navigator && !native && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
  window.__lumamap = app; // depuración y pruebas
  app.pool = pool;
  // IA opcional: se mira en segundo plano si hay IA local (nunca bloquea ni se repite sola).
  // IA local: se busca (y en Windows se abre Ollama si está cerrado) al poco de arrancar.
  // Si Ollama está pero falta la IA, en Windows se descarga SOLA en segundo plano (una
  // vez), y si una descarga se quedó a medias, continúa donde iba.
  setTimeout(async () => {
    try {
      const ai = aiOf(app);
      if (!ai.settings.enabled || !ai.settings.allowLocal) return;
      const st = (await ai.refresh()).local || {};
      const running = st.available || st.code === "noModels" || st.code === "noModel";
      const pending = ai.settings.pullPending, have = (st.models || []).map(m => m.name);
      if (pending && have.includes(pending)) { ai.setSettings({ pullPending: "" }); return; }
      if (running && globalThis.LumaDesktop?.ai?.pull && ai.settings.autoPull && (pending || st.code === "noModels")) {
        downloadModel(app, pending || undefined);
      } else if ((st.code === "noModels" || st.code === "noModel") && !ai.settings.pullOffered) {
        ai.setSettings({ pullOffered: true });
        toast("🧠 Ollama detectado: falta descargar la IA una sola vez. Asistente → «Descargar la IA».");
      } else if (st.available && st.autoStarted) toast(`🧠 IA local lista · ${st.model} (Ollama se abrió solo)`);
    } catch {}
  }, 4000);

  // La GPU se reinició (controlador, memoria): se guarda, se sube la protección (shaders a menos
  // resolución) y se recarga; el autoguardado lo restaura. Si se cae en bucle, no recarga sin fin.
  $("#gl").addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    const r = recordLoss("editor: contexto WebGL perdido");
    window.LumaDesktop?.log?.("gpu", `Contexto WebGL perdido: protección al nivel ${r.level} (shaders máx. ${GUARD_CAPS[r.level]}p)${r.loop ? " · en bucle: no se recarga" : ""}`);
    Store.saveProject(Store.AUTOSAVE, savable()).catch(() => {}).finally(() => {
      if (r.loop) gpuLoopScreen(); else setTimeout(() => location.reload(), 800);
    });
  });
  // Tras una caída: se explica qué pasó y qué se hizo (una vez).
  { const g = readGuard(); const last = g.losses.at(-1) || 0;
    if (g.level && Date.now() - last < 120000) setTimeout(() => notice({ id: "gpuguard", kind: "warn",
      text: `🛡 La tarjeta gráfica se reinició (Windows reinicia el controlador si un dibujo tarda demasiado). Tu proyecto está a salvo.`,
      sub: `Para que no vuelva a pasar, los shaders van ahora a ${GUARD_CAPS[g.level]}p como máximo. Si sigue pasando, actualiza el controlador de la tarjeta (NVIDIA, AMD o Intel).`,
      actions: [{ label: "Ver en Calidad", onClick: () => openTab("output") }] }), 1500); }
  addEventListener("error", (e) => window.LumaDesktop?.log?.("renderer", `${e.message} @ ${e.filename}:${e.lineno}`));
  addEventListener("unhandledrejection", (e) => window.LumaDesktop?.log?.("renderer", "Promesa rechazada: " + (e.reason?.stack || e.reason)));
  // Resultado de una actualización / rollback (lo deja el actualizador independiente).
  if (window.LumaDesktop?.updateStatus) {
    window.LumaDesktop.updateStatus().then((st) => {
      app.updateInfo = st;
      const r = st.result;
      if (!r) return;
      if (r.ok) toast(r.state === "updated" ? `Actualizado: ${r.message}` : r.message);
      else dialog({ title: r.state === "rolledBack" ? "Se restauró la versión anterior" : "La actualización falló",
        content: h("div", {}, h("p", {}, r.message), hint("Tus proyectos no se han tocado. Puedes intentarlo de nuevo más tarde o usar ☰ → Reparar instalación.")) });
    }).catch(() => {});
  }
  // Perfil de hardware: la primera vez en la app de escritorio.
  if (window.LumaDesktop?.hardwareProfile && !localStorage.getItem("lumamap:quality")) setTimeout(() => A.hardwareProfile(true), 2500);
  // En Android y en el navegador: la primera vez se mide la velocidad sin molestar
  // y, si el equipo va justo, se baja la calidad de la vista previa (se avisa y se puede cambiar).
  else if (!localStorage.getItem("lumamap:quality") && !navigator.webdriver) setTimeout(async () => {
    const r = await A.speedTest({ silent: true }).catch(() => null);
    if (r && r.rec !== "high" && !localStorage.getItem("lumamap:quality")) A.applyQuality(r.rec);
  }, 6000);
}

init();
