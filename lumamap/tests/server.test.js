// tests/server.test.js — backend opcional: estáticos, API, WebSocket RFC 6455 y OSC por UDP.
import assert from "node:assert/strict";
import net from "node:net";
import dgram from "node:dgram";
import crypto from "node:crypto";
import fs from "node:fs";
import { computeAcceptKey, encodeFrame, decodeFrames, createServer, startHttps } from "../server/index.js";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { encodeOSC, decodeOSC } from "../server/osc.js";
import { createProject } from "../web/js/model.js";
import { test, report } from "./harness.js";

console.log("== WebSocket RFC 6455 ==");
await test("clave de aceptación del RFC", () => {
  assert.equal(computeAcceptKey("dGhlIHNhbXBsZSBub25jZQ=="), "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=");
});
await test("frames con máscara (corto, medio y largo) ida y vuelta", () => {
  for (const n of [5, 1000, 70000]) {
    const payload = crypto.randomBytes(n);
    const { frames, rest } = decodeFrames(encodeFrame(payload, { mask: true }));
    assert.deepEqual(Buffer.from(frames[0].payload), payload);
    assert.equal(rest.length, 0);
  }
});
await test("frames partidos se acumulan", () => {
  const f = encodeFrame(Buffer.from("hola lumamap"), { mask: true });
  const r1 = decodeFrames(f.subarray(0, 3));
  assert.equal(r1.frames.length, 0);
  const r2 = decodeFrames(Buffer.concat([Buffer.from(r1.rest), f.subarray(3)]));
  assert.equal(r2.frames[0].payload.toString(), "hola lumamap");
});

console.log("== OSC 1.0 ==");
await test("codificar / decodificar i, f, s, T, F", () => {
  const m = decodeOSC(encodeOSC("/lumap/scene", [{ type: "i", value: 3 }, { type: "f", value: 0.5 }, { type: "s", value: "hola" }, { type: "T" }, { type: "F" }]));
  assert.equal(m.address, "/lumap/scene");
  assert.deepEqual(m.args.map(a => a.value), [3, 0.5, "hola", true, false]);
});

function wsClient(port, role, extra = {}) {
  const key = crypto.randomBytes(16).toString("base64");
  const sock = net.connect(port, "127.0.0.1");
  const api = { sock, onmsg: null, send: (o) => { if (sock.writable) sock.write(encodeFrame(JSON.stringify(o), { mask: true })); } };
  let buf = Buffer.alloc(0), hs = false;
  sock.on("connect", () => sock.write(`GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\n\r\n`));
  sock.on("data", (d) => {
    buf = Buffer.concat([buf, d]);
    if (!hs && buf.includes("\r\n\r\n")) {
      hs = true; buf = buf.subarray(buf.indexOf("\r\n\r\n") + 4);
      api.send({ type: "hello", role, ...extra });
      api.onmsg?.({ type: "__open" });
    }
    if (hs) {
      const { frames, rest } = decodeFrames(buf); buf = Buffer.from(rest);
      for (const f of frames) if (f.opcode === 2) api.onbin?.(Buffer.from(f.payload));
      for (const f of frames) if (f.opcode === 1) { if (process.env.DBG) console.log(role, "<-", f.payload.toString().slice(0, 120)); api.onmsg?.(JSON.parse(f.payload.toString())); }
    }
  });
  return api;
}

console.log("== Backend (integración real) ==");
const srv = createServer({ port: 0, oscPort: 0 });
await new Promise(r => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
const base = `http://127.0.0.1:${port}`;
await test("sirve el editor, la salida y el mando", async () => {
  for (const [p, re] of [["/", /LumaMap/], ["/output.html", /Salida/], ["/controller.html", /Mando/], ["/js/editor.js", /import/]]) {
    const r = await fetch(base + p);
    assert.equal(r.status, 200, p);
    assert.match(await r.text(), re);
  }
});
await test("bloquea rutas fuera de web/ (path traversal)", async () => {
  for (const p of ["/..%2fpackage.json", "/%2e%2e/server/index.js", "/..%5c..%5cpackage.json"]) {
    const r = await fetch(base + p);
    assert.equal(r.status, 404, p);
  }
});
await test("api/ping responde (la app detecta el mando remoto)", async () => {
  const j = await (await fetch(base + "/api/ping")).json();
  assert.equal(j.ok, true);
});
await test("API de proyectos: guardar y leer", async () => {
  const proj = createProject("PruebaBackend");
  let r = await fetch(base + "/api/projects", { method: "POST", body: JSON.stringify(proj) });
  assert.equal((await r.json()).ok, true);
  r = await fetch(base + "/api/projects/PruebaBackend");
  assert.equal((await r.json()).name, "PruebaBackend");
  r = await fetch(base + "/api/projects", { method: "POST", body: '{"x":1}' });
  assert.equal(r.status, 400);
  fs.rmSync(new URL("../data/PruebaBackend.json", import.meta.url), { force: true });
});
await test("mando → display: el control llega a la app", async () => {
  const display = wsClient(port, "display");
  await new Promise(r => { display.onmsg = (m) => m.type === "__open" && r(); });
  const controller = wsClient(port, "controller");
  const got = await new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error("timeout")), 3000);
    display.onmsg = (m) => { if (m.type === "control") { clearTimeout(to); res(m); } };
    controller.onmsg = (m) => { if (m.type === "displays" && m.displays.length) controller.send({ type: "control", action: "goto", value: 2 }); };
  });
  assert.deepEqual([got.action, got.value], ["goto", 2]);
  display.onmsg = controller.onmsg = null;
  display.sock.end(); controller.sock.end();
});
await test("OSC por UDP: /lumap/blackout llega al display", async () => {
  const oscPort = srv.osc.address?.().port ?? await new Promise(r => srv.osc.on("listening", () => r(srv.osc.address().port)));
  const display = wsClient(port, "display");
  const got = new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error("timeout")), 3000);
    display.onmsg = (m) => {
      if (m.type === "__open") setTimeout(() => { const u = dgram.createSocket("udp4"); u.send(encodeOSC("/lumap/blackout", []), oscPort, "127.0.0.1", () => u.close()); }, 100);
      if (m.type === "control") { clearTimeout(to); res(m); }
    };
  });
  const m = await got;
  assert.deepEqual([m.action, m.from], ["blackout", "osc"]);
  display.sock.end();
});
const nextMsg = (c, type, pred = () => true, ms = 3000) => new Promise((res, rej) => {
  const to = setTimeout(() => rej(new Error("timeout esperando " + type)), ms);
  const prev = c.onmsg;
  c.onmsg = (m) => { prev?.(m); if (m.type === type && pred(m)) { clearTimeout(to); c.onmsg = prev; res(m); } };
});
await test("móvil como cámara: el motor ve el móvil conectado y la señalización WebRTC va y vuelve", async () => {
  const display = wsClient(port, "display");
  await nextMsg(display, "__open");
  const listed = nextMsg(display, "cameras", (m) => m.cameras.length > 0);
  const cam = wsClient(port, "camera", { camId: "abc-123", name: "Galaxy S23" });
  const l = await listed;
  assert.deepEqual(l.cameras.map(c => [c.cam, c.name]), [["abc-123", "Galaxy S23"]]);
  const camId = l.cameras[0].id;
  // Oferta del móvil → motor (con quién la manda).
  const offer = nextMsg(display, "rtc");
  cam.send({ type: "rtc", data: { sdp: { type: "offer", sdp: "v=0 oferta" } } });
  const o = await offer;
  assert.deepEqual([o.from, o.cam, o.name, o.data.sdp.type], [camId, "abc-123", "Galaxy S23", "offer"]);
  // Respuesta del motor → solo a ese móvil.
  const answer = nextMsg(cam, "rtc");
  display.send({ type: "rtc", to: camId, data: { sdp: { type: "answer", sdp: "v=0 respuesta" } } });
  assert.equal((await answer).data.sdp.type, "answer");
  // Un mando no puede hacerse pasar por el motor ni recibe la señalización.
  const ctl = wsClient(port, "controller");
  await nextMsg(ctl, "__open");
  let leaked = false; ctl.onmsg = (m) => { if (m.type === "rtc") leaked = true; };
  cam.send({ type: "rtc", data: { sdp: { type: "offer", sdp: "v=0" } } });
  await new Promise(r => setTimeout(r, 200));
  assert.equal(leaked, false);
  // Se desconecta: el motor ve la lista vacía.
  const gone = nextMsg(display, "cameras");
  cam.sock.end();
  assert.deepEqual((await gone).cameras, []);
  display.sock.end(); ctl.sock.end();
});
await test("https propio para la cámara del móvil: certificado guardado, misma app y /api/ping dice el puerto", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lumamap-tls-"));
  const free = await new Promise(r => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
  const hp = await startHttps({ want: free, dataDir: dir, host: "127.0.0.1" });
  assert.equal(hp, free);
  const ca = fs.readFileSync(path.join(dir, "lumamap-https.crt"), "utf8");
  const x = new crypto.X509Certificate(ca);
  assert.match(x.subjectAltName, /IP Address:127\.0\.0\.1/);
  const page = await new Promise((res, rej) => https.get({ host: "127.0.0.1", port: hp, path: "/", ca, servername: "localhost" }, (r) => { let b = ""; r.on("data", d => b += d); r.on("end", () => res(b)); }).on("error", rej));
  assert.match(page, /LumaMap/);
  assert.equal((await (await fetch(base + "/api/ping")).json()).httpsPort, hp);
  // Al volver a arrancar se reutiliza el mismo certificado (el móvil no avisa otra vez).
  const again = fs.readFileSync(path.join(dir, "lumamap-https.crt"), "utf8");
  const { loadCertificate } = await import("../server/tls.js");
  assert.equal(loadCertificate(dir).cert, again);
});
await test("móvil por cable USB: sus imágenes JPEG llegan al motor con su nombre delante (y no a un mando)", async () => {
  const display = wsClient(port, "display");
  await nextMsg(display, "__open");
  const ctl = wsClient(port, "controller");
  await nextMsg(ctl, "__open");
  const listed = nextMsg(display, "cameras", (m) => m.cameras.length > 0);
  const cam = wsClient(port, "camera", { camId: "usb-1", name: "Redmi Note 15 Pro" });
  await listed;
  let leaked = false; ctl.onbin = () => { leaked = true; };
  const got = new Promise(r => { display.onbin = r; });
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), crypto.randomBytes(30000)]);
  cam.sock.write(encodeFrame(jpeg, { mask: true, opcode: 0x2 }));
  const b = await got;
  assert.equal(b[0], 5);
  assert.equal(b.subarray(1, 6).toString(), "usb-1");
  assert.deepEqual(b.subarray(6), jpeg);
  // Un mando no puede mandar imágenes haciéndose pasar por cámara.
  let fake = false; display.onbin = () => { fake = true; };
  ctl.sock.write(encodeFrame(jpeg, { mask: true, opcode: 0x2 }));
  await new Promise(r => setTimeout(r, 200));
  assert.equal(fake, false); assert.equal(leaked, false);
  display.sock.end(); ctl.sock.end(); cam.sock.end();
});
await test("salida por red de las redes de nodos: cada canal con su MJPEG (/stream.mjpg?ch=…), la lista de canales y la proyección sigue aparte", async () => {
  const { channelFrame, parseChannelFrame } = await import("../server/stream.js");
  const display = wsClient(port, "display");
  await nextMsg(display, "__open");
  const jpeg = (n) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(n), Buffer.from([0xff, 0xd9])]);
  const mainBefore = (await fetch(base + "/frame.jpg")).status;
  const a = jpeg(3000), b = jpeg(4000);
  assert.deepEqual(parseChannelFrame(channelFrame("red1", a)).jpeg, a);
  assert.equal(parseChannelFrame(channelFrame("Mal nombre!", a)), null, "solo nombres simples");
  display.sock.write(encodeFrame(channelFrame("red1", a), { mask: true, opcode: 0x2 }));
  display.sock.write(encodeFrame(channelFrame("luces_2", b), { mask: true, opcode: 0x2 }));
  await new Promise(r => setTimeout(r, 150));
  assert.deepEqual(Buffer.from(await (await fetch(base + "/frame.jpg?ch=red1")).arrayBuffer()), a);
  assert.deepEqual(Buffer.from(await (await fetch(base + "/frame.jpg?ch=luces_2")).arrayBuffer()), b);
  const list = await (await fetch(base + "/stream/channels")).json();
  assert.deepEqual(list.channels.map(c => c.name).sort(), ["luces_2", "red1"]);
  assert.ok(list.channels.every(c => c.live));
  const none = await fetch(base + "/frame.jpg?ch=nada");
  assert.equal(none.status, 404); assert.match(await none.text(), /Salida por red/);
  // La proyección (sin canal) no cambia: sigue sin imagen.
  assert.equal(mainBefore, 503); assert.equal((await fetch(base + "/frame.jpg")).status, 503);
  display.sock.end();
});
await test("salida por red: el motor manda la proyección en JPEG y sale por /stream.mjpg y /frame.jpg (para OBS, vMix, TouchDesigner)", async () => {
  const http = await import("node:http");
  // Sin nada enviado todavía: lo dice claro.
  const r0 = await fetch(base + "/frame.jpg");
  assert.equal(r0.status, 503); assert.match(await r0.text(), /Salida por red/);
  const display = wsClient(port, "display");
  await nextMsg(display, "__open");
  const jpeg = (n) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(n), Buffer.from([0xff, 0xd9])]);
  const f1 = jpeg(20000);
  display.sock.write(encodeFrame(f1, { mask: true, opcode: 0x2 }));
  await new Promise(r => setTimeout(r, 150));
  const r1 = await fetch(base + "/frame.jpg");
  assert.equal(r1.headers.get("content-type"), "image/jpeg");
  assert.deepEqual(Buffer.from(await r1.arrayBuffer()), f1);
  // El video: partes JPEG una detrás de otra; llega la actual y la siguiente.
  const parts = [];
  const req = http.get(base + "/stream.mjpg");
  const done = new Promise((resolve, reject) => {
    req.on("response", (res) => {
      assert.match(res.headers["content-type"], /multipart\/x-mixed-replace; boundary=lumaframe/);
      let buf = Buffer.alloc(0);
      res.on("data", (d) => {
        buf = Buffer.concat([buf, d]);
        for (;;) {
          const h = buf.indexOf("\r\n\r\n"); if (h < 0) break;
          const len = +/Content-Length: (\d+)/.exec(buf.subarray(0, h).toString())[1];
          if (buf.length < h + 4 + len) break;
          parts.push(buf.subarray(h + 4, h + 4 + len)); buf = buf.subarray(h + 4 + len + 2);
          if (parts.length === 2) { req.destroy(); resolve(); return; }
        }
      });
    }).on("error", (e) => { if (parts.length < 2) reject(e); });
  });
  await new Promise(r => setTimeout(r, 100));
  const f2 = jpeg(5000);
  display.sock.write(encodeFrame(f2, { mask: true, opcode: 0x2 }));
  await done;
  assert.deepEqual(parts[0], f1); assert.deepEqual(parts[1], f2);
  // Lo que no es JPEG no entra; y una cámara no puede ponerse como salida.
  display.sock.write(encodeFrame(Buffer.from("no soy una imagen"), { mask: true, opcode: 0x2 }));
  const cam = wsClient(port, "camera", { camId: "c9" });
  await nextMsg(cam, "auth");
  cam.sock.write(encodeFrame(jpeg(100), { mask: true, opcode: 0x2 }));
  await new Promise(r => setTimeout(r, 150));
  assert.deepEqual(Buffer.from(await (await fetch(base + "/frame.jpg")).arrayBuffer()), f2);
  display.sock.end(); cam.sock.end();
  // Con código, la dirección necesita ?pin=.
  const s3 = createServer({ port: 0, osc: false, pin: "7777" });
  await new Promise(r => s3.listen(0, "127.0.0.1", r));
  const b3 = `http://127.0.0.1:${s3.address().port}`;
  assert.equal((await fetch(b3 + "/frame.jpg")).status, 401);
  assert.notEqual((await fetch(b3 + "/frame.jpg?pin=7777")).status, 401);
  s3.closeAllConnections?.(); s3.close();
});
await test("con código (PIN): una cámara sin el código no entra y el motor no la ve", async () => {
  const s2 = createServer({ port: 0, osc: false, pin: "4321" });
  await new Promise(r => s2.listen(0, "127.0.0.1", r));
  const p2 = s2.address().port;
  const display = wsClient(p2, "display");
  await nextMsg(display, "__open");
  const bad = wsClient(p2, "camera", { camId: "x", pin: "0000" });
  assert.equal((await nextMsg(bad, "auth")).ok, false);
  const listed = nextMsg(display, "cameras", (m) => m.cameras.length > 0);
  const good = wsClient(p2, "camera", { camId: "ok1", name: "iPhone", pin: "4321" });
  assert.equal((await nextMsg(good, "auth")).ok, true);
  assert.deepEqual((await listed).cameras.map(c => c.cam), ["ok1"]);
  display.sock.end(); good.sock.end();
  s2.closeAllConnections?.(); s2.close();
});
await test("con código (PIN): los proyectos no se leen ni se sobrescriben desde otro equipo sin él, y 5 fallos = 1 minuto de espera", async () => {
  const { pinCheck } = await import("../server/index.js");
  const lan = Object.values(os.networkInterfaces()).flat().find(a => a && (a.family === "IPv4" || a.family === 4) && !a.internal)?.address;
  const s4 = createServer({ port: 0, osc: false, pin: "2468" });
  await new Promise(r => s4.listen(0, "0.0.0.0", r));
  try {
    const port = s4.address().port;
    // Este mismo equipo (la app): sin código, como siempre.
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/projects`)).status, 200);
    if (lan) {   // otro equipo de la red (la IP de la red local de esta máquina no es «este equipo»)
      assert.equal((await fetch(`http://${lan}:${port}/api/projects`)).status, 401);
      assert.equal((await fetch(`http://${lan}:${port}/api/projects`, { method: "POST", body: JSON.stringify(createProject("Intruso")) })).status, 401);
      assert.ok(!fs.existsSync(new URL("../data/Intruso.json", import.meta.url)), "no escribió nada");
      assert.equal((await fetch(`http://${lan}:${port}/api/projects`, { headers: { "x-lumamap-pin": "2468" } })).status, 200);
    } else console.log("    (sin red local: solo se prueba el bloqueo)");
    // Fuerza bruta: 5 códigos malos desde una dirección → espera; el bueno tampoco entra hasta que pase.
    const ip = "203.0.113.9";
    for (let i = 0; i < 4; i++) assert.deepEqual(pinCheck(ip, "000" + i), { ok: false, locked: 0 });
    assert.equal(pinCheck(ip, "0009").locked, 60);
    assert.equal(pinCheck(ip, "2468").ok, false, "bloqueado aunque acierte");
    assert.equal(pinCheck("203.0.113.10", "2468").ok, true, "las demás direcciones siguen igual");
  } finally { s4.closeAllConnections?.(); s4.close(); }
});
srv.osc.close();
await test("cámaras Wi-Fi / IP: el puente /__ipcam trae MJPEG y JPG de la red local y nada de internet", async () => {
  const { isLocalHost } = await import("../server/ipcam.js");
  for (const ok of ["192.168.1.50", "10.0.0.2", "172.20.1.1", "127.0.0.1", "camara", "cam-1.local", "169.254.3.4"]) assert.ok(isLocalHost(ok), ok);
  for (const no of ["8.8.8.8", "example.com", "172.32.0.1", "192.169.1.1", "999.1.1.1", ""]) assert.ok(!isLocalHost(no), no);
  const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
  let auth = "";
  const cam = http.createServer((req, res) => {
    auth = req.headers.authorization || "";
    if (req.url === "/snapshot.jpg") { res.writeHead(200, { "content-type": "image/jpeg" }); res.end(JPG); return; }
    if (req.url === "/page") { res.writeHead(200, { "content-type": "text/html" }); res.end("<html>"); return; }
    res.writeHead(200, { "content-type": "multipart/x-mixed-replace; boundary=frame" });
    res.write("--frame\r\nContent-Type: image/jpeg\r\n\r\n"); res.write(JPG); res.end("\r\n--frame--\r\n");
  });
  await new Promise(r => cam.listen(0, "127.0.0.1", r));
  const cu = `http://127.0.0.1:${cam.address().port}`;
  try {
    let r = await fetch(`${base}/__ipcam?u=${encodeURIComponent(cu + "/snapshot.jpg")}`);
    assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "image/jpeg");
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), JPG);
    r = await fetch(`${base}/__ipcam?u=${encodeURIComponent(cu.replace("//", "//ana:secreto@") + "/video")}`);
    assert.match(r.headers.get("content-type"), /^multipart\/x-mixed-replace/);
    assert.ok((await r.arrayBuffer()).byteLength > JPG.length);
    assert.equal(auth, "Basic " + Buffer.from("ana:secreto").toString("base64"), "usuario y contraseña de la dirección");
    assert.equal((await fetch(`${base}/__ipcam?u=${encodeURIComponent(cu + "/page")}`)).status, 415, "una página no es una imagen");
    assert.equal((await fetch(`${base}/__ipcam?u=${encodeURIComponent("http://8.8.8.8/x.jpg")}`)).status, 403, "internet no");
    assert.equal((await fetch(`${base}/__ipcam?u=${encodeURIComponent("file:///etc/passwd")}`)).status, 400);
  } finally { cam.close(); }
  const W = await import("../web/js/ipcam.js");
  assert.deepEqual(W.normalizeIpUrl("192.168.1.50:8080/video"), { ok: true, url: "http://192.168.1.50:8080/video" });
  assert.ok(W.normalizeIpUrl("rtsp://192.168.1.5/live").rtsp);
  assert.ok(!W.normalizeIpUrl("http://example.com/cam.mjpg").ok);
  assert.ok(W.isSnapshotUrl("http://x/snapshot.jpg") && !W.isSnapshotUrl("http://x/video"));
});
srv.closeAllConnections?.();
srv.close();
report();
// Los sockets WebSocket ya actualizados no los cierra srv.close(): se termina explícitamente.
process.exit(process.exitCode || 0);
