// web/js/panels.js
// Contenido de los paneles del editor. Cada panel recibe la API `app`
// (estado + acciones de editor.js) y devuelve un nodo DOM.
import * as Updater from "./updater.js";
import { THEMES, getTheme, applyTheme, DENSITIES, getDensity, applyDensity } from "./theme.js";
import { OBJECTS_3D, OBJECT_KEYS, OBJ_PALETTES, OBJ_STYLES, objectIcon } from "./objects3d.js";
import {
  GENERATORS, ANIM_LIBRARY, ANIM_CATEGORIES, catLabel, FX_LIBRARY, FX_CATEGORIES, fxCatLabel, COLORMAPS, RECORD_QUALITIES, BLEND_MODES, BORDER_ANIMS, AUDIO_TARGETS, AUDIO_BANDS,
  DRAW_TOOLS, DRAW_ANIMS, SHAPES, SHAPE_KEYS, shapeIcon, DEFAULT_FX, lookOf, SCREEN_FX, SENSOR_ACTIONS, sensorThreshold, MOSAIC_LAYOUTS, mosaicGrid,
  MAX_SCREENS, screenNums, screenCount,
} from "./model.js";
import { openMediaLibrary } from "./panels-library.js";
import { getShader } from "./plugins.js";
import { hexToIsf, isfToHex } from "./isf.js";
import { openPlugins } from "./panels-plugins.js";
import { camFxSection, camFxPointer, camBinding } from "./panels-camfx.js";
import { tutorialOn, setTutorial, resetTips } from "./tutorial.js";
import { ffglControls } from "./panels-ffgl.js";
import { vjSection } from "./panels-vj.js";
import { signalsSection } from "./panels-signals.js";
import { tracksSection } from "./panels-tracks.js";
import { visualsSection } from "./panels-visuals.js";
import { myPanelSection } from "./panels-mypanel.js";
import { deckSection } from "./panels-deck.js";
import { framesSection, sizeSection, frameSection } from "./panels-frame.js";
import { stackSection, sourceThumb as stackThumb, sourceName, BLEND_EASY } from "./panels-stack.js";
import { openPhoneCam } from "./panels-phonecam.js";
import { openCameraConnect, revealCameras } from "./panels-cameras.js";
import { canConvert } from "./convqueue.js";
import { PLAY_MODES, SYNC_BEATS, DEFAULT_PLAY } from "./transport.js";
import { h, section, row, btn, slider, segmented, toggle, swatches, stepper, tiles, hint, toast, dialog, closeDialog, lazyThumb, draggable } from "./ui.js";
import { icon } from "./icons.js";
import { PATTERNS } from "./overlay.js";
import { genThumb, animThumb } from "./thumbs.js";
import { timersSection } from "./panels-timers.js";
import { controllersSection } from "./panels-controllers.js";
import { STYLES } from "./renderer.js";
import { ANALOG_KEYS, PHOSPHOR_TYPES, SLIT_DIRS, FILM_STOCKS } from "./analog.js";
import { TEXT_ANIMS, listCameras, cameraFacing, setCameraFacing, cameraName, mainCamera, setMainCamera } from "./sources.js";
import { BODY_MODES, SENSOR_ZONES, bodyTracker } from "./body.js";
import { PRO_PANELS, PRO_TABS } from "./panels-pro.js";
import { DMX_PANELS, DMX_TABS } from "./panels-dmx.js";
import { SHOW_PANELS, SHOW_TABS, showTransport, showTimecode, showAutomation, showPerformance } from "./panels-show.js";
import { timelineSection } from "./panels-timeline.js";
import { FEATURED_TAB, featuredAnims, featuredFx } from "./featured.js";
import { PANELS_3D, TABS_3D } from "./panels-3d.js";
import { TRACKING_PANELS, TRACKING_TABS } from "./panels-tracking.js";
import { ASSISTANT_PANELS, ASSISTANT_TABS } from "./panels-assistant.js";
import { INTERACTIVE_PANELS, INTERACTIVE_TABS } from "./panels-interactive.js";
import { FX_RANGE } from "./params.js";
import { TRANSITIONS } from "./compose.js";

const animUI = { cat: FEATURED_TAB, q: "" };

/** Celda de la biblioteca (con «convirtiendo… %» si está en la cola). */
export function mediaCell(m, { on = false, onClick } = {}) {
  const p = m.pending;
  return h("button", { class: `mcell ${on ? "on" : ""} ${p ? "pending" : ""} ${p?.error ? "failed" : ""}`, "data-mid": m.id, onclick: onClick, title: p?.error || p?.reason || m.name },
    m.thumb ? h("img", { src: m.thumb, alt: "" }) : h("i", { class: "mph" }, m.kind === "video" ? "🎞" : "🖼"),
    h("span", {}, m.name), h("b", { class: "kind" }, m.kind === "video" ? "VIDEO" : m.kind === "anim" ? "GIF" : "IMG"),
    p ? h("div", { class: "mprog", style: `--p:${p.pct || 0}`, "data-label": p.error ? "Error" : `${Math.round(100 * (p.pct || 0))} %` }) : null);
}

export const TABS = [
  { id: "add", label: "Crear", ic: "plus" },
  { id: "anim", label: "Animaciones", ic: "wand", dock: false },   // dentro de «Contenido»
  { id: "draw", label: "Dibujar", ic: "pen", dock: false },        // Añadir → Dibujar / Contenido → Dibujo
  { id: "content", label: "Qué se ve", ic: "content" },
  { id: "fx", label: "Efectos", ic: "fx" },
  { id: "shape", label: "Forma", ic: "shape" },
  { id: "layers", label: "Orden", ic: "layers" },
  { id: "scenes", label: "Escenas", ic: "scenes" },
  { id: "live", label: "En vivo", ic: "live" },
  { id: "audio", label: "Música", ic: "audio" },
  ...INTERACTIVE_TABS, ...DMX_TABS,
  ...SHOW_TABS, ...TABS_3D, ...TRACKING_TABS, ...ASSISTANT_TABS, ...PRO_TABS,
];

const pct = (v) => Math.round(v * 100) + "%";
const fix = (n) => (v) => (+v).toFixed(n);

function needSelection(app, text = "Toca una superficie en el escenario para editarla.") {
  return h("div", {}, hint(text),
    app.S.project.surfaces.length ? null : btn({ label: "Añadir superficie", ic: "plus", kind: "primary block", onClick: () => app.openTab("add") }));
}

/* ---------------------------------------------------------------- Añadir */
const add = {
  title: () => "Crear",
  render(app) {
    const A = app.actions;
    const shapeTiles = [
      { id: "rect", label: "4 esquinas", ic: "rect" },
      { id: "mesh", label: "Malla curva", ic: "mesh" },
      { id: "trace", label: "Trazar a mano", ic: "freehand" },
      { id: "points", label: "Por puntos", ic: "points" },
      ...shapeTileList().filter(t => t.id !== "rect"),
    ];
    return h("div", {},
      screenPicker(app),
      section("Contenido rápido",
        tiles([
          { id: "media", label: "Video, foto o GIF", ic: "upload" },
          { id: "draw", label: "Dibujar", ic: "pen", dock: false },        // Añadir → Dibujar / Contenido → Dibujo
          { id: "text", label: "Texto", ic: "text" },
          { id: "camera", label: "Cámara", ic: "camera" },
          { id: "body", label: "Interactivo (cámara)", ic: "body" },
        ], { onPick: async (id) => {
          if (id === "media") return A.importMedia("new");
          if (id === "draw") return app.openTab("draw");
          A.addShape("rect");
          A.setSource({ type: id });
          app.openTab("content");
        } })),
      section("Superficies",
        hint("Se añaden en el centro. Arrastra sus puntos amarillos hasta las esquinas reales de la pared."),
        tiles(shapeTiles, { onPick: (id) => {
          if (id === "mesh") A.addMesh();
          else if (id === "trace" || id === "points") A.startShape(id);
          else A.addShape(id);
        } })),
      framesSection(app),
      section("Objetos 3D",
        hint("Ya armados con sus caras. Ponlo, lleva sus puntos amarillos a las esquinas del objeto real y cambia los colores de todo de un toque."),
        tiles(OBJECT_KEYS.map(k => ({ id: k, label: OBJECTS_3D[k].name, img: objectIcon(k), desc: OBJECTS_3D[k].desc })), { cols: 4, onPick: (id) => A.addObject3D(id) })),
      section("Conjuntos",
        tiles([
          { id: "cube", label: "Cubo 3D", ic: "cube" },
          { id: "facade", label: "Fachada", ic: "building" },
          { id: "stage", label: "Escenario", ic: "stage" },
          { id: "holo", label: "Holograma", ic: "body" },
          { id: "obj3d", label: "Objeto 3D", ic: "cube" },
        ], { onPick: (id) => id === "holo" ? A.hologramWizard() : id === "obj3d" ? A.create3D() : A.addTemplate(id) }),
        btn({ label: "Detectar superficies en una foto (experimental)", ic: "wand", kind: "block", onClick: A.detectFromPhoto })),
    );
  },
};
void SHAPES;

/* ---------------------------------------------------------------- Dibujar */
const draw = {
  title: () => "Dibujar en la pared",
  render(app) {
    const S = app.S, A = app.actions, d = S.draw;
    const look = app.lookSel();
    const n = look?.source.strokes?.length || 0;
    return h("div", {},
      hint("Dibuja con el dedo sobre el escenario: se proyecta en vivo. Dos dedos mueven la vista."),
      segmented({ options: DRAW_TOOLS, value: d.tool, cols: 3, onChange: (v) => { d.tool = v; app.renderPanel(); } }),
      swatches({ value: d.color, onChange: (c) => { d.color = c; } }),
      slider({ label: "Grosor", min: 0.002, max: 0.08, step: 0.001, value: d.width, def: 0.012, fmt: (v) => (v * 100).toFixed(1), onInput: (v) => { d.width = v; } }),
      d.tool === "neon" ? slider({ label: "Brillo neón", min: 0, max: 1, value: d.glow, def: 0.7, fmt: pct, onInput: (v) => { d.glow = v; } }) : null,
      ["rect", "ellipse", "pen"].includes(d.tool) ? toggle({ label: "Relleno", value: d.fill, onChange: (v) => { d.fill = v; } }) : null,
      h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Animación del trazo")),
      segmented({ options: DRAW_ANIMS, value: d.anim, cols: 3, small: true, onChange: (v) => { d.anim = v; } }),
      row(
        btn({ label: "Deshacer trazo", ic: "undo", kind: "wide", onClick: () => { A.undoStroke(); app.renderPanel(); }, disabled: !n }),
        btn({ label: "Borrar todo", ic: "trash", kind: "wide danger", onClick: async () => { await A.clearDrawing(); app.renderPanel(); }, disabled: !n })),
      row(btn({ label: "Nuevo lienzo encima", ic: "plus", kind: "wide", onClick: () => { A.newCanvas(); app.setMode("draw"); } })),
      hint(`${n} trazo(s) en «${app.surf()?.name || ""}». El lienzo es una superficie más: puedes moverlo, deformarlo o aplicarle efectos.`),
    );
  },
};

/* ------------------------------------------------------------ Animaciones */
/** Aplica una animación del catálogo a la superficie seleccionada. */
function applyAnim(app, a) {
  if (!app.lookSel()) return;
  // Con varias superficies seleccionadas (Ctrl+clic o recuadro) la animación va a todas.
  const ids = app.selIds?.() || [app.S.sel];
  const looks = ids.map(id => lookOf(app.scene(), id)).filter(Boolean);
  app.edit(() => {
    for (const look of looks) {
      if (a.shader) Object.assign(look.source, { type: "shader", shaderId: a.shader, shaderParams: {}, speed: 1 });   // shader ISF de un plugin
      else Object.assign(look.source, { type: "gen", gen: a.gen, color: a.color, color2: a.color2, speed: a.speed, scale: a.scale });
      if (a.fx) look.fx = { ...DEFAULT_FX(), ...a.fx };
    }
  });
  rememberAnim(a.id);
  app.renderPanel();
  toast(looks.length > 1 ? `${a.name} · en ${looks.length} superficies` : a.name);
}
/** Últimas animaciones usadas (pestaña «Recientes»). */
const RECENT_TAB = "🕘 Recientes", RECENT_KEY = "lumamap:recentAnims";
function recentAnims() {
  let ids = []; try { ids = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); } catch {}
  return ids.map(id => ANIM_LIBRARY.find(a => a.id === id)).filter(Boolean);
}
function rememberAnim(id) {
  try { const ids = [id, ...recentAnims().map(a => a.id).filter(x => x !== id)].slice(0, 12); localStorage.setItem(RECENT_KEY, JSON.stringify(ids)); } catch {}
}

/** Controles de un shader ISF (los que declara el propio shader). */
function shaderControls(app, src) {
  const sh = getShader(src.shaderId);
  if (!sh) return section("Shader", hint("Este shader es de un plugin que no está instalado o está apagado (Menú → Plugins)."));
  const P = (src.shaderParams ||= {});
  const val = (i) => P[i.name] ?? i.def;
  // Solo los archivos con los que el efecto tiene sentido (los «solo cámara» no salen con fotos ni videos).
  const media = sh.use === "camera" ? [] : app.S.project.media.filter(m => (m.kind === "video" || (m.kind === "image" && sh.use !== "video")) && !m.pending);
  const ctl = sh.isf.inputs.map(i => {
    if (i.type === "image") {
      const b = P[i.name] || { kind: "camera" };
      return h("div", {}, h("div", { class: "lbl" }, `${i.label}: qué imagen usa`),
        sh.use === "camera" ? hint("Efecto solo para la cámara en vivo (necesita a alguien delante).") : sh.use === "video" ? hint("Funciona con la cámara y con videos (necesita movimiento; con una foto no haría nada).") : null,
        h("div", { class: "chips" },
          h("button", { class: `chip ${b.kind !== "media" ? "on" : ""}`, onclick: () => app.edit(() => { P[i.name] = { kind: "camera" }; app.renderPanel(); }) }, "📷 Cámara"),
          ...media.map(m => h("button", { class: `chip ${b.kind === "media" && b.id === m.id ? "on" : ""}`, onclick: () => app.edit(() => { P[i.name] = { kind: "media", id: m.id }; app.renderPanel(); }) }, `🎞 ${m.name}`))),
        b.kind !== "media" ? hint("Usa la cámara de lo interactivo (Interactivo → 1 · Cámara), o la cámara por defecto.") : null);
    }
    if (i.type === "audio" || i.type === "audioFFT") return app.audioActive?.() ? null
      : h("div", {}, hint("🎤 Reacciona al sonido: activa el micrófono (o la entrada de línea) para que siga la música. Sin él, sigue el pulso del tempo."),
        btn({ label: "🎤 Activar el micrófono", kind: "block", onClick: () => app.actions.toggleMic() }));
    if (i.type === "float") return slider({ label: i.label, min: i.min, max: i.max, step: (i.max - i.min) / 200 || 0.01, value: val(i), def: i.def, fmt: (v) => (+v).toFixed(2), onInput: (v) => app.edit(() => { P[i.name] = v; }), param: app.S.sel ? `shader/${app.S.sel}/${i.name}` : undefined });
    if (i.type === "long" && i.values) return h("div", {}, h("div", { class: "lbl" }, i.label), segmented({ options: i.values.map((v, k) => [v, i.labels?.[k] ?? String(v)]), value: val(i), small: true, onChange: (v) => app.edit(() => { P[i.name] = v; }) }));
    if (i.type === "long") return stepper({ label: i.label, value: val(i), min: i.min, max: i.max, onChange: (v) => app.edit(() => { P[i.name] = v; }) });
    if (i.type === "bool" || i.type === "event") return toggle({ label: i.label, value: !!val(i), onChange: (v) => app.edit(() => { P[i.name] = v; }) });
    if (i.type === "color") return swatches({ label: i.label, value: isfToHex(val(i)), onChange: (c) => app.edit(() => { P[i.name] = hexToIsf(c); }) });
    if (i.type === "point2D") { const v = val(i); return h("div", {},
      slider({ label: i.label + " · horizontal", min: 0, max: 1, value: v[0], def: i.def[0], fmt: pct, onInput: (x) => app.edit(() => { P[i.name] = [x, (P[i.name] ?? i.def)[1]]; }) }),
      slider({ label: i.label + " · vertical", min: 0, max: 1, value: v[1], def: i.def[1], fmt: pct, onInput: (y) => app.edit(() => { P[i.name] = [(P[i.name] ?? i.def)[0], y]; }) })); }
    return null;
  });
  return section(`🧩 ${sh.name}`, sh.isf.description ? hint(sh.isf.description + (sh.isf.credit ? ` · ${sh.isf.credit}` : "")) : null,
    sh.plugin?.startsWith("studio-") ? btn({ label: "✏️ Editar en el Estudio de shaders", kind: "block", onClick: () => app.openStudio?.({ shaderId: sh.id }) }) : null,
    slider({ label: "Velocidad", min: 0, max: 4, step: 0.05, value: src.speed ?? 1, def: 1, fmt: (v) => v.toFixed(2) + "×", onInput: (v) => app.edit(() => { src.speed = v; }) }),
    ...ctl);
}

/** Catálogo: buscador + categorías + miniaturas reales. */
function animCatalog(app, onPick, { drag = false } = {}) {
  const search = h("input", { type: "search", class: "text-in", placeholder: `Buscar entre ${ANIM_LIBRARY.length} animaciones…`, value: animUI.q });
  const cats = h("div", { class: "chips" });
  const grid = h("div", {});
  const norm = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const cur = app.lookSel()?.source;
  const renderGrid = () => {
    const q = norm(animUI.q.trim());
    // Destacadas por defecto; al escribir, se busca en todo.
    const list = q ? ANIM_LIBRARY.filter(a => (animUI.cat === "Todas" || animUI.cat === FEATURED_TAB || a.cat === animUI.cat) && norm(a.name + " " + a.cat).includes(q))
      : animUI.cat === FEATURED_TAB ? featuredAnims(ANIM_LIBRARY) : animUI.cat === RECENT_TAB ? recentAnims() : ANIM_LIBRARY.filter(a => animUI.cat === "Todas" || a.cat === animUI.cat);
    grid.innerHTML = "";
    const on = cur?.type === "gen" ? list.find(a => a.gen === cur.gen && a.color === cur.color && a.color2 === cur.color2)?.id
      : cur?.type === "shader" ? list.find(a => a.shader === cur.shaderId)?.id : null;
    grid.append(list.length ? tiles(list.map(a => ({ id: a.id, label: a.name, img: () => animThumb(a) })), { value: on, cols: 4, onPick: (id) => onPick(ANIM_LIBRARY.find(x => x.id === id)),
      drag: drag ? (it) => { const a = ANIM_LIBRARY.find(x => x.id === it.id); return { label: a.name, clip: a.shader ? { kind: "shader", name: a.name, shaderId: a.shader, id: a.id } : a.gen ? { kind: "anim", name: a.name, gen: a.gen, color: a.color, color2: a.color2, speed: a.speed, scale: a.scale, fx: a.fx || null, id: a.id } : null, apply: (app) => applyAnim(app, a) }; } : null }) : hint("Ninguna animación con ese nombre."));
  };
  const nRecent = recentAnims().length;
  if (animUI.cat === RECENT_TAB && !nRecent) animUI.cat = FEATURED_TAB;
  for (const c of [FEATURED_TAB, ...(nRecent ? [RECENT_TAB] : []), "Todas", ...ANIM_CATEGORIES]) {
    const n = c === "Todas" ? ANIM_LIBRARY.length : c === FEATURED_TAB ? featuredAnims(ANIM_LIBRARY).length : c === RECENT_TAB ? nRecent : ANIM_LIBRARY.filter(a => a.cat === c).length;
    const b = h("button", { class: `chip ${animUI.cat === c ? "on" : ""}`, onclick: () => {
      animUI.cat = c; cats.querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x === b)); renderGrid();
    } }, `${catLabel(c)} · ${n}`);
    cats.append(b);
  }
  search.addEventListener("input", () => { animUI.q = search.value; renderGrid(); });
  renderGrid();
  const nSel = app.selIds?.().length || 0;
  return section(`Biblioteca de animaciones (${ANIM_LIBRARY.length})`,
    nSel > 1 ? h("div", { class: "groupnote" }, `✨ Lo que elijas va a las ${nSel} superficies seleccionadas`) : null,
    search, cats, grid, camFxPointer(app));
}

/** Formas para recortar una animación (o un video, una foto…): la de la superficie elegida, o la de la próxima. */
const shapeTileList = () => SHAPE_KEYS.map(k => ({ id: k, label: SHAPES[k].name, img: shapeIcon(k) }));
function currentShape(s) {
  if (!s) return null;
  if (s.type === "quad") return "rect";
  return SHAPE_KEYS.find(k => SHAPES[k].name === s.name || s.name.startsWith(SHAPES[k].name + " ")) || null;
}
function shapePicker(app, { title = "🔷 Forma", open = true } = {}) {
  const S = app.S, A = app.actions, s = app.surf();
  const body = s
    ? [hint("Toca una forma: la animación (o el video, la foto…) de «" + s.name + "» se recorta con ella, en el mismo sitio y tamaño."),
       tiles(shapeTileList(), { value: currentShape(s), cols: 4, onPick: (id) => { A.setShape(id); app.renderPanel(); } })]
    : [hint("1. Elige la forma · 2. Toca una animación: se crea ya recortada con esa forma."),
       tiles(shapeTileList(), { value: S.animShape || "rect", cols: 4, onPick: (id) => { S.animShape = id; app.renderPanel(); } })];
  return h("div", { class: "shapepick" }, fold(title, open, ...body));
}

const anim = {
  title: (app) => app.surf() ? `Animaciones · ${app.surf().name}` : "Animaciones",
  render(app) {
    const A = app.actions;
    const wrap = h("div", {});
    if (!app.surf()) {
      wrap.append(hint("Toca una animación: se crea con la forma elegida (rectángulo = pantalla completa). Si seleccionas una superficie, la animación se pone en esa."));
      wrap.append(shapePicker(app, { title: "🔷 Forma de la animación" }));
      wrap.append(hint("También puedes arrastrar una animación y soltarla encima de una superficie (en táctil: mantén pulsado y arrastra)."));
      wrap.append(animCatalog(app, (a) => {
        const k = app.S.animShape || "rect";
        if (k === "rect") { A.addShape("rect"); A.fillFrame(); }
        else A.addShape(k, { big: true });
        applyAnim(app, a);
      }, { drag: true }));
      return wrap;
    }
    const look = app.lookSel(), src = look.source;
    if (!app.surf().face3d) wrap.append(shapePicker(app, { title: "🔷 Forma de la animación", open: false }));
    wrap.append(animCatalog(app, (a) => applyAnim(app, a), { drag: true }));
    if (src.type === "gen") {
      wrap.append(section("Ajustar la animación",
        swatches({ label: "Color principal", value: src.color, onChange: (c) => app.edit(() => { src.color = c; }) }),
        swatches({ label: "Color secundario", value: src.color2, onChange: (c) => app.edit(() => { src.color2 = c; }) }),
        slider({ label: "Velocidad", min: 0, max: 4, step: 0.05, value: src.speed, def: 1, fmt: (v) => v.toFixed(2) + "×", onInput: (v) => app.edit(() => { src.speed = v; }) }),
        slider({ label: "Escala", min: 0.2, max: 4, step: 0.05, value: src.scale, def: 1, fmt: fix(2), onInput: (v) => app.edit(() => { src.scale = v; }) })));
    }
    return wrap;
  },
};

/** Girar la imagen dentro de la superficie y encajarla. */
function rotateFitSection(app) {
  const A = app.actions, look = app.lookSel();
  const rot = look.fx.rotate || 0;
  return section("Girar y encajar la imagen",
    slider({ label: "Girar imagen", min: -180, max: 180, step: 1, value: rot, def: 0, fmt: (v) => Math.round(v) + "°", onInput: (v) => app.edit(() => { look.fx.rotate = v; }) }),
    row(btn({ label: "⟲ 90°", kind: "wide", onClick: () => A.rotateContent(-90) }),
      btn({ label: "⟳ 90°", kind: "wide", onClick: () => A.rotateContent(90) }),
      btn({ label: "180°", kind: "wide", onClick: () => A.rotateContent(180) }),
      btn({ label: "Recta", kind: "wide", onClick: () => A.rotateContent(0, true) })),
    segmented({ options: [["stretch", "Estirar"], ["cover", "Llenar"], ["contain", "Ajustar"]], value: look.fit, onChange: (v) => app.edit(() => { look.fit = v; }) }),
    btn({ label: "Pantalla completa (un toque)", ic: "fit", kind: "block primary", onClick: A.fillFrame }));
}

/** Qué micrófono escucha la música: el del equipo, uno USB, la interfaz de audio, «Mezcla estéreo»… */
function micPicker(app, au) {
  const sel = h("select", { class: "sel", "aria-label": "Micrófono" }, h("option", { value: "" }, "🎤 Micrófono predeterminado del equipo"));
  const fill = async () => {
    let list = [];
    try { list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications"); } catch {}
    sel.replaceChildren(h("option", { value: "" }, "🎤 Micrófono predeterminado del equipo"),
      ...list.map((d, i) => h("option", { value: d.deviceId }, (/stereo|estéreo|mix|loopback|cable/i.test(d.label) ? "🔁 " : "🎤 ") + (d.label || "Entrada de audio " + (i + 1)))));
    if (au.device && !list.some(d => d.deviceId === au.device)) sel.append(h("option", { value: au.device }, "Micrófono no conectado"));
    sel.value = au.device || "";
  };
  fill();
  sel.addEventListener("change", async () => {
    try { await au.setDevice(sel.value); toast(au.active ? "Escuchando por la entrada elegida" : "Entrada elegida: enciende el micrófono"); }
    catch (e) { toast("No se pudo usar esa entrada: " + e.message, "err"); }
    app.renderPanel();
  });
  return h("div", { class: "micpick" }, h("div", { class: "lbl" }, "Entrada de sonido"), sel);
}

/* ---------------------------------------------------------------- En vivo */
/** Selector de cámara: la predeterminada, USB/externas, el móvil o una cámara Wi-Fi / IP. */
function cameraPicker(app, value, onChange0) {
  // La primera cámara concreta que se elige (USB, externa, móvil, Wi-Fi) pasa a ser la principal:
  // así también la usan los efectos de cámara, Interactivo, sensores y tracking.
  const onChange = (id) => { if (id && !mainCamera()) { setMainCamera(id); toast("⭐ También es la cámara principal: la usan todas las funciones de cámara"); } onChange0(id); };
  const mainOpt = (list = []) => { const m = mainCamera(), c = list.find(x => x.id === m); return h("option", { value: "" }, m ? `⭐ Cámara principal${c ? ": " + cameraName(c) : ""}` : "Predeterminada del equipo"); };
  const sel = h("select", { class: "sel", "aria-label": "Cámara" }, mainOpt());
  sel.value = value;
  sel.addEventListener("change", () => onChange(sel.value));
  const fill = () => listCameras().then((list) => {
    sel.replaceChildren(mainOpt(list));
    list.forEach((c) => sel.append(h("option", { value: c.id }, (c.kind === "ip" ? "📡 " : c.kind === "phone" ? "📱 " : "📷 ") + cameraName(c))));
    if (value && !list.some(c => c.id === value)) sel.append(h("option", { value }, "Cámara no conectada"));
    sel.value = value;
  });
  fill();
  // Trasera / frontal solo tiene sentido en el móvil o la tablet.
  const touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  return h("div", { class: "campick" },
    h("div", { class: "lbl" }, "Cámara: USB, externa, capturadora HDMI, el móvil o Wi-Fi / IP"), sel,
    row(btn({ label: "🔄 Buscar cámaras", kind: "wide", title: "Enchufa la cámara USB y pulsa aquí", onClick: async () => { const ok = await revealCameras(); await fill(); toast(ok ? "Lista de cámaras actualizada" : "Permite el acceso a la cámara para ver sus nombres", ok ? "" : "err"); } }),
      btn({ label: "＋ Conectar cámara", kind: "wide primary", title: "USB, el móvil por Wi-Fi o cable, o una cámara Wi-Fi / IP", onClick: () => openCameraConnect(app, { current: value, onPick: (id) => { onChange(id); app.renderPanel(); } }) })),
    value && value !== mainCamera() ? btn({ label: "⭐ Usar esta cámara para todo (principal)", kind: "block", title: "Contenido → Cámara, efectos de cámara, Interactivo, sensores y tracking usarán esta cámara", onClick: () => { setMainCamera(value); toast("⭐ Cámara principal cambiada"); app.renderPanel(); } }) : null,
    !value && !mainCamera() && touch ? segmented({ options: [["environment", "Trasera"], ["user", "Frontal"]], value: cameraFacing(), small: true, onChange: (v) => { setCameraFacing(v); app.renderPanel(); } }) : null);
}

/** Miniatura de un contenido (para las cubiertas A / B del mezclador). */
export function sourceThumb(app, src, fx) {
  if (src.type === "gen") {
    const key = `k:${src.gen}:${src.color}:${src.color2}:${src.speed}:${src.scale}:${fx ? JSON.stringify(fx) : ""}`;
    return { img: () => animThumb({ id: key, gen: src.gen, color: src.color, color2: src.color2, speed: src.speed, scale: src.scale, fx }), label: GENERATORS.find(g => g.id === src.gen)?.name || "Animación" };
  }
  if (src.type === "media") {
    const m = app.S.project.media.find(x => x.id === src.mediaId);
    return { img: m?.thumb || "", label: m?.name || "Video / foto" };
  }
  if (src.type === "net") return { img: "", label: "Red: " + ((app.S.project.networks || []).find(n => n.id === src.netId)?.name || "—") };
  const names = { model3d: "Objeto 3D: " + (src.model?.name || ""), text: "Texto: " + (src.text || "").slice(0, 16), camera: "Cámara en vivo", body: "Interactivo (cámara)", drawing: "Dibujo", color: "Color", none: "Solo borde" };
  return { img: "", label: names[src.type] || src.type };
}

/** Elegir lo «siguiente» para una pantalla: animaciones, videos/fotos o cámara. */
function pickNext(app, id) {
  const A = app.actions;
  const done = (next) => { A.setNext(id, next); closeDialog(); };
  animUI.q = "";
  const media = app.S.project.media;
  const content = h("div", {},
    media.length ? section("Tus videos, fotos y GIF",
      tiles(media.map(m => ({ id: m.id, label: m.name, img: m.thumb })), { cols: 4, onPick: (mid) => done({ source: { type: "media", mediaId: mid }, fit: "cover" }) })) : null,
    section("En vivo",
      tiles([{ id: "camera", label: "Cámara", ic: "camera" }, { id: "body", label: "Interactivo", ic: "body" }], { cols: 4, onPick: (t) => done({ source: { type: t } }) }),
      btn({ label: "Buscar GIF animado en internet", ic: "gif", kind: "block", onClick: () => { closeDialog(); A.searchGifs({ surfaceId: id, mode: "next" }); } })),
    animCatalog(app, (a) => done({ source: { type: "gen", gen: a.gen, color: a.color, color2: a.color2, speed: a.speed, scale: a.scale }, fx: a.fx || null })));
  dialog({ title: "Siguiente para «" + (app.S.project.surfaces.find(x => x.id === id)?.name || "") + "»", content, wide: true, buttons: [] });
}

const screenOpts = (P) => [[0, "Todas"], ...screenNums(P).map(n => [n, "P" + n])];

const live = {
  title: () => "En vivo",
  render(app) {
    const A = app.actions, S = app.S, P = S.project;
    const wrap = h("div", {});
    if (!P.surfaces.length) return needSelection(app, "Añade superficies (una por pantalla o zona) y aquí podrás poner una animación distinta en cada una y mezclarlas en vivo.");
    // Tres formas de tocar en directo, cada una en su pestaña (antes competían en la misma lista):
    // mezcla A/B por superficie, la mesa de clips (como Resolume) y el VJ automático; y lo demás aparte.
    const sub = LIVE_SUBS.some(x => x[0] === S.liveSub) ? S.liveSub : screensInUse(app) >= 2 ? "screens" : "mix";
    wrap.append(h("div", { class: "livesubs" }, segmented({ options: LIVE_SUBS, value: sub, onChange: (v) => { S.liveSub = v; app.renderPanel(); } })));
    if (sub === "screens") { wrap.append(screensBoard(app)); return wrap; }
    if (sub === "clips") { wrap.append(hint("Lanza clips como en Resolume: cada fila es una superficie, cada columna una escena de clips."), deckSection(app)); return wrap; }
    if (sub === "vj") { wrap.append(hint("El VJ automático mezcla solo al ritmo de la música con «Mi set»."), vjSection(app)); return wrap; }
    if (sub === "more") { liveMore(app, wrap); return wrap; }
    wrap.append(myPanelSection(app));
    wrap.append(section("Todas las pantallas",
      hint("Cada superficie tiene AHORA (lo que se ve) y SIGUIENTE (lo que preparas). Pulsa GO para fundir, o mueve el fader a mano."),
      h("div", { class: "lbl" }, "Duración del fundido"),
      segmented({ options: [[0, "Corte"], [0.5, "½ s"], [1, "1 s"], [2, "2 s"], [4, "4 s"], [8, "8 s"]], value: S.liveFade, small: true, onChange: (v) => { S.liveFade = v; } }),
      row(btn({ label: "GO todas", ic: "play", kind: "wide primary", onClick: () => A.goAll() }),
        btn({ label: "Todas al azar", ic: "shuffle", kind: "wide", onClick: () => A.randomAll() })),
      h("div", { class: "lbl" }, "Mezcla automática al ritmo (cambia sola cada N golpes)"),
      segmented({ options: [[0, "No"], [4, "4"], [8, "8"], [16, "16"], [32, "32"]], value: S.autoMix || 0, small: true, onChange: (v) => A.setAutoMix(v) }),
      P.surfaces.some(x => x.screen) ? h("div", {}, h("div", { class: "lbl" }, "Ver en el editor"),
        segmented({ options: screenOpts(P), value: S.viewScreen || 0, small: true, cols: Math.min(9, screenCount(P) + 1), onChange: (v) => A.setViewScreen(v) })) : null));
    liveCards(app, wrap);
    return wrap;
  },
};
const LIVE_SUBS = [["screens", "🖥 Por pantalla"], ["mix", "🎚 Mezcla A/B"], ["clips", "🎛 Mesa de clips"], ["vj", "🤖 VJ automático"], ["more", "⚙ Pantallas y más"]];

/** «Pantallas y más»: encender/apagar salidas, tiempos, mandos y sensores. */
function liveMore(app, wrap) {
    const A = app.actions, S = app.S, P = S.project;
    // Pantallas de salida: encender / apagar, brillo, estrobo y efecto de cada una.
    const scr = h("div", { class: "screens" });
    for (const n of screenNums(P)) {
      const c = P.settings.screens[n];
      const used = P.surfaces.filter(x => (x.screen || 0) === n).length;
      scr.append(h("div", { class: `screencard ${c.on ? "" : "off"}` },
        h("div", { class: "livehead" },
          h("strong", {}, `Pantalla ${n}`),
          h("small", {}, used ? `${used} sup.` : "todas"),
          btn({ label: c.on ? "ON" : "OFF", kind: c.on ? "primary" : "danger", onClick: () => A.setScreenCfg(n, { on: !c.on }) })),
        slider({ label: "Brillo", min: 0, max: 1, value: c.master ?? 1, def: 1, fmt: pct, onInput: (v) => A.setScreenCfg(n, { master: v }, true), param: `screen/${n}/master` }),
        slider({ label: "Estrobo", min: 0, max: 12, step: 0.5, value: c.strobe || 0, def: 0, fmt: (v) => v ? v + " Hz" : "No", onInput: (v) => A.setScreenCfg(n, { strobe: v }, true) }),
        (() => { const sel = h("select", { class: "sel" }, ...SCREEN_FX.map(([v, l]) => { const o = h("option", { value: v }, l); if (v === c.fx) o.selected = true; return o; }));
          sel.addEventListener("change", () => A.setScreenCfg(n, { fx: sel.value })); return sel; })(),
        window.LumaNative
          ? (n === 1 ? btn({ label: S.output === "native" ? "Proyectando por HDMI" : "Proyectar por HDMI", ic: "project", kind: "block", onClick: A.projectExternal }) : hint("En Android sale una pantalla externa (P1); las demás se usan desde Windows o el navegador."))
          : btn({ label: "Abrir ventana", ic: "screen", kind: "block", onClick: () => A.openWindow(n) })));
    }
    wrap.append(fold("Pantallas: encender, apagar y efectos", false,
      hint(`Cada salida (P1 = proyector principal / HDMI del móvil; P2, P3… = otras ventanas, monitores o casillas del mosaico) se controla por separado. Hasta ${MAX_SCREENS} pantallas.`),
      row(btn({ label: "Encender todas", kind: "wide", onClick: () => A.allScreens(true) }), btn({ label: "Apagar todas", kind: "wide danger", onClick: () => A.allScreens(false) })),
      screenCountRow(app),
      scr));
    wrap.append(fold("⏱ Encender y apagar por tiempos", true,
      hint("Sincroniza pantallas y superficies o pon tú los tiempos: «a los 0:05 se enciende la Pantalla 2»."),
      timersSection(app)));
    const nCtl = P.settings.control.mappings.filter(m => ["key", "gamepad", "midi"].includes(m.src)).length;
    wrap.append(fold(`🎮 Mandos, teclado y MIDI${nCtl ? " · " + nCtl : ""}`, nCtl > 0 || (app.pads?.list() || []).length > 0,
      hint("Controla el show con un mando de Xbox o PlayStation, el teclado o un controlador MIDI. Puedes usar varios a la vez: cada uno hace lo suyo."),
      controllersSection(app)));

    // Sensores: una cámara vigila una zona; si alguien se mueve, cambia la proyección.
    const sens = P.settings.sensors;
    const sensBox = h("div", {});
    for (const r of sens) {
      const meter = h("div", { class: "meter" }, h("i", {}), h("b", {}));
      meter.dataset.sensor = r.id;
      meter.querySelector("b").style.left = Math.min(100, sensorThreshold(r) * 100) + "%";
      const targetSel = h("select", { class: "sel" }, h("option", { value: "all" }, "Todas las superficies"),
        ...P.surfaces.map(x => h("option", { value: x.id }, x.name)));
      targetSel.value = r.target || "all";
      targetSel.addEventListener("change", () => A.updateSensor(r.id, { target: targetSel.value }));
      sensBox.append(h("div", { class: "livecard" },
        h("div", { class: "livehead" }, h("strong", {}, "Sensor de movimiento"), btn({ ic: "trash", kind: "icon", title: "Quitar sensor", onClick: () => A.removeSensor(r.id) })),
        cameraPicker(app, r.camId || "", (v) => A.updateSensor(r.id, { camId: v })),
        h("div", { class: "lbl" }, "Zona que vigila"),
        segmented({ options: SENSOR_ZONES, value: r.zone || "all", small: true, onChange: (v) => A.updateSensor(r.id, { zone: v }) }),
        meter,
        slider({ label: "Sensibilidad", min: 0, max: 1, value: r.sens ?? 0.5, def: 0.5, fmt: pct, onInput: (v) => { A.updateSensor(r.id, { sens: v }, true); meter.querySelector("b").style.left = Math.min(100, sensorThreshold(r) * 100) + "%"; } }),
        h("div", { class: "lbl" }, "Cuando detecta movimiento"),
        segmented({ options: SENSOR_ACTIONS, value: r.action || "next", cols: 2, small: true, onChange: (v) => A.updateSensor(r.id, { action: v }) }),
        h("div", { class: "lbl" }, "En"), targetSel,
        slider({ label: "Espera entre disparos", min: 0.3, max: 10, step: 0.1, value: r.cooldown ?? 2, def: 2, fmt: (v) => v.toFixed(1) + " s", onInput: (v) => A.updateSensor(r.id, { cooldown: v }, true) })));
    }
    wrap.append(fold(`Sensores de cámara (interacción)${sens.length ? " · " + sens.length : ""}`, sens.length > 0,
      hint("Usa cualquier cámara como sensor: cuando alguien pasa o se mueve en la zona elegida, cambia la animación, hace un golpe de luz, cambia de escena o enciende/apaga. Puedes poner varias cámaras, cada una con su función."),
      sensBox,
      btn({ label: "Añadir sensor", ic: "plus", kind: "block", onClick: A.addSensor })));
}

/* ------------------------------------------------ Por pantalla (como Resolume) */
/**
 * Todo el show de un vistazo: una columna por pantalla (P1, P2… hasta 16) con sus superficies, y en
 * cada superficie botones directos para cambiar la animación, el video, la cámara, el efecto o la
 * forma, sin ir de pestaña en pestaña. Cada botón abre su selector encima y vuelve aquí.
 */
export function screensBoard(app) {
  const S = app.S, A = app.actions, P = S.project;
  const shared = P.surfaces.filter(x => !x.screen);
  const nums = screenNums(P);
  const board = h("div", { class: "sboard" });
  const column = (n) => {
    const mine = n ? P.surfaces.filter(x => x.screen === n) : shared;
    const c = n ? P.settings.screens[n] : null;
    const fxSel = c ? (() => { const sel = h("select", { class: "sel mini", title: "Efecto de color de toda la pantalla" }, ...SCREEN_FX.map(([v, l]) => { const o = h("option", { value: v }, l); if (v === c.fx) o.selected = true; return o; }));
      sel.addEventListener("change", () => A.setScreenCfg(n, { fx: sel.value })); return sel; })() : null;
    return h("div", { class: `scol ${c && !c.on ? "off" : ""} ${(S.viewScreen || 0) === n ? "on" : ""}`, "data-screen": n },
      h("div", { class: "scolhead" },
        h("button", { class: "scolname", title: n ? `Editar solo P${n} en el lienzo` : "Ver todas las pantallas juntas", onclick: () => A.setViewScreen(n) }, n ? "P" + n : "Todas"),
        h("small", {}, n ? (mine.length ? `${mine.length} sup.` : "vacía") : "salen en todas"),
        c ? btn({ label: c.on ? "ON" : "OFF", kind: c.on ? "primary" : "danger", title: c.on ? "Apagar esta pantalla" : "Encender esta pantalla", onClick: () => A.setScreenCfg(n, { on: !c.on }) }) : null),
      c ? h("div", { class: "scolscr" }, slider({ label: "Brillo", min: 0, max: 1, value: c.master ?? 1, def: 1, fmt: pct, onInput: (v) => A.setScreenCfg(n, { master: v }, true), param: `screen/${n}/master` }), fxSel) : null,
      ...mine.map(s => boardCard(app, s, nums)),
      n ? h("div", { class: "scoladd" },
        btn({ label: mine.length ? "＋ Superficie" : "＋ Poner contenido", kind: "wide", title: `Añade una superficie que sale solo en P${n}`, onClick: () => boardAdd(app, n, "rect") }),
        btn({ label: "🔷", kind: "icon", title: `Añadir una forma (círculo, estrella…) en P${n}`, onClick: () => boardShapeDialog(app, null, n) })) : null);
  };
  if (shared.length) board.append(column(0));
  for (const n of nums) board.append(column(n));
  if (nums.length < MAX_SCREENS) board.append(h("button", { class: "scol scolnew", title: `Añadir la pantalla P${nums.length + 1}`, onclick: () => { A.setScreenCount(nums.length + 1); app.renderPanel(); } }, h("strong", {}, "＋"), h("span", {}, `Añadir pantalla P${nums.length + 1}`)));
  return h("div", {},
    hint(`Cada columna es una pantalla de salida. Toca los botones de una superficie para cambiar su animación, video, cámara, efecto o forma ahí mismo. Hasta ${MAX_SCREENS} pantallas: con un solo HDMI usa el mosaico (Proyectar → 🧩).`),
    shared.length && nums.length > 1 ? hint("«Todas»: estas superficies salen en TODAS las pantallas a la vez. Usa «Sale por» para llevarlas a una sola.") : null,
    board);
}
/** Tarjeta de una superficie en el tablero: miniatura + Animación · Video · Cámara · Efecto · Forma. */
function boardCard(app, s, nums) {
  const S = app.S, A = app.actions;
  const look = S.project.scenes.find(x => x.id === S.project.sceneId)?.looks[s.id];
  if (!look) return null;
  const t = sourceThumb(app, look.source, look.fx);
  const th = h("button", { class: "sthumb", title: "Seleccionar en el lienzo", onclick: () => app.select(s.id) });
  const lazy = typeof t.img === "function";
  th.innerHTML = (lazy ? `<img alt="">` : t.img ? `<img src="${t.img}" alt="">` : "") + "<span></span>";
  th.querySelector("span").textContent = t.label;
  if (lazy) lazyThumb(th.firstChild, t.img, th);
  const fxOn = Object.entries(look.fx || {}).some(([k, v]) => { const d = DEFAULT_FX()[k]; return d !== undefined && v !== d; });
  const go = (fn) => () => { app.select(s.id); fn(); };
  const where = h("select", { class: "sel mini", title: "Por qué pantalla sale" }, h("option", { value: 0 }, "Sale por: todas"), ...nums.map(n => h("option", { value: n }, "Sale por: P" + n)));
  where.value = String(s.screen || 0);
  where.addEventListener("change", () => { A.setScreen(s.id, +where.value); app.renderPanel(); });
  return h("div", { class: `scard ${S.sel === s.id ? "on" : ""} ${look.hidden ? "black" : ""}`, "data-surface": s.id },
    h("div", { class: "scardhead" }, h("strong", { title: s.name }, s.name),
      btn({ ic: look.hidden ? "eyeoff" : "eye", kind: "icon", title: look.hidden ? "Mostrar" : "Negro (ocultar)", onClick: () => A.toggleSurfaceBlack(s.id) })),
    th,
    h("div", { class: "sacts" },
      h("button", { title: "Cambiar la animación", onclick: go(() => boardAnimDialog(app, s)) }, "🎞", h("span", {}, "Animación")),
      h("button", { title: "Poner un video, foto o GIF", onclick: go(() => boardMediaDialog(app, s)) }, "🎬", h("span", {}, "Video")),
      h("button", { title: "Poner una cámara (USB, externa, móvil o Wi-Fi)", onclick: go(() => boardCameraDialog(app, s)) }, "📷", h("span", {}, "Cámara")),
      h("button", { class: fxOn ? "on" : "", title: "Elegir un efecto", onclick: go(() => boardFxDialog(app, s)) }, "✨", h("span", {}, "Efecto")),
      h("button", { title: "Cambiar la forma (círculo, estrella…)", onclick: go(() => boardShapeDialog(app, s)) }, "🔷", h("span", {}, "Forma"))),
    where);
}
/** Añade una superficie (o una forma) que sale solo por la pantalla n. */
function boardAdd(app, n, kind) {
  const A = app.actions, P = app.S.project;
  if (!P.surfaces.some(x => !x.hidden && x.screen === n)) A.editScreen(n);
  else { A.setViewScreen(n); A.addShape(kind, { big: true }); }
  app.renderPanel();
}
const boardDone = (app) => { closeDialog(); app.renderPanel(); };
function boardAnimDialog(app, s) {
  dialog({ title: `🎞 Animación para «${s.name}»`, wide: true, buttons: [{ label: "Cerrar", value: null }],
    content: animCatalog(app, (a) => { applyAnim(app, a); boardDone(app); }) });
}
function boardMediaDialog(app, s) {
  const A = app.actions, media = app.S.project.media, cur = app.lookSel()?.source;
  dialog({ title: `🎬 Video, foto o GIF para «${s.name}»`, wide: true, buttons: [{ label: "Cerrar", value: null }],
    content: h("div", {},
      btn({ label: "📂 Importar video, foto o GIF del equipo", kind: "block primary", onClick: async () => { closeDialog(); await A.importMedia("auto"); app.renderPanel(); } }),
      media.length ? tiles(media.map(m => ({ id: m.id, label: m.name, img: m.thumb })), { value: cur?.type === "media" ? cur.mediaId : null, cols: 4,
        onPick: (mid) => { A.setSource({ type: "media", mediaId: mid }); boardDone(app); } }) : hint("Aún no hay videos ni fotos en el proyecto: impórtalos con el botón de arriba."),
      btn({ label: "Buscar GIF animado en internet", ic: "gif", kind: "block", onClick: () => { closeDialog(); A.searchGifs?.({ surfaceId: s.id, mode: "now" }); } })) });
}
function boardCameraDialog(app, s) {
  const A = app.actions, cur = app.lookSel()?.source;
  const value = cur?.type === "camera" || cur?.type === "body" ? cur.camId || "" : "";
  dialog({ title: `📷 Cámara para «${s.name}»`, buttons: [{ label: "Cerrar", value: null }],
    content: h("div", {},
      cameraPicker(app, value, (id) => A.setSource({ type: cur?.type === "body" ? "body" : "camera", camId: id || "" })),
      row(btn({ label: "📷 Ver la cámara aquí", kind: "wide primary", onClick: () => { A.setSource({ type: "camera", camId: app.lookSel()?.source?.camId || value }); boardDone(app); } }),
        btn({ label: "🙋 Interactivo", kind: "wide", title: "La cámara reacciona a las personas (siluetas, partículas…)", onClick: () => { A.setSource({ type: "body", camId: app.lookSel()?.source?.camId || value }); boardDone(app); } }))) });
}
function boardFxDialog(app, s) {
  const look = app.lookSel();
  const list = h("div", { class: "chips fxlib" });
  const cats = h("div", { class: "chips" });
  let cat = FEATURED_TAB;
  const fill = () => {
    const items = cat === FEATURED_TAB ? featuredFx(FX_LIBRARY) : FX_LIBRARY.filter(e => e.cat === cat);
    list.replaceChildren(...items.map(e => h("button", { class: "chip", title: e.cat, onclick: () => { app.edit(() => { look.fx = { ...DEFAULT_FX(), ...e.fx }; }); toast(e.name); boardDone(app); } }, e.name)));
  };
  for (const c of [FEATURED_TAB, ...FX_CATEGORIES]) {
    const b = h("button", { class: `chip ${c === cat ? "on" : ""}`, onclick: () => { cat = c; cats.querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x === b)); fill(); } }, fxCatLabel(c));
    cats.append(b);
  }
  fill();
  dialog({ title: `✨ Efecto para «${s.name}»`, wide: true, buttons: [{ label: "Cerrar", value: null }],
    content: h("div", {}, cats, list,
      row(btn({ label: "Quitar efectos", kind: "wide danger", onClick: () => { app.edit(() => { look.fx = DEFAULT_FX(); }); boardDone(app); } }),
        btn({ label: "Más ajustes de efectos…", kind: "wide", onClick: () => { closeDialog(); app.openTab("fx"); } }))) });
}
function boardShapeDialog(app, s, n = 0) {
  const A = app.actions;
  dialog({ title: s ? `🔷 Forma para «${s.name}»` : `🔷 Añadir una forma en P${n}`, wide: true, buttons: [{ label: "Cerrar", value: null }],
    content: h("div", {},
      hint(s ? "El contenido (animación, video, foto…) se recorta con la forma, en el mismo sitio y tamaño." : `La forma sale solo en P${n}. Después elige su animación.`),
      tiles(shapeTileList(), { value: s ? currentShape(s) : null, cols: 5, onPick: (k) => {
        if (s) A.setShape(k, s.id); else { app.actions.setViewScreen(n); A.addShape(k, { big: true }); }
        boardDone(app);
      } })) });
}

/** Tarjetas AHORA / SIGUIENTE de cada superficie con su fader A ⟷ B. */
function liveCards(app, wrap) {
    const A = app.actions, S = app.S, P = S.project;
    for (const s of P.surfaces) {
      const look = app.S.project.scenes.find(x => x.id === P.sceneId).looks[s.id];
      if (!look) continue;
      const a = sourceThumb(app, look.source, look.fx);
      const slot = (cls, tag, t, onClick) => {
        const el = h("button", { class: `slot ${cls}`, onclick: onClick });
        const lazy = typeof t.img === "function";
        el.innerHTML = (lazy ? `<img alt="">` : t.img ? `<img src="${t.img}" alt="">` : "") + `<b>${tag}</b><span></span>`;
        el.querySelector("span").textContent = t.label;
        if (lazy) lazyThumb(el.firstChild, t.img, el);   // la miniatura se crea al verse, sin frenar la pestaña
        return el;
      };
      const b = look.next ? sourceThumb(app, look.next.source, look.next.fx) : { img: "", label: "+ Elegir" };
      const card = h("div", { class: `livecard ${S.sel === s.id ? "on" : ""} ${look.hidden ? "black" : ""}` },
        h("div", { class: "livehead" },
          h("strong", { onclick: () => app.select(s.id) }, s.name),
          btn({ ic: look.hidden ? "eyeoff" : "eye", kind: "icon", title: look.hidden ? "Mostrar" : "Negro (ocultar)", onClick: () => A.toggleSurfaceBlack(s.id) })),
        h("div", { class: "deck" },
          slot("a", "AHORA", a, () => { app.select(s.id); app.openTab("content"); }),
          slot("b", "SIGUIENTE", b, () => pickNext(app, s.id))),
        look.next ? slider({ label: "A ⟷ B", min: 0, max: 1, step: 0.01, value: look.mix || 0, def: 0, fmt: (v) => Math.round(v * 100) + "%", onInput: (v) => A.setMix(s.id, v), param: `surf/${s.id}/mix` }) : null,
        row(btn({ label: "GO", ic: "play", kind: "wide primary", disabled: !look.next, onClick: () => A.go(s.id) }),
          btn({ label: "Corte", kind: "wide", disabled: !look.next, onClick: () => A.go(s.id, 0) }),
          btn({ ic: "shuffle", kind: "icon", title: "Al azar", onClick: () => A.randomNext(s.id) }),
          btn({ ic: "wand", kind: "icon", title: "Elegir siguiente", onClick: () => pickNext(app, s.id) })),
        slider({ label: "Opacidad", min: 0, max: 1, value: look.opacity, def: 1, fmt: pct, onInput: (v) => app.edit(() => { look.opacity = v; }), param: `surf/${s.id}/opacity` }),
        h("div", { class: "lbl" }, "Sale por"),
        segmented({ options: screenOpts(P), value: s.screen || 0, small: true, cols: Math.min(9, screenCount(P) + 1), onChange: (v) => A.setScreen(s.id, v) }));
      wrap.append(card);
    }
}

/* ---------------------------------------------------------------- Contenido */
const SOURCE_TYPES = [
  { id: "media", label: "Video, foto o GIF", ic: "photo" },
  { id: "gen", label: "Animación", ic: "wand" },
  { id: "color", label: "Color", ic: "sun" },
  { id: "text", label: "Texto", ic: "text" },
  { id: "drawing", label: "Dibujo", ic: "pen" },
  { id: "camera", label: "Cámara", ic: "camera" },
  { id: "body", label: "Interactivo (cámara)", ic: "body" },
  { id: "net", label: "Red de nodos", ic: "layers" },
  { id: "none", label: "Solo borde", ic: "shape" },
];

/** Contenido «Red de nodos»: qué red y qué imagen (Salida u otro TOP) se proyecta. */
function netSourceSection(app, src) {
  const A = app.actions, nets = app.S.project.networks || [];
  const net = nets.find(n => n.id === src.netId);
  const tops = net ? net.nodes.filter(n => n.fam === "TOP") : [];
  const outs = tops.filter(n => n.type === "out");
  return section("Red de nodos",
    nets.length ? h("div", { class: "chips" }, ...nets.map(n => h("button", { class: `chip ${n.id === src.netId ? "on" : ""}`, onclick: () => {
      const o = n.nodes.find(x => x.fam === "TOP" && x.type === "out") || n.nodes.find(x => x.id === n.display);
      A.setSource({ netId: n.id, netNode: o?.id || "" });
    } }, n.name))) : hint("Aún no hay redes: ábrelas con el botón de abajo (hay ejemplos)."),
    net ? h("div", {}, h("small", {}, "Imagen que se proyecta:"), h("div", { class: "chips" }, ...(outs.length ? outs : tops).map(n => h("button", { class: `chip ${n.id === src.netNode ? "on" : ""}`, onclick: () => A.setSource({ netNode: n.id }) }, n.name)))) : null,
    net && !tops.length ? hint("Esta red aún no tiene ninguna imagen (TOP).") : null,
    btn({ label: "🔗 Abrir el editor de redes", kind: "block primary", onClick: () => app.openNetwork({ netId: src.netId }) }),
    hint("Una red es como un programa de TouchDesigner: imágenes (TOP), señales (CHOP), 3D (SOP, COMP, MAT)… La «Salida» (Out TOP) es lo que llega aquí."));
}

const FONTS = [
  ["Impact, 'Arial Black', sans-serif", "Impacto"], ["system-ui, sans-serif", "Moderna"],
  ["Georgia, serif", "Clásica"], ["'Courier New', monospace", "Máquina"], ["'Comic Sans MS', 'Segoe Print', cursive", "Manuscrita"],
];

const content = {
  title: (app) => app.surf() ? `Contenido · ${app.surf().name}` : "Contenido",
  render(app) {
    const s = app.surf();
    // Sin superficie elegida: las animaciones (al tocar una se crea una superficie a pantalla completa).
    if (!s) return h("div", {}, screenPicker(app), anim.render(app));
    const A = app.actions, look = app.lookSel(), src = look.source;
    const projs = app.S.project.stage3d.projectors;
    const types = [...SOURCE_TYPES, ...(projs.length && !s.face3d ? [{ id: "projector3d", label: "Proyector 3D", ic: "cube" }] : [])];
    const wrap = h("div", {},
      screenPicker(app),
      s.face3d ? hint("Cara de un objeto 3D: su contenido se ve en la ventana 3D y en lo que proyecta cada proyector.") : null,
      (() => { const g = s.group && app.S.project.groups?.find(x => x.id === s.group); return g?.obj && !app.bigLayout?.() ? objColors(app, g) : null; })(),
      tiles(types.map(t => ({ ...t })), { value: src.type === "shader" ? (camBinding(src) ? (camBinding(src).kind === "media" ? "media" : "camera") : "gen") : src.type, cols: 4, onPick: (id) => {
        if (id === "media" && !app.S.project.media.length) return A.importMedia("selected");
        if (id === "projector3d") return A.setSource({ type: id, projectorId: src.projectorId || projs[0].id });
        if (id === "net") {
          // Red de nodos: la primera red con su salida; si no hay ninguna, se abre el editor.
          const net = (app.S.project.networks || [])[0];
          if (!net) { app.openNetwork(); return; }
          const out = net.nodes.find(n => n.fam === "TOP" && n.type === "out") || net.nodes.find(n => n.id === net.display);
          return A.setSource({ type: "net", netId: src.netId || net.id, netNode: src.netNode || out?.id || "" });
        }
        A.setSource({ type: id });
      } }));
    if (!s.face3d) wrap.append(shapePicker(app, { title: "🔷 Forma (círculo, corazón, estrella…)", open: false }));
    if (!s.face3d) wrap.append(stackSection(app));
    wrap.append(visualsSection(app));
    wrap.append(section("Estudio de shaders", hint("Visuales al ritmo de cada pista, tu propio código (o de Shadertoy), la IA que los escribe y un rack de efectos. «▶ Usar en la superficie» los pone aquí."),
      btn({ label: "Abrir el estudio", kind: "block primary", onClick: () => app.openStudio?.() })));
    if (src.type === "projector3d") {
      wrap.append(section("Proyector 3D", hint("Esta superficie muestra lo que ve el proyector virtual: colócala a pantalla completa en la salida de ese proyector."),
        h("div", { class: "chips" }, ...projs.map(p => h("button", { class: `chip ${src.projectorId === p.id ? "on" : ""}`, onclick: () => A.setSource({ projectorId: p.id }) }, p.name)))));
    }

    if (src.type === "media") {
      const grid = h("div", { class: "mediagrid" });
      for (const m of app.S.project.media) {
        const cell = mediaCell(m, { on: src.mediaId === m.id, onClick: () => A.setSource({ type: "media", mediaId: m.id }) });
        draggable(cell, () => ({ label: m.name, img: m.thumb || "", clip: { kind: "media", name: m.name, mediaId: m.id }, apply: (app) => app.actions.setSource({ type: "media", mediaId: m.id }) }));
        let pressT = 0;
        cell.addEventListener("pointerdown", () => { pressT = setTimeout(() => A.removeMedia(m.id), 700); });
        cell.addEventListener("pointerup", () => clearTimeout(pressT));
        cell.addEventListener("pointerleave", () => clearTimeout(pressT));
        grid.append(cell);
      }
      wrap.append(section("Biblioteca", grid,
        btn({ label: "Importar video, imagen o GIF", ic: "upload", kind: "block primary", onClick: () => A.importMedia("selected") }),
        canConvert() ? btn({ label: "Subir archivos pesados (se convierten solos)", ic: "upload", kind: "block", onClick: () => openMediaLibrary(app, { pick: true }) }) : null,
        hint(canConvert() ? "Mantén pulsado un archivo para quitarlo. Cualquier video (4K, MOV, ProRes, HEVC, AVI, MKV…) o imagen (TIFF, Photoshop, HEIC…): lo pesado entra al momento y se convierte en segundo plano."
          : "Mantén pulsado un archivo para quitarlo. Formatos: MP4, WebM, MOV, JPG, PNG, WebP, GIF animado.")));
      wrap.append(section("Video",
        app.S.project.media.find(m => m.id === src.mediaId)?.kind === "video" ? h("div", {},
          slider({ label: "Velocidad", min: 0.25, max: 2, step: 0.05, value: look.rate, def: 1, fmt: (v) => v.toFixed(2) + "×", onInput: (v) => app.edit(() => { look.rate = v; }), param: `surf/${s.id}/rate` }),
          slider({ label: "Volumen", min: 0, max: 1, value: look.volume, def: 0, fmt: pct, onInput: (v) => app.edit(() => { look.volume = v; }), param: `surf/${s.id}/volume` }),
          transportControls(app, look, src.mediaId),
          btn({ label: "Reiniciar videos", ic: "restart", kind: "block", onClick: A.restart })) : null));
      wrap.append(camFxSection(app));   // filtros de los plugins para esta foto o video
    }

    if (src.type === "net") wrap.append(netSourceSection(app, src));
    if (src.type === "ffgl") wrap.append(ffglControls(app, src));   // plugin FFGL de Resolume (Menú → Plugins)
    if (src.type === "shader") {
      wrap.append(shaderControls(app, src));
      // Efecto de cámara / filtro: se cambia por otro de su sitio; un shader normal, por otra animación.
      wrap.append(camBinding(src) ? (camFxSection(app) || hint("Este efecto necesita la cámara, un video o una foto.")) : animCatalog(app, (a) => applyAnim(app, a), { drag: true }));
    }
    if (src.type === "gen") {
      wrap.append(animCatalog(app, (a) => applyAnim(app, a), { drag: true }));
      wrap.append(fold(`Animaciones base (${GENERATORS.length})`, false,
        tiles(GENERATORS.map(g => ({ id: g.id, label: g.name, img: () => genThumb(g.id) })), { value: src.gen, cols: 4, onPick: (id) => A.setSource({ gen: id }), drag: (it) => ({ label: it.label, clip: { kind: "anim", name: it.label, gen: it.id }, apply: (app) => app.actions.setSource({ type: "gen", gen: it.id }) }) })));
      wrap.append(section("Colores",
        swatches({ label: "Color principal", value: src.color, onChange: (c) => app.edit(() => { src.color = c; }) }),
        swatches({ label: "Color secundario", value: src.color2, onChange: (c) => app.edit(() => { src.color2 = c; }) }),
        slider({ label: "Velocidad", min: 0, max: 4, step: 0.05, value: src.speed, def: 1, fmt: (v) => v.toFixed(2) + "×", onInput: (v) => app.edit(() => { src.speed = v; }) }),
        slider({ label: "Escala", min: 0.2, max: 4, step: 0.05, value: src.scale, def: 1, fmt: fix(2), onInput: (v) => app.edit(() => { src.scale = v; }) })));
    }

    if (src.type === "color") {
      wrap.append(section("Color", swatches({ value: src.color, onChange: (c) => app.edit(() => { src.color = c; }) })));
    }

    if (src.type === "text") {
      const ta = h("textarea", { class: "text-in", placeholder: "Escribe tu texto" });
      ta.value = src.text;
      ta.addEventListener("input", () => app.edit(() => { src.text = ta.value; }));
      const sel = h("select", { class: "sel" }, ...FONTS.map(([v, l]) => { const o = h("option", { value: v }, l); if (v === src.font) o.selected = true; return o; }));
      sel.addEventListener("change", () => app.edit(() => { src.font = sel.value; }));
      wrap.append(section("Texto", ta, sel,
        swatches({ label: "Color del texto", value: src.textColor, onChange: (c) => app.edit(() => { src.textColor = c; }) }),
        swatches({ label: "Fondo", value: src.textBg?.slice(0, 7) || "#000000", palette: ["#000000", "#ffffff", "#ff2d55", "#0a84ff", "#34c759", "#bf5af2"], onChange: (c) => app.edit(() => { src.textBg = c; }) }),
        btn({ label: "Sin fondo", kind: "block", onClick: () => app.edit(() => { src.textBg = "#00000000"; }) })));
      const anims = h("div", { class: "chips" });
      for (const [id, label] of TEXT_ANIMS) {
        const b = h("button", { class: `chip ${(src.textAnim || "none") === id ? "on" : ""}`, onclick: () => {
          app.edit(() => { src.textAnim = id; if (id !== "none" && look.fx.scrollX) look.fx.scrollX = 0; });
          anims.querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x === b));
        } }, label);
        anims.append(b);
      }
      wrap.append(section("Animar texto", anims,
        slider({ label: "Velocidad", min: 0.1, max: 4, step: 0.05, value: src.textSpeed ?? 1, def: 1, fmt: (v) => v.toFixed(2) + "×", onInput: (v) => app.edit(() => { src.textSpeed = v; }) }),
        swatches({ label: "Segundo color (karaoke, arcoíris)", value: src.textColor2 || "#ffcc00", onChange: (c) => app.edit(() => { src.textColor2 = c; }) }),
        slider({ label: "Brillo neón", min: 0, max: 1, value: src.textGlow ?? 0, def: 0, fmt: pct, onInput: (v) => app.edit(() => { src.textGlow = v; }) }),
        slider({ label: "Contorno", min: 0, max: 1, value: src.textOutline ?? 0, def: 0, fmt: pct, onInput: (v) => app.edit(() => { src.textOutline = v; }) }),
        swatches({ label: "Color del contorno", value: src.textOutlineColor || "#000000", palette: ["#000000", "#ffffff", "#ff2d55", "#0a84ff", "#34c759", "#ffcc00"], onChange: (c) => app.edit(() => { src.textOutlineColor = c; }) }),
        hint("«Pulso ♪» late con la música cuando el micrófono está activo.")));
    }

    if (src.type === "drawing") {
      wrap.append(section("Dibujo", hint(`${src.strokes?.length || 0} trazos.`), btn({ label: "Dibujar aquí", ic: "pen", kind: "primary block", onClick: () => app.openTab("draw") })));
    }
    if (src.type === "camera") {
      wrap.append(section("Cámara",
        hint("Proyecta en vivo lo que ve la cámara (permite el acceso cuando se pida). Abajo tienes los efectos de cámara de los plugins; en la pestaña Efectos, los rápidos (térmica, contorno neón, quitar el fondo verde…)."),
        cameraPicker(app, src.camId || "", (v) => app.actions.setSource({ camId: v }))));
      wrap.append(camFxSection(app));
    }
    if (src.type === "body") {
      const tracker = bodyTracker(src.camId || "default");
      const st = tracker.status;
      tracker.onStatus = () => { if (app.S.tab === "content") app.renderPanel(); };
      const stTxt = { off: "Esperando la cámara…", loading: "Cargando la IA de detección de personas…", ai: "IA activa: detecta la silueta de las personas.", motion: "Sin IA en este equipo: detecta lo que se mueve.", error: "No se pudo iniciar la detección." }[st] || "";
      wrap.append(section("Proyección interactiva (cámara o sensor)",
        hint("Apunta una cámara a la zona proyectada: las personas que estén delante hacen reaccionar la proyección. " + stTxt),
        btn({ label: "Alinear la cámara con la proyección", ic: "target", kind: "block", onClick: () => app.openTab("interactive") }),
        segmented({ options: BODY_MODES, value: src.bodyMode || "silueta", cols: 2, onChange: (v) => app.edit(() => { src.bodyMode = v; }) }),
        slider({ label: "Contorno de neón", min: 0, max: 1, value: src.bodyGlow ?? 0, def: 0, fmt: pct, onInput: (v) => app.edit(() => { src.bodyGlow = v; }) }),
        slider({ label: "Estela de movimiento", min: 0, max: 1, value: src.bodyTrail ?? 0, def: 0, fmt: pct, onInput: (v) => app.edit(() => { src.bodyTrail = v; }) }),
        slider({ label: "Sensibilidad", min: 0, max: 1, value: src.bodySens ?? 0.5, def: 0.5, fmt: pct, onInput: (v) => app.edit(() => { src.bodySens = v; }) }),
        toggle({ label: "Espejo (como un espejo frente a la persona)", value: !!src.bodyMirror, onChange: (v) => app.edit(() => { src.bodyMirror = v; }) }),
        cameraPicker(app, src.camId || "", (v) => app.actions.setSource({ camId: v }))));
      if (src.bodyMode !== "persona") {
        wrap.append(section("Animación dentro del cuerpo",
          tiles(GENERATORS.map(g => ({ id: g.id, label: g.name, img: () => genThumb(g.id) })), { value: src.gen, cols: 4, onPick: (id) => A.setSource({ gen: id }), drag: (it) => ({ label: it.label, clip: { kind: "anim", name: it.label, gen: it.id }, apply: (app) => app.actions.setSource({ type: "gen", gen: it.id }) }) }),
          swatches({ label: "Color principal (contorno)", value: src.color, onChange: (c) => app.edit(() => { src.color = c; }) }),
          swatches({ label: "Color secundario", value: src.color2, onChange: (c) => app.edit(() => { src.color2 = c; }) }),
          slider({ label: "Velocidad", min: 0, max: 4, step: 0.05, value: src.speed, def: 1, fmt: (v) => v.toFixed(2) + "×", onInput: (v) => app.edit(() => { src.speed = v; }) })));
      }
    }
    if (src.type === "none") {
      wrap.append(section("Solo borde", hint("La superficie no muestra relleno: ve a Efectos → «Borde neón» para crear líneas de neón animadas sobre el contorno."),
        btn({ label: "Activar borde neón", ic: "fx", kind: "block", onClick: () => { app.edit(() => { Object.assign(look.fx, { border: 0.015, borderAnim: "chase", borderGlow: 0.8 }); }); app.openTab("fx"); } })));
    }

    if (src.type !== "none") wrap.append(rotateFitSection(app));
    wrap.append(section("Mezcla",
      slider({ label: "Opacidad", min: 0, max: 1, value: look.opacity, def: 1, fmt: pct, onInput: (v) => app.edit(() => { look.opacity = v; }), param: `surf/${s.id}/opacity` }),
      segmented({ options: BLEND_MODES, value: look.blend, small: true, onChange: (v) => app.edit(() => { look.blend = v; }) }),
      app.S.project.scenes.length > 1 ? btn({ label: "Usar este contenido en todas las escenas", kind: "block", onClick: A.applyToAllScenes }) : null));
    return wrap;
  },
};

/** Transporte del video (como en Resolume): modo, al tempo y tramo de entrada/salida. */
function transportControls(app, look, mediaId) {
  const p = look.play || (look.play = DEFAULT_PLAY());
  const set = (k) => (v) => { app.edit(() => { p[k] = v; if (p.in > p.out - 0.01) { if (k === "in") p.out = Math.min(1, p.in + 0.01); else p.in = Math.max(0, p.out - 0.01); } }); };
  const dur = app.S.project.media.find(m => m.id === mediaId)?.duration || 0;
  const tfmt = (v) => dur ? `${(v * dur).toFixed(1)} s` : Math.round(v * 100) + "%";
  return h("div", { class: "transport" },
    h("div", { class: "lbl" }, "Reproducción"),
    segmented({ options: PLAY_MODES, value: p.mode, small: true, onChange: (v) => { set("mode")(v); app.renderPanel(); } }),
    h("div", { class: "lbl" }, "Al tempo: el tramo dura (golpes)"),
    segmented({ options: SYNC_BEATS.map(([v, l]) => [String(v), l]), value: String(p.beats), small: true, onChange: (v) => { set("beats")(+v); app.renderPanel(); } }),
    slider({ label: "Entrada", min: 0, max: 1, step: 0.005, value: p.in, def: 0, fmt: tfmt, onInput: set("in") }),
    slider({ label: "Salida", min: 0, max: 1, step: 0.005, value: p.out, def: 1, fmt: tfmt, onInput: set("out") }),
    p.mode === "reverse" || p.mode === "pingpong" ? hint("Hacia atrás va fotograma a fotograma: más fluido con videos cortos o convertidos con «Subir archivos pesados».") : null,
    btn({ label: "⏮ Desde la entrada", kind: "block", onClick: () => app.actions.restartMedia(mediaId) }));
}

/* ---------------------------------------------------------------- Efectos */
const fxUI = { cat: FEATURED_TAB, q: "", combine: true };
/** Efectos favoritos (♥, como en Resolume): en este equipo. */
const FAV_TAB = "♥ Favoritos", FAV_KEY = "lumamap:fxFavs";
const fxFavs = (() => { try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]")); } catch { return new Set(); } })();
const saveFavs = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify([...fxFavs])); } catch {} };   // por defecto los efectos se SUMAN (varios a la vez)
/** ¿Este efecto de la biblioteca está puesto ahora? (todos sus valores coinciden) */
const fxIsOn = (f, e) => { const ks = Object.keys(e.fx || {}); return ks.length > 0 && ks.every(k => typeof e.fx[k] === "number" ? Math.abs((+f[k] || 0) - e.fx[k]) < 1e-6 : f[k] === e.fx[k]); };
/** Pone un efecto (sumado o en lugar de lo que había) o, si ya estaba, lo quita. */
export function toggleLibFx(look, e, combine = fxUI.combine) {
  if (!Object.keys(e.fx || {}).length) { look.fx = DEFAULT_FX(); return true; }   // «Limpio»: quita todo
  if (fxIsOn(look.fx || {}, e)) { const D = DEFAULT_FX(); look.fx = { ...look.fx }; for (const k of Object.keys(e.fx)) look.fx[k] = D[k]; return false; }
  look.fx = combine ? { ...look.fx, ...e.fx } : { ...DEFAULT_FX(), ...e.fx };
  return true;
}
const fold = (title, open, ...children) => {
  const d = h("details", { class: "fold" }, h("summary", {}, title), ...children);
  if (open) d.open = true;
  return d;
};

const fx = {
  title: (app) => app.surf() ? `Efectos · ${app.surf().name}` : "Efectos",
  render(app) {
    const s = app.surf();
    if (!s) return needSelection(app);
    const look = app.lookSel(), f = look.fx;
    const set = (k) => (v) => app.edit(() => { f[k] = v; });
    const sl = (k, fmt) => {
      const [label, min, max, step, def] = FX_RANGE[k];
      return slider({ label, min, max, step, value: f[k] ?? def, def, fmt, onInput: set(k), param: `surf/${s.id}/fx/${k}` });
    };

    // ---- Biblioteca ----
    const search = h("input", { type: "search", class: "text-in", placeholder: `Buscar entre ${FX_LIBRARY.length} efectos…`, value: fxUI.q });
    const cats = h("div", { class: "chips" });
    const grid = h("div", { class: "chips fxlib" });
    const renderGrid = () => {
      const q = fxUI.q.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      grid.innerHTML = "";
      const match = (e) => (e.name + " " + e.cat).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(q);
      const list = q ? FX_LIBRARY.filter(e => (fxUI.cat === "Todas" || fxUI.cat === FEATURED_TAB || e.cat === fxUI.cat || (fxUI.cat === FAV_TAB && fxFavs.has(e.name))) && match(e))
        : fxUI.cat === FEATURED_TAB ? featuredFx(FX_LIBRARY) : fxUI.cat === FAV_TAB ? FX_LIBRARY.filter(e => fxFavs.has(e.name)) : FX_LIBRARY.filter(e => fxUI.cat === "Todas" || e.cat === fxUI.cat);
      for (const e of list) {
        const on = fxIsOn(f, e);
        const chip = h("button", { class: `chip ${on ? "on" : ""}`, title: on ? "Puesto · toca para quitarlo" : e.cat, "aria-pressed": on ? "true" : "false", onclick: () => {
          // Con varias seleccionadas, el efecto va a todas (y si ya lo tenían, se quita de todas).
          const looks = (app.selIds?.() || [app.S.sel]).map(id => lookOf(app.scene(), id)).filter(Boolean);
          let added = true;
          app.edit(() => { added = !fxIsOn(look.fx || {}, e); for (const l of looks) { if (fxIsOn(l.fx || {}, e) !== !added) continue; toggleLibFx(l, e); } });
          app.renderPanel();
          const n = activeCount(app.lookSel());
          toast(added ? `${e.name} ✓${fxUI.combine && n > 1 ? ` · ${n} efectos a la vez` : ""}${looks.length > 1 ? ` · en ${looks.length} superficies` : ""}` : `${e.name} quitado`);
        } }, on ? "✓ " + e.name : e.name);
        const fav = fxFavs.has(e.name);
        const heart = h("button", { class: `fxfav ${fav ? "on" : ""}`, title: fav ? "Quitar de favoritos" : "Añadir a favoritos", "aria-label": (fav ? "Quitar de favoritos: " : "Favorito: ") + e.name, onclick: () => {
          if (fxFavs.has(e.name)) fxFavs.delete(e.name); else fxFavs.add(e.name);
          saveFavs(); app.renderPanel();
        } }, fav ? "♥" : "♡");
        draggable(chip, () => ({ label: e.name, fx: e.fx, apply: (app) => app.edit(() => { const l = app.lookSel(); if (l) l.fx = fxUI.combine ? { ...l.fx, ...e.fx } : { ...DEFAULT_FX(), ...e.fx }; }) }));
        grid.append(h("span", { class: "fxitem" }, chip, heart));
      }
      if (!list.length) grid.append(hint(fxUI.cat === FAV_TAB && !q ? "Aún no tienes favoritos: toca ♡ junto a un efecto." : "Ningún efecto con ese nombre."));
    };
    if (fxUI.cat === FAV_TAB && !fxFavs.size) fxUI.cat = FEATURED_TAB;
    for (const c of [...(fxFavs.size ? [FAV_TAB] : []), FEATURED_TAB, "Todas", ...FX_CATEGORIES]) {
      const n = c === "Todas" ? FX_LIBRARY.length : c === FEATURED_TAB ? featuredFx(FX_LIBRARY).length : c === FAV_TAB ? fxFavs.size : FX_LIBRARY.filter(e => e.cat === c).length;
      const b = h("button", { class: `chip ${fxUI.cat === c ? "on" : ""}`, onclick: () => {
        fxUI.cat = c; cats.querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x === b)); renderGrid();
      } }, `${fxCatLabel(c)} · ${n}`);
      cats.append(b);
    }
    search.addEventListener("input", () => { fxUI.q = search.value; renderGrid(); });
    renderGrid();

    // Comparador antes/después: la línea divide la superficie en original (izquierda) y con efectos.
    const cmp = app.S.compare?.id === s.id ? app.S.compare : null;
    const compareSec = h("div", { class: "fxcompare" },
      toggle({ label: "↔ Comparar antes / después", hint: "Una línea en la vista: a la izquierda sin efectos, a la derecha con ellos. No sale en la proyección.", value: !!cmp,
        onChange: (v) => { app.S.compare = v ? { id: s.id, x: 0.5 } : null; app.renderPanel(); } }),
      cmp ? slider({ label: "Línea", min: 0, max: 1, step: 0.01, value: cmp.x, def: 0.5, fmt: (v) => Math.round(v * 100) + "%", onInput: (v) => { cmp.x = v; } }) : null);

    return h("div", {},
      activeFxBar(app, look),
      section(`Biblioteca de efectos (${FX_LIBRARY.length})`,
        (app.selIds?.().length || 0) > 1 ? h("div", { class: "groupnote" }, `✨ El efecto que elijas va a las ${app.selIds().length} superficies seleccionadas`) : null,
        search, cats,
        h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Al tocar un efecto")),
        segmented({ options: [["sumar", "➕ Sumar"], ["cambiar", "🔁 Cambiar"]], value: fxUI.combine ? "sumar" : "cambiar", small: true,
          onChange: (v) => { fxUI.combine = v === "sumar"; } }),
        hint("Arrastra un efecto a la franja de abajo: a una casilla con clip (se le suma), a una vacía (casilla de solo efecto: al lanzarla se suma a lo que suena) o al botón de una columna (a toda la columna). ♡ lo guarda en Favoritos."),
        hint(fxUI.combine ? "Los efectos se suman. Los que tienen ✓ están puestos: tócalos otra vez para quitarlos." : "Cada efecto quita los anteriores. Toca uno con ✓ para quitarlo."),
        grid),
      h("div", { class: "fxgroup" }, "Ajustar a mano"),
      fold("🎨 Color", true,
        sl("brightness", pct),
        sl("contrast", pct),
        sl("saturation", pct),
        sl("hue", (v) => Math.round(v * 360) + "°"),
        sl("hueCycle", (v) => v ? v.toFixed(2) : "No"),
        sl("gamma", fix(2)),
        toggle({ label: "Negativo", value: f.invert, onChange: set("invert") })),
      fold("🌈 Estilo de color (mapas, duotono, posterizar)", false,
        h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Mapa de color")),
        segmented({ options: COLORMAPS, value: f.colormap || "none", cols: 4, small: true, onChange: set("colormap") }),
        sl("sepia", pct),
        sl("duotone", pct),
        swatches({ label: "Duotono: sombras", value: f.duoA, palette: ["#000000", "#1a0033", "#120800", "#001a00", "#200000", "#000a2a", "#0f380f"], onChange: set("duoA") }),
        swatches({ label: "Duotono: luces", value: f.duoB, palette: ["#ffffff", "#00e5ff", "#ffd060", "#b6ff00", "#ff7a00", "#00ffd0", "#ff3cac"], onChange: set("duoB") }),
        sl("posterize", (v) => v < 2 ? "No" : v),
        sl("threshold", (v) => v ? pct(v) : "No")),
      fold("🔄 Movimiento (zoom, giro, desplazamiento)", false,
        sl("zoom", fix(2)),
        sl("rotate", (v) => v + "°"),
        sl("spin", fix(2)),
        sl("scrollX", fix(2)),
        sl("scrollY", fix(2)),
        sl("shake", fix(2))),
      fold("🌀 Distorsión (caleidoscopio, espejo, ondas, glitch)", false,
        sl("kaleido", (v) => v < 2 ? "No" : v + " lados"),
        segmented({ options: [["none", "Sin espejo"], ["h", "Espejo ↔"], ["v", "Espejo ↕"], ["quad", "Cuádruple"]], value: f.mirror, small: true, onChange: set("mirror") }),
        sl("tile", (v) => v < 2 ? "No" : v + "×" + v),
        sl("wave", pct),
        sl("twirl", fix(2)),
        sl("bulge", fix(2)),
        sl("ripple", fix(2)),
        toggle({ label: "Túnel polar", value: f.polar, onChange: set("polar") }),
        sl("pixelate", pct),
        sl("glitch", pct),
        sl("rgbShift", (v) => (v * 1000).toFixed(0)),
        sl("chroma", (v) => (v * 1000).toFixed(0))),
      fold("💡 Textura y luz (viñeta, líneas, CRT, ruido, desenfoque)", false,
        sl("vignette", pct),
        sl("scanlines", pct),
        sl("crt", pct),
        sl("halftone", pct),
        sl("noise", pct),
        sl("blur", pct)),
      fold("✨ Estilos (ASCII, Matrix, semitonos, dither, Game Boy, térmica…)", (f.style || "none") !== "none",
        hint("Convierten cualquier contenido (video, cámara, animación o interactivo) en arte: letras, puntos, píxeles…"),
        h("div", { class: "chips stylelib" }, ...STYLES.map(([id, name]) => { const b = h("button", { class: `chip ${(f.style || "none") === id ? "on" : ""}`, onclick: () => { app.edit(() => { look.fx.style = id; look.fx.styleColor = ""; }); app.renderPanel(); } }, name);
          draggable(b, () => ({ label: name, apply: (app) => app.edit(() => { const l = app.lookSel(); if (l) { l.fx.style = id; l.fx.styleColor = ""; } }) })); return b; })),
        (f.style || "none") !== "none" ? h("div", {},
          sl("styleSize", (v) => v < 0.34 ? "Pequeño" : v < 0.67 ? "Medio" : "Grande"),
          h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Resolución del estilo")),
          segmented({ options: [["1", "Normal"], ["2", "HD ×2"], ["4", "4K ×4"]], value: String(f.styleDetail || 1), small: true, onChange: (v) => app.edit(() => { f.styleDetail = +v; }) }),
          hint("HD y 4K ponen más letras, puntos y píxeles (más finos). Se nota sobre todo con la composición en 4K (Proyectar → «Calidad y resolución»)."),
          sl("styleGlow", pct),
          swatches({ label: "Color (Matrix, números, dither)", value: f.styleColor || STYLES.find(x => x[0] === f.style)?.[2] || "#39ff6a", palette: ["#39ff6a", "#3dffb0", "#ffffff", "#ff4fd8", "#c6ff1a", "#ffb000", "#00e5ff", "#ff3b3b"], onChange: set("styleColor") })) : null),
      fold("✳️ Borde neón (líneas sobre el contorno)", f.border > 0,
        sl("border", (v) => v ? (v * 100).toFixed(1) : "No"),
        swatches({ value: f.borderColor, onChange: set("borderColor") }),
        sl("borderGlow", pct),
        segmented({ options: BORDER_ANIMS, value: f.borderAnim, small: true, onChange: set("borderAnim") })),
      fold("📼 Analógico y película (cine, VHS, tubo, datamosh)", ANALOG_KEYS.some(k => f[k] > 0),
        hint("Le dan al contenido el aspecto de un soporte real. Van antes que el resto de efectos, así que se combinan con todo. Prueba los de la biblioteca «Analógico y película»."),
        h("div", { class: "sl-head" }, h("span", { class: "lab" }, "🎞 Película")),
        sl("film", pct),
        f.film > 0 ? segmented({ options: FILM_STOCKS, value: f.filmStock || "natural", cols: 3, small: true, onChange: set("filmStock") }) : null,
        sl("grain", pct), sl("halation", pct), sl("dust", pct), sl("burn", pct),
        h("div", { class: "sl-head" }, h("span", { class: "lab" }, "📼 Cinta y señal")),
        sl("vhs", pct), sl("bend", pct),
        h("div", { class: "sl-head" }, h("span", { class: "lab" }, "📺 Pantalla")),
        sl("phosphor", pct),
        f.phosphor > 0 ? h("div", {},
          segmented({ options: PHOSPHOR_TYPES, value: f.phosphorType || "grille", cols: 3, small: true, onChange: set("phosphorType") }),
          sl("phosphorSize", (v) => v < 0.34 ? "Finos" : v < 0.67 ? "Medianos" : "Gordos")) : null,
        sl("lens", pct),
        h("div", { class: "sl-head" }, h("span", { class: "lab" }, "⏱ Tiempo")),
        sl("mosh", pct),
        sl("slit", pct),
        f.slit > 0 ? segmented({ options: SLIT_DIRS, value: f.slitDir || "down", cols: 3, small: true, onChange: set("slitDir") }) : null,
        sl("echo", pct), sl("stutter", pct),
        hint("Datamosh, slit-scan, ecos y congelados recuerdan los fotogramas anteriores: se ven mejor con video o cámara en movimiento.")),
      fold("📷 Cámara, video y recortes (espejo, bordes, croma)", look.source.type === "camera",
        hint("Funcionan sobre cámara, video, imagen, texto y dibujo."),
        row(toggle({ label: "Espejo selfie ↔", value: f.flipX, onChange: set("flipX") }), toggle({ label: "Voltear ↕", value: f.flipY, onChange: set("flipY") })),
        sl("edges", pct),
        sl("sharpen", pct),
        sl("emboss", pct),
        sl("chromaKey", (v) => v ? pct(v) : "No"),
        swatches({ label: "Color a quitar", value: f.keyColor, palette: ["#00ff00", "#0044ff", "#ffffff", "#000000", "#ff0000"], onChange: set("keyColor") }),
        sl("keySoft", pct),
        sl("lumaKey", (v) => v ? pct(v) : "No"),
        sl("lumaSoft", pct)),
      fold("⚡ Estroboscopio", f.strobe > 0,
        sl("strobe", (v) => v ? v + " Hz" : "No")),
      h("div", { class: "fxgroup" }, "Cámara y comparar"),
      camFxSection(app, { fold }),   // efectos de cámara / filtros de los plugins (si hay cámara, foto o video)
      compareSec,
      btn({ label: "Quitar todos los efectos", kind: "block", onClick: () => { app.edit(() => { look.fx = DEFAULT_FX(); }); app.renderPanel(); } }),
    );
  },
};

/** Cuántos efectos hay puestos (lo mismo que cuenta «Puesto ahora»). */
function activeCount(look) { return look ? activeFx(look).length : 0; }
function activeFx(look) {
  const D = DEFAULT_FX(), f = look.fx || {};
  const on = Object.keys(FX_RANGE).filter(k => f[k] !== undefined && Math.abs((+f[k] || 0) - (+D[k] || 0)) > 1e-6);
  const extra = [];
  if (f.style && f.style !== "none") extra.push(["style", "Estilo: " + (STYLES.find(x => x[0] === f.style)?.[1] || f.style)]);
  if (f.mirror && f.mirror !== "none") extra.push(["mirror", "Espejo"]);
  if (f.colormap && f.colormap !== "none") extra.push(["colormap", "Mapa de color"]);
  if (f.invert) extra.push(["invert", "Negativo"]);
  if (f.polar) extra.push(["polar", "Túnel polar"]);
  return [...on.map(k => [k, FX_RANGE[k][0]]), ...extra];
}
/**
 * «Puesto ahora»: los efectos activos de la superficie en una fila, cada uno con ✕ para quitarlo,
 * y «Quitar todos». Arriba del todo, para ver de un vistazo qué lleva sin abrir cada grupo.
 */
function activeFxBar(app, look) {
  const D = DEFAULT_FX();
  const chips = activeFx(look);
  if (!chips.length) return h("div", { class: "fxactive" }, h("span", { class: "lab" }, "Sin efectos"), hint("Toca un efecto de la biblioteca o ajusta uno a mano más abajo."));
  return h("div", { class: "fxactive" },
    h("span", { class: "lab" }, `Puesto ahora (${chips.length})`),
    h("div", { class: "chips" }, ...chips.map(([k, label]) => h("button", { class: "chip on", title: "Quitar este efecto", onclick: () => { app.edit(() => { look.fx[k] = D[k]; }); app.renderPanel(); } }, label, " ✕"))),
    btn({ label: "Quitar todos los efectos", kind: "block", onClick: () => { app.edit(() => { look.fx = DEFAULT_FX(); }); app.renderPanel(); } }));
}

/* ---------------------------------------------------------------- Forma */
const shape = {
  title: (app) => app.surf() ? `Forma · ${app.surf().name}` : "Forma",
  render(app) {
    const s = app.surf();
    if (!s) return needSelection(app);
    if (s.face3d) return h("div", {}, hint("Esta es la cara de un objeto 3D: su forma es la del objeto. Muévelo, gíralo o escálalo en el panel 3D."), btn({ label: "Ir al panel 3D", ic: "cube", kind: "block", onClick: () => app.openTab("3d") }));
    const A = app.actions, S = app.S;
    const wrap = h("div", {},
      row(btn({ label: s.name, ic: "pen", kind: "wide", title: "Renombrar", onClick: () => A.rename() })),
      shapePicker(app, { title: "🔷 Cambiar la forma", open: false }),
      sizeSection(app),
      frameSection(app),
      section("Ajuste",
        hint("Arrastra los puntos amarillos. Con dos dedos sobre la forma la escalas y giras. Usa la cruceta para mover el punto rojo píxel a píxel."),
        toggle({ label: "Unir esquinas que coinciden", hint: "Mueve juntas las caras de un cubo o fachada", value: S.linkCorners, onChange: (v) => { S.linkCorners = v; } }),
        row(btn({ ic: "flipH", label: "Espejo ↔", kind: "wide", onClick: () => A.flip("h") }), btn({ ic: "flipV", label: "Voltear ↕", kind: "wide", onClick: () => A.flip("v") })),
        row(s.type === "quad" ? btn({ ic: "straight", label: "Enderezar", kind: "wide", onClick: A.straighten }) : null, btn({ ic: "fit", label: "Pantalla completa", kind: "wide", onClick: A.fillFrame }))),
      section("Girar la superficie",
        hint("Arrastra el círculo azul que aparece encima de la superficie para girarla a cualquier ángulo, o usa los botones."),
        row(btn({ label: "−90°", kind: "wide", onClick: () => A.rotateBy(-90) }), btn({ label: "−15°", kind: "wide", onClick: () => A.rotateBy(-15) }), btn({ label: "−1°", kind: "wide", onClick: () => A.rotateBy(-1) })),
        row(btn({ label: "+1°", kind: "wide", onClick: () => A.rotateBy(1) }), btn({ label: "+15°", kind: "wide", onClick: () => A.rotateBy(15) }), btn({ label: "+90°", kind: "wide", onClick: () => A.rotateBy(90) }))),
    );
    if (s.type === "quad") {
      wrap.append(section("Malla de deformación",
        hint("Más puntos = puedes curvar la imagen sobre columnas, esquinas redondeadas o superficies irregulares."),
        stepper({ label: "Columnas", value: s.cols, min: 2, max: 10, onChange: (v) => A.setMesh(v, s.rows) }),
        stepper({ label: "Filas", value: s.rows, min: 2, max: 10, onChange: (v) => A.setMesh(s.cols, v) }),
        s.cols > 2 || s.rows > 2 ? btn({ label: "Volver a 4 esquinas", kind: "block", onClick: () => { A.setMesh(2, 2); app.renderPanel(); } }) : null));
    }
    const m = s.mask;
    wrap.append(section("Máscara (recortar zonas)",
      hint("Dibuja un contorno: solo se verá lo de dentro (o lo de fuera si la inviertes). Ideal para esquivar ventanas, puertas o muebles."),
      row(btn({ label: m.points.length ? "Editar máscara" : "Dibujar máscara", ic: "mask", kind: "wide primary", onClick: A.editMask }),
        m.points.length ? btn({ ic: "trash", kind: "icon", title: "Quitar máscara", onClick: A.clearMask }) : null),
      m.points.length >= 3 ? h("div", {},
        toggle({ label: "Máscara activa", value: m.enabled, onChange: (v) => app.edit(() => { m.enabled = v; }) }),
        toggle({ label: "Invertir (ocultar lo de dentro)", value: m.invert, onChange: (v) => app.edit(() => { m.invert = v; }) }),
        slider({ label: "Borde suave", min: 0.0005, max: 0.15, step: 0.0005, value: m.feather, def: 0.01, fmt: (v) => (v * 100).toFixed(1), onInput: (v) => app.edit(() => { m.feather = v; }) })) : null));
    wrap.append(section("Superficie",
      row(btn({ ic: "copy", label: "Duplicar", kind: "wide", onClick: A.duplicate }),
        btn({ ic: s.locked ? "lock" : "unlock", label: s.locked ? "Bloqueada" : "Bloquear", kind: `wide ${s.locked ? "on" : ""}`, onClick: () => A.toggleLock() }),
        btn({ ic: s.hidden ? "eyeoff" : "eye", label: s.hidden ? "Oculta" : "Ocultar", kind: `wide ${s.hidden ? "on" : ""}`, onClick: () => A.toggleHide() })),
      row(btn({ ic: "trash", label: "Eliminar superficie", kind: "wide danger", onClick: () => A.remove() }))));
    return wrap;
  },
};

/* ---------------------------------------------------------------- Capas */
const layers = {
  title: () => "Orden de las capas",
  render(app) {
    const S = app.S, A = app.actions, sc = app.scene();
    const list = h("div", { class: "list" });
    const arr = [...S.project.surfaces].reverse();
    if (!arr.length) return needSelection(app, "Aún no hay superficies.");
    for (const s of arr) {
      const look = sc.looks[s.id];
      const src = look?.source;
      const m = src?.type === "media" ? S.project.media.find(x => x.id === src.mediaId) : null;
      const sw = h("div", { class: "sw-mini", style: m?.thumb ? { backgroundImage: `url(${m.thumb})` } : { background: src?.type === "gen" || src?.type === "color" ? `linear-gradient(135deg, ${src.color}, ${src.color2})` : "#000" } });
      const kind = { media: m ? m.name : "Sin archivo", gen: "Animación", color: "Color", text: "Texto", drawing: `Dibujo · ${src?.strokes?.length || 0} trazos`, camera: "Cámara", none: "Solo borde" }[src?.type || "none"];
      list.append(h("div", { class: `item ${s.id === S.sel ? "on" : ""} ${s.hidden ? "dim" : ""}`, onclick: (e) => { if (e.target.closest("button")) return; app.select(s.id); app.renderPanel(); } },
        sw,
        h("div", { class: "name" }, s.name, h("small", {}, kind + (s.type === "quad" && (s.cols > 2 || s.rows > 2) ? ` · malla ${s.cols}×${s.rows}` : ""))),
        btn({ ic: s.hidden ? "eyeoff" : "eye", kind: "icon", title: "Mostrar / ocultar", onClick: () => A.toggleHide(s.id) }),
        btn({ ic: s.locked ? "lock" : "unlock", kind: "icon", title: "Bloquear", onClick: () => A.toggleLock(s.id) }),
        btn({ ic: "up", kind: "icon", title: "Subir", onClick: () => A.moveLayer(s.id, 1) }),
        btn({ ic: "down", kind: "icon", title: "Bajar", onClick: () => A.moveLayer(s.id, -1) })));
    }
    return h("div", {}, hint("La de arriba se dibuja encima de las demás."), list,
      btn({ label: "🔗 Ver como red de nodos", kind: "block", title: "La cadena de cada superficie: fuente → señales → efectos → forma → mezcla → salida (como TouchDesigner)", onClick: () => app.openNodes() }));
  },
};

/** «Número de pantallas: − N ＋» (de 1 a 16; no baja de las que ya usa alguna superficie o el mosaico). */
export function screenCountRow(app) {
  const A = app.actions, P = app.S.project, n = screenCount(P);
  return h("div", { class: "scrcount" },
    h("span", { class: "lab" }, "Número de pantallas"),
    btn({ label: "−", kind: "icon", title: "Una pantalla menos", disabled: n <= 1, onClick: () => A.setScreenCount(n - 1) }),
    h("strong", {}, String(n)),
    btn({ label: "＋", kind: "icon", title: "Una pantalla más", disabled: n >= MAX_SCREENS, onClick: () => A.setScreenCount(n + 1) }));
}

/** Cuántas pantallas tiene el proyecto: las del mosaico, o las P2, P3… que ya usa alguna superficie. */
function screensInUse(app) {
  const P = app.S.project, g = mosaicGrid(P.settings.output.mosaic);
  const used = Math.max(0, ...P.surfaces.map(x => x.screen || 0));
  return Math.max(g ? g.cols * g.rows : 0, used);
}
/**
 * «¿En qué pantalla?»: con el mosaico o con varias pantallas, elige cuál editas. Lo que pongas
 * después (video, foto, animación, texto…) va a la superficie de esa pantalla y sale solo por ella.
 */
export function screenPicker(app) {
  const S = app.S, A = app.actions, P = S.project, n = screensInUse(app);
  if (n < 2) return null;
  const cur = S.viewScreen || 0;
  const has = (k) => P.surfaces.some(x => !x.hidden && x.screen === k);
  const shared = P.surfaces.filter(x => !x.hidden && !x.screen);
  const opts = [[0, "Todas"], ...[...Array(n)].map((_, i) => [i + 1, "P" + (i + 1) + (has(i + 1) ? "" : " +")]),
    ...(n < MAX_SCREENS ? [[n + 1, "＋ Otra"]] : [])];
  return h("div", { class: "screenpick" },
    h("div", { class: "sl-head" }, h("span", { class: "lab" }, "¿En qué pantalla pones el contenido?")),
    segmented({ options: opts, value: cur, small: true, cols: Math.min(6, opts.length), onChange: (v) => A.editScreen(+v) }),
    cur ? hint(`Editando P${cur}: lo que elijas aquí (video, foto, GIF, animación, texto, cámara…) sale solo en P${cur}.${has(cur) ? "" : " Toca P" + cur + " para crearle su superficie."}`)
      : hint("Toca P1, P2… para poner algo distinto en cada pantalla. «Todas» muestra todo junto."),
    shared.length ? h("div", {},
      hint(`${shared.map(x => "«" + x.name + "»").join(", ")} ${shared.length > 1 ? "salen" : "sale"} en TODAS las pantallas a la vez.`),
      btn({ label: "Que salga solo en P1", kind: "block", onClick: () => A.moveAllToScreen(1) })) : null);
}

/**
 * «¿Por qué veo lo mismo en el proyector y en el monitor?»: la caja que copia (splitter) no puede
 * mandar imágenes distintas; aquí se explica con una prueba de 10 segundos y las salidas reales.
 */
function hdmiBoxGuide(app) {
  const A = app.actions;
  return fold("❓ ¿Veo la MISMA imagen en todas las pantallas? (prueba tu caja)", false,
    hint("Con un solo cable HDMI el ordenador manda UNA imagen. Lo que pasa después depende de la caja:"),
    h("ol", { class: "boxguide" },
      h("li", {}, h("b", {}, "Splitter / duplicador HDMI"), " (1 entrada → 2, 4 u 8 salidas, «HDMI splitter 1×2/1×4»): COPIA la misma imagen en todas. Es su función eléctrica: ningún programa puede mandar imágenes distintas a través de él."),
      h("li", {}, h("b", {}, "Controlador de videowall / multiviewer en modo videowall"), " (2×2, 1×4, 3×3…): corta la imagen grande en trozos, uno por salida. Con este sí: elige abajo el reparto igual al de la caja y cada pantalla recibe su casilla P1, P2…"),
      h("li", {}, h("b", {}, "Sin caja nueva"), ": conecta el proyector y el monitor a DOS salidas del ordenador (HDMI + DisplayPort, USB-C con vídeo, o un adaptador USB → HDMI). En Windows pulsa ", h("b", {}, "Windows + P → «Extender»"), " y abre una ventana por pantalla (Proyectar → Pantalla 2, 3…). Cada una lleva su contenido.")),
    h("div", { class: "lbl" }, "Prueba de 10 segundos para saber qué caja tienes"),
    hint("1) Elige «2 lado a lado» arriba. 2) Pulsa «Identificar pantallas». Si en cada pantalla ves UN solo número (P1 en una, P2 en la otra) tu caja reparte: ¡listo! Si en cada pantalla ves los DOS números juntos, tu caja es un splitter: copia, y necesitas una de las otras dos opciones."),
    btn({ label: "Identificar pantallas (P1, P2… unos segundos)", ic: "screen", kind: "block", onClick: () => A.identifyScreens() }));
}

/** «🧩 Mosaico»: P1…P16 en un solo cable HDMI, para un controlador de videowall o un adaptador multipantalla. */
function mosaicSection(app) {
  const S = app.S, A = app.actions, O = S.project.settings.output, g = mosaicGrid(O.mosaic);
  const n = g ? g.cols * g.rows : 0;
  return fold("🧩 Varias pantallas con un solo HDMI (mosaico)", !!g,
    hint("Un splitter HDMI (1 entrada → 2, 4 u 8 salidas) copia la MISMA imagen en todas: no puede mandar proyecciones distintas. Para eso, LumaMap divide su salida en mosaico y un «controlador de videowall» HDMI (2×2, 1×4, 3×3…) o un adaptador multipantalla (tipo TripleHead2Go) corta cada parte hacia su pantalla. Hasta 16 pantallas."),
    hdmiBoxGuide(app),
    h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Reparto de la salida (Pantalla 1)")),
    segmented({ options: MOSAIC_LAYOUTS, value: O.mosaic || "", cols: 2, small: true, onChange: (v) => {
      const was = !!mosaicGrid(O.mosaic);
      app.edit(() => { O.mosaic = v; });
      const ng = mosaicGrid(v);
      // Al encenderlo con todo en «Todas» (se vería lo mismo en cada pantalla): una superficie por pantalla.
      if (ng && !was && !S.project.surfaces.some(x => !x.hidden && x.screen)) {
        const made = A.splitScreens(ng.cols * ng.rows);
        A.setViewScreen(1);
        toast(`Listo: cada pantalla tiene su superficie${made.length ? " (" + made.join(", ") + ")" : ""}. Toca P1, P2… para poner un video, una foto o una animación distinta en cada una.`);
      }
      if (!ng && S.viewScreen) A.setViewScreen(0);
      app.renderPanel();
    } }),
    g ? hint(`La ventana de salida (o el HDMI del móvil) lleva P1…P${n} en ${g.cols}×${g.rows}, cada una en su recuadro, en orden de lectura.`) : null,
    g ? btn({ label: "🖥 Organizar por pantallas (una columna por pantalla)", kind: "block primary", onClick: () => app.openBoard() }) : null,
    g ? h("div", { class: "list" }, ...[...Array(n)].map((_, i) => {
      const k = i + 1, mine = S.project.surfaces.filter(x => !x.hidden && x.screen === k);
      return h("button", { class: `item ${S.viewScreen === k ? "on" : ""}`, onclick: () => { A.editScreen(k); app.openTab("content"); } },
        h("div", { class: "badge" }, "P" + k),
        h("div", { class: "name" }, mine.length ? mine.map(x => x.name).join(", ") : "Sin contenido todavía",
          h("small", {}, mine.length ? "Toca para cambiar su video, foto o animación" : "Toca para crear su superficie y elegir qué sale")));
    })) : null,
    g && S.project.surfaces.some(x => !x.hidden && !x.screen) ? h("div", {},
      hint(`${S.project.surfaces.filter(x => !x.hidden && !x.screen).map(x => "«" + x.name + "»").join(", ")} sale en todas las pantallas a la vez (por eso se ve lo mismo en cada una).`),
      btn({ label: "Una superficie por pantalla", ic: "screen", kind: "block primary", onClick: () => { const made = A.splitScreens(n); toast(made.length ? `Creadas: ${made.join(", ")}` : "Cada pantalla ya tiene su superficie"); app.renderPanel(); } })) : null,
    g ? btn({ label: "Identificar pantallas (P1, P2… unos segundos)", ic: "screen", kind: "block", onClick: () => A.identifyScreens() }) : null,
    g ? hint(`Configura el aparato en modo «${g.cols}×${g.rows}» / «videowall» y pon la composición a la resolución que acepta (p. ej. 1920×1080 para un 2×2 de 960×540 por pantalla, o 3840×1080 para 2 lado a lado). El brillo, el estrobo y el ON/OFF de cada pantalla se respetan; los efectos de color por pantalla no.`) : null,
    hint("Sin aparato extra: cada salida física del PC es una pantalla (puertos HDMI/DisplayPort de la tarjeta gráfica, un hub DisplayPort MST o adaptadores USB → HDMI): en Windows pon «Windows + P → Extender» y ábrelas con «Pantalla 2, 3…»."));
}

/** «📡 Salida por red»: la proyección en MJPEG para OBS, vMix, TouchDesigner o un navegador. */
function netOutSection(app) {
  const S = app.S, A = app.actions, cfg = A.netOutCfg(), on = !!S.netOut;
  const urls = h("div", { class: "netouturls" });
  if (on) A.netOutUrls().then(list => urls.replaceChildren(...list.map(u => h("code", { class: "copy", title: "Toca para copiar", onclick: () => { navigator.clipboard?.writeText(u); toast("Dirección copiada"); } }, u))));
  const stat = h("small", { class: "netoutstat" });
  if (on) { const t = setInterval(() => { if (!stat.isConnected || !S.netOut) return clearInterval(t); const st = S.netOut, secs = (performance.now() - st.t0) / 1000; stat.textContent = `${st.sent} fotogramas enviados · ${(st.bytes / 1048576 / Math.max(1, secs) * 8).toFixed(1)} Mbit/s`; }, 500); }
  const restart = (patch) => { if (S.netOut) A.netOut(true, patch); else { try { localStorage.setItem("lumamap:netout", JSON.stringify({ ...cfg, ...patch })); } catch {} } app.renderPanel(); };
  const d = fold("📡 Salida por red (OBS, vMix, TouchDesigner)", on || netOutOpen,
    hint("Manda lo que sale por el proyector a otros programas o equipos de la red, como video MJPEG. Funciona en la app de Windows/Mac y en el navegador abierto desde LumaMap."),
    toggle({ label: on ? "Enviando por la red" : "Enviar la proyección por la red", value: on, onChange: (v) => { A.netOut(v); app.renderPanel(); } }),
    h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Tamaño")),
    segmented({ options: [[540, "540p"], [720, "720p"], [1080, "1080p"]], value: cfg.height, small: true, onChange: (v) => restart({ height: +v }) }),
    h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Fotogramas por segundo")),
    segmented({ options: [[10, "10"], [15, "15"], [25, "25"], [30, "30"]], value: cfg.fps, small: true, onChange: (v) => restart({ fps: +v }) }),
    on ? h("div", {}, h("div", { class: "lbl" }, "Dirección (en este equipo o en otro de la misma red):"), urls, stat) : null,
    hint("OBS: Fuente → «Fuente multimedia» → quita «Archivo local» → pega la dirección. vMix: Añadir entrada → Stream. TouchDesigner: «Web Render TOP» con la dirección. Un navegador también la abre. Spout: más abajo (Windows). NDI y Syphon: EN DESARROLLO."));
  d.addEventListener("toggle", () => { netOutOpen = d.open; });   // sigue abierta al cambiar el tamaño o los fps
  return d;
}
let netOutOpen = false;

/** «🟢 Spout»: la proyección limpia, en la GPU, para OBS, TouchDesigner, Resolume… (app de Windows). */
function spoutSection(app) {
  const S = app.S, A = app.actions, cfg = A.spoutCfg(), on = !!S.spout;
  const body = h("div", {}, hint("Buscando Spout…"));
  const d = fold("🟢 Spout (OBS, TouchDesigner, Resolume)", on || spoutOpen, body);
  d.addEventListener("toggle", () => { spoutOpen = d.open; });
  const restart = (patch) => { if (S.spout) A.spout(true, patch).then(() => app.renderPanel()); else { try { localStorage.setItem("lumamap:spout", JSON.stringify({ ...cfg, ...patch })); } catch {} app.renderPanel(); } };
  A.spoutStatus().then((st) => {
    if (!body.isConnected && !d.isConnected) return;
    if (!st.available) { body.replaceChildren(hint("Spout manda la imagen limpia (sin la interfaz) a otros programas del mismo PC, en la tarjeta gráfica. " + st.why), hint("Mientras tanto, el video MJPEG de la sección de arriba funciona en Windows y Mac.")); return; }
    const name = h("input", { type: "text", class: "text-in", value: cfg.name, maxlength: 60, "aria-label": "Nombre del sender de Spout", onchange: (e) => restart({ name: e.target.value }) });
    const stat = h("small", { class: "netoutstat" });
    if (on) { const t = setInterval(() => { if (!stat.isConnected || !S.spout) return clearInterval(t); const x = S.spout, secs = (performance.now() - x.t0) / 1000; stat.textContent = `«${x.name}» · ${x.w}×${x.h} · ${(x.sent / Math.max(1, secs)).toFixed(0)} fps · ${x.adapter}`; }, 500); }
    body.replaceChildren(
      hint("Manda lo que sale por el proyector a otros programas de este PC por Spout: en la tarjeta gráfica, sin comprimir y sin la interfaz de LumaMap."),
      toggle({ label: on ? "Enviando por Spout" : "Enviar la proyección por Spout", value: on, onChange: (v) => { A.spout(v).then(() => app.renderPanel()); } }),
      h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Nombre (así aparece en el otro programa)")), name,
      h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Tamaño")),
      segmented({ options: [[720, "720p"], [1080, "1080p"], [1440, "1440p"], [2160, "4K"]], value: cfg.height, small: true, onChange: (v) => restart({ height: +v }) }),
      h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Fotogramas por segundo")),
      segmented({ options: [[30, "30"], [50, "50"], [60, "60"]], value: cfg.fps, small: true, onChange: (v) => restart({ fps: +v }) }),
      on ? stat : null,
      hint("OBS: instala el plugin «Spout2 Plugin for OBS» → Fuente → «Spout2 Capture» → elige el nombre. TouchDesigner: «Syphon Spout In TOP». Resolume: Fuentes → Spout. MadMapper, Millumin, Unity y Unreal también lo reciben. El Estudio de shaders tiene su propio botón Spout."));
  });
  return d;
}
let spoutOpen = false;

/* ---------------------------------------------------------------- Escenas */
const scenes = {
  title: () => "Escenas y show",
  render(app) {
    const S = app.S, A = app.actions, P = S.project;
    const list = h("div", { class: "list" });
    P.scenes.forEach((sc, i) => {
      const on = sc.id === P.sceneId;
      list.append(h("div", { class: `item ${on ? "on" : ""}`, onclick: (e) => { if (e.target.closest("button")) return; A.goScene(sc.id); } },
        h("div", { class: "badge" }, i + 1),
        h("div", { class: "name" }, sc.name, h("small", {}, (sc.duration ? `${sc.duration} s` : "manual") + " · " + ((TRANSITIONS.find(t => t[0] === (sc.transition || "fade")) || TRANSITIONS[0])[1]).toLowerCase())),
        btn({ ic: "pen", kind: "icon", title: "Renombrar", onClick: () => A.renameScene(sc.id) }),
        btn({ ic: "up", kind: "icon", title: "Antes", onClick: () => { const k = P.scenes.indexOf(sc); if (k > 0) { P.scenes.splice(k, 1); P.scenes.splice(k - 1, 0, sc); app.changed({ panel: true }); app.commit(); } } }),
        btn({ ic: "trash", kind: "icon", title: "Eliminar", onClick: () => A.removeScene(sc.id) })));
    });
    const cur = app.scene();
    return h("div", {},
      hint("Cada escena usa el mismo mapeo con distinto contenido: son las cues de tu show. Tócalas en directo, o deja que pasen solas con la línea de tiempo."),
      showTransport(app),
      list,
      btn({ label: "Nueva escena (copia de la actual)", ic: "plus", kind: "block", onClick: A.addScene }),
      timelineSection(app),
      section(`Escena actual · ${cur.name}`,
        slider({ label: "Duración en reproducción automática", min: 0, max: 120, step: 1, value: cur.duration, def: 0, fmt: (v) => v ? v + " s" : "manual", onInput: (v) => app.edit(() => { cur.duration = v; }) }),
        h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Transición al entrar en esta escena")),
        segmented({ options: TRANSITIONS, value: cur.transition || "fade", cols: 4, small: true, onChange: (v) => app.edit(() => { cur.transition = v; }) }),
        slider({ label: "Duración de la transición", min: 0, max: 8000, step: 50, value: cur.trMs ?? P.settings.transitionMs, def: P.settings.transitionMs, fmt: (v) => (v / 1000).toFixed(2) + " s", onInput: (v) => app.edit(() => { cur.trMs = v; }) })),
      section("Reproducción",
        toggle({ label: "Avanzar escenas automáticamente", hint: "Usa la duración de cada escena", value: P.settings.autoAdvance, onChange: (v) => app.edit(() => { P.settings.autoAdvance = v; S.sceneStart = S.clock; }) }),
        toggle({ label: "Volver a la primera al terminar", value: P.settings.loopScenes, onChange: (v) => app.edit(() => { P.settings.loopScenes = v; }) }),
        slider({ label: "Duración de transición por defecto", min: 0, max: 4000, step: 50, value: P.settings.transitionMs, def: 800, fmt: (v) => (v / 1000).toFixed(2) + " s", onInput: (v) => app.edit(() => { P.settings.transitionMs = v; }) })),
      fold("⏱ Timecode (interno, MTC, LTC, OSC)", P.settings.show.tcSource !== "internal", showTimecode(app)),
      fold("● Automatización grabada", false, showAutomation(app)),
      fold("🎭 Actuación y emergencia", false, showPerformance(app)),
    );
  },
};

/* ---------------------------------------------------------------- Audio */
const REACT_PARTS = [
  ["pulse", "Destello de luz"], ["zoom", "Golpe de zoom"], ["color", "Cambio de color"],
  ["motion", "Acelerar animación"], ["flash", "Parpadeo"],
];

const audio = {
  title: () => "Audio y ritmo",
  render(app) {
    const S = app.S, A = app.actions, au = app.audio(), R = S.project.settings.react;
    // Medidores en vivo
    const meters = h("div", {});
    const bars = {};
    for (const [k, label] of AUDIO_BANDS) {
      const b = h("b");
      bars[k] = b;
      meters.append(h("div", { class: "meter" }, label, h("div", {}, b)));
    }
    const beatBar = h("b"), inBar = h("b");
    meters.append(h("div", { class: "meter" }, "Golpe", h("div", {}, beatBar)));
    const bpmOut = h("output", { class: "bpm" }, "—");
    const bpmSrc = h("small", {});
    const lamp = h("span", { class: "beatlamp" });
    const loop = () => {
      if (!meters.isConnected) return;
      const L = S.levels;
      for (const k of Object.keys(bars)) bars[k].style.width = Math.round((L[k] || 0) * 100) + "%";
      beatBar.style.width = Math.round((L.beat || 0) * 100) + "%";
      inBar.style.width = au.active ? Math.min(100, Math.round(Math.sqrt(au.raw?.level || 0) * 160)) + "%" : "0%";
      lamp.style.opacity = 0.15 + (L.beat || 0) * 0.85;
      bpmOut.textContent = Math.round(L.bpm || au.bpm);
      bpmSrc.textContent = au.active ? (L.locked ? "✓ sincronizado con la música" : au.detected ? "detectado · ajustando el compás…" : "escuchando… pon música con golpes marcados") : "tempo manual (TAP o botones)";
      bpmSrc.style.color = L.locked ? "var(--ok)" : "";
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    const setR = (k) => (v) => app.edit(() => { R[k] = v; });

    const parts = h("div", { class: "chips" });
    for (const [k, label] of REACT_PARTS) {
      const b = h("button", { class: `chip ${R[k] ? "on" : ""}`, onclick: () => { app.edit(() => { R[k] = !R[k]; }); b.classList.toggle("on", R[k]); } }, label);
      parts.append(b);
    }
    const tap = h("button", { class: "tapbtn", onclick: () => { A.tap(); } }, "TAP");

    const wrap = h("div", {},
      section("Micrófono",
        btn({ label: au.active ? "Micrófono activo · apagar" : "Escuchar la música con el micrófono", ic: "mic", kind: `bigbtn ${au.active ? "on" : "primary"}`, onClick: A.toggleMic }),
        h("div", { class: "bpmrow" }, lamp, h("div", {}, h("div", {}, bpmOut, " BPM"), bpmSrc)),
        micPicker(app, au),
        h("div", { class: "meter" }, "Entrada", h("div", {}, inBar)),
        meters,
        slider({ label: "Sensibilidad", min: 0.3, max: 3, value: au.gain, def: 1, fmt: fix(1), onInput: (v) => au.setGain(v) }),
        hint("«Entrada» es lo que oye el micrófono. Si casi no se mueve, acerca el micrófono al altavoz, sube la sensibilidad o elige otra entrada (un micrófono USB, la interfaz de audio o «Mezcla estéreo» para que siga el sonido del propio ordenador). El ruido de la sala se descuenta solo: en silencio las animaciones se quedan tranquilas.")),
      section("Todo reacciona al ritmo",
        toggle({ label: "Modo ritmo", hint: "Todas las superficies cambian con cada golpe", value: R.enabled, onChange: (v) => { app.edit(() => { R.enabled = v; }); } }),
        slider({ label: "Intensidad", min: 0.2, max: 2, value: R.amount, def: 1, fmt: pct, onInput: setR("amount"), param: "global/reactAmount" }),
        h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Qué cambia en cada golpe")),
        parts,
        stepper({ label: "Cambiar de escena cada (golpes, 0 = no)", value: R.sceneBeats, min: 0, max: 64, onChange: setR("sceneBeats") }),
        S.project.scenes.length < 2 && R.sceneBeats ? hint("Crea al menos 2 escenas para que cambien al ritmo.") : null),
      section("Tempo",
        tap,
        h("div", { class: "row" },
          btn({ label: "½×", kind: "wide", title: "Mitad de tempo", onClick: () => A.scaleTempo(0.5) }),
          btn({ label: "−1", kind: "wide", onClick: () => A.setBpm(au.bpm - 1) }),
          btn({ label: "+1", kind: "wide", onClick: () => A.setBpm(au.bpm + 1) }),
          btn({ label: "2×", kind: "wide", title: "Doble de tempo", onClick: () => A.scaleTempo(2) }),
          btn({ label: "1", kind: "wide primary", title: "Marca el primer tiempo ahora", onClick: () => au.downbeat() })),
        hint("Sin micrófono: toca TAP 4 veces al ritmo. «1» marca el primer tiempo del compás. ½× y 2× corrigen si va al doble o a la mitad."),
        slider({ label: "Sincronía (adelanto de la imagen)", min: -150, max: 250, step: 5, value: au.offset, def: 60, fmt: (v) => v + " ms", onInput: (v) => au.setOffset(v) }),
        hint("Si los destellos llegan tarde respecto al sonido, sube este valor; si llegan antes, bájalo.")),
      tracksSection(app),
      signalsSection(app));

    const s = app.surf();
    if (s) {
      const look = app.lookSel(), a = look.audio;
      wrap.append(section(`Solo esta superficie · ${s.name}`,
        toggle({ label: "Reacción propia al audio", value: a.enabled, onChange: (v) => { app.edit(() => { a.enabled = v; }); } }),
        h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Escuchar")),
        segmented({ options: AUDIO_BANDS, value: a.band, small: true, onChange: (v) => app.edit(() => { a.band = v; }) }),
        h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Para mover")),
        segmented({ options: AUDIO_TARGETS, value: a.target, cols: 3, small: true, onChange: (v) => app.edit(() => { a.target = v; }) }),
        slider({ label: "Intensidad", min: 0, max: 2, value: a.amount, def: 1, fmt: pct, onInput: (v) => app.edit(() => { a.amount = v; }) }),
        btn({ label: "Aplicar a todas las superficies", kind: "block", onClick: () => {
          app.edit(() => { for (const o of S.project.surfaces) lookOf(app.scene(), o.id).audio = { ...a, enabled: true }; });
          toast("Todas las superficies reaccionan al audio");
        } })));
    }
    return wrap;
  },
};

/* ---------------------------------------------------------------- Proyección */
const output = {
  title: () => "Proyectar",
  render(app) {
    const S = app.S, A = app.actions;
    const isNative = !!window.LumaNative;
    const wrap = h("div", {});
    if (isNative) {
      const n = S.extDisplays;
      wrap.append(section("Proyector (HDMI / USB-C)",
        hint(n ? `Pantalla externa detectada${window.LumaNative.externalSize ? " · " + window.LumaNative.externalSize() : ""}.` : "Conecta el proyector con un adaptador USB-C → HDMI. Se detecta automáticamente."),
        btn({ label: S.output === "native" ? "Detener proyección" : "Proyectar en pantalla externa", ic: "project", kind: `bigbtn ${S.output === "native" ? "danger" : "primary"}`, disabled: !n && S.output !== "native", onClick: A.projectExternal })));
    } else {
      const desktop = /Electron/.test(navigator.userAgent);
      wrap.append(section(desktop ? "Proyector (segunda pantalla)" : "Otra pantalla",
        hint(desktop
          ? "Conecta el proyector como pantalla extendida (en Windows: tecla Win + P → Extender). La salida se abre sola a pantalla completa en el proyector."
          : "Abre la salida en una ventana, llévala al proyector (pantalla extendida) y pulsa «Pantalla completa»."),
        btn({ label: S.outWin && !S.outWin.closed ? "Ventana de salida abierta" : "Abrir ventana de salida", ic: "screen", kind: "bigbtn primary", onClick: () => A.openWindow(1) })));
      const used = new Set(S.project.surfaces.map(x => x.screen || 0));
      const more = screenNums(S.project).filter(n => n > 1);
      wrap.append(section("Varias pantallas (P2, P3… hasta 16)",
        hint(desktop
          ? "Cada superficie elige por qué pantalla sale (pestaña En vivo → «Sale por»). Con varios proyectores o TV conectados, cada pantalla se abre sola en el siguiente monitor libre."
          : "Cada superficie elige por qué pantalla sale (pestaña En vivo → «Sale por»). Abre una ventana por pantalla y llévala a su proyector."),
        h("div", { class: "scrwins" }, ...(more.length ? more : [2]).map(n => btn({ label: `Pantalla ${n}` + (used.has(n) ? " ●" : ""), ic: "screen", kind: "wide", onClick: () => A.openWindow(n) }))),
        screenCountRow(app)));
      if (desktop && window.LumaDesktop) {
        // Elegir en qué pantalla sale la imagen (proyector, TV, segundo monitor).
        const box = h("div", { class: "list" }, hint("Buscando pantallas…"));
        wrap.append(section("Pantalla de salida", box));
        window.LumaDesktop.displays().then((list) => {
          box.innerHTML = "";
          const pick = (id) => { window.LumaDesktop.setOutputDisplay(id); setTimeout(() => app.renderPanel(), 400); };
          box.append(h("button", { class: `item ${list.some(d => d.chosen) ? "" : "on"}`, onclick: () => pick(null) },
            h("div", { class: "badge", html: icon("wand") }), h("div", { class: "name" }, "Automática", h("small", {}, "La pantalla que no tiene el editor"))));
          for (const d of list) {
            box.append(h("button", { class: `item ${d.chosen ? "on" : ""}`, onclick: () => pick(d.id) },
              h("div", { class: "badge", html: icon("screen") }),
              h("div", { class: "name" }, `${d.label} · ${d.width}×${d.height}`,
                h("small", {}, [d.primary ? "principal" : "secundaria", d.isOutput ? "salida actual" : ""].filter(Boolean).join(" · ")))));
          }
          if (list.length < 2) box.append(hint("Solo hay una pantalla. Conecta el proyector y pon Windows en modo Extender (Win + P)."));
        });
      }
    }
    wrap.append(mosaicSection(app));
    wrap.append(section("Esta pantalla",
      hint("Para proyector en modo espejo, Chromecast o cable HDMI duplicando la pantalla. La interfaz se oculta; toca para ver los controles."),
      btn({ label: "Usar esta pantalla como proyector", ic: "fit", kind: "bigbtn", onClick: () => A.projectHere(true) })));
    wrap.append(section("En directo",
      toggle({ label: "Guías en el proyector", hint: "Muestra contornos y puntos en la pared para alinear", value: S.guides, onChange: (v) => { S.guides = v; }, param: "global/guides" }),
      slider({ label: "Brillo general", min: 0, max: 1, value: S.master, def: 1, fmt: pct, onInput: (v) => { S.master = v; }, param: "global/master" }),
      row(btn({ label: S.blackout ? "Apagón ACTIVO" : "Apagón", ic: "blackout", kind: `wide ${S.blackout ? "danger" : ""}`, onClick: A.blackout }),
        btn({ label: S.muted ? "Sonido apagado" : "Sonido", ic: S.muted ? "mute" : "volume", kind: "wide", onClick: () => { S.muted = !S.muted; app.renderPanel(); } }))));
    const chips = h("div", { class: "chips" });
    for (const [id, label] of PATTERNS) chips.append(h("button", { class: `chip ${S.pattern === id ? "on" : ""}`, onclick: () => A.setPattern(id) }, label));
    wrap.append(section("Patrón de prueba", hint("Para enfocar y encuadrar el proyector. Toca otra vez para quitarlo."), chips));

    // ---- Calidad y salida (composición, fps, render, color, orientación, bordes suaves) ----
    const P = S.project, O = P.settings.output, R = P.settings.record;
    const setO = (k) => (v) => app.edit(() => { O[k] = v; });
    const setSE = (k) => (v) => app.edit(() => { O.softEdge[k] = v; });
    wrap.append(fold("Calidad y resolución", true,
      btn({ label: `Composición: ${P.width}×${P.height}`, ic: "screen", kind: "block", onClick: A.setResolution }),
      hint("De VGA a 8K: Full HD, 2K, 4K UHD/DCI, verticales, ultrapanorámicas y varios proyectores, o un tamaño a medida."),
      h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Fotogramas por segundo")),
      segmented({ options: [[24, "24"], [25, "25"], [30, "30"], [50, "50"], [60, "60"], [120, "Máx."]], value: O.fps, small: true, onChange: setO("fps") }),
      h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Calidad de render")),
      segmented({ options: [[0.5, "Rápida ½"], [0.75, "Media"], [1, "Alta"], [1.5, "Ultra 1.5×"], [2, "Súper 2×"]], value: O.renderScale, small: true, onChange: setO("renderScale") }),
      hint("Ultra y Súper suavizan los bordes (supermuestreo); Rápida ayuda en equipos lentos."),
      h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Resolución de los plugins (shaders)")),
      segmented({ options: [["auto", "Auto"], ["720", "720p"], ["1080", "1080p"], ["1440", "2K"], ["2160", "4K"]], value: String(O.shaderRes || "auto"), small: true, onChange: (v) => setO("shaderRes")(v === "auto" ? "auto" : +v) }),
      (() => { const g = app.gpuGuard?.read(); if (!g?.level) return null;
        return h("div", { class: "gpuguard" }, h("b", {}, `🛡 Protección de la tarjeta gráfica: shaders a ${[0, 1440, 1080, 720][g.level]}p como máximo`),
          hint(`Se activó sola porque ${g.why || "la tarjeta se reinició"}. Así no vuelve a pasar. Si actualizaste el controlador o cambiaste de equipo, puedes quitarla.`),
          btn({ label: "Quitar la protección", kind: "small", onClick: () => { app.gpuGuard.reset(); app.renderPanel(); } })); })(),
      hint("Auto: hasta 4K en el PC y 1080p en el móvil (para que vaya fluido). Nunca más que la composición.")));
    wrap.append(fold("Color del proyector", false,
      slider({ label: "Brillo", min: 0, max: 2, value: O.brightness, def: 1, fmt: pct, onInput: setO("brightness") }),
      slider({ label: "Contraste", min: 0, max: 2, value: O.contrast, def: 1, fmt: pct, onInput: setO("contrast") }),
      slider({ label: "Saturación", min: 0, max: 2, value: O.saturation, def: 1, fmt: pct, onInput: setO("saturation") })));
    wrap.append(fold("Orientación del proyector", false,
      toggle({ label: "Retroproyección (espejo ↔)", hint: "Proyectando desde detrás de la pantalla", value: O.flipH, onChange: setO("flipH") }),
      toggle({ label: "Voltear ↕", value: O.flipV, onChange: setO("flipV") }),
      toggle({ label: "Proyector en el techo (girar 180°)", value: O.rotate === 180, onChange: (v) => app.edit(() => { O.rotate = v ? 180 : 0; }) })));
    wrap.append(fold("Bordes suaves (varios proyectores)", false,
      hint("Une dos o más proyectores sin que se note el solape: oscurece en degradado el lado que se superpone."),
      slider({ label: "Izquierda", min: 0, max: 0.5, value: O.softEdge.left, def: 0, fmt: pct, onInput: setSE("left") }),
      slider({ label: "Derecha", min: 0, max: 0.5, value: O.softEdge.right, def: 0, fmt: pct, onInput: setSE("right") }),
      slider({ label: "Arriba", min: 0, max: 0.5, value: O.softEdge.top, def: 0, fmt: pct, onInput: setSE("top") }),
      slider({ label: "Abajo", min: 0, max: 0.5, value: O.softEdge.bottom, def: 0, fmt: pct, onInput: setSE("bottom") }),
      slider({ label: "Curva (gamma)", min: 1, max: 3.5, step: 0.05, value: O.softEdge.curve, def: 2.2, fmt: fix(2), onInput: setSE("curve") })));
    wrap.append(fold("Grabación y transmisión", false,
      h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Resolución del video")),
      segmented({ options: [[720, "720p"], [1080, "1080p"], [1440, "1440p 2K"], [2160, "2160p 4K"]], value: R.height, small: true, onChange: (v) => app.edit(() => { R.height = v; }) }),
      h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Fotogramas")),
      segmented({ options: [[24, "24 fps"], [30, "30 fps"], [60, "60 fps"]], value: R.fps, small: true, onChange: (v) => app.edit(() => { R.fps = v; }) }),
      h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Calidad")),
      segmented({ options: RECORD_QUALITIES.map(q => [q.mbps, q.label]), value: R.mbps, cols: 2, small: true, onChange: (v) => app.edit(() => { R.mbps = v; }) }),
      h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Formato")),
      segmented({ options: [["auto", "Automático"], ["mp4", "MP4 H.264"], ["h265", "MP4 H.265"], ["webm", "WebM"]], value: R.format || "auto", cols: 4, small: true, onChange: (v) => app.edit(() => { R.format = v; }) }),
      hint("Para HAP (Resolume, TouchDesigner…) usa «Exportar el show a video»: se dibuja fotograma a fotograma."),
      toggle({ label: "Con el sonido que escucha LumaMap", hint: "El micrófono o tu canción", value: R.heard !== false, onChange: (v) => app.edit(() => { R.heard = v; }) }),
      (S.project.settings.tracks?.list || []).some(t => t.kind !== "master") ? h("div", {}, h("div", { class: "sl-head" }, h("span", { class: "lab" }, "Pistas que suenan en el video")),
        h("div", { class: "chips" }, ...S.project.settings.tracks.list.filter(t => t.kind !== "master").map(t => {
          const on = R.tracks === "all" || (Array.isArray(R.tracks) && R.tracks.includes(t.id));
          return h("button", { class: `chip ${on ? "on" : ""}`, onclick: () => app.edit(() => {
            const ids = S.project.settings.tracks.list.filter(x => x.kind !== "master").map(x => x.id);
            const cur = R.tracks === "all" ? ids : (Array.isArray(R.tracks) ? R.tracks : []);
            R.tracks = on ? cur.filter(id => id !== t.id) : [...cur, t.id];
            if (ids.every(id => R.tracks.includes(id))) R.tracks = "all";
            app.renderPanel();
          }) }, "🎚 " + t.name);
        }))) : null,
      toggle({ label: "Audio también aparte (.wav)", hint: "Un .wav con el mismo nombre, para editar el sonido aparte", value: !!R.wav, onChange: (v) => app.edit(() => { R.wav = v; }) }),
      btn({ label: S.rec ? "Detener grabación" : "Grabar video de la salida", ic: "camera", kind: `block ${S.rec ? "danger" : "primary"}`, onClick: () => { A.record(); setTimeout(() => app.renderPanel(), 300); } })));
    wrap.append(netOutSection(app), spoutSection(app));
    return wrap;
  },
};

/* ---------------------------------------------------------------- Menú */
const menu = {
  title: (app) => app.S.project.name,
  render(app) {
    const S = app.S, A = app.actions;
    const item = (ic, label, fn, sub) => h("button", { class: "item", style: { width: "100%", textAlign: "left" }, onclick: fn },
      h("div", { class: "badge", html: icon(ic) }), h("div", { class: "name" }, label, sub ? h("small", {}, sub) : null));
    return h("div", {},
      section("1 · Proyecto", h("div", { class: "list" },
        item("plus", "Nuevo proyecto", A.newProject, "Ponle nombre y elige con qué empezar (pantalla, forma, cubo, fachada…)"),
        item("folder", "Abrir proyecto", A.open, "Proyectos guardados en este dispositivo"),
        item("pen", `Renombrar · «${S.project.name}»`, () => app.renameProject?.(), "También tocando el nombre arriba a la izquierda"),
        item("save", "Guardar", () => A.save(false), "También se guarda solo cada pocos segundos"),
        item("copy", "Guardar como…", () => A.save(true)),
        item("download", "Exportar archivo .lumamap", A.exportProject, "Incluye videos e imágenes: para copia o para otro equipo"),
        item("upload", "Importar archivo", A.importProject),
        item("screen", `Resolución de salida · ${S.project.width}×${S.project.height}`, A.setResolution),
        item("restart", "Copias de seguridad", () => A.backups(), "Se guarda una copia cada 5 minutos · recuperar una anterior"))),
      section("2 · Crear y contenido", h("div", { class: "list" },
        item("screen", "Organizar por pantallas (como Resolume)", () => app.openBoard?.(), "Una columna por pantalla (hasta 16) con botones directos: animación, video, cámara, efecto y forma"),
        item("folder", "Biblioteca de archivos", () => openMediaLibrary(app), canConvert() ? "Tus videos y fotos · los pesados se convierten solos en segundo plano" : "Tus videos, fotos y GIF"),
        item("gif", "GIF animados", () => A.searchGifs(), "Se buscan solos mientras escribes"),
        item("cube", "Crear objeto 3D («hazme un carro»)", () => A.create3D(), "Escribe qué quieres y proyéctalo, también como holograma"),
        item("body", "Holograma (como Tupac, tul o pirámide)", () => A.hologramWizard(), "Varios proyectores, quita el fondo de la persona solo"),
        item("wand", "Estudio de shaders", () => app.openStudio?.(), "25 visuales al ritmo, tu propio GLSL, pegar de Shadertoy, la IA que los escribe y un rack de efectos"),
        item("plugin", "Plugins", () => openPlugins(app), "Más efectos, animaciones y shaders ISF (como en Resolume)")),
        toggle({ label: "Optimizar videos al importarlos", hint: (window.LumaDesktop || window.LumaNative)
          ? "Convierte solo lo que hace falta (4K, HEVC, ProRes, bitrate alto…) a un H.264 ligero del tamaño de la salida, con la tarjeta gráfica. Lo que ya es ligero entra al instante."
          : "En la app de Windows y Android los videos pesados se convierten solos al importarlos.",
          value: app.autoOptimize(), onChange: (v) => app.setAutoOptimize(v) })),
      section("3 · Grabar y capturar", h("div", { class: "list" },
        item("camera", S.rec ? "Detener grabación" : "Grabar video de la salida", A.record, "Guarda el show en video (con la música si el micrófono está activo) · Ctrl+R"),
        item("photo", "Capturar imagen de la salida", A.snapshot, "PNG a la resolución de salida"))),
      section("4 · Conexiones", h("div", { class: "list" },
        item("camera", "Conectar cámaras (USB, externas, Wi-Fi / IP)", () => openCameraConnect(app), "Webcams y capturadoras USB, el móvil por Wi-Fi o cable y cámaras de red por su dirección"),
        item("camera", "Móvil o cámara para lo interactivo", () => openPhoneCam(app), window.LumaDesktop ? "Android por cable USB (se activa solo), o cualquier móvil por Wi-Fi" : "Cualquier móvil por Wi-Fi"),
        item("midi", "Conectar controlador MIDI", () => { A.midi(); if (S.pro) app.openTab("control"); }, S.pro ? "Asigna cualquier control con clic derecho → Aprender" : "Activa el Modo profesional para asignar knobs y faders"),
        item("live", "Control desde el móvil y OSC", () => A.remoteInfo(), "Maneja el show desde el navegador del teléfono o desde una mesa OSC"))),
      section("5 · Apariencia",
        hint("El color de la interfaz. No cambia lo que se proyecta."),
        h("div", { class: "themes" }, ...THEMES.map(t => h("button", { class: `theme ${getTheme() === t.id ? "on" : ""}`, "data-theme": t.id, onclick: () => { applyTheme(t.id); app.renderPanel(); toast(`Tema «${t.name}»`); } },
          h("span", { class: "tsw" }, ...t.sw.map(c => h("i", { style: { background: c } }))), h("b", {}, t.name), h("small", {}, t.desc)))),
        h("div", { class: "lbl" }, "Tamaño de los controles (en el ordenador)"),
        h("div", { "data-density": "pick" }, segmented({ options: DENSITIES, value: getDensity(), onChange: (v) => { applyDensity(v); app.renderPanel(); app.renderLayerbar?.(); dispatchEvent(new Event("resize")); toast(v === "amplia" ? "Controles grandes" : "Controles compactos, como en cabina"); } }))),
      section("6 · Modo profesional",
        toggle({ label: S.pro ? "Modo profesional (activado)" : "Modo profesional", hint: "Todo lo de siempre (Escenas y show, 3D, Luces, Interactivo, Asistente…) está en los dos modos. El profesional solo añade lo técnico:", value: S.pro, onChange: (v) => app.setPro(v) }),
        h("div", { class: "promodes" },
          ...[["tracking", "Tracking", "cuerpo, manos, zonas y reglas"], ["knob", "Control", "MIDI, OSC, macros y monitor"], ["gauge", "Rendimiento", "FPS, GPU y fotogramas perdidos"], ["light", "Luces completas", "DMX, Art-Net, sACN y pixel map a mano"]]
            .map(([ic, t, d]) => h("div", { class: `promode ${S.pro ? "on" : ""}` }, h("span", { html: icon(ic) }), h("b", {}, t), h("small", {}, d), h("i", {}, "PRO"))))),
      section("7 · Foto de referencia para dibujar",
        hint("Una foto de la pared tomada desde el proyector ayuda a trazar las formas. Solo se ve en el editor."),
        row(btn({ label: S.ref.url ? "Cambiar foto" : "Foto de la pared", ic: "photo", kind: "wide", onClick: A.refPhoto }),
          btn({ label: S.ref.camera ? "Cámara: sí" : "Cámara en vivo", ic: "camera", kind: `wide ${S.ref.camera ? "on" : ""}`, onClick: () => A.refCamera(!S.ref.camera) })),
        S.ref.url || S.ref.camera ? h("div", {},
          slider({ label: "Opacidad de la referencia", min: 0.05, max: 1, value: S.ref.opacity, def: 0.5, fmt: pct, onInput: (v) => { S.ref.opacity = v; } }),
          btn({ label: "Quitar referencia", kind: "block", onClick: A.refClear })) : null),
      section("8 · Aprender y ayuda", h("div", { class: "list" },
        item("help", "Modo tutorial: aprende paso a paso", () => app.startTutorial?.(), "Capítulos cortos con actividades: crear un proyecto, formas, contenido, mosaico, proyectar… Funciona sin IA · ocultar, saltar o repetir cuando quieras"),
        item("ai", "Novedades de esta versión", () => app.openNews?.(), "Lo nuevo (nodos y señales como TouchDesigner, exportar a 4K, calibrar con la cámara…) con un botón para ir a cada cosa"),
        item("help", "Ayuda y atajos", () => A.help()),
        item("wand", "Todos los comandos", A.palette, "Busca cualquier acción escribiendo · Ctrl+K"),
        item("info", `Consejos la primera vez: ${tutorialOn() ? "activados" : "desactivados"}`, () => { const on = !tutorialOn(); setTutorial(on, app); toast(on ? "Tutorial activado: consejos la primera vez que abras algo nuevo" : "Tutorial desactivado"); app.renderPanel(); },
          `Consejos la primera vez que abres algo nuevo (nodos, señales, Mi panel, efectos de cámara) y lecciones paso a paso · toca para ${tutorialOn() ? "desactivarlo" : "activarlo"}`),
        tutorialOn() ? item("restart", "Volver a ver los consejos", () => { resetTips(); toast("Los consejos saldrán otra vez"); }, "Como la primera vez") : null)),
      section("9 · Sistema y actualizaciones", h("div", { class: "list" },
        item("gauge", "Prueba de velocidad", () => A.speedTest(), "Mide este equipo y elige la calidad para que todo vaya fluido"),
        item("ai", "Conectar un agente de IA (MCP)", () => import("./agent-connect.js").then(m => m.openAgentConnect(app)), "Claude Code, Cursor o Claude Desktop manejan LumaMap: construyen redes, ponen efectos y miran el resultado"),
        window.LumaDesktop ? item("gauge", "Analizar el equipo y calidad", () => A.hardwareProfile(false), "GPU, CPU, pantallas, cámaras y códecs por hardware") : null,
        app.updateInfo?.canRollback ? item("undo", "Volver a la versión anterior", () => A.rollbackUpdate(), "Restaura la versión instalada antes de la última actualización") : null,
        window.LumaDesktop?.repairInstall ? item("restart", "Reparar instalación", () => A.repairInstall(), "Reinstala esta versión sin tocar tus proyectos") : null,
        window.LumaDesktop?.openLogs ? item("folder", "Abrir registros", () => A.openLogs(), "Para diagnosticar problemas") : null,
        item("download", "Buscar actualizaciones", () => A.checkUpdates(false), `Versión instalada: ${app.version().version} · también se comprueba sola al abrir`),
        Updater.canAutoUpdate() ? item("download", `Actualizar sola: ${Updater.autoUpdateOn() ? "activado" : "desactivado"}`, () => { A.toggleAutoUpdate(); app.renderPanel(); },
          Updater.autoUpdateOn() ? "La versión nueva se descarga sola y se instala al cerrar LumaMap (nunca durante un show) · toca para desactivarlo" : "Te preguntará antes de cada versión · toca para activarlo") : null,
        item("info", "Acerca de LumaMap", () => dialog({ title: "LumaMap 2", content: h("div", {}, h("p", {}, h("b", {}, `Versión ${app.version().version}`)), h("p", {}, "Video mapping táctil para Windows, Mac, Android, tablet y navegador. Código abierto (MIT). Funciona sin internet.")) })))),
    );
  },
};

export function showHelp(app) {
  const c = h("div", { class: "help" });
  c.innerHTML = `
  <h4>Primeros pasos</h4>
  <ol><li>Conecta el proyector (USB-C → HDMI) o usa la ventana de salida.</li>
  <li><b>Añadir</b> → elige una forma. Arrastra sus puntos amarillos hasta las esquinas reales de la pared (activa «Guías en el proyector» para verlas en la pared).</li>
  <li><b>Contenido</b> → video, imagen, animación, texto, cámara o dibujo.</li>
  <li><b>Efectos</b> y <b>Audio</b> para darle vida. <b>Escenas</b> para el show.</li></ol>
  <h4>Gestos</h4>
  <ul><li>Un dedo sobre una forma: moverla.</li><li>Un dedo sobre un punto: moverlo (aparece una lupa).</li>
  <li>Dos dedos sobre la forma seleccionada: escalar y girar.</li><li>Dos dedos fuera: zoom y desplazamiento de la vista. Doble toque en vacío: encajar vista.</li>
  <li>Cruceta: mueve el punto rojo píxel a píxel (centro: siguiente punto; «fino» = ¼ px).</li></ul>
  <h4>Ratón (PC)</h4>
  <ul><li>Clic derecho: menú de la superficie. Rueda: zoom. En táctil, mantén pulsado para el mismo menú.</li>
  <li><kbd>Ctrl+K</kbd>: busca y ejecuta cualquier comando escribiendo.</li></ul>
  <h4>Teclado</h4>
  <ul><li><kbd>Flechas</kbd> empujar el punto o la forma (<kbd>Mayús</kbd> ×10) · <kbd>Tab</kbd> siguiente punto · <kbd>1-9</kbd> escenas · <kbd>Esc</kbd> salir / deseleccionar</li></ul>`;
  const groups = {};
  for (const cmd of app?.commands || []) if (cmd.keys) (groups[cmd.group] ||= []).push(cmd);
  for (const [g, list] of Object.entries(groups))
    c.insertAdjacentHTML("beforeend", `<h4>${g}</h4><ul class="keys">${list.map(k => `<li><kbd>${k.keys}</kbd> ${k.label}</li>`).join("")}</ul>`);
  return dialog({ title: "Ayuda", content: c, wide: true });
}

/** Colores de todas las caras de un objeto 3D (o de cualquier grupo) de un toque. */
function objColors(app, g) {
  const A = app.actions;
  const pal = g.palette || "", sty = g.style || "anim";
  return h("section", { class: "sec objcolors" }, h("h3", {}, g.obj ? `Colores de todo el objeto «${g.name}»` : `Colores de todo el grupo «${g.name}»`),
    hint("Toca una paleta: cambian todas sus caras a la vez (cada cara con su luz: arriba más clara, los lados más oscuros). Los videos o cámaras que pusiste a mano no se tocan."),
    h("div", { class: "objpals" }, ...OBJ_PALETTES.map(p => h("button", { class: `objpal ${pal === p.id ? "on" : ""}`, "data-pal": p.id, title: p.name,
      onclick: () => { A.recolorObject(g.id, { palette: p.id }); } },
      h("span", { class: "objsw" }, h("i", { style: { background: p.top[0] } }), h("i", { style: { background: p.left[0] } }), h("i", { style: { background: p.right[0] } })),
      h("small", {}, p.name)))),
    h("div", { class: "lbl" }, "Relleno de las caras"),
    segmented({ options: OBJ_STYLES, value: sty, small: true, onChange: (v) => A.recolorObject(g.id, { style: v, palette: g.palette || "neon" }) }));
}

/* ------------------------------------------------ Ajustes (panel fijo de la derecha, diseño grande) */
const inspect = {
  title: (app) => app.surf() ? `Ajustes · ${app.surf().name}` : "Ajustes",
  render(app) {
    const S = app.S, A = app.actions, s = app.surf();
    if (!s) return h("div", { class: "inspect" },
      hint("Elige una capa abajo (o toca una superficie en la vista) para ver aquí sus ajustes."),
      h("div", { class: "inspquick" },
        btn({ label: "Pared o pantalla", ic: "plus", kind: "primary block", onClick: () => app.openTab("add") }),
        btn({ label: "Subir video o foto", ic: "upload", kind: "block", onClick: () => A.importMedia("new") }),
        btn({ label: "Animaciones", ic: "wand", kind: "block", onClick: () => app.openTab("anim") }),
        btn({ label: "Proyectar", ic: "project", kind: "block", onClick: () => app.openTab("output") })));
    const look = app.lookSel(), n = app.selIds?.().length || 1;
    const g = s.group && (S.project.groups || []).find(x => x.id === s.group);
    return h("div", { class: "inspect" },
      n > 1 ? h("div", { class: "groupnote" }, `✨ ${n} seleccionadas: lo que elijas en Animaciones o Efectos va a todas`,
        btn({ label: "🔗 Agruparlas", kind: "small", onClick: () => { A.groupSelected(); app.renderPanel(); } })) : null,
      h("div", { class: "insphead" }, stackThumb(app, look.source), h("div", {}, h("b", {}, s.name), h("small", {}, "Se ve: " + sourceName(app, look.source)))),
      h("div", { class: "inspbtns" },
        btn({ label: "Qué se ve", title: "Cambiar el video, la foto o la animación", ic: "content", kind: "primary", onClick: () => app.openTab("content") }),
        btn({ label: "Efectos", ic: "fx", onClick: () => app.openTab("fx") }),
        btn({ label: "Forma", ic: "shape", onClick: () => app.openTab("shape") })),
      g?.obj ? objColors(app, g) : null,
      section("Cómo se ve",
        slider({ label: "Se ve (transparencia)", min: 0, max: 1, value: look.opacity, def: 1, fmt: pct, onInput: (v) => app.edit(() => { look.opacity = v; }), param: `surf/${s.id}/opacity` }),
        h("div", { class: "lbl" }, "Mezcla con lo de abajo"),
        segmented({ options: BLEND_MODES.map(([v]) => [v, BLEND_EASY[v] || v]), value: look.blend, small: true, onChange: (v) => app.edit(() => { look.blend = v; }) }),
        h("div", { class: "lbl" }, "Encaje de la imagen"),
        segmented({ options: [["stretch", "Estirar"], ["cover", "Llenar"], ["contain", "Entera"]], value: look.fit, small: true, onChange: (v) => app.edit(() => { look.fit = v; }) })),
      look.source.type === "media" ? section("▶ Cómo se reproduce el video", transportControls(app, look, look.source.mediaId)) : null,
      section("📌 Guardar en la mesa de clips",
        hint("Guarda lo que se ve ahora (con sus efectos, su tramo y cómo se reproduce) en la siguiente casilla libre de esta capa. Al lanzarlo vuelve exactamente igual."),
        btn({ label: "📌 Guardar en la mesa", kind: "block", onClick: () => A.saveLookToCell(s.id) }),
        toggle({ label: "Ignorar columna", hint: "Al lanzar una columna entera, esta capa sigue con lo suyo", value: !!s.noCol, onChange: (v) => A.setNoCol(s.id, v) })),
      sizeSection(app),
      frameSection(app),
      stackSection(app),
      g && !g.obj ? objColors(app, g) : null,
      g ? section(`🔗 Grupo «${g.name}»`, hint("Un fader para todas las superficies del grupo."),
        slider({ label: "Fader del grupo", min: 0, max: 1, value: g.opacity, def: 1, fmt: pct, onInput: (v) => A.setGroup(g.id, { opacity: v }) }),
        btn({ label: "Desagrupar", kind: "small", onClick: () => A.ungroup(g.id) })) : null);
  },
};

export const PANELS = { inspect, add, anim, live, draw, content, fx, shape, layers, scenes, audio, output, menu, ...PRO_PANELS, ...DMX_PANELS, ...SHOW_PANELS, ...PANELS_3D, ...TRACKING_PANELS, ...ASSISTANT_PANELS, ...INTERACTIVE_PANELS };
