// LumaMap para escritorio (Windows / macOS / Linux) con Electron.
// Sirve la app web desde un protocolo propio seguro (app://) para que funcionen
// los módulos ES, IndexedDB, micrófono y cámara, y abre la ventana de salida
// directamente a pantalla completa en el proyector (segunda pantalla).
const { app, BrowserWindow, protocol, screen, session, shell, Menu, ipcMain, net, utilityProcess, MessageChannelMain, powerSaveBlocker, dialog } = require("electron");
const { spawn, spawnSync, execFile: execFileCb } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { optimize, usableEncoders, killAll: killFfmpeg } = require("./optimize.js");

const OPT_DIR = path.join(os.tmpdir(), "lumamap-optimized");

const WEB = path.join(__dirname, "web");
const ORIGIN = "app://lumamap";
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".wasm": "application/wasm", ".tflite": "application/octet-stream",
};

protocol.registerSchemesAsPrivileged([{
  scheme: "app",
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true },
}]);

// Los videos se decodifican una vez en el editor y las salidas los usan desde
// ahí: el editor no debe dejar de decodificar aunque quede tapado o minimizado.
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-background-timer-throttling");
// WebRtcHideLocalIpsWithMdns: la cámara del móvil (WebRTC en la red local) conecta directo por IP.
app.commandLine.appendSwitch("disable-features", "BackgroundVideoTrackOptimization,BackgroundVideoPauseOptimization,MediaSessionService,WebRtcHideLocalIpsWithMdns");

// Carpeta de datos alternativa (pruebas automáticas: empezar siempre desde cero).
if (process.env.LUMAMAP_USER_DATA) app.setPath("userData", process.env.LUMAMAP_USER_DATA);

// Portátiles con dos GPU: usar la dedicada (la integrada solo si no hay otra).
app.commandLine.appendSwitch("force_high_performance_gpu");
// Si el controlador de la tarjeta se reinicia una vez (Windows lo hace si un dibujo tarda
// demasiado), Chromium bloquea WebGL para la app y al recargar sale «Error de GPU» aunque la
// tarjeta ya esté bien. LumaMap se protege sola (gpuguard.js baja la resolución de los shaders),
// así que no hace falta ese bloqueo.
app.disableDomainBlockingFor3DAPIs();

// Modo gráfico: el motor de dibujo (un sombreador grande) se traduce para la tarjeta con ANGLE.
// Si con el motor normal la tarjeta/controlador no puede (pantalla «Error de GPU»), la app prueba
// sola otros motores y se reinicia: OpenGL, Vulkan, Direct3D 9 y, al final, por software.
const ANGLE_MODES = process.platform === "win32" ? ["", "gl", "vulkan", "d3d9", "swiftshader"] : ["", "gl", "swiftshader"];
const ANGLE_NAMES = { "": "normal", gl: "OpenGL", vulkan: "Vulkan", d3d9: "Direct3D 9", swiftshader: "por software (lento)" };
const gpuMode = (() => { const m = readSettings().angle; return ANGLE_MODES.includes(m) ? m : ""; })();
if (gpuMode) {
  app.commandLine.appendSwitch("use-angle", gpuMode);
  if (gpuMode === "swiftshader") app.commandLine.appendSwitch("enable-unsafe-swiftshader");
}

// Solo una instancia: si se abre otra vez, se enfoca la existente.
// Justo después de actualizar (el actualizador abre la app con --after-update), la versión
// anterior puede estar terminando de cerrarse: se espera a que suelte el candado (hasta 20 s)
// en vez de cerrarse en silencio, que dejaba a la persona sin app tras actualizar.
const AFTER_UPDATE = process.argv.includes("--after-update");
let gotLock = app.requestSingleInstanceLock();
if (!gotLock && AFTER_UPDATE) {
  const wait = new Int32Array(new SharedArrayBuffer(4));
  for (let k = 0; k < 40 && !gotLock; k++) { Atomics.wait(wait, 0, 0, 500); gotLock = app.requestSingleInstanceLock(); }
}
if (!gotLock) app.quit();

let editor = null;
let output = null;
let chosenDisplay = null; // pantalla elegida a mano para la salida (id)

/** Pantalla para la salida: la elegida, o la que no tiene el editor (el proyector). */
function projectorDisplay() {
  const all = screen.getAllDisplays();
  if (chosenDisplay !== null) {
    const d = all.find(x => x.id === chosenDisplay);
    if (d) return d;
  }
  if (all.length < 2 || !editor) return null;
  const mine = screen.getDisplayMatching(editor.getBounds());
  return all.find(d => d.id !== mine.id) || null;
}

/** Pantalla física para la salida N (1 = la elegida o la primera libre; 2, 3… las siguientes). */
function displayForScreen(n) {
  if (n <= 1) return projectorDisplay();
  const all = screen.getAllDisplays();
  if (!editor) return null;
  const mine = screen.getDisplayMatching(editor.getBounds());
  const first = projectorDisplay();
  const free = all.filter(d => d.id !== mine.id && d.id !== first?.id);
  return free[n - 2] || null;
}
const screenOf = (url) => +(String(url).match(/[?&]screen=(\d+)/)?.[1] || 1);
const extraOutputs = new Map();   // pantalla 2, 3, 4 → ventana

function placeOutput(win) {
  const d = projectorDisplay();
  if (d && !win.isDestroyed()) {
    win.setFullScreen(false);
    win.setBounds(d.bounds);
    win.setFullScreen(true);
  }
}

function createEditor() {
  editor = new BrowserWindow({
    width: 1440, height: 900, minWidth: 800, minHeight: 560,
    backgroundColor: "#0b0d12", title: "LumaMap", show: false,
    icon: path.join(WEB, "icon.png"),
    webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false, preload: path.join(__dirname, "preload.js") },
  });
  editor.once("ready-to-show", () => { editor.maximize(); editor.show(); });
  // En el registro: la app arrancó (y con qué modo gráfico). Lo usa también la prueba del Mac en la CI.
  editor.webContents.once("did-finish-load", () => log("info", `Editor listo (${process.platform} ${process.arch}, modo gráfico ${ANGLE_NAMES[gpuMode]})`));
  // Un archivo soltado fuera de lo previsto no debe abrirse en lugar de la app (se perdería el trabajo).
  editor.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(ORIGIN)) e.preventDefault(); });
  editor.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(ORIGIN) && url.includes("output.html")) {
      const n = screenOf(url);
      const d = displayForScreen(n);
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          ...(d ? { ...d.bounds, fullscreen: true, frame: false } : { width: 1280, height: 720 }),
          backgroundColor: "#000000", title: n > 1 ? `LumaMap · Pantalla ${n}` : "LumaMap · Salida", autoHideMenuBar: true,
          webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false },
        },
      };
    }
    shell.openExternal(url);
    return { action: "deny" };
  });
  editor.webContents.on("did-create-window", (win, details) => {
    const n = screenOf(details?.url || win.webContents.getURL());
    if (n > 1) {
      extraOutputs.set(n, win);
      win.on("closed", () => { if (extraOutputs.get(n) === win) extraOutputs.delete(n); });
      return;
    }
    output = win;
    win.on("closed", () => { if (output === win) output = null; });
  });
  // Toda ventana de salida se recupera sola: si su proceso se cae (memoria, GPU), se
  // recarga en el mismo sitio y vuelve a recibir el proyecto del editor.
  editor.webContents.on("did-create-window", (win) => {
    win.webContents.on("render-process-gone", (_e, d) => {
      log("crash", `Salida: ${d.reason} (código ${d.exitCode})`);
      if (d.reason !== "clean-exit" && !quitting && !win.isDestroyed()) setTimeout(() => { try { win.reload(); } catch {} }, 500);
    });
    win.webContents.on("unresponsive", () => log("crash", "La salida no responde"));
  });
  editor.on("closed", () => { editor = null; app.quit(); });
  // Si el proceso del editor se cae (memoria, GPU…), se recarga: el autoguardado restaura el proyecto.
  editor.webContents.on("render-process-gone", (_e, d) => {
    log("crash", `Editor: ${d.reason} (código ${d.exitCode})`);
    if (d.reason !== "clean-exit" && !quitting && editor) setTimeout(() => { try { editor.reload(); } catch {} }, 600);
  });
  editor.webContents.on("unresponsive", () => log("crash", "El editor no responde"));
  editor.webContents.on("console-message", (e) => { if (e.level === "error") log("renderer", e.message); });
  editor.loadURL(ORIGIN + "/index.html");
}

/* ---------------- Menú de la ventana ---------------- */
// Los atajos los atiende la propia app (registerAccelerator: false): el menú solo
// los muestra, así nunca se ejecuta un comando dos veces.
function cmd(label, id, accelerator) {
  return { label, accelerator, registerAccelerator: false, click: () => editor?.webContents.send("command", id) };
}
function buildMenu() {
  const displays = screen.getAllDisplays();
  const template = [
    { label: "Archivo", submenu: [
      cmd("Nuevo proyecto", "new", "Ctrl+N"), cmd("Abrir proyecto…", "open", "Ctrl+O"),
      { type: "separator" },
      cmd("Guardar", "save", "Ctrl+S"), cmd("Guardar como…", "saveAs", "Ctrl+Shift+S"),
      cmd("Exportar proyecto .lumamap…", "export", "Ctrl+E"), cmd("Importar proyecto…", "importProject", "Ctrl+Shift+O"),
      cmd("Importar video o imagen…", "importMedia", "Ctrl+I"),
      { type: "separator" },
      cmd("Grabar video de la salida", "record", "Ctrl+R"), cmd("Capturar imagen (PNG)", "snapshot", "Ctrl+Shift+P"),
      cmd("Resolución de salida…", "resolution"),
      { type: "separator" },
      { label: "Salir", role: "quit" },
    ] },
    { label: "Editar", submenu: [
      cmd("Deshacer", "undo", "Ctrl+Z"), cmd("Rehacer", "redo", "Ctrl+Y"),
      { type: "separator" },
      cmd("Copiar superficie", "copy", "Ctrl+C"), cmd("Pegar superficie", "paste", "Ctrl+V"), cmd("Duplicar", "duplicate", "Ctrl+D"),
      cmd("Copiar estilo", "copyStyle", "Ctrl+Shift+C"), cmd("Pegar estilo", "pasteStyle", "Ctrl+Shift+V"),
      { type: "separator" },
      cmd("Traer al frente", "front", "Ctrl+]"), cmd("Enviar al fondo", "back", "Ctrl+["),
      cmd("Centrar en la salida", "center", "C"), cmd("Pantalla completa", "fill", "Shift+G"),
      cmd("Enderezar", "straighten"), cmd("Espejo horizontal", "flipH"), cmd("Voltear vertical", "flipV"), cmd("Girar 90°", "rotate"),
      cmd("Girar 15° a la derecha", "rotR15", "E"), cmd("Girar 15° a la izquierda", "rotL15", "Q"), cmd("Girar la imagen 90°", "rotImg", "Shift+E"),
      cmd("Malla de deformación 4×3", "mesh"), cmd("Dibujar máscara", "mask"),
      { type: "separator" },
      cmd("Bloquear / desbloquear", "lock", "L"), cmd("Ocultar / mostrar", "hide", "H"), cmd("Renombrar", "rename", "F2"),
      cmd("Eliminar", "delete", "Delete"),
      { type: "separator" },
      cmd("Todos los comandos…", "palette", "Ctrl+K"),
    ] },
    { label: "Añadir", submenu: [
      cmd("Rectángulo (4 esquinas)", "addRect", "Shift+R"), cmd("Malla curva", "addMesh", "Shift+M"),
      cmd("Círculo", "addCircle", "Shift+C"), cmd("Triángulo", "addTriangle"), cmd("Hexágono", "addHex"), cmd("Estrella", "addStar"),
      cmd("Trazar forma a mano", "addTrace", "Shift+F"), cmd("Forma por puntos", "addPoints", "Shift+P"),
      { type: "separator" },
      cmd("Dibujar en la pared", "draw", "D"), cmd("Texto", "addText", "Shift+T"),
      { type: "separator" },
      cmd("Cubo 3D", "addCube"), cmd("Fachada", "addFacade"), cmd("Escenario", "addStage"),
    ] },
    { label: "Ver", submenu: [
      cmd("Encajar vista", "fit", "Home"), cmd("Acercar", "zoomIn", "+"), cmd("Alejar", "zoomOut", "-"),
      cmd("Vista previa sin guías", "preview", "V"), cmd("Modo directo (VJ)", "live", "F9"),
      { type: "separator" },
      cmd("Panel Añadir", "tab-add"), cmd("Panel Animaciones", "tab-anim"), cmd("Panel En vivo", "tab-live"), cmd("Panel Contenido", "tab-content"), cmd("Panel Efectos", "tab-fx"),
      cmd("Panel Forma", "tab-shape"), cmd("Panel Capas", "tab-layers"), cmd("Panel Escenas", "tab-scenes"), cmd("Panel Audio y ritmo", "tab-audio"),
      { type: "separator" },
      { label: "Pantalla completa del editor", role: "togglefullscreen", accelerator: "F11" },
    ] },
    { label: "En vivo", submenu: [
      cmd("Panel de mezcla en vivo", "tab-live"),
      cmd("GO: fundir todas a lo siguiente", "goAll", "Enter"), cmd("Todas al azar", "randomAll", "Shift+Enter"),
      cmd("Siguiente al azar (seleccionada)", "randomSel", "Z"), cmd("GO en la seleccionada", "goSel", "X"),
    ] },
    { label: "Proyección", submenu: [
      cmd("Abrir ventana de salida en el proyector", "outWindow", "Ctrl+Shift+F"),
      { label: "Pantalla de salida", submenu: [
        { label: "Automática (la que no tiene el editor)", type: "radio", checked: chosenDisplay === null, click: () => setOutputDisplay(null) },
        ...displays.map((d, i) => ({
          label: `Pantalla ${i + 1}: ${d.size.width}×${d.size.height}${d.id === screen.getPrimaryDisplay().id ? " (principal)" : ""}`,
          type: "radio", checked: chosenDisplay === d.id, click: () => setOutputDisplay(d.id),
        })),
      ] },
      cmd("Abrir pantalla 2", "outWindow2"), cmd("Abrir pantalla 3", "outWindow3"), cmd("Abrir pantalla 4", "outWindow4"),
      cmd("Usar esta pantalla como proyector", "here", "P"),
      { type: "separator" },
      cmd("Guías en el proyector", "guides", "G"), cmd("Apagón", "blackout", "B"), cmd("Sonido de los videos", "mute", "Ctrl+M"),
      { label: "Patrón de prueba", submenu: [
        cmd("Cuadrícula", "pattern-grid"), cmd("Blanco", "pattern-white"), cmd("Barras de color", "pattern-bars"),
        cmd("Rojo", "pattern-red"), cmd("Verde", "pattern-green"), cmd("Azul", "pattern-blue"),
      ] },
    ] },
    { label: "Escenas", submenu: [
      cmd("Reproducir / pausa", "play", "Space"), cmd("Reiniciar videos", "restart", "Ctrl+0"),
      cmd("Escena siguiente", "nextScene", "PageDown"), cmd("Escena anterior", "prevScene", "PageUp"),
      cmd("Nueva escena", "newScene", "Ctrl+Shift+N"),
    ] },
    { label: "Audio", submenu: [
      cmd("Micrófono: escuchar la música", "mic", "M"), cmd("Modo ritmo", "react", "R"),
      cmd("TAP (marcar tempo)", "tap", "T"), cmd("Marcar el primer tiempo", "downbeat", "Ctrl+1"),
      cmd("Tempo a la mitad", "half"), cmd("Tempo al doble", "double"),
      { type: "separator" },
      cmd("Conectar controlador MIDI", "midi"),
    ] },
    { label: "Ayuda", submenu: [
      cmd("Ayuda y atajos", "help", "F1"), cmd("Todos los comandos", "palette", "Ctrl+K"),
      { type: "separator" },
      { label: "Herramientas de desarrollo", role: "toggleDevTools" },
      { label: `LumaMap ${app.getVersion()}`, enabled: false },
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function setOutputDisplay(id) {
  chosenDisplay = id;
  buildMenu();
  if (output) placeOutput(output);
  else editor?.webContents.send("command", "outWindow");
}

ipcMain.handle("displays", () => {
  const out = output ? screen.getDisplayMatching(output.getBounds()).id : null;
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id, label: `Pantalla ${i + 1}`, name: d.label || "", width: d.size.width * (d.scaleFactor || 1), height: d.size.height * (d.scaleFactor || 1), internal: !!d.internal,
    primary: d.id === screen.getPrimaryDisplay().id, isOutput: d.id === out, chosen: d.id === chosenDisplay,
  }));
});
ipcMain.handle("output-display", (_e, id) => setOutputDisplay(id));
ipcMain.handle("fullscreen", (_e, on) => editor?.setFullScreen(!!on));

// Optimización automática de video al importar (ver optimize.js).
ipcMain.handle("video:plan", async (_e, file, target) => {
  if (!fs.existsSync(file)) return { action: "missing", reason: "No se encuentra el archivo original" };
  const r = await require("./optimize.js").plan(file, target || {});
  return { action: r.action, reason: r.reason, out: r.out, info: r.info };
});
ipcMain.handle("video:optimize", async (e, file, target) => {
  const r = await optimize(file, target || {}, OPT_DIR, (pct) => e.sender.send("video:progress", { file, pct }));
  return { action: r.action, reason: r.reason, ms: r.ms, encoder: r.encoder || null, info: r.info,
    url: r.action === "keep" ? null : `${ORIGIN}/__opt/${encodeURIComponent(path.basename(r.file))}` };
});
/* ---------------- Actualizaciones ---------------- */
ipcMain.on("app-version", (e) => { e.returnValue = app.getVersion(); });
ipcMain.handle("update:check", async (_e, url) => {
  const r = await net.fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
});
// Actualización segura (Windows): la app ya guardó el proyecto y liberó cámaras,
// MIDI y exportaciones. Aquí se descarga y verifica el instalador, se paran los
// servicios (DMX, mando, métricas) y un actualizador INDEPENDIENTE (updater.ps1)
// espera a que LumaMap se cierre, hace copia de seguridad, instala, verifica,
// revierte si falla y vuelve a abrir la app.
const UPD_DIR = () => path.join(process.env.LOCALAPPDATA || app.getPath("temp"), "LumaMap-updates");
const BACKUP_DIR = () => path.join(process.env.LOCALAPPDATA || app.getPath("temp"), "LumaMap-backup");
const RESULT_FILE = () => path.join(app.getPath("userData"), "update-result.json");
let quitting = false;
async function download(e, url, { size, sha256 } = {}, name = "LumaMap-Setup-download.exe", quiet = false) {
  const r = await net.fetch(url);
  if (!r.ok) throw new Error("HTTP " + r.status);
  const total = +r.headers.get("content-length") || size || 0;
  fs.mkdirSync(UPD_DIR(), { recursive: true });
  const file = path.join(UPD_DIR(), name);
  const out = fs.createWriteStream(file);
  const hash = require("node:crypto").createHash("sha256");
  const reader = r.body.getReader();
  let got = 0, lastSent = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const b = Buffer.from(value);
    out.write(b); hash.update(b);
    got += b.length;
    if (!quiet && total && Date.now() - lastSent > 250 && !e.sender.isDestroyed()) { lastSent = Date.now(); e.sender.send("update:progress", got / total); }
  }
  await new Promise((res, rej) => out.end((err) => (err ? rej(err) : res())));
  if (total && got < total) throw new Error("Descarga incompleta");
  const digest = hash.digest("hex");
  if (sha256 && digest !== String(sha256).toLowerCase()) throw new Error("El archivo descargado no coincide con la firma SHA-256 publicada");
  log("update", `Descargado ${got} bytes · sha256 ${digest}`);
  return file;
}
function stopServicesForUpdate() {
  quitting = true;
  perfWatch(false);
  try { dmxProc?.kill(); } catch {}
  const rp = remote.proc; remote.proc = null; try { rp?.kill(); } catch {}
}
let updaterLaunched = false;
function runUpdater(args, { quit = true } = {}) {
  if (updaterLaunched) return;
  updaterLaunched = true;
  const src = path.join(__dirname, "updater.ps1");
  const script = path.join(UPD_DIR(), "updater.ps1");
  fs.mkdirSync(UPD_DIR(), { recursive: true });
  fs.writeFileSync(script, fs.readFileSync(src));   // fuera del asar y de la carpeta de la app
  // El entorno de esta sesión (TEMP, APPDATA, PATH…): el actualizador lo recupera, así la app que
  // vuelve a abrir arranca igual que si la abriera la persona.
  const envFile = path.join(UPD_DIR(), "env.json");
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ELECTRON_|NODE_|LUMAMAP_TEST_|ORIGINAL_XDG_)/i.test(k)));
  fs.writeFileSync(envFile, JSON.stringify(env));
  const exe = app.getPath("exe");
  const all = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", script,
    "-AppPid", String(process.pid), "-InstallDir", path.dirname(exe), "-Exe", path.basename(exe), "-ResultFile", RESULT_FILE(), "-BackupRoot", BACKUP_DIR(), "-EnvFile", envFile, ...args];
  log("update", "Actualizador: " + args.join(" "));
  // El actualizador tiene que SOBREVIVIR al cierre de la app. Un hijo de Electron (aunque vaya
  // «detached») muere con ella en Windows: el actualizador moría antes de empezar y la app se
  // cerraba sin instalar ni volver a abrirse. Se crea con WMI (Win32_Process.Create), fuera del
  // árbol de procesos de la app; si WMI no está, como antes.
  const pid = launchOutsideApp("powershell.exe", all, UPD_DIR());
  if (pid) log("update", "Actualizador lanzado fuera de la app (pid " + pid + ")");
  else spawn("powershell.exe", all, { detached: true, stdio: "ignore", windowsHide: true, cwd: UPD_DIR() }).unref();
  if (quit) setTimeout(() => app.quit(), 300);
}
/** Lanza un programa con WMI (independiente de esta app). Devuelve su pid o 0. */
function launchOutsideApp(file, args, cwd) {
  if (process.platform !== "win32") return 0;
  const q = (a) => (/[\s"]/.test(a) || a === "" ? '"' + String(a).replace(/"/g, '\\"') + '"' : a);
  const cmd = [file, ...args].map(q).join(" ");
  const ps = "$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:LUMA_CMD; CurrentDirectory = $env:LUMA_CWD }; Write-Output ([string]$r.ReturnValue + ' ' + [string]$r.ProcessId)";
  try {
    const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", ps],
      { env: { ...process.env, LUMA_CMD: cmd, LUMA_CWD: cwd }, windowsHide: true, timeout: 30000, encoding: "utf8" });
    const m = /(\d+)\s+(\d+)/.exec(String(r.stdout || ""));
    if (m && m[1] === "0" && +m[2] > 0) return +m[2];
    log("update", "WMI no lanzó el actualizador: " + String(r.stdout || "").trim() + " " + String(r.stderr || "").trim().slice(0, 500) + (r.error ? " " + r.error.message : ""));
  } catch (e) { log("update", "WMI: " + e.message); }
  return 0;
}
ipcMain.handle("update:install", async (e, url, info = {}) => {
  if (process.platform !== "win32") { shell.openExternal(url); return; }
  const file = await download(e, url, info);
  stopServicesForUpdate();
  runUpdater(["-Installer", file, "-Version", String(info.version || ""), "-Mode", "update"]);
});
/*
 * Actualizar sola: la versión nueva se descarga en segundo plano (verificada con su SHA-256) y
 * se instala AL CERRAR LumaMap, sin volver a abrirla: nunca corta un show. «Reiniciar e instalar»
 * la instala ya (y reabre la app). Lo descargado se recuerda entre sesiones (pending.json).
 */
const PENDING_FILE = () => path.join(UPD_DIR(), "pending.json");
const PENDING_EXE = () => path.join(UPD_DIR(), "LumaMap-Setup-pending.exe");
function readPending() {
  try {
    const p = JSON.parse(fs.readFileSync(PENDING_FILE(), "utf8"));
    if (!p?.version || !fs.existsSync(PENDING_EXE())) return null;
    // Ya instalada (o más vieja que la que hay): se borra.
    const num = (v) => +(String(v).match(/(\d+)$/) || [0, 0])[1];
    if (num(p.version) <= num(app.getVersion())) { fs.rmSync(PENDING_EXE(), { force: true }); fs.rmSync(PENDING_FILE(), { force: true }); return null; }
    return p;
  } catch { return null; }
}
let downloadingUpdate = null;
ipcMain.handle("update:download", async (e, url, info = {}) => {
  if (process.platform !== "win32") throw new Error("Solo en Windows");
  const have = readPending();
  if (have && have.version === String(info.version || "")) return { ready: true, version: have.version };
  if (downloadingUpdate) return downloadingUpdate;
  downloadingUpdate = (async () => {
    const file = await download(e, url, info, "LumaMap-Setup-pending-tmp.exe", true);
    fs.rmSync(PENDING_EXE(), { force: true });
    fs.renameSync(file, PENDING_EXE());
    fs.writeFileSync(PENDING_FILE(), JSON.stringify({ version: String(info.version || ""), sha256: info.sha256 || "", at: new Date().toISOString() }));
    log("update", "Versión " + info.version + " descargada: se instalará al cerrar LumaMap");
    return { ready: true, version: String(info.version || "") };
  })().finally(() => { downloadingUpdate = null; });
  return downloadingUpdate;
});
ipcMain.handle("update:pending", () => readPending());
/** Instalar ya lo descargado (cierra, instala y vuelve a abrir). */
ipcMain.handle("update:installPending", () => {
  const p = readPending();
  if (!p) throw new Error("No hay ninguna actualización descargada");
  stopServicesForUpdate();
  runUpdater(["-Installer", PENDING_EXE(), "-Version", p.version, "-Mode", "update"]);
});
// Al cerrar LumaMap con una versión descargada: se instala en silencio (sin volver a abrirla).
app.on("will-quit", () => {
  if (process.platform !== "win32" || updaterLaunched || !app.isPackaged) return;
  if (autoUpdateOff()) return;
  const p = readPending();
  if (!p) return;
  try { runUpdater(["-Installer", PENDING_EXE(), "-Version", p.version, "-Mode", "update", "-NoRelaunch"], { quit: false }); } catch (err) { log("update", "No se pudo lanzar la instalación al cerrar: " + err.message); }
});
// «Actualizar sola» apagado (lo decide la página): no se instala al cerrar.
const AUTO_OFF_FILE = () => path.join(app.getPath("userData"), "auto-update-off");
const autoUpdateOff = () => fs.existsSync(AUTO_OFF_FILE());
ipcMain.handle("update:setAuto", (_e, on) => { try { if (on) fs.rmSync(AUTO_OFF_FILE(), { force: true }); else fs.writeFileSync(AUTO_OFF_FILE(), "1"); } catch {} return !autoUpdateOff(); });

/** Volver a la versión anterior (la que guardó la última actualización). */
ipcMain.handle("update:rollback", () => {
  if (process.platform !== "win32") throw new Error("Solo en Windows");
  if (!fs.existsSync(path.join(BACKUP_DIR(), "previous", path.basename(app.getPath("exe"))))) throw new Error("No hay una versión anterior guardada");
  stopServicesForUpdate();
  runUpdater(["-Mode", "rollback"]);
});
/** Reparar: reinstala la versión actual con el instalador guardado (sin internet) o descargándolo. */
ipcMain.handle("update:repair", async (e, url, info = {}) => {
  if (process.platform !== "win32") throw new Error("Solo en Windows");
  const cached = path.join(BACKUP_DIR(), "installer", "LumaMap-Setup.exe");
  const file = fs.existsSync(cached) ? cached : await download(e, url, info);
  stopServicesForUpdate();
  runUpdater(["-Installer", file, "-Mode", "repair"]);
});
ipcMain.handle("update:status", () => {
  const prevExe = path.join(BACKUP_DIR(), "previous", path.basename(app.getPath("exe")));
  let result = null;
  try { result = JSON.parse(fs.readFileSync(RESULT_FILE(), "utf8").replace(/^\uFEFF/, "")); fs.rmSync(RESULT_FILE(), { force: true }); } catch {}
  return { canRollback: process.platform === "win32" && fs.existsSync(prevExe), canRepairOffline: fs.existsSync(path.join(BACKUP_DIR(), "installer", "LumaMap-Setup.exe")), result, logDir: logDir() };
});

/* ---------------- Registros (logs) y recuperación de cierres ---------------- */
function logDir() { return path.join(app.getPath("userData"), "logs"); }
function log(kind, msg) {
  try {
    const dir = logDir(), f = path.join(dir, "lumamap.log");
    fs.mkdirSync(dir, { recursive: true });
    if (fs.existsSync(f) && fs.statSync(f).size > 2 * 1024 * 1024) {
      for (let i = 2; i >= 1; i--) { const a = path.join(dir, `lumamap.${i}.log`), b = path.join(dir, `lumamap.${i + 1}.log`); if (fs.existsSync(a)) fs.renameSync(a, b); }
      fs.renameSync(f, path.join(dir, "lumamap.1.log"));
    }
    fs.appendFileSync(f, `${new Date().toISOString()} [${kind}] ${msg}\n`);
  } catch {}
}
ipcMain.on("log", (_e, kind, msg) => log(kind || "renderer", String(msg).slice(0, 4000)));

// Asistente (Claude): la clave queda cifrada aquí, la página nunca la ve.
require("./ai.js").setup(log);
require("./net.js").setup();
ipcMain.handle("logs:open", () => shell.openPath(logDir()));
process.on("uncaughtException", (e) => log("main", "uncaughtException: " + (e.stack || e.message)));
process.on("unhandledRejection", (e) => log("main", "unhandledRejection: " + (e?.stack || e)));
app.on("child-process-gone", (_e, d) => {
  log("process", `${d.type} terminó: ${d.reason} (código ${d.exitCode})${d.name ? " · " + d.name : ""}`);
  // El proceso de la GPU se cayó: el editor sube su protección (sus ventanas pierden el contexto WebGL y se recuperan solas).
  if (d.type === "GPU" && d.reason !== "clean-exit") log("gpu", "Proceso de la GPU caído: el editor baja la resolución de los shaders y se recupera");
});

/* ---------------- Rendimiento (datos reales del sistema) ---------------- */
// CPU y RAM: métricas de Electron de cada proceso de LumaMap. GPU (uso 3D y VRAM):
// contadores de rendimiento de Windows leídos por WMI (nombres no traducidos, así
// que funciona en Windows en español). Solo se miden con el panel Rendimiento abierto.
let gpuName = null;
const gpuStat = { util: null, vram: null, at: 0 };
let gpuProc = null;
async function gpuInfo() {
  if (gpuName !== null) return gpuName;
  try {
    const info = await app.getGPUInfo("complete");
    const r = info?.auxAttributes?.glRenderer || "";
    const dev = (info?.gpuDevice || []).find(d => d.active) || info?.gpuDevice?.[0];
    gpuName = r.replace(/^ANGLE \((.*)\)$/, "$1") || (dev ? `${dev.deviceString || ""} (vendor 0x${(dev.vendorId || 0).toString(16)})` : "");
  } catch { gpuName = ""; }
  return gpuName;
}
function perfWatch(on) {
  if (!on || process.platform !== "win32") {
    if (gpuProc) { try { gpuProc.kill(); } catch {} gpuProc = null; }
    return;
  }
  if (gpuProc) return;
  const ps = "$ErrorActionPreference='SilentlyContinue'; while($true){ " +
    "$e=(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object { $_.Name -like '*engtype_3D' } | Measure-Object UtilizationPercentage -Sum).Sum; " +
    "$m=(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory | Measure-Object DedicatedUsage -Sum).Sum; " +
    "[Console]::Out.WriteLine(\"$e;$m\"); Start-Sleep -Milliseconds 1500 }";
  gpuProc = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { windowsHide: true, cwd: os.tmpdir() });
  let buf = "";
  gpuProc.stdout.on("data", (d) => {
    buf += d.toString();
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      const [e, m] = line.split(";");
      gpuStat.util = e === "" || isNaN(+e) ? null : Math.min(100, +e);
      gpuStat.vram = m === "" || isNaN(+m) ? null : +m;
      gpuStat.at = Date.now();
    }
  });
  gpuProc.on("exit", () => { gpuProc = null; });
}
ipcMain.handle("perf:watch", (_e, on) => perfWatch(!!on));
ipcMain.handle("perf:metrics", async () => {
  const procs = app.getAppMetrics().map(p => ({ type: p.type, cpu: p.cpu?.percentCPUUsage || 0, mem: (p.memory?.workingSetSize || 0) * 1024 }));
  const fresh = Date.now() - gpuStat.at < 5000;
  return {
    cpu: procs.reduce((a, p) => a + p.cpu, 0), ram: procs.reduce((a, p) => a + p.mem, 0), procs,
    cpuModel: os.cpus()[0]?.model?.trim() || "", cores: os.cpus().length, totalMem: os.totalmem(),
    gpu: await gpuInfo(), gpuUtil: fresh ? gpuStat.util : null, vram: fresh ? gpuStat.vram : null,
  };
});
app.on("before-quit", () => { quitting = true; perfWatch(false); killFfmpeg(); });

/* ---------------- Perfil de hardware (primer inicio y panel Rendimiento) ---------------- */
ipcMain.handle("hw:profile", async () => {
  const info = await app.getGPUInfo("complete").catch(() => ({}));
  const devs = (info.gpuDevice || []).map(d => ({ vendor: d.vendorId, device: d.deviceId, active: !!d.active, name: d.deviceString || "", driver: d.driverVersion || "" }));
  let wmi = [];
  if (process.platform === "win32") {
    wmi = await new Promise((resolve) => {
      // AdapterRAM (WMI) es de 32 bits y se queda en 4 GB: la VRAM real está en el registro (qwMemorySize).
      const ps = "Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM,DriverVersion,CurrentRefreshRate | ConvertTo-Json -Compress; '|||'; " +
        "(Get-CimInstance Win32_SystemEnclosure).ChassisTypes -join ','; '|||'; [bool](Get-CimInstance Win32_Battery); '|||'; " +
        "Get-ItemProperty -Path 'HKLM:\\SYSTEM\\ControlSet001\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*' -Name DriverDesc,HardwareInformation.qwMemorySize -ErrorAction SilentlyContinue | Select-Object DriverDesc,@{n='mem';e={$_.'HardwareInformation.qwMemorySize'}} | ConvertTo-Json -Compress";
      execFileCb("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { windowsHide: true, timeout: 20000, cwd: os.tmpdir() }, (_e, out) => {
        const [gpus, chassis, battery, reg] = String(out || "").split("|||").map(x => x.trim());
        let list = []; try { list = JSON.parse(gpus); if (!Array.isArray(list)) list = [list]; } catch {}
        let mem = []; try { mem = JSON.parse(reg); if (!Array.isArray(mem)) mem = [mem]; } catch {}
        for (const g of list) { const r = mem.find(m => m && m.DriverDesc === g.Name && +m.mem > 0); g.vram = r ? +r.mem : +g.AdapterRAM || 0; }
        resolve({ gpus: list, laptop: /(^|,)(8|9|10|14|31|32)(,|$)/.test(chassis || "") || /True/i.test(battery || "") });
      });
    });
  }
  const encoders = await usableEncoders().catch(() => []);
  return {
    cpu: os.cpus()[0]?.model?.trim() || "", cores: os.cpus().length, ram: os.totalmem(), platform: process.platform,
    gpu: (info.auxAttributes?.glRenderer || "").replace(/^ANGLE \((.*)\)$/, "$1"), gpuDevices: devs, wmi,
    displays: screen.getAllDisplays().map((d, i) => ({ id: d.id, label: `Pantalla ${i + 1}`, w: d.size.width * d.scaleFactor, h: d.size.height * d.scaleFactor, hz: d.displayFrequency || 0, primary: d.id === screen.getPrimaryDisplay().id })),
    encoders,
  };
});

/* ---------------- DMX / Art-Net / sACN ---------------- */
// El servicio de red corre en su propio proceso. El editor habla con él por un
// MessagePort directo (los fotogramas DMX no pasan por este proceso). Si el
// servicio se cae, el editor lo vuelve a arrancar y reenvía la configuración.
let dmxProc = null;
function startDmx(wc) {
  if (!dmxProc) {
    dmxProc = utilityProcess.fork(path.join(__dirname, "dmx-service.mjs"), [], { serviceName: "LumaMap DMX", stdio: "pipe" });
    dmxProc.stderr?.on("data", (d) => console.error("[dmx]", d.toString()));
    const me = dmxProc;
    dmxProc.on("exit", (code) => { if (dmxProc === me) dmxProc = null; log("dmx", "Servicio DMX terminó (" + code + ")"); if (!wc.isDestroyed() && !quitting) wc.send("dmx:exit", code); });
  }
  const { port1, port2 } = new MessageChannelMain();
  dmxProc.postMessage({ t: "port" }, [port1]);
  wc.postMessage("dmx:port", null, [port2]);
  return true;
}
ipcMain.handle("dmx:start", (e) => startDmx(e.sender));

/* ---------------- Mando remoto (teléfono / tablet / otro PC) y OSC ---------------- */
let remote = { proc: null, port: 0, oscPort: 0, httpsPort: 0, pin: "", error: "" };
function settingsFile() { return path.join(app.getPath("userData"), "lumamap-settings.json"); }
function readSettings() { try { return JSON.parse(fs.readFileSync(settingsFile(), "utf8")); } catch { return {}; } }
function writeSettings(s) { try { fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2)); } catch {} }
function startRemote() {
  const st = readSettings();
  if (!st.pin) { st.pin = String(Math.floor(1000 + Math.random() * 9000)); writeSettings(st); }
  remote.pin = st.pin;
  const data = path.join(app.getPath("userData"), "remote-data");
  fs.mkdirSync(data, { recursive: true });
  const proc = utilityProcess.fork(path.join(__dirname, "remote-service.mjs"), [], {
    serviceName: "LumaMap Mando",
    env: { ...process.env, LUMAMAP_DATA: data, LUMAMAP_PIN: st.pin, LUMAMAP_REMOTE_PORT: String(st.remotePort || 8080), LUMAMAP_OSC_PORT: String(st.oscPort || 9129) },
  });
  remote.proc = proc;
  proc.on("message", (m) => {
    if (m.t === "ready") { remote.port = m.port; remote.oscPort = m.oscPort; remote.httpsPort = m.httpsPort || 0; remote.error = ""; editor?.webContents.send("remote:ready"); }
    if (m.t === "error") remote.error = m.msg;
  });
  proc.on("exit", () => { if (remote.proc === proc && !quitting) { remote.proc = null; remote.port = 0; setTimeout(startRemote, 1500); } });
}
ipcMain.handle("remote:info", () => {
  const urls = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces()))
    for (const a of addrs || []) if ((a.family === "IPv4" || a.family === 4) && !a.internal) urls.push({ name, ip: a.address, url: `http://${a.address}:${remote.port}/controller.html`,
      cam: remote.httpsPort ? `https://${a.address}:${remote.httpsPort}/phonecam.html` : "" });
  return { port: remote.port, oscPort: remote.oscPort, httpsPort: remote.httpsPort, pin: remote.pin, urls, error: remote.error };
});
// Agentes de IA por MCP (Claude Code, Cursor, Claude Desktop): con qué ejecutar server/mcp.js sin
// tener Node instalado (este mismo programa en modo Node; lee el .asar sin desempaquetar).
ipcMain.handle("agent:info", () => ({ command: process.execPath, script: path.join(__dirname, "server", "mcp.js"), env: { ELECTRON_RUN_AS_NODE: "1" }, port: remote.port }));
// Modo gráfico (ver ANGLE_MODES arriba).
ipcMain.handle("gpu:status", () => {
  const i = ANGLE_MODES.indexOf(gpuMode);
  return { mode: gpuMode || "normal", name: ANGLE_NAMES[gpuMode], next: ANGLE_MODES[i + 1] !== undefined ? ANGLE_NAMES[ANGLE_MODES[i + 1]] : null, reason: readSettings().angleReason || "" };
});
ipcMain.handle("gpu:fallback", (_e, reason) => {
  const next = ANGLE_MODES[ANGLE_MODES.indexOf(gpuMode) + 1];
  if (next === undefined) return { ok: false };
  const st = readSettings(); st.angle = next; st.angleReason = String(reason || "").slice(0, 400); writeSettings(st);
  log("warn", `GPU: el modo gráfico «${ANGLE_NAMES[gpuMode]}» falló (${String(reason || "").slice(0, 200)}); se reinicia con «${ANGLE_NAMES[next]}»`);
  setTimeout(() => { app.relaunch(); app.exit(0); }, 600);
  return { ok: true, next: ANGLE_NAMES[next] };
});
ipcMain.handle("gpu:reset", () => {
  const st = readSettings(); delete st.angle; delete st.angleReason; writeSettings(st);
  log("info", "GPU: vuelta al modo gráfico normal");
  setTimeout(() => { app.relaunch(); app.exit(0); }, 300);
  return { ok: true };
});
ipcMain.handle("remote:newPin", () => { const st = readSettings(); st.pin = String(Math.floor(1000 + Math.random() * 9000)); writeSettings(st); try { remote.proc?.kill(); } catch {} return st.pin; });
app.on("before-quit", () => { const p = remote.proc; remote.proc = null; try { p?.kill(); } catch {} });

/* ---------------- Móvil por cable USB como cámara (adb) ---------------- */
let phoneUsb = null;
function startPhoneUsb() {
  const U = require("./phoneusb.js");
  phoneUsb = U.createPhoneUsb({
    dataDir: path.join(app.getPath("userData"), "android"),
    getPort: () => remote.port, getPin: () => remote.pin,
    send: (st) => { try { editor?.webContents.send("phone:usb", st); } catch {} },
    log: (k, m) => log(k, m),
    download: (o) => U.downloadAdb({ ...o, signatureOf: require("./ai.js").signatureOf }),
  });
  phoneUsb.start();
}
ipcMain.handle("phone:status", () => phoneUsb?.status() || null);
ipcMain.handle("phone:retry", () => phoneUsb?.retry() || { ok: false });
app.on("before-quit", () => { try { phoneUsb?.stop(); } catch {} });
app.on("before-quit", () => { try { dmxProc?.kill(); } catch {} });

/* ---------------- Plugins FFGL de Resolume (.dll) ---------------- */
// Cada plugin abierto corre en su propio proceso (ffglhost.exe): si se cuelga o se cae, la app
// sigue. Solo se cargan plugins de las carpetas de Resolume encontradas o de las que añade el usuario.
const FFGL = require("./ffglhost.js");
const ffglCache = new Map();          // resultados de la búsqueda (por ruta, tamaño y fecha)
const ffglInst = new Map();           // id → { plugin, wc }
let ffglNext = 1;
const ffglHooked = new WeakSet();     // ventanas que ya cierran sus plugins al cerrarse
function ffglDirs() {
  const st = readSettings();
  const auto = FFGL.defaultDirs({ documents: app.getPath("documents") });
  const user = (st.ffglDirs || []).filter(d => typeof d === "string" && fs.existsSync(d) && !auto.includes(d));
  return { auto, user };
}
ipcMain.handle("ffgl:status", () => ({ host: !!FFGL.findHost(), platform: process.platform, ext: FFGL.PLUGIN_EXT, ...ffglDirs() }));
ipcMain.handle("ffgl:scan", async () => {
  const d = ffglDirs();
  const t = Date.now();
  const list = await FFGL.scanPlugins([...d.auto, ...d.user], { cache: ffglCache });
  log("ffgl", `Búsqueda de plugins: ${list.filter(r => r.ok).length} de ${list.length} cargan (${Date.now() - t} ms)`);
  return { ...d, plugins: list };
});
ipcMain.handle("ffgl:addFolder", async () => {
  const r = await dialog.showOpenDialog(editor, { title: "Carpeta con plugins FFGL (.dll)", properties: ["openDirectory"] });
  if (r.canceled || !r.filePaths[0]) return ffglDirs();
  const st = readSettings();
  st.ffglDirs = [...new Set([...(st.ffglDirs || []), r.filePaths[0]])];
  writeSettings(st);
  return ffglDirs();
});
ipcMain.handle("ffgl:removeFolder", (_e, dir) => {
  const st = readSettings();
  st.ffglDirs = (st.ffglDirs || []).filter(d => d !== dir);
  writeSettings(st);
  return ffglDirs();
});
ipcMain.handle("ffgl:open", async (e, file) => {
  const d = ffglDirs();
  if (typeof file !== "string" || !FFGL.insideDirs(file, [...d.auto, ...d.user])) throw new Error("Solo se cargan plugins de las carpetas de plugins (Menú → Plugins → Plugins FFGL)");
  const mine = [...ffglInst.values()].filter(x => x.wc === e.sender).length;
  if (mine >= 16) throw new Error("Demasiados plugins FFGL abiertos a la vez (máximo 16)");
  const plugin = await FFGL.openPlugin(file, { onExit: (p) => { if (!p.closed) log("ffgl", `${path.basename(file)}: ${p.conn?.dead?.reason || "el proceso terminó"}`); } });
  const id = ffglNext++;
  ffglInst.set(id, { plugin, wc: e.sender });
  if (!ffglHooked.has(e.sender)) {
    const wc = e.sender;
    ffglHooked.add(wc);
    wc.once("destroyed", () => { for (const [k, x] of ffglInst) if (x.wc === wc) { ffglInst.delete(k); x.plugin.close(); } });
  }
  log("ffgl", `Abierto ${plugin.info.name} (${plugin.info.type}, FFGL ${plugin.info.apiMajor}.${plugin.info.apiMinor}) · ${plugin.info.gl.renderer}`);
  return { id, info: plugin.info };
});
ipcMain.handle("ffgl:render", async (_e, id, req = {}) => {
  const x = ffglInst.get(id);
  if (!x) throw new Error("Ese plugin ya está cerrado");
  const input = req.input ? Buffer.from(req.input.buffer, req.input.byteOffset, req.input.byteLength) : undefined;
  const fr = await x.plugin.render({ width: req.width, height: req.height, time: req.time, bpm: req.bpm, barPhase: req.barPhase, params: req.params, input });
  return { width: fr.width, height: fr.height, data: fr.data };
});
ipcMain.handle("ffgl:close", async (_e, id) => {
  const x = ffglInst.get(id);
  ffglInst.delete(id);
  await x?.plugin.close();
});
app.on("before-quit", () => { for (const x of ffglInst.values()) x.plugin.close(); ffglInst.clear(); });

// --- Salida Spout (Windows): OBS, TouchDesigner, Resolume, MadMapper… ven la imagen sin la interfaz.
// Un proceso spoutsend.exe por sender (canal), con nombre; los fotogramas llegan del editor (RGBA).
const SPOUT = require("./spout.js");
const spoutSenders = new Map();      // nombre → { sender, wc }
ipcMain.handle("spout:status", () => ({ available: SPOUT.available(), platform: process.platform,
  senders: [...spoutSenders.values()].map(x => x.sender.info()) }));
ipcMain.handle("spout:start", async (e, name) => {
  if (!SPOUT.available()) return { ok: false, error: process.platform === "win32" ? "Falta spoutsend.exe (reinstala LumaMap)" : "Spout es de Windows (en Mac el equivalente es Syphon)" };
  const n = SPOUT.cleanName(name);
  const old = spoutSenders.get(n); if (old) { old.sender.close(); spoutSenders.delete(n); }
  const sender = new SPOUT.SpoutSender(n, { onExit: (s) => { if (spoutSenders.get(n)?.sender === s) { spoutSenders.delete(n); if (s.error) log("spout", `${n}: ${s.error}`); } } });
  const wc = e.sender;
  spoutSenders.set(n, { sender, wc });
  wc.once("destroyed", () => { const x = spoutSenders.get(n); if (x?.wc === wc) { x.sender.close(); spoutSenders.delete(n); } });
  const ok = await Promise.race([sender.ready, new Promise(r => setTimeout(() => r(null), 8000))]);
  if (ok !== true) { sender.close(); spoutSenders.delete(n); return { ok: false, error: sender.error || "spoutsend no respondió" }; }
  log("spout", `Sender «${n}» listo · ${sender.adapter}`);
  return { ok: true, name: n, adapter: sender.adapter };
});
ipcMain.handle("spout:stop", (_e, name) => { const n = SPOUT.cleanName(name), x = spoutSenders.get(n); if (x) { x.sender.close(); spoutSenders.delete(n); } return true; });
// Fotogramas: sin respuesta (send, no invoke) para no frenar el dibujo.
ipcMain.on("spout:frame", (e, name, w, h, data, flipY) => {
  const x = spoutSenders.get(SPOUT.cleanName(name));
  if (!x || x.wc !== e.sender || !data) return;
  try { x.sender.frame(w, h, Buffer.from(data.buffer || data, data.byteOffset || 0, data.byteLength), { flipY: flipY !== false }); } catch {}
});
app.on("before-quit", () => { for (const x of spoutSenders.values()) x.sender.close(); spoutSenders.clear(); });

ipcMain.handle("video:release", (_e, url) => {
  try { fs.rmSync(path.join(OPT_DIR, path.basename(decodeURIComponent(new URL(url).pathname))), { force: true }); } catch {}
});

app.whenReady().then(() => {
  // Prueba del CI (test-install.ps1): actualizar desde DENTRO de la app con un instalador local,
  // por el mismo camino que el botón «Actualizar» (servicios parados → actualizador → cerrar).
  const selfUpdate = process.env.LUMAMAP_TEST_SELF_UPDATE;
  if (selfUpdate && !AFTER_UPDATE && app.isPackaged && process.platform === "win32" && fs.existsSync(selfUpdate)) {
    setTimeout(() => { log("update", "Prueba: actualización desde la app con " + selfUpdate); stopServicesForUpdate(); runUpdater(["-Installer", selfUpdate, "-Version", app.getVersion(), "-Mode", "update"]); }, 10000);
  }
  buildMenu();
  // Windows: accesos directos (escritorio y menú Inicio) garantizados aunque falten.
  if (process.platform === "win32" && app.isPackaged) setTimeout(async () => {
    try {
      const S = require("./shortcuts.js");
      if (!S.isInstalled(process.execPath)) return;
      const made = S.ensureShortcuts({ exe: process.execPath, desktopDir: app.getPath("desktop"),
        startMenuDir: path.join(app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs"),
        pref: await S.readPref(), writeLink: (f, op, o) => shell.writeShortcutLink(f, op, o) });
      if (made.length) log("info", "Accesos directos creados: " + made.join(", "));
    } catch (e) { log("warn", "Accesos directos: " + (e?.message || e)); }
  }, 3000);
  let ipcamMod = null;
  const ipcamResponse = async (u) => {
    try {
      ipcamMod ||= await import(require("node:url").pathToFileURL(path.join(__dirname, "server", "ipcam.js")).href);
      const r = await ipcamMod.ipcamFetch(u, (url, o) => net.fetch(url, { ...o, bypassCustomProtocolHandlers: true }));
      if (!r.body) return new Response(r.error || "error", { status: r.status || 502 });
      return new Response(r.body, { headers: { "content-type": r.headers.get("content-type"), "cache-control": "no-store" } });
    } catch (e) { log("ipcam", String(e?.message || e)); return new Response("error", { status: 502 }); }
  };
  protocol.handle("app", (req) => {
    let p = decodeURIComponent(new URL(req.url).pathname);
    // Videos optimizados (carpeta temporal): la app los lee una vez y los guarda en su biblioteca.
    if (p.startsWith("/__opt/")) {
      const f = path.join(OPT_DIR, path.basename(p));
      if (!fs.existsSync(f)) return new Response("404", { status: 404 });
      return new Response(fs.readFileSync(f), { headers: { "content-type": f.endsWith(".png") ? "image/png" : "video/mp4" } });
    }
    // Cámaras Wi-Fi / IP de la red local (MJPEG o JPG): la imagen llega por app:// y se dibuja sin CORS.
    if (p === "/__ipcam") return ipcamResponse(new URL(req.url).searchParams.get("u"));
    if (p === "/" || !p) p = "/index.html";
    const file = path.normalize(path.join(WEB, p));
    if (!file.startsWith(WEB + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
      return new Response("404", { status: 404 });
    return new Response(fs.readFileSync(file), { headers: { "content-type": MIME[path.extname(file)] || "application/octet-stream" } });
  });
  // Micrófono (audio reactivo), cámara, MIDI y pantalla completa sin preguntar: es una app local.
  // Desde Chromium 124 todo Web MIDI (aunque se pida sin sysex) pasa por el permiso «midiSysex»: sin él,
  // requestMIDIAccess falla con «Permission to use Web MIDI API was not granted» y ningún controlador llega.
  const allowed = new Set(["media", "fullscreen", "midi", "midiSysex", "clipboard-sanitized-write", "window-management", "serial"]);
  const deniedLogged = new Set();
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => {
    const ok = allowed.has(perm);
    // Un permiso denegado se apunta una vez en el registro: así un fallo así no vuelve a pasar en silencio.
    if (!ok && !deniedLogged.has(perm)) { deniedLogged.add(perm); log("warn", `Permiso denegado: ${perm}`); }
    cb(ok);
  });
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => allowed.has(perm));
  // Interfaces USB-DMX (Web Serial): se elige sola la que parezca DMX (chip FTDI o nombre), sin diálogos.
  session.defaultSession.setDevicePermissionHandler((d) => d.deviceType === "serial");
  session.defaultSession.on("select-serial-port", (event, list, _wc, cb) => {
    event.preventDefault();
    const isDmx = (p) => /^(0x)?0?403$|^1027$/i.test(String(p.vendorId || "")) || /dmx|enttec|ftdi|ultradmx|eurolite/i.test(`${p.displayName || ""} ${p.portName || ""}`);
    const pick = list.find(isDmx);
    log("dmx", "USB-DMX: " + (pick ? `${pick.displayName || pick.portName}` : "ninguna interfaz") + ` (${list.length} puerto(s) serie)`);
    cb(pick ? pick.portId : "");
  });

  // Conectar o desconectar el proyector con la salida abierta: se recoloca sola.
  const displaysChanged = () => { buildMenu(); editor?.webContents.send("displays-changed"); };
  screen.on("display-added", () => { displaysChanged(); if (output) placeOutput(output); });
  // Un parpadeo del HDMI (el proyector cambia de entrada, se reinicia o negocia la señal)
  // quita la pantalla un instante: se espera a que vuelva antes de mover la salida.
  let removedTimer = 0;
  screen.on("display-removed", () => {
    displaysChanged();
    clearTimeout(removedTimer);
    removedTimer = setTimeout(() => { if (output && !output.isDestroyed() && !projectorDisplay()) output.setFullScreen(false); }, 3000);
  });
  // El proyector cambió de resolución, orientación o escala: la salida se recoloca a su medida.
  screen.on("display-metrics-changed", (_e, d, changed) => {
    if (!output || output.isDestroyed()) return;
    if (projectorDisplay()?.id === d.id && changed.some(c => c === "bounds" || c === "workArea" || c === "scaleFactor" || c === "rotation")) placeOutput(output);
  });
  // Windows no apaga la pantalla ni el proyector por inactividad mientras LumaMap está abierto
  // (en un show nadie toca el ratón y el proyector se quedaba «sin señal»).
  try { powerSaveBlocker.start("prevent-display-sleep"); } catch (e) { log("app", "No se pudo impedir que se apague la pantalla: " + e.message); }

  log("app", `LumaMap ${app.getVersion()} · Electron ${process.versions.electron} · ${os.platform()} ${os.release()}`);
  startRemote();
  // El móvil por cable se vigila en cuanto el servicio del mando está listo (necesita su puerto).
  setTimeout(startPhoneUsb, 2000);
  createEditor();
});

app.on("second-instance", () => { if (editor) { if (editor.isMinimized()) editor.restore(); editor.focus(); } });
app.on("window-all-closed", () => app.quit());
