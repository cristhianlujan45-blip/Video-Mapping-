// web/js/panels-stack.js
// «Capas de dentro»: varias imágenes, videos o animaciones apiladas DENTRO de una misma
// superficie (como las capas de Resolume, pero en cada pared o forma). Cada una con su
// transparencia y su forma de mezclarse. Se usa en el panel de ajustes y en «Qué se ve».
import { h, section, btn, hint, toast, dialog, closeDialog, tiles, segmented } from "./ui.js";
import { ANIM_LIBRARY, ANIM_CATEGORIES, catLabel, BLEND_MODES, STACK_MAX } from "./model.js";
import { animThumb, genThumb } from "./thumbs.js";
import { lazyThumb } from "./ui.js";

/** Nombres fáciles para las mezclas. */
export const BLEND_EASY = { normal: "Normal (tapa)", add: "Sumar luz", screen: "Aclarar", multiply: "Oscurecer", lighten: "Lo más claro", subtract: "Restar luz" };

/** Miniatura de cualquier contenido (video/foto, animación, color…). */
export function sourceThumb(app, src) {
  const el = h("span", { class: "sthumb" });
  if (!src) return el;
  if (src.type === "media") {
    const m = app.S.project.media.find(x => x.id === src.mediaId);
    if (m?.thumb) el.style.backgroundImage = `url(${m.thumb})`; else el.textContent = "🎞";
  } else if (src.type === "gen") {
    const img = h("img", { alt: "" }); lazyThumb(img, () => genThumb(src.gen)); el.append(img);
  } else if (src.type === "color") el.style.background = src.color;
  else el.textContent = { shader: "✨", camera: "📷", text: "T", drawing: "✏️", body: "🕺", none: "▢" }[src.type] || "▢";
  return el;
}

/** Qué es un contenido, dicho fácil. */
export function sourceName(app, src) {
  if (!src) return "Nada";
  if (src.type === "media") return app.S.project.media.find(x => x.id === src.mediaId)?.name || "Video o foto";
  if (src.type === "gen") return ANIM_LIBRARY.find(a => a.gen === src.gen && a.color === src.color)?.name || "Animación";
  return { color: "Color liso", shader: "Animación (shader)", camera: "Cámara", text: "Texto", drawing: "Dibujo", body: "Cámara interactiva", none: "Solo borde" }[src.type] || src.type;
}

/** Elegir qué va en una capa nueva: animación, tus videos y fotos, o un color. */
export function pickLayerContent(app, title = "Añadir una capa encima") {
  const S = app.S;
  const ui = { tab: S.project.media.length ? "media" : "anim", cat: "Todas" };
  return new Promise((resolve) => {
    const body = h("div", {});
    const done = (v) => { closeDialog(); resolve(v); };
    const draw = () => {
      body.innerHTML = "";
      const media = S.project.media.filter(m => (m.kind === "video" || m.kind === "image" || m.kind === "anim") && !m.pending);
      body.append(segmented({ options: [["media", `🎬 Tus videos y fotos (${media.length})`], ["anim", "✨ Animaciones"], ["color", "🎨 Color"]], value: ui.tab, small: true, onChange: (v) => { ui.tab = v; draw(); } }));
      if (ui.tab === "media") {
        body.append(media.length ? tiles(media.map(m => ({ id: m.id, label: m.name, img: m.thumb || "" })), { cols: 4, onPick: (id) => { const m = media.find(x => x.id === id); done({ source: { type: "media", mediaId: id }, name: m.name }); } })
          : hint("Aún no has subido videos ni fotos."),
        btn({ label: "📂 Subir video o foto", kind: "block", onClick: async () => {
          closeDialog(); resolve(null);
          const before = new Set(S.project.media.map(m => m.id));
          await app.actions.importMedia?.("library");
          const m = S.project.media.find(x => !before.has(x.id));
          if (m) app.actions.addStackLayer({ type: "media", mediaId: m.id }, m.name);
        } }));
      } else if (ui.tab === "anim") {
        const list = ANIM_LIBRARY.filter(a => a.cat !== "Calibración" && !a.shader && (ui.cat === "Todas" || a.cat === ui.cat));
        body.append(h("div", { class: "chips" }, ...["Todas", ...ANIM_CATEGORIES.filter(c => c !== "Calibración")].map(c =>
          h("button", { class: `chip ${ui.cat === c ? "on" : ""}`, onclick: () => { ui.cat = c; draw(); } }, catLabel(c)))),
        tiles(list.map(a => ({ id: a.id, label: a.name, img: () => animThumb(a) })), { cols: 4, onPick: (id) => {
          const a = ANIM_LIBRARY.find(x => x.id === id);
          done({ source: { type: "gen", gen: a.gen, color: a.color, color2: a.color2, speed: a.speed, scale: a.scale }, name: a.name });
        } }));
      } else {
        const COLORS = ["#ffffff", "#ff0040", "#ff8a00", "#ffe600", "#39ff6a", "#00e5ff", "#2d6bff", "#b44dff", "#ff2d95", "#000000"];
        body.append(h("div", { class: "swatchrow" }, ...COLORS.map(c => h("button", { class: "swatch", style: { background: c }, title: c, onclick: () => done({ source: { type: "color", color: c }, name: "Color" }) }))));
      }
    };
    draw();
    dialog({ title, content: body, wide: true, buttons: [{ label: "Cancelar", value: null }] }).then((v) => resolve(v ?? null));
  });
}

/** Sección «Capas de dentro» de la superficie elegida. */
export function stackSection(app) {
  const s = app.surf(), look = app.lookSel();
  if (!s || !look) return null;
  const A = app.actions, st = look.stack || [];
  const add = async () => {
    const v = await pickLayerContent(app);
    if (v) A.addStackLayer(v.source, v.name);
  };
  const rows = [...st].reverse().map((L) => h("div", { class: `stackrow ${L.hidden ? "dim" : ""}`, "data-layer": L.id },
    btn({ ic: L.hidden ? "eyeoff" : "eye", kind: "icon", title: L.hidden ? "Mostrar" : "Ocultar", onClick: () => { A.updateStackLayer(L.id, { hidden: !L.hidden }); app.renderPanel(); } }),
    sourceThumb(app, L.source),
    h("div", { class: "sname" }, h("b", {}, L.name),
      h("label", { class: "sop", title: "Transparencia de esta capa" }, "Se ve",
        h("input", { type: "range", min: 0, max: 1, step: 0.01, value: L.opacity, oninput: (e) => A.updateStackLayer(L.id, { opacity: +e.target.value }) })),
      h("select", { class: "sblend", title: "Cómo se mezcla con lo de abajo", onchange: (e) => A.updateStackLayer(L.id, { blend: e.target.value }) },
        ...BLEND_MODES.map(([v]) => h("option", { value: v, selected: L.blend === v }, BLEND_EASY[v] || v)))),
    btn({ ic: "up", kind: "icon", title: "Más arriba", onClick: () => A.moveStackLayer(L.id, 1) }),
    btn({ ic: "down", kind: "icon", title: "Más abajo", onClick: () => A.moveStackLayer(L.id, -1) }),
    btn({ ic: "trash", kind: "icon", title: "Quitar esta capa", onClick: () => A.removeStackLayer(L.id) })));
  return section(`🧱 Capas de dentro (${st.length}/${STACK_MAX})`,
    hint("Varias imágenes en una misma superficie. Las animaciones entran «Aclarando» (su negro deja ver lo de abajo); «Normal» tapa lo de abajo. Usa «Se ve» para hacerla transparente. Los efectos de la superficie van a todas sus capas."),
    ...rows,
    st.length ? h("div", { class: "stackrow base" }, h("span", { class: "sthumb base" }, "▣"), h("div", { class: "sname" }, h("b", {}, "Fondo: " + sourceName(app, look.source)), h("small", {}, "El contenido principal, debajo de todo"))) : null,
    btn({ label: "＋ Añadir capa encima", kind: "primary block", disabled: st.length >= STACK_MAX, onClick: add }));
}
