// tests/ai.test.js — AI Mapping Assistant sin red: contexto, analizador, acciones,
// intérprete sin IA, plan de show, hardware y proveedores (Ollama simulado).
import { test, report } from "./harness.js";
import assert from "node:assert/strict";
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const M = await import("../web/js/model.js");
const { buildProjectContext } = await import("../web/js/ai/context.js");
const { analyzeProject, nextStep } = await import("../web/js/ai/analyzer.js");
const { validateAction, applyAction, ACTION_NAMES } = await import("../web/js/ai/actions.js");
const { parseCommand } = await import("../web/js/ai/commands.js");
const { planFromRules, normalizePlan } = await import("../web/js/ai/showplan.js");
const { recommendTier, pickModel } = await import("../web/js/ai/hardware.js");
const { AIEngine, parseModelJson, MSG, DEFAULT_SETTINGS, pullError } = await import("../web/js/ai/providers.js");
const { searchKnowledge } = await import("../web/js/ai/knowledge.js");

/** App mínima: proyecto real y las acciones del editor que usan las acciones de la IA. */
function makeApp(project = M.createProject()) {
  const app = { S: { project, sel: null, pro: false }, changed() {}, commit() {}, commitSoon() {}, select(id) { app.S.sel = id; }, openTab() {}, setPro() {} };
  app.actions = {
    addShape(kind) { const s = M.SHAPES[kind].make(500, 500, 200); M.addSurface(app.S.project, s); app.S.sel = s.id; },
    addMesh() { this.addShape("rect"); },
    remove(id) { M.removeSurface(app.S.project, id); },
    addScene() { const c = M.duplicateScene(app.S.project, app.S.project.sceneId); app.S.project.sceneId = c.id; },
    applyResolution(w, h) { app.S.project.width = w; app.S.project.height = h; return `Resolución ${w}×${h}`; },
    goScene(id) { app.S.project.sceneId = id; }, stepScene() {}, setBpm() {},
  };
  return app;
}
const withSurfaces = (n) => { const app = makeApp(); for (let i = 0; i < n; i++) app.actions.addShape("rect"); return app; };

console.log("== AI Mapping Assistant ==");

await test("ProjectContext: refleja el proyecto real (superficies, contenido, máscaras, medios, escenas) sin inventar", () => {
  const app = withSurfaces(2);
  const P = app.S.project;
  P.media.push({ id: "med1", name: "fachada.mp4", kind: "video", width: 3840, height: 2160, duration: 30, size: 50e6 });
  M.lookOf(M.currentScene(P), P.surfaces[0].id).source = { ...M.DEFAULT_SOURCE(), type: "media", mediaId: "med1" };
  const ctx = buildProjectContext(app);
  assert.equal(ctx.surfaces.length, 2);
  assert.deepEqual(ctx.surfaces.map(s => s.content.kind), ["video", "calibration"]);
  assert.equal(ctx.media[0].used, true); assert.equal(ctx.scenes.length, 1);
  assert.equal(ctx.dmx.lights, 0); assert.equal(ctx.performance, null, "sin datos de rendimiento no se inventan");
});

await test("Analizador: proyecto vacío → crear superficie es el siguiente paso; 4 superficies sin máscaras → recomendación", () => {
  const empty = buildProjectContext(makeApp());
  const a = analyzeProject(empty);
  assert.equal(a.issues[0].id, "no-surfaces");
  const n = nextStep(empty, a);
  assert.equal(n.fix.action, "create_surface");
  const ctx = buildProjectContext(withSurfaces(4));
  const b = analyzeProject(ctx);
  assert.ok(b.issues.some(i => i.id === "no-masks" && /4 superficies/.test(i.title)));
  assert.ok(b.issues.some(i => i.id === "calib-content"));
  assert.ok(b.issues.some(i => i.id === "no-output"));
  for (const v of Object.values(b.scores)) assert.ok(v === null || (v >= 0 && v <= 100));
});

await test("Analizador: video 4K con salida 1080p, recurso que falta, rendimiento bajo y luces en modo práctica", () => {
  const app = withSurfaces(2), P = app.S.project, sc = M.currentScene(P);
  P.media.push({ id: "m4k", name: "grande.mp4", kind: "video", width: 3840, height: 2160 });
  sc.looks[P.surfaces[0].id].source = { ...M.DEFAULT_SOURCE(), type: "media", mediaId: "m4k" };
  sc.looks[P.surfaces[1].id].source = { ...M.DEFAULT_SOURCE(), type: "media", mediaId: "borrado" };
  app.perf = () => ({ fps: 20, refreshHz: 60, frameMs: 50, dropped: 400, seconds: 10, preview: { scale: 1 }, videos: [], outputs: [1] });
  const ids = analyzeProject(buildProjectContext(app)).issues.map(i => i.id);
  for (const id of ["big-video", "missing-media", "low-fps"]) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes("no-output"), "con una salida abierta no avisa");
  const low = analyzeProject(buildProjectContext(app)).issues.find(i => i.id === "low-fps");
  assert.deepEqual(low.fix, { action: "set_preview", parameters: { scale: 0.75 }, label: "Bajar la vista previa" });
});

await test("Acciones: lista blanca, parámetros validados, críticas marcadas y nada se ejecuta sin aplicar", async () => {
  const app = withSurfaces(1);
  assert.ok(ACTION_NAMES.length >= 25);
  assert.equal(validateAction(app, { action: "rm -rf /", parameters: {} }).ok, false);
  assert.equal(validateAction(app, { action: "eval", parameters: { code: "alert(1)" } }).ok, false);
  assert.match(validateAction(app, { action: "set_resolution", parameters: { width: 10, height: 10 } }).error, /entre 64/);
  assert.equal(validateAction(app, { action: "set_animation", parameters: { surface: "all", name: "No existe" } }).ok, false);
  const del = validateAction(app, { action: "delete_surface", parameters: {} });
  assert.equal(del.ok, true); assert.equal(del.critical, true);
  const v = validateAction(app, { action: "create_surface", parameters: { shape: "circle", name: "Columna" } });
  assert.equal(v.ok, true);
  assert.equal(app.S.project.surfaces.length, 1, "validar no ejecuta");
  await applyAction(app, v);
  assert.equal(app.S.project.surfaces.length, 2);
  assert.equal(app.S.project.surfaces[1].name, "Columna");
  const lf = validateAction(app, { action: "light_effect", parameters: { effect: "fuego" } });
  assert.equal(lf.ok, true); assert.match(lf.text, /Fuego/);
});

await test("Sin IA: las órdenes del usuario se convierten en acciones propuestas válidas", () => {
  const app = withSurfaces(1);
  const cases = [
    ["Crear una superficie", "create_surface"], ["Agrega un proyector", "open_output"],
    ["Quiero que este vídeo reaccione a la música", "enable_audio_reactive"], ["Quiero que las luces cambien con el beat", "light_effect"],
    ["Cuando levante la mano cambia el color a rojo", "create_tracking_rule"], ["añade una tira led de 30 leds", "add_light"],
    ["Muéstrame cómo calibrarlo", "start_lesson"], ["ve a la escena 1", "go_scene"], ["apagón", "blackout"],
  ];
  for (const [text, action] of cases) {
    const c = parseCommand(app, text);
    const v = c.actions.map(a => validateAction(app, a));
    assert.ok(v.some(x => x.ok && x.action === action), `${text} → ${JSON.stringify(c)}`);
  }
  assert.equal(parseCommand(app, "Crear un show de 3 minutos").intent, "show");
  assert.equal(parseCommand(app, "¿Por qué tengo baja velocidad?").intent, "diagnose");
  assert.equal(parseCommand(app, "Optimiza este proyecto").intent, "optimize");
  assert.equal(parseCommand(app, "Quiero proyectar sobre esta pared").intent, "automap");
  assert.equal(parseCommand(app, "Quiero que las luces cambien con el beat").actions[0].parameters.effect, "Estrobo al tempo");
});

await test("la IA enseña los nodos (como TouchDesigner) y los efectos de cámara con sus lecciones", async () => {
  const app = withSurfaces(1);
  const lesson = (t) => { const c = parseCommand(app, t); return c.actions.find(a => a.action === "start_lesson")?.parameters.level ?? JSON.stringify(c); };
  assert.equal(lesson("Enséñame a usar los nodos"), 11);
  assert.equal(lesson("¿cómo funciona esto como touch designer?"), 19);
  assert.equal(lesson("enséñame el editor de redes"), 19);
  const net = (t) => parseCommand(app, t).actions.find(a => a.action === "open_network")?.parameters;
  assert.deepEqual(net("abre los nodos"), {});
  assert.deepEqual(net("hazme un túnel de feedback con nodos"), { example: "tunnel" });
  assert.deepEqual(net("crea una red de nodos que mueva un cubo con la mano"), { example: "hand" });
  assert.deepEqual(net("abre los nodos con un cubo 3D"), { example: "cube" });
  assert.equal(validateAction(app, { action: "open_network", parameters: { example: "bars" } }).ok, true);
  assert.equal(validateAction(app, { action: "open_network", parameters: { example: "nope" } }).ok, false);
  assert.equal(lesson("explícame las señales"), 11);
  assert.equal(lesson("cómo pongo filtros a mis fotos"), 12);
  assert.equal(lesson("enséñame los efectos de cámara"), 12);
  assert.equal(lesson("enséñame las máscaras"), 2);
  assert.equal(validateAction(app, { action: "start_lesson", parameters: { level: 12 } }).ok, true);
  assert.equal(validateAction(app, { action: "start_lesson", parameters: { level: 17 } }).ok, true);
  assert.equal(validateAction(app, { action: "start_lesson", parameters: { level: 19 } }).ok, true);
  assert.equal(validateAction(app, { action: "start_lesson", parameters: { level: 20 } }).ok, true);
  assert.equal(validateAction(app, { action: "start_lesson", parameters: { level: 21 } }).ok, false);
  assert.equal(lesson("enséñame las subredes y los fotogramas clave"), 20);
  assert.equal(lesson("cómo hago partículas en las redes"), 20);
  assert.equal(lesson("enséñame a usar toda la herramienta"), 13);
  assert.equal(lesson("cómo proyecto sobre un cubo en 3d"), 17);
  assert.equal(lesson("cómo exporto el show"), 15);
  const code = (t) => parseCommand(app, t).actions.find(a => a.action === "write_code")?.parameters;
  assert.equal(code("escríbeme un script de python que cambie de escena con cada golpe").what, "script");
  assert.equal(code("hazme un shader de un túnel").what, "shader");
  assert.equal(code("crea un código que dibuje estrellas").what, "dibujo");
  assert.equal(validateAction(app, { action: "write_code", parameters: { what: "chop", request: "un valor al azar" } }).ok, true);
  assert.equal(validateAction(app, { action: "write_code", parameters: { what: "nope", request: "x" } }).ok, false);
  const CG = await import("../web/js/ai/codegen.js");
  assert.equal(CG.templateFor("glsl:top", "un túnel de colores").template, "Túnel");
  assert.equal(CG.templateFor("py:execute", "cambia de escena con el golpe").template, "Siguiente escena en cada golpe");
  assert.equal(CG.cleanCode("```python\nprint(1)\n```", "py:chop"), "print(1)\n");
  assert.equal(CG.cleanCode("vec4 cook() {\n  return vec4(1.0);\n}", "glsl:top").trim(), "return vec4(1.0);");
  assert.match(CG.codeSystem("py:execute"), /onFrameStart/);
  assert.match(CG.codeUser({ code: "x", error: "Línea 1 · NameError" }), /Arréglalo[\s\S]*NameError/);
  // Las plantillas de Python se pueden ejecutar de verdad (sin errores de escritura).
  const { checkSyntax } = await import("../web/js/td/py.js");
  for (const k of CG.TEMPLATE_KINDS.filter(k => k.startsWith("py"))) for (const name of CG.templatesOf(k)) assert.equal(checkSyntax(CG.templateFor(k, name.toLowerCase()).code), "", k + " · " + name);
  const { LEVELS } = await import("../web/js/ai/academy.js");
  assert.deepEqual(LEVELS.map(l => l.level), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]);
  const { searchKnowledge } = await import("../web/js/ai/knowledge.js");
  assert.equal(searchKnowledge("cómo uso la red de nodos")[0].id, "nodos");
  assert.equal(searchKnowledge("desactivar el tutorial")[0].id, "tutorial");
  assert.equal(searchKnowledge("filtros para mis videos")[0].id, "efectos-camara");
});

await test("Show Director: 5 minutos → 6 secciones que suman 300 s, con animaciones y luces reales", () => {
  const ctx = buildProjectContext(withSurfaces(1));
  const p = planFromRules("Quiero crear un show de 5 minutos con visuales que reaccionen a la música y cambios de iluminación.", ctx);
  assert.deepEqual(p.sections.map(s => s.name), ["INTRO", "BUILD", "DROP", "BREAK", "CLIMAX", "OUTRO"]);
  assert.equal(p.sections.reduce((a, s) => a + s.seconds, 0), 300);
  assert.ok(p.sections.every(s => M.ANIM_LIBRARY.some(a => a.name === s.animation)));
  assert.ok(p.sections.filter(s => s.lights).length === 6, "pidió luces");
  assert.ok(p.sections.some(s => s.audio), "pidió música");
  const n = normalizePlan({ title: "X", bpm: 999, sections: [{ name: "intro", seconds: 20, animation: "inventada", transition: "teleport", lights: "Fuego" }] }, ctx);
  assert.equal(n.bpm, 240); assert.equal(n.sections[0].transition, "fade");
  assert.ok(M.ANIM_LIBRARY.some(a => a.name === n.sections[0].animation), "animación inventada → una real");
});

await test("Hardware: 16 GB + GPU 8 GB → qwen3:8b; básico → 4b; potente → 14b; muy justo → sin IA local", () => {
  assert.equal(recommendTier({ ramGB: 16, vramGB: 8, gpu: "NVIDIA GeForce RTX 3070" }).model, "qwen3:8b");
  assert.equal(recommendTier({ ramGB: 8, vramGB: 0, gpu: "Intel(R) UHD Graphics" }).model, "qwen3:4b");
  assert.equal(recommendTier({ ramGB: 32, vramGB: 12, gpu: "RTX 4070" }).model, "qwen3:14b");
  assert.equal(recommendTier({ ramGB: 4, vramGB: 0 }).model, null);
  const hw = { ramGB: 16, vramGB: 8, gpu: "RTX" };
  assert.equal(pickModel(["qwen3:4b", "qwen3:8b", "nomic-embed-text"], hw), "qwen3:8b");
  assert.equal(pickModel(["qwen3:14b", "qwen3:4b"], hw), "qwen3:4b", "no elige uno que no cabe");
  assert.equal(pickModel(["llama3.2:3b"], hw), "llama3.2:3b");
  assert.equal(pickModel(["qwen3:4b"], hw, "qwen3:4b"), "qwen3:4b");
});

/* ---------------- Ollama simulado ---------------- */
function fakeOllama({ running = true, models = ["qwen3:8b"], reply, status = 200, error = "", thinkError = false, pullError = "" } = {}) {
  const calls = [];
  const fake = { calls, running };
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url, body: opts.body ? JSON.parse(opts.body) : null });
    if (!fake.running) throw new TypeError("fetch failed: ECONNREFUSED 127.0.0.1:11434");
    if (url.endsWith("/api/pull")) {
      const b = JSON.parse(opts.body);
      if (pullError) return { ok: false, status: 500, text: async () => JSON.stringify({ error: pullError }) };
      models.push(b.model);
      return { ok: true, status: 200, text: async () => JSON.stringify({ status: "success" }) };
    }
    const ok = (o, s = 200) => ({ ok: s < 400, status: s, text: async () => JSON.stringify(o) });
    if (url.endsWith("/api/version")) return ok({ version: "0.9.0" });
    if (url.endsWith("/api/tags")) return ok({ models: models.map(name => ({ name, size: 5e9, details: { parameter_size: "8B", family: "qwen3" } })) });
    if (url.endsWith("/api/chat")) {
      const b = JSON.parse(opts.body);
      if (thinkError && "think" in b) return ok({ error: `"${b.model}" does not support thinking` }, 400);
      if (status !== 200) return ok({ error }, status);
      return ok({ message: { role: "assistant", content: typeof reply === "function" ? reply(b) : reply } });
    }
    return ok({ error: "not found" }, 404);
  };
  fake.fetchImpl = fetchImpl;
  return fake;
}
const engineWith = (fake, settings = {}) => {
  mem.clear();
  const e = new AIEngine(withSurfaces(1), { fetchImpl: fake.fetchImpl });
  e.hw = { ramGB: 16, vramGB: 8, gpu: "RTX" };
  Object.assign(e.settings, settings);
  return e;
};

await test("Sin Ollama (o sin internet): no bloquea, mensaje claro y el asistente responde sin IA", async () => {
  const e = engineWith(fakeOllama({ running: false }));
  await e.refresh({ force: true });
  assert.equal(e.state.local.available, false);
  assert.equal(e.state.local.reason, MSG.notInstalled);
  assert.equal(e.active, e.none);
  assert.match(e.statusLine().text, /continúa funcionando/);
  const r = await e.chat("crear una superficie");
  assert.equal(r.source, "Sin IA");
  assert.ok(r.proposals.some(p => p.ok && p.action === "create_surface"));
});

await test("Descargar la IA con un toque: Ollama sin modelos → descarga el recomendado, lo elige y queda lista", async () => {
  const fake = fakeOllama({ models: [] });
  const e = engineWith(fake);
  await e.refresh({ force: true });
  assert.equal(e.state.local.code, "noModels");
  assert.match(e.state.local.reason, /Descargar la IA/);
  const steps = [];
  const st = await e.pullModel(e.recommended().model, (p) => steps.push(p.status));
  const pull = fake.calls.find(c => c.url.endsWith("/api/pull"));
  assert.deepEqual(pull.body, { model: "qwen3:8b", stream: false });
  assert.equal(st.available, true); assert.equal(st.model, "qwen3:8b");
  assert.equal(e.settings.model, "qwen3:8b"); assert.equal(e.active, e.local);
  assert.equal(steps.at(-1), "success"); assert.equal(e.pulling, "");
  await assert.rejects(e.pullModel("rm -rf /"), /no válido/);
});
await test("Descarga sin internet: mensaje claro y LumaMap sigue sin IA", async () => {
  const e = engineWith(fakeOllama({ models: [], pullError: "pull model manifest: Get \"https://registry.ollama.ai/v2/library/qwen3/manifests/8b\": dial tcp: lookup registry.ollama.ai: no such host" }));
  await e.refresh({ force: true });
  await assert.rejects(e.pullModel("qwen3:8b"), /Sin internet/);
  assert.equal(e.active, e.none); assert.equal(e.pulling, "");
  assert.match(pullError("cancelled"), /cancelada/);
});
await test("Windows: si Ollama está instalado pero cerrado, la app lo abre sola (una vez) y lo usa", async () => {
  const fake = fakeOllama({ running: false });
  const e = engineWith(fake);
  let starts = 0;
  globalThis.LumaDesktop = { ai: { ollamaStart: async (ep) => { starts++; assert.equal(ep, "http://localhost:11434"); fake.running = true; return { ok: true, started: true }; } } };
  try {
    await e.refresh({ force: true });
    assert.equal(starts, 1);
    assert.equal(e.state.local.available, true); assert.equal(e.state.local.autoStarted, true);
    assert.equal(e.active, e.local);
    // No instalado: se dice claro y no se reintenta en cada comprobación.
    const f2 = fakeOllama({ running: false }), e2 = engineWith(f2);
    globalThis.LumaDesktop = { ai: { ollamaStart: async () => { starts++; return { ok: false, found: false } } } };
    await e2.refresh({ force: true }); await e2.refresh({ force: true });
    assert.equal(starts, 2); assert.equal(e2.state.local.code, "notInstalled");
    // Instalado pero no arranca: lo dice.
    const e3 = engineWith(fakeOllama({ running: false }));
    globalThis.LumaDesktop = { ai: { ollamaStart: async () => ({ ok: false, found: true, error: "no-response" }) } };
    await e3.refresh({ force: true });
    assert.equal(e3.state.local.reason, MSG.notStarting);
  } finally { delete globalThis.LumaDesktop; }
});
await test("Ollama sin modelos / con un modelo que no está: lo dice y sigue sin IA", async () => {
  let e = engineWith(fakeOllama({ models: [] }));
  await e.refresh({ force: true });
  assert.equal(e.state.local.code, "noModels"); assert.equal(e.active, e.none);
  e = engineWith(fakeOllama({ models: ["qwen3:4b"] }), { model: "qwen3:14b" });
  await e.refresh({ force: true });
  assert.equal(e.state.local.reason, MSG.noModel("qwen3:14b"));
  assert.equal(e.active, e.none);
});

await test("Con Ollama + Qwen3: chat con el contexto del proyecto; propuestas validadas (las inventadas se rechazan)", async () => {
  const fake = fakeOllama({ reply: (b) => '<think>pensando</think>```json\n' + JSON.stringify({ reply: "Creo la superficie de la columna.", actions: [{ action: "create_surface", parameters: { shape: "rect", name: "Columna" } }, { action: "format_disk", parameters: {} }], intent: "none" }) + "\n```" });
  const e = engineWith(fake);
  await e.refresh({ force: true });
  assert.equal(e.active, e.local); assert.equal(e.state.local.model, "qwen3:8b");
  assert.match(e.statusLine().text, /IA disponible · qwen3:8b · Local/);
  const r = await e.chat("Quiero una superficie para la columna");
  assert.equal(r.reply, "Creo la superficie de la columna.");
  assert.equal(r.proposals.length, 2);
  assert.equal(r.proposals[0].ok, true); assert.equal(r.proposals[1].ok, false);
  const req = fake.calls.find(c => c.url.endsWith("/api/chat")).body;
  assert.equal(req.model, "qwen3:8b"); assert.equal(req.stream, false); assert.ok(req.format?.properties?.actions, "salida estructurada");
  assert.match(req.messages.at(-1).content, /CONTEXTO DEL PROYECTO/);
  assert.equal(e.app.S.project.surfaces.length, 1, "nada se ejecutó solo");
});

await test("Modelo que no admite «think»: se repite sin ese campo", async () => {
  const fake = fakeOllama({ thinkError: true, reply: JSON.stringify({ reply: "ok", actions: [] }) });
  const e = engineWith(fake);
  await e.refresh({ force: true });
  const r = await e.chat("hola");
  assert.equal(r.reply, "ok");
  assert.equal(fake.calls.filter(c => c.url.endsWith("/api/chat")).length, 2);
});

await test("Si el modelo falla a mitad (memoria): aviso comprensible y respuesta sin IA", async () => {
  const e = engineWith(fakeOllama({ status: 500, error: "model requires more system memory (12 GiB) than is available" }));
  await e.refresh({ force: true });
  const r = await e.chat("diseña algo bonito para la boda de mi hermana");
  assert.equal(r.source, "Sin IA");
  assert.equal(e.notice, MSG.memory);
  assert.ok(!/ECONNREFUSED|500|GiB/.test(e.notice), "sin errores técnicos");
});

await test("Plan de show con la IA local: se valida contra las bibliotecas reales", async () => {
  const e = engineWith(fakeOllama({ reply: JSON.stringify({ title: "Show", bpm: 128, sections: [{ name: "INTRO", seconds: 30, animation: "Galaxia", transition: "fade", lights: "Respirar", audio: false }, { name: "DROP", seconds: 60, animation: "Animación inventada", transition: "flash", lights: "Luz inventada", audio: true }] }) }));
  await e.refresh({ force: true });
  const p = await e.showPlan("show de 90 segundos");
  assert.equal(p.bpm, 128); assert.equal(p.seconds, 90);
  assert.equal(p.sections[0].animation, "Galaxia");
  assert.ok(M.ANIM_LIBRARY.some(a => a.name === p.sections[1].animation));
  assert.equal(p.sections[1].lights, null, "efecto de luz inventado → ninguno");
});

await test("Privacidad: IA remota desactivada por defecto; JSON robusto; guía local", async () => {
  assert.equal(DEFAULT_SETTINGS.allowRemote, false); assert.equal(DEFAULT_SETTINGS.allowImages, false); assert.equal(DEFAULT_SETTINGS.allowProjectData, false);
  const e = engineWith(fakeOllama({ running: false }), { provider: "remote" });
  await e.refresh({ force: true });
  assert.equal(e.state.remote.code, "remoteOff"); assert.equal(e.active, e.none);
  assert.deepEqual(parseModelJson('Claro: {"reply":"x","actions":[]} fin'), { reply: "x", actions: [] });
  assert.equal(searchKnowledge("¿cómo hago una máscara?")[0].id, "mascaras");
  assert.equal(searchKnowledge("conectar artnet")[0].id, "dmx-conectar");
});

await test("show con canción: la IA escucha el tempo y las partes de la canción y monta el plan", async () => {
  const { analyzeSong } = await import("../web/js/ai/songanalysis.js");
  const { planFromSong } = await import("../web/js/ai/showplan.js");
  // Canción sintética a 124 BPM: intro, subida, drop, pausa, clímax y final.
  const sr = 11025, beat = 60 / 124, bar = beat * 4;
  const parts = [["INTRO", 16, 0.15], ["BUILD", 16, 0.45], ["DROP", 16, 1], ["BREAK", 8, 0.12], ["CLIMAX", 16, 1.15], ["OUTRO", 8, 0.1]];
  const x = new Float32Array(Math.ceil(parts.reduce((a, p) => a + p[1], 0) * bar * sr));
  let t0 = 0, seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [, bars, amp] of parts) {
    const t1 = t0 + bars * bar;
    for (let i = Math.floor(t0 * sr); i < Math.min(x.length, t1 * sr); i++) { const ph = (i / sr - t0) % beat; x[i] = Math.sin(2 * Math.PI * 55 * ph) * Math.exp(-ph * 18) * (0.3 + amp * 0.7) + (rnd() - 0.5) * 0.25 * amp; }
    t0 = t1;
  }
  const song = analyzeSong(x, sr);
  assert.ok(Math.abs(song.bpm - 124) < 2, "BPM " + song.bpm);
  assert.deepEqual(song.sections.map(s => s.name), ["INTRO", "BUILD", "DROP", "BREAK", "CLIMAX", "OUTRO"]);
  assert.ok(Math.abs(song.sections[2].start - 32 * bar) < bar * 1.5, "el drop empieza en el compás 33");
  const plan = planFromSong(song, "prueba");
  assert.equal(plan.sections.length, 6);
  assert.ok(plan.sections.every(s => M.ANIM_LIBRARY.some(a => a.name === s.animation)), "animaciones reales de la biblioteca");
  assert.ok(plan.sections.find(s => s.name === "DROP").audio, "el drop reacciona al ritmo");
  assert.equal(parseCommand(makeApp(), "hazme un show automático con mi canción").intent, "songshow");
});

await test("IA arreglada: las órdenes claras se resuelven al instante (sin esperar al modelo) y nunca queda en blanco", async () => {
  const fake = fakeOllama({ reply: JSON.stringify({ reply: "", actions: [{ action: "borrar_disco", parameters: {} }] }) });
  const e = engineWith(fake);
  await e.refresh({ force: true });
  const n0 = fake.calls.filter(c => c.url.endsWith("/api/chat")).length;
  let r = await e.chat("busca un gif de confeti");
  assert.equal(r.source, "Al instante");
  assert.equal(r.proposals[0].action, "search_gif"); assert.equal(r.proposals[0].params.query, "confeti");
  assert.equal(fake.calls.filter(c => c.url.endsWith("/api/chat")).length, n0, "no se esperó al modelo");
  // El modelo propone algo no permitido y no hay orden clara: responde la ayuda, no un hueco.
  r = await e.chat("haz magia");
  assert.ok(r.reply.length > 20);
  assert.ok(r.proposals.every(v => !v.ok));
});

await test("IA arreglada: entiende las frases de todos los días (y las aplica)", async () => {
  const app = withSurfaces(2);
  app.S.master = 1;
  const cases = [
    ["sube el brillo", "set_brightness"], ["brillo al 40%", "set_brightness"], ["pausa", "transport"], ["reproduce", "transport"],
    ["siguiente", "go_scene"], ["vuelve a la escena anterior", "go_scene"], ["pon una animación al azar", "random_animation"],
    ["más lento", "set_speed"], ["escribe Feliz Cumpleaños", "set_text"], ["pon la webcam", "set_camera"], ["estilo ascii", "set_style"],
    ["pon el efecto glitch", "set_fx"], ["quita los efectos", "reset_fx"], ["luces rojas", "light_color"], ["apaga las luces", "lights_play"],
    ["pon un gif de fuego", "search_gif"], ["asigna el botón A del mando al apagón", "assign_control"], ["quiero usar el mando de xbox", "gamepad_map"],
    ["graba un video", "record_video"], ["pon la cuadrícula", "test_pattern"], ["pon el tempo a 128", "set_bpm"], ["fundido a negro", "blackout"],
    ["haz un holograma como el de tupac con 2 proyectores", "hologram_setup"], ["duplica la superficie", "duplicate_surface"], ["pon un lago interactivo", "interactive_experience"],
    ["haz que cambie de color con la música", "enable_audio_reactive"],
  ];
  app.S.sel = app.S.project.surfaces[0].id;
  for (const [text, action] of cases) {
    const c = parseCommand(app, text);
    const v = c.actions.map(a => validateAction(app, a));
    assert.ok(v.some(x => x.ok && x.action === action), `${text} → ${JSON.stringify(c.actions)} ${JSON.stringify(v.filter(x => !x.ok))}`);
  }
  assert.equal(parseCommand(app, "brillo al 40%").actions[0].parameters.value, 0.4);
  assert.equal(parseCommand(app, "escribe Feliz Cumpleaños").actions[0].parameters.text, "Feliz Cumpleaños", "respeta las mayúsculas");
  assert.equal(parseCommand(app, "asigna el botón A del mando al apagón").actions[0].parameters.target, "global/blackout");
  assert.equal(parseCommand(app, "asigna una tecla a la escena 2").actions[0].parameters.target, "scene/1");
  // Antes «lago» se leía como «lag» (lento) y «más lento» como un diagnóstico.
  assert.notEqual(parseCommand(app, "pon un lago interactivo").intent, "diagnose");
  assert.equal(parseCommand(app, "¿por qué va lento?").intent, "diagnose");
  for (const t of ["hola", "ayuda", "qué puedes hacer"]) { const c = parseCommand(app, t); assert.ok(c.reply.length > 30 && !c.actions.length, t); }
  const P = app.S.project, look = () => M.lookOf(M.currentScene(P), P.surfaces[0].id);
  await applyAction(app, validateAction(app, { action: "set_style", parameters: { surface: P.surfaces[0].id, style: "ascii" } }));
  assert.equal(look().fx.style, "ascii");
  await applyAction(app, validateAction(app, { action: "set_text", parameters: { surface: P.surfaces[0].id, text: "HOLA" } }));
  assert.deepEqual([look().source.type, look().source.text], ["text", "HOLA"]);
  await applyAction(app, validateAction(app, { action: "reset_fx", parameters: { surface: "all" } }));
  assert.equal(look().fx.style, M.DEFAULT_FX().style);
});

await test("tutorial con Luma: actividades que se comprueban, atrás/repetir/saltar/ocultar, capítulos y «Continuar» donde lo dejaste", async () => {
  const { Academy, COURSE, LEVELS } = await import("../web/js/ai/academy.js");
  // Todos los capítulos del curso existen, sin repetir, y cada paso o se comprueba o es explicativo.
  assert.equal(new Set(COURSE).size, COURSE.length);
  assert.deepEqual([...COURSE].sort((a, b) => a - b), LEVELS.map(l => l.level));
  for (const L of LEVELS) for (const st of L.steps) assert.ok(st.info || typeof st.check === "function", `${L.title}: «${st.text}»`);
  mem.clear();
  const app = makeApp(); app.openTab = (t) => { app.S.tab = t; }; app.S.tab = null;
  const A = new Academy(app); let changes = 0; A.onChange = () => changes++;
  A.startCourse();
  assert.equal(A.cur.level, COURSE[0]); assert.equal(A.cur.i, 0);
  assert.ok(A.step.info, "el primer paso es la presentación de Luma");
  A.next();                                      // «Siguiente» en un paso explicativo
  assert.equal(A.cur.i, 1);
  A.check(); assert.equal(A.doneFlash, false, "no avanza sin hacerlo");
  app.openTab("menu"); A.check();                // la actividad: abrir ☰
  assert.equal(A.doneFlash, true);
  await new Promise(r => setTimeout(r, 1000));
  assert.equal(A.cur.i, 2, "pasa sola al siguiente");
  A.prev(); assert.equal(A.cur.i, 1);            // ◀
  A.repeat(); assert.equal(A.cur.i, 1);          // ⟲
  A.hide(true); assert.equal(A.hidden, true); A.hide(false); assert.equal(A.hidden, false);
  A.next(); A.next();                            // saltar dos pasos
  assert.equal(A.cur.i, 3);
  A.doIt();                                      // «Hazlo por mí»: crea el rectángulo
  assert.equal(app.S.project.surfaces.length, 1);
  // «Salir» y volver: sigue donde lo dejó.
  A.stop(); assert.equal(A.cur, null);
  const B = new Academy(app); B.startCourse();
  assert.deepEqual([B.cur.level, B.cur.i], [COURSE[0], 3]);
  // Terminar el capítulo: queda hecho, se ofrece el siguiente y «Continuar» empieza por él.
  while (B.cur) B.next();
  assert.ok(B.done.has(COURSE[0])); assert.equal(B.finished, COURSE[0]); assert.equal(B.nextLevel(B.finished), COURSE[1]);
  const C = new Academy(app); C.startCourse(); assert.equal(C.cur.level, COURSE[1]); C.stop();
  // Cualquier capítulo cuando quieras; «Empezar de cero» borra el progreso.
  C.start(17); assert.equal(C.level.title, "3D: mapping sobre objetos"); C.stop();
  C.resetProgress(); assert.equal(C.done.size, 0); assert.equal(C.saved(), null);
  C.startCourse({ restart: true }); assert.equal(C.cur.level, COURSE[0]); C.stop();
  B.stop(); A.stop();
  assert.ok(changes > 5);
});

report();

