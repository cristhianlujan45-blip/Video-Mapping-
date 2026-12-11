// server/index.js
// Backend LumaMap (opcional): sirve la app web en la red local, API de proyectos,
// mando remoto por WebSocket (RFC 6455) y OSC por UDP. Sin dependencias.
// Funciona offline en red local. Sincronización opcional cuando hay conexión.
import http from "node:http";
import https from "node:https";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dgram from "node:dgram";
import os from "node:os";
import { decodeOSC, encodeOSC } from "./osc.js";
import { FrameHub, ChannelHubs, parseChannelFrame } from "./stream.js";
import { ipcamFetch } from "./ipcam.js";
import { Readable } from "node:stream";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const WEB = path.join(ROOT, "web");
// En la app de escritorio la carpeta de la app es de solo lectura: los datos van a LUMAMAP_DATA.
const DATA = process.env.LUMAMAP_DATA || path.join(ROOT, "data");
fs.mkdirSync(DATA, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".gif": "image/gif",
  ".webmanifest": "application/manifest+json", ".ico": "image/x-icon",
  ".mp4": "video/mp4", ".wasm": "application/wasm", ".tflite": "application/octet-stream", ".mjs": "text/javascript; charset=utf-8", ".webm": "video/webm", ".mp3": "audio/mpeg", ".wav": "audio/wav",
};

/* ---------------- WebSocket (RFC 6455, mínimo y correcto) ---------------- */

export function computeAcceptKey(key) {
  return crypto.createHash("sha1")
    .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
    .digest("base64");
}

export function encodeFrame(payload, { mask = false, opcode = 0x1 } = {}) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload));
  const len = data.length;
  let header;
  if (len < 126) header = Buffer.from([0x80 | opcode, (mask ? 0x80 : 0) | len]);
  else if (len < 65536) { header = Buffer.alloc(4); header[0] = 0x80 | opcode; header[1] = (mask?0x80:0)|126; header.writeUInt16BE(len, 2); }
  else { header = Buffer.alloc(10); header[0] = 0x80 | opcode; header[1] = (mask?0x80:0)|127; header.writeBigUInt64BE(BigInt(len), 2); }
  if (!mask) return Buffer.concat([header, data]);
  const key = crypto.randomBytes(4);
  const masked = Buffer.from(data);
  for (let i = 0; i < masked.length; i++) masked[i] ^= key[i % 4];
  return Buffer.concat([header, key, masked]);
}

/** Decodifica todos los frames completos de buf. Devuelve {frames, rest}. */
export function decodeFrames(buf) {
  const frames = [];
  let off = 0;
  while (off + 2 <= buf.length) {
    const fin = (buf[off] & 0x80) !== 0;
    const opcode = buf[off] & 0x0f;
    const masked = (buf[off + 1] & 0x80) !== 0;
    let len = buf[off + 1] & 0x7f;
    let p = off + 2;
    if (len === 126) { if (p + 2 > buf.length) break; len = buf.readUInt16BE(p); p += 2; }
    else if (len === 127) { if (p + 8 > buf.length) break; len = Number(buf.readBigUInt64BE(p)); p += 8; }
    const maskLen = masked ? 4 : 0;
    if (p + maskLen + len > buf.length) break;
    const mask = masked ? buf.subarray(p, p + 4) : null;
    p += maskLen;
    let payload = buf.subarray(p, p + len);
    if (mask) {
      const un = Buffer.alloc(len);
      for (let i = 0; i < len; i++) un[i] = payload[i] ^ mask[i % 4];
      payload = un;
    }
    frames.push({ fin, opcode, payload });
    off = p + len;
  }
  return { frames, rest: buf.subarray(off) };
}

/** Envía objeto JSON por el socket con framing de servidor (sin máscara). */
export function sendJSON(sock, obj) {
  try { sock.write(encodeFrame(JSON.stringify(obj), { opcode: 0x1 })); }
  catch { /* socket cerrado */ }
}

/* ---------------- Estado de dispositivos conectados ---------------- */

const clients = new Set(); // {sock, role, id, name, ok, camId}
let nextClientId = 1;
let PIN = "";              // código para los mandos y cámaras (vacío = sin código)
let oscOut = null;         // socket UDP para enviar OSC (feedback)
let HTTPS_PORT = 0;        // puerto https (cámara del móvil), si está activo
export const outHub = new FrameHub();   // «Salida por red»: la proyección en MJPEG (/stream.mjpg)
export const netHubs = new ChannelHubs();   // y la de cada «Salida por red (TOP)» de las redes (/stream.mjpg?ch=…)
/* ---------------- Agentes de IA (MCP: server/mcp.js) ----------------
   Claude Code, Cursor… mandan herramientas a POST /api/agent; aquí se pasan a la app abierta
   (el «display» de este mismo equipo) por su WebSocket y se espera su respuesta.
   Solo desde este equipo y con un token secreto en la cabecera «x-lumamap-token» (una web
   cualquiera no puede mandar esa cabecera sin permiso). El token y el puerto se guardan en
   ~/.lumamap/agent.json (solo para el usuario), que es donde lo lee server/mcp.js. */
const agentWaits = new Map();              // id → { resolve, timer }
let agentSeq = 1;
export const agentFile = () => process.env.LUMAMAP_AGENT_FILE || path.join(os.homedir(), ".lumamap", "agent.json");
const isLoopback = (a = "") => a === "127.0.0.1" || a === "::1" || a === "::ffff:127.0.0.1";
/* Código (PIN) de 4 cifras: tras 5 intentos fallidos desde la misma dirección, esa dirección espera
   un minuto (sin esto, probar las 10 000 combinaciones por la red lleva pocos minutos). */
const pinFails = new Map();                // ip → { n, until }
const PIN_TRIES = 5, PIN_LOCK_MS = 60_000;
export function pinCheck(ip, given) {
  if (!PIN) return { ok: true };
  const now = Date.now(), f = pinFails.get(ip);
  if (f && f.until > now) return { ok: false, locked: Math.ceil((f.until - now) / 1000) };
  if (String(given || "") === PIN) { pinFails.delete(ip); return { ok: true }; }
  if (pinFails.size > 5000) pinFails.clear();     // (memoria acotada)
  const n = (f && !f.until ? f.n : 0) + 1;         // (tras una espera, se cuenta de nuevo)
  if (n < PIN_TRIES) { pinFails.set(ip, { n, until: 0 }); return { ok: false, locked: 0 }; }
  pinFails.set(ip, { n: 0, until: now + PIN_LOCK_MS });
  return { ok: false, locked: PIN_LOCK_MS / 1000 };
}
const pinMsg = (c) => c.locked ? `Demasiados intentos con un código equivocado: espera ${c.locked} s.` : "Falta el código: añade ?pin=XXXX a la dirección.";
function writeAgentFile(cfg, port) {
  try {
    fs.mkdirSync(path.dirname(cfg.file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(cfg.file, JSON.stringify({ url: `http://127.0.0.1:${port}`, port, token: cfg.token, pid: process.pid, at: new Date().toISOString() }, null, 2), { mode: 0o600 });
    try { fs.chmodSync(cfg.file, 0o600); } catch {}
  } catch (e) { console.warn("[LumaMap] no se pudo guardar el acceso para agentes:", e.message); }
}
/** Manda una herramienta a la app abierta y espera su respuesta. */
function askApp(tool, args, timeout = 120000) {
  const app = [...clients].reverse().find(c => c.role === "display" && c.ok && c.local);
  if (!app) return Promise.resolve({ error: "LumaMap no está abierto en este equipo (abre la app y vuelve a intentarlo)" });
  const id = agentSeq++;
  return new Promise((resolve) => {
    const timer = setTimeout(() => { agentWaits.delete(id); resolve({ error: "LumaMap no respondió a tiempo" }); }, timeout);
    agentWaits.set(id, { resolve, timer });
    sendJSON(app.sock, { type: "agent", id, tool: String(tool), args: args && typeof args === "object" ? args : {} });
  });
}

/** Puerto del servidor https (lo fija quien lo arranca). */
export function setHttpsPort(p) { HTTPS_PORT = Number(p) || 0; }

function broadcastState() {
  const displays = [...clients].filter(c => c.role === "display")
    .map(c => ({ id: c.id, name: c.name }));
  // Móviles conectados como cámara (con el código correcto).
  const cameras = [...clients].filter(c => c.role === "camera" && c.ok).map(c => ({ id: c.id, cam: c.camId, name: c.name }));
  for (const c of clients) {
    if (c.role === "controller")
      sendJSON(c.sock, { type: "displays", displays });
    if (c.role === "display" && c.ok) sendJSON(c.sock, { type: "cameras", cameras });
  }
}

function handleWsMessage(client, raw) {
  let msg;
  try { msg = JSON.parse(raw.toString()); } catch { return; }
  if (msg.type === "hello") {
    client.role = msg.role === "controller" ? "controller" : msg.role === "camera" ? "camera" : "display";
    client.name = String(msg.name || client.role).slice(0, 60);
    // Cámara (móvil): un identificador estable para que al reconectar siga siendo «la misma cámara».
    if (client.role === "camera") client.camId = String(msg.camId || "").replace(/[^\w-]/g, "").slice(0, 40) || "movil" + client.id;
    // Con código: los mandos y las cámaras deben enviarlo; el motor (display) solo puede ser este mismo equipo.
    let locked = 0;
    if (PIN && (client.role === "controller" || client.role === "camera")) { const c = pinCheck(client.sock.remoteAddress || "", msg.pin); client.ok = c.ok; locked = c.locked || 0; }
    else if (PIN && client.role === "display") client.ok = client.local;
    else client.ok = true;
    sendJSON(client.sock, { type: "auth", ok: client.ok, needPin: !!PIN, ...(locked ? { locked } : {}) });
    if (!client.ok) { setTimeout(() => { try { client.sock.end(); } catch {} }, 100); return; }
    broadcastState();
    return;
  }
  if (!client.ok) return;
  // Respuesta de la app a una herramienta de un agente (solo la app de este equipo).
  if (msg.type === "agentResult" && client.role === "display" && client.local) {
    const w = agentWaits.get(msg.id);
    if (w) { clearTimeout(w.timer); agentWaits.delete(msg.id); w.resolve(msg.error ? { error: String(msg.error) } : { result: msg.result }); }
    return;
  }
  // Relé: control -> displays; state -> controllers
  if (msg.type === "control") {
    for (const c of clients)
      if (c.role === "display" && c.ok) sendJSON(c.sock, { type: "control", action: msg.action, value: msg.value, id: msg.id, from: client.name });
  } else if (msg.type === "state") {
    for (const c of clients)
      if (c.role === "controller" && c.ok) sendJSON(c.sock, { type: "state", state: msg.state });
  } else if (msg.type === "rtc") {
    // Señalización WebRTC (oferta/respuesta) entre la cámara del móvil y el motor.
    // El video va directo de un equipo al otro por la red local; aquí solo pasan los SDP.
    if (client.role === "camera") {
      for (const c of clients) if (c.role === "display" && c.ok) sendJSON(c.sock, { type: "rtc", from: client.id, cam: client.camId, name: client.name, data: msg.data });
    } else if (client.role === "display") {
      for (const c of clients) if (c.role === "camera" && c.ok && c.id === msg.to) sendJSON(c.sock, { type: "rtc", data: msg.data });
    }
  } else if (msg.type === "oscSend" && client.role === "display" && oscOut) {
    // Feedback OSC hacia superficies de control (TouchOSC, Lemur, consolas…)
    try {
      const args = (msg.args || []).map(v => typeof v === "number" ? { type: Number.isInteger(v) && msg.int ? "i" : "f", value: v } : typeof v === "boolean" ? { type: v ? "T" : "F" } : { type: "s", value: String(v) });
      oscOut.send(encodeOSC(String(msg.address), args), Number(msg.port), String(msg.host));
    } catch { /* destino inválido */ }
  }
}

/**
 * Imagen de la cámara de un móvil por el propio WebSocket (JPEG): para el móvil por
 * cable USB (adb reverse), donde WebRTC no puede conectar. Al motor le llega con
 * la cámara delante: [largo del id (1 byte)][id][JPEG]. Si el motor va con retraso,
 * se descarta la imagen (mejor saltar un fotograma que acumular segundos de retraso).
 */
function relayFrame(client, payload) {
  if (client.role !== "camera" || !client.ok || payload.length > 4_000_000) return;
  const id = Buffer.from(client.camId || "", "utf8").subarray(0, 255);
  const frame = encodeFrame(Buffer.concat([Buffer.from([id.length]), id, payload]), { opcode: 0x2 });
  for (const c of clients) if (c.role === "display" && c.ok && c.sock.writableLength < 2_000_000) { try { c.sock.write(frame); } catch {} }
}

function onUpgrade(req, sock) {
  const key = req.headers["sec-websocket-key"];
  if (!key) { sock.destroy(); return; }
  sock.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
    "Upgrade: websocket\r\nConnection: Upgrade\r\n" +
    `Sec-WebSocket-Accept: ${computeAcceptKey(key)}\r\n\r\n`
  );
  sock.setNoDelay(true);
  const ra = sock.remoteAddress || "";
  const client = { sock, role: "display", id: nextClientId++, name: "cliente", ok: false, local: ra === "127.0.0.1" || ra === "::1" || ra === "::ffff:127.0.0.1" };
  clients.add(client);
  let buf = Buffer.alloc(0);
  sock.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    const { frames, rest } = decodeFrames(buf);
    buf = Buffer.from(rest);
    for (const f of frames) {
      if (f.opcode === 0x8) { sock.end(); }                       // close
      else if (f.opcode === 0x9) { sock.write(encodeFrame(f.payload, { opcode: 0xA })); } // ping->pong
      else if (f.opcode === 0x1 && f.fin) handleWsMessage(client, f.payload);
      else if (f.opcode === 0x2 && f.fin) {
        // Del motor (este mismo equipo): un fotograma de la salida por red. De un móvil: su cámara.
        if (client.role === "display" && client.ok && client.local) { const c = parseChannelFrame(f.payload); if (c) netHubs.push(c.ch, c.jpeg); else outHub.push(f.payload); }
        else relayFrame(client, f.payload);
      }
      // Nota: la fragmentación no la usa el protocolo LumaMap.
    }
  });
  const drop = () => { if (clients.delete(client)) broadcastState(); };
  sock.on("close", drop);
  sock.on("error", drop);
  // El otro lado cerró (sin trama de cierre): se termina también y se avisa ya.
  sock.on("end", () => { drop(); try { sock.end(); } catch {} });
}

/* ---------------- HTTP: estáticos + API proyectos ---------------- */

function safeJoin(baseDir, urlPath) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath); } catch { return null; }
  const p = path.normalize(path.join(baseDir, decoded));
  return p === baseDir || p.startsWith(baseDir + path.sep) ? p : null;
}

/**
 * tls: { cert, key } → servidor https (misma app y mismo WebSocket): lo usa el
 * móvil como cámara, porque los navegadores solo dan la cámara a páginas seguras.
 */
export function createServer({ port = 8080, host = "0.0.0.0", osc = true, oscPort = 9129, pin = "", tls = null, agent = false } = {}) {
  PIN = String(pin || "");
  // Puente para agentes de IA (solo en el servidor http de este equipo, nunca en el https del móvil).
  const AGENT = agent && !tls ? { token: crypto.randomBytes(24).toString("hex"), file: typeof agent === "string" ? agent : agentFile() } : null;
  const handler = (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (url.pathname === "/api/agent") {
      const json = (code, o) => { res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(o)); };
      if (!AGENT) return json(404, { error: "no disponible" });
      if (!isLoopback(req.socket.remoteAddress)) return json(403, { error: "solo desde este equipo" });
      const tok = String(req.headers["x-lumamap-token"] || "");
      if (tok.length !== AGENT.token.length || !crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(AGENT.token))) return json(401, { error: "token incorrecto" });
      if (req.method !== "POST") return json(405, { error: "usa POST" });
      let body = "";
      req.on("data", c => { body += c; if (body.length > 2_000_000) req.destroy(); });
      req.on("end", async () => {
        let m; try { m = JSON.parse(body); } catch { return json(400, { error: "JSON no válido" }); }
        if (!m || typeof m.tool !== "string") return json(400, { error: "falta «tool»" });
        json(200, await askApp(m.tool, m.args));
      });
      return;
    }
    if (url.pathname === "/api/ping") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, app: "lumamap", displays: [...clients].filter(c => c.role === "display").length, httpsPort: HTTPS_PORT,
        ips: Object.values(os.networkInterfaces()).flat().filter(a => a && (a.family === "IPv4" || a.family === 4) && !a.internal).map(a => a.address) }));
      return;
    }
    // API: proyectos en el backend (sincronización opcional). Con código, desde otro equipo de la red
    // hace falta el código (cabecera x-lumamap-pin o ?pin=): si no, cualquiera de la misma Wi-Fi
    // podría leer o sobrescribir los proyectos.
    if (url.pathname.startsWith("/api/projects") && PIN && !isLoopback(req.socket.remoteAddress)) {
      const c = pinCheck(req.socket.remoteAddress || "", req.headers["x-lumamap-pin"] || url.searchParams.get("pin"));
      if (!c.ok) { res.writeHead(c.locked ? 429 : 401, { "content-type": "application/json; charset=utf-8" }); res.end(JSON.stringify({ ok: false, error: pinMsg(c) })); return; }
    }
    if (url.pathname === "/api/projects" && req.method === "GET") {
      const list = fs.readdirSync(DATA).filter(f => f.endsWith(".json"))
        .map(f => { try { const j = JSON.parse(fs.readFileSync(path.join(DATA, f))); return { name: j.name || f, file: f, updated: j.updatedAt || null }; } catch { return { name: f, file: f }; } });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(list));
      return;
    }
    if (url.pathname === "/api/projects" && req.method === "POST") {
      let body = "";
      req.on("data", c => { body += c; if (body.length > 512 * 1024 * 1024) req.destroy(); });
      req.on("end", () => {
        try {
          const proj = JSON.parse(body);
          if (!proj || typeof proj !== "object" || !proj.name) throw new Error("proyecto inválido");
          const fname = proj.name.replace(/[^\w\- ]/g, "_").slice(0, 80) + ".json";
          proj.updatedAt = new Date().toISOString();
          fs.writeFileSync(path.join(DATA, fname), JSON.stringify(proj));
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: true, file: fname }));
        } catch (e) {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: String(e.message) }));
        }
      });
      return;
    }
    const m = url.pathname.match(/^\/api\/projects\/([^/]+)$/);
    if (m && req.method === "GET") {
      const fname = m[1].endsWith(".json") ? m[1] : m[1] + ".json";
      const f = safeJoin(DATA, "/" + fname);
      if (f && fs.existsSync(f)) {
        res.writeHead(200, { "content-type": "application/json" });
        fs.createReadStream(f).pipe(res);
      } else { res.writeHead(404); res.end(JSON.stringify({ ok: false })); }
      return;
    }
    // Salida por red (MJPEG): con código, hay que pasarlo en la dirección (?pin=1234).
    // Cámaras Wi-Fi / IP de la red local (MJPEG o JPG) por el mismo origen que la página.
    if (url.pathname === "/__ipcam") {
      ipcamFetch(url.searchParams.get("u")).then((r) => {
        if (!r.body) { res.writeHead(r.status || 502, { "content-type": "text/plain; charset=utf-8" }); res.end(r.error || "error"); return; }
        res.writeHead(200, { "content-type": r.headers.get("content-type"), "cache-control": "no-store" });
        const rd = Readable.fromWeb(r.body);
        rd.on("error", () => res.destroy()); res.on("close", () => rd.destroy());
        rd.pipe(res);
      }).catch(() => { try { res.writeHead(502); res.end(); } catch {} });
      return;
    }
    if (url.pathname === "/stream.mjpg" || url.pathname === "/frame.jpg" || url.pathname === "/stream/channels") {
      if (PIN) { const c = pinCheck(req.socket.remoteAddress || "", url.searchParams.get("pin")); if (!c.ok) { res.writeHead(c.locked ? 429 : 401, { "content-type": "text/plain; charset=utf-8" }); res.end(pinMsg(c)); return; } }
      if (url.pathname === "/stream/channels") { res.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "no-store" }); res.end(JSON.stringify({ channels: netHubs.list() })); return; }
      const ch = url.searchParams.get("ch");
      if (ch) netHubs.handle(ch, url.pathname, req, res);
      else outHub.handle(url.pathname, req, res);
      return;
    }
    // Estáticos
    const filePath = safeJoin(WEB, url.pathname === "/" ? "/index.html" : url.pathname);
    if (filePath && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      res.writeHead(200, { "content-type": MIME[path.extname(filePath)] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("404 - recurso no encontrado");
    }
  };
  const srv = tls ? https.createServer({ cert: tls.cert, key: tls.key }, handler) : http.createServer(handler);
  if (AGENT) srv.on("listening", () => writeAgentFile(AGENT, srv.address().port));
  srv.on("upgrade", (req, sock) => {
    if (new URL(req.url, "http://x").pathname === "/ws") onUpgrade(req, sock);
    else sock.destroy();
  });
  if (osc) {
    const sock = dgram.createSocket("udp4");
    const ctl = (action, value) => {
      for (const c of clients)
        if (c.role === "display") sendJSON(c.sock, { type: "control", action, value, from: "osc" });
    };
    sock.on("message", (msg) => {
      let m;
      try { m = decodeOSC(msg); } catch { return; } // datagrama no OSC: se ignora
      const v = m.args.map(a => a.value);
      // Todo mensaje OSC llega al motor de parámetros (OSC LEARN y /lumamap/param/...).
      for (const c of clients) if (c.role === "display" && c.ok) sendJSON(c.sock, { type: "osc", address: m.address, args: v });
      switch (m.address) {
        case "/lumap/play": ctl("play"); break;
        case "/lumap/pause": ctl("pause"); break;
        case "/lumap/stop": ctl("stop"); break;
        case "/lumap/next": ctl("next"); break;
        case "/lumap/prev": ctl("prev"); break;
        case "/lumap/scene": ctl("goto", v[0]); break;        // índice 0-based
        case "/lumap/brightness": ctl("brightness", v[0]); break; // 0..1
        case "/lumap/opacity": ctl("opacity", v[0]); break;   // 0..1
        case "/lumap/blackout": ctl("blackout"); break;
      }
    });
    sock.on("error", () => {}); // si el puerto está ocupado, se opera sin OSC
    srv.on("listening", () => { try { sock.bind(oscPort, host); } catch {} });
    srv.osc = sock;
    oscOut = dgram.createSocket("udp4");
    oscOut.on("error", () => {});
  }
  return srv;
}

/**
 * Arranca el servidor https de la cámara del móvil en el primer puerto libre desde
 * «want». Devuelve una promesa con el puerto (0 si no se pudo).
 */
export async function startHttps({ want = 8443, pin = "", dataDir = DATA, host = "0.0.0.0" } = {}) {
  const { loadCertificate } = await import("./tls.js");
  let tls;
  try { tls = loadCertificate(dataDir); } catch { return 0; }
  for (let p = want; p < want + 20; p++) {
    const srv = createServer({ port: p, osc: false, pin, tls });
    const ok = await new Promise((resolve) => { srv.once("error", () => resolve(false)); srv.listen(p, host, () => resolve(true)); });
    if (ok) { setHttpsPort(p); return p; }
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const port = Number(process.env.PORT || 8080);
  const srv = createServer({ port, agent: true });
  srv.listen(port, () => {
    console.log(`[LumaMap] backend en http://0.0.0.0:${port}`);
  });
  const hp = await startHttps({ want: Number(process.env.HTTPS_PORT || 8443) });
  // Mostrar IPs locales para facilitar conexión de Android
  for (const [name, addrs] of Object.entries(os.networkInterfaces()))
    for (const a of addrs || [])
      if (a.family === "IPv4" && !a.internal) {
        console.log(`[LumaMap] red local -> http://${a.address}:${port}  (${name})`);
        if (hp) console.log(`[LumaMap] móvil como cámara -> https://${a.address}:${hp}/phonecam.html`);
      }
}
