// web/js/studio.js
// 🎛 ESTUDIO DE SHADERS (como un visualizador de estudio, pero dentro de LumaMap):
//   · Biblioteca: 25 shaders de fábrica al ritmo + «Mis shaders» (guardados en este equipo),
//     buscador, categorías y ★ favoritos; importar un archivo (.fs/.frag/.glsl) o pegar de Shadertoy.
//   · Vista en vivo con el sonido de verdad (graves, golpe y las pistas de audio 1-8) y contador
//     de fps y resolución; límite 30/60 fps y calidad de la vista para equipos modestos.
//   · Pestañas: Controles (los del shader + el rack de efectos), Código (GLSL con la línea del
//     error marcada), ✨ Con IA (la IA lo escribe, lo prueba y lo arregla; sin IA, el más parecido
//     de la biblioteca) y Sonido (qué lo mueve, medidores de las pistas).
//   · «▶ Usar en la superficie»: queda instalado como shader (con sus controles en Contenido, que
//     se pueden mover con MIDI, «〰 Animar al ritmo» o una pista) y se proyecta, graba y sale por red.
import { h, btn, toast, segmented, toggle, hint, dialog, closeDialog } from "./ui.js";
import { ShaderCache, parseISF, liveFrom, isfToHex, hexToIsf, fragmentSource } from "./isf.js";
import { toISF, detectKind, mapGlslError, originalCode, portableISF, USER_MARK } from "./shaderlab.js";
import { FACTORY, CATEGORIES } from "./shaderlib.js";
import { installPlugin, listPlugins, removePlugin, getShader, loadPlugins, shaderText } from "./plugins.js";
import { codeEditor } from "./td/codeedit.js";
import { registerParams } from "./params.js";
import { lookOf, currentScene } from "./model.js";
import { startSpout, spoutBridge } from "./spout.js";

let app = null;
const PREFS = "lumamap:studio";
const st = {
  open: false, root: null, raf: 0, tab: "controls", q: "", cat: "", sel: null,
  code: "", name: "", isfText: "", isf: null, progId: "", params: {}, error: "", notes: [],
  prefs: { fps: 60, quality: 1, staticThumbs: true, fav: [] },
  cache: null, thumbs: null, last: 0, frames: 0, fpsShown: 0, fpsT: 0, t0: 0,
};
const loadPrefs = () => { try { Object.assign(st.prefs, JSON.parse(localStorage.getItem(PREFS) || "{}")); } catch {} };
const savePrefs = () => { try { localStorage.setItem(PREFS, JSON.stringify(st.prefs)); } catch {} };
const slug = (s) => String(s || "shader").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "shader";
const hashStr = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return (x >>> 0).toString(36); };

/* ------------------------------------------------ Parámetros (MIDI, LFO, pistas) */
// Los controles del shader de una superficie: shader/<superficie>/<control>.
function shaderOf(a, surfId) {
  const s = a.S.project.surfaces.find(x => x.id === surfId);
  const look = s && lookOf(currentScene(a.S.project), s.id);
  const src = look?.source;
  if (!src || src.type !== "shader") return null;
  const sh = getShader(src.shaderId);
  return sh ? { s, src, sh } : null;
}
export function registerShaderParams() {
  registerParams("shader", (a, id, p) => {
    const surfId = p[1] === "sel" ? a.S.sel : p[1], x = surfId && shaderOf(a, surfId);
    const inp = x?.sh.isf.inputs.find(i => i.name === p[2]);
    if (!inp || !["float", "long", "bool", "event"].includes(inp.type)) return null;
    const P = () => (x.src.shaderParams ||= {});
    const kind = inp.type === "float" ? "float" : inp.type === "long" ? "int" : "bool";
    const min = inp.type === "long" ? (inp.values ? Math.min(...inp.values) : inp.min) : inp.type === "float" ? inp.min : 0;
    const max = inp.type === "long" ? (inp.values ? Math.max(...inp.values) : inp.max) : inp.type === "float" ? inp.max : 1;
    return { id, name: `${x.s.name} · ${inp.label}`, group: x.s.name, kind, min, max, def: inp.type === "bool" || inp.type === "event" ? (inp.def ? 1 : 0) : inp.def,
      get: () => { const v = P()[inp.name] ?? inp.def; return kind === "bool" ? (v ? 1 : 0) : +v; },
      set: (v) => { P()[inp.name] = kind === "bool" ? !!v : kind === "int" ? Math.round(v) : +v; } };
  }, (a) => a.S.project.surfaces.map(s => {
    const x = shaderOf(a, s.id);
    if (!x) return null;
    const items = x.sh.isf.inputs.filter(i => ["float", "long", "bool", "event"].includes(i.type)).map(i => ({ id: `shader/${s.id}/${i.name}`, name: `${s.name} · ${i.label}`, kind: i.type === "float" ? "float" : i.type === "long" ? "int" : "bool" }));
    return items.length ? { group: `Shader · ${s.name} (${x.sh.name})`, items } : null;
  }).filter(Boolean));
}

/* ------------------------------------------------ Abrir / cerrar */
export function studioOpen() { return st.open; }
export function openStudio(a, { code = null, name = null, shaderId = null } = {}) {
  app = a; loadPrefs(); loadPlugins();
  st.open = true;
  let root = document.getElementById("studio");
  if (!root) { root = h("div", { id: "studio", class: "stu" }); document.body.append(root); }
  st.root = root; root.classList.add("show");
  document.body.classList.add("stuopen");
  st.cache ||= new ShaderCache(); st.thumbs ||= new ShaderCache();
  if (shaderId) {
    const sh = getShader(shaderId), src = sh && listUser().find(u => u.shaderId === shaderId);
    if (src) loadShader({ code: src.code, name: src.name, from: src.id, params: app.lookSel?.()?.source?.shaderParams });
  } else if (code) loadShader({ code, name: name || "Mi shader", from: null });
  else if (!st.code) loadShader({ ...FACTORY[0], from: FACTORY[0].id });
  build();
  cancelAnimationFrame(st.raf); st.raf = requestAnimationFrame(loop);
}
export function closeStudio() {
  st.open = false; cancelAnimationFrame(st.raf);
  if (st.spout) { st.spout.stop(); st.spout = null; toast("Spout del Estudio detenido"); }
  st.root?.classList.remove("show");
  document.body.classList.remove("stuopen");
}

/** Mis shaders: los instalados desde el Estudio (plugins «studio-…» con su código guardado). */
function listUser() {
  return listPlugins().filter(p => p.id.startsWith("studio-")).map(p => {
    const sh = getShader(p.id + "/0");
    return sh ? { id: p.id, shaderId: sh.id, name: p.name, code: originalCode(shaderText(p.id)) || shaderText(p.id) || "", isf: sh.isf } : null;
  }).filter(x => x && x.code);
}

/* ------------------------------------------------ Compilar */
function compile(code, name = st.name) {
  st.code = code; st.name = name;
  try {
    const r = toISF(code, { name, fx: true, keepCode: true });
    st.isfText = r.isf; st.notes = r.notes;
    st.isf = parseISF(r.isf, name);
  } catch (e) { st.error = e.message; st.isf = null; return st.error; }
  st.progId = "studio:" + hashStr(st.isfText);
  st.cache.program(st.progId, st.isf);
  const err = st.cache.error(st.progId);
  st.error = err ? "Error de GLSL:\n" + err : "";
  // Valores: se conservan los que siguen existiendo.
  const keep = {};
  for (const i of st.isf.inputs) if (st.params[i.name] !== undefined) keep[i.name] = st.params[i.name];
  st.params = keep;
  return st.error;
}
/** Línea donde empieza tu código dentro de lo que se compila (para marcar el error). */
function userOffset() {
  if (!st.isf) return 0;
  const lines = fragmentSource(st.isf).split("\n");
  const k = lines.indexOf(USER_MARK);
  return k >= 0 ? k + 1 : 0;
}
function loadShader({ code, name, from = null, params = null }) {
  st.sel = from; st.params = { ...(params || {}) };
  compile(code, name);
}

/* ------------------------------------------------ Interfaz */
const ui = {};
function build() {
  const R = st.root;
  R.replaceChildren();
  ui.counter = h("span", { class: "stu-count", title: "Fotogramas por segundo y resolución de la vista" }, "— fps");
  const bar = h("div", { class: "stu-bar" },
    h("b", { class: "stu-title" }, "🎛 Estudio de shaders"),
    ui.nameIn = h("input", { class: "text-in stu-name", value: st.name, "aria-label": "Nombre del shader", oninput: (e) => { st.name = e.target.value.slice(0, 60); } }),
    h("span", { class: "grow" }),
    h("small", {}, "Vista:"),
    segmented({ options: [[30, "30 fps"], [60, "60 fps"]], value: st.prefs.fps, small: true, onChange: (v) => { st.prefs.fps = +v; savePrefs(); } }),
    segmented({ options: [[0.5, "½"], [0.75, "¾"], [1, "Alta"]], value: st.prefs.quality, small: true, onChange: (v) => { st.prefs.quality = +v; savePrefs(); } }),
    ui.counter,
    btn({ label: "▶ Usar en la superficie", kind: "primary small", onClick: () => useOnSurface() }),
    btn({ label: "💾 Guardar", kind: "small", onClick: () => saveMine() }),
    spoutBridge() ? (ui.spoutBtn = btn({ label: st.spout ? "🟢 Spout: enviando" : "Spout", kind: st.spout ? "small primary" : "small", title: "Mandar este shader (sin la interfaz) por Spout a OBS, TouchDesigner, Resolume… — 1080p, sender «LumaMap Estudio»", onClick: () => toggleSpout() })) : null,
    btn({ label: "⬇ .fs", kind: "small", title: "Exportar como ISF (.fs) para Resolume, VDMX, Millumin… (el sonido sale como deslizadores «Sonido: graves…» que unes al audio de ese programa)", onClick: () => exportFs() }),
    h("button", { class: "tdclose", title: "Volver a LumaMap (Esc)", "aria-label": "Cerrar el estudio", onclick: () => closeStudio() }, "✕"));
  ui.lib = h("div", { class: "stu-lib" });
  ui.canvas = h("canvas", { class: "stu-view", "aria-label": "Vista del shader" });
  ui.msg = h("div", { class: "stu-msg" });
  ui.side = h("div", { class: "stu-side" });
  R.append(bar, h("div", { class: "stu-main" }, ui.lib, h("div", { class: "stu-center" }, ui.canvas, ui.msg), ui.side));
  paintLib(); paintSide(); paintMsg();
}
function paintMsg() {
  ui.msg.textContent = st.error ? "⚠ " + st.error.split("\n").slice(0, 3).join(" ") : st.notes.join(" ");
  ui.msg.classList.toggle("err", !!st.error);
}

/* Biblioteca */
function paintLib() {
  const norm = (t) => String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const user = listUser();
  const search = h("input", { type: "search", class: "text-in", placeholder: "Buscar shaders…", value: st.q, oninput: (e) => { st.q = e.target.value; paintCards(); } });
  const chips = h("div", { class: "chips" },
    ...[["", "Todos"], ["★", "★ Favoritos"], ["mine", "Mis shaders"], ...CATEGORIES.map(c => [c, c])].map(([v, l]) =>
      h("button", { class: `chip ${st.cat === v ? "on" : ""}`, onclick: () => { st.cat = v; paintLib(); } }, l)));
  const cards = h("div", { class: "stu-cards" });
  const paintCards = () => {
    const items = [
      ...(st.cat === "mine" || st.cat === "" || st.cat === "★" ? user.map(u => ({ id: u.id, name: u.name, cat: "Mis shaders", code: u.code, mine: true })) : []),
      ...(st.cat === "mine" ? [] : FACTORY.filter(f => !st.cat || st.cat === "★" || f.cat === st.cat)),
    ].filter(x => (st.cat !== "★" || st.prefs.fav.includes(x.id)) && (!st.q || norm(x.name + " " + x.cat).includes(norm(st.q))));
    cards.replaceChildren(...items.map(card));
    if (!items.length) cards.append(hint(st.cat === "★" ? "Toca ☆ en un shader para tenerlo aquí." : st.cat === "mine" ? "Aún no guardaste ninguno: «💾 Guardar» o «▶ Usar en la superficie»." : "Nada con ese nombre."));
  };
  const file = h("input", { type: "file", accept: ".fs,.frag,.glsl,.isf,.txt,.vs", style: { display: "none" }, onchange: async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    importCode(await f.text(), f.name.replace(/\.[^.]+$/, ""));
    e.target.value = "";
  } });
  ui.lib.replaceChildren(search, chips,
    h("div", { class: "row" }, btn({ label: "📂 Abrir archivo", kind: "small", onClick: () => file.click() }), btn({ label: "📋 Pegar (Shadertoy…)", kind: "small", onClick: () => pasteDialog() }), btn({ label: "＋ Nuevo", kind: "small", onClick: () => newBlank() })),
    toggle({ label: "Miniaturas quietas (más ligero)", value: st.prefs.staticThumbs, onChange: (v) => { st.prefs.staticThumbs = v; savePrefs(); } }),
    cards, file);
  paintCards();
}
function card(x) {
  const c = h("canvas", { width: 160, height: 90, class: "stu-thumb" });
  const fav = st.prefs.fav.includes(x.id);
  const el = h("div", { class: `stu-card ${st.sel === x.id ? "on" : ""}`, title: x.name, onclick: () => { loadShader({ code: x.code, name: x.name, from: x.id }); ui.nameIn.value = st.name; paintLib(); paintSide(); paintMsg(); } },
    c, h("div", { class: "stu-cn" }, h("span", {}, x.name),
      h("button", { class: "stu-fav", title: fav ? "Quitar de favoritos" : "Favorito", "aria-label": "Favorito", onclick: (e) => { e.stopPropagation(); st.prefs.fav = fav ? st.prefs.fav.filter(f => f !== x.id) : [...st.prefs.fav, x.id]; savePrefs(); paintLib(); } }, fav ? "★" : "☆"),
      x.mine ? h("button", { class: "stu-fav", title: "Borrar de Mis shaders", "aria-label": "Borrar", onclick: (e) => { e.stopPropagation(); if (removePlugin(x.id)) { toast("Borrado de Mis shaders"); paintLib(); } } }, "🗑") : null));
  // Miniatura: se dibuja una vez (y, si no están quietas, se anima al pasar por encima).
  requestAnimationFrame(() => drawThumb(x, c, 2.3));
  let hov = 0;
  el.addEventListener("pointerenter", () => { if (st.prefs.staticThumbs) return; const t0 = performance.now(); const go = () => { drawThumb(x, c, 2.3 + (performance.now() - t0) / 1000); hov = requestAnimationFrame(go); }; go(); });
  el.addEventListener("pointerleave", () => cancelAnimationFrame(hov));
  return el;
}
const thumbIsf = new Map();
function drawThumb(x, canvas, time) {
  if (!canvas.isConnected) return;
  let isf = thumbIsf.get(x.id);
  if (isf === undefined) { try { isf = parseISF(toISF(x.code, { name: x.name, fx: false }).isf); } catch { isf = null; } thumbIsf.set(x.id, isf); }
  if (!isf) return;
  const e = st.thumbs.draw("t:" + x.id, "t:" + x.id, isf, {}, { width: 160, height: 90, time, live: { bass: 0.6, mid: 0.4, high: 0.3, level: 0.5, beat: 0.5, phase: 0.3, tracks: Float32Array.from([0.9, 0.7, 0.5, 0.8, 0.3, 0.6, 0.4, 0.2]) } });
  if (e) canvas.getContext("2d").drawImage(e.canvas, 0, 0);
}

/* Panel derecho */
function paintSide() {
  const tabs = [["controls", "Controles"], ["code", "Código"], ["ai", "✨ Con IA"], ["sound", "🎚 Sonido"]];
  const head = h("div", { class: "stu-tabs", role: "tablist" }, ...tabs.map(([id, l]) => h("button", { class: st.tab === id ? "on" : "", role: "tab", onclick: () => { st.tab = id; paintSide(); } }, l)));
  const body = h("div", { class: "stu-tab" });
  if (st.tab === "controls") body.append(...controls());
  else if (st.tab === "code") body.append(codeTab());
  else if (st.tab === "ai") body.append(...aiTab());
  else body.append(...soundTab());
  ui.side.replaceChildren(head, body);
}
function controls() {
  if (!st.isf) return [hint("Este shader no se pudo leer: mira la pestaña Código.")];
  const own = st.isf.inputs.filter(i => !i.name.startsWith("fx_")), fx = st.isf.inputs.filter(i => i.name.startsWith("fx_"));
  const val = (i) => st.params[i.name] ?? i.def;
  const ctl = (i) => {
    if (i.type === "float") {
      const v = val(i);
      const out = h("output", {}, (+v).toFixed(2));
      return h("label", { class: "slider" }, h("div", { class: "sl-head" }, h("span", { class: "lab" }, i.label), out),
        h("input", { type: "range", min: i.min, max: i.max, step: (i.max - i.min) / 200 || 0.01, value: v, oninput: (e) => { st.params[i.name] = +e.target.value; out.textContent = (+e.target.value).toFixed(2); } }));
    }
    if (i.type === "long" && i.values) return h("div", {}, h("div", { class: "lbl" }, i.label), h("select", { class: "text-in", onchange: (e) => { st.params[i.name] = +e.target.value; } },
      ...i.values.map((v, k) => h("option", { value: v, selected: +val(i) === v }, i.labels?.[k] ?? String(v)))));
    if (i.type === "bool" || i.type === "event") return toggle({ label: i.label, value: !!val(i), onChange: (v) => { st.params[i.name] = v; } });
    if (i.type === "color") return h("label", { class: "row stu-color" }, h("span", {}, i.label), h("input", { type: "color", value: isfToHex(val(i)), oninput: (e) => { st.params[i.name] = hexToIsf(e.target.value); } }));
    if (i.type === "point2D") { const v = val(i); return h("div", {}, h("div", { class: "lbl" }, i.label),
      h("input", { type: "range", min: 0, max: 1, step: 0.01, value: v[0], "aria-label": i.label + " horizontal", oninput: (e) => { st.params[i.name] = [+e.target.value, (st.params[i.name] ?? i.def)[1]]; } }),
      h("input", { type: "range", min: 0, max: 1, step: 0.01, value: v[1], "aria-label": i.label + " vertical", oninput: (e) => { st.params[i.name] = [(st.params[i.name] ?? i.def)[0], +e.target.value]; } })); }
    if (i.type === "image") return hint(`${i.label}: en la superficie eliges la cámara o un video (Contenido).`);
    if (i.type === "audioFFT" || i.type === "audio") return hint(`${i.label}: el sonido que escucha LumaMap.`);
    return null;
  };
  return [
    h("h4", {}, "Controles del shader"),
    ...(own.length ? own.map(ctl) : [hint("Este shader no declara controles. En el código: uniform float uVel; // @param 0 3 1 \"Velocidad\"")]),
    h("h4", {}, "🎛 Rack de efectos"),
    hint("Valen para cualquier shader y viajan con él (superficie, grabación, salida por red)."),
    ...fx.map(ctl),
    btn({ label: "Quitar todos los efectos", kind: "small", onClick: () => { for (const i of fx) delete st.params[i.name]; paintSide(); } }),
    hint("Al usarlo en una superficie, cada control se puede mover con MIDI, «〰 Animar al ritmo» o una pista de audio (mantén pulsado el control en Contenido)."),
  ];
}
function codeTab() {
  const ce = codeEditor({ value: st.code, lang: "glsl", rows: 22, label: "Código del shader", glslOffset: userOffset,
    hint: "Como en Shadertoy: mainImage(out vec4 fragColor, in vec2 fragCoord), iTime, iResolution. Sonido: iBass, iMid, iHigh, iLevel, iBeat, iPhase, iTrack1…iTrack8. Controles: uniform float uX; // @param 0 1 0.5 \"Nombre\" · // @color #ff0000 · // @toggle 1 · // @list 0 \"A,B\" \"Nombre\". Ctrl+Enter aplica.",
    onApply: (code) => { compile(code); ce.setError(st.error || null); paintMsg(); } });
  if (st.error) setTimeout(() => ce.setError(st.error), 0);
  ui.ce = ce;
  return ce;
}
function aiTab() {
  const ta = h("textarea", { class: "text-in stu-ask", rows: 4, placeholder: "Describe lo que quieres ver: «un túnel de neón rosa que late con el bombo», «partículas doradas que explotan con el golpe»…" });
  const log = h("div", { class: "tdaisteps" });
  const go = btn({ label: "✨ Escribirlo", kind: "primary block", onClick: async () => {
    const request = ta.value.trim();
    if (!request) { ta.focus(); return; }
    go.disabled = true;
    const step = (t) => log.append(h("div", {}, t));
    log.replaceChildren();
    try { const r = await writeShader(request, step); step(r.ok ? `✅ ${r.explanation || "Listo y funcionando."}` : `⚠ No quedó funcionando: ${r.error.split("\n")[0]}. Tu shader sigue como estaba.`); }
    catch (e) { step("⚠ " + (e.message || e)); }
    go.disabled = false; paintLib(); paintMsg();
  } });
  const ideas = ["un túnel de neón que late con el bombo", "nubes de colores que giran con la voz", "barras de cada pista de audio en 3D", "estrellas que aceleran con el volumen", "un corazón que late con el golpe"];
  return [
    h("h4", {}, "Que la IA lo escriba"),
    hint("Escribe, lo prueba aquí mismo y, si da error, lo arregla sola (hasta dos veces). Usa la IA de LumaMap (Asistente → IA local gratis con Ollama). Sin IA te pone el más parecido de la biblioteca."),
    ta, h("div", { class: "chips" }, ...ideas.map(t => h("button", { class: "chip", onclick: () => { ta.value = t; } }, t))),
    go, log,
    h("h4", {}, "Con otra IA (MCP)"),
    hint("Claude, Cursor y otros agentes pueden controlar LumaMap: ☰ → «Conectar un agente de IA». Pega su código con «📋 Pegar»."),
  ];
}
/** Escribir → probar → arreglar (hasta 2 veces). */
export async function writeShader(request, onStep = () => {}) {
  const { aiOf } = await import("./panels-assistant.js");
  const ai = aiOf(app), old = { code: st.code, name: st.name, sel: st.sel };
  onStep("✍ Escribiendo el shader…");
  let r = await ai.writeCode({ kind: "glsl:studio", request, code: "" });
  const name = (request.charAt(0).toUpperCase() + request.slice(1)).slice(0, 40);
  onStep("🧪 Probándolo…");
  let err = compile(r.code, r.fallback ? (r.template || name) : name);
  for (let k = 0; err && !r.fallback && k < 2; k++) {
    onStep(`🛠 Dio un error; la IA lo arregla (intento ${k + 1})…`);
    const fix = await ai.writeCode({ kind: "glsl:studio", request, code: r.code, error: mapGlslError(err, userOffset()).text + ` (línea ${mapGlslError(err, userOffset()).line})` });
    if (fix.fallback) break;
    r = { ...fix, explanation: r.explanation || fix.explanation };
    err = compile(r.code, name);
  }
  if (err) { compile(old.code, old.name); st.sel = old.sel; }
  else { st.sel = null; if (ui.nameIn) ui.nameIn.value = st.name; }
  return { ok: !err, code: r.code, error: err, explanation: r.explanation, fallback: !!r.fallback };
}
function soundTab() {
  const T = app.S.project.settings.tracks?.list || [];
  ui.meters = [];
  const meter = (label, color) => { const b = h("i", { style: { background: color } }); ui.meters.push(b); return h("div", { class: "stu-meter" }, h("span", {}, label), h("b", {}, b)); };
  return [
    h("h4", {}, "Lo que oye ahora"),
    meter("iBass · graves", "#ff4d6d"), meter("iMid · medios", "#ffd166"), meter("iHigh · agudos", "#4dd2ff"), meter("iBeat · golpe", "#ffffff"),
    h("h4", {}, "Pistas de audio (iTrack1…8)"),
    ...(T.length ? T.slice(0, 8).map((t, k) => meter(`iTrack${k + 1} · ${t.name}`, t.color)) : [hint("Sin pistas todavía. Con pistas, cada parte de la música (bombo, bajo, voz… o cada stem de tu DAW) mueve una cosa distinta, con su ADSR.")]),
    h("div", { class: "row" },
      btn({ label: "🎚 Pistas de audio", kind: "small", onClick: () => { closeStudio(); app.openTab("audio"); } }),
      app.audioActive?.() ? null : btn({ label: "🎤 Activar el micrófono", kind: "small", onClick: () => app.actions.toggleMic() })),
    hint("En los shaders de la biblioteca, «Lo mueve» (Controles) elige el sonido que los empuja: graves, golpe… o una pista."),
  ];
}

/* Importar */
function importCode(text, name) {
  const kind = detectKind(text);
  if (!kind) { toast("No parece un shader: falta «mainImage» (Shadertoy) o «void main()».", "warn"); return; }
  loadShader({ code: text, name: name || "Importado", from: null });
  ui.nameIn.value = st.name; st.tab = st.error ? "code" : "controls";
  paintLib(); paintSide(); paintMsg();
  toast(st.error ? "Importado, pero no compila: mira la línea marcada" : `Importado (${kind === "shadertoy" ? "Shadertoy" : kind === "isf" ? "ISF" : "GLSL"})`, st.error ? "warn" : "");
}
async function pasteDialog() {
  let pre = "";
  try { pre = await navigator.clipboard.readText(); } catch {}
  const ta = h("textarea", { class: "text-in", rows: 14, style: { width: "100%", fontFamily: "monospace" }, placeholder: "Pega aquí el código de Shadertoy (la pestaña «Image»), de GLSL Sandbox o un ISF." });
  if (detectKind(pre)) ta.value = pre;
  const name = h("input", { class: "text-in", placeholder: "Nombre", value: "" });
  const v = await dialog({ title: "📋 Pegar un shader", wide: true, content: h("div", {}, ta, name, hint("Shadertoy: iChannel0 que lee el sonido se conecta al micrófono; si es una imagen, a la cámara o un video. Comprueba la licencia del autor antes de usarlo en un show.")), buttons: [{ label: "Cancelar", value: null }, { label: "Importar", value: "ok", kind: "primary" }] });
  if (v === "ok" && ta.value.trim()) importCode(ta.value, name.value.trim() || "Pegado");
}
function newBlank() {
  loadShader({ name: "Mi shader", from: null, code: `// Name: Mi shader
uniform vec3 uColor; // @color #00e5ff "Color"
uniform float uSize; // @param 0.05 0.5 0.2 "Tamaño"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float r = uSize * (1.0 + iBass);
  float c = smoothstep(r, r - 0.01, length(uv));
  fragColor = vec4(uColor * c, 1.0);
}
` });
  ui.nameIn.value = st.name; st.tab = "code"; paintLib(); paintSide(); paintMsg();
}

/* Guardar / usar / exportar */
function install() {
  if (!st.isf || st.error) { toast("Arregla el error antes (pestaña Código)", "warn"); return null; }
  const id = "studio-" + slug(st.name);
  const text = st.isfText;
  const p = installPlugin(JSON.stringify({ "lumamap-plugin": 1, id, name: st.name || "Mi shader", author: "Estudio de shaders", description: "Hecho en el Estudio de shaders", shaders: [{ name: st.name || "Mi shader", isf: text }] }), id + ".json");
  st.sel = p.id;
  return p.id + "/0";
}
function saveMine() { if (install()) { toast(`💾 «${st.name}» en Mis shaders (también en Contenido → Animaciones)`); paintLib(); } }
function useOnSurface() {
  const look = app.lookSel?.();
  if (!look) { toast("Elige primero una superficie (toca una en el lienzo)", "warn"); return; }
  const sid = install();
  if (!sid) return;
  app.edit(() => { Object.assign(look.source, { type: "shader", shaderId: sid, shaderParams: JSON.parse(JSON.stringify(st.params)), speed: 1 }); });
  app.renderPanel?.();
  toast(`▶ «${st.name}» en «${app.surf?.()?.name || "la superficie"}»`);
  paintLib();
}
async function exportFs() {
  if (!st.isfText) return;
  // Para otros programas: el sonido sale como deslizadores (allí no hay LM_BASS…).
  const blob = new Blob([portableISF(st.isfText)], { type: "text/plain" });
  if (app.saveBlob) await app.saveBlob(slug(st.name) + ".fs", blob);
  else { const a = h("a", { href: URL.createObjectURL(blob), download: slug(st.name) + ".fs" }); a.click(); }
}

/* ------------------------------------------------ Spout (app de Windows) */
// Un contexto WebGL aparte a 1080p fijos (la vista cambia de tamaño con la ventana; el que recibe, no).
async function toggleSpout() {
  if (st.spout) { st.spout.stop(); st.spout = null; }
  else {
    st.spoutCache ||= new ShaderCache();
    const make = (H) => {
      const W = Math.round(H * 16 / 9 / 2) * 2, size = { width: W, height: H };
      return { canvas: size, gl: st.spoutCache.ensureGL(), dispose: () => {},
        render: (now) => {
          if (!st.isf || st.error) return;
          const audio = st.isf.usesAudio ? (globalThis.__lumaAudio?.() || null) : null;
          st.spoutCache.draw("spout", st.progId, st.isf, st.params, { width: W, height: H, time: (now - (st.t0 || now)) / 1000, live: st._live, audio });
        } };
    };
    try { st.spout = await startSpout(make, { name: "LumaMap Estudio", height: 1080, fps: st.prefs.fps }); toast(`Spout: «${st.spout.name}» enviando (1920×1080)`); }
    catch (e) { st.spout = null; toast("Spout: " + e.message, "err"); }
  }
  if (ui.spoutBtn) { ui.spoutBtn.querySelector("span").textContent = st.spout ? "🟢 Spout: enviando" : "Spout"; ui.spoutBtn.classList.toggle("primary", !!st.spout); }
}

/* ------------------------------------------------ Bucle de la vista */
function loop(now) {
  if (!st.open) return;
  st.raf = requestAnimationFrame(loop);
  const minDt = 1000 / st.prefs.fps - 1.5;
  if (now - st.last < minDt) return;
  st.last = now;
  if (!st.t0) st.t0 = now;
  const c = ui.canvas, box = c.parentElement?.getBoundingClientRect();
  if (box && st.isf && !st.error) {
    const q = st.prefs.quality, dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(64, Math.round(box.width * dpr * q)), hh = Math.max(36, Math.round(box.height * dpr * q));
    const levels = app.S.levels || {};
    const live = liveFrom(levels, app.S.project.settings.tracks?.list, st._live ||= { tracks: new Float32Array(8) });
    const audio = st.isf.usesAudio ? (globalThis.__lumaAudio?.() || null) : null;
    const e = st.cache.draw("studio", st.progId, st.isf, st.params, { width: w, height: hh, time: (now - st.t0) / 1000, live, audio });
    if (e) { if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; } c.getContext("2d").drawImage(e.canvas, 0, 0); }
    st.res = `${w}×${hh}`;
    if (st.spout) st.spout.tick(now);
    if (ui.meters?.length) {
      const vals = [live.bass, live.mid, live.high, live.beat, ...live.tracks];
      ui.meters.forEach((m, k) => { m.style.width = Math.round(Math.min(1, vals[k] || 0) * 100) + "%"; });
    }
  }
  st.frames++;
  if (now - st.fpsT > 500) { st.fpsShown = Math.round(st.frames * 1000 / (now - st.fpsT || 1)); st.frames = 0; st.fpsT = now; ui.counter.textContent = `${st.fpsShown} fps · ${st.res || "—"}`; }
}

/** Para las pruebas y la IA por MCP. */
export const studioState = () => ({ open: st.open, name: st.name, error: st.error, params: { ...st.params }, inputs: st.isf?.inputs.map(i => i.name) || [], sel: st.sel, fps: st.fpsShown, res: st.res });
export function studioSetCode(code, name) { compile(code, name || st.name); if (st.open) { if (ui.nameIn) ui.nameIn.value = st.name; paintSide(); paintMsg(); } return st.error; }
