// web/js/panels-frame.js
// «Marcos y líneas»: crear un marco de pared, una ventana con divisiones o una línea en un toque,
// y ajustar tamaño, giro, grosor y largo con botones grandes (además de las asas con el ratón).
import { h, section, btn, slider, swatches, stepper, segmented, tiles, hint, toggle } from "./ui.js";
import { FRAMES, lineEnds } from "./model.js";

const COLORS = ["#ffffff", "#ffd60a", "#ff2d55", "#00e5ff", "#34c759", "#bf5af2", "#ff9f0a"];
const svg = (body) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke-linecap="round">${body}</svg>`);
const ICONS = {
  line: svg('<line x1="6" y1="38" x2="42" y2="10" stroke="#fff" stroke-width="4"/>'),
  frame: svg('<rect x="6" y="10" width="36" height="28" stroke="#fff" stroke-width="4"/>'),
  window: svg('<rect x="10" y="6" width="28" height="36" stroke="#fff" stroke-width="4"/><path d="M24 6v36M10 24h28" stroke="#fff" stroke-width="3"/>'),
  neon: svg('<rect x="6" y="10" width="36" height="28" rx="3" stroke="#00e5ff" stroke-width="4"/><rect x="6" y="10" width="36" height="28" rx="3" stroke="#00e5ff" stroke-opacity=".35" stroke-width="9"/>'),
};
const DESC = {
  line: "Una línea recta: arrastra sus dos extremos a donde quieras; grosor y largo en los ajustes",
  frame: "Solo el borde de un rectángulo: lleva sus 4 esquinas a las de la pared o el cuadro",
  window: "Marco con divisiones (2×2): lleva sus esquinas a las de la ventana; cambia las divisiones en los ajustes",
  neon: "Marco con luz neón que recorre el borde",
};

/** Botones de «Crear → Marcos y líneas». */
export function framesSection(app) {
  return section("🖼 Marcos y líneas",
    hint("Para marcar paredes, ventanas, puertas o cuadros. Se ponen en el centro: arrastra las esquinas (o los extremos de la línea) a su sitio."),
    tiles(Object.keys(FRAMES).map(id => ({ id, label: FRAMES[id].name, img: ICONS[id], desc: DESC[id] })), { cols: 4, onPick: (id) => app.actions.addFrame(id) }));
}

/** Alto (en px de la salida) de una superficie de 4 esquinas, o de su caja. */
function heightOf(s) {
  const P = s.points;
  if (s.type === "quad" && P.length === 4) return (Math.hypot(P[2].x - P[0].x, P[2].y - P[0].y) + Math.hypot(P[3].x - P[1].x, P[3].y - P[1].y)) / 2 || 1;
  const ys = P.map(q => q.y); return Math.max(1, Math.max(...ys) - Math.min(...ys));
}

/** «📐 Tamaño y posición» (y «Línea» si lo es): botones grandes para lo que con el ratón se hace con las asas. */
export function sizeSection(app) {
  const A = app.actions, s = app.surf();
  if (!s || s.face3d) return null;
  const many = (app.selIds?.().length || 1) > 1;
  const parts = [
    hint(`Con el ratón: arrastra por dentro para mover, el cuadrito «⤡» para agrandar o achicar sin deformar, el círculo azul para girar${s.lineW ? " y los extremos amarillos para estirar o inclinar la línea" : ""}. También Alt + rueda encima.`),
    h("div", { class: "sizebtns" },
      btn({ label: "－ Más pequeña", kind: "small", onClick: () => A.scaleBy(0.9) }),
      btn({ label: "＋ Más grande", kind: "small", onClick: () => A.scaleBy(1.1) }),
      btn({ label: "↺ 15°", kind: "small", title: "Girar a la izquierda", onClick: () => A.rotateSel(-15) }),
      btn({ label: "↻ 15°", kind: "small", title: "Girar a la derecha", onClick: () => A.rotateSel(15) })),
  ];
  if (s.lineW && !many) {
    const [a, b] = lineEnds(s);
    const len = Math.round(Math.hypot(b.x - a.x, b.y - a.y));
    parts.push(
      slider({ label: "Grosor de la línea", min: 1, max: 200, step: 1, value: Math.round(s.lineW), def: 8, fmt: (v) => Math.round(v) + " px", onInput: (v) => A.setLineWidth(v) }),
      slider({ label: "Largo", min: 10, max: Math.max(app.S.project.width * 1.5, len), step: 1, value: len, fmt: (v) => Math.round(v) + " px", onInput: (v) => A.setLineLength(v) }),
      segmented({ options: [["h", "— Horizontal"], ["v", "| Vertical"]], small: true, onChange: (v) => {
        const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, half = len / 2;
        app.edit(() => app.lineRebuild(s, v === "h" ? { x: c.x - half, y: c.y } : { x: c.x, y: c.y - half }, v === "h" ? { x: c.x + half, y: c.y } : { x: c.x, y: c.y + half }));
      } }));
  }
  if (s.type === "poly" && s.points.length > 16) parts.push(toggle({ label: "Editar sus puntos uno a uno", hint: "Para deformar la curva punto a punto (si no, se mueve y se agranda entera)", value: !!s.editPoints, onChange: (v) => app.edit(() => { s.editPoints = v; }) }));
  return section(s.lineW ? "📏 Línea: tamaño, grosor y giro" : "📐 Tamaño y giro", ...parts);
}

/** «🖼 Marco»: grosor en píxeles, color, divisiones de ventana y neón (sobre el borde de la superficie). */
export function frameSection(app) {
  const s = app.surf(), look = app.lookSel();
  if (!s || !look || !(look.fx.border > 0)) return null;
  const fx = look.fx, H = heightOf(s), px = Math.round(fx.border * H / 2);
  return section("🖼 Marco",
    slider({ label: "Grosor del marco", min: 1, max: 200, step: 1, value: Math.max(1, px), fmt: (v) => Math.round(v) + " px", onInput: (v) => app.edit(() => { fx.border = Math.min(1, 2 * v / heightOf(s)); }) }),
    swatches({ label: "Color", value: fx.borderColor, palette: COLORS, onChange: (c) => app.edit(() => { fx.borderColor = c; }) }),
    stepper({ label: "Divisiones a lo ancho", value: fx.frameCols || 1, min: 1, max: 8, onChange: (v) => app.edit(() => { fx.frameCols = v; }) }),
    stepper({ label: "Divisiones a lo alto", value: fx.frameRows || 1, min: 1, max: 8, onChange: (v) => app.edit(() => { fx.frameRows = v; }) }),
    slider({ label: "Brillo neón", min: 0, max: 1, value: fx.borderGlow ?? 0, def: 0, fmt: (v) => Math.round(v * 100) + "%", onInput: (v) => app.edit(() => { fx.borderGlow = v; }) }),
    segmented({ options: [["none", "Quieto"], ["chase", "Recorre"], ["pulse", "Late"], ["rainbow", "Arcoíris"]], value: fx.borderAnim || "none", small: true, onChange: (v) => app.edit(() => { fx.borderAnim = v; }) }),
    look.source.type === "none" ? btn({ label: "Rellenar también por dentro (video o animación)", kind: "small", onClick: () => app.openTab("content") }) : null,
    btn({ label: "Quitar el marco", kind: "small", onClick: () => app.edit(() => { fx.border = 0; }) }));
}
