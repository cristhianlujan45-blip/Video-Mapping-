// Compila spoutsend.exe (salida Spout de Windows) con el SDK de Spout2 (SpoutDX, BSD-2).
//   node spout/build.mjs                  en Windows (MSVC, cl.exe; si no, MinGW g++)
//   node spout/build.mjs --target win32   desde Linux con MinGW (x86_64-w64-mingw32-g++), para revisar
// El SDK se busca en SPOUT_SDK (carpeta del repositorio Spout2) o en spout/sdk; si no está, se
// descarga de GitHub en la versión fijada por su commit (SPOUT_COMMIT).
// Resultado: spout/bin/spoutsend.exe (todo estático: sin «Visual C++ Redistributable»).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const BIN = path.join(here, "bin");
export const EXE = path.join(BIN, "spoutsend.exe");
/** Versión fijada del SDK (rama main de leadedge/Spout2, 20-11-2026). */
export const SPOUT_COMMIT = "2bd42d21cd1825b2fd61224d914c555e59545ab5";
/** Lo que se compila del SDK: SpoutDX y lo mínimo de SpoutGL que usa (sin OpenGL). */
const SDK_FILES = ["SpoutDirectX/SpoutDX/SpoutDX.cpp", "SpoutGL/SpoutCopy.cpp", "SpoutGL/SpoutDirectX.cpp", "SpoutGL/SpoutFrameCount.cpp",
  "SpoutGL/SpoutSenderNames.cpp", "SpoutGL/SpoutSharedMemory.cpp", "SpoutGL/SpoutUtils.cpp"];
const LIBS = ["d3d11", "dxgi", "user32", "gdi32", "advapi32", "shell32", "shlwapi", "psapi", "winmm", "version", "comctl32", "ole32"];

function noCompiler(msg) { const e = new Error(msg); e.code = "NO_COMPILER"; return e; }
function has(cmd) { try { execFileSync(cmd, ["--version"], { stdio: "ignore" }); return true; } catch { return false; } }

/** Carpeta SPOUTSDK del SDK (la descarga si hace falta). */
export async function sdkDir({ log = false } = {}) {
  const cands = [process.env.SPOUT_SDK, path.join(here, "sdk")].filter(Boolean).map(d => fs.existsSync(path.join(d, "SPOUTSDK")) ? path.join(d, "SPOUTSDK") : d);
  const found = cands.find(d => fs.existsSync(path.join(d, "SpoutDirectX", "SpoutDX", "SpoutDX.cpp")));
  if (found) return found;
  // Descarga del código fuente en la versión fijada (un .tar.gz de GitHub).
  const url = `https://codeload.github.com/leadedge/Spout2/tar.gz/${SPOUT_COMMIT}`;
  if (log) console.log("Descargando el SDK de Spout2 (" + SPOUT_COMMIT.slice(0, 7) + ")…");
  const res = await fetch(url, { headers: { "user-agent": "lumamap-build" } });
  if (!res.ok) throw new Error(`No se pudo descargar el SDK de Spout2 (${res.status}). Pon su carpeta en SPOUT_SDK.`);
  const dest = path.join(here, "sdk");
  fs.rmSync(dest, { recursive: true, force: true }); fs.mkdirSync(dest, { recursive: true });
  // Rutas relativas: el tar de GNU (Git para Windows) toma «C:» por un equipo remoto.
  fs.writeFileSync(path.join(dest, "spout.tgz"), Buffer.from(await res.arrayBuffer()));
  execFileSync("tar", ["-xzf", "spout.tgz", "--strip-components=1"], { cwd: dest, stdio: "inherit" });
  fs.rmSync(path.join(dest, "spout.tgz"), { force: true });
  const sdk = path.join(dest, "SPOUTSDK");
  if (!fs.existsSync(path.join(sdk, "SpoutDirectX", "SpoutDX", "SpoutDX.cpp"))) throw new Error("El SDK de Spout2 descargado no tiene SpoutDX");
  return sdk;
}

function findVcvars() {
  const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const vswhere = path.join(pf86, "Microsoft Visual Studio", "Installer", "vswhere.exe");
  if (!fs.existsSync(vswhere)) return null;
  try {
    const out = execFileSync(vswhere, ["-latest", "-products", "*", "-requires", "Microsoft.VisualStudio.Component.VC.Tools.x86.x64", "-property", "installationPath"], { encoding: "utf8" }).trim();
    const bat = out && path.join(out.split(/\r?\n/)[0], "VC", "Auxiliary", "Build", "vcvars64.bat");
    return bat && fs.existsSync(bat) ? bat : null;
  } catch { return null; }
}

/** Compila. Devuelve { exe, cached? }. Sin compilador: error con code = "NO_COMPILER". */
export async function buildSpout({ target = process.platform, log = false, force = false } = {}) {
  if (target !== "win32") throw new Error("Spout es solo de Windows");
  fs.mkdirSync(BIN, { recursive: true });
  const me = [path.join(here, "spoutsend.cpp"), path.join(here, "build.mjs")];
  const newest = Math.max(...me.map(f => fs.statSync(f).mtimeMs));
  if (!force && fs.existsSync(EXE) && fs.statSync(EXE).mtimeMs > newest) return { exe: EXE, cached: true };
  const sdk = await sdkDir({ log });
  const srcs = [path.join(here, "spoutsend.cpp"), ...SDK_FILES.map(f => path.join(sdk, f))];
  const inc = [path.join(sdk, "SpoutDirectX", "SpoutDX"), path.join(sdk, "SpoutGL")];

  if (process.platform === "win32") {
    const vcvars = findVcvars();
    const inPath = (() => { try { execFileSync("where", ["cl.exe"], { stdio: "ignore" }); return true; } catch { return false; } })();
    if (vcvars || inPath) {
      const obj = fs.mkdtempSync(path.join(os.tmpdir(), "lumamap-spout-obj-"));
      const cmd = `cl /nologo /utf-8 /O2 /EHsc /std:c++17 /MT /W3 /DSPOUT_BUILD_STATIC /DNDEBUG /D_CRT_SECURE_NO_WARNINGS ${inc.map(d => `/I"${d}"`).join(" ")} /Fo"${obj}\\\\" /Fe"${EXE}" ${srcs.map(s => `"${s}"`).join(" ")} ${LIBS.map(l => l + ".lib").join(" ")}`;
      const script = path.join(obj, "build.cmd");
      fs.writeFileSync(script, ["@echo off", vcvars ? `call "${vcvars}" >nul || exit /b 1` : "", `${cmd} || exit /b 1`].join("\r\n") + "\r\n");
      try { execFileSync("cmd.exe", ["/d", "/c", script], { cwd: obj, stdio: log ? "inherit" : "pipe", encoding: "utf8" }); return { exe: EXE }; }
      catch (e) { if (!has("g++")) throw new Error("Error al compilar spoutsend con MSVC:\n" + (e.stdout || "") + (e.stderr || "")); console.warn("Spout: MSVC falló, se prueba MinGW"); }
      finally { fs.rmSync(obj, { recursive: true, force: true }); }
    }
  }
  const cxx = process.env.MINGW_CXX || (process.platform === "win32" ? "g++" : "x86_64-w64-mingw32-g++");
  if (!has(cxx)) throw noCompiler(process.platform === "win32" ? "No se encontró Visual Studio con C++ ni MinGW (g++)." : `No se encontró ${cxx} (paquete g++-mingw-w64-x86-64).`);
  const args = ["-O2", "-std=c++17", "-DSPOUT_BUILD_STATIC", "-DNDEBUG", "-mssse3", "-msse4.1", "-w",
    ...inc.flatMap(d => ["-I", d]), ...srcs, "-o", EXE, ...LIBS.map(l => "-l" + l), "-static", "-static-libgcc", "-static-libstdc++"];
  try { execFileSync(cxx, args, { stdio: log ? "inherit" : "pipe", encoding: "utf8" }); }
  catch (e) { throw new Error("Error al compilar spoutsend con MinGW:\n" + String(e.stderr || e.message).slice(-3000)); }
  return { exe: EXE };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = process.argv.includes("--target") ? process.argv[process.argv.indexOf("--target") + 1] : process.platform;
  buildSpout({ target, log: true, force: process.argv.includes("--force") })
    .then(r => console.log(r.cached ? "spoutsend ya compilado: " + r.exe : "compilado: " + r.exe))
    .catch(e => { console.error(e.message); process.exit(e.code === "NO_COMPILER" ? 2 : 1); });
}
