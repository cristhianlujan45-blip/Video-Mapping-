// tests/shaderlab.test.js — Estudio de shaders: convertir a ISF, controles escritos en el código,
// el sonido como números, el rack de efectos, la línea del error y la biblioteca de fábrica.
import assert from "node:assert/strict";
import { test, report } from "./harness.js";
import { toISF, extractParams, detectKind, readParams, originalCode, mapGlslError, portableISF, FX_INPUTS, USER_MARK } from "../web/js/shaderlab.js";
import { FACTORY, CATEGORIES } from "../web/js/shaderlib.js";
import { parseISF, LIVE_NAMES, liveFrom, fragmentSource } from "../web/js/isf.js";
import { templateFor, cleanCode, codeSystem } from "../web/js/ai/codegen.js";

const meta = (isf) => JSON.parse(/\/\*([\s\S]*?)\*\//.exec(isf)[1]);
const TOY = `// Name: Prueba
// Author: Ana
uniform float uVel; // @param 0 4 2 "Velocidad"
uniform vec3 uCol; // @color #ff8000 "Color"
uniform bool uOn; // @toggle 0 "Encendido"
uniform vec2 uPos; // @point 0.25 0.75 "Centro"
uniform int uModo; // @list 1 "Uno,Dos,Tres" "Modo"
uniform int uN; // @param 2 5 3 "Cantidad"
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  fragColor = vec4(uCol * (0.5 + 0.5 * sin(iTime * uVel)) + iBass, 1.0);
}`;

console.log("== Estudio de shaders ==");
await test("qué tipo de código es: ISF, Shadertoy, GLSL Sandbox, GLSL o nada", () => {
  assert.equal(detectKind(`/*{"INPUTS":[]}*/\nvoid main(){}`), "isf");
  assert.equal(detectKind("void mainImage(out vec4 c, in vec2 p){}"), "shadertoy");
  assert.equal(detectKind("uniform float time;\nvoid main(){}"), "sandbox");
  assert.equal(detectKind("void main(){ gl_FragColor = vec4(1.0); }"), "glsl");
  assert.equal(detectKind("hola"), "");
  assert.throws(() => toISF("hola"), /mainImage/);
  assert.throws(() => toISF("  "), /No hay código/);
});

await test("controles escritos en el código: deslizador, color, interruptor, punto, lista y entero", () => {
  const { inputs, body, defines } = extractParams(TOY);
  const by = Object.fromEntries(inputs.map(i => [i.NAME, i]));
  assert.deepEqual([by.uVel.TYPE, by.uVel.MIN, by.uVel.MAX, by.uVel.DEFAULT, by.uVel.LABEL], ["float", 0, 4, 2, "Velocidad"]);
  assert.deepEqual(by.uCol_rgba.DEFAULT, [1, 0.502, 0, 1]);
  assert.ok(defines.includes("#define uCol (uCol_rgba.rgb)"), "el código sigue usando uCol");
  assert.deepEqual([by.uOn.TYPE, by.uOn.DEFAULT], ["bool", false]);
  assert.deepEqual(by.uPos.DEFAULT, [0.25, 0.75]);
  assert.deepEqual([by.uModo.LABELS, by.uModo.DEFAULT, by.uModo.LABEL], [["Uno", "Dos", "Tres"], 1, "Modo"]);
  assert.deepEqual([by.uN.TYPE, by.uN.VALUES], ["long", [2, 3, 4, 5]]);
  assert.ok(!/^\s*uniform float uVel/m.test(body), "el uniform anotado sale del código (lo declara ISF)");
  // sin anotación o con un tipo que no casa: se queda como está
  assert.equal(extractParams("uniform float a; // nada\nuniform vec2 b; // @color #fff").inputs.length, 0);
});

await test("Shadertoy → ISF: GLSL 3.00, iTime/iResolution, el sonido (iBass) y los controles", () => {
  const r = toISF(TOY);
  const m = meta(r.isf);
  assert.equal(r.kind, "shadertoy"); assert.equal(r.name, "Prueba"); assert.equal(m.CREDIT, "Ana");
  assert.equal(m.LUMAMAP_GLSL, 300);
  assert.ok(/#define iTime TIME/.test(r.isf) && /#define iBass LM_BASS/.test(r.isf));
  assert.ok(r.isf.includes(USER_MARK));
  const p = parseISF(r.isf);
  assert.ok(p.glsl3 && p.live, "pide los números del sonido");
  assert.deepEqual(readParams(r.isf).map(i => i.NAME), ["uVel", "uCol_rgba", "uOn", "uPos", "uModo", "uN"]);
  const frag = fragmentSource(p);
  assert.ok(/^#version 300 es/.test(frag) && /uniform float LM_BASS\b/.test(frag) && /uniform float LM_TRACK\[8\]/.test(frag));
  // Sin nombres de sonido en el código no se añaden (menos uniformes, compila igual en móviles viejos).
  const quiet = toISF("void mainImage(out vec4 c, in vec2 p){ c = vec4(p / iResolution.xy, 0.0, 1.0); }");
  assert.ok(!/LM_BASS/.test(quiet.isf)); assert.equal(parseISF(quiet.isf).live, false);
});

await test("Shadertoy: iChannel de sonido o de imagen, e iMouse como punto que se mueve", () => {
  const r = toISF(`void mainImage(out vec4 c, in vec2 p){ float f = texture(iChannel0, vec2(0.1, 0.25)).x; vec4 v = texture(iChannel1, p / iResolution.xy); c = v * f + iMouse.x; }`);
  const ins = readParams(r.isf);
  assert.deepEqual(ins.map(i => [i.NAME, i.TYPE]), [["iChannel0", "audioFFT"], ["iChannel1", "image"], ["lm_mouse", "point2D"]]);
  assert.ok(r.notes.some(n => /sonido/.test(n)) && r.notes.some(n => /iMouse/.test(n)));
  const forced = toISF(`void mainImage(out vec4 c, in vec2 p){ c = texture(iChannel0, p); }`, { channels: { 0: "audio" } });
  assert.equal(readParams(forced.isf)[0].TYPE, "audioFFT");
});

await test("GLSL Sandbox / The Book of Shaders: time, resolution y main", () => {
  const r = toISF(`#ifdef GL_ES\nprecision mediump float;\n#endif\nuniform float u_time;\nuniform vec2 u_resolution;\nvoid main(){ gl_FragColor = vec4(gl_FragCoord.xy / u_resolution, sin(u_time), 1.0); }`);
  assert.equal(r.kind, "sandbox");
  assert.ok(/#define u_time TIME/.test(r.isf) && /void lm_user_main\(\)/.test(r.isf) && /void main\(\) \{ lm_user_main\(\); \}/.test(r.isf));
  assert.ok(!/uniform float u_time/.test(r.isf));
  assert.equal(meta(r.isf).LUMAMAP_GLSL, undefined, "GLSL 1.0 si no pide lo de 3.00");
});

await test("ISF que ya lo es: se respeta y suma los controles anotados", () => {
  const r = toISF(`/*{"NAME":"Mío","INPUTS":[{"NAME":"a","TYPE":"float"}]}*/\nuniform float uB; // @param 0 1 0.5 "B"\nvoid main(){ gl_FragColor = vec4(a + uB + iBeat); }`);
  assert.equal(r.kind, "isf"); assert.equal(r.name, "Mío");
  assert.deepEqual(readParams(r.isf).map(i => i.NAME), ["a", "uB"]);
  assert.ok(/#define iBeat LM_BEAT/.test(r.isf));
});

await test("rack de efectos: 12 controles fx_, tres pasadas y la estela que se guarda", () => {
  const r = toISF(TOY, { fx: true });
  const m = meta(r.isf);
  assert.equal(FX_INPUTS.length, 12);
  assert.ok(FX_INPUTS.every(i => i.NAME.startsWith("fx_")));
  assert.deepEqual(m.INPUTS.slice(-12).map(i => i.NAME), FX_INPUTS.map(i => i.NAME));
  assert.deepEqual(m.PASSES, [{ TARGET: "lm_src" }, { TARGET: "lm_trail", PERSISTENT: true }, {}]);
  assert.equal(FX_INPUTS.find(i => i.NAME === "fx_contrast").DEFAULT, 1, "a sus valores de fábrica no cambia nada");
  assert.ok(FX_INPUTS.filter(i => i.NAME !== "fx_contrast").every(i => i.DEFAULT === 0));
  const p = parseISF(r.isf);
  assert.equal(p.passes.length, 3); assert.ok(p.live, "el zoom y el flash con el golpe usan LM_BEAT");
});

await test("el código original viaja dentro del ISF, aunque tenga comentarios /* … */", () => {
  const code = "/* mi shader */\nvoid mainImage(out vec4 c, in vec2 p){ c = vec4(1.0); /* blanco */ }";
  const r = toISF(code, { keepCode: true, name: "Con */ raro" });
  assert.equal(originalCode(r.isf), code);
  assert.equal(parseISF(r.isf).name, r.name, "la cabecera se sigue leyendo entera");
  assert.equal(originalCode(toISF(code).isf), null);
});

await test("la línea del error es la de TU código (no la del código que añade LumaMap)", () => {
  assert.deepEqual(mapGlslError("ERROR: 0:96: 'lengthh' : no matching overloaded function found\n", 74), { line: 22, text: "'lengthh' : no matching overloaded function found" });
  assert.equal(mapGlslError("ERROR: 0:3: x", 10).line, 1, "nunca por debajo de la línea 1");
  assert.deepEqual(mapGlslError("se perdió el contexto"), { line: 0, text: "se perdió el contexto" });
});

await test("el sonido para el shader: graves, golpe, BPM y las 8 pistas en el orden del proyecto", () => {
  assert.deepEqual(LIVE_NAMES, ["LM_BASS", "LM_MID", "LM_HIGH", "LM_LEVEL", "LM_BEAT", "LM_BPM", "LM_PHASE"]);
  const lv = liveFrom({ bass: 0.7, beat: 1, bpm: 128, tracks: { b: 0.4, a: 0.9 } }, [{ id: "a" }, { id: "b" }]);
  assert.equal(lv.bass, 0.7); assert.equal(lv.beat, 1); assert.equal(lv.bpm, 128); assert.equal(lv.mid, 0);
  assert.deepEqual([...lv.tracks.slice(0, 3)].map(v => Math.round(v * 10) / 10), [0.9, 0.4, 0]);
});

await test(".fs para Resolume/VDMX: el sonido sale como deslizadores y nada nombra LM_ sin definir; de vuelta en LumaMap, el original", () => {
  const isf = toISF(FACTORY[0].code, { fx: true, keepCode: true }).isf;
  const out = portableISF(isf);
  const m = meta(out);
  assert.equal(m.LUMAMAP_PORTABLE, 1);
  const names = m.INPUTS.map(i => i.NAME);
  for (const n of ["lm_bass", "lm_beat", "lm_bpm", "lm_track1", "lm_track8"]) assert.ok(names.includes(n), n);
  assert.equal(m.INPUTS.find(i => i.NAME === "lm_bass").LABEL, "Sonido: graves");
  const body = out.slice(out.indexOf("*/") + 2);
  assert.ok(!/LM_TRACK\s*\[/.test(body), "sin el array de LumaMap");
  const defined = new Set([...body.matchAll(/^#define (LM_\w+)/gm)].map(x => x[1]));
  for (const [, n] of body.matchAll(/\b(LM_[A-Z0-9_]+)/g)) assert.ok(defined.has(n), n + " sin definir");
  assert.equal(portableISF("void main(){}"), "void main(){}");
  const quiet = toISF("void mainImage(out vec4 c, in vec2 p){ c = vec4(1.0); }").isf;
  assert.equal(portableISF(quiet), quiet, "sin sonido no cambia");
  const back = toISF(out);
  assert.equal(back.kind, "shadertoy"); assert.ok(parseISF(back.isf).live && parseISF(back.isf).passes.length === 3);
});

await test("biblioteca: 25 shaders al ritmo, todos convierten, con «Lo mueve» y sus controles", () => {
  assert.equal(FACTORY.length, 25);
  assert.equal(new Set(FACTORY.map(f => f.id)).size, 25);
  assert.ok(CATEGORIES.length >= 8);
  for (const f of FACTORY) {
    const r = toISF(f.code, { fx: true, keepCode: true });
    assert.equal(r.kind, "shadertoy", f.name);
    const ins = readParams(r.isf);
    const src = ins.find(i => i.NAME === "uSrc");
    assert.ok(src && src.LABELS.length === 13 && src.LABELS[0] === "Graves" && src.LABELS[12] === "Pista 8", f.name + ": elige qué lo mueve");
    assert.ok(ins.some(i => i.NAME === "uReact") && ins.some(i => i.NAME === "uSpeed"), f.name);
    assert.ok(parseISF(r.isf).live, f.name + " reacciona al sonido");
  }
});

await test("sin IA: lo que pides elige el shader de la biblioteca más parecido", () => {
  const pick = (q) => templateFor("glsl:studio", q).template;
  assert.match(pick("un túnel de neón"), /Túnel/);
  assert.match(pick("fuego que sube con los graves"), /Fuego/);
  assert.match(pick("láseres de discoteca"), /Láseres/);
  assert.ok(templateFor("glsl:studio", "las cosas").code.includes("mainImage"));
  // la IA devuelve el código completo (no solo un trozo) y sin #version ni precision
  assert.equal(cleanCode("```glsl\n#version 300 es\nprecision highp float;\nvoid mainImage(out vec4 c, in vec2 p){ c = vec4(1.0); }\n```", "glsl:studio").trim(), "void mainImage(out vec4 c, in vec2 p){ c = vec4(1.0); }");
  assert.match(codeSystem("glsl:studio"), /iBass/);
});

report();
