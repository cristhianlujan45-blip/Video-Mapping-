// web/js/ipcam.js
// Cámaras Wi-Fi / IP por su dirección HTTP (MJPEG o foto JPG que se refresca).
// La imagen pasa por la propia app («__ipcam?u=…»: el protocolo app:// en el escritorio o el
// servidor de LumaMap en el navegador) para poder dibujarla como textura sin problemas de CORS.
// Solo direcciones de la red local: el puente no sirve para salir a internet.
// RTSP (rtsp://) aún no: EN DESARROLLO (necesita decodificar el video en el equipo).

export const IP_PREFIX = "ip:";
export const isIpKey = (k) => typeof k === "string" && k.startsWith(IP_PREFIX);

/** ¿Es una dirección de la red local (10.x, 172.16-31.x, 192.168.x, 169.254.x, 127.x, nombre.local o sin punto)? */
export function isLocalHost(host = "") {
  const h = String(host).toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return false;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [+m[1], +m[2]];
    if ([m[1], m[2], m[3], m[4]].some(x => +x > 255)) return false;
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  if (h === "localhost" || h === "::1") return true;
  if (/^f[cd][0-9a-f]{2}:/.test(h) || /^fe80:/.test(h)) return true;   // IPv6 local
  return /^[a-z0-9-]+$/.test(h) || /^[a-z0-9.-]+\.local$/.test(h);
}

/**
 * Revisa lo que escribe la persona: «192.168.1.50:8080/video» → { ok, url } o { ok:false, error }.
 * Acepta usuario y contraseña en la dirección (http://usuario:clave@ip/…).
 */
export function normalizeIpUrl(text = "") {
  let t = String(text).trim();
  if (!t) return { ok: false, error: "Escribe la dirección de la cámara" };
  if (/^rtsps?:\/\//i.test(t)) return { ok: false, rtsp: true, error: "RTSP aún no (EN DESARROLLO). Usa la dirección MJPEG o HTTP de la cámara: casi todas la tienen (por ejemplo http://IP:8080/video o /mjpeg)." };
  if (!/^[a-z]+:\/\//i.test(t)) t = "http://" + t;
  let u; try { u = new URL(t); } catch { return { ok: false, error: "La dirección no es válida" }; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return { ok: false, error: "Solo direcciones http:// o https://" };
  if (!isLocalHost(u.hostname)) return { ok: false, error: "Solo cámaras de tu red (192.168.x.x, 10.x.x.x…): la cámara y este equipo en la misma Wi-Fi" };
  return { ok: true, url: u.href };
}

/** Foto fija que hay que pedir una y otra vez (snapshot.jpg, image.cgi…) o video MJPEG continuo. */
export const isSnapshotUrl = (url) => /\.jpe?g(\?|$)|snap|still|image\.cgi|\/shot|capture\b|picture/i.test(url);

const STORE = "lumamap:ipcams";
/** Cámaras IP guardadas en este equipo: [{ url, name }]. */
export function savedIpCams() { try { const v = JSON.parse(localStorage.getItem(STORE) || "[]"); return Array.isArray(v) ? v.filter(c => c && typeof c.url === "string") : []; } catch { return []; } }
export function saveIpCam(url, name) {
  const list = savedIpCams().filter(c => c.url !== url);
  list.push({ url, name: String(name || "").trim().slice(0, 40) || "Cámara Wi-Fi" });
  try { localStorage.setItem(STORE, JSON.stringify(list)); } catch {}
  return IP_PREFIX + url;
}
export function removeIpCam(url) { try { localStorage.setItem(STORE, JSON.stringify(savedIpCams().filter(c => c.url !== url))); } catch {} }
/** Para listCameras(): con el mismo formato que las demás. */
export const ipCamEntries = () => savedIpCams().map(c => ({ id: IP_PREFIX + c.url, label: c.name, kind: "ip", kindName: "Cámara Wi-Fi / IP", stream: "color", sensor: false, is3d: false }));

const proxied = (url) => "__ipcam?u=" + encodeURIComponent(url);

/**
 * Abre una cámara IP: { el, key, source, frameKey, kind, ip: true, stop }.
 * Falla (rechaza) si no llega imagen en `ms`.
 */
export function openIpCam(key, { ms = 10000 } = {}) {
  const url = key.slice(IP_PREFIX.length);
  const img = new Image();
  img.decoding = "async";
  const snap = isSnapshotUrl(url);
  let timer = 0, n = 0, alive = true;
  const cam = { el: img, stream: null, key, kind: "camera", ip: true, lostAt: 0,
    source: () => img, frameKey: () => (snap ? n : (n = (n + 1) % 1e9)),
    stop() { alive = false; clearTimeout(timer); img.onload = img.onerror = null; img.src = ""; } };
  return new Promise((resolve, reject) => {
    let first = true;
    const fail = (msg) => { if (first) { first = false; cam.stop(); reject(new Error(msg)); } else { cam.lostAt = Date.now(); cam.onLost?.(); } };
    const t0 = setTimeout(() => fail("La cámara IP no responde. Revisa la dirección y que esté en la misma Wi-Fi."), ms);
    img.onload = () => {
      if (first) { first = false; clearTimeout(t0); resolve(cam); }
      if (snap && alive) { n++; timer = setTimeout(() => { img.src = proxied(url) + "&_t=" + Date.now(); }, 80); }
    };
    img.onerror = () => { clearTimeout(t0); fail("No llega imagen de la cámara IP (¿dirección MJPEG/JPG correcta?)"); };
    img.src = proxied(url) + (snap ? "&_t=" + Date.now() : "");
  });
}
