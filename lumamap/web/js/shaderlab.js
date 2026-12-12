// web/js/shaderlab.js
// ESTUDIO DE SHADERS — lo que no usa el navegador (se prueba en Node):
//   · toISF(code): convierte cualquier shader que pegues a ISF (lo que dibuja LumaMap):
//       - ISF tal cual (cabecera JSON /* { … } */);
//       - Shadertoy (mainImage, iTime, iResolution, iChannel0…), en GLSL ES 3.00 como allí;
//       - GLSL Sandbox / «the book of shaders» (uniform time/resolution/mouse + main);
//   · controles propios escritos en el código, sin JSON:
//       uniform float uVel;   // @param 0 2 1 "Velocidad"
//       uniform vec3 uColor;  // @color #ff3366 "Color"
//       uniform bool uOn;     // @toggle 1 "Encendido"
//       uniform vec2 uPos;    // @point 0.5 0.5 "Centro"
//       uniform int uModo;    // @list 0 "Uno,Dos,Tres"
//     salen como deslizadores (con MIDI, «〰 Animar al ritmo» y pistas) en la superficie.
//   · el sonido como números: iBass, iMid, iHigh, iLevel, iBeat, iBPM y las pistas iTrack1…iTrack8
//     (de 0 a 1, con su ADSR) — en ISF: LM_BASS… LM_TRACK1…
//   · readParams(isfText) → los controles, para el editor.
//   · el RACK DE EFECTOS (o.fx): estela, resplandor, separar RGB, caleidoscopio, espejo, píxeles,
//     líneas de TV, viñeta, contraste, girar el color, zoom y flash con el golpe. Va DENTRO del
//     shader (dos pasadas más), así sale igual en la superficie, al grabar y por la salida por red.

const NAME_RE = /^[A-Za-z_]\w{0,40}$/;
const str = (s, n = 60) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);

/** Lee «// @param 0 2 1 "Etiqueta"» (o min=0 max=2 def=1 label=…) → objeto. */
function annotation(type, kind, rest) {
  const label = (/"([^"]{1,40})"/.exec(rest) || /label=([^\s]{1,40})/.exec(rest) || [])[1];
  const nums = rest.replace(/"[^"]*"/g, " ").match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number) || [];
  const kv = (k) => { const m = new RegExp(k + "\\s*=\\s*(-?\\d*\\.?\\d+)").exec(rest); return m ? +m[1] : undefined; };
  return { label, nums, kv, hex: (/#([0-9a-f]{6})\b/i.exec(rest) || [])[1], list: label };
}

/**
 * Busca los uniform con anotación y los quita del código. Devuelve { inputs, body, defines }.
 * defines: lo que se añade para que el código siga usando el mismo nombre (p. ej. vec3 de un color).
 */
export function extractParams(code) {
  const inputs = [], defines = [], seen = new Set();
  const body = String(code).replace(/^[ \t]*uniform\s+(float|int|bool|vec2|vec3|vec4)\s+([A-Za-z_]\w*)\s*;[ \t]*\/\/[ \t]*@(param|color|toggle|point|list|event)\b([^\n]*)$/gm,
    (all, type, name, kind, rest) => {
      if (!NAME_RE.test(name) || seen.has(name)) return all;
      const a = annotation(type, kind, rest);
      const label = str(a.label || name, 40);
      if (kind === "param" && type === "float") {
        const min = a.kv("min") ?? a.nums[0] ?? 0, max = a.kv("max") ?? a.nums[1] ?? 1;
        inputs.push({ NAME: name, TYPE: "float", MIN: min, MAX: max > min ? max : min + 1, DEFAULT: a.kv("def") ?? a.nums[2] ?? (min + max) / 2, LABEL: label });
      } else if (kind === "param" && type === "int") {
        const min = a.nums[0] ?? 0, max = a.nums[1] ?? 10;
        inputs.push({ NAME: name, TYPE: "long", MIN: min, MAX: max, DEFAULT: a.nums[2] ?? min, VALUES: Array.from({ length: Math.min(32, max - min + 1) }, (_, k) => min + k), LABEL: label });
      } else if (kind === "list" && type === "int") {
        // @list 0 "Uno,Dos,Tres" "Etiqueta"
        const q = [...rest.matchAll(/"([^"]*)"/g)].map(m => m[1]);
        const labels = (q[0] || "").split(",").map(x => str(x, 30)).filter(Boolean).slice(0, 32);
        if (!labels.length) return all;
        const values = labels.map((_, k) => k);
        inputs.push({ NAME: name, TYPE: "long", VALUES: values, LABELS: labels, DEFAULT: Math.min(values.length - 1, Math.max(0, a.nums[0] ?? 0)), LABEL: str(q[1] || name, 40) });
      } else if ((kind === "toggle" || kind === "event") && type === "bool") {
        inputs.push({ NAME: name, TYPE: kind === "event" ? "event" : "bool", DEFAULT: kind === "event" ? false : (a.nums[0] ?? 1) > 0, LABEL: label });
      } else if (kind === "point" && type === "vec2") {
        inputs.push({ NAME: name, TYPE: "point2D", DEFAULT: [a.nums[0] ?? 0.5, a.nums[1] ?? 0.5], LABEL: label });
      } else if (kind === "color" && (type === "vec3" || type === "vec4")) {
        const n = parseInt(a.hex || "ffffff", 16);
        const col = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, 1].map(v => Math.round(v * 1000) / 1000);
        if (type === "vec3") { inputs.push({ NAME: name + "_rgba", TYPE: "color", DEFAULT: col, LABEL: label }); defines.push(`#define ${name} (${name}_rgba.rgb)`); }
        else inputs.push({ NAME: name, TYPE: "color", DEFAULT: col, LABEL: label });
      } else return all;
      seen.add(name);
      return `// (${name}: control «${label}»)`;
    });
  return { inputs, body, defines };
}

/** El sonido de LumaMap con los nombres cortos (los de Shadertoy/ShaderKick). */
const AUDIO_ALIASES = `#define iBass LM_BASS
#define iMid LM_MID
#define iHigh LM_HIGH
#define iLevel LM_LEVEL
#define iBeat LM_BEAT
#define iBPM LM_BPM
#define iPhase LM_PHASE
${Array.from({ length: 8 }, (_, k) => `#define iTrack${k + 1} LM_TRACK[${k}]`).join("\n")}
#define iTrack LM_TRACK
`;
const usesAudioAlias = (code) => /\bi(Bass|Mid|High|Level|Beat|BPM|Phase|Track\d?)\b/.test(code);

/** Controles del rack de efectos (todos empiezan por fx_; a 0 no hacen nada). */
export const FX_INPUTS = [
  { NAME: "fx_trail", TYPE: "float", MIN: 0, MAX: 0.98, DEFAULT: 0, LABEL: "Estela" },
  { NAME: "fx_bloom", TYPE: "float", MIN: 0, MAX: 2, DEFAULT: 0, LABEL: "Resplandor" },
  { NAME: "fx_rgb", TYPE: "float", MIN: 0, MAX: 0.03, DEFAULT: 0, LABEL: "Separar RGB" },
  { NAME: "fx_kaleido", TYPE: "float", MIN: 0, MAX: 12, DEFAULT: 0, LABEL: "Caleidoscopio (lados)" },
  { NAME: "fx_mirror", TYPE: "long", VALUES: [0, 1, 2, 3], LABELS: ["No", "Izq-der", "Arriba-abajo", "Cuatro"], DEFAULT: 0, LABEL: "Espejo" },
  { NAME: "fx_pixel", TYPE: "float", MIN: 0, MAX: 1, DEFAULT: 0, LABEL: "Píxeles" },
  { NAME: "fx_scan", TYPE: "float", MIN: 0, MAX: 1, DEFAULT: 0, LABEL: "Líneas de TV" },
  { NAME: "fx_vignette", TYPE: "float", MIN: 0, MAX: 1, DEFAULT: 0, LABEL: "Viñeta" },
  { NAME: "fx_contrast", TYPE: "float", MIN: 0, MAX: 2, DEFAULT: 1, LABEL: "Contraste" },
  { NAME: "fx_hue", TYPE: "float", MIN: 0, MAX: 1, DEFAULT: 0, LABEL: "Girar el color" },
  { NAME: "fx_zoomBeat", TYPE: "float", MIN: 0, MAX: 0.3, DEFAULT: 0, LABEL: "Zoom con el golpe" },
  { NAME: "fx_strobe", TYPE: "float", MIN: 0, MAX: 1, DEFAULT: 0, LABEL: "Flash con el golpe" },
];
const FX_PASSES = [{ TARGET: "lm_src" }, { TARGET: "lm_trail", PERSISTENT: true }, {}];
const FX_MAIN = `
vec2 lm_warp(vec2 uv) {
  vec2 p = uv - 0.5;
  p /= 1.0 + fx_zoomBeat * LM_BEAT;
  if (fx_mirror == 1 || fx_mirror == 3) p.x = -abs(p.x);
  if (fx_mirror == 2 || fx_mirror == 3) p.y = -abs(p.y);
  if (fx_kaleido >= 2.0) {
    float ar = RENDERSIZE.x / RENDERSIZE.y;
    vec2 q = vec2(p.x * ar, p.y);
    float a = atan(q.y, q.x), r = length(q), seg = 6.2831853 / floor(fx_kaleido);
    a = abs(mod(a, seg) - seg * 0.5);
    q = vec2(cos(a), sin(a)) * r;
    p = vec2(q.x / ar, q.y);
  }
  if (fx_pixel > 0.0) { float n = mix(360.0, 18.0, fx_pixel); vec2 g = vec2(n * RENDERSIZE.x / RENDERSIZE.y, n); p = (floor((p + 0.5) * g) + 0.5) / g - 0.5; }
  return p + 0.5;
}
vec3 lm_hue(vec3 c, float a) { vec3 k = vec3(0.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca); }
void main() {
  if (PASSINDEX == 0) { lm_user_main(); }
  else if (PASSINDEX == 1) {
    vec3 now = texture2D(lm_src, isf_FragNormCoord).rgb, prev = texture2D(lm_trail, isf_FragNormCoord).rgb;
    gl_FragColor = vec4(max(now, prev * fx_trail), 1.0);
  } else {
    vec2 uv = lm_warp(isf_FragNormCoord);
    float sh = fx_rgb * (1.0 + LM_BEAT);
    vec3 c = vec3(texture2D(lm_trail, uv + vec2(sh, 0.0)).r, texture2D(lm_trail, uv).g, texture2D(lm_trail, uv - vec2(sh, 0.0)).b);
    if (fx_bloom > 0.0) {
      vec3 b = vec3(0.0);
      for (int i = 0; i < 12; i++) { float a = float(i) * 0.5236; vec2 o = vec2(cos(a), sin(a)) * (5.0 + 7.0 * mod(float(i), 2.0)) / RENDERSIZE; b += max(texture2D(lm_trail, uv + o).rgb - 0.45, 0.0); }
      c += b / 12.0 * fx_bloom * 3.0;
    }
    c = (c - 0.5) * fx_contrast + 0.5;
    if (fx_hue > 0.0) c = lm_hue(c, fx_hue * 6.2831853);
    if (fx_scan > 0.0) c *= 1.0 - fx_scan * 0.5 * (0.5 + 0.5 * sin(gl_FragCoord.y * 3.14159));
    if (fx_vignette > 0.0) { vec2 d = isf_FragNormCoord - 0.5; c *= 1.0 - fx_vignette * dot(d, d) * 2.5; }
    c += fx_strobe * LM_BEAT;
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }
}
`;
/** Marca la línea donde empieza tu código (para que el error diga la línea que tú ves). */
export const USER_MARK = "// @lm-user-code";

/** ¿Qué tipo de código es? "isf" | "shadertoy" | "sandbox" | "glsl" | "" */
export function detectKind(code) {
  const c = String(code || "");
  if (/^\s*\/\*\s*\{[\s\S]*?\}\s*\*\//.test(c)) return "isf";
  if (/\bvoid\s+mainImage\s*\(/.test(c)) return "shadertoy";
  if (/\bvoid\s+main\s*\(/.test(c) && /\buniform\s+(float\s+time|vec2\s+(resolution|u_resolution))\b|\bu_time\b/.test(c)) return "sandbox";
  if (/\bvoid\s+main\s*\(/.test(c)) return "glsl";
  return "";
}

/** iChannelN de Shadertoy: ¿se lee como sonido (texture(iChannel0, vec2(x, 0.25)))? */
const channelIsAudio = (code, n) => new RegExp(`texture(?:2D|Lod)?\\s*\\(\\s*iChannel${n}\\s*,\\s*vec2\\s*\\([^;]*,\\s*0?\\.(25|75|0)\\s*\\)`).test(code)
  || new RegExp(`texelFetch\\s*\\(\\s*iChannel${n}\\s*,\\s*ivec2\\s*\\([^;]*,\\s*[01]\\s*\\)`).test(code);

// «*/» dentro del JSON (p. ej. el código guardado con comentarios /* … */) cerraría la cabecera: se escribe «*\/» (JSON válido).
function header(meta) { return "/*" + JSON.stringify(meta, null, 1).replace(/\*\//g, "*\\/") + "*/\n"; }

/**
 * Cualquier shader → ISF. o: { name, credit, channels: { 0: "audio"|"image" } }.
 * Devuelve { isf, kind, name, notes: [avisos] } o lanza un error claro.
 */
export function toISF(code, o = {}) {
  const src = String(code || "").replace(/\r\n?/g, "\n");
  if (!src.trim()) throw new Error("No hay código.");
  if (src.length > 60000) throw new Error("El código es demasiado largo (más de 60 000 letras).");
  const kind = detectKind(src);
  const notes = [];
  const name = str(o.name || (/^\s*\/\/\s*(?:Name|Nombre|Title)\s*:\s*(.+)$/im.exec(src) || [])[1] || "Mi shader", 60);
  const credit = str(o.credit || (/^\s*\/\/\s*(?:Author|Autor|By|Credit)\s*:\s*(.+)$/im.exec(src) || [])[1] || "", 80);
  if (kind === "isf") {
    // Ya es ISF: solo se añaden los controles anotados y los nombres cortos del sonido.
    const m = /\/\*([\s\S]*?)\*\//.exec(src);
    let meta; try { meta = JSON.parse(m[1]); } catch { throw new Error("La cabecera JSON del ISF no se puede leer."); }
    // Exportado por LumaMap para otro programa: se vuelve a abrir desde el código original (con su sonido).
    if (meta.LUMAMAP_PORTABLE && typeof meta.LUMAMAP_CODE === "string" && detectKind(meta.LUMAMAP_CODE) !== "isf")
      return toISF(meta.LUMAMAP_CODE, { ...o, keepCode: true, fx: o.fx ?? (Array.isArray(meta.PASSES) && meta.PASSES.some(p => p?.TARGET === "lm_trail")) });
    const ex = extractParams(src.slice(m.index + m[0].length));
    if (ex.inputs.length) meta.INPUTS = [...(Array.isArray(meta.INPUTS) ? meta.INPUTS : []), ...ex.inputs];
    const body = (usesAudioAlias(ex.body) ? AUDIO_ALIASES : "") + ex.defines.join("\n") + (ex.defines.length ? "\n" : "") + ex.body;
    return { isf: header(meta) + body, kind, name: str(meta.NAME || name), notes };
  }
  if (!kind) throw new Error("No encuentro «void mainImage(…)» (Shadertoy) ni «void main()» (GLSL). Pega el shader entero.");
  const ex = extractParams(src);
  let body = ex.body.replace(/^\s*#version[^\n]*\n/m, "").replace(/^\s*precision\s+\w+\s+\w+\s*;\s*$/gm, "");
  const inputs = [...ex.inputs];
  const pre = [];
  if (kind === "shadertoy") {
    for (let n = 0; n < 4; n++) {
      if (!new RegExp(`\\biChannel${n}\\b`).test(body)) continue;
      const want = o.channels?.[n] || (channelIsAudio(body, n) ? "audio" : "image");
      inputs.push(want === "audio" ? { NAME: `iChannel${n}`, TYPE: "audioFFT", LABEL: `Canal ${n}: sonido` } : { NAME: `iChannel${n}`, TYPE: "image", LABEL: `Canal ${n}: cámara o video` });
      notes.push(want === "audio" ? `iChannel${n} es el sonido (espectro).` : `iChannel${n} es una imagen: elige la cámara o un video en la superficie.`);
    }
    body = body.replace(/\biChannelResolution\s*\[\s*(\d)\s*\]/g, (_, n) => inputs.some(i => i.NAME === "iChannel" + n) ? `vec3(_iChannel${n}_imgSize, 1.0)` : "vec3(1.0)");
    if (/\biMouse\b/.test(body)) {
      inputs.push({ NAME: "lm_mouse", TYPE: "point2D", DEFAULT: [0.5, 0.5], LABEL: "Ratón (punto)" });
      pre.push("#define iMouse vec4(lm_mouse * RENDERSIZE, 0.0, 0.0)");
      notes.push("iMouse es un punto que mueves en los controles (o con MIDI).");
    }
    if (/\biChannelTime\b|\biSampleRate\b|\bmainSound\b|\bmainVR\b/.test(body)) notes.push("iChannelTime, iSampleRate, mainSound y mainVR no se usan aquí (quedan a 0).");
    pre.push("#define iTime TIME", "#define iGlobalTime TIME", "#define iTimeDelta TIMEDELTA", "#define iFrame FRAMEINDEX", "#define iFrameRate (1.0 / max(TIMEDELTA, 0.001))",
      "#define iResolution vec3(RENDERSIZE, 1.0)", "#define iDate DATE", "#define iSampleRate 44100.0", "#define iChannelTime vec4(TIME)");
    body += "\nvoid lm_user_main() {\n  vec4 lm_c = vec4(0.0, 0.0, 0.0, 1.0);\n  mainImage(lm_c, gl_FragCoord.xy);\n  gl_FragColor = vec4(lm_c.rgb, 1.0);\n}\n";
  } else if (kind === "sandbox") {
    body = body.replace(/^\s*uniform\s+float\s+(time|u_time)\s*;\s*$/gm, "").replace(/^\s*uniform\s+vec2\s+(resolution|u_resolution|mouse|u_mouse)\s*;\s*$/gm, "")
      .replace(/^\s*uniform\s+sampler2D\s+backbuffer\s*;\s*$/gm, "");
    pre.push("#define time TIME", "#define u_time TIME", "#define resolution RENDERSIZE", "#define u_resolution RENDERSIZE", "#define mouse vec2(0.5)", "#define u_mouse (RENDERSIZE * 0.5)");
  }
  // Shadertoy y GLSL Sandbox van en GLSL ES 3.00 si el código lo pide (texture(), bucles con int…).
  const glsl3 = kind === "shadertoy" || /^\s*#version\s+300/m.test(src) || /\btexture\s*\(|\bout\s+vec4\b|\btexelFetch\b|\buint\b/.test(body);
  if (glsl3) body = body.replace(/^\s*out\s+vec4\s+(\w+)\s*;\s*$/m, (_, n) => n === "gl_FragColor" ? "" : `#define ${n} gl_FragColor`);
  if (kind !== "shadertoy") body = body.replace(/\bvoid\s+main\s*\(\s*(void)?\s*\)/, "void lm_user_main()");
  body += o.fx ? FX_MAIN : "\nvoid main() { lm_user_main(); }\n";
  const meta = { NAME: name, CREDIT: credit || undefined, DESCRIPTION: o.description ? str(o.description, 200) : kind === "shadertoy" ? "Shader de Shadertoy" : "Shader GLSL", LUMAMAP_SOURCE: kind,
    INPUTS: o.fx ? [...inputs, ...FX_INPUTS] : inputs };
  if (o.fx) meta.PASSES = FX_PASSES;
  if (glsl3) meta.LUMAMAP_GLSL = 300;
  if (o.keepCode) meta.LUMAMAP_CODE = src;
  // (LM_BEAT del rack: los nombres del sonido se declaran si el código los nombra)
  const text = header(meta) + (usesAudioAlias(body) ? AUDIO_ALIASES : "") + [...pre, ...ex.defines].join("\n") + "\n" + USER_MARK + "\n" + body;
  return { isf: text, kind, name, notes };
}


/**
 * ISF para OTROS programas (Resolume, VDMX, Millumin, MadMapper…): allí no existen LM_BASS… (los pone
 * LumaMap), así que el sonido pasa a ser deslizadores normales («Sonido: graves»…), que ese programa
 * puede unir a su propio audio. Lo demás no cambia. En LumaMap se puede volver a abrir igual.
 */
const PORTABLE_SOUND = [["LM_BASS", "graves", 1], ["LM_MID", "medios", 1], ["LM_HIGH", "agudos", 1], ["LM_LEVEL", "volumen", 1], ["LM_BEAT", "golpe", 1], ["LM_BPM", "BPM", 300], ["LM_PHASE", "fase del compás", 1]];
export function portableISF(isfText) {
  const t = String(isfText || "");
  const m = /\/\*([\s\S]*?)\*\//.exec(t);
  if (!m) return t;
  let meta; try { meta = JSON.parse(m[1]); } catch { return t; }
  let body = t.slice(m.index + m[0].length);
  if (!/\bLM_(BASS|MID|HIGH|LEVEL|BEAT|BPM|PHASE|TRACK)/.test(body)) return t;
  const ins = PORTABLE_SOUND.map(([n, l, max]) => ({ NAME: n.toLowerCase(), TYPE: "float", MIN: 0, MAX: max, DEFAULT: max > 1 ? 120 : 0, LABEL: "Sonido: " + l }));
  for (let k = 1; k <= 8; k++) ins.push({ NAME: "lm_track" + k, TYPE: "float", MIN: 0, MAX: 1, DEFAULT: 0, LABEL: "Sonido: pista " + k });
  meta.INPUTS = [...(meta.INPUTS || []).filter(i => !/^lm_(bass|mid|high|level|beat|bpm|phase|track\d)$/.test(i?.NAME)), ...ins];
  meta.LUMAMAP_PORTABLE = 1;
  body = body.replace(/\bLM_TRACK\s*\[\s*([0-7])\s*\]/g, (_, k) => "lm_track" + (+k + 1)).replace(/^#define iTrack LM_TRACK$/m, "#define iTrack lm_tracks()");
  const pre = PORTABLE_SOUND.map(([n]) => `#undef ${n}\n#define ${n} ${n.toLowerCase()}`).join("\n") + "\n"
    + Array.from({ length: 8 }, (_, k) => `#undef LM_TRACK${k + 1}\n#define LM_TRACK${k + 1} lm_track${k + 1}`).join("\n") + "\n"
    + (/\blm_tracks\(\)/.test(body) ? "float[8] lm_tracks() { return float[8](lm_track1, lm_track2, lm_track3, lm_track4, lm_track5, lm_track6, lm_track7, lm_track8); }\n" : "");
  return header(meta) + pre + body.replace(/^\n/, "");
}

/** El código original guardado dentro del ISF (los shaders del Estudio lo llevan). */
export function originalCode(isfText) {
  const m = /\/\*([\s\S]*?)\*\//.exec(String(isfText || ""));
  try { const c = JSON.parse(m[1]).LUMAMAP_CODE; return typeof c === "string" ? c : null; } catch { return null; }
}
export function readParams(isfText) {
  const m = /\/\*([\s\S]*?)\*\//.exec(String(isfText || ""));
  try { return (JSON.parse(m[1]).INPUTS || []).filter(i => i && NAME_RE.test(i.NAME)); } catch { return []; }
}

/**
 * Error de compilación de GLSL → { line, text } en las líneas del código que escribiste.
 * offset: cuántas líneas añadió LumaMap delante (se calcula comparando el código final).
 */
export function mapGlslError(log, offset = 0) {
  const m = /(?:ERROR|WARNING):\s*\d+:(\d+):\s*([^\n]*)/.exec(String(log || ""));
  if (!m) return { line: 0, text: str(log, 300) };
  return { line: Math.max(1, +m[1] - offset), text: str(m[2], 300) };
}
