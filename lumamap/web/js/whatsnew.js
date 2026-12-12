// web/js/whatsnew.js
// «✨ Novedades»: lo nuevo de esta versión, cada cosa con su botón «Abrir» que lleva justo ahí.
// Sale sola una vez después de actualizar (no la primera vez que se usa LumaMap: allí está la
// bienvenida) y siempre desde ☰ → Novedades, la paleta de comandos o el botón «Nodos».
// Así lo nuevo no queda escondido al fondo de una pestaña.
import { h, btn, dialog, closeDialog, hint, toast } from "./ui.js";
import { openExport } from "./panels-export.js";

/** Cambia cuando hay novedades nuevas que enseñar. */
export const NEWS_REV = "2026-12-12-c";
const SEEN_KEY = "lumamap:newsSeen";
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
// ¿Ya se había usado LumaMap en este equipo? Se mira al cargar, antes de que la app guarde nada.
const RETURNING = (() => { try { const s = store(); if (!s) return false; for (let i = 0; i < s.length; i++) if (String(s.key(i)).startsWith("lumamap:")) return true; } catch {} return false; })();

/** Abre una pestaña y lleva a la sección cuyo título contiene `text` (resaltada un momento). */
export function goToSection(app, tab, text) {
  if (app.S.tab !== tab) app.openTab(tab);   // (tocar la pestaña abierta la cerraría)
  let tries = 0;
  const find = () => {
    const el = [...document.querySelectorAll("#panelBody .sec h3, #panelBody details > summary")].find(x => x.textContent.includes(text));
    if (!el) { if (++tries < 60) return setTimeout(find, 100); return toast(`Busca «${text}» en la pestaña`, ""); }
    const box = el.closest(".sec, details") || el;
    if (box.tagName === "DETAILS") box.open = true;
    box.scrollIntoView({ block: "start", behavior: "smooth" });
    box.classList.add("flash"); setTimeout(() => box.classList.remove("flash"), 2200);
  };
  setTimeout(find, 60);
}

/** Lo nuevo, por grupos. open(app) lleva a la función. */
export function newsItems(app) {
  const live = (sub) => () => { app.S.liveSub = sub; app.openTab("live"); app.renderPanel(); };
  return [
    ["📼 Nuevo", [
      ["🎹 Mapeo de controladores corregido", "Los botones de mixers y controladores MIDI ahora se asignan bien: al «Aprender», LumaMap distingue si es un botón, un fader o un encoder sin fin (antes un botón en «Apagón» lo quitaba al soltar, y un encoder saltaba de 0 a 100 %). Los botones que usan los CC 32-63 (solo, mute, rec) ya no mueven un fader por error. Si Windows renombra el controlador al reconectarlo («2- …»), los mapeos siguen. Y en la mesa de clips, «🎹 Asignar»: toca una casilla, una columna, un fader o el ojo de una capa y pulsa el pad o botón que quieras.", null],
      ["🎛️ Aspecto de estudio de VJ", "Nuevo tema «Estudio» (grafito y naranja) y controles compactos, como en una cabina: la mesa de clips abajo con miniaturas grandes que se reparten el ancho (lo que suena, en verde), un divisor para darle más altura (doble clic: normal) y un monitor de «Salida» arriba a la derecha con lo que de verdad sale por el proyector. ¿Prefieres lo de antes? Menú → Apariencia: el tema que quieras y «Amplia» para los botones grandes.", () => app.openTab("menu")],
      ["📂 Arrastra y suelta desde una carpeta", "Arrastra fotos y videos desde el Explorador o el escritorio a la ventana: sobre una superficie se ven en ella (si sueltas varios, los demás quedan en su fila de la mesa), en un hueco del escenario se crea una superficie nueva con su forma, y en una casilla de la mesa quedan como clips. También puedes soltar un proyecto para abrirlo, una canción para el show automático o un shader .fs. Un aviso te dice dónde caerá. Y desde la biblioteca o las animaciones, arrástralos también a una casilla de la mesa.", null],
      ["🛟 Proyectos dañados se abren igual", "Si un archivo de proyecto viene roto (copiado a medias, de una versión vieja o editado a mano), LumaMap lo abre y deja fuera solo lo que está mal: repara puntos sueltos de las superficies, recupera el tipo de forma, pone en su sitio los ajustes con valores raros y limita las pantallas a P1–P16. Antes, una sola superficie rota podía dejar el proyector sin imagen.", null],
      ["📽 Cada pantalla, igual que en el editor", "Revisamos la proyección pantalla por pantalla: el efecto de color de una pantalla (blanco y negro, invertir…) ahora sale también en la vista previa, el mosaico, la salida por red, Spout y las grabaciones. La captura y la red ya no mezclan lo de P1 con lo de P2, y siguen lo que mueven el MIDI, OSC y LFO. Con «Velocidad» cambiada, todas las ventanas van en la misma fase. Un dibujo dañado ya no rompe la imagen.", () => app.openTab("output")],
      ["✨ Varios efectos a la vez", "En Efectos, cada efecto que tocas se SUMA a los que ya tiene (antes sustituía al anterior). Los puestos llevan ✓: tócalos otra vez para quitarlos. Si prefieres que cada uno quite los de antes, elige «Cambiar».", () => app.openTab("fx")],
      ["🧱 Sobreponer sin tapar", "Una animación que pones encima de otra (Capas de dentro) entra «Aclarando»: su fondo negro deja ver lo de abajo. Y los efectos de la superficie llegan también a sus capas.", () => app.openTab("content")],
      ["🎛 Efectos a la mesa", "Arrastra un efecto de la biblioteca a una casilla con clip (se le suma), a una vacía (casilla de solo efecto, como en Resolume: al lanzarla se suma a lo que suena), al botón de una columna (a toda la columna) o al nombre de una capa. La casilla muestra ✨ y cuántos lleva.", () => app.openTab("fx")],
      ["🎚 Más como Resolume", "En la franja de capas: «S» (Solo) para ver solo una capa, «Al tocar» Normal / Alternar (otra vez = quitar) / Piano (suena mientras pulsas), y Velocidad para todo lo que se mueve. En Ajustes, «Ignorar columna». Nuevas mezclas «Lo más claro» y «Restar luz», y ♡ para tus efectos favoritos.", () => app.openTab("content")],
      ["🧊 Formas 3D listas", "Además del cubo: caja alargada, torre, cubos apilados, escalera, casa, pirámide, prisma hexagonal y cilindro, ya armados con sus caras (Crear → «Objetos 3D», o al empezar un proyecto). Lleva sus puntos a las esquinas del objeto real y, en Ajustes → «Colores de todo el objeto», toca una paleta (Neón, Oro, Fuego, Hielo, Bosque, Atardecer, Blanco) y elige Animado, Liso con sombras o Degradado.", () => goToSection(app, "add", "Objetos 3D")],
      ["🎨 Diseño nuevo y temas de color", "Interfaz renovada: tonos ónix con oro champán, botones y secciones más claros, cabecera agrupada (Aprender · Herramientas · Edición) y barra lateral por grupos (Crear · Show · Más). En ☰ → «5 · Apariencia» eliges el tema: Champán, Zafiro, Esmeralda o Neón (el de antes). No cambia lo que se proyecta.", () => goToSection(app, "menu", "Apariencia")],
      ["📌 Cada clip recuerda cómo era", "En los ajustes de una capa, «📌 Guardar en la mesa» (o en la mesa, «Lo que se ve ahora»): guarda el contenido con sus efectos y, si es video, su tramo, si va en bucle, una vez o ida y vuelta, al ritmo y la velocidad. Al lanzar la casilla vuelve exactamente igual.", null],
      ["⬛ Toda la salida a mano", "En la franja de capas: brillo general, «Apagón» con fundido (y vuelve), «⚡ Estrobo» mientras lo mantienes pulsado y un color para todas las pantallas a la vez (blanco y negro, invertir, sepia…). Y en los ajustes de un video, «Cómo se reproduce» sin cambiar de pestaña.", null],
      ["🖼 Marcos y líneas", "Crear → «Marcos y líneas»: Línea, Marco, Ventana (con divisiones) y Marco neón. Lleva las esquinas a las de la pared o la ventana; grosor en píxeles, color, divisiones y brillo en los ajustes. Las líneas se estiran e inclinan por sus extremos amarillos (Mayús: de 15 en 15°).", () => app.openTab("add")],
      ["⤡ Agrandar y achicar sin deformar", "Cada forma tiene un cuadrito «⤡» abajo a la derecha: arrástralo. También Alt + rueda del ratón encima, «＋»/«－» en la barra de arriba o las teclas [ y ]. Los círculos ya no muestran 48 puntos: se mueven y se agrandan enteros (si quieres deformarlos, «Editar sus puntos uno a uno»).", null],
      ["🎛 Nuevo diseño (como Resolume, más fácil)", "En el ordenador: los menús a la izquierda con nombres claros, la vista grande arriba, abajo la franja de «Capas» (una fila por superficie, con su fader y sus casillas de clips: un toque y se proyecta; «▶ 2» lanza la columna 2 en todas a la vez) y a la derecha siempre los ajustes de lo que elijas. En el móvil sigue igual.", null],
      ["🧱 Varias imágenes dentro de una", "Elige una superficie → «＋ Añadir capa encima»: un logo, humo o partículas sobre tu video, cada uno con su transparencia («Se ve») y su mezcla (Normal, Sumar luz, Aclarar, Oscurecer). Hasta 8 por superficie.", null],
      ["🎬 Cómo entra el clip", "En la franja de capas: Corte, Rápido, Suave, 1 s, 2 s o Lento 4 s. Así cambia cada clip al lanzarlo.", null],
      ["🔗 Grupos de capas", "Selecciona varias formas → «🔗 Agrupar»: un solo fader y un ojo para todas (como los grupos de Resolume).", null],
      ["🛟 Ya no se pierde trabajo en silencio", "Si el disco o el almacenamiento está lleno, LumaMap lo avisa (con «Exportar ahora») en vez de dejar de autoguardar sin decir nada; antes de empezar otro proyecto, abrir uno o actualizar, si no pudo guardar el actual pregunta o cancela. Abrir un proyecto que no está, una cámara sin permiso o un micrófono que no aparece ahora también se dice.", null],
      ["✥ Mover varias formas a la vez", "Arrastra un recuadro con el ratón en el vacío, o Ctrl+clic en cada forma, o Ctrl+A para todas. Arrastra una y se mueven todas; las flechas, Duplicar y Suprimir también van a todas. La animación o el efecto que elijas se pone en todas. Cada forma tiene en el centro un asa «✥» para cogerla entera de un clic. Esc deja solo una.", null],
      ["🕘 Animaciones recientes", "En la biblioteca de animaciones, la pestaña «Recientes» guarda las últimas 12 que usaste.", () => app.openTab("anim")],
      ["🖥 Organizar por pantallas (como Resolume)", "Una columna por pantalla, hasta 16. En cada superficie, botones directos: Animación, Video, Cámara, Efecto y Forma, sin ir de pestaña en pestaña. ☰ → Crear, o En vivo → «Por pantalla».", () => app.openBoard?.()],
      ["Hasta 16 pantallas", "«＋» en la barra P1, P2… de arriba del lienzo o en el tablero. Mosaicos de un solo HDMI más grandes: 3×2, 3×3, 4×2, 4×3, 4×4, 6 y 8 lado a lado. Y la prueba de 10 segundos para saber si tu caja es un splitter (copia la imagen) o un videowall.", () => goToSection(app, "output", "un solo HDMI")],
      ["Ratón más fino", "Arrastrar va a la par del ratón (un cálculo por fotograma, sin tirones en el proyector), el cursor avisa si vas a mover una esquina, un lado o toda la superficie, y «⊡ Cuadrar» (Mayús+Q) endereza una superficie torcida.", () => app.openTab?.("shape")],
      ["🎤 Micrófono que sigue bien la música", "Elige la entrada (micrófono USB, interfaz de audio o «Mezcla estéreo»), mira el medidor de entrada; el ruido de la sala se descuenta solo y la sensibilidad se recuerda.", () => goToSection(app, "audio", "Micrófono")],
      ["⭐ Cámara principal", "Elige una vez tu cámara USB, externa, el móvil o una Wi-Fi y la usan todas las funciones de cámara: Contenido, efectos de cámara, Interactivo, sensores y tracking.", () => import("./panels-cameras.js").then(m => m.openCameraConnect(app))],
      ["Efectos más ordenados", "Arriba «Puesto ahora» con ✕ para quitar cada efecto; la biblioteca por grupos con icono; luego los ajustes a mano y al final cámara y comparar.", () => app.openTab?.("fx")],
      ["📷 Conectar cámaras USB, externas y Wi-Fi / IP", "En Contenido → Cámara: «Buscar cámaras» para las USB y capturadoras HDMI, el móvil por Wi-Fi o cable, y cámaras de red por su dirección MJPEG o JPG.", () => import("./panels-cameras.js").then(m => m.openCameraConnect(app))],
      ["🎓 Modo tutorial siempre a mano", "Botón «🎓 Tutorial» arriba: 24 capítulos cortos, también cómo crear un proyecto con nombre, animaciones con forma y el mosaico. Funciona sin IA.", () => app.startTutorial?.()],
      ["Inicio y Nuevo proyecto más claros", "Ponle nombre al proyecto y elige con qué empezar por categorías (Empezar rápido, Objetos y edificios, Especiales), o sigue con uno guardado. El menú ☰ va por orden: Proyecto, Aprender, Crear, Grabar…", () => app.actions.newProject()],
      ["🔷 Animaciones con forma", "En Animaciones elige una forma (círculo, triángulo, estrella, corazón, luna, nube, rayo… 20 en total) y toca una animación: se crea ya recortada. Con una superficie elegida, «Forma» la cambia sin perder el contenido.", () => { app.S.sel = null; app.openTab("anim"); }],
      ["Algo distinto en cada pantalla del mosaico", "Elige P1, P2… arriba del lienzo y pon un video, una foto o una animación distinta en cada pantalla. Al encender el mosaico cada una recibe su superficie.", () => goToSection(app, "output", "un solo HDMI")],
      ["Reproducir videos HAP", "Los .mov HAP de Resolume, MadMapper o TouchDesigner (Hap, Hap Alpha, Hap Q, Hap Q Alpha) se importan sin convertir y se reproducen con la tarjeta gráfica, con transparencia y saltos instantáneos.", () => app.actions?.importMedia?.("selected")],
      ["✨ Escribe y se construye", "En los nodos, describe lo que quieres («colores que bailan con la música en caleidoscopio») y la red se arma sola, nodo a nodo. Con IA, cualquier cosa; sin IA, frases sencillas. Ctrl+Espacio.", () => app.openNetwork?.().then(() => import("./panels-network.js")).then(m => m.openBuildPanel?.())],
      ["🤖 Agentes de IA por MCP", "Claude Code, Cursor o Claude Desktop manejan LumaMap: construyen redes, ponen efectos, proyectan y miran el resultado.", () => import("./agent-connect.js").then(m => m.openAgentConnect(app))],
      ["Analógico y película", "Cine con 7 caracteres de película, grano, halación, polvo y quemaduras; VHS y «circuito doblado»; pantallas de tubo, arcade, LCD y LED, y la pantalla fotografiada; datamosh, slit-scan, ecos y congelados. 28 efectos listos en la biblioteca.", () => goToSection(app, "fx", "Analógico y película")],
      ["Pistas de audio con ADSR", "Stems, partes de tu música o una entrada de audio: cada pista late con su envolvente y mueve lo que quieras.", () => goToSection(app, "audio", "Pistas de audio")],
      ["Mis visuales", "Guarda lo de una superficie con miniatura y cámbialo con un toque, ◀ ▶ o MIDI.", () => goToSection(app, "content", "Mis visuales")],
      ["Grabar en H.265, HAP y WAV aparte", "Elige el formato, qué pistas suenan y guarda también el audio limpio en .wav. HAP .mov para Resolume al exportar el show.", () => openExport(app)],
    ]],
    ["🎓 Aprender", [
      ["Tutorial interactivo con Luma", "Una guía con IA te enseña toda la herramienta con actividades: tú lo haces y Luma lo comprueba. Ocultar, saltar, repetir o elegir capítulo cuando quieras; puedes preguntarle lo que sea.", () => app.startTutorial?.()],
    ]],
    ["🎛 Estudio de shaders", [
      ["Estudio de shaders", "25 visuales al ritmo listos, tu propio GLSL con la línea del error marcada, pegar de Shadertoy (o un .fs), la IA que los escribe y los arregla, un rack de efectos (estela, resplandor, RGB, caleidoscopio…) y contador de fps. Cada pista de audio mueve lo que tú elijas.", () => app.openStudio?.()],
      ["Varias pantallas con un solo HDMI", "Un splitter copia la misma imagen; con el mosaico, P1, P2… (hasta 16) salen en casillas por un solo cable y un controlador de videowall las reparte. También desde el HDMI del móvil. Proyectar → 🧩 mosaico.", () => goToSection(app, "output", "un solo HDMI")],
      ["Salida Spout (Windows)", "La proyección, el Estudio o cualquier nodo, limpios y sin comprimir, a OBS, TouchDesigner, Resolume o MadMapper por la tarjeta gráfica. Proyectar → 🟢 Spout.", () => goToSection(app, "output", "Spout")],
    ]],
    ["🔗 Como TouchDesigner", [
      ["Editor de redes de nodos", "Programa como en TouchDesigner: más de 110 operadores (imagen TOP, señales CHOP, geometría SOP, objetos 3D, materiales, texto y tablas), cables, expresiones, feedback, tu propio GLSL, instancias 3D y mover objetos 3D con la mano delante de la cámara. Con ejemplos.", () => app.openNetwork()],
      ["Redes pro: 3D, curvas y subredes", "Visor flotante con gizmo para mover, girar y escalar objetos 3D y la cámara; fotogramas clave ◆ con editor de curvas y línea de tiempo; subredes (Ctrl+G), replicador, panel de control propio, partículas, modelos 3D de archivo, audio de un archivo, MIDI/OSC In, grabar video y ventana a un proyector.", () => app.openNetwork()],
      ["Python y la IA que escribe código", "Script CHOP, Script TOP y DAT Execute en un Python propio y seguro, con editor de código (colores, números de línea, error marcado) y consola (Alt+T). «🤖 Escribir con IA» te hace el código, lo prueba y lo arregla si falla.", () => app.openNetwork()],
      ["Nodos fáciles", "El editor de nodos empieza en modo fácil: «＋ Añadir» con tarjetas por lo que quieres hacer, todo se conecta solo, un ＋ en cada nodo para el paso siguiente y «〰» para que cualquier control se mueva con la música, una onda o la mano. Con su tutorial (2 minutos). «🔧 Modo pro» = todo TouchDesigner.", () => app.openNetwork()],
      ["Partículas en la GPU y GLSL MAT", "Partículas → «⚡ Calcular en la GPU»: hasta un millón, con los mismos controles. Y el material GLSL: escribe cómo se ve un objeto 3D (y cómo se deforma) con tu propio shader.", () => app.openNetwork()],
      ["Salida por red desde los nodos", "Pon una «Salida por red» detrás de cualquier imagen de la red: sale por su canal MJPEG para OBS, vMix o TouchDesigner («📋 Dirección para OBS»).", () => app.openNetwork()],
      ["Cadena de cada superficie", "La vista simple: fuente → señales → efectos → forma → mezcla → salida. Toca un nodo para abrirlo.", () => app.openNodes()],
      ["Señales en vivo", "Seguir sonido, golpe, ruido, azar y suavizado, con monitor en directo; muévelas a cualquier parámetro.", () => goToSection(app, "audio", "Señales en vivo")],
      ["Mi panel", "Tu propia mesa de control con los mandos que tú elijas.", () => { live("mix")(); goToSection(app, "live", "Mi panel"); }],
      ["Salida por red", "La proyección en OBS, vMix, TouchDesigner (Web Render TOP) o un navegador.", () => goToSection(app, "output", "Salida por red")],
    ]],
    ["🎞 Show", [
      ["Línea de tiempo del show", "Todas las escenas como en un editor de video: duración arrastrando, luces por escena, saltar y reproducir.", () => goToSection(app, "scenes", "Línea de tiempo")],
      ["Exportar el show a video (hasta 4K)", "MP4 fotograma a fotograma, sin saltos, con la canción.", () => openExport(app)],
    ]],
    ["🎛 En vivo", [
      ["Mesa de clips (como Resolume)", "Lanzar clips por columnas, al golpe y con autopiloto.", live("clips")],
      ["VJ automático", "Mezcla solo al ritmo de la música con «Mi set».", live("vj")],
    ]],
    ["🧊 3D y calibración", [
      ["Objeto real con la cámara (automático)", "Pones una caja (o un cartel, la pared…): la cámara reconoce qué es, la crea en el 3D con sus medidas y coloca el proyector donde está el real.", () => goToSection(app, "3d", "Objeto real con la cámara")],
      ["Calibrar el proyector con la cámara", "El proyector muestra franjas, la cámara las ve y tocas cada esquina en la foto: la cruz va sola.", () => goToSection(app, "3d", "Alinear con el proyector real")],
    ]],
    ["🛡 Estabilidad", [
      ["Se actualiza sola", "La versión nueva se descarga sola y se instala al cerrar LumaMap (Windows) o al salir de la app (Android 12 o más, sin preguntar después de la primera vez). Nunca durante un show. Se puede apagar en ☰ → «Sistema y actualizaciones».", null],
      ["Mallas que no paran el show", "Una superficie con la malla mal formada (de un proyecto viejo o roto) se repara sola al abrirla o al dibujarla, en vez de fallar en cada fotograma.", null],
      ["Protección de la tarjeta gráfica", "Si Windows reinicia el controlador, baja la resolución de los shaders y no se recarga en bucle. En Proyectar → Calidad.", () => goToSection(app, "output", "Calidad y resolución")],
    ]],
  ];
}

export function openNews(app) {
  try { store()?.setItem(SEEN_KEY, NEWS_REV); } catch {}
  const v = app.version?.() || { version: "web" };
  const body = h("div", { class: "news" },
    h("p", {}, h("b", {}, `Tienes LumaMap ${v.version}.`), " Esto es lo nuevo; toca «Abrir» para ir directo."),
    ...newsItems(app).map(([group, items]) => h("div", { class: "newsgrp" }, h("h4", {}, group),
      ...items.map(([title, desc, open]) => h("div", { class: "newsitem" },
        h("div", {}, h("b", {}, title), h("small", {}, desc)),
        open ? btn({ label: "Abrir", kind: "small primary", onClick: () => { closeDialog(); open(); } }) : null)))),
    hint("Si no ves algo de esto, comprueba en ☰ → «Buscar actualizaciones» que tienes la última versión."));
  return dialog({ title: "✨ Novedades", content: body, wide: true });
}

/** Al arrancar: la enseña una vez tras actualizar (espera a que no haya otra ventana abierta). */
export function maybeShowNews(app) {
  const s = store();
  let seen = null;
  try { seen = s?.getItem(SEEN_KEY); } catch {}
  if (seen === NEWS_REV) return false;
  if (!RETURNING) { try { s?.setItem(SEEN_KEY, NEWS_REV); } catch {} return false; }   // primera vez: la bienvenida basta
  let tries = 0;
  const tryOpen = () => {
    if (document.querySelector("#modal.show") || document.body.classList.contains("perfmode")) { if (++tries < 60) setTimeout(tryOpen, 1000); return; }
    openNews(app);
  };
  setTimeout(tryOpen, 2500);
  return true;
}
