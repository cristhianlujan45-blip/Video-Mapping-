// web/js/panels-cameras.js
// «📷 Conectar cámaras»: USB y externas (webcams, capturadoras HDMI, sensores 3D), el móvil por
// Wi-Fi o cable, y cámaras Wi-Fi / IP por su dirección (MJPEG o JPG). Desde Contenido → Cámara,
// el menú ☰ → Conexiones y la paleta de comandos.
import { h, btn, hint, toast, dialog, closeDialog, section, row } from "./ui.js";
import { listCameras, cameraName, mainCamera, setMainCamera } from "./sources.js";
import { normalizeIpUrl, saveIpCam, removeIpCam, savedIpCams, openIpCam, IP_PREFIX } from "./ipcam.js";
import { openPhoneCam } from "./panels-phonecam.js";

/** Pide permiso una vez para que el sistema diga los nombres de las cámaras (USB, capturadoras…). */
export async function revealCameras() {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    s.getTracks().forEach(t => t.stop());
    return true;
  } catch { return false; }
}

const ICON = { webcam: "📷", capture: "🎬", phone: "📱", virtual: "🖥", depth: "🧊", scanner: "🧊", ir: "🌙", ip: "📡" };

/**
 * Ventana para conectar y elegir cámaras. onPick(id) recibe la elegida ("" = la predeterminada).
 * Devuelve la promesa del diálogo.
 */
export function openCameraConnect(app, { onPick = null, current = "" } = {}) {
  const usb = h("div", { class: "list" });
  const ips = h("div", { class: "list" });
  const pick = (id, label) => { closeDialog(); if (id && !mainCamera()) setMainCamera(id); onPick?.(id); if (label) toast(`📷 Cámara: ${label}`); };
  // ⭐ Principal: la usan todas las funciones de cámara (Contenido, efectos, Interactivo, sensores…).
  const star = (id) => mainCamera() === id ? h("b", { class: "ok", title: "La usan todas las funciones de cámara" }, "⭐ Principal")
    : btn({ label: "⭐", kind: "small", title: "Hacerla la cámara principal (la usan todas las funciones de cámara)", onClick: () => { setMainCamera(id); toast("⭐ Cámara principal cambiada"); paint(); } });
  const paint = async () => {
    const all = await listCameras();
    const local = all.filter(c => c.kind !== "ip");
    usb.replaceChildren(...(local.length ? local.map(c => h("div", { class: "item" },
      h("div", { class: "badge" }, ICON[c.kind] || "📷"),
      h("div", { class: "name" }, cameraName(c), h("small", {}, c.kindName)),
      star(c.id),
      onPick ? (current === c.id ? h("b", { class: "ok" }, "En uso") : btn({ label: "Usar", kind: "small primary", onClick: () => pick(c.id, cameraName(c)) })) : null))
      : [hint("Aún no aparece ninguna. Conecta la cámara por USB (o la capturadora HDMI) y pulsa «Buscar cámaras».")]));
    const saved = savedIpCams();
    ips.replaceChildren(...saved.map(c => h("div", { class: "item" },
      h("div", { class: "badge" }, "📡"),
      h("div", { class: "name" }, c.name, h("small", {}, c.url.replace(/\/\/[^@/]*@/, "//•••@"))),
      star(IP_PREFIX + c.url),
      onPick ? (current === IP_PREFIX + c.url ? h("b", { class: "ok" }, "En uso") : btn({ label: "Usar", kind: "small primary", onClick: () => pick(IP_PREFIX + c.url, c.name) })) : null,
      btn({ ic: "trash", kind: "icon", title: "Quitar", onClick: () => { removeIpCam(c.url); paint(); } }))));
  };
  const name = h("input", { type: "text", class: "text-in", placeholder: "Nombre (ej.: Cámara del escenario)", maxlength: 40, "aria-label": "Nombre de la cámara IP" });
  const addr = h("input", { type: "text", class: "text-in", placeholder: "http://192.168.1.50:8080/video", "aria-label": "Dirección de la cámara IP", spellcheck: "false" });
  const msg = h("p", { class: "hint" });
  const add = async () => {
    const r = normalizeIpUrl(addr.value);
    if (!r.ok) { msg.textContent = "⚠ " + r.error; return; }
    msg.textContent = "Probando la conexión…";
    try {
      const cam = await openIpCam(IP_PREFIX + r.url, { ms: 8000 });
      cam.stop();
      const id = saveIpCam(r.url, name.value || "Cámara Wi-Fi");
      msg.textContent = "✅ Conectada. Ya sale en la lista.";
      addr.value = ""; name.value = "";
      await paint();
      if (onPick) pick(id, savedIpCams().find(c => IP_PREFIX + c.url === id)?.name);
    } catch (e) { msg.textContent = "⚠ " + (e?.message || "No llega imagen de la cámara"); }
  };
  addr.addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  const content = h("div", { class: "camconnect" },
    section("📷 USB y externas",
      hint("Webcams USB, capturadoras HDMI (cámaras de video, consolas, otra PC), sensores 3D y cámaras virtuales (OBS, DroidCam…). Enchúfala y pulsa «Buscar cámaras»: aparece aquí y en Contenido → Cámara."),
      hint("⭐ La cámara principal es la que usan TODAS las funciones de cámara cuando no eliges otra: Contenido → Cámara, efectos de cámara, Interactivo, sensores y tracking."),
      usb,
      row(btn({ label: "🔄 Buscar cámaras", kind: "wide primary", onClick: async () => { const ok = await revealCameras(); await paint(); toast(ok ? "Lista de cámaras actualizada" : "Permite el acceso a la cámara para ver sus nombres", ok ? "" : "err"); } }),
        onPick ? btn({ label: "Predeterminada", kind: "wide", onClick: () => pick("", "predeterminada") }) : null,
        mainCamera() ? btn({ label: "Quitar ⭐ (usar la del equipo)", kind: "wide", onClick: () => { setMainCamera(""); toast("Se usa la cámara del equipo"); paint(); } }) : null)),
    section("📱 El móvil como cámara",
      hint("Por Wi-Fi (escaneas un código QR) o por cable USB en Android. Cuando envía imagen, aparece en la lista de arriba."),
      btn({ label: "Conectar el móvil (Wi-Fi o cable)", ic: "camera", kind: "block", onClick: () => { closeDialog(); openPhoneCam(app); } })),
    section("📡 Cámara Wi-Fi / IP",
      hint("Cámaras de red en la misma Wi-Fi: escribe su dirección MJPEG o JPG (en el manual o la app de la cámara suele llamarse «MJPEG», «HTTP stream» o «snapshot»). Ejemplos: http://192.168.1.50:8080/video · http://192.168.1.60/mjpg/video.mjpg · http://usuario:clave@192.168.1.70/snapshot.jpg. RTSP: EN DESARROLLO."),
      ips, name, addr, btn({ label: "Probar y añadir", kind: "block primary", onClick: add }), msg));
  paint();
  return dialog({ title: "Conectar cámaras", content, wide: true });
}
