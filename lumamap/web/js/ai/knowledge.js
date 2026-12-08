// web/js/ai/knowledge.js
// Base de conocimiento ligera del asistente: qué hace cada herramienta de
// LumaMap y cómo se usa. Se busca por palabras (sin servidor ni base de datos)
// y solo se envían al modelo los 2-3 artículos que vienen al caso, nunca el
// código de la app.

export const ARTICLES = [
  { id: "primer-mapping", title: "Primer mapping (paso a paso)", tab: "add", lesson: 1,
    keys: "empezar primer mapping superficie pared crear proyectar inicio",
    text: "1) Añadir → elige una forma (rectángulo, círculo…) o una plantilla. 2) Arrastra sus 4 esquinas hasta que coincidan con el objeto real (mira la pared con el proyector encendido). 3) Animaciones o Contenido → elige qué se ve dentro (animación, video, imagen, cámara, texto). 4) Proyectar: abre la salida en el proyector a pantalla completa." },
  { id: "esquinas", title: "Calibrar las esquinas (corner pin)", tab: "shape", lesson: 1,
    keys: "esquinas calibrar corner pin perspectiva ajustar puntos keystone deformar",
    text: "Cada superficie tiene 4 esquinas: arrástralas sobre la imagen proyectada hasta que cuadren con el objeto. La perspectiva se corrige sola (homografía en la GPU). Flechas = mover 1 px, Mayús+flechas = 10 px, Tab = siguiente punto. Con la salida abierta ves el cambio al instante en el proyector." },
  { id: "malla", title: "Malla de deformación (warp)", tab: "shape", lesson: 3,
    keys: "malla warp deformar curva columna irregular bezier mesh",
    text: "Forma → Malla: hasta 10×10 puntos con curvas suaves para columnas, esquinas redondeadas o superficies irregulares. Mueve cualquier punto interior para curvar la imagen." },
  { id: "mascaras", title: "Máscaras", tab: "shape", lesson: 2,
    keys: "mascara mascaras recortar ocultar puerta ventana mueble tapar borde suave",
    text: "Forma → Máscara: dibuja un polígono para esconder partes (puertas, ventanas, muebles). Tiene borde suave e inversión. Haz las máscaras antes de poner contenido definitivo." },
  { id: "bordes", title: "Bordes suaves y varios proyectores (edge blending)", tab: "output", lesson: 5,
    keys: "edge blending bordes suaves solape varios proyectores unir blend",
    text: "Salida → Bordes suaves: oscurece el solape entre dos proyectores para que la unión no se note (izquierda, derecha, arriba, abajo y curva). Usa la resolución suma de ambos (por ejemplo 3840×1080 para dos Full HD)." },
  { id: "salidas", title: "Salidas, pantallas y proyectores", tab: "output", lesson: 5,
    keys: "salida proyector pantalla p1 p2 output monitor proyectar segunda pantalla ventana fullscreen",
    text: "Proyectar abre la salida. En Windows cada pantalla de salida (P1-P4) puede ir a un proyector distinto; cada superficie elige por qué pantalla sale (En vivo). Todas comparten el mismo video decodificado y el mismo reloj." },
  { id: "mosaico", title: "Varias pantallas con un solo HDMI (mosaico, splitter, videowall)", tab: "output",
    keys: "splitter divisor hdmi 1x4 1x2 multipuerto un solo hdmi varias pantallas distintas mosaico videowall video wall controller triplehead2go 2x2 adaptador multipantalla misma imagen igual todas distinto cada pantalla subir video foto animacion p1 p2",
    text: "Un splitter HDMI (1 entrada → 2 o 4 salidas) COPIA la misma imagen en todas: con él no se pueden mostrar proyecciones distintas. Solución: Proyectar → «🧩 Varias pantallas con un solo HDMI (mosaico)» → elige el reparto (2 lado a lado, 2 arriba y abajo, 2×2, 3 o 4 lado a lado). La salida 1 lleva P1…P4 en casillas, en orden de lectura, y un controlador de videowall HDMI (2×2, 1×4…) o un adaptador multipantalla (tipo TripleHead2Go) manda cada casilla a su pantalla. Contenido distinto en cada pantalla: al encender el mosaico cada pantalla recibe su superficie; elige P1, P2… arriba del lienzo (o en Añadir / Contenido) y lo que pongas (video, foto, GIF, animación, texto) sale solo en esa pantalla. Si todo se ve igual en todas, es que la superficie sale por «Todas»: toca «Una superficie por pantalla» en el mosaico. «Identificar pantallas» muestra P1, P2… unos segundos. Pon la composición a la resolución que acepta el aparato (p. ej. 1920×1080 para un 2×2). Brillo, estrobo y ON/OFF por pantalla se respetan; los efectos de color por pantalla no. También va por el HDMI del móvil. Sin aparato: cada salida física del PC (puertos de la gráfica, hub DisplayPort MST, adaptadores USB → HDMI) es una pantalla aparte con «Pantalla 2/3/4»." },
  { id: "resolucion", title: "Resolución de la composición", tab: "output",
    keys: "resolucion 1080p 4k nitidez pixeles tamaño lienzo",
    text: "Usa la resolución nativa del proyector (o la suma de varios). Cambiarla reescala las superficies. Videos mucho más grandes que la salida gastan GPU sin ganar nitidez: optimízalos." },
  { id: "contenido", title: "Contenido: videos, imágenes, animaciones, cámara, texto", tab: "content",
    keys: "video imagen contenido animacion cargar importar texto camara foto media hap mov resolume dxv transparencia alfa",
    text: "Contenido → elige la fuente de cada superficie. Animaciones tiene 184 animaciones en GPU. Los videos se importan desde Añadir o Contenido; en Windows se optimizan solos si hace falta (códec y tamaño). Los .mov HAP (Hap, Hap Alpha, Hap Q, Hap Q Alpha) se importan sin convertir y se reproducen con la tarjeta gráfica, con transparencia; su audio va como pista aparte." },
  { id: "optimizar", title: "Optimizar videos y rendimiento", tab: "perf",
    keys: "lento lag fps rendimiento optimizar fluido tirones baja velocidad cpu gpu memoria",
    text: "Si va lento: 1) usa videos del tamaño de la salida (no 4K para 1080p); 2) Rendimiento → baja solo la vista previa del editor (75 % o 50 %, la salida no cambia); 3) menos efectos pesados (desenfoque, partículas); 4) cierra salidas que no uses. El panel Rendimiento muestra FPS, fotogramas perdidos, CPU, GPU y VRAM." },
  { id: "efectos", title: "Efectos de video", tab: "fx",
    keys: "efecto efectos brillo glow rgb glitch kaleidoscopio espejo blur color neon",
    text: "Efectos: biblioteca con categorías (brillo, color, glitch, espejo, neón, bordes…) en la GPU sobre cualquier contenido. Se combinan; clic derecho en un control → Aprender para moverlo con MIDI." },
  { id: "analogico", title: "Analógico y película (cine, VHS, tubo, datamosh)", tab: "fx",
    keys: "analogico pelicula cine film grano halacion polvo rayones quemadura fuga de luz vhs cinta tracking circuit bending circuito doblado sintonia crt tubo fosforo rejilla arcade lcd led pantalla lente datamosh mosh slit scan slitscan ecos congelar stop motion vintage blanqueo bleach blanco y negro proceso cruzado naranja verde azulado",
    text: "Efectos → «📼 Analógico y película» (y la categoría de la biblioteca con el mismo nombre): · Película: curva de copia de cine con 7 caracteres (natural, cálida, naranja y verde azulado, blanqueo de plata, blanco y negro, proceso cruzado, desvaída), grano, halación (halo rojizo en lo brillante), polvo y rayones, fugas de luz y quemaduras. · Cinta y señal: VHS (color corrido, tracking, cambio de cabezas, dropouts) y «circuito doblado» (pierde la sincronía, bandas en negativo). · Pantalla: subpíxeles de tubo (rejilla, puntos, ranuras de arcade), LCD y pared de LED, y «pantalla fotografiada» (lente y cámara en mano). · Tiempo: datamosh (los bloques siguen el movimiento como un video roto; se limpia solo cada pocos segundos), slit-scan (cada franja es otro instante), ecos de movimiento y congelar fotogramas. Van antes que el resto de efectos y se combinan con todo; funcionan con video, cámara, imagen y animaciones; los de tiempo se notan con movimiento. Todos se pueden mover con MIDI o con la música (Señales)." },
  { id: "escribe-construye", title: "✨ Escribe y se construye (redes de nodos con una frase)", tab: "layers",
    keys: "escribe construye construir escribir frase describir describo sola solo automatica vibe noding prompt generar armar",
    text: "En el editor de nodos: «✨ Escribe y se construye» (botón arriba, Ctrl+Espacio, o escribe en la red vacía) → describe lo que quieres («colores que bailan con la música en caleidoscopio», «mi cámara con estela de neón», «un cubo 3D que gira al golpe») y la red se arma sola, nodo a nodo, y termina en la Salida. Con IA entiende cualquier cosa; sin IA entiende frases sencillas (imágenes, efectos, colores, texto entre comillas, 3D, partículas, estela y lo que se mueve con la música, el golpe, la mano…). «↶ Quitar lo construido» lo deshace todo de una vez; «▶ Proyectar» lo lleva a una superficie." },
  { id: "mcp", title: "🤖 Agentes de IA por MCP (Claude Code, Cursor)", tab: "menu",
    keys: "mcp agente claude code cursor claude desktop conectar ia externa servidor herramientas automatizar",
    text: "☰ → Ayuda y sistema → «🤖 Conectar un agente de IA (MCP)»: copia el comando para Claude Code o la configuración para Cursor / Claude Desktop. Con LumaMap abierto, el agente ve el proyecto, construye redes de nodos con una frase o con su plan, cambia parámetros, pone efectos y animaciones, proyecta y mira el resultado como imagen. Solo desde este mismo equipo y con una clave secreta; todo se puede deshacer." },
  { id: "pistas", title: "Pistas de audio (multipista con ADSR)", tab: "audio",
    keys: "pistas multipista stems bombo kick bajo caja voz hats adsr envolvente ataque decaimiento sostenido relajacion entrada de audio interfaz canal",
    text: "Audio → «Pistas de audio»: carga los stems de tu canción (bombo, bajo, voz…) o usa «＋ Partes de mi música» (filtros de banda sobre la canción) o una entrada de audio (canal de tu interfaz). Cada pista tiene su envolvente ADSR (ataque, decaimiento, sostenido, relajación) que late con sus golpes; «＋ Que mueva…» la conecta a cualquier parámetro. En los nodos: «Pistas de audio» da un canal por pista." },
  { id: "visuales", title: "Mis visuales (presets)", tab: "content",
    keys: "mis visuales presets guardar look favoritos carpetas siguiente anterior miniatura importar exportar",
    text: "Contenido → «🎛 Mis visuales»: «💾 Guardar esta superficie» guarda contenido, efectos y lo que se mueve solo, con miniatura y carpeta. Un toque lo pone en la superficie elegida; ◀ ▶ (o MIDI/teclado: «Mis visuales: siguiente/anterior») los recorre. Se exportan e importan como .json." },
  { id: "grabar-formatos", title: "Grabar y exportar: H.264, H.265, HAP y WAV", tab: "output",
    keys: "grabar grabacion exportar formato mp4 h264 h265 hevc hap mov resolume wav audio aparte pistas",
    text: "Grabar en directo y Exportar el show: formato MP4 H.264 (el que abre todo), MP4 H.265 (la mitad de peso, si el equipo lo codifica) o HAP .mov (solo al exportar: el códec de los programas de VJ como Resolume, muy grande pero se reproduce sin esfuerzo). Con «Audio también aparte (.wav)» guarda además el sonido limpio. Al grabar eliges si suena lo que escucha LumaMap y qué pistas de audio." },
  { id: "vj", title: "En vivo (VJ): A/B, fader, GO", tab: "live", lesson: 6,
    keys: "vj en vivo directo crossfader fader ab go mezcla cambiar transicion",
    text: "En vivo: cada superficie tiene AHORA y SIGUIENTE. Prepara lo siguiente, mézclalo con el fader A⟷B o pulsa GO para fundir. Enter = GO todas. Mezcla automática al ritmo cada 4/8/16 golpes." },
  { id: "escenas", title: "Escenas, cues y transiciones", tab: "scenes", lesson: 10,
    keys: "escena escenas cue cues transicion fundido corte siguiente show orden",
    text: "Escenas: cada escena guarda qué muestra cada superficie. Transiciones: corte, fundido, disolver, cortinillas, iris, destello, glitch. Pueden avanzar solas por tiempo. Cada escena puede llevar un efecto de luces." },
  { id: "show", title: "Show: línea de tiempo, timecode, automatización, modo actuación", tab: "scenes", lesson: 10,
    keys: "show timecode ltc mtc midi clock automatizacion actuacion emergencia cue lista linea tiempo timeline pistas duracion",
    text: "Escenas (es también el Show: las escenas son las cues): GO/BACK/STOP, la línea de tiempo con todo el show (arrastra el borde de una escena para cambiar su duración, toca la regla para saltar, elige las luces de cada escena en su pista, ve la automatización grabada), timecode (interno, MTC, LTC, OSC) que dispara las escenas, grabación de automatizaciones y modo actuación (sin paneles, sin cambios accidentales). EMERGENCIA pone una salida segura al instante." },
  { id: "audio", title: "Audio reactivo", tab: "audio", lesson: 7,
    keys: "audio musica ritmo beat bpm microfono reaccionar graves bass reactivo sonido",
    text: "Audio: activa el micrófono (o la entrada de audio). Graves, medios, agudos, golpe y BPM mueven el brillo, la escala, el color o las luces. Cada superficie tiene «Reaccionar al audio»; también TAP para el tempo." },
  { id: "midi", title: "MIDI: controladores y MIDI LEARN", tab: "control", lesson: 6,
    keys: "midi controlador knob fader pad learn aprender apc launchpad controladora",
    text: "Control: conecta el controlador (se detecta solo). Clic derecho en cualquier control → Aprender → mueve el knob. Soporta 14 bits, encoders, soft takeover, feedback de LED, bancos y modificadores." },
  { id: "osc", title: "OSC y mando remoto", tab: "control",
    keys: "osc touchosc remoto movil tablet mando red pin",
    text: "El mando remoto se abre en el móvil con la dirección y el PIN de Control. OSC por UDP (puerto 9129): /lumamap/param/<id> mueve cualquier parámetro; OSC LEARN asigna direcciones." },
  { id: "dmx-conectar", title: "Luces: conectar Art-Net / sACN", tab: "lights", lesson: 8,
    keys: "dmx artnet art-net sacn luces nodo conectar red ip universo iluminacion",
    text: "Luces → 1 · Conectar: conecta el nodo Art-Net por cable de red y pulsa «Buscar mis luces» → Conectar. Si no aparece, «Enviar a toda la red». Sin equipo, todo se prepara en modo práctica (se ve en el escenario)." },
  { id: "pixelmap", title: "Luces: tiras, matrices, focos (pixel map)", tab: "lights", lesson: 8,
    keys: "pixel map tira led matriz foco par cabeza movil fixture canales",
    text: "Luces → 2 · Mis luces: añade tira LED, matriz, aro, barra, foco PAR o cabeza móvil. Los canales DMX se asignan solos (AUTO SPAN, sin partir píxeles). Arrástralas en el escenario: con «Video de la proyección» toman el color de esa zona." },
  { id: "efectos-luces", title: "Efectos de luces", tab: "lights", lesson: 8,
    keys: "efectos luces persecucion arcoiris estrobo fuego disco chase rainbow strobe luz",
    text: "Luces → 3 · Efectos: 75 efectos (persecuciones, arcoíris, estrobo, fiesta, naturaleza, matriz, música). Colores, velocidad, tamaño y «al ritmo de la música». Las cabezas móviles tienen movimientos (círculo, ocho, barrido…)." },
  { id: "interactivo", title: "Proyección interactiva con cámara", tab: "interactive", lesson: 9,
    keys: "interactivo interactiva camara sensor persona cuerpo silueta tocar pared suelo calibrar alinear",
    text: "Interactivo: 1) elige la cámara (cualquiera) apuntando a la zona proyectada; 2) Alinear automáticamente (el proyector muestra negro y blanco y la cámara encuentra la proyección) o ajusta las 4 esquinas a mano; 3) elige el efecto (silueta, ondas, burbujas, partículas…); 4) reacciones: al entrar alguien, cambiar escena o luces." },
  { id: "tracking", title: "Tracking: zonas y reglas", tab: "tracking", lesson: 9,
    keys: "tracking zona zonas regla reglas mano levantada personas distancia velocidad gesto",
    text: "Tracking (modo profesional): cuerpo y manos de hasta 4 personas con IA en la GPU. Señales (mano levantada, cercanía, velocidad…) mueven parámetros; zonas dibujadas sobre la cámara; reglas «cuando … entonces …»." },
  { id: "3d", title: "Mapping 3D y proyectores virtuales", tab: "3d",
    keys: "3d cubo objeto modelo obj fbx gltf proyector virtual frustum blender vista calibrar calibracion alinear camschnappr throw ratio lente esquinas",
    text: "3D: objetos (cubo, esfera, cilindro…) o modelos importados; cada cara con su contenido. Proyectores virtuales con FOV, resolución y lens shift; «ver desde el proyector» y su salida a P1-P4. Para que caiga exacto sobre el objeto real: 3D → «4 · Alinear con el proyector real» → «🎯 Calibrar por puntos»: toca esquinas del objeto en el 3D y lleva cada cruz a esa esquina en el objeto de verdad (6 puntos, o 4 si conoces la lente) y pulsa Calcular. También: malla del objeto en el proyector real, lente por relación de proyección (throw ratio) y ajuste fino con botones." },
  { id: "guardar", title: "Guardar, copias y recuperación", tab: "menu",
    keys: "guardar proyecto copia backup recuperar autosave abrir exportar perder",
    text: "Se guarda solo (autoguardado) y hay copias de seguridad. Menú → Guardar / Abrir / Exportar. Si la app se cierra de golpe, al abrirla recupera el último estado." },
  { id: "nodos", title: "Red de nodos (como TouchDesigner)", tab: "layers", lesson: 11,
    keys: "nodo nodos red touchdesigner touch designer cadena operador top chop flujo conectar bypass",
    text: "Capas → «🔗 Ver como red de nodos» (o Ctrl+K → nodos): la cadena real de cada superficie, de izquierda a derecha: Fuente (qué se ve) → Señales (lo que se mueve solo) → Efectos (uno por grupo) → Forma → Mezcla → Salida (pantalla P1-P4). Toca un nodo para ir a cambiarlo. En un nodo de efecto, ⏻ lo apaga sin perderlo (bypass) y vuelve igual al encenderlo; ＋ añade un efecto. Con animaciones, cada nodo enseña cómo va quedando la imagen. «🌐 Todo el show» enseña todas las superficies y a qué pantalla va cada una. La lección 11 de la Academia lo enseña paso a paso." },
  { id: "redes-pro", title: "Editor de redes pro: 3D con gizmo, fotogramas clave, subredes y paneles", tab: "layers", lesson: 20,
    keys: "subred subredes base comp fotogramas clave keyframe keyframes curvas animacion linea de tiempo particulas gizmo visor flotante replicador replicator panel de control deslizador boton pad xy grabar video audio de un archivo ventana proyector midi in osc in modelo glb obj",
    text: "En el editor de redes (botón «Nodos»): · Visor flotante (V o clic derecho en un nodo): en un Render 3D eliges un objeto con un clic y lo mueves, giras o escalas con el gizmo (G, R, S); arrastrar gira la cámara de la red y «Vista libre» mira sin cambiar lo que se proyecta. · ◆ al lado de cualquier parámetro lo anima con fotogramas clave: mueve el tiempo (abajo) y cambia el valor; K abre las curvas. · Ctrl+G mete lo elegido en una subred 📦 (doble clic para entrar, U para salir). · Replicador: N copias de un nodo. · Deslizador, Botón y Pad XY hacen tu panel (Red → Panel de control; F11 para actuar). · Partículas, Modelo 3D (archivo .glb/.obj/.fbx), Audio de un archivo, MIDI In / OSC In, Grabar video y Ventana a un proyector. · Ver → «Tiempos en colores» enseña lo que más tarda; si un nodo falla, «🤖 ¿Qué pasa aquí?» lo explica. La lección 20 lo enseña paso a paso." },
  { id: "redes-gpu", title: "Partículas en la GPU, material GLSL y salida por red desde los nodos", tab: "layers", lesson: 20,
    keys: "particulas gpu millon particlesgpu glsl mat material shader vertices deformar ndi spout syphon obs vmix salida por red canal mjpeg stream",
    text: "En el editor de redes: · Partículas → página «GPU» → «⚡ Calcular en la GPU»: hasta 1 048 576 en el PC (65 536 en el móvil) con los mismos controles; las copias de una geometría siguen en el procesador. · MAT «GLSL (tu shader)»: el color en GLSL (vUv, vNormal, vPos, time, u1…u4, tex(vUv) con la textura de un TOP, light(), fresnel(), snoise()) devolviendo un vec4, y en «Deformar» la posición nueva de cada vértice; si no compila, el nodo dice el error y el objeto se ve morado. · TOP «Salida por red»: lo que le entra sale por su canal en http://IP:puerto/stream.mjpg?ch=canal; «📋 Dirección para OBS» la copia (en OBS: Fuente multimedia, sin «Archivo local»). Es de la app de escritorio. En Windows, «🟢 También por Spout» lo manda además por Spout (sender «LumaMap canal»). NDI y Syphon nativos: EN DESARROLLO." },
  { id: "python", title: "Python en LumaMap y la IA que escribe código", tab: "layers", lesson: 20,
    keys: "python script scripts codigo programar programacion escribir codigo script chop script top execute dat consola repl op par absTime lumamap glsl shader ia escribe arreglar error",
    text: "En el editor de redes hay Python propio de LumaMap (un Python 3 sencillo y seguro: sin archivos, sin internet, con límite de tiempo): · Script CHOP: onCook(scriptOp) crea canales (scriptOp.appendChan('x').vals = …) o devuelve un dict. · Script TOP: def draw(c) dibuja con c.clear, c.rect, c.circle, c.line, c.poly, c.text, c.glow. · DAT Execute: onFrameStart(frame), onValueChange(chan, val, prev), onOffToOn(chan) para que pasen cosas (cambiar de escena en cada golpe…). · Desde el código: op('lfo1')['chan1'], op('blur1').par.size = 3, absTime.seconds, y el módulo lumamap (next_scene(), set_param('global/master', 0.5), bpm()). · 🐍 Consola (Alt+T) para probar líneas. · En cualquier código (Python o GLSL): «🤖 Escribir con IA» lo escribe por ti a partir de lo que pides, lo prueba y si falla lo arregla solo; «🛠 Arreglar con IA» corrige el error que marca el nodo. Sin IA salen plantillas que ya funcionan. Ejemplos → «Python: anillos al ritmo»." },
  { id: "estudio-shaders", title: "Estudio de shaders (visuales al ritmo, Shadertoy, IA)", tab: "content",
    keys: "estudio shader shaders glsl shadertoy isf fs visual visuales ritmo pista pistas itrack ibass rack efectos estela resplandor vibe code ia escribe shaderkick",
    text: "☰ → Crear → «🎛 Estudio de shaders» (o Contenido → Abrir el estudio): a la izquierda 25 shaders de fábrica al ritmo, «Mis shaders», ★ favoritos, «📂 Abrir archivo» (.fs/.frag/.glsl) y «📋 Pegar» de Shadertoy o GLSL Sandbox. En el centro se ve en vivo con el sonido (arriba: 30/60 fps, calidad ½ ¾ Alta y el contador de fps y resolución). Pestañas: Controles (los del shader y el rack de efectos: estela, resplandor, separar RGB, caleidoscopio, espejo, píxeles, líneas de TV, viñeta, contraste, girar el color, zoom y flash con el golpe), Código (como Shadertoy: mainImage, iTime, iResolution; sonido iBass, iMid, iHigh, iLevel, iBeat, iPhase y las pistas iTrack1…iTrack8; controles con // @param 0 1 0.5 \"Nombre\", // @color, // @toggle, // @list), ✨ Con IA (escribe, prueba y arregla) y Sonido. «▶ Usar en la superficie» lo deja instalado y proyectándose; sus controles se mueven con MIDI, «〰 Animar al ritmo» o una pista. «⬇ .fs» lo exporta como ISF para Resolume, VDMX o Millumin: allí el sonido sale como deslizadores «Sonido: graves…» que se unen al audio de ese programa. En la app de Windows, el botón «Spout» manda el shader a 1080p (sender «LumaMap Estudio») a OBS, TouchDesigner o Resolume." },
  { id: "senales", title: "Señales: animar al ritmo (como los CHOP)", tab: "audio", lesson: 11,
    keys: "senal senales lfo animar ritmo onda chop automatico mover solo graves golpe ruido azar suavizado monitor",
    text: "Mantén pulsado (o clic derecho) cualquier deslizador → «〰 Animar al ritmo»: onda (seno, triángulo, sierra, cuadrada), golpe, ruido, azar al compás o seguir el sonido (graves, medios, agudos, volumen), con ganancia y «Suavizado (sin saltos)». Audio → «📈 Señales en vivo» las dibuja en directo y permite pausarlas o quitarlas." },
  { id: "mi-panel", title: "Mi panel (mesa de control propia)", tab: "live", lesson: 11,
    keys: "mi panel mesa control controles propios favoritos directo deslizadores botones grande movil",
    text: "En vivo → «🎚 Mi panel» → «＋ Añadir control»: junta los controles que usas en directo, de cualquier superficie (opacidad, efectos, apagón…). «⛶ Grande» lo abre a pantalla completa y también aparece en el mando del móvil." },
  { id: "efectos-camara", title: "Efectos de cámara y filtros para fotos y videos", tab: "content", lesson: 12,
    keys: "efectos camara filtro filtros foto fotos video videos webcam termica vhs oleo comic datamosh time warp",
    text: "Contenido → Cámara → «📷 Efectos de cámara»: todos los efectos de los plugins que procesan la imagen (también en la pestaña Efectos). Con una foto o un video (Contenido → Video o imagen) salen solo los que sirven como «🎨 Filtros»: tu archivo queda igual y el filtro va encima; «Quitar el filtro» lo deja como estaba. Solo cámara: cámara reactiva, Time Warp Scan, ecos de colores y HUD; datamosh va con cámara y videos (necesita movimiento)." },
  { id: "tutorial", title: "Tutorial guiado: activar o desactivar", tab: "menu",
    keys: "tutorial guiado consejos activar desactivar quitar ayuda lecciones academia",
    text: "☰ → Ayuda y sistema → «Tutorial guiado»: encendido, la primera vez que abres algo nuevo (red de nodos, señales, Mi panel, efectos de cámara) sale un consejo con «Hacer la lección». Apagado no sale nada. «Volver a ver los consejos» los enseña otra vez. Las lecciones están en Asistente → Aprender Mapping." },
  { id: "ia-local", title: "IA local gratis (Ollama)", tab: "assistant",
    keys: "ia local ollama qwen modelo gratis offline instalar inteligencia artificial",
    text: "La IA es opcional. Para IA local gratis y sin internet: en Windows, Asistente → «Instalar la IA» instala Ollama (instalador oficial) y descarga la IA para tu equipo, todo solo; si ya tienes Ollama, la IA se descarga sola al abrir LumaMap y, si se corta, continúa donde iba. Sin terminal. Sin IA, el asistente sigue funcionando con reglas y esta guía." },
];

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ\s-]/g, " ");
const STOP = new Set("el la los las un una de del y o a en con por para que como mi tu se es mas muy esto este esta al lo le me quiero hacer puedo".split(" "));
const tokens = (s) => norm(s).split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));

/** Los artículos que mejor responden a la consulta (búsqueda por palabras, con raíces simples). */
export function searchKnowledge(query, k = 3) {
  const q = tokens(query);
  if (!q.length) return [];
  const scored = ARTICLES.map(a => {
    const keys = tokens(a.keys + " " + a.title), body = tokens(a.text);
    let s = 0;
    for (const w of q) {
      const stem = w.slice(0, Math.max(4, w.length - 2));
      if (keys.some(x => x === w)) s += 3; else if (keys.some(x => x.startsWith(stem))) s += 2;
      if (body.some(x => x.startsWith(stem))) s += 0.5;
    }
    return { a, s };
  }).filter(x => x.s >= 2).sort((x, y) => y.s - x.s);
  return scored.slice(0, k).map(x => x.a);
}
export const articleById = (id) => ARTICLES.find(a => a.id === id) || null;
