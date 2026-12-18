// web/js/ctlstrip.js
// «Tu controlador» (Modo directo): el MPK mini 3 dibujado en pantalla. Ocho perillas y ocho pads con
// lo que hace cada uno y su valor en vivo; un pad se enciende al tocarlo. Lo que el VJ tiene en las
// manos y lo que ve en la pantalla coinciden, sin abrir el panel de Control.
// También trae el mapa listo del MPK mini (pads → columnas de la mesa, perillas → brillo, capa y efectos),
// que se carga solo la primera vez que se conecta uno.
import { h } from "./ui.js";

/** Notas y CC de fábrica del MPK mini 3 (programa 1): pads 36-43 (banco A) y 44-51 (banco B), perillas CC 70-77. */
export const MPK = { knobs: [70, 71, 72, 73, 74, 75, 76, 77], padsA: [36, 37, 38, 39, 40, 41, 42, 43], padsB: [44, 45, 46, 47, 48, 49, 50, 51] };
export const MPK_MAP_NAME = "Mapa MPK mini";
const isMpk = (name) => /mpk\s*mini/i.test(name || "");

/** Mapa listo: banco A lanza las columnas 1-8; banco B, el directo; las perillas, brillo, capa elegida y efectos. */
export function mpkMiniMap() {
  const m = (key, target, mode) => ({ src: "midi", device: "*", channel: 0, key, target, mode, name: MPK_MAP_NAME });
  const padB = ["global/go", "global/blackout", "deck/next", "deck/autopilot", "global/tap", "global/randomAll", "global/prev", "global/next"];
  const knobs = ["global/master", "surf/sel/opacity", "surf/sel/rate", "surf/sel/fx/hue", "surf/sel/fx/rgbShift", "surf/sel/fx/kaleido", "surf/sel/fx/glitch", "global/reactAmount"];
  return [
    ...MPK.padsA.map((n, i) => m("note:" + n, "deck/col/" + i, "trigger")),
    ...MPK.padsB.map((n, i) => m("note:" + n, padB[i], padB[i] === "global/blackout" || padB[i] === "deck/autopilot" ? "toggle" : "trigger")),
    ...MPK.knobs.map((c, i) => m("cc:" + c, knobs[i], "absolute")),
  ];
}

/** Carga el mapa del MPK mini (sustituye el anterior del mismo nombre; no toca tus otros mapeos). */
export function loadMpkMap(app, normalize) {
  const C = app.S.project.settings.control;
  C.mappings = C.mappings.filter(m => m.name !== MPK_MAP_NAME);
  for (const m of mpkMiniMap()) C.mappings.push(normalize(m));
  app.paramMappingsChanged();
}

/** ¿Hay un MPK mini conectado? Devuelve su nombre o "". */
export function mpkConnected(app) {
  const ports = app.midiDriver?.ports?.().inputs || [];
  return ports.find(p => p.state === "connected" && isMpk(p.name))?.name || "";
}

/** Al conectar un MPK mini por primera vez en este proyecto (sin mapeos MIDI), se le carga su mapa. */
export function autoMapMpk(app, normalize, toast) {
  const name = mpkConnected(app);
  if (!name) return false;
  const C = app.S.project.settings.control;
  if (C.mappings.some(m => m.src === "midi")) return false;
  loadMpkMap(app, normalize);
  toast(`${name} listo: pads 1-8 lanzan las columnas, perillas = brillo, capa y efectos`);
  return true;
}

let bank = "A";
/** Mapeo MIDI activo para una tecla (respeta el banco de LumaMap y el modificador). */
function mappingFor(app, key) {
  const C = app.S.project.settings.control, mod = app.params?.modifier || "";
  return C.mappings.find(m => m.enabled !== false && m.src === "midi" && m.key === key && (!m.bank || m.bank === C.bank) && (m.mod || "") === mod) || null;
}
/** Nombre corto del destino: «Mesa · columna 3» → «Columna 3», «Pared · Opacidad» → «Opacidad». */
function shortName(name) {
  const parts = String(name || "").split(" · ");
  const s = parts[parts.length - 1];
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Dibuja la franja (estructura). Los valores se pintan con paintCtlstrip, varias veces por segundo. */
export function renderCtlstrip(app, { onMap, onEdit } = {}) {
  const el = document.getElementById("ctlstrip");
  if (!el || !app.S.project) return;
  el.innerHTML = "";
  const dev = mpkConnected(app);
  const anyMidi = (app.midiDriver?.ports?.().inputs || []).some(p => p.state === "connected");
  const status = dev ? `${dev}` : anyMidi ? "Controlador MIDI conectado" : "Conecta tu MPK mini por USB";
  const head = h("div", { class: "cs-head" },
    h("span", { class: `cs-led ${dev || anyMidi ? "on" : ""}`, "aria-hidden": "true" }),
    h("strong", { class: "cs-dev" }, status),
    h("div", { class: "cs-bank", role: "group", "aria-label": "Banco de pads" },
      ...["A", "B"].map(b => h("button", { class: b === bank ? "on" : "", "aria-pressed": String(b === bank), title: `Pads del banco ${b}`,
        onclick: () => { bank = b; renderCtlstrip(app, { onMap, onEdit }); } }, `Banco ${b}`))),
    h("span", { class: "grow" }),
    h("button", { class: "cs-btn", title: "Pads 1-8 lanzan las columnas; banco B: GO, apagón, siguiente, autopiloto, TAP…; perillas: brillo, capa y efectos", onclick: () => onMap?.() }, "Cargar mapa MPK"),
    h("button", { class: "cs-btn", title: "Cambiar qué hace cada control", onclick: () => onEdit?.() }, "Editar mapeo"));

  const knobs = h("div", { class: "cs-knobs" }, ...MPK.knobs.map((cc, i) => {
    const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ring.setAttribute("viewBox", "0 0 44 44"); ring.setAttribute("class", "cs-ring"); ring.setAttribute("aria-hidden", "true");
    ring.innerHTML = '<circle class="cs-track" cx="22" cy="22" r="17" pathLength="100"/><circle class="cs-val" cx="22" cy="22" r="17" pathLength="100"/><line class="cs-tick" x1="22" y1="22" x2="22" y2="8"/>';
    return h("button", { class: "cs-knob", "data-key": "cc:" + cc, title: `Perilla ${i + 1} (CC ${cc})`, onclick: () => onEdit?.() },
      ring, h("span", { class: "cs-num" }, String(i + 1)), h("span", { class: "cs-lab" }, "Libre"));
  }));
  const pads = (bank === "A" ? MPK.padsA : MPK.padsB);
  // El MPK numera los pads de abajo a la izquierda: 5-8 arriba, 1-4 abajo.
  const order = [4, 5, 6, 7, 0, 1, 2, 3];
  const padGrid = h("div", { class: "cs-pads" }, ...order.map(i => h("button", { class: "cs-pad", "data-key": "note:" + pads[i], title: `Pad ${i + 1} · banco ${bank} (nota ${pads[i]})`, onclick: () => onEdit?.() },
    h("span", { class: "cs-num" }, String(i + 1)), h("span", { class: "cs-lab" }, "Libre"))));
  el.append(head, h("div", { class: "cs-body" }, knobs, padGrid));
  paintCtlstrip(app);
}

/** Valores y luces: perillas giran con su parámetro; un pad se enciende un momento al usarlo. */
export function paintCtlstrip(app) {
  const el = document.getElementById("ctlstrip");
  if (!el || !el.firstChild || !app.S.project || !app.describeParam) return;
  const now = performance.now(), act = app.params?.activity;
  for (const b of el.querySelectorAll("[data-key]")) {
    const m = mappingFor(app, b.dataset.key);
    const d = m ? app.describeParam(m.target) : null;
    const lab = b.querySelector(".cs-lab"), name = d ? shortName(d.name) : "Libre";
    if (lab.textContent !== name) lab.textContent = name;
    b.classList.toggle("free", !d);
    const hot = !!(m && act && now - (act.get(m.id) || -1e9) < 180);
    b.classList.toggle("hit", hot);
    if (b.classList.contains("cs-knob")) {
      let v = 0;
      if (d && d.get) { const raw = +d.get() || 0, lo = d.min ?? 0, hi = d.max ?? 1; v = hi > lo ? Math.min(1, Math.max(0, (raw - lo) / (hi - lo))) : 0; }
      // Arco de 270°: de las 7 a las 5 en punto, como una perilla de verdad.
      b.style.setProperty("--v", v.toFixed(3));
    } else if (d && d.kind === "bool" && d.get) {
      b.classList.toggle("lit", !!d.get());
    } else b.classList.remove("lit");
  }
}
