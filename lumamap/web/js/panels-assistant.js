// web/js/panels-assistant.js
// 🧠 AI MAPPING ASSISTANT (pestaña «Asistente», también en el modo simple).
// No es un chat: es una capa de ayuda encima de la app. Arriba el estado de la
// IA, luego «¿Qué quieres hacer?» con 8 accesos, las acciones sugeridas por el
// analizador y, en segundo plano, el campo para escribir. Todo lo que propone la
// IA son acciones de la lista blanca con [Aplicar] [Cancelar].
// Sin IA (sin Ollama, sin internet…) todo sigue funcionando con reglas.
import { h, section, row, btn, slider, toggle, hint, toast, dialog, closeDialog, confirmDlg } from "./ui.js";
import { AIEngine, MSG } from "./ai/providers.js";
import { validateAction, applyAction } from "./ai/actions.js";
import { AREAS, analyzeProject } from "./ai/analyzer.js";
import { Academy, LEVELS } from "./ai/academy.js";
import { coachChanged, coachTick, openChapters } from "./coach.js";
import { tutorialOn, setTutorial } from "./tutorial.js";
import { planChanges, applyPlan, planFromSong } from "./ai/showplan.js";
import { analyzeFile } from "./ai/songanalysis.js";
import { MODEL_TIERS, ADVANCED_MODELS } from "./ai/hardware.js";
import { searchKnowledge } from "./ai/knowledge.js";
import { HELP } from "./ai/commands.js";

const ui = { log: [], busy: false, card: null, brief: "" };
const LOG_KEY = "lumamap:ai-log";

/** Motor y academia (uno por app). */
export function aiOf(app) {
  if (!app.ai) {
    app.ai = new AIEngine(app);
    app.academy = new Academy(app);
    app.academy.onChange = () => { paintAcademy(app); if (app.S.tab === "assistant") app.renderPanel(); };
    // El resaltado del tutorial sigue al botón aunque el panel se redibuje.
    setInterval(() => { try { coachTick(app); } catch {} }, 700);
    if (app.ai.settings.saveConversations) { try { ui.log = JSON.parse(localStorage.getItem(LOG_KEY) || "[]"); } catch {} }
  }
  return app.ai;
}
function remember(app) {
  if (!app.ai.settings.saveConversations) return;
  try { localStorage.setItem(LOG_KEY, JSON.stringify(ui.log.slice(-40).map(m => ({ who: m.who, text: m.text })))); } catch {}
}

/* ---------------- Aplicar acciones (siempre con el usuario) ---------------- */
async function applyProposal(app, v, card) {
  if (!v.ok) return;
  if (v.critical && !(await confirmDlg("Confirmar cambio", v.text + ". ¿Aplicar?", "Aplicar", "danger"))) return;
  try {
    const res = await applyAction(app, v);
    toast("✓ " + res);
    if (card) { card.classList.add("done"); card.querySelector(".pbtns")?.replaceChildren(h("span", { class: "ok" }, "✓ " + res)); }
  } catch (e) { toast(e.message, "err"); }
}
/** Ejecuta un «arreglo» del analizador: acción, pestaña o lección. */
export async function runFix(app, fix) {
  if (!fix) return;
  if (fix.action) {
    const v = validateAction(app, { action: fix.action, parameters: fix.parameters || {} });
    if (!v.ok) return toast(v.error, "err");
    return applyProposal(app, v);
  }
  if (fix.surface) app.select(fix.surface);
  if (fix.tab) { if (["tracking", "control", "perf"].includes(fix.tab)) app.setPro(true); if (app.S.tab !== fix.tab) app.openTab(fix.tab); }
  if (fix.lesson) { aiOf(app); app.academy.start(fix.lesson); }
}
function proposalCard(app, v) {
  const card = h("div", { class: `prop ${v.ok ? "" : "bad"} ${v.critical ? "crit" : ""}` },
    h("span", { class: "ptext" }, v.ok ? v.text : `No se puede: ${v.error}`),
    v.critical ? h("small", { class: "pcrit" }, "Cambio importante: se pedirá confirmación") : null);
  if (v.ok) card.append(h("div", { class: "pbtns" },
    btn({ label: "Aplicar", kind: "primary small", onClick: () => applyProposal(app, v, card) }),
    btn({ label: "Cancelar", kind: "small", onClick: () => { card.classList.add("done"); card.querySelector(".pbtns").replaceChildren(h("span", {}, "Cancelado")); } })));
  return card;
}

/* ---------------- Conversación ---------------- */
async function send(app, text, redraw) {
  text = String(text || "").trim();
  if (!text || ui.busy) return;
  const ai = aiOf(app);
  ui.busy = true; ui.log.push({ who: "user", text }); redraw();
  try {
    const history = ui.log.filter(m => m.who === "user" || m.who === "ai").slice(-6).map(m => ({ role: m.who === "user" ? "user" : "assistant", content: m.text }));
    const r = await ai.chat(text, history.slice(0, -1));
    if (r.reply) ui.log.push({ who: "ai", text: r.reply, src: r.source });
    if (r.proposals?.length) ui.log.push({ who: "props", props: r.proposals });
    if (ai.notice) ui.log.push({ who: "notice", text: ai.notice });
    if (r.intent) await runIntent(app, r.intent, text);
    if (!r.reply && !r.proposals?.length && !r.intent) ui.log.push({ who: "ai", text: HELP });
  } catch (e) { ui.log.push({ who: "notice", text: MSG.generic }); console.warn(e); }
  finally { ui.busy = false; if (ui.log.length > 80) ui.log.splice(0, ui.log.length - 80); remember(app); redraw(); }
}
async function runIntent(app, intent, text = "") {
  const ai = aiOf(app);
  if (intent === "show") { ui.brief = text; await makeShow(app, text); }
  else if (intent === "songshow") ui.card = { kind: "song-start" };
  else if (intent === "diagnose") ui.card = { kind: "health", data: await ai.diagnose(text) };
  else if (intent === "optimize") ui.card = { kind: "health", data: await ai.optimize(), title: "Optimizar el proyecto" };
  else if (intent === "automap") ui.card = { kind: "automap-start" };
  app.renderPanel();
}
async function makeShow(app, text) {
  const plan = await aiOf(app).showPlan(text || "Show de 3 minutos que reaccione a la música con cambios de luces");
  ui.card = { kind: "show", data: plan };
}

/* ---------------- Tarjetas de resultado ---------------- */
function healthCard(app, data, title = "Salud del proyecto") {
  const sc = data.scores, color = (v) => v >= 85 ? "ok" : v >= 60 ? "warn" : "bad";
  const wrap = h("div", { class: "aicard" }, h("div", { class: "row" }, h("b", {}, title), h("span", { class: "grow" }),
    h("span", { class: `score big ${color(sc.total)}` }, `${sc.total}/100`)));
  wrap.append(h("div", { class: "scores" }, ...AREAS.filter(([k]) => sc[k] !== null).map(([k, label]) =>
    h("div", { class: "sc" }, h("small", {}, label), h("i", {}, h("b", { class: color(sc[k]), style: { width: sc[k] + "%" } })), h("span", {}, String(sc[k]))))));
  if (!data.issues.length) wrap.append(hint("Sin problemas detectados."));
  for (const it of data.issues.slice(0, 8)) wrap.append(h("div", { class: `issue ${it.level}` },
    h("b", {}, (it.level === "error" ? "⛔ " : it.level === "warn" ? "⚠️ " : "ℹ️ ") + it.title), h("small", {}, it.text),
    it.fix ? btn({ label: it.fix.label || "Arreglar", kind: "small", onClick: () => runFix(app, it.fix) }) : null));
  return wrap;
}
function showCard(app, plan) {
  const wrap = h("div", { class: "aicard" }, h("b", {}, "🎬 " + plan.title), h("small", { class: "dim" }, ` · plan por ${plan.source}`));
  const tb = h("div", { class: "plan" });
  for (const s of plan.sections) tb.append(h("div", { class: "psec" },
    h("b", {}, s.name), h("span", {}, `${Math.floor(s.seconds / 60)}:${String(s.seconds % 60).padStart(2, "0")} · ${s.bars} compases`),
    h("small", {}, `${s.animation} · transición ${s.transition}${s.lights ? " · luces: " + s.lights : ""}${s.audio ? " · ♪ audio" : ""}`)));
  wrap.append(tb, h("p", { class: "hint" }, "Al aplicar:"), h("ul", { class: "changes" }, ...planChanges(plan).map(c => h("li", {}, c))),
    row(btn({ label: "Aplicar plan", kind: "primary", onClick: async () => {
      if (!(await confirmDlg("Aplicar el plan de show", planChanges(plan).join(". ") + ".", "Aplicar", "primary"))) return;
      toast(applyPlan(app, plan)); ui.card = null; app.renderPanel();
    } }), btn({ label: "Cancelar", onClick: () => { ui.card = null; app.renderPanel(); } })));
  return wrap;
}

/* ---------------- Show automático con una canción ---------------- */
function pickSong(app) {
  const input = h("input", { type: "file", accept: "audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac" });
  input.addEventListener("change", () => { if (input.files[0]) useSong(app, input.files[0]); });
  input.click();
}
/** Una canción (elegida o soltada sobre la ventana) → plan de show automático en el Asistente. */
export async function useSong(app, f) {
  {
    if (app.S.tab !== "assistant") app.openTab("assistant");
    ui.card = { kind: "song-busy", name: f.name }; app.renderPanel();
    try {
      const song = await analyzeFile(f);
      app.actions.loadSong(f);
      const plan = planFromSong(song, f.name.replace(/\.[^.]+$/, ""), { lights: (app.dmx?.lights() || []).length > 0 });
      ui.card = { kind: "song", data: plan, song };
    } catch (e) { ui.card = null; toast("No se pudo leer la canción: " + (e.message || e), "err"); }
    app.renderPanel();
  }
}
function songCard(app, plan, song) {
  const fmt = (v) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, "0")}`;
  const COL = { INTRO: "#5a6cff", BUILD: "#ffb000", DROP: "#ff2d55", BREAK: "#34c759", CLIMAX: "#ff00aa", OUTRO: "#8e9ab0" };
  // Línea de tiempo de la canción: cada parte con su color y su energía.
  const bar = h("div", { class: "songbar" }, ...plan.sections.map(s => h("i", { title: `${s.name} ${fmt(s.start)}`, style: { flex: String(s.seconds), background: COL[s.name] || "#666", opacity: String(0.45 + s.energy * 0.55) } }, h("b", {}, s.name))));
  const wrap = h("div", { class: "aicard" }, h("b", {}, "🎵 " + plan.title), h("small", { class: "dim" }, ` · ${fmt(song.duration)} · ${plan.sections.length} partes`), bar);
  const tb = h("div", { class: "plan" });
  for (const s of plan.sections) tb.append(h("div", { class: "psec" }, h("b", {}, s.name), h("span", {}, `${fmt(s.start)} → ${fmt(s.start + s.seconds)}`),
    h("small", {}, `${s.animation} · ${s.transition}${s.lights ? " · luces: " + s.lights : ""}${s.audio ? " · ♪ reacciona al ritmo" : ""}`)));
  wrap.append(tb, hint("Al aplicar se crean las escenas (las tuyas no se tocan) y empieza la canción: cada escena entra en su segundo exacto y todo sigue el ritmo."),
    row(btn({ label: "Aplicar y reproducir", ic: "play", kind: "primary", onClick: () => {
      const P = app.S.project, first = P.scenes.length;
      toast(applyPlan(app, plan));
      const ids = P.scenes.slice(first).map(x => x.id);
      app.actions.playSongShow(ids, plan.sections.map(x => x.start));
      ui.card = { kind: "song-playing" }; app.renderPanel();
    } }), btn({ label: "Otra canción", onClick: () => pickSong(app) }), btn({ label: "Cancelar", onClick: () => { app.actions.stopSong(); ui.card = null; app.renderPanel(); } })));
  return wrap;
}

/* ---------------- Auto Map ---------------- */
const MAXW = 480;
function imageDataOf(src, w0, h0) {
  const k = Math.min(1, MAXW / Math.max(w0, h0)), w = Math.max(16, Math.round(w0 * k)), hh = Math.max(16, Math.round(h0 * k));
  const c = document.createElement("canvas"); c.width = w; c.height = hh;
  const ctx = c.getContext("2d", { willReadFrequently: true }); ctx.drawImage(src, 0, 0, w, hh);
  return ctx.getImageData(0, 0, w, hh);
}
async function autoMapFrom(app, kind) {
  let img;
  try {
    if (kind === "camera") {
      const { getCamera } = await import("./sources.js");
      const cam = await getCamera(app.S.project.settings.interactive?.camId || "default");
      const v = cam.el;
      for (let i = 0; i < 30 && !v.videoWidth; i++) await new Promise(r => setTimeout(r, 100));
      img = imageDataOf(v, v.videoWidth, v.videoHeight);
    } else {
      const [file] = await app.pickFiles("#filePhoto");
      if (!file) return;
      const bmp = await createImageBitmap(file);
      img = imageDataOf(bmp, bmp.width, bmp.height); bmp.close?.();
    }
  } catch (e) { return toast("No se pudo leer la imagen: " + (e.message || e), "err"); }
  toast("Analizando la imagen…");
  const res = await aiOf(app).vision(img);
  app.S.autoMap = res.surfaces;
  ui.card = { kind: "automap", data: res };
  app.changed(); app.renderPanel();
}
function applyAutoMap(app, edit) {
  const P = app.S.project, list = app.S.autoMap || [];
  import("./model.js").then(M => {
    let first = null;
    list.forEach((s, i) => {
      const q = M.createQuad({ name: `${s.label || "Detectada"} ${i + 1}`, corners: s.points.map(([x, y]) => [x * P.width, y * P.height]) });
      M.addSurface(P, q, { type: "gen", gen: "calib" });
      first = first || q.id;
    });
    app.S.autoMap = null; ui.card = null;
    if (first) app.select(first);
    app.changed({ panel: true }); app.commit();
    if (edit) app.openTab("shape");
    toast(`${list.length} superficie(s) creadas · corrige las esquinas si hace falta`);
  });
}
function autoMapCard(app, res) {
  const n = res.surfaces.length;
  return h("div", { class: "aicard" }, h("b", {}, n ? `Detecté ${n} superficie${n > 1 ? "s" : ""}.` : "No encontré superficies claras."),
    h("small", { class: "dim" }, ` · ${res.source}`),
    hint(n ? "Se ven punteadas en el escenario. Aplícalas y luego ajusta las esquinas a mano si hace falta." : "Prueba con otra foto con buen contraste, tomada desde donde está el proyector."),
    row(n ? btn({ label: "Aplicar", kind: "primary", onClick: () => applyAutoMap(app, false) }) : null,
      n ? btn({ label: "Editar", onClick: () => applyAutoMap(app, true) }) : null,
      btn({ label: "Cancelar", onClick: () => { app.S.autoMap = null; ui.card = null; app.changed(); app.renderPanel(); } })));
}

/* ---------------- Academia ---------------- */
function academyList(app) {
  const A = app.academy;
  return h("div", { class: "aicard" }, h("b", {}, "🎓 Academia de video mapping"),
    h("div", { class: "row" }, btn({ label: A.saved() ? "▶ Continuar el tutorial con Luma" : "▶ Tutorial con Luma (todo, paso a paso)", kind: "primary", onClick: () => { ui.card = null; A.startCourse(); app.renderPanel(); } }),
      btn({ label: "📚 Capítulos", kind: "small", onClick: () => openChapters(app) })), hint("Lecciones paso a paso: el asistente te dice una cosa y espera a que la hagas. La 11 enseña los nodos y las señales (como TouchDesigner) y la 12 los efectos de cámara y filtros."),
    toggle({ label: "Tutorial guiado", hint: "Consejos la primera vez que abres algo nuevo (nodos, señales, Mi panel, efectos de cámara). Apagado: no sale nada.", value: tutorialOn(), onChange: (v) => { setTutorial(v, app); app.renderPanel(); } }),
    h("div", { class: "lessons" }, ...LEVELS.map(L => h("button", { class: `lesson ${A.done.has(L.level) ? "done" : ""}`, onclick: () => { A.start(L.level); ui.card = null; app.renderPanel(); } },
      h("b", {}, `${A.done.has(L.level) ? "✓" : L.level}`), h("span", {}, L.title), h("small", {}, `${L.steps.length} pasos`)))));
}
/** Tarjeta del tutorial (Luma, coach.js). */
function paintAcademy(app) { coachChanged(app); }

/* ---------------- IA local: instalar y descargar con un toque ---------------- */
const pull = { model: "", phase: "", done: 0, total: 0, error: "", retries: 0, speed: 0, samples: [] };
const GBf = (b) => (b / 1073741824).toFixed(1).replace(".", ",") + " GB";
const mins = (s) => s < 90 ? "menos de 2 min" : s < 3600 ? `~${Math.round(s / 60)} min` : `~${(s / 3600).toFixed(1).replace(".", ",")} h`;
/** Texto del progreso de la descarga, según la fase en la que va Ollama. */
export function pullText(P = pull) {
  if (P.error) return P.error;
  if (P.phase === "success") return `✓ ${P.model} descargado e instalado`;
  if (P.phase === "verify") return `Comprobando que la descarga de ${P.model} está bien… (1-2 minutos, es normal que la barra no se mueva)`;
  if (P.phase === "write") return `Instalando ${P.model}…`;
  if (P.phase === "retry") return `La descarga se paró: continuando sola donde iba… (reintento ${P.retries})`;
  if (P.phase === "restart") return "La descarga seguía sin avanzar: reiniciando la IA (Ollama) y continuando donde iba…";
  if (P.total) {
    const pct = Math.min(99, Math.floor(P.done / P.total * 100));
    const rate = P.speed > 0 ? ` · ${(P.speed / 1048576).toFixed(1).replace(".", ",")} MB/s · quedan ${mins((P.total - P.done) / P.speed)}` : "";
    return `Descargando ${P.model}: ${pct} % (${GBf(P.done)} de ${GBf(P.total)})${rate}`;
  }
  return `Preparando la descarga de ${P.model}… (LumaMap sigue funcionando)`;
}
/** Velocidad media de los últimos ~10 s. */
function trackSpeed(done) {
  const now = performance.now();
  pull.samples.push([now, done]);
  while (pull.samples.length > 2 && now - pull.samples[0][0] > 10000) pull.samples.shift();
  const [t0, d0] = pull.samples[0];
  if (now - t0 > 1500) pull.speed = Math.max(0, (done - d0) / ((now - t0) / 1000));
}
/**
 * Descarga la IA recomendada (o la indicada) y la deja lista. Sigue aunque cierres el
 * panel; si LumaMap se cierra a medias, la próxima vez continúa sola donde iba.
 */
export async function downloadModel(app, model, { quiet = false } = {}) {
  const ai = aiOf(app);
  if (ai.pulling) return;
  model = model || ai.recommended().model || "qwen3:4b";
  Object.assign(pull, { model, phase: "", done: 0, total: 0, error: "", retries: 0, speed: 0, samples: [] });
  const repaint = () => { document.querySelectorAll(".aipull").forEach(el => el.replaceWith(pullBox(app))); };
  ai.setSettings({ pullPending: model });
  repaint();
  if (!quiet) toast(`⬇ Descargando la IA (${model}) una sola vez. Puedes seguir usando LumaMap.`);
  try {
    await ai.pullModel(model, (p) => {
      pull.phase = p.phase || (p.status === "success" ? "success" : pull.phase); pull.retries = p.retries || pull.retries;
      if (p.total) { pull.total = p.total; pull.done = p.completed || 0; trackSpeed(pull.done); }
      repaint();
    });
    ai.setSettings({ pullPending: "" });
    toast(`🧠 IA local lista · ${model}. Ya puedes escribirle al asistente.`);
  } catch (e) {
    pull.error = e.message || String(e);
    if (/cancelad/i.test(pull.error)) ai.setSettings({ pullPending: "" });
    toast(pull.error, "err");
  }
  repaint();
  if (app.S.tab === "assistant") app.renderPanel();
}
/**
 * Windows sin Ollama: lo instala (instalador oficial con firma comprobada, en silencio),
 * lo abre y descarga la IA. Todo con un toque.
 */
const inst = { busy: false, phase: "", done: 0, total: 0, error: "" };
export async function installAll(app) {
  const ai = aiOf(app), D = globalThis.LumaDesktop?.ai;
  if (inst.busy || !D?.ollamaInstall) return;
  Object.assign(inst, { busy: true, phase: "download", done: 0, total: 0, error: "" });
  const repaint = () => { document.querySelectorAll(".aipull").forEach(el => el.replaceWith(pullBox(app))); };
  const off = D.onInstallProgress?.((p) => { Object.assign(inst, { phase: p.phase, done: p.completed || 0, total: p.total || 0 }); repaint(); });
  repaint();
  toast("⬇ Instalando la IA gratis (Ollama). Puedes seguir usando LumaMap.");
  let r;
  try { r = await D.ollamaInstall(); } finally { off?.(); inst.busy = false; }
  if (!r?.ok) {
    inst.error = r?.error === "bad-signature" ? "El instalador descargado no tiene la firma oficial de Ollama: por seguridad no se ha ejecutado. Instálalo desde ollama.com (se abre ahora)."
      : r?.error === "cancelled" ? "Instalación cancelada." : "No se pudo instalar Ollama solo (" + (r?.error || "error") + "). Instálalo desde ollama.com y LumaMap hará el resto.";
    if (r?.error === "bad-signature") window.open("https://ollama.com/download", "_blank");
    toast(inst.error, "err"); repaint(); return;
  }
  ai.startTried = false;
  const st = (await ai.refresh({ force: true })).local || {};
  repaint();
  if (st.code === "noModels" || (st.available && !ai.settings.model && !st.models?.some(m => m.name === ai.recommended().model) && !st.models?.length)) downloadModel(app);
  else if (st.available) toast(`🧠 IA local lista · ${st.model}`);
}
function installText() {
  if (inst.error) return inst.error;
  if (inst.phase === "verify") return "Comprobando la firma digital del instalador oficial…";
  if (inst.phase === "install") return "Instalando Ollama… (1-2 minutos)";
  if (inst.phase === "start") return "Abriendo Ollama…";
  return inst.total ? `Descargando Ollama: ${Math.floor(inst.done / inst.total * 100)} % (${GBf(inst.done)} de ${GBf(inst.total)})` : "Descargando Ollama…";
}

/** Caja con el estado de la IA local y el siguiente paso (un solo botón). */
export function pullBox(app) {
  const ai = aiOf(app), st = ai.state.local || {}, tier = ai.recommended();
  const box = h("div", { class: "aipull aicard soft" });
  const add = (...xs) => box.append(...xs.filter(Boolean));   // append() escribiría «null»
  if (ai.pulling) {
    const pct = pull.total ? pull.done / pull.total : 0;
    add(h("p", {}, pullText()), h("div", { class: "pbar" }, h("i", { style: `width:${Math.round(pct * 100)}%` })),
      globalThis.LumaDesktop?.ai?.pullCancel ? btn({ label: "Cancelar", kind: "small", onClick: () => ai.cancelPull() }) : null);
    return box;
  }
  if (st.available) { add(h("p", {}, `✓ IA local lista · ${st.model}${st.autoStarted ? " (Ollama se abrió solo)" : ""}`)); return box; }
  const size = MODEL_TIERS.find(t => t.model === tier.model)?.size || "";
  if (st.code === "noModels" || st.code === "noModel") {
    add(h("p", {}, `Ollama está listo. Falta descargar la IA una sola vez (luego funciona sin internet). Para tu equipo: ${tier.model || "qwen3:4b"}${size ? " · " + size : ""}.`),
      pull.error ? h("p", { class: "warn" }, pull.error) : null,
      row(btn({ label: "⬇ Descargar la IA", kind: "primary", onClick: () => downloadModel(app) }),
        st.code === "noModel" && st.models?.length ? btn({ label: "Usar la que ya tengo", kind: "small", onClick: async () => { ai.setSettings({ model: "" }); await ai.refresh({ force: true }); app.renderPanel(); } }) : null));
    return box;
  }
  if (inst.busy) {
    add(h("p", {}, installText()), h("div", { class: "pbar" }, h("i", { style: `width:${inst.total ? Math.round(inst.done / inst.total * 100) : inst.phase === "download" ? 2 : 100}%` })));
    return box;
  }
  if (st.code === "notInstalled" && globalThis.LumaDesktop?.ai?.ollamaInstall && /Windows/.test(navigator.userAgent)) {
    add(h("p", {}, "La IA local es gratis y funciona sin internet. LumaMap la instala sola: Ollama (instalador oficial) y la IA para tu equipo (unos 3-6 GB, una sola vez)."),
      inst.error ? h("p", { class: "warn" }, inst.error) : null,
      row(btn({ label: "⬇ Instalar la IA (todo automático)", kind: "primary", onClick: () => installAll(app) }),
        btn({ label: "Ya lo instalé: comprobar", kind: "small", onClick: async () => { ai.startTried = false; await ai.refresh({ force: true }); app.renderPanel(); document.querySelectorAll(".aipull").forEach(el => el.replaceWith(pullBox(app))); } })));
    return box;
  }
  if (st.code === "notInstalled") {
    add(h("p", {}, globalThis.LumaNative
      ? "La IA local va en un PC con Ollama de tu misma red Wi-Fi (en Ajustes de la IA, «Dirección de Ollama»)."
      : "Instala Ollama (gratis) desde ollama.com. Después no hace falta nada más: LumaMap lo abre solo y descarga la IA con un toque."),
      row(globalThis.LumaNative ? null : btn({ label: "Abrir ollama.com", kind: "small", onClick: () => window.open("https://ollama.com/download", "_blank") }),
        btn({ label: "Ya lo instalé: comprobar", kind: "small", onClick: async () => { ai.startTried = false; await ai.refresh({ force: true }); app.renderPanel(); document.querySelectorAll(".aipull").forEach(el => el.replaceWith(pullBox(app))); } })));
    return box;
  }
  add(h("p", {}, st.reason || MSG.generic), btn({ label: "Comprobar de nuevo", kind: "small", onClick: async () => { ai.startTried = false; await ai.refresh({ force: true }); app.renderPanel(); document.querySelectorAll(".aipull").forEach(el => el.replaceWith(pullBox(app))); } }));
  return box;
}

/* ---------------- Ajustes: Inteligencia / IA ---------------- */
export async function aiSettings(app) {
  const ai = aiOf(app), s = { ...ai.settings };
  await ai.refresh({ force: true });
  const hw = ai.hw || {}, tier = ai.recommended(), st = ai.state;
  const models = st.local?.models || [];
  const modelSel = h("select", { class: "text-in" }, h("option", { value: "" }, "Automático (el recomendado que tengas)"),
    ...models.map(m => h("option", { value: m.name, selected: m.name === s.model }, `${m.name}${m.params ? " · " + m.params : ""}`)));
  modelSel.addEventListener("change", () => { s.model = modelSel.value; });
  const ep = h("input", { class: "text-in", value: s.endpoint }); ep.addEventListener("change", () => { s.endpoint = ep.value.trim() || "http://localhost:11434"; });
  const provSel = h("select", { class: "text-in" }, ...[["auto", "Automático (local → remota → sin IA)"], ["local", "Solo IA local (Ollama)"], ["remote", "Solo IA remota (Claude)"], ["none", "Sin IA (reglas y guía)"]].map(([v, l]) => h("option", { value: v, selected: v === s.provider }, l)));
  provSel.addEventListener("change", () => { s.provider = provSel.value; });
  const T = (label, k, hintText) => toggle({ label, hint: hintText, value: !!s[k], onChange: (v) => { s[k] = v; } });
  const localTxt = st.local?.available ? `✓ Ollama ${st.local.version || ""} en marcha · ${models.length} modelo(s) · se usará ${st.local.model}` : `✗ ${st.local?.reason || MSG.notInstalled}`;
  const content = h("div", { class: "aiset" },
    h("h4", { class: "res-group" }, "Diagnóstico del equipo"),
    h("div", { class: "perf" }, ...[["Sistema", hw.os || "—"], ["CPU", hw.cpu ? `${hw.cpu} · ${hw.cores} núcleos` : `${hw.cores || "?"} núcleos`], ["RAM", hw.ramGB ? hw.ramGB + " GB" + (hw.exact ? "" : " (aprox.)") : "desconocida"],
      ["GPU", hw.gpu || "desconocida"], ["VRAM", hw.vramGB ? hw.vramGB + " GB" : "desconocida"], ["Modo recomendado", `${tier.label}${tier.model ? " · " + tier.model + " (" + tier.size + ")" : ""}`]].map(([k, v]) => h("div", { class: "pc" }, h("small", {}, k), h("b", {}, v)))),
    hint(tier.note + " Si el modelo no puede ejecutarse, LumaMap sigue funcionando sin IA."),
    h("h4", { class: "res-group" }, "IA local (Ollama) · gratis y sin internet"),
    h("p", { class: `lstate ${st.local?.available ? "ok" : "warn"}` }, h("i"), localTxt),
    st.local?.available && !ai.pulling ? null : pullBox(app),
    globalThis.LumaNative && !st.local?.available ? hint("En Android: Ollama va en un PC de tu misma red Wi-Fi. En ese PC permite conexiones de la red (variable OLLAMA_HOST=0.0.0.0) y abajo, en «Dirección de Ollama», escribe http://IP-del-PC:11434.") : null,
    row(btn({ label: "Comprobar de nuevo", ic: "restart", kind: "small", onClick: async () => { ai.startTried = false; ai.setSettings({ endpoint: s.endpoint }); closeDialog(); aiSettings(app); } }),
      st.local?.available && tier.model && !models.some(m => m.name === tier.model) ? btn({ label: `Descargar ${tier.model} (recomendada)`, kind: "small", onClick: () => downloadModel(app, tier.model) }) : null),
    hint("¿Prefieres la terminal? Es lo mismo que «ollama pull " + (tier.model || "qwen3:4b") + "». No hace falta «ollama launch»: eso abre otros programas (como Claude Code), no LumaMap."),
    h("label", { class: "field" }, h("span", { class: "lab" }, "Modelo"), modelSel),
    hint(`Recomendados: ${MODEL_TIERS.filter(t => t.model).map(t => `${t.model} (${t.label.toLowerCase()})`).join(", ")}. Avanzado: ${ADVANCED_MODELS.map(m => m.model + " — " + m.note).join(" ")}`),
    h("label", { class: "field" }, h("span", { class: "lab" }, "Dirección de Ollama"), ep),
    slider({ label: "Temperatura (creatividad)", min: 0, max: 1, step: 0.05, value: s.temperature, def: 0.3, fmt: (v) => v.toFixed(2), onInput: (v) => { s.temperature = v; } }),
    slider({ label: "Tamaño de contexto", min: 2048, max: 32768, step: 1024, value: s.contextSize, def: 8192, fmt: (v) => Math.round(v / 1024) + "K", onInput: (v) => { s.contextSize = Math.round(v); } }),
    h("h4", { class: "res-group" }, "General"),
    T("IA activada", "enabled", "Desactívala y el asistente funciona solo con reglas y la guía"),
    h("label", { class: "field" }, h("span", { class: "lab" }, "Proveedor"), provSel),
    T("Sugerencias automáticas", "autoSuggestions"), T("Visión (analizar imágenes con IA)", "vision", "Necesita un modelo de visión en Ollama, p. ej. qwen2.5vl"),
    h("h4", { class: "res-group" }, "Privacidad"),
    T("Permitir IA local", "allowLocal", "Solo habla con este equipo o tu red local"),
    T("Permitir IA remota", "allowRemote", "Claude por internet (desactivada por defecto)"),
    T("Permitir análisis de imágenes", "allowImages"),
    T("Permitir enviar datos del proyecto a la IA remota", "allowProjectData", "Nombres de superficies, medios y escenas"),
    T("Guardar conversaciones en este equipo", "saveConversations"),
    globalThis.LumaDesktop?.ai ? btn({ label: "Clave de la IA remota (Claude)…", kind: "small", onClick: () => configureKey(app) }) : hint(globalThis.LumaNative ? "La IA remota (Claude) solo está en la app de Windows: en Android no se puede usar." : "La IA remota está en la app de escritorio."));
  const ok = await dialog({ title: "Inteligencia / IA", content, wide: true, buttons: [{ label: "Cancelar", value: false }, { label: "Guardar", kind: "primary", value: true }] });
  if (!ok) return;
  ai.setSettings(s);
  await ai.refresh({ force: true });
  app.renderPanel();
  toast(ai.statusLine().text);
}
async function configureKey(app) {
  const input = h("input", { type: "password", class: "text-in", placeholder: "sk-ant-…", autocomplete: "off" });
  setTimeout(() => input.focus(), 50);
  const r = await dialog({ title: "Clave de la API de Claude", content: h("div", {}, hint("Se guarda cifrada en este equipo y solo la usa la app de escritorio. El uso se cobra en tu cuenta de la API. Si Claude no puede responder una petición, la API la reintenta sola con un modelo alternativo."), input),
    buttons: [{ label: "Quitar clave", value: "remove" }, { label: "Cancelar", value: null }, { label: "Guardar", kind: "primary", value: () => input.value }] });
  if (r === null || r === undefined) return;
  const res = await globalThis.LumaDesktop.ai.setKey(r === "remove" ? "" : r);
  toast(res.ok ? (res.removed ? "Clave quitada" : "Clave comprobada y guardada") : res.error, res.ok ? "" : "err");
  await aiOf(app).refresh({ force: true });
}

/* ---------------- ¿Qué hago ahora? ---------------- */
export async function whatNow(app) {
  const ai = aiOf(app);
  const n = ai.next();
  const r = await dialog({ title: "🧠 ¿Qué hago ahora?", content: h("div", { class: "nextstep" }, h("b", {}, n.title), h("p", {}, n.text)),
    buttons: [{ label: "Ver diagnóstico", value: "diag" }, { label: "Cerrar", value: null }, ...(n.fix ? [{ label: "Hacerlo conmigo", kind: "primary", value: "do" }] : [])] });
  if (r === "do") runFix(app, n.fix);
  if (r === "diag") { ui.card = { kind: "health", data: await ai.analyze() }; if (app.S.tab !== "assistant") app.openTab("assistant"); else app.renderPanel(); }
}

/* ---------------- Panel ---------------- */
const QUICK = [
  ["Crear Mapping", "plus", (app) => { if (!app.S.project.surfaces.length) app.academy.start(1); else app.openTab("add"); }],
  ["Configurar Proyector", "project", (app) => { ui.log.push({ who: "ai", text: searchKnowledge("salida proyector", 1)[0]?.text || "" }, { who: "props", props: [validateAction(app, { action: "open_output", parameters: { screen: 1 } })] }); app.renderPanel(); }],
  ["Analizar Superficie", "photo", (app) => { ui.card = { kind: "automap-start" }; app.renderPanel(); }],
  ["Detectar Problemas", "info", async (app) => { ui.card = { kind: "health", data: await app.ai.analyze() }; app.renderPanel(); }],
  ["Aprender Mapping", "help", (app) => { ui.card = { kind: "academy" }; app.renderPanel(); }],
  ["Aprender nodos", "link", (app) => { app.academy.start(11); ui.log.push({ who: "ai", text: searchKnowledge("red de nodos touchdesigner", 1)[0]?.text || "" }); app.renderPanel(); }],
  ["Optimizar Proyecto", "gauge", async (app) => { ui.card = { kind: "health", data: await app.ai.optimize(), title: "Optimizar el proyecto" }; app.renderPanel(); }],
  ["Show con mi canción", "audio", (app) => pickSong(app)],
  ["Crear Show", "scenes", (app) => { ui.card = { kind: "show-start" }; app.renderPanel(); }],
  ["Preguntar a la IA", "ai", () => document.querySelector(".asst-in")?.focus()],
];

const assistantPanel = {
  title: () => "🧠 Asistente",
  render(app) {
    const ai = aiOf(app);
    if (!ai.state.checkedAt) ai.refresh().then(() => { if (app.S.tab === "assistant") app.renderPanel(); });
    const wrap = h("div", { class: "asst" });
    const stl = ai.statusLine();
    wrap.append(h("div", { class: "aistatus" },
      h("p", { class: `lstate ${stl.ok ? "ok" : "warn"}` }, h("i"), h("span", {}, stl.ok ? "IA disponible" : stl.mode),
        h("small", {}, stl.ok ? ` · Modelo: ${stl.model} · Modo: ${stl.mode} · Contexto: proyecto actual` : " · LumaMap funciona normal")),
      btn({ ic: "knob", kind: "icon", title: "Inteligencia / IA (ajustes)", onClick: () => aiSettings(app) })));
    // Primera vez sin IA local: aviso amable, nunca bloquea.
    if (ai.pulling || (!stl.ok && ["noModels", "noModel"].includes(ai.state.local?.code) && ai.settings.allowLocal)) {
      wrap.append(pullBox(app));
    } else if (!stl.ok && ai.state.local?.code === "notInstalled" && !ai.settings.setupDismissed && ai.settings.allowLocal) {
      wrap.append(pullBox(app), row(btn({ label: "Ahora no", kind: "small", onClick: () => { ai.setSettings({ setupDismissed: true }); app.renderPanel(); } })));
    } else if (!stl.ok && stl.why && ai.settings.allowLocal && ai.state.local?.code !== "notInstalled" && ai.state.local?.code !== "off") {
      wrap.append(h("div", { class: "aicard soft" }, h("p", {}, stl.why), row(btn({ label: "Reintentar", kind: "small", onClick: async () => { await ai.refresh({ force: true }); app.renderPanel(); } }), btn({ label: "Configuración", kind: "small", onClick: () => aiSettings(app) }))));
    }

    wrap.append(h("h3", { class: "sub" }, "¿Qué quieres hacer?"),
      h("div", { class: "aiquick" }, ...QUICK.map(([label, ic, fn]) => { const b = btn({ label, ic, kind: "tile", onClick: () => fn(app) }); return b; })));

    // Tarjeta de resultado (diagnóstico, show, auto map, academia).
    const c = ui.card;
    if (c?.kind === "health") wrap.append(healthCard(app, c.data, c.title));
    if (c?.kind === "show") wrap.append(showCard(app, c.data));
    if (c?.kind === "song") wrap.append(songCard(app, c.data, c.song));
    if (c?.kind === "song-start") wrap.append(h("div", { class: "aicard" }, h("b", {}, "🎵 Show automático con tu canción"),
      hint("Elige una canción (mp3, wav, m4a…). La IA escucha el tempo y sus partes (intro, subida, drop…) y monta el show sola."),
      row(btn({ label: "Elegir canción", ic: "audio", kind: "primary", onClick: () => pickSong(app) }), btn({ label: "Cancelar", onClick: () => { ui.card = null; app.renderPanel(); } }))));
    if (c?.kind === "song-busy") wrap.append(h("div", { class: "aicard" }, h("b", {}, "🎵 Escuchando «" + c.name + "»…"), hint("Detectando el tempo y las partes de la canción.")));
    if (c?.kind === "song-playing") { const st = app.actions.songState(); wrap.append(h("div", { class: "aicard" }, h("b", {}, st ? `🎵 Sonando «${st.name}»` : "🎵 Show terminado"),
      row(btn({ label: "Parar la canción", ic: "stop", onClick: () => { app.actions.stopSong(); ui.card = null; app.renderPanel(); } })))); }
    if (c?.kind === "automap") wrap.append(autoMapCard(app, c.data));
    if (c?.kind === "academy") wrap.append(academyList(app));
    if (c?.kind === "automap-start") wrap.append(h("div", { class: "aicard" }, h("b", {}, "Analizar superficie"),
      hint("Perfecto. Primero vamos a detectar la superficie: elige una foto de la pared (mejor desde donde está el proyector) o usa la cámara."),
      row(btn({ label: "Elegir foto", ic: "photo", kind: "primary", onClick: () => autoMapFrom(app, "file") }), btn({ label: "Usar la cámara", ic: "camera", onClick: () => autoMapFrom(app, "camera") }),
        btn({ label: "Cancelar", onClick: () => { ui.card = null; app.renderPanel(); } }))));
    if (c?.kind === "show-start") {
      const ta = h("textarea", { class: "text-in", rows: 3 }); ta.value = ui.brief || "Quiero un show de 5 minutos con visuales que reaccionen a la música y cambios de iluminación.";
      ta.addEventListener("keydown", (e) => e.stopPropagation());
      wrap.append(h("div", { class: "aicard" }, h("b", {}, "🎬 AI Show Director"), hint("Describe el show. Primero verás el plan; nada cambia hasta que lo apliques."), ta,
        row(btn({ label: "Generar plan", kind: "primary", onClick: async (e) => { e.currentTarget.disabled = true; ui.brief = ta.value; await makeShow(app, ta.value); app.renderPanel(); } }),
          btn({ label: "Cancelar", onClick: () => { ui.card = null; app.renderPanel(); } }))));
    }

    // Acciones sugeridas (analizador, sin IA): solo las 3 más importantes.
    if (ai.settings.autoSuggestions && !c) {
      const sug = suggestions(app);
      if (sug.length) wrap.append(h("h3", { class: "sub" }, "Acciones sugeridas"), h("div", { class: "list" }, ...sug.map(it => h("div", { class: "item" },
        h("span", {}, it.title), it.fix ? btn({ label: it.fix.label || "Hacer", kind: "small", onClick: () => runFix(app, it.fix) }) : null))));
    }

    // Conversación (secundaria).
    const log = h("div", { class: "asst-log" });
    for (const m of ui.log.slice(-30)) {
      if (m.who === "props") log.append(h("div", { class: "props" }, ...m.props.map(v => proposalCard(app, v))));
      else log.append(h("div", { class: "asst-msg " + m.who }, m.text, m.src ? h("small", { class: "src" }, " · " + m.src) : null));
    }
    if (ui.busy) log.append(h("div", { class: "asst-msg busy" }, "Pensando…"));
    const input = h("textarea", { class: "text-in asst-in", rows: 2, placeholder: "Escribe lo que quieres hacer…" });
    const redraw = () => { if (app.S.tab === "assistant") app.renderPanel(); };
    const go = () => { const t = input.value; input.value = ""; send(app, t, redraw); };
    input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } });
    wrap.append(...[h("h3", { class: "sub" }, "Preguntar"), ui.log.length ? log : hint("Ejemplos: «crear una superficie», «¿por qué tengo baja velocidad?», «quiero que las luces cambien con el beat», «cuando levante la mano cambia el color a rojo»."),
      h("div", { class: "asst-row" }, input, btn({ label: "Enviar", ic: "play", kind: "primary", disabled: ui.busy, onClick: go })),
      ui.log.length ? btn({ label: "Borrar conversación", kind: "small", onClick: () => { ui.log = []; remember(app); app.renderPanel(); } }) : null].filter(Boolean));
    setTimeout(() => { log.scrollTop = log.scrollHeight; }, 0);
    return wrap;
  },
};
/** Las 3 sugerencias más importantes (síncrono y barato: solo reglas). */
function suggestions(app) {
  try { return analyzeProject(app.ai.context()).issues.filter(i => i.fix).slice(0, 3); } catch { return []; }
}

export const ASSISTANT_PANELS = { assistant: assistantPanel };
export const ASSISTANT_TABS = [{ id: "assistant", label: "Asistente", ic: "ai" }];
