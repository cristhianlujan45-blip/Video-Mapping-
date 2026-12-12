// web/js/layerbar.js
// Franja de «Capas» bajo la vista (diseño tipo Resolume, solo en pantallas grandes):
// una fila por superficie (arriba = se dibuja encima) con su fader, ojo y casillas de clips
// por columnas; «▶ 2» lanza la columna 2 en todas a la vez. Los grupos llevan su propio fader.
// Tocar una casilla llena la lanza (con la transición elegida); una vacía, elige qué va ahí.
import { h, btn, segmented, toast } from "./ui.js";
import { CLIP_FADES, TRIGGERS } from "./deck.js";
import { SCREEN_FX } from "./model.js";
import { openDeck, clipThumb, FX_CELL_BG } from "./panels-deck.js";
import { lazyThumb } from "./ui.js";
import { sourceThumb, sourceName } from "./panels-stack.js";

const MAX_SHOWN_COLS = 8;
let hidden = false;
try { hidden = localStorage.getItem("lumamap:layerbarHidden") === "1"; } catch {}

export function layerbarHidden() { return hidden; }

export function renderLayerbar(app) {
  const bar = document.getElementById("layerbar");
  if (!bar) return;
  const S = app.S, A = app.actions, P = S.project, D = P.settings.deck;
  bar.classList.toggle("collapsed", hidden);
  bar.innerHTML = "";
  const cols = Math.min(D.cols, MAX_SHOWN_COLS);
  const toggleBtn = btn({ label: hidden ? "▴ Capas" : "▾", kind: "small", title: hidden ? "Mostrar las capas" : "Ocultar las capas (más sitio para la vista)", onClick: () => {
    hidden = !hidden; try { localStorage.setItem("lumamap:layerbarHidden", hidden ? "1" : "0"); } catch {} renderLayerbar(app);
  } });
  if (hidden) { bar.append(h("div", { class: "lbhead" }, toggleBtn, h("span", { class: "lbtitle" }, `Capas (${P.surfaces.length})`))); return; }

  // Cabecera: columnas (lanzar una columna entera) y cómo entra cada clip.
  const head = h("div", { class: "lbhead" }, toggleBtn,
    h("span", { class: "lbtitle", title: "Cada fila es una superficie (pared, pantalla o forma). La de arriba se ve encima." }, "Capas"),
    h("div", { class: "lbfade", title: "Cómo entra un clip nuevo en su capa (con el show en marcha)" }, h("span", {}, "Cómo entra el clip:"),
      segmented({ options: CLIP_FADES.map(([v, l]) => [v, l]), value: D.fade, small: true, onChange: (v) => { D.fade = v; app.changed(); app.commitSoon(); } })),
    h("label", { class: "lbtrig", title: "Qué pasa al tocar una casilla (como el «Trigger Style» de Resolume)" }, "Al tocar:",
      h("select", { class: "lbsel", "data-deck": "trigger", onchange: (e) => { D.trigger = e.target.value; app.changed(); app.commitSoon(); renderLayerbar(app); } },
        ...TRIGGERS.map(([v, l]) => h("option", { value: v, selected: v === (D.trigger || "normal") }, l)))),
    outputBlock(app),
    h("span", { class: "grow" }),
    btn({ label: app.mapMode ? "🎹 Listo" : "🎹 Asignar", kind: `small ${app.mapMode ? "primary" : ""}`, title: app.mapMode ? "Salir del modo asignar" : "Modo asignar: toca una casilla, una columna, un fader o el ojo de una capa y luego pulsa el botón, pad o fader de tu controlador (MIDI, mixer, mando o teclado)",
      onClick: () => { app.mapMode = !app.mapMode; document.body.classList.toggle("mapmode", app.mapMode); renderLayerbar(app); if (app.mapMode) toast("Toca lo que quieras controlar y luego pulsa el botón de tu controlador"); } }),
    app.selIds?.().length > 1 ? btn({ label: "🔗 Agrupar seleccionadas", kind: "small primary", title: "Un solo fader para todas las seleccionadas", onClick: () => { A.groupSelected(); renderLayerbar(app); } }) : null,
    btn({ label: "⊞ Mesa completa", kind: "small", title: "Todas las columnas, autopiloto y al golpe", onClick: () => openDeck(app).then(() => renderLayerbar(app)) }));
  const colHead = h("div", { class: "lbrow lbcols" }, h("div", { class: "lbname" }, h("small", {}, "Lanzar columna →")),
    ...Array.from({ length: cols }, (_, c) => h("button", { class: `lbcolbtn ${app.deckState?.col === c ? "live" : ""}`, "data-col": c, title: `Lanzar la columna ${c + 1} en todas las capas a la vez · suelta aquí un efecto para ponérselo a toda la columna`, onclick: () => {
      const n = A.deckLaunchCol(c); if (!n) toast(`La columna ${c + 1} está vacía: toca una casilla vacía para poner algo`); paint(bar, app);
    } }, `▶ ${D.colNames?.[c] || c + 1}`)));
  colHead.querySelectorAll(".lbcolbtn").forEach(b => mapTag(app, b, "deck/col/" + b.dataset.col));
  const list = h("div", { class: "lblist" }, colHead);

  const groups = P.groups || [];
  const vis = (s) => !app.onViewScreen || app.onViewScreen(s);
  const rows = [...P.surfaces].reverse().filter(s => !s.face3d && vis(s));
  const done = new Set();
  for (const s of rows) {
    if (done.has(s.id)) continue;
    const g = s.group && groups.find(x => x.id === s.group);
    if (g) {
      list.append(groupRow(app, g));
      for (const m of rows.filter(x => x.group === g.id)) { done.add(m.id); list.append(surfRow(app, m, cols, true)); }
    } else { done.add(s.id); list.append(surfRow(app, s, cols, false)); }
  }
  if (!rows.length) list.append(h("div", { class: "lbempty" }, "Aún no hay capas: ", btn({ label: "＋ Añadir una superficie", kind: "small primary", onClick: () => app.openTab("add") })));
  bar.append(head, list);
  paint(bar, app);
  if (!bar._mapHook) {
    bar._mapHook = true;
    // Modo asignar: tocar un elemento no lo usa, sino que espera el control físico para asignárselo.
    const grab = (e) => {
      if (!app.mapMode) return;
      const el = e.target.closest?.("[data-map]");
      if (!el) return;
      e.preventDefault(); e.stopPropagation();
      if (e.type === "pointerdown" && e.button === 0) app.actions.learn(el.dataset.map)?.then?.(() => renderLayerbar(app));
    };
    for (const t of ["pointerdown", "click", "input", "change", "dblclick"]) bar.addEventListener(t, grab, true);
  }
}

/** Lo que el controlador tiene asignado a un parámetro, en corto («CC 7», «Nota 36», «Tecla B»). */
export function mapShort(m) {
  const [k, n] = m.key.split(":");
  const t = { cc: "CC " + n, note: "Nota " + n, pc: "PC " + n, pb: "Pitch", at: "AT", btn: "Botón " + n, axis: "Stick " + n }[k] || m.key;
  return m.src === "key" ? "Tecla " + m.key : m.src === "osc" ? "OSC" : m.src === "dmx" ? "DMX " + m.key : t;
}
/** Marca un elemento como asignable (modo asignar) y le pone su etiqueta si ya tiene control. */
function mapTag(app, el, id) {
  el.dataset.map = id;
  const maps = (app.S.project.settings.control?.mappings || []).filter(m => m.target === id && m.enabled !== false);
  if (!maps.length) return el;
  el.classList.add("mapped");
  const label = maps.map(mapShort).join(" · ");
  el.title = `${el.title ? el.title + " · " : ""}Controlador: ${label}`;
  if (el.tagName !== "INPUT") el.append(h("span", { class: "mapb" }, label));
  return el;
}

/** «Toda la salida» (como la composición de Resolume): fader general, apagón con fundido, estrobo y color para todas las pantallas. */
function outputBlock(app) {
  const S = app.S, A = app.actions;
  const fxNow = Object.values(S.project.settings.screens || {})[0]?.fx || "none";
  const strobe = h("button", { class: `btn small ${S.strobeAll ? "primary" : ""}`, title: "Mantén pulsado: destellos en todas las pantallas", "data-out": "strobe" }, "⚡ Estrobo");
  const on = (e) => { e.preventDefault(); strobe.setPointerCapture?.(e.pointerId); A.strobeAll(8); };
  const off = () => { if (S.strobeAll) A.strobeAll(0); };
  strobe.addEventListener("pointerdown", on); strobe.addEventListener("pointerup", off); strobe.addEventListener("pointercancel", off);
  const fxSel = h("select", { class: "lbsel", title: "Un color o efecto para todas las pantallas a la vez", "data-out": "fx", onchange: (e) => A.screenFxAll(e.target.value) },
    ...SCREEN_FX.map(([v, l]) => h("option", { value: v, selected: v === fxNow }, v === "none" ? "Color: normal" : l)));
  return h("div", { class: "lbout", title: "Toda la salida: afecta a todas las pantallas a la vez" },
    h("span", {}, "Toda la salida:"),
    mapTag(app, h("input", { type: "range", class: "lbfader", min: 0, max: 1, step: 0.01, value: S.master, title: "Brillo general", "data-out": "master", oninput: (e) => { S.master = +e.target.value; app.sendState?.(); } }), "global/master"),
    mapTag(app, btn({ label: S.blackout ? "☀ Encender" : S.blackFading ? "… Apagando" : "⬛ Apagón", kind: `small ${S.blackout ? "danger" : ""}`, title: "Baja a negro con el fundido de «Cómo entra el clip» (y vuelve)", onClick: () => A.fadeBlack() }), "global/blackout"),
    strobe, fxSel,
    h("label", { class: "lbspeed", title: "Velocidad de todo lo que se mueve (animaciones y videos). Doble clic: normal." }, "Velocidad",
      h("input", { type: "range", class: "lbfader", min: 0, max: 2, step: 0.05, value: S.project.settings.speed ?? 1, "data-out": "speed",
        oninput: (e) => { A.setSpeed(+e.target.value); e.target.nextSibling.textContent = "×" + (+e.target.value).toFixed(2).replace(/\.?0+$/, ""); },
        ondblclick: (e) => { A.setSpeed(1); e.target.value = 1; e.target.nextSibling.textContent = "×1"; } }),
      h("b", {}, "×" + (+(S.project.settings.speed ?? 1)).toFixed(2).replace(/\.?0+$/, ""))));
}

function groupRow(app, g) {
  const A = app.actions;
  return h("div", { class: `lbrow lbgroup ${g.hidden ? "dim" : ""}`, "data-group": g.id },
    h("div", { class: "lbname" },
      btn({ ic: g.hidden ? "eyeoff" : "eye", kind: "icon", title: g.hidden ? "Encender el grupo" : "Apagar el grupo", onClick: () => { A.setGroup(g.id, { hidden: !g.hidden }); renderLayerbar(app); } }),
      h("b", { title: "Grupo: un fader para todas sus capas" }, "🔗 " + g.name),
      h("input", { type: "range", class: "lbfader", min: 0, max: 1, step: 0.01, value: g.opacity, title: "Fader del grupo", oninput: (e) => A.setGroup(g.id, { opacity: +e.target.value }) }),
      btn({ label: "Desagrupar", kind: "small", onClick: () => { A.ungroup(g.id); renderLayerbar(app); } })));
}

function surfRow(app, s, cols, inGroup) {
  const S = app.S, A = app.actions, P = S.project, D = P.settings.deck;
  const look = app.scene().looks[s.id];
  const sel = (app.selIds?.() || [S.sel]).includes(s.id);
  const nStack = look?.stack?.length || 0;
  const row = h("div", { class: `lbrow ${sel ? "on" : ""} ${s.hidden ? "dim" : ""} ${inGroup ? "ingroup" : ""}`, "data-surface": s.id });
  const name = h("div", { class: "lbname", onclick: (e) => { if (e.target.closest("button,input")) return; app.select(s.id); app.renderPanel(); } },
    mapTag(app, btn({ ic: s.hidden ? "eyeoff" : "eye", kind: "icon", title: s.hidden ? "Mostrar" : "Ocultar", onClick: () => A.toggleHide(s.id) }), `surf/${s.id}/show`),
    h("button", { class: `lbsolo ${P.solo === s.id ? "on" : ""}`, title: P.solo === s.id ? "Solo puesto: toca para ver todas" : "Solo: ver solo esta capa (también en la salida)", "aria-pressed": P.solo === s.id ? "true" : "false", onclick: () => A.toggleSolo(s.id) }, "S"),
    sourceThumb(app, look?.source),
    h("span", { class: "lbtxt" }, h("b", {}, s.name), h("small", {}, sourceName(app, look?.source) + (nStack ? ` · +${nStack} capa${nStack > 1 ? "s" : ""} dentro` : "") + (s.noCol ? " · ignora columnas" : ""))),
    mapTag(app, h("input", { type: "range", class: "lbfader", min: 0, max: 1, step: 0.01, value: look?.opacity ?? 1, title: "Cuánto se ve esta capa (fader)", oninput: (e) => A.setLayerOpacity(s.id, +e.target.value) }), `surf/${s.id}/opacity`));
  row.append(name);
  for (let c = 0; c < cols; c++) {
    const clip = D.cells[s.id]?.[c];
    const cell = h("button", { class: `lbcell ${clip ? "full" : "empty"}`, "data-sid": s.id, "data-col": c, title: clip ? `${clip.name}: tocar para lanzarlo · clic derecho para cambiarlo` : "Vacía: toca para elegir qué va aquí" });
    if (clip) {
      const th = clipThumb(app, clip);
      if (th === null) cell.style.background = clip.kind === "fx" ? FX_CELL_BG : clip.color;
      else { const img = h("img", { alt: "" }); if (typeof th === "function") lazyThumb(img, th); else if (th) img.src = th; cell.append(img); }
      cell.append(h("span", { class: "nm" }, clip.name));
      if (clip.fxNames?.length) cell.append(h("span", { class: "badge fxb", title: "Efectos: " + clip.fxNames.join(", ") }, "✨" + clip.fxNames.length));
      else if (clip.saved || (clip.kind === "media" && (clip.fx || clip.play))) cell.append(h("span", { class: "badge", title: "Guarda sus efectos y cómo se reproduce" }, "📌"));
    } else cell.append(h("span", { class: "plus" }, "+"));
    mapTag(app, cell, `deck/cell/${s.id}/${c}`);
    // «Piano»: suena mientras se mantiene pulsada (como el Trigger Style de Resolume).
    const piano = () => clip && D.trigger === "piano";
    cell.addEventListener("pointerdown", (e) => {
      if (!piano() || e.button !== 0) return;
      cell.setPointerCapture?.(e.pointerId);
      A.deckLaunch(s.id, c, { press: true }); paint(document.getElementById("layerbar"), app);
      const up = () => { cell.removeEventListener("pointerup", up); cell.removeEventListener("pointercancel", up); A.deckEject(s.id, c); paint(document.getElementById("layerbar"), app); };
      cell.addEventListener("pointerup", up); cell.addEventListener("pointercancel", up);
    });
    cell.addEventListener("click", () => {
      if (!clip) return openDeck(app, { sid: s.id, col: c }).then(() => renderLayerbar(app));
      if (piano()) return;
      if (!A.deckLaunch(s.id, c)) toast("Ese video ya no está en la biblioteca");
      paint(document.getElementById("layerbar"), app);
    });
    cell.addEventListener("contextmenu", (e) => { e.preventDefault(); openDeck(app, { sid: s.id, col: c }).then(() => renderLayerbar(app)); });
    row.append(cell);
  }
  return row;
}

/** Qué casilla suena y cuál espera (sin redibujar la franja). */
export function paint(bar, app) {
  if (!bar?.isConnected) return;
  const st = app.deckState;
  if (!st) return;
  bar.querySelectorAll(".lbcell").forEach(el => {
    const sid = el.dataset.sid, col = +el.dataset.col;
    el.classList.toggle("live", app.deckLive ? app.deckLive(sid, col) : st.playing[sid] === col);
    el.classList.toggle("wait", st.pending.some(p => p.sid === sid && p.col === col));
  });
  bar.querySelectorAll(".lbcolbtn").forEach((el, i) => el.classList.toggle("live", st.col === i));
}
