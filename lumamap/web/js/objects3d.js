// web/js/objects3d.js — objetos 3D listos para mapear (cubo, caja, pirámide, casa…).
// Cada objeto son sus caras visibles en perspectiva isométrica: superficies normales
// (4 esquinas o contorno) reunidas en un grupo, para cambiar los colores de todo a la vez.
import { createQuad, createPoly, addSurface } from "./model.js";

const C30 = Math.cos(Math.PI / 6), S30 = 0.5;
/** Punto 3D (x a la derecha-abajo, y a la izquierda-abajo, z arriba) → plano. */
const iso = ([x, y, z]) => [(x - y) * C30, (x + y) * S30 - z];

const box = (x0, y0, z0, x1, y1, z1, names = {}) => [
  { name: names.top || "Cara superior", role: "top", pts: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]] },
  { name: names.left || "Cara izquierda", role: "left", pts: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]] },
  { name: names.right || "Cara derecha", role: "right", pts: [[x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0]] },
];
const ring = (r, z, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => {
  const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
  return [Math.cos(a) * r, Math.sin(a) * r, z];
});

/** Catálogo: cada uno da sus caras visibles en 3D. */
export const OBJECTS_3D = {
  cube: { name: "Cubo", desc: "Tres caras de una caja", faces: () => box(0, 0, 0, 1, 1, 1) },
  box: { name: "Caja alargada", desc: "Una caja más larga que alta (mesa, banco, maleta…)", faces: () => box(0, 0, 0, 1.9, 1, 0.75) },
  tower: { name: "Torre", desc: "Un bloque alto (columna, altavoz, pilar…)", faces: () => box(0, 0, 0, 0.8, 0.8, 2) },
  stacked: { name: "Cubos apilados", desc: "Un cubo grande con uno pequeño encima",
    faces: () => [...box(0, 0, 0, 1, 1, 1, { top: "Base arriba", left: "Base izquierda", right: "Base derecha" }),
      ...box(0.2, 0.2, 1, 0.8, 0.8, 1.6, { top: "Arriba", left: "Pequeño izquierda", right: "Pequeño derecha" })] },
  stairs: { name: "Escalera", desc: "Tres escalones con huella y contrahuella",
    faces: () => {
      const f = [], H = [1.2, 0.8, 0.4], W = 1.6, D = 0.55;
      H.forEach((h, i) => {
        const y0 = i * D, y1 = (i + 1) * D, below = H[i + 1] || 0;
        f.push({ name: `Escalón ${i + 1} arriba`, role: "top", pts: [[0, y0, h], [W, y0, h], [W, y1, h], [0, y1, h]] });
        f.push({ name: `Escalón ${i + 1} frente`, role: "left", pts: [[0, y1, h], [W, y1, h], [W, y1, below], [0, y1, below]] });
        f.push({ name: `Escalón ${i + 1} lado`, role: "right", pts: [[W, y1, h], [W, y0, h], [W, y0, 0], [W, y1, 0]] });
      });
      return f;
    } },
  house: { name: "Casa", desc: "Paredes con tejado a dos aguas",
    faces: () => {
      const L = 1.5, D = 1, h = 0.85, top = 1.45;
      return [
        { name: "Tejado", role: "top", pts: [[0, D / 2, top], [L, D / 2, top], [L, D, h], [0, D, h]] },
        { name: "Fachada", role: "left", pts: [[0, D, h], [L, D, h], [L, D, 0], [0, D, 0]] },
        { name: "Pared lateral", role: "right", pts: [[L, D, h], [L, 0, h], [L, 0, 0], [L, D, 0]] },
        { name: "Frontón", role: "right", poly: true, pts: [[L, 0, h], [L, D / 2, top], [L, D, h]] },
      ];
    } },
  pyramid: { name: "Pirámide", desc: "Base cuadrada y punta: dos caras",
    faces: () => {
      const A = [0.5, 0.5, 1.15];
      return [
        { name: "Cara izquierda", role: "left", poly: true, pts: [[0, 1, 0], [1, 1, 0], A] },
        { name: "Cara derecha", role: "right", poly: true, pts: [[1, 1, 0], [1, 0, 0], A] },
      ];
    } },
  prism: { name: "Prisma hexagonal", desc: "Seis lados: tapa y tres caras a la vista",
    faces: () => {
      const r = 0.62, h = 0.9, P = (deg, z) => [Math.cos(deg * Math.PI / 180) * r, Math.sin(deg * Math.PI / 180) * r, z];
      const side = (a, name, role) => ({ name, role, pts: [P(a, h), P(a + 60, h), P(a + 60, 0), P(a, 0)] });
      return [
        { name: "Tapa", role: "top", poly: true, pts: [0, 60, 120, 180, 240, 300].map(a => P(a, h)) },
        side(-60, "Cara derecha", "right"), side(0, "Cara frontal", "right"), side(60, "Cara izquierda", "left"),
      ];
    } },
  cylinder: { name: "Cilindro", desc: "Tapa redonda y cuerpo curvo (bidón, columna, maceta…)",
    faces: () => {
      const r = 0.6, h = 1.1, n = 12;
      const half = (a0, a1, name, role) => ({ name, role, poly: true, pts: [...ring(r, h, a0, a1, n), ...ring(r, 0, a1, a0, n)] });
      return [
        { name: "Tapa", role: "top", poly: true, pts: ring(r, h, 0, 345, 23) },
        half(-45, 45, "Cuerpo derecho", "right"), half(45, 135, "Cuerpo izquierdo", "left"),
      ];
    } },
};
export const OBJECT_KEYS = Object.keys(OBJECTS_3D);

/** Colores por cara: [color, color2] arriba, izquierda y derecha (la luz viene de arriba). */
export const OBJ_PALETTES = [
  { id: "neon", name: "Neón", top: ["#00e5ff", "#0a84ff"], left: ["#ff00aa", "#220033"], right: ["#ffcc00", "#ff2d55"] },
  { id: "oro", name: "Oro", top: ["#f1d89f", "#a57c3c"], left: ["#d9b36c", "#2a1d08"], right: ["#a57c3c", "#140d03"] },
  { id: "fuego", name: "Fuego", top: ["#ffd23f", "#ff6a00"], left: ["#ff3d00", "#2a0500"], right: ["#ff8a00", "#7a0b00"] },
  { id: "hielo", name: "Hielo", top: ["#e8fbff", "#7fd8ff"], left: ["#3aa0ff", "#061833"], right: ["#7f9cff", "#0b1640"] },
  { id: "bosque", name: "Bosque", top: ["#a8ff60", "#1f7a3a"], left: ["#2fbf71", "#03140a"], right: ["#0f7a4a", "#020a05"] },
  { id: "atardecer", name: "Atardecer", top: ["#ffb3c0", "#ff6f61"], left: ["#ff2d8a", "#2b0730"], right: ["#7a3cff", "#120326"] },
  { id: "blanco", name: "Blanco", top: ["#ffffff", "#cfcfcf"], left: ["#bdbdbd", "#3a3a3a"], right: ["#7a7a7a", "#151515"] },
];
/** Cómo se rellenan las caras: animado (cada cara su animación), liso con sombras o degradado. */
export const OBJ_STYLES = [["anim", "Animado"], ["solid", "Liso con sombras"], ["gradient", "Degradado"]];
const ANIM_BY_ROLE = { top: "rings", left: "stripes", right: "plasma" };

/** El contenido de una cara con esa paleta y ese estilo. */
export function faceSource(role, palette = "neon", style = "anim") {
  const pal = OBJ_PALETTES.find(p => p.id === palette) || OBJ_PALETTES[0];
  const [c1, c2] = pal[role] || pal.left;
  if (style === "solid") return { type: "color", color: c1 };
  if (style === "gradient") return { type: "gen", gen: "gradient", color: c1, color2: c2 };
  return { type: "gen", gen: ANIM_BY_ROLE[role] || "plasma", color: c1, color2: c2 };
}

/** Caras proyectadas en píxeles, centradas y escaladas para caber en la salida. */
export function objectFaces(kind, W = 1920, H = 1080, fill = 0.68) {
  const o = OBJECTS_3D[kind] || OBJECTS_3D.cube;
  const faces = o.faces().map(f => ({ ...f, p2: f.pts.map(iso) }));
  const all = faces.flatMap(f => f.p2);
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = Math.min(W * fill / (x1 - x0), H * fill / (y1 - y0));
  const ox = W / 2 - (x0 + x1) / 2 * k, oy = H / 2 - (y0 + y1) / 2 * k;
  return faces.map(f => ({ name: f.name, role: f.role, poly: !!f.poly, px: f.p2.map(([x, y]) => [Math.round(ox + x * k), Math.round(oy + y * k)]) }));
}

/**
 * Añade el objeto al proyecto: sus caras como superficies y un grupo con su nombre
 * (un fader y los colores de todo el objeto). Devuelve { group, surfaces }.
 */
export function addObject3D(project, kind, { palette = "neon", style = "anim", name } = {}) {
  const o = OBJECTS_3D[kind] || OBJECTS_3D.cube;
  project.groups ||= [];
  const group = { id: "G" + Math.random().toString(36).slice(2, 8), name: name || o.name, opacity: 1, hidden: false, obj: OBJECTS_3D[kind] ? kind : "cube", palette, style };
  project.groups.push(group);
  const surfaces = objectFaces(kind, project.width, project.height).map(f => {
    const s = f.poly ? createPoly({ name: f.name, points: f.px.map(([x, y]) => ({ x, y })) }) : createQuad({ name: f.name, corners: f.px });
    s.group = group.id; s.role = f.role;
    return addSurface(project, s, faceSource(f.role, palette, style));
  });
  return { group, surfaces };
}

/**
 * Cambia la paleta y/o el estilo de todas las caras de un grupo, en todas las escenas.
 * Solo toca las caras con color o animación: un video o una cámara puestos a mano se quedan.
 * Si solo cambia la paleta, cada cara conserva su animación y recibe los colores nuevos.
 */
export function recolorGroup(project, gid, { palette, style } = {}) {
  const g = project.groups?.find(x => x.id === gid);
  if (!g) return 0;
  if (palette) g.palette = palette;
  if (style) g.style = style;
  const pal = g.palette || "neon", sty = g.style || "anim";
  let n = 0;
  project.surfaces.filter(s => s.group === gid).forEach((s, i) => {
    const role = s.role || ["top", "left", "right"][i % 3];
    const nu = faceSource(role, pal, sty);
    for (const sc of project.scenes) {
      const l = sc.looks[s.id];
      if (!l) continue;
      const src = l.source || {};
      if (src.type && !["gen", "color"].includes(src.type)) continue;
      l.source = !style && sty === "anim" && src.type === "gen" ? { ...src, color: nu.color, color2: nu.color2 } : { ...src, ...nu };
      n++;
    }
  });
  return n;
}

/** Dibujo pequeño (SVG) del objeto con su paleta, para los botones. */
export function objectIcon(kind, palette = "oro") {
  const pal = OBJ_PALETTES.find(p => p.id === palette) || OBJ_PALETTES[0];
  const faces = objectFaces(kind, 120, 90, 0.86);
  const body = faces.map(f => `<polygon points="${f.px.map(p => p.join(",")).join(" ")}" fill="${(pal[f.role] || pal.left)[0]}" stroke="#000" stroke-opacity=".5" stroke-width="1.2" stroke-linejoin="round"/>`).join("");
  return "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90">${body}</svg>`);
}
