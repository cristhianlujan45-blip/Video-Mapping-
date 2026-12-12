// web/js/sources.js
// Fuentes de contenido en tiempo de ejecución: videos, imágenes, GIF/WebP
// animados (ImageDecoder), cámara en vivo y textos. Lo usan el editor y la
// salida; cada ventana carga sus propios elementos desde IndexedDB.
import { getMedia } from "./store.js";
import { HapVideo, hapInfo } from "./happlay.js";
import { stepTransport, isPlain } from "./transport.js";
import { isPhoneKey, phoneStream, waitPhone, listPhones, onPhoneChange } from "./phonecam.js";
import { isIpKey, openIpCam, ipCamEntries } from "./ipcam.js";

export const ACCEPT = "image/*,video/*,.gif,.webp,.mp4,.webm,.mov,.mkv,.m4v,.avi,.wmv,.flv,.mpg,.mpeg,.ts,.mts,.m2ts,.3gp,.mxf";

export function kindOf(mime, name = "") {
  if (/^video\//.test(mime) || /\.(mp4|webm|mov|mkv|m4v|avi|wmv|flv|mpe?g|ts|mts|m2ts|3gp|mxf|ogv)$/i.test(name)) return "video";
  if (/^image\//.test(mime) || /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(name)) return "image";
  return null;
}

/** Decodifica GIF/WebP animado a fotogramas (si el navegador tiene ImageDecoder). */
async function decodeAnimated(blob) {
  if (typeof ImageDecoder === "undefined") return null;
  try {
    const type = blob.type || "image/gif";
    if (!(await ImageDecoder.isTypeSupported(type))) return null;
    const dec = new ImageDecoder({ data: await blob.arrayBuffer(), type });
    await dec.tracks.ready;
    const track = dec.tracks.selectedTrack;
    if (!track || !track.animated || track.frameCount < 2) { dec.close(); return null; }
    const frames = [];
    let total = 0;
    const n = Math.min(track.frameCount, 400);
    for (let i = 0; i < n; i++) {
      const { image } = await dec.decode({ frameIndex: i });
      const dur = Math.max(20, (image.duration || 100000) / 1000);
      frames.push({ bmp: await createImageBitmap(image), start: total, dur });
      total += dur;
      image.close();
    }
    dec.close();
    return { frames, total };
  } catch { return null; }
}

function disposeRuntime(rt) {
  if (rt.el && rt.el.pause) { rt.el.pause(); rt.el.removeAttribute("src"); rt.el.load?.(); }
  rt.dispose?.();
  if (rt.url) URL.revokeObjectURL(rt.url);
}
/** Runtime de un medio: {id, kind, el, width, height, source(t), frameKey(t)} */
export async function createRuntime(rec) {
  const url = URL.createObjectURL(rec.blob);
  const kind = rec.kind || kindOf(rec.mime || rec.blob.type, rec.name);
  const rt = { id: rec.id, name: rec.name, kind, url, el: null, width: rec.width || 0, height: rec.height || 0 };
  // HAP (.mov de Resolume, MadMapper…): no lo abre <video>; lo reproduce happlay.js en la GPU.
  if (kind === "video" && (rec.codec === "hap" || /\.mov$/i.test(rec.name || "") || /quicktime/i.test(rec.mime || ""))) {
    const v = rec.codec === "hap" || await hapInfo(rec.blob) ? await HapVideo.open(rec.blob) : null;
    if (v) {
      rt.el = v; rt.hap = v.info.name;
      rt.width = v.videoWidth; rt.height = v.videoHeight; rt.duration = v.duration;
      rt.source = () => v;
      rt.frameKey = () => v.frameKey();
      return rt;
    }
  }
  if (kind === "video") {
    const v = document.createElement("video");
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto";
    v.setAttribute("playsinline", ""); v.crossOrigin = "anonymous";
    v.src = url;
    await new Promise((res) => {
      const done = () => res();
      v.addEventListener("loadeddata", done, { once: true });
      v.addEventListener("error", done, { once: true });
      setTimeout(done, 8000);
    });
    if (v.error) throw new Error(`No se puede reproducir "${rec.name}" en este dispositivo (códec no soportado). Convierte a MP4 H.264.`);
    rt.el = v;
    rt.width = v.videoWidth; rt.height = v.videoHeight; rt.duration = v.duration;
    rt.source = () => v;
    rt.frameKey = () => v.readyState >= 2 ? v.currentTime : -1;
    return rt;
  }
  const anim = /gif|webp|png|avif/i.test(rec.mime || rec.blob.type) ? await decodeAnimated(rec.blob) : null;
  if (anim) {
    rt.kind = "anim";
    rt.width = anim.frames[0].bmp.width; rt.height = anim.frames[0].bmp.height;
    const at = (t) => {
      const ms = ((t * 1000) % anim.total + anim.total) % anim.total;
      let lo = 0, hi = anim.frames.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (anim.frames[mid].start <= ms) lo = mid; else hi = mid - 1; }
      return lo;
    };
    rt.source = (t) => anim.frames[at(t)].bmp;
    rt.frameKey = (t) => at(t);
    rt.dispose = () => anim.frames.forEach(f => f.bmp.close && f.bmp.close());
    return rt;
  }
  const img = new Image();
  img.decoding = "async";
  await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error(`No se puede abrir la imagen "${rec.name}"`)); img.src = url; });
  rt.el = img;
  rt.width = img.naturalWidth || 1024; rt.height = img.naturalHeight || 1024;
  rt.source = () => img;
  rt.frameKey = () => 0;
  if (/gif|webp/i.test(rec.mime || rec.blob.type)) {
    // Sin ImageDecoder: el navegador anima la imagen si está en el documento;
    // se sube a la GPU unas 15 veces por segundo.
    rt.kind = "anim";
    img.setAttribute("aria-hidden", "true");
    img.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0.01;pointer-events:none";
    document.body?.append(img);
    rt.frameKey = () => Math.floor(performance.now() / 66);
    rt.dispose = () => img.remove();
  }
  return rt;
}

/** Conjunto de medios cargados en esta ventana. */
export class MediaPool {
  constructor() {
    this.items = new Map();     // id -> runtime
    this.pending = new Map();   // id -> Promise
    this.playing = false;
    this.onChange = () => {};
  }
  get(id) { return this.items.get(id) || null; }
  /** Carga (una sola vez) el medio desde IndexedDB. */
  ensure(id) {
    if (!id || this.items.has(id)) return Promise.resolve(this.items.get(id) || null);
    if (this.pending.has(id)) return this.pending.get(id);
    const p = (async () => {
      const rec = await getMedia(id);
      if (!rec) return null;
      const rt = await createRuntime(rec);
      // Mientras se preparaba, otro camino (p. ej. al terminar una conversión) ya lo añadió: se usa ese.
      if (this.items.has(id)) { disposeRuntime(rt); return this.items.get(id); }
      this.items.set(id, rt);
      if (rt.kind === "video" && this.playing) rt.el.play().catch(() => {});
      this.onChange();
      return rt;
    })().catch((e) => { console.warn(e); return null; }).finally(() => this.pending.delete(id));
    this.pending.set(id, p);
    return p;
  }
  add(rt) {
    const old = this.items.get(rt.id);
    if (old && old !== rt) disposeRuntime(old);   // no deja un video viejo decodificando a escondidas
    this.items.set(rt.id, rt);
    if (rt.kind === "video" && this.playing) rt.el.play().catch(() => {});
  }
  remove(id) {
    const rt = this.items.get(id);
    if (!rt) return;
    disposeRuntime(rt);
    this.items.delete(id);
  }
  videos() { return [...this.items.values()].filter(r => r.kind === "video"); }
  setPlaying(on) {
    this.playing = on;
    for (const r of this.videos()) { if (on) r.el.play().catch(() => {}); else r.el.pause(); }
  }
  restart() { for (const r of this.videos()) { try { r.el.currentTime = 0; } catch {} } }
  /** Volumen y velocidad: los decide el look que usa cada video. */
  applyLookAudio(looks, muted) {
    const vol = new Map(), rate = new Map();
    for (const l of looks) {
      if (l.source.type !== "media") continue;
      vol.set(l.source.mediaId, Math.max(vol.get(l.source.mediaId) || 0, l.volume || 0));
      if (isPlain(l.play)) rate.set(l.source.mediaId, l.rate || 1);   // con transporte, la velocidad la pone transport()
    }
    for (const r of this.videos()) {
      const v = muted ? 0 : (vol.get(r.id) || 0);
      r.el.muted = v <= 0;
      if (v > 0) r.el.volume = Math.min(1, v);
      if (!rate.has(r.id)) continue;
      const rr = rate.get(r.id);
      if (r.el.playbackRate !== rr) r.el.playbackRate = rr;
    }
  }
  /** Bucle / una vez / reversa / ida y vuelta, entrada-salida y al tempo (transport.js). */
  transport(looks, dt, bpm, playing) {
    const ctl = new Map();
    for (const l of looks) if (l.source.type === "media" && !ctl.has(l.source.mediaId)) ctl.set(l.source.mediaId, l);
    for (const r of this.videos()) {
      const l = ctl.get(r.id), v = r.el;
      if (!l || isPlain(l.play)) { if (r.tp) { r.tp = null; v.loop = true; if (playing && v.paused) v.play().catch(() => {}); } continue; }
      r.tp = r.tp || {};
      v.loop = false;
      if (!playing) continue;
      const s = stepTransport(r.tp, l.play, v.currentTime, v.duration, Math.min(dt, 0.1), l.rate || 1, bpm);
      if (s.native) { if (v.playbackRate !== s.rate) v.playbackRate = s.rate; if (v.paused) v.play().catch(() => {}); }
      else if (!v.paused) v.pause();
      if (s.seek != null && Math.abs(v.currentTime - s.seek) > 1 / 120 && !v.seeking) { try { v.currentTime = s.seek; } catch {} }
    }
  }
  clear() { for (const id of [...this.items.keys()]) this.remove(id); }
}

/* ---------------- Cámara ---------------- */

// Varias cámaras a la vez: «default» sigue la preferencia trasera/frontal y
// cualquier otra clave es el deviceId de una cámara concreta (USB, capturadora,
// cámara del móvil…). Cada una se abre una sola vez por ventana.
const cams = new Map();      // clave -> { el, stream, source, frameKey, kind, key }
const opening = new Map();   // clave -> Promise
let facing = (() => { try { return localStorage.getItem("lumamap:camFacing") || "environment"; } catch { return "environment"; } })();
export const cameraFacing = () => facing;
/**
 * Cámara principal: la que usa TODO lo que pide «la cámara» sin elegir una concreta (Contenido →
 * Cámara, efectos de cámara, Interactivo, sensores, tracking…). Puede ser una USB, una capturadora,
 * el móvil o una cámara Wi-Fi. Vacía = la del equipo (trasera/frontal en el móvil). Es de este
 * equipo (cada ordenador tiene sus cámaras), no del proyecto.
 */
let mainCam = (() => { try { return localStorage.getItem("lumamap:mainCam") || ""; } catch { return ""; } })();
export const mainCamera = () => mainCam;
export function setMainCamera(id) {
  id = id && id !== "default" ? String(id) : "";
  if (id === mainCam) return;
  mainCam = id;
  try { localStorage.setItem("lumamap:mainCam", id); } catch {}
}
/** «default» (o vacío) → la cámara principal si hay una elegida. */
const realKey = (key) => (!key || key === "default") && mainCam ? mainCam : (key || "default");
/** Clave de la cámara que usa una fuente. */
export const camKey = (src) => (src && src.camId) || "default";
/** Cambia entre cámara trasera («environment») y frontal («user»). */
export function setCameraFacing(f) {
  facing = f === "user" ? "user" : "environment";
  try { localStorage.setItem("lumamap:camFacing", facing); } catch {}
  stopCamera("default", { raw: true });   // la del equipo (no la principal elegida)
}
/** Video de una cámara (se abre una vez y se comparte). */
/**
 * ¿Sigue valiendo la cámara abierta? Una pista parada con stop() no avisa con «ended», y el
 * móvil puede cambiar de pista (Wi-Fi → cable): entonces hay que volver a abrirla.
 */
function stale(key, c) {
  if (c.ip) return !!c.lostAt;   // cámara IP: se cortó la imagen
  if (!c.stream.getVideoTracks().some(t => t.readyState === "live")) return true;
  if (isPhoneKey(key)) { const cur = phoneStream(key); return !!cur && cur !== c.stream; }
  return false;
}
function dropStale(key) {
  const c = cams.get(key);
  if (!c || !stale(key, c)) return false;
  cams.delete(key);
  if (c.ip) { c.stop(); lost.set(key, Date.now()); return true; }
  try { c.el.pause(); c.el.srcObject = null; } catch {}
  return true;
}
export function getCamera(key = "default") {
  key = realKey(key);
  dropStale(key);
  if (cams.has(key)) return Promise.resolve(cams.get(key));
  if (opening.has(key)) return opening.get(key);
  const p = (async () => {
    // Cámara Wi-Fi / IP (MJPEG o foto JPG por HTTP): una imagen que se renueva sola.
    if (isIpKey(key)) {
      let cam;
      try { cam = await openIpCam(key); } catch (e) { lost.set(key, Date.now()); throw e; }
      cams.set(key, cam); lost.delete(key);
      return cam;
    }
    let stream;
    if (isPhoneKey(key)) stream = phoneStream(key) || await waitPhone(key);   // móvil por Wi-Fi/USB (WebRTC)
    else {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no permite usar la cámara");
      const size = { width: { ideal: 1280 }, height: { ideal: 720 } };
      const video = key === "default" ? { facingMode: { ideal: facing }, ...size } : { deviceId: { exact: key }, ...size };
      stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
    }
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.setAttribute("playsinline", "");
    v.srcObject = stream;
    // Si aún no hay imagen, play() puede fallar: se reintenta al llegar el primer fotograma.
    v.addEventListener("loadeddata", () => { if (v.paused) v.play().catch(() => {}); });
    await v.play().catch(() => {});
    const cam = { el: v, stream, key, source: () => v, frameKey: () => v.currentTime, kind: "camera" };
    cams.set(key, cam);
    lost.delete(key);
    // Cámara desconectada (cable, USB, otra app): se marca y se vuelve a abrir sola al volver.
    for (const tr of stream.getVideoTracks()) tr.addEventListener("ended", () => { if (cams.get(key) === cam) { cams.delete(key); lost.set(key, Date.now()); } });
    return cam;
  })().finally(() => opening.delete(key));
  opening.set(key, p);
  return p;
}
export function cameraIfReady(key = "default") {
  key = realKey(key);
  if (dropStale(key)) { getCamera(key).catch(() => {}); return null; }
  const c = cams.get(key) || null;
  if (c?.ip) return c;
  // Un video de cámara que se quedó en pausa (play() falló al abrir, pestaña en segundo plano…) vuelve a andar.
  if (c && c.el.paused && !c.retrying) { c.retrying = true; c.el.play().catch(() => {}).finally(() => { c.retrying = false; }); }
  return c;
}
const lost = new Map();      // clave -> cuándo se perdió
/** ¿Esta cámara se desconectó (y aún no ha vuelto)? */
export const cameraLost = (key = "default") => lost.has(realKey(key));
if (typeof navigator !== "undefined" && navigator.mediaDevices?.addEventListener)
  navigator.mediaDevices.addEventListener("devicechange", () => { for (const k of lost.keys()) getCamera(k).catch(() => {}); });
let offlineCanvas = null;
/** Imagen «CÁMARA DESCONECTADA» para las superficies que usan una cámara perdida. */
export function offlineImage() {
  if (offlineCanvas) return offlineCanvas;
  offlineCanvas = document.createElement("canvas");
  offlineCanvas.width = 640; offlineCanvas.height = 360;
  const c = offlineCanvas.getContext("2d");
  c.fillStyle = "#0b0d12"; c.fillRect(0, 0, 640, 360);
  c.strokeStyle = "#ff453a"; c.lineWidth = 6; c.strokeRect(10, 10, 620, 340);
  c.fillStyle = "#ff453a"; c.font = "bold 44px system-ui, sans-serif"; c.textAlign = "center";
  c.fillText("CÁMARA DESCONECTADA", 320, 175);
  c.fillStyle = "#e8eef8"; c.font = "24px system-ui, sans-serif"; c.fillText("se reconecta sola al volver", 320, 220);
  return offlineCanvas;
}
/** Cierra una cámara (o todas si no se indica). */
export function stopCamera(key, { raw = false } = {}) {
  if (key && !raw) key = realKey(key);
  for (const [k, c] of [...cams]) {
    if (key && k !== key) continue;
    if (c.ip) c.stop();
    else if (!isPhoneKey(k)) c.stream.getTracks().forEach(t => t.stop());   // el video del móvil lo gestiona phonecam.js
    cams.delete(k);
  }
}
/**
 * Qué es cada cámara, por el nombre con el que se anuncia (Windows, Android y
 * macOS dan el modelo): sensor de profundidad 3D, cámara infrarroja, escáner 3D,
 * capturadora, cámara virtual (móvil u OBS) o webcam. Los sensores 3D publican
 * varias cámaras (color, profundidad e infrarrojos): stream dice cuál es cada una.
 */
const CAMERA_KINDS = [
  { kind: "scanner", name: "Escáner 3D", re: /revopoint|cr-?scan|einscan|shining ?3d|artec|structure sensor|creality|\bpop ?[23]\b|range ?2|mini ?2/i },
  { kind: "depth", name: "Sensor de profundidad 3D", re: /realsense|depth|profundidad|orbbec|astra|femto|gemini ?\d|\bzed\b|stereolabs|oak-?d|luxonis|kinect|xtion|primesense|\btof\b|time.of.flight|lidar|structure core|occipital|helios|tof camera/i },
  { kind: "ir", name: "Cámara infrarroja", re: /infrared|infrarroj|\bir\b|ir camera|windows hello|night ?vision|noir/i },
  { kind: "capture", name: "Capturadora", re: /capture|cam ?link|elgato|avermedia|hdmi|magewell|blackmagic|decklink|ezcap|usb3?\.?0? video|video grabber/i },
  { kind: "phone", name: "Móvil por USB", re: /android webcam|android camera|pixel \d|galaxy|iphone|continuity|redmi|xiaomi|motorola|moto [ge]\d|oneplus|huawei|honor/i },
  { kind: "virtual", name: "Cámara virtual / móvil", re: /\bobs\b|virtual|droidcam|iriun|\bcamo\b|\bndi\b|epoccam|manycam|snap camera|ivcam/i },
];
export function classifyCamera(label = "") {
  const k = CAMERA_KINDS.find(x => x.re.test(label)) || { kind: "webcam", name: "Cámara" };
  // La última palabra manda («RealSense Depth Camera 435 with RGB Module Depth» es la de profundidad).
  const last = (label.trim().match(/([\p{L}]+)\W*$/u)?.[1] || "").toLowerCase();
  const stream = /^(depth|profundidad)$/.test(last) ? "depth" : /^(infrared|infrarrojos|ir)$/.test(last) ? "ir" : /^(rgb|color|colour)$/.test(last) ? "color"
    : /rgb|color|colour|hd camera/i.test(label) ? "color" : /depth|profundidad/i.test(label) ? "depth" : /infrared|infrarroj|\bir\b/i.test(label) ? "ir" : "color";
  // Los sensores 3D y las cámaras infrarrojas ven a la gente aunque esté quieta y a oscuras.
  const sensor = (k.kind === "depth" || k.kind === "scanner") && stream !== "color" || k.kind === "ir" || stream === "ir";
  return { kind: k.kind, kindName: k.name, stream, sensor, is3d: k.kind === "depth" || k.kind === "scanner" };
}
/** Nombre para mostrar: el tipo delante y sin marcas que confundan. */
export const cameraName = (c) => c.kind === "webcam" ? c.label : `${c.kindName}${c.stream === "depth" ? " (profundidad)" : c.stream === "ir" ? " (infrarrojos)" : c.is3d ? " (color)" : ""} · ${c.label.replace(/kinect/ig, "3D")}`;

/** Cámaras conectadas: [{ id, label, kind, kindName, stream, sensor, is3d }]. Los nombres aparecen tras dar permiso. */
export async function listCameras() {
  let out = [];
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    out = all.filter(d => d.kind === "videoinput" && d.deviceId).map((d, i) => {
      const label = d.label || `Cámara ${i + 1}`;
      return { id: d.deviceId, label, ...classifyCamera(label) };
    });
  } catch {}
  // Y los móviles conectados por Wi-Fi o cable USB (página de cámara de LumaMap).
  return [...out, ...listPhones().filter(p => p.online || cams.has(p.id)), ...ipCamEntries()];
}
// Un móvil que vuelve (o manda un video nuevo): se recoge solo, como una webcam que se vuelve a enchufar.
onPhoneChange((key) => {
  const s = phoneStream(key), c = cams.get(key);
  if (s && c && c.stream !== s) { c.stream = s; c.el.srcObject = s; c.el.play().catch(() => {}); lost.delete(key); for (const tr of s.getVideoTracks()) tr.addEventListener("ended", () => { if (cams.get(key) === c) { cams.delete(key); lost.set(key, Date.now()); } }); }
  else if (s && lost.has(key)) getCamera(key).catch(() => {});
  // Se cortó: «CÁMARA DESCONECTADA» y vuelve sola cuando el móvil reconecta.
  else if (!s && c) { cams.delete(key); lost.set(key, Date.now()); }
});
/** Avisa cuando se enchufa una cámara nueva: cb([cámaras nuevas]). */
export function watchCameras(cb) {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.addEventListener) return;
  let known = null;
  const check = async () => {
    const list = await listCameras();
    const ids = new Set(list.map(c => c.id));
    if (known) { const fresh = list.filter(c => !known.has(c.id)); if (fresh.length) cb(fresh, list); }
    known = ids;
  };
  check();
  navigator.mediaDevices.addEventListener("devicechange", check);
}

/* ---------------- Texto ---------------- */

/** Animaciones de texto disponibles. */
export const TEXT_ANIMS = [
  ["none", "Fijo"], ["marquee", "Marquesina ←"], ["marqueeR", "Marquesina →"], ["credits", "Créditos ↑"],
  ["typewriter", "Máquina de escribir"], ["letters", "Letra a letra"], ["wave", "Ola"], ["bounce", "Rebote"],
  ["rainbow", "Arcoíris"], ["karaoke", "Karaoke"], ["pulse", "Pulso ♪"], ["blink", "Parpadeo"],
  ["neon", "Neón que tiembla"], ["glitch", "Glitch"], ["shake", "Temblor"], ["zoom", "Zoom"], ["fade", "Aparecer"],
];

const fract = (x) => x - Math.floor(x);
const hashf = (n) => fract(Math.sin(n * 127.1) * 43758.5453);

/**
 * Pinta un texto (centrado y ajustado al tamaño) en un canvas, animado en el
 * instante t (segundos). beat = golpe de la música (0..1) para «Pulso».
 */
export function renderText(canvas, src, t = 0, beat = 0) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.clearRect(0, 0, W, H);
  if (src.textBg && !/^#?[0-9a-f]{6}00$/i.test(src.textBg)) { ctx.fillStyle = src.textBg; ctx.fillRect(0, 0, W, H); }
  const anim = src.textAnim || "none";
  const sp = (src.textSpeed ?? 1);
  const tt = t * sp;
  const scroll = anim === "marquee" || anim === "marqueeR";
  const text = String(src.text || "");
  const lines = scroll ? [text.replace(/\n/g, "   ")] : text.split("\n");
  const font = src.font || "sans-serif";
  let size = H / Math.max(1, lines.length) * (scroll ? 0.7 : 0.8);
  ctx.font = `900 ${size}px ${font}`;
  if (!scroll) {
    const widest = Math.max(1, ...lines.map(l => ctx.measureText(l).width));
    size = Math.min(size, size * (W * 0.92) / widest);
    ctx.font = `900 ${size}px ${font}`;
  }
  ctx.textBaseline = "middle";
  const color = src.textColor || "#fff";
  const glow = src.textGlow || 0, outline = src.textOutline || 0;
  const total = text.replace(/\n/g, "").length || 1;
  const lh = size * 1.1;
  let y0 = H / 2 - (lines.length - 1) * lh / 2;

  // Transformaciones de todo el texto
  let alpha = 1, scale = 1, dx = 0, dy = 0;
  if (anim === "blink") alpha = fract(tt * 1.5) < 0.6 ? 1 : 0.05;
  if (anim === "pulse") scale = 1 + beat * 0.22 + Math.sin(tt * 4) * 0.03;
  if (anim === "zoom") { const k = fract(tt * 0.35); scale = 0.2 + k * 1.1; alpha = Math.min(1, k * 4) * Math.min(1, (1 - k) * 5); }
  if (anim === "fade") alpha = 0.5 + 0.5 * Math.sin(tt * 1.6);
  if (anim === "neon") alpha = hashf(Math.floor(tt * 14)) > 0.12 ? 1 : 0.25;
  if (anim === "shake") { dx = (hashf(Math.floor(tt * 30)) - 0.5) * size * 0.08; dy = (hashf(Math.floor(tt * 30) + 7) - 0.5) * size * 0.08; }
  if (anim === "credits") { const blockH = lines.length * lh; y0 = H + blockH / 2 - fract(tt * 0.12) * (H + blockH) - (lines.length - 1) * lh / 2; }
  ctx.globalAlpha = alpha;
  ctx.translate(W / 2 + dx, H / 2 + dy); ctx.scale(scale, scale); ctx.translate(-W / 2, -H / 2);

  const glowAmt = anim === "neon" ? Math.max(glow, 0.8) : glow;
  const draw = (str, x, y, fill) => {
    if (glowAmt > 0) { ctx.shadowColor = fill; ctx.shadowBlur = size * glowAmt * 0.6; }
    if (outline > 0) { ctx.lineWidth = size * outline * 0.12; ctx.strokeStyle = src.textOutlineColor || "#000"; ctx.lineJoin = "round"; ctx.strokeText(str, x, y); }
    ctx.fillStyle = fill;
    ctx.fillText(str, x, y);
    ctx.shadowBlur = 0;
  };

  if (scroll) {
    ctx.textAlign = "left";
    const tw = ctx.measureText(lines[0]).width + W * 0.3;
    let x = -fract(tt * 0.15 * W / tw) * tw;
    if (anim === "marqueeR") x = -tw - x;    // misma velocidad, sentido contrario
    for (let k = -1; k <= Math.ceil(W / tw) + 1; k++) draw(lines[0], x + k * tw, H / 2, color);
    return;
  }
  const perLetter = ["typewriter", "letters", "wave", "bounce", "rainbow", "karaoke", "glitch"].includes(anim);
  if (!perLetter) {
    ctx.textAlign = "center";
    lines.forEach((l, i) => draw(l, W / 2, y0 + i * lh, color));
    return;
  }
  // Letra a letra
  ctx.textAlign = "left";
  const cycle = Math.max(2, total * 0.12 + 2);           // segundos por ciclo (escribir + pausa)
  const shown = anim === "typewriter" || anim === "letters" ? fract(tt / cycle) * (total + total * 0.3) : total;
  let n = 0;
  lines.forEach((l, li) => {
    const lw = ctx.measureText(l).width;
    let x = W / 2 - lw / 2;
    const y = y0 + li * lh;
    for (const ch of l) {
      const cw = ctx.measureText(ch).width;
      let fill = color, yy = y, xx = x, a = 1;
      if (anim === "typewriter" && n >= shown) a = 0;
      if (anim === "letters") a = Math.max(0, Math.min(1, shown - n));
      if (anim === "wave") yy += Math.sin(tt * 4 - n * 0.5) * size * 0.15;
      if (anim === "bounce") yy -= Math.abs(Math.sin(tt * 3 - n * 0.35)) * size * 0.25;
      if (anim === "rainbow") fill = `hsl(${(n * 25 + tt * 120) % 360},100%,60%)`;
      if (anim === "karaoke") fill = n < fract(tt / cycle) * (total + 2) ? (src.textColor2 || "#ffcc00") : color;
      if (anim === "glitch" && hashf(n + Math.floor(tt * 12)) > 0.8) { xx += (hashf(n * 3 + Math.floor(tt * 12)) - 0.5) * size * 0.3; fill = hashf(n + 5) > 0.5 ? "#ff2d55" : "#00e5ff"; }
      if (a > 0) { ctx.globalAlpha = alpha * a; draw(ch, xx, yy, fill); }
      x += cw; n++;
    }
    // cursor de la máquina de escribir
    if (anim === "typewriter" && li === lines.length - 1 && fract(tt * 2) < 0.5) { ctx.globalAlpha = alpha; ctx.fillStyle = color; }
  });
}

export class TextCache {
  constructor() { this.map = new Map(); }
  get(key, src, aspect, t = 0, beat = 0) {
    const w = 1024, h = Math.max(64, Math.min(2048, Math.round(w / Math.max(0.1, aspect))));
    const animated = src.textAnim && src.textAnim !== "none";
    const sig = [src.text, src.font, src.textColor, src.textColor2, src.textBg, src.textGlow, src.textOutline, src.textOutlineColor, src.textAnim, w, h].join("|");
    let e = this.map.get(key);
    if (!e) {
      const canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
      e = { canvas, sig: null };
      this.map.set(key, e);
    }
    if (e.sig !== sig || animated) {
      if (e.canvas.width !== w || e.canvas.height !== h) { e.canvas.width = w; e.canvas.height = h; }
      renderText(e.canvas, src, t, beat);
      e.sig = sig;
      e.version = (e.version || 0) + 1;
    }
    return e;
  }
}
