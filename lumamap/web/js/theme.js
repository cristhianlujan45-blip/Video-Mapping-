// web/js/theme.js — temas de color de la interfaz (no cambian lo que se proyecta).
export const THEMES = [
  { id: "estudio", name: "Estudio", desc: "Grafito y naranja: el clásico de cabina de VJ", sw: ["#141414", "#262626", "#ff8a3d", "#3ddc84"] },
  { id: "champan", name: "Champán", desc: "Ónix y oro: elegante y cálido", sw: ["#0a0a0b", "#1a1a1d", "#d9b36c", "#d08c7a"] },
  { id: "zafiro", name: "Zafiro", desc: "Azul noche y plata", sw: ["#080b12", "#151c2a", "#8fb8ff", "#b9a6ff"] },
  { id: "esmeralda", name: "Esmeralda", desc: "Verde profundo y oro", sw: ["#070b09", "#142019", "#5fd3a0", "#d9b36c"] },
  { id: "neon", name: "Neón", desc: "El de antes: cian y rosa", sw: ["#0b0d12", "#1a2030", "#00e5ff", "#ff2d8a"] },
];
const KEY = "lumamap:theme";
export function getTheme() {
  let t = null;
  try { t = localStorage.getItem(KEY); } catch {}
  // Una sola vez (dic 2026): quien tenía el de antes por defecto pasa a «Estudio»; luego se respeta lo que elija.
  let moved = null;
  try { moved = localStorage.getItem(KEY + ".v2"); } catch {}
  if (!moved) { try { localStorage.setItem(KEY + ".v2", "1"); } catch {} if (!t || t === "champan") t = "estudio"; }
  return THEMES.some(x => x.id === t) ? t : "estudio";
}
export function applyTheme(id = getTheme()) {
  const t = THEMES.find(x => x.id === id) || THEMES[0];
  const root = document.documentElement;
  if (t.id === "champan") delete root.dataset.theme; else root.dataset.theme = t.id;
  applyDensity();
  try { localStorage.setItem(KEY, t.id); } catch {}
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t.sw[0];
  return t.id;
}

/* Densidad (solo en pantallas grandes): «compacta» como un programa de cabina, o «amplia» con botones grandes. */
export const DENSITIES = [["compacta", "Compacta (estudio)"], ["amplia", "Amplia (botones grandes)"]];
const DKEY = "lumamap:density";
export function getDensity() {
  let d = null;
  try { d = localStorage.getItem(DKEY); } catch {}
  return d === "amplia" ? "amplia" : "compacta";
}
export function applyDensity(d = getDensity()) {
  document.documentElement.dataset.density = d === "amplia" ? "amplia" : "compacta";
  try { localStorage.setItem(DKEY, d); } catch {}
  return d;
}
