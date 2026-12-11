// server/ipcam.js
// Puente para las cámaras Wi-Fi / IP («/__ipcam?u=http://192.168.1.50:8080/video»): la página
// recibe la imagen MJPEG o JPG desde su mismo origen y puede dibujarla como textura (sin CORS).
// Solo direcciones de la red local (nunca internet) y solo respuestas de imagen.
// El mismo código lo usa la app de escritorio (protocolo app://) con su propio fetch.

/** ¿Dirección de la red local? (igual que web/js/ipcam.js) */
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
  if (/^f[cd][0-9a-f]{2}:/.test(h) || /^fe80:/.test(h)) return true;
  return /^[a-z0-9-]+$/.test(h) || /^[a-z0-9.-]+\.local$/.test(h);
}

/**
 * Pide la imagen a la cámara. Devuelve un Response (web) con el cuerpo en streaming,
 * o { status, error } si no se puede. doFetch = fetch de Node o net.fetch de Electron.
 */
export async function ipcamFetch(raw, doFetch = fetch, { timeoutMs = 8000 } = {}) {
  let u; try { u = new URL(String(raw || "")); } catch { return { status: 400, error: "dirección no válida" }; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return { status: 400, error: "solo http o https" };
  if (!isLocalHost(u.hostname)) return { status: 403, error: "solo cámaras de la red local" };
  const headers = {};
  if (u.username || u.password) {
    headers.authorization = "Basic " + Buffer.from(`${decodeURIComponent(u.username)}:${decodeURIComponent(u.password)}`).toString("base64");
    u.username = ""; u.password = "";
  }
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  let r;
  try { r = await doFetch(u.href, { headers, cache: "no-store", redirect: "manual", signal: ctl.signal }); }
  catch { return { status: 502, error: "la cámara no responde" }; }
  finally { clearTimeout(t); }
  if (r.status === 401) return { status: 401, error: "la cámara pide usuario y contraseña (ponlos en la dirección: http://usuario:clave@IP/…)" };
  if (r.status < 200 || r.status >= 300) return { status: 502, error: `la cámara respondió ${r.status}` };
  const ct = r.headers.get("content-type") || "";
  if (!/^(image\/|multipart\/)/i.test(ct)) { try { r.body?.cancel(); } catch {} return { status: 415, error: "no es una imagen (usa la dirección MJPEG o JPG de la cámara)" }; }
  return r;
}
