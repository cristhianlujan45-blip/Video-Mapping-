// Puente seguro entre la ventana (app web) y la parte de escritorio (Electron).
const { contextBridge, ipcRenderer, webUtils } = require("electron");

// El puerto del servicio DMX llega al preload y se pasa a la página (un
// MessagePort no puede cruzar contextBridge, pero sí window.postMessage).
ipcRenderer.on("dmx:port", (e) => window.postMessage("lumamap:dmx-port", "*", e.ports));

contextBridge.exposeInMainWorld("LumaDesktop", {
  isDesktop: true,
  platform: process.platform,
  version: ipcRenderer.sendSync("app-version"),
  checkUpdate: (url) => ipcRenderer.invoke("update:check", url),
  installUpdate: (url, info) => ipcRenderer.invoke("update:install", url, info),
  /** Actualizar sola: descargar en segundo plano, ¿hay algo descargado?, instalarlo ya, encender/apagar. */
  downloadUpdate: (url, info) => ipcRenderer.invoke("update:download", url, info),
  pendingUpdate: () => ipcRenderer.invoke("update:pending"),
  installPendingUpdate: () => ipcRenderer.invoke("update:installPending"),
  setAutoUpdate: (on) => ipcRenderer.invoke("update:setAuto", on),
  rollbackUpdate: () => ipcRenderer.invoke("update:rollback"),
  repairInstall: (url, info) => ipcRenderer.invoke("update:repair", url, info),
  updateStatus: () => ipcRenderer.invoke("update:status"),
  openLogs: () => ipcRenderer.invoke("logs:open"),
  log: (kind, msg) => ipcRenderer.send("log", kind, msg),
  hardwareProfile: () => ipcRenderer.invoke("hw:profile"),
  onUpdateProgress: (cb) => { ipcRenderer.removeAllListeners("update:progress"); ipcRenderer.on("update:progress", (_e, p) => cb(p)); },
  /** Recibe los comandos del menú de la ventana (ids del registro de comandos). */
  onCommand: (cb) => ipcRenderer.on("command", (_e, id) => cb(id)),
  /** Pantallas conectadas: [{id, label, width, height, primary, isOutput}]. */
  displays: () => ipcRenderer.invoke("displays"),
  /** Elige la pantalla de salida (proyector) y abre/coloca allí la ventana de salida. */
  setOutputDisplay: (id) => ipcRenderer.invoke("output-display", id),
  onDisplaysChanged: (cb) => ipcRenderer.on("displays-changed", () => cb()),
  setFullScreen: (on) => ipcRenderer.invoke("fullscreen", on),
  /** Optimiza un video al importarlo (si hace falta). Devuelve {action, reason, url?, ms, encoder}. */
  optimizeVideo: (file, target) => {
    const p = webUtils.getPathForFile(file);
    return p ? ipcRenderer.invoke("video:optimize", p, target) : Promise.resolve({ action: "keep", reason: "sin ruta" });
  },
  releaseVideo: (url) => ipcRenderer.invoke("video:release", url),
  /** Cola de conversión (archivos pesados en segundo plano): ruta del archivo, plan rápido y convertir por ruta. */
  filePath: (file) => { try { return webUtils.getPathForFile(file) || ""; } catch { return ""; } },
  planMedia: (filePath, target) => ipcRenderer.invoke("video:plan", filePath, target),
  convertPath: (filePath, target) => ipcRenderer.invoke("video:optimize", filePath, target),
  onVideoProgress: (cb) => ipcRenderer.on("video:progress", (_e, d) => cb(d)),
  /** Métricas reales: CPU/RAM por proceso, GPU, uso de GPU y VRAM (Windows). */
  metrics: () => ipcRenderer.invoke("perf:metrics"),
  perfWatch: (on) => ipcRenderer.invoke("perf:watch", on),
  /** Arranca (o reconecta) el servicio DMX; el puerto llega como mensaje "lumamap:dmx-port". */
  dmxStart: () => ipcRenderer.invoke("dmx:start"),
  onDmxExit: (cb) => ipcRenderer.on("dmx:exit", (_e, code) => cb(code)),
  /** Mando remoto y OSC: { port, oscPort, pin, urls:[{name,url}] }. */
  remoteInfo: () => ipcRenderer.invoke("remote:info"),
  /** Cómo conectar un agente de IA por MCP: { command, script, env, port }. */
  agentInfo: () => ipcRenderer.invoke("agent:info"),
  remoteNewPin: () => ipcRenderer.invoke("remote:newPin"),
  onRemoteReady: (cb) => ipcRenderer.on("remote:ready", () => cb()),
  /** Móvil Android por cable USB como cámara: estado del vigilante (adb) y reintentar. */
  phoneUsb: {
    status: () => ipcRenderer.invoke("phone:status"),
    retry: () => ipcRenderer.invoke("phone:retry"),
    onChange: (cb) => { const f = (_e, st) => cb(st); ipcRenderer.on("phone:usb", f); return () => ipcRenderer.removeListener("phone:usb", f); },
  },
  /** Descargas de internet (buscar GIF): solo https y solo internet. Devuelve { ok, status, type, data }. */
  net: { get: (url, opts) => ipcRenderer.invoke("net:get", url, opts) },
  /** Plugins FFGL de Resolume (.dll): cada uno corre en su propio proceso (ffglhost). */
  /** Modo gráfico (motor ANGLE): estado, probar el siguiente si la tarjeta falla, volver al normal. */
  gpu: {
    status: () => ipcRenderer.invoke("gpu:status"),
    fallback: (reason) => ipcRenderer.invoke("gpu:fallback", reason),
    reset: () => ipcRenderer.invoke("gpu:reset"),
  },
  ffgl: {
    status: () => ipcRenderer.invoke("ffgl:status"),
    scan: () => ipcRenderer.invoke("ffgl:scan"),
    addFolder: () => ipcRenderer.invoke("ffgl:addFolder"),
    removeFolder: (dir) => ipcRenderer.invoke("ffgl:removeFolder", dir),
    open: (file) => ipcRenderer.invoke("ffgl:open", file),
    /** req: { width, height, time, bpm, barPhase, params, input? (RGBA) } → { width, height, data (RGBA) }. */
    render: (id, req) => ipcRenderer.invoke("ffgl:render", id, req),
    close: (id) => ipcRenderer.invoke("ffgl:close", id),
  },
  /** Salida Spout (Windows): cada sender es un proceso spoutsend.exe; los fotogramas van en RGBA. */
  spout: {
    status: () => ipcRenderer.invoke("spout:status"),
    start: (name) => ipcRenderer.invoke("spout:start", name),
    stop: (name) => ipcRenderer.invoke("spout:stop", name),
    frame: (name, w, h, data, flipY = true) => ipcRenderer.send("spout:frame", name, w, h, data, flipY),
  },
  /** Asistente (Claude): la clave se guarda cifrada en el proceso principal. */
  ai: {
    status: () => ipcRenderer.invoke("ai:status"),
    setKey: (key) => ipcRenderer.invoke("ai:setKey", key),
    step: (req) => ipcRenderer.invoke("ai:step", req),
    cancel: () => ipcRenderer.invoke("ai:cancel"),
    /** IA local (Ollama): solo este equipo o la red local. */
    http: (req) => ipcRenderer.invoke("ai:http", req),
    ollamaStart: (endpoint) => ipcRenderer.invoke("ai:ollamaStart", endpoint),
    pull: (req) => ipcRenderer.invoke("ai:pull", req),
    pullCancel: () => ipcRenderer.invoke("ai:pullCancel"),
    ollamaFound: () => ipcRenderer.invoke("ai:ollamaFound"),
    ollamaInstall: () => ipcRenderer.invoke("ai:ollamaInstall"),
    onInstallProgress: (cb) => { const f = (_e, p) => cb(p); ipcRenderer.on("ai:installProgress", f); return () => ipcRenderer.removeListener("ai:installProgress", f); },
    onPullProgress: (cb) => { const f = (_e, p) => cb(p); ipcRenderer.on("ai:pullProgress", f); return () => ipcRenderer.removeListener("ai:pullProgress", f); },
  },
});
