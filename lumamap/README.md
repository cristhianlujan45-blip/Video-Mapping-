# LumaMap 2 · Video mapping táctil

Proyecta videos, animaciones, textos y dibujos sobre paredes, fachadas, cajas o
escenarios, ajustándolos con el dedo desde el teléfono o la tablet. Funciona
**sin internet** como app de Android (con salida HDMI/USB-C al proyector) o en
cualquier navegador moderno.

## Cómo se usa (4 pasos)

1. **Añadir** → elige una forma (4 esquinas, malla curva, círculo, triángulo,
   estrella…), trázala a mano o usa un conjunto listo (cubo 3D, fachada, escenario).
2. **Ajusta los puntos amarillos** a las esquinas reales de la pared. Activa
   *Proyectar → Guías en el proyector* para ver los contornos en la pared mientras
   los mueves. Al mover un punto, una lupa muestra el detalle bajo el dedo (al
   dibujar no aparece: el trazo es directo) y la cruceta mueve el punto píxel a píxel.
3. **Contenido** → video, imagen, GIF animado, animación generada, color, texto,
   cámara en vivo o dibujo. Luego **Efectos** y **Audio** para darle vida.
4. **Proyectar** → pantalla externa (HDMI/USB-C), ventana de salida o pantalla
   completa en el mismo dispositivo (para modo espejo o Chromecast).

## Controladores (MIDI, mixers, mandos y teclado)

Clic derecho en cualquier control → «Aprender…», o en la mesa de clips «🎹 Asignar»: tocas una casilla, una columna, el fader o el ojo de una capa, el brillo general o el apagón, y pulsas el botón, pad o fader del controlador. Al aprender, un CC se mira un instante para saber qué es: un botón (127/0) queda en «Alternar» o «Disparo», un fader en «Absoluto» y un encoder sin fin en «Relativo». Los botones con CC 32-63 no se confunden con faders de 14 bits, y si Windows renombra el dispositivo al reconectarlo («2- …», «MIDIIN2 (…)») los mapeos siguen valiendo.

## Aspecto de estudio

En el ordenador, LumaMap se ve como una cabina de VJ: tema «Estudio» (grafito y naranja), controles compactos, la mesa de clips abajo con miniaturas 16:9 que se reparten el ancho, un divisor para darle más altura y un monitor de «Salida» con lo que sale por el proyector (se puede ocultar para ahorrar tarjeta gráfica). En Menú → Apariencia se elige otro tema o los controles «Amplios» de antes. Es un diseño propio: no copia iconos, colores ni pantallas de ningún otro programa.

## Arrastrar y soltar

Arrastra fotos y videos desde una carpeta a la ventana: sobre una superficie se ven en ella (varios: el resto queda en su fila de la mesa de clips), en un hueco del escenario se crea una superficie con su forma, y en una casilla de la mesa quedan como clips. También proyectos (.lumamap/.json), canciones (show automático) y shaders .fs. Dentro de la app, la biblioteca, las animaciones y los efectos se arrastran igual al escenario o a una casilla.

## Lo que sale en cada pantalla

Auditado caso por caso (animaciones, efectos, estilos analógicos, fotos, textos, capas y mezclas, grupos, clips de la mesa, Solo, máscaras, 3D, dibujos, shaders ISF, P2 y mosaico): la ventana de cada pantalla dibuja lo mismo que el editor con esa pantalla elegida. El efecto de color por pantalla va dentro del dibujo (vista previa, mosaico, red, Spout y grabaciones), la captura no mezcla pantallas y todas las ventanas comparten el reloj de animación (también con «Velocidad»).

## LumaMap frente a Resolume

Comparado función por función con Resolume Arena 7. Lo que faltaba se ha añadido pensado para que sea fácil (un toque, sin menús escondidos):

| Resolume | LumaMap | Estado |
|---|---|---|
| Cuadrícula de clips (capas × columnas), lanzar clip o columna | **🎛 Mesa de clips** (En vivo): filas = superficies, columnas numeradas; tocar casilla o «▶ columna» | ✅ nuevo |
| Lanzamiento cuantizado al BPM | «Lanzar: al instante / al golpe / al compás» (la casilla parpadea en naranja mientras espera) | ✅ nuevo |
| Autopilot | Autopiloto cada 4–64 golpes, en orden o al azar (salta columnas vacías) | ✅ nuevo |
| Envelopes / LFO en cualquier parámetro | **〰 Animar al ritmo**: clic derecho (o mantener pulsado) en cualquier deslizador → onda, triángulo, sierra, pulso o azar, cada ¼–32 golpes, con rango | ✅ nuevo |
| Transporte de clip: velocidad, dirección, bucle/una vez/ping-pong, in/out, BPM sync | Panel del video: bucle, una vez, reversa, ida y vuelta, entrada/salida y «al tempo: el tramo dura N golpes» | ✅ nuevo |
| Mapeo MIDI/OSC/DMX, Learn | Igual (también teclado, mandos y móvil); columnas de la mesa y autopiloto asignables | ✅ |
| Advanced Output: slices, warping, máscaras, edge blending, varias pantallas | Superficies con esquinas/rejilla, máscaras, bordes suaves, 4 pantallas | ✅ |
| Efectos y fuentes (generadores) | 167 efectos (con 28 de **📼 analógico y película**) + 18 estilos + 92 animaciones + 105 shaders ISF (Caricaturas y Anime, Loops 3D techno, Pro 50, plugins virales, cámara reactiva, nube de puntos…) | ✅ |
| Shaders ISF (los que acepta Wire) | ISF completo: controles, cámara/video, sonido (FFT y onda), varias pasadas con memoria | ✅ |
| Plugins FFGL (.dll de Resolume/Juicebar) | **En la app de Windows**: fuentes y efectos FFGL 2.x y 1.5/1.6 de 64 bits (☰ → Plugins → «Plugins FFGL de Resolume») | ✅ nuevo (Windows) |
| Códec HAP (DXV) | **Reproduce videos HAP .mov** (Hap, Hap Alpha, Hap Q, Hap Q Alpha, Alpha-Only) sin convertir: la tarjeta gráfica descomprime cada fotograma, con transparencia; y los **exporta** (HAP .mov al exportar el show). Hap R solo en tarjetas con BC7. DXV de Resolume: no (es cerrado) | ✅ nuevo |
| Crossfader A/B, transiciones | Mezclador A/B por superficie (fader y GO) + 8 transiciones de escena | ✅ |
| Grabar la salida, BPM, tap tempo, MIDI clock, timecode | Igual, y además **🎬 Exportar el show a video**: todo el show en un MP4 de hasta 4K dibujado fotograma a fotograma (sin saltos aunque el equipo no pueda moverlo en directo), con la canción | ✅ (más que Resolume) |
| Audio-reactivo | Bandas, golpe, FFT para shaders, VJ automático que reconoce las partes del tema | ✅ (más que Resolume) |
| Spout / Syphon / NDI | **Spout nativo en Windows** (proyección, Estudio de shaders y cada nodo «Salida por red», sin comprimir, en la GPU) y «Salida por red» MJPEG por canales; NDI y Syphon nativos: no | ✅ Spout · NDI/Syphon EN DESARROLLO |
| Códec DXV (reversa perfecta) | La reversa va fotograma a fotograma; más fluida con videos cortos o convertidos | parcial |
| Wire (editor de nodos) | No (se usan shaders ISF hechos en Wire/ISF) | no previsto |

**Plugins FFGL de Resolume (.dll)** — solo en la app de Windows. LumaMap busca solo en las carpetas de Resolume (Documentos\Resolume Arena\Extra Effects / Extra Sources) y en las que añadas, prueba cada .dll y te dice cuáles cargan. «Usar en la superficie seleccionada» y en Contenido aparecen sus controles (números, interruptores, listas, texto, disparos); los efectos procesan un video/foto de la biblioteca o la cámara. Cada plugin corre en su propio proceso (`ffglhost.exe`): si uno se cuelga o se cae, LumaMap sigue y lo reinicia. Límites honestos: hasta 960×540 a 30 fps por plugin (la imagen viaja entre procesos), los de 32 bits no cargan (se avisa), los parámetros de audio (FFT) de un plugin: EN DESARROLLO. En Android no es posible (los .dll son programas de Windows); allí funcionan los shaders ISF.


## LumaMap frente a TouchDesigner

TouchDesigner es un entorno de programación visual por nodos (operadores TOP, CHOP, SOP, POP, DAT, COMP)
muy potente pero difícil: casi todo se construye a mano. LumaMap va por los dos caminos: lo habitual ya viene
hecho y se maneja con botones, y para quien quiere programar como en TouchDesigner tiene un **editor de redes
de nodos de verdad** (botón «Nodos» arriba).

### ✨ Escribe y se construye · 🤖 agentes de IA por MCP

- **Escribe y se construye** (en el editor de nodos: botón «✨», **Ctrl+Espacio** o escribiendo en la red
  vacía): describes lo que quieres —«colores que bailan con la música en caleidoscopio», «mi cámara con
  estela de neón», «un cubo 3D que gira al golpe», «texto «HOLA» rojo que late»— y la red se arma sola,
  **nodo a nodo delante de ti**, y termina en la Salida. Con IA (local con Ollama o en la nube) entiende
  cualquier cosa: el modelo propone un plan con los 117 operadores y LumaMap **lo valida entero** antes de
  tocar la red (operadores, rangos, colores, cables sin bucles, expresiones seguras; lo que no existe se
  quita y se dice). Sin IA, un planificador propio entiende frases sencillas en español e inglés (imágenes,
  efectos en el orden en que se dicen, colores, texto entre comillas, 3D, partículas, estela y lo que se
  mueve con la música, el golpe, la mano o el movimiento). «↶ Quitar lo construido» lo deshace de una vez.
- **Agentes de IA por MCP** (☰ → Ayuda y sistema → «🤖 Conectar un agente de IA»): Claude Code, Cursor o
  Claude Desktop manejan LumaMap con 17 herramientas: ver el proyecto, construir redes con una frase o con
  su propio plan, crear y conectar nodos, cambiar parámetros (con expresiones), mover cosas con la música,
  poner efectos y animaciones, cambiar de escena, proyectar y **mirar el resultado como imagen**.
  `claude mcp add lumamap -- node /ruta/a/lumamap/server/mcp.js` (con la app de escritorio no hace falta
  Node: el diálogo da el comando con el propio LumaMap). Solo desde este equipo y con una clave secreta
  (`~/.lumamap/agent.json`); nada de la red ni de una página web puede usarlo. Todo se puede deshacer.

### 🔗 Editor de redes de nodos (como TouchDesigner)

- **Modo fácil (de serie)**: sin jerga ni familias; **«＋ Añadir»** con tarjetas por lo que quieres hacer (1 · Empieza con una imagen, 2 · Cámbiala, 3 · Mézclala, 4 · Que se mueva sola, 5 · 3D, 6 · Mostrar); **todo se conecta solo** (lo nuevo entra en la cadena antes de la Salida; una segunda imagen se suma sola), un **＋ en cada nodo** para el paso siguiente, controles sencillos con **«〰»** para que cualquiera se mueva con la música, el golpe, una onda, al azar, la mano o el movimiento (sin fórmulas), y una red vacía que empieza con un toque («Colores que bailan», «Mi cámara con efecto», «Texto que late»). Tutorial interactivo **«Nodos fáciles»** (capítulo 21, 2 minutos). **«🔧 Modo pro»** = todo lo de abajo, como TouchDesigner.
- **116 operadores en 6 familias** (con su color, como en TouchDesigner):
  - **TOP · imagen (50)**: **Script TOP** (dibuja en Python: rectángulos, círculos, líneas, polígonos, texto y brillo), **salida por red** (cada nodo por su canal MJPEG: `http://IP:puerto/stream.mjpg?ch=canal` en OBS, vMix o TouchDesigner, con «📋 Dirección para OBS»), **grabar video** (Movie File Out: a la resolución y calidad que elijas, a la biblioteca y descargado), entrada de subred, color, degradado, ruido (suave, fractal, celdas), círculo, rectángulo, patrón, texto, video/foto, cámara, **GLSL (tu propio shader)**, efecto de plugin (cualquier shader ISF instalado), **Render 3D**, **Feedback (memoria)**, seleccionar, resolución, nivel, HSV, desenfoque, bordes, transformar, mosaico, espejo, voltear, recortar, caleidoscopio, píxeles, posterizar, umbral, mapa de color, chroma y luma key, separar RGB, desplazar, ondas, túnel polar, resplandor, enfocar, null, salida, mezclar (encima, sumar, multiplicar, trama, diferencia…), fundido, interruptor y máscara.
  - **CHOP · señales (32)**: **Script CHOP** (canales hechos en Python), **animación con fotogramas clave**, **audio de un archivo** (suena y da graves, medios, agudos, golpe, posición y espectro, sincronizado en el editor y en las salidas), **MIDI In y OSC In** (todos los controles como canales), entrada y salida de subred, constante/expresión, LFO (en Hz o al BPM), ruido, patrón, temporizador, audio, espectro, ritmo, ratón/toque, teclado, MIDI/OSC/mando (con «Aprender»), **cuerpo con cámara (IA: manos, cabeza, posición, brazos abiertos, pellizco)**, **movimiento en cámara (sin IA)**, matemáticas (combinar y cambiar rango), suavizar (lag), acumular (speed), envolvente (trigger), lógica, limitar, contador, retraso, seleccionar, juntar, null y **Exportar a LumaMap** (un canal mueve la opacidad o un efecto de una superficie, el brillo de una pantalla o el general).
  - **SOP · geometría (16)**: **modelo 3D de un archivo** (.glb, .gltf, .obj, .fbx, .stl, .ply, centrado y ajustado de tamaño), entrada y salida de subred, caja, esfera, toro, rejilla, tubo, cono, sólidos platónicos, nudo, disco, transformar, **ruido que deforma**, juntar y null.
  - **COMP (10)**: **subred (Base COMP)**, **replicador**, **partículas** (nacen de un punto, caja, esfera, anillo o una geometría; gravedad, viento, remolinos, imán, rozamiento, rebote, explosión con el golpe; puntos que brillan o copias de una geometría; **⚡ en la GPU hasta 1 048 576** —65 536 en el móvil—, calculadas por un shader sin pasar por el procesador), **deslizador, botón y pad XY** (tu panel de control), **ventana a un proyector**, **Geometry COMP con instancias** (cientos de copias colocadas, escaladas, giradas y coloreadas por los canales de un CHOP), cámara (perspectiva u ortográfica, mirar a, girar alrededor) y luces (puntual, sol, foco, ambiente).
  - **MAT · materiales (5)**: **GLSL (tu shader)**: el color en GLSL (vUv, vNormal, vPos, time, u1…u4, la textura de un TOP, light(), fresnel(), snoise()…) y, si quieres, cómo se deforman los vértices; con instancias y su error claro si no compila. Realista (PBR: metal, rugosidad, brillo propio y **cualquier imagen de la red como textura**), plano sin luz, colores por dirección y líneas de neón.
  - **DAT · texto, tablas y código (3)**: texto para el Text TOP, tablas de números para `tab()` y **DAT Execute** (Python que se ejecuta en cada fotograma o cuando cambia un canal).
- **Expresiones en cualquier parámetro (ƒx)**, como las de TouchDesigner: `absTime.seconds`, `lfo1.chan1`, `op('noise1')['tx'][3]`, `op('level1').par.brightness`, `fit()`, `clamp()`, `noise()`, `1 if beat > 0.5 else 0`, `me.digits`, `tab()`… Se analizan con un intérprete propio (no ejecutan código). **🔗 Enlazar** un parámetro a un canal sin escribir (o crear al momento un LFO, los graves, el golpe o **la mano en la cámara**).
- **🐍 Python de LumaMap**: un Python 3 propio, sencillo y seguro (sin archivos, sin red, sin `import` de paquetes, con límite de tiempo para que un bucle infinito no cuelgue el show). **Script CHOP** (`onCook(scriptOp)`: `scriptOp.appendChan('x').vals = …` o devolver un `dict`), **Script TOP** (`def draw(c)`: `c.clear`, `c.rect`, `c.circle`, `c.line`, `c.poly`, `c.text`, `c.glow`) y **DAT Execute** (`onStart`, `onFrameStart(frame)`, `onValueChange(chan, val, prev)`, `onOffToOn`, `onOnToOff`). Desde el código: `op('lfo1')['chan1']`, `op('blur1').par.size = 3`, `op('table1')[0, 1]`, `absTime.seconds`, `me`, `parent()`, `math`, `random`, `colorsys` y el módulo **`lumamap`** (`next_scene()`, `scene('Final')`, `blackout()`, `bpm()`, `set_param('global/master', 0.5)`, `toast()`). **Editor de código** con colores, números de línea, la línea del error marcada, sangría automática, Ctrl+/ y Ctrl+Enter; avisa de los errores de escritura mientras escribes. **Consola (Alt+T)** para probar líneas al momento. Los errores salen en español con la línea y una pista.
- **🤖 La IA escribe el código**: en cualquier código (Python o GLSL de TOP, MAT y vértices) «🤖 Escribir con IA» lo escribe a partir de lo que pides («anillos que laten con los graves», «cambia de escena en cada golpe»), lo **prueba en el nodo y, si falla, lo arregla sola** (hasta dos veces; si no lo consigue deja tu código como estaba). «🛠 Arreglar con IA» corrige el error que marca el nodo. También desde el asistente: «escríbeme un script que…». Sin IA salen plantillas que ya funcionan (túnel, plasma, estrellas, reloj, siguiente escena con el golpe…).
- **Visor flotante 3D con gizmo (V)**: ventanas que se mueven y cambian de tamaño; en un Render 3D eliges un objeto con un clic y lo **mueves, giras o escalas con el gizmo** (G, R, S, como Blender); arrastrar gira la cámara de la red, botón derecho/Mayús la desplaza, la rueda acerca y F encuadra; **«Vista libre»** mira desde donde quieras (rejilla, ejes y la cámara de la red dibujada) sin cambiar lo que se proyecta. También mueve luces y emisores de partículas.
- **Fotogramas clave y línea de tiempo**: abajo, la línea de tiempo de la red (reproducir, pausa, mover, duración, repetir, velocidad; igual en el editor y en las salidas). **◆ en cualquier parámetro** lo anima y desde ahí es autoclave (mover el deslizador pone una clave). **Editor de curvas (K)**: canales, claves que se arrastran, doble clic para poner una, formas suave/curva continua/recta/escalón/acelerar/frenar, zoom.
- **Subredes (Ctrl+G)**: lo elegido entra en una caja 📦 con sus entradas y salida; doble clic o I para entrar, U o la ruta de arriba para subir, Ctrl+Mayús+G para deshacerla. **Replicador**: N copias de un nodo (me.digits en sus expresiones). **Panel de control** (Red → Panel de control y abajo al actuar con F11) con tus deslizadores, botones y pads, aprendibles con MIDI.
- **Profesional**: barra de estado (fps, milisegundos, nodos, resolución, errores), **tiempos en colores** (Ver → lo que más tarda en naranja/rojo) y **«🤖 ¿Qué pasa aquí?»** en un nodo con error (la IA, o la guía sin IA, explica qué falla y cómo arreglarlo).
- **Mover objetos 3D con la cámara**: el CHOP «Cuerpo con cámara» (IA de cuerpo y manos) o «Movimiento en cámara» (sin IA) mueven, giran y escalan objetos 3D, la cámara 3D o cualquier parámetro.
- **Menús**: Archivo (nueva red, **ejemplos**, renombrar, duplicar, guardar/abrir una red en archivo), Editar (deshacer, rehacer, cortar, copiar, pegar, duplicar, borrar, borrar dejando pasar los cables, elegir todo, bypass, ver de fondo, comentario, ordenar), Añadir (por familias), Ver (encuadrar, visores, fondo, rejilla, parámetros, cadena de cada superficie), Red (usar en una superficie, pantalla completa para actuar, resolución, **rendimiento por nodo**) y Ayuda (atajos, expresiones, familias, capítulo del tutorial).
- **Edición**: Tab o clic derecho para crear (buscador sin acentos); con un nodo elegido lo nuevo se conecta detrás; soltar un cable en el vacío crea un nodo ya conectado; cables arrastrando de la salida ● a la entrada ○ (en el móvil: toca la salida y luego el nodo); tirar de un cable lo suelta; caja de selección, mover con el ratón o las flechas (con imán), zoom con la rueda o pellizcando, renombrar (las expresiones que lo nombran se actualizan solas), copiar/pegar conservando los cables, deshacer con Ctrl+Z.
- **Cada nodo con su visor en vivo** (imagen, gráfica de canales o resumen), banderas **⏻ bypass**, **👁 de fondo (display)** y visor, su resolución, **tiempo de cálculo** y errores (el GLSL dice la línea que falla). La imagen elegida se ve **de fondo** detrás de la red; F11 la pone a pantalla completa.
- **Proyectar**: «▶ Usar en superficie» o Contenido → **Red de nodos** (elige red y salida). Los parámetros de los nodos se pueden mover con **MIDI, OSC, el mando o Mi panel** (Aprender). Todo se guarda con el proyecto (y deshacer funciona). Funciona en Windows, Mac, el navegador y la APK (en el teléfono, panel abajo y gestos táctiles).
- **14 ejemplos**: **Python: anillos al ritmo** (Script TOP + DAT Execute), túnel de feedback al ritmo, cubo 3D con textura de la red, **mover un objeto 3D con la mano**, mover con el movimiento (sin IA), **barras 3D del sonido con instancias**, cámara en caleidoscopio con bordes, texto que late, plasma en GLSL, imagen deformada con ruido, **chispas 3D que explotan con el golpe**, **tu modelo 3D con luces**, **título animado con fotogramas clave** y **panel de control para un efecto**. Y dos capítulos del tutorial con Luma (19 · «Redes como TouchDesigner» y 20 · «Redes pro: 3D, animación y subredes»).
- **Lo que TouchDesigner tiene y aquí aún no**: el Python completo de TouchDesigner (LumaMap trae su propio Python 3 seguro, un subconjunto: ver abajo), POPs, salida NDI/Syphon nativa (necesita los kits de cada sistema; mientras tanto, la «Salida por red» manda cada imagen de la red en MJPEG, y en Windows también por Spout) y varios monitores por Window COMP a la vez sin superficies: **EN DESARROLLO**.

| TouchDesigner | En LumaMap | Estado |
|---|---|---|
| Redes de nodos (ver cómo viaja la imagen) | **🔗 Red de nodos**: la cadena real de cada superficie (fuente → señales → efectos → forma → mezcla → salida) con colores por familia; tocar un nodo abre donde se cambia (Capas → «Ver como red de nodos», o Ctrl+K) | ✅ nuevo |
| Bypass de un operador | **⏻** en cada nodo de efecto: lo apaga sin perder sus valores y vuelve igual al encenderlo | ✅ nuevo |
| Visor en cada nodo | Con animaciones, cada nodo de efecto enseña cómo va quedando la imagen hasta ahí | ✅ nuevo |
| Menú de operadores (Tab) | **＋ Añadir efecto** desde la red: efectos rápidos que se suman a lo que ya hay, o «Todos los efectos…» | ✅ nuevo |
| Red completa del proyecto | **🌐 Todo el show**: una fila por superficie (fuente → efectos → forma → pantalla P1-P4); tocar una fila abre su red | ✅ nuevo |
| Tutoriales y ejemplos | **🎓 Tutorial guiado** (☰ → Ayuda y sistema, se activa o desactiva): consejo la primera vez que abres la red de nodos, las señales, Mi panel o los efectos de cámara, con «Hacer la lección». Academia: **lección 11 «Nodos y señales»** y **12 «Efectos de cámara y filtros»**, que avanzan solas con lo que haces. La IA del asistente también las enseña («enséñame los nodos», botón «Aprender nodos») y explica cada parte (funciona sin IA instalada) | ✅ nuevo |
| CHOP: LFO, Audio Analysis, Lag, Noise, Trigger | **〰 Señales** en cualquier deslizador (mantener pulsado o clic derecho): ondas al tempo, ruido suave, golpe que se apaga, azar en cada golpe, seguir graves/medios/agudos/volumen, sensibilidad y **suavizado (lag)** | ✅ nuevo |
| Visor de canales CHOP | **📈 Señales en vivo** (pestaña Audio): gráfica de graves, medios, agudos, golpe y cada señal; pausar o quitar | ✅ nuevo |
| Panel COMP (paneles de control a medida) | **🎚 Mi panel** (En vivo): eliges cualquier control (brillo, opacidad, efectos, GO, apagón, luces…), a tamaño grande y también en el mando del móvil | ✅ nuevo |
| TOP (efectos de imagen en GPU), GLSL TOP | 137 efectos + 18 estilos + 105 shaders ISF (GLSL) con controles; feedback de varias pasadas | ✅ |
| SOP / POP (geometría 3D, instancias) | Espacio 3D con objetos, caras animadas y proyectores virtuales; nube de puntos | ✅ (sin modelado por nodos) |
| Perform mode | Modo actuación (F10) con GO/apagón/emergencia | ✅ |
| MIDI, OSC, DMX/Art-Net/sACN, timecode | Motor de parámetros con MIDI Learn, OSC, DMX/Art-Net/sACN, MTC/LTC, mandos de juego | ✅ |
| Kinect / RealSense / MediaPipe | Tracking de cuerpo y manos con cualquier cámara, cámaras de profundidad, zonas y reglas | ✅ |
| Timeline y cues | Show: cues, timecode y automatización | ✅ |
| Palette (componentes listos) | Biblioteca de animaciones, efectos, plugins, experiencias interactivas y loops | ✅ |
| Expresiones en parámetros | **ƒx** con intérprete propio (no ejecuta código): canales, parámetros de otros nodos, tablas, funciones | ✅ |
| Python / scripts | Python propio de LumaMap (un Python 3 sencillo y seguro: sin archivos, sin internet, con límite de tiempo): Script CHOP, Script TOP (dibujar), DAT Execute (onFrameStart, onValueChange, onOffToOn…), `op()`, `.par`, `absTime`, módulo `lumamap` (escenas, BPM, parámetros), consola (Alt+T) y editor con colores y el error marcado. La IA escribe, prueba y arregla el código (Python y GLSL); sin IA, plantillas. No hay `import` de paquetes de pip ni clases | ✅ (subconjunto) |
| Construir cualquier sistema desde cero con nodos | **🔗 Editor de redes**: 116 operadores (TOP, CHOP, SOP, COMP, MAT, DAT), subredes, replicador, fotogramas clave, visor 3D con gizmo, partículas, paneles propios | ✅ nuevo |
| Animation COMP / editor de curvas | Animación CHOP con fotogramas clave, editor de curvas (K), línea de tiempo de la red y ◆ autoclave en cualquier parámetro | ✅ nuevo |
| Base COMP, Replicator, Panel COMPs | Subredes (Ctrl+G, I, U), replicador y deslizador/botón/pad XY con panel de control | ✅ nuevo |
| Movie File Out, Audio File In, MIDI/OSC In, Window COMP | Grabar video, audio de un archivo, MIDI In/OSC In con todos los controles y ventana a un proyector | ✅ nuevo |
| GLSL MAT, particlesGPU | Material GLSL (color y vértices) y partículas en la GPU (hasta 1 048 576) | ✅ nuevo |
| NDI, Spout, Syphon | **Spout nativo (Windows)** desde la proyección, el Estudio o cualquier nodo («🟢 También por Spout»), y «Salida por red» por canales MJPEG (OBS, vMix, TouchDesigner); NDI/Syphon nativos: EN DESARROLLO | ✅ Spout · ⏳ NDI/Syphon |

## 🎛 Estudio de shaders (visuales al ritmo)

**Crear → 🎛 Estudio de shaders** (o Contenido → «Abrir el estudio», o Ctrl+K «estudio»).
Una pantalla completa para visuales GLSL que se mueven con la música, con todo lo que
trae un plugin tipo ShaderKick y más:

| Función | En LumaMap |
|---|---|
| Biblioteca de shaders | **25 shaders de fábrica** al ritmo (túnel, plasma, espectro, galaxia, láseres, fuego, cubos 3D…), con buscador, categorías, ★ favoritos y «Mis shaders» |
| Reacción al sonido | `iBass`, `iMid`, `iHigh`, `iLevel`, `iBeat`, `iBPM`, `iPhase` y **las 8 pistas** (`iTrack1…iTrack8`, con su ADSR). Cada shader de fábrica tiene «Lo mueve» para elegir graves, golpe… o una pista |
| Controles en el propio código | `uniform float uVel; // @param 0 2 1 "Velocidad"`, `@color #ff3366`, `@toggle`, `@point`, `@list 0 "A,B,C"` → deslizadores, color, interruptor… sin escribir JSON |
| MIDI y automatización | Cada control del shader (y del rack) se aprende con MIDI y se anima con «〰 Animar al ritmo» / LFO, en la superficie |
| Rack de efectos | Estela, resplandor, separar RGB, caleidoscopio, espejo, píxeles, líneas de TV, viñeta, contraste, girar el color, zoom y flash con el golpe. Va **dentro** del shader: sale igual en la superficie, al grabar y por la salida por red |
| Editor de código | Ctrl+Enter aplica; si hay un error se marca **la línea que tú escribiste** y el shader anterior sigue en pantalla |
| Pegar de Shadertoy / GLSL Sandbox / ISF | `mainImage`, `iTime`, `iResolution`, `iMouse` (un punto que mueves), `iChannel0…3` (sonido o cámara/video) en GLSL ES 3.00 |
| ✨ Con IA (opcional) | Pides «túnel de neón que late con el bombo» y la IA escribe el shader, lo compila y lo corrige sola (hasta 2 intentos). Sin IA, elige el shader de la biblioteca más parecido |
| Rendimiento | Vista a 30/60 fps, calidad ½/¾/alta, miniaturas quietas para equipos modestos |
| Guardar y exportar | 💾 lo guarda como plugin (se proyecta en cualquier superficie). ⬇ .fs exporta ISF para Resolume, VDMX, Millumin…: allí el sonido sale como deslizadores «Sonido: graves…» que unes al audio de ese programa |
| Salida Spout (Windows) | Botón «Spout» del Estudio: el shader limpio a 1080p para OBS (plugin Spout2), TouchDesigner, Resolume, MadMapper… La proyección entera: Proyectar → «🟢 Spout» (nombre, 720p–4K, 30–60 fps) |

## 🟢 Salida Spout (Windows)

La imagen **limpia, sin comprimir y sin la interfaz** pasa a otros programas del mismo PC por la
tarjeta gráfica (textura compartida de DirectX 11), con el SDK oficial de
[Spout2](https://github.com/leadedge/Spout2) (BSD-2):

- **Proyectar → 🟢 Spout**: lo que sale por el proyector, con el nombre que elijas, de 720p a 4K y 30 (por defecto), 50 o 60 fps.
- **Estudio de shaders → Spout**: el shader que editas, a 1920×1080 fijos (sender «LumaMap Estudio»).
- **Redes de nodos → «Salida por red» → 🟢 También por Spout**: cada nodo es un sender («LumaMap canal»).

Lo reciben OBS (plugin «Spout2 Plugin for OBS» → Spout2 Capture), TouchDesigner (Syphon Spout In
TOP), Resolume, MadMapper, Millumin, Unity, Unreal… Cada sender es un proceso aparte
(`spoutsend.exe`): si falla, LumaMap sigue; si el que recibe va lento, se salta el fotograma en vez
de acumular retraso. Los píxeles se leen sin parar la GPU (PBO + fence de WebGL2). La CI de
Windows prueba el `spoutsend.exe` real: un sender y un receptor de DirectX 11 comparando píxeles.
En Mac (Syphon) y Android no hay Spout: la app lo dice y ofrece la «Salida por red» (MJPEG).

## Modo simple y modo profesional

Por defecto LumaMap se usa como siempre (modo simple). En **☰ → Modo
profesional** aparecen pestañas nuevas sin cambiar nada de lo anterior:

| Pestaña | Para qué |
|---|---|
| **Show** | Cues (escenas) con 8 transiciones (corte, fundido, disolver, cortinillas, iris, destello, glitch), GO/BACK/STOP, timecode (interno, MIDI Time Code, LTC por audio, OSC) que dispara las cues, automatización (grabar movimientos de MIDI/OSC/DMX/audio y repetirlos), **modo actuación** y **EMERGENCIA**. **🎬 Exportar el show a video** (botón en la línea de tiempo): 720p, 1080p, 2K o **4K**, a 24/25/30/60 fps; no graba la pantalla, dibuja cada fotograma en su instante exacto (escenas y transiciones, automatización, «animar al ritmo», videos en su posición con su transporte) y lo guarda en **MP4 H.264 + AAC** (o VP9 + Opus si el equipo no codifica H.264). Con una canción cargada, suena en el video y lo que reacciona al ritmo reacciona igual (el análisis del sonido se hace sobre la canción, no con el micrófono). En el PC se va escribiendo en el archivo elegido (shows largos en 4K sin llenar la memoria); en el móvil, hasta 1080p. Las cámaras en vivo salen con lo que vean mientras se exporta. |
| **3D** (también en modo simple) | **📷 Objeto real con la cámara (automático):** pones el objeto de verdad (una caja, un cartel, la pared…) y una cámara o el móvil a un lado del proyector; LumaMap proyecta franjas (luz estructurada), **reconoce qué es** (caja con 2 o 3 caras a la vista, superficie plana, pared u objeto irregular) buscando sus caras planas, y si es una caja **la crea en el 3D con sus medidas** (calculadas, o las tuyas si las escribes) y **coloca el proyector virtual donde está el real** con la malla encima para comprobarlo; si es plano, crea superficies ya alineadas encima. Escanear la forma de objetos curvos o irregulares: **EN DESARROLLO**. **Fácil:** 1 · objeto (cubo, esfera, pirámide… o tu modelo), 2 · clic en una cara → su animación (o «una distinta en cada cara»), 3 · proyectores colocados solos alrededor: 1, 2 (esquina), 3, 4 (360°) o **holograma de pirámide** (4 vistas en cruz), **4 · alinear con el proyector real**: **🎯 calibrar por puntos (como CamSchnappr de TouchDesigner)** — tocas esquinas del objeto en el 3D, llevas cada cruz (que se ve en el proyector real) a esa esquina del objeto de verdad arrastrando o con las flechas, y LumaMap calcula dónde está el proyector, hacia dónde mira, su lente y su lens shift (6 puntos, o 4 si conoces la lente), con el error en píxeles de cada punto y deshacer; **📷 con la cámara (luz estructurada)**: con una cámara (o el móvil como cámara) que vea el objeto, LumaMap proyecta franjas en código Gray (unos 20 s), sabe qué píxel del proyector ilumina cada punto de la foto y, al tocar una esquina en la foto, la cruz va sola a su sitio (sin mover nada a ojo; lo que la cámara no ve iluminado sale oscuro); que la cámara encuentre sola las esquinas y escanear la forma del objeto en 3D: **EN DESARROLLO**; **malla del objeto en el proyector real** para ver si cuadra; **lente por relación de proyección** («throw ratio» de la ficha: 0.5 corto alcance, 1.5 estándar…); **ajuste fino** con botones (mover, acercar, girar, inclinar, rodar, zoom, lens shift) en pasos fino/normal/grueso. Navegación como Blender: arrastrar = girar alrededor, clic derecho = desplazar, rueda / dos dedos = acercar, y botones en pantalla (girar, acercar, frente, lado, arriba). Avanzado: Espacio 3D real: cubos, planos, esferas, cilindros, conos, pirámides, prismas y modelos importados (OBJ, FBX, GLTF/GLB, STL, PLY); proyectores virtuales con FOV, resolución, lens shift y frustum; gizmos, rejilla, snap (rejilla, vértice, arista, cara), unidades, navegación tipo Blender y 8 modos de vista. Cada cara tiene su propio contenido y cada proyector sale por P1-P4. |
| **Control** | MIDI profesional: detección y conexión en caliente, MIDI LEARN (clic derecho en cualquier control → *Aprender*), 14 bits, encoders relativos, soft takeover, feedback (LED, motores), bancos, modificadores SHIFT/ALT/CTRL, macros, MIDI Clock/MTC, monitor y diagnóstico. También teclas, OSC y audio. |
| **Luces** (también en modo simple) | Vista fácil: **1 · Conectar** (buscar el nodo Art-Net y conectar con un toque, o enviar a toda la red; sin equipo, modo práctica en pantalla) → **2 · Mis luces**: **«Detectar mis luces automáticamente»** (las luces con RDM dicen solas qué son —tipo, fabricante, modelo, canales y dirección— a través del nodo Art-Net; las interfaces USB-DMX tipo Enttec DMX USB Pro se detectan al enchufarlas; los láseres Ether Dream se ven en la red) o, para luces sin RDM, un toque en su tipo (tira LED, matriz, aro, barra, PAR, cabeza móvil, wash, beam, láser DMX, estrobo, humo, UV, blinder…) o «No sé qué luz es» (prueba guiada canal a canal) → **3 · Efectos**: **75 efectos de luz** en 9 categorías (persecuciones, arcoíris, estrobo, fiesta, naturaleza, especiales, matriz LED, música) con vista previa animada, dos colores, velocidad, tamaño y «al ritmo de la música»; movimientos para cabezas móviles (círculo, ocho, barrido, abanico, al azar, al tempo) → **PLAY**. En modo profesional: pixel mapping completo, video → luces en la GPU, fixtures, universos, snapshots, monitor, diagnóstico y entrada DMX. |
| **Interactivo** (también en modo simple) | Proyecciones que reaccionan a la gente con **cualquier cámara o sensor** (web, USB, capturadora HDMI, móvil, cámara infrarroja, **sensor de profundidad 3D**). Cada cámara se reconoce por su nombre al enchufarla (sensor 3D, infrarroja, escáner 3D, capturadora, móvil/OBS) y con un sensor de profundidad o infrarrojo se activa solo el **modo sensor**: aprende la zona vacía y ve a la gente aunque esté quieta o a oscuras, sin que le afecte la luz del proyector. Escáner 3D: se indica cómo exportar el escaneo (OBJ/GLB/PLY) para mapear encima en la pestaña 3D; escanear desde LumaMap está **EN DESARROLLO**. **Alineación cámara ↔ proyección**: automática (el proyector muestra negro y blanco y la cámara encuentra la zona proyectada) o con 4 esquinas a mano, para que el efecto salga justo donde está la persona. 24 efectos: silueta, contorno neón, estela, sombra, **ondas al pisar, pintar con el cuerpo, burbujas que explotan, partículas que se apartan, huellas de luz, chispas al tocar, baldosas de discoteca, silueta de píxeles, luciérnagas que te siguen, lluvia que te esquiva, fuegos artificiales, estela de estrellas, rayos láser a las personas, revelar una imagen**, partículas y fuego de manos y pies, humo, esqueleto, líneas entre personas, geometría. **🫧 Burbujas de jabón interactivas** (el proyector las muestra, una cámara aparte ve a la gente y, al tocarlas, revientan en gotas con «pop» y contador; guía con dibujo «¿Cómo funciona?» y botón «Montar burbujas interactivas»). **⭐ 18 experiencias listas** (lago mágico, estanque koi, pista de baile, fuegos al saltar, pinta con tu cuerpo, polvo de estrellas, niebla mágica, bosque de otoño, fútbol gigante, revienta burbujas, playa, nieve, láser, sombra de neón, «al entrar alguien empieza tu video», «levanta la mano: siguiente video», bienvenida que enciende la Pantalla 2) que montan efecto + reacciones + luces con un toque; **efectos profesionales en la GPU** (agua real con ondas que rebotan, fluido de colores, humo, arena y nieve con huellas, niebla que se aparta, hojas, pétalos, pelota con física, polvo de estrellas); grabar video o foto de la experiencia. Silueta de **cuerpo entero** (hasta 4 personas a varios metros) con corrección de luz para salas oscuras y paso automático a la CPU si la tarjeta no deja leer la silueta. Reacciones con un toque (al entrar alguien → escena siguiente o luces «Fuego»…). **📱 El móvil como cámara**: escaneas un código QR y el móvil (Android o iPhone) manda su cámara al programa por la red local, **por Wi-Fi o por cable USB** («anclaje de red»), con WebRTC directo y https propio; aparece como una cámara más y se usa sola para lo interactivo (se reconecta sola). **Android por cable USB sin tocar nada (Windows)**: al enchufarlo, LumaMap lo reconoce por su número USB (Xiaomi/Redmi, Samsung, Motorola…), trae solo la herramienta oficial de Google (adb, comprobando la huella SHA-1 que publica Google), abre la página de cámara en el móvil por el propio cable (`adb reverse`, sin Wi-Fi) y la usa para lo interactivo, con avisos en cada paso; solo hace falta activar una vez la «Depuración USB» (pasos con los nombres de HyperOS/MIUI). Si por Wi-Fi WebRTC no conecta (redes que aíslan aparatos), la imagen pasa sola por el WebSocket del programa. Cualquier cámara o sensor que se enchufe avisa con «Usar para lo interactivo». Android 14+ también sirve como webcam USB normal. Un móvil normal no mide distancias: la IA de silueta y el modo sensor hacen ese trabajo; usar el LiDAR/ToF del móvil está **EN DESARROLLO**. |
| **✨ Estilos** (Efectos, también en modo simple) | 18 estilos de imagen tipo Ladybug sobre cualquier contenido (video, cámara, animación o interactivo): ASCII a color y blanco, Retro Matrix, campo de números, texto dither, código de píxeles, semitonos dorados, RISO, píldoras con texto, rejilla de glifos, dither 1 bit y con brillo, píxel dither, Game Boy, térmica, térmica rosa, trazo neón y polvo de estrellas; tamaño, brillo y color. Calculados en la GPU. **Resolución del estilo Normal / HD ×2 / 4K ×4** (letras, puntos y píxeles más finos para salidas 4K). **↔ Comparar antes / después**: una línea en la vista divide la superficie en original y con efectos (solo en el editor, nunca en la proyección). |
| **⏱ Pantallas por tiempos** (En vivo) | Encender y apagar pantallas (P1-P4) y superficies a tiempos: plantillas de un toque (todas a la vez/sincronizadas, una tras otra, alternar, persecución) o pasos a mano («a los 0:05 → Pantalla 2 ON»), en bucle, al abrir el proyecto o a una hora del día. También desde reglas interactivas y la IA. |
| **Tracking** | Cuerpo (33 puntos) y manos de hasta 4 personas con IA en la GPU (MediaPipe, en un hilo aparte) desde cualquier cámara; zonas interactivas dibujadas sobre la imagen; señales (mano levantada, cercanía, velocidad, brazos abiertos…) que mueven parámetros, y reglas «cuando … entonces …». Esqueleto 3D desde sensores de profundidad y cámaras IP/NDI: **EN DESARROLLO** (se muestran desactivados; los sensores de profundidad ya funcionan en «Interactivo»). |
| **🎓 Tutorial interactivo con Luma** | Una guía con IA («Luma») enseña **toda la herramienta** en 19 capítulos de actividades cortas (conocer la app, superficies, contenido y efectos, máscaras, malla, escenas y línea de tiempo, exportar video, mesa de clips y VJ, audio, luces, interactivo, nodos, 3D sobre objetos, varios proyectores y la IA). Cada paso es una actividad de verdad: Luma **resalta el botón**, comprueba que lo hiciste y pasa sola. **◀ Atrás, ⟲ Repetir, Saltar, «Hazlo por mí»**, **🙈 Ocultar** (queda una burbuja «🤖 Luma» para volver), **📚 Capítulos** (cualquiera, cuando quieras) y «Continuar» donde lo dejaste. **«🤖 Explícamelo» y «💬 Pregúntale»**: responde la IA local (Ollama) si está instalada y dice quién respondió; sin IA responde con la guía de LumaMap. Lectura en voz alta opcional. Desde la bienvenida («🎓 Aprender con Luma»), ☰, Novedades, la paleta de comandos o el Asistente. |
| **🧠 AI Mapping Assistant** (también en modo simple) | Botón permanente **«¿Qué hago ahora?»** (recomienda solo el siguiente paso y «Hacerlo conmigo»). Panel con «¿Qué quieres hacer?»: Crear Mapping, Configurar Proyector, **Analizar Superficie (Auto Map)**, **Detectar Problemas** (salud del proyecto 0-100 por área con arreglos), **Academia** (19 capítulos paso a paso que esperan tu acción, con nodos y señales como TouchDesigner y efectos de cámara), Optimizar, **Show Director** (plan INTRO/BUILD/DROP/BREAK/CLIMAX/OUTRO aplicable como escenas con luces) y preguntas en lenguaje natural. La IA **solo propone** acciones de una lista blanca validada: tú pulsas Aplicar o Cancelar. **IA local gratis con Ollama + Qwen3** (detecta tu hardware y recomienda 4B / 8B / 14B; en Windows todo es automático: si no tienes Ollama, «⬇ Instalar la IA» lo instala con el instalador oficial —firma digital comprobada— y en silencio; si está cerrado lo abre; la IA para tu equipo se descarga sola en segundo plano con velocidad y tiempo restante, y si la descarga se para, continúa sola donde iba —reiniciando Ollama si hace falta—; sin terminal), IA remota opcional (Claude, desactivada por defecto) y **todo funciona sin IA**. **🎵 Show con mi canción**: eliges un mp3/wav, la IA detecta el tempo y las partes (intro, subida, drop, pausa, clímax, final), crea las escenas con su duración real, animaciones según la energía, luces y reacción al ritmo, y lo reproduce sincronizado. Entiende frases de todos los días: «sube el brillo», «pausa», «estilo ASCII», «escribe Feliz cumpleaños», «luces rojas», «busca un gif de confeti», «asigna el botón A del mando al apagón», «haz un holograma con 2 proyectores», «apaga la pantalla 2», «pon un lago interactivo». Las órdenes claras se resuelven al instante sin esperar al modelo, y si el modelo no aporta nada responde con ejemplos (nunca «no sé»). Privacidad configurable. |
| **🧊 Crear objeto 3D** (Añadir, Contenido, 3D, ☰ o pidiéndoselo a la IA: «hazme un carro») | Escribes qué quieres y LumaMap lo crea en 3D. **Sin internet:** biblioteca propia de objetos paramétricos (carro deportivo/sedán/camioneta, casa, árbol, cohete, avión, robot, corazón, estrella, planeta, diamante, trofeo, regalo y texto 3D) con estilos y colores. **Con la IA local o Claude:** cualquier objeto («un dragón»), que la IA describe como piezas (JSON validado, nunca código). Vista previa girando; acabado realista (pintura con barniz, metal, cristal, luces), neón u holograma azul; vista frente, 3/4, lado o arriba. Un toque: **proyectar** en una superficie (girando), **holograma** (en la pirámide cada cara lo ve desde su lado), **al espacio 3D** para mapearlo con 1-4 proyectores, o **descargar .OBJ** (Blender y otros). |
| **🎤 Holograma** (☰, Añadir → Conjuntos, plantilla de inicio, 3D o pidiéndoselo a la IA) | Asistente de 4 preguntas con dibujo del montaje: **escenario como Tupac** (técnica «fantasma de Pepper»: lámina transparente a 45° que refleja la proyección), **tela holográfica (tul)** o **pirámide**. Qué aparece: tu video (con el fondo quitado por **IA fotograma a fotograma**, o fondo verde / negro), la **cámara en vivo** sin fondo, una animación o un texto. **1 a 4 proyectores**: la imagen se reparte sola entre P1-P4 y donde se solapan se funde con bordes suaves. Hace solo: fondo negro puro (invisible en la lámina), más brillo y contraste, aspecto holograma opcional (azul con líneas). Luego dice cómo colocarlo paso a paso, y si se ve al revés: «↕ Girar», «↔ Espejo» y «Probar orientación» (flecha y letra R). |
| **🎮 Mandos, teclado y MIDI** (En vivo) | Mandos de **Xbox, PlayStation**, Switch o genéricos (USB o Bluetooth), el teclado y controladores MIDI a la vez: **cada dispositivo tiene sus propias asignaciones** (el botón A del Mando 1 y el del Mando 2 pueden hacer cosas distintas). «Qué quieres que haga» → «Asignar un botón» → pulsas el botón. Mapa listo para mando (A = GO, B = anterior, X = play, Y = apagón, LB/RB = escenas, RT = bajar brillo). Sticks y gatillos analógicos con zona muerta. Con varios teclados, el sistema los ve como uno solo. |
| **🔍 GIF animados** (botón «GIF» arriba, ☰ → Crear, Siguiente) | Ventana que **busca sola mientras escribes**, en **GIPHY** (integrado: la clave de LumaMap viene dentro, sin cuentas; entiende el español y sin escribir nada enseña lo más visto), **stickers de GIPHY con fondo transparente** (ideales como capa encima) y **Openverse y Wikimedia Commons** (licencias libres, con autor y licencia; ahí el español se traduce solo), todo a la vez. De GIPHY se baja la mejor calidad que quepa (el original en WebP, con el GIF de reserva). «Powered by GIPHY». En «Más opciones» se puede usar una clave propia de GIPHY o pegar un enlace. Ideas de un toque, resultados al instante al reabrir, descarga adelantada al pasar el ratón y más resultados al bajar. Un toque y entra **en vivo con fundido**, como **capa encima**, como siguiente o a la biblioteca. Sin internet lo dice claramente. |
| **🎞 Archivos pesados** (☰ → Crear → Biblioteca, Contenido) | **Windows:** cualquier video (4K, ProRes, HEVC, MOV, AVI, MKV, bitrate alto…) o imagen en otro formato (TIFF, Photoshop, HEIC, EXR, TGA…) entra **al momento** en la biblioteca con «Convirtiendo… %» y se convierte **en segundo plano**, uno tras otro (ffmpeg con la tarjeta gráfica si la hay) mientras sigues trabajando; al terminar queda listo y, si una superficie ya lo usaba, aparece solo. Si cierras la app a medias, sigue al volver a abrir el proyecto. Lo que ya es ligero entra al instante sin tocarlo. |
| **🧩 Plugins** (☰ → Crear → Plugins) | Paquetes que añaden **efectos, animaciones y shaders**. Incluidos: «Fiesta y neón», «Fechas especiales» (Navidad, Halloween, San Valentín, Año Nuevo, fiestas patrias), **«Shaders ISF»** (túnel de luces, pétalos, rejilla que respira, cáusticas) y **«Cámara reactiva al audio»** (como los montajes de TouchDesigner para conciertos: la cámara en vivo **explota hacia fuera con los graves** con rayos y estelas, se vuelve **miles de puntos** que saltan en 3D, **relieve de líneas** o **contornos de neón con rastro**; graves = explosión/profundidad, medios = turbulencia, agudos = brillo de bordes). Los shaders se dibujan **hasta 4K** (Proyector → Calidad → «Resolución de los plugins»: Auto = 4K en el PC y 1080p en el móvil, o 720p/1080p/2K/4K; nunca más que la composición). **Biblioteca viral** (22 shaders originales inspirados en los efectos más compartidos en TikTok/Instagram y en los packs de Resolume): **«Virales con cámara»** (**Ventanas de Windows 98** tipo Paint con tu cámara dentro que se abren y saltan con el ritmo, datamosh, pixel sort, **Time Warp Scan**, ecos de colores, cortes desplazados, pared de video, espejo infinito, caleidoscopio, glitch de bloques, puzzle deslizante, HUD de glifos, pop art), **«Analógico»** (televisor CRT, VHS, película de 16 mm y Betacam de los 90, con perillas de curvatura, líneas, rejilla RGB, resplandor, color corrido, ruido, temblor, tracking, viñeta y temperatura) y **«Nube de puntos 3D (LiDAR)»** (la cámara o un video convertidos en miles de puntos en 3D que giran, como un escaneo LiDAR/Kinect, con falso color por profundidad, colores reales, un color o térmico; graves = profundidad, medios = ondas, agudos = dispersión; la profundidad sale del brillo o, con una cámara de profundidad, es la real; profundidad por IA desde una cámara normal: **EN DESARROLLO**) y **«Club y festival»** (espectro de neón, montañas de sonido tipo Joy Division, anillo de onda, esfera de puntos y láseres al ritmo). **«Pro 50»** (50 shaders originales más, cada uno con sus controles y 6 paletas de color): **generativos** (túnel infinito, fractal caleidoscópico, aurora boreal, mármol líquido, cristales de Voronoi, hiperespacio, flor de la vida, laberinto Truchet, galaxia espiral, muro de fuego, bola de plasma, lámpara de lava), **mapping de fachadas** (barrido de luz sobre ladrillo, ventanas que se encienden, muro que se construye, grietas con lava, rejilla de neón, agua que sube, haces de escenario, escaneo láser, cubos isométricos, tablero de paletas), **cámara artística** (térmica, visión nocturna, bordes de neón, semitono CMYK, óleo, lápiz, cómic, mosaico de hexágonos, pantalla LED, gotas de agua, vidrio roto, duotono), **club** (espectro circular, túnel de graves, osciloscopio, ciudad ecualizador, estallido de partículas, polígonos al ritmo, estrobo geométrico suave, cuadrícula que respira) y **retro** (synthwave, lluvia digital, barras de cobre, rotozoom, torsión, estrellas de 8 bits, terminal antigua, tuberías 3D del salvapantallas). **«Loops 3D techno»** (12 escenas 3D en tiempo real con aspecto de render de Cinema 4D/Octane, como los packs de loops de techno: metal oscuro, cromo, suelo mojado que refleja, niebla y neones que brillan en el aire y suben con los graves; **se repiten sin corte**, con la duración del bucle ajustable de 2 a 32 s, y se pueden grabar como video con Grabar · Ctrl+R): monolito, giroscopio, túnel de marcos, cromo líquido, reactor, ciudad de columnas, cubo fractal, cristales y obelisco, catedral de láseres, toro retorcido, portal y montañas de neón. **«Caricaturas sci-fi»** y **«Anime»** (12 loops dibujados por código con contorno de tinta y colores planos, como la animación de verdad: nítidos en Full HD y 4K porque no son imágenes, y sin personajes con derechos de autor; tus propios personajes van en una capa encima como PNG con fondo transparente): portal verde, platillo volante, planeta alienígena, tele interdimensional, baba alienígena, espacio de caricatura, líneas de velocidad de manga, sakura, cielo anime, ciudad de neón con lluvia, rayo de energía y aura de poder (con hueco para tu personaje). **📷 Efectos de cámara y 🎨 filtros**: los 34 shaders que procesan una imagen (cámara reactiva, virales con cámara, analógico, nube de puntos y cámara artística) no se mezclan con las animaciones: están en **Contenido → Cámara → «📷 Efectos de cámara»** (y en Efectos). Los que también sirven como filtro salen en **Contenido → Video o imagen → «🎨 Filtros para esta foto / este video»**: tu archivo sigue siendo el mismo y el filtro va encima, con «Quitar el filtro» para volver a él. Solo cámara (necesitan a alguien delante): las 4 de cámara reactiva, Time Warp Scan, ecos de colores y HUD de glifos; datamosh va con cámara y videos (necesita movimiento); los demás, con cámara, videos y fotos. Instala más: un archivo **.json** de plugin (solo datos, validados: nunca ejecuta programas) o un **shader ISF .fs** (el formato de Resolume/VDMX/Millumin) con sus controles (número, interruptor, lista, color, punto), **imagen de entrada** (la cámara o un video de la biblioteca), **sonido** (espectro y onda) y **varias pasadas con memoria** (estelas, feedback). ISF con imágenes importadas: **EN DESARROLLO** (se avisa al instalarlo). Encender/apagar y quitar. |
| **🤖 VJ automático** (En vivo, o al asistente: «sé el VJ, estilo techno») | Mezcla solo como un VJ profesional: escucha la música (o sigue el tempo si no hay micrófono), reconoce **calma, subida, DROP, arriba y pausa**, cambia de clip al final de cada **frase** (8-64 golpes según el estilo) con la transición que toca (fundidos largos en la calma, **corte con destello** en el drop), elige clips por **energía** sin repetir y mueve los **efectos al ritmo** (zoom con el bombo, estrobo/RGB/glitch en el drop, caleidoscopio que crece en la subida, color que gira en la calma, oscuro y lento en la pausa) con una **paleta por sección**. 7 estilos (techno, festival EDM, house, chill, rock, latina, elegante), intensidad y «cada pantalla distinta». **Mi set**: eliges animaciones, shaders (también los de cámara reactiva) y tus videos, cada uno con su energía (suave/media/fuerte), o **«Crear el set con una frase»** («techno oscuro rojo con láseres») con la IA (solo datos validados) o sin IA. No toca las superficies de cámara, interactivo, texto o dibujo, no llena el deshacer y al parar devuelve los efectos de cada pantalla. |
| **Rendimiento** | Editor a **60 fps** (o 30, o los de la pantalla) aunque el monitor sea de 144 Hz: más ligero; la salida al proyector no cambia. FPS, tiempo de fotograma, fotogramas perdidos, CPU, RAM, GPU y VRAM reales (Windows), videos decodificados y perdidos; calidad de la vista previa independiente de la salida. |

Todo lo que se puede mover (brillo, opacidad, efectos, crossfader, luces, 3D…) pasa
por un **motor de parámetros** único: MIDI, OSC, DMX, teclado, audio, tracking,
timeline y mando remoto pueden controlar el mismo parámetro a la vez (sustituir,
sumar, multiplicar, máximo, mínimo).

**Lo que no se simula:** si algo no está conectado, se dice. El panel Luces muestra
«✗ Nodo» si ningún nodo responde; el MIDI solo lista dispositivos reales; el uso de
GPU muestra «no disponible» si Windows no lo expone.

## Funciones

**Mapeo**
- Corner pin con perspectiva exacta (homografía en GPU, sin aproximaciones).
- Malla de deformación de hasta 10×10 puntos con curvas suaves (Catmull-Rom) para
  columnas, esquinas redondeadas y superficies irregulares.
- Formas libres: círculo, triángulo, hexágono, estrella, rombo, trazar a mano o
  punto a punto.
- **Esquinas unidas**: al mover una esquina que coincide con la de otra superficie
  (caras de un cubo, ventanas contiguas) se mueven juntas.
- Máscaras poligonales con borde suave e inversión, para esquivar puertas, ventanas
  o muebles.
- Gestos: un dedo mueve; dos dedos sobre la forma escalan y giran; dos dedos fuera
  hacen zoom en la vista; doble toque en vacío encaja la vista. Lupa de precisión,
  cruceta con modo fino (¼ px), espejo, volteo, giro de 90°, enderezar, pantalla
  entera, duplicar, bloquear, ocultar y ordenar capas.
- Detección de superficies en una foto (experimental) y foto o cámara de
  referencia en el editor para trazar las formas.

**Contenido**
- Pestaña **Animaciones** con **184 animaciones** catalogadas (Virales 🔥, Nuevas ✨,
  Abstracto, Geométrico, Naturaleza, Espacio, Neón y retro, Luces y show, Fiesta,
  Música ♪, Calibración) con buscador y miniaturas, sobre 92 animaciones base en GPU:
  hipnosis, hiperespacio, agujero negro, portal, lámpara de lava, metal líquido,
  fractal, logo DVD rebotando, zoom infinito, carretera arcoíris, show de láseres,
  visualizador circular… Sin superficie seleccionada, tocar una animación la pone
  a pantalla completa.
- **Girar**: asa circular encima de la superficie para girarla a cualquier ángulo
  (se engancha a 0°, 45°, 90°…), botones ±1°/±15°/±90° y atajos Q / E; la imagen
  se gira aparte dentro de la superficie (deslizador y ⟲/⟳ 90°).
- **Mezcla en vivo (pestaña En vivo)**: cada superficie o pantalla tiene AHORA y
  SIGUIENTE; eliges lo siguiente (animación, video, cámara o cuerpo), lo mezclas
  con el fader A⟷B o pulsas GO para fundir (corte, ½ s … 8 s). GO todas, todas al
  azar y mezcla automática al ritmo cada 4/8/16/32 golpes. Atajos: Enter = GO
  todas, Shift+Enter = todas al azar, Z = siguiente al azar, X = GO.
- **Inicio y Nuevo proyecto**: al abrir LumaMap (y en ☰ → «Nuevo proyecto») escribes el **nombre
  del proyecto** («Mi proyecto 1», «Mi proyecto 2»… si no pones otro) y eliges con qué empezar,
  por categorías: **Empezar rápido** (Pantalla, Animación con forma, Dibujar en la pared, Vacío),
  **Objetos y edificios** (Cubo 3D, Fachada, Escenario) y **Especiales** (Varias pantallas,
  Holograma). Abajo, los proyectos guardados para seguir con uno. El anterior se guarda solo.
  El nombre sale arriba a la izquierda; tócalo para cambiarlo. El menú ☰ va por orden:
  1 · Proyecto, 2 · Aprender, 3 · Crear, 4 · Grabar, Conexiones, Referencia, Modo profesional y Sistema.
- **🔷 Animaciones con forma**: en Animaciones (Contenido sin nada elegido) eliges una de **20 formas**
  (rectángulo, círculo, triángulo, hexágono, estrella, rombo, óvalo, redondeado, pentágono, octágono,
  estrella de 6, corazón, luna, nube, gota, rayo, flecha, cruz, semicírculo, trapecio, bocadillo) y
  al tocar una animación se crea ya recortada con esa forma. Con una superficie elegida,
  «🔷 Forma» (en Contenido y en la pestaña Forma) la cambia sin perder lo que tiene dentro.
  Categorías de animaciones con nombres claros: 🔥 Las más vistas, 🎵 Bailan con la música,
  🔷 Figuras y geometría, 🌀 Abstractas, 💜 Neón y retro, 💡 Luces y láseres, 🎉 Fiesta,
  🌿 Naturaleza, 🌌 Espacio y 📐 Para calibrar.
- **📷 Conectar cámaras**: Contenido → Cámara (y ☰ → Conexiones) → «＋ Conectar cámara». **USB y
  externas** (webcams, capturadoras HDMI, sensores 3D, OBS/DroidCam): enchúfala y pulsa «🔄 Buscar
  cámaras». **El móvil** por Wi-Fi (código QR) o cable USB en Android. **Cámara Wi-Fi / IP**: escribe
  su dirección MJPEG o JPG (p. ej. `http://192.168.1.50:8080/video` o
  `http://usuario:clave@192.168.1.70/snapshot.jpg`); se prueba y queda guardada. Solo direcciones de tu
  red local. RTSP: **EN DESARROLLO**. Trasera/Frontal solo aparece en móvil y tablet.
  **⭐ Cámara principal**: la primera cámara concreta que eliges (o la que marques con ⭐) la usan
  **todas** las funciones de cámara que no tienen una propia: Contenido → Cámara, efectos de cámara,
  Interactivo, sensores y tracking. Se guarda en ese equipo.
- **🎓 Modo tutorial**: botón «🎓 Tutorial» arriba (y en el inicio y en ☰ → 2 · Aprender). 24
  capítulos cortos con actividades que se comprueban solas, entre ellos «Tu proyecto: nombre y
  plantilla», «Animaciones con forma» y «Algo distinto en cada pantalla (mosaico)». Funciona sin IA.
- **Varias pantallas (hasta 16: P1…P16)**: cada superficie elige por qué salida sale; cada
  pantalla se enciende/apaga por separado y tiene su brillo, estrobo y efecto
  (blanco y negro, invertir, sepia, colores vivos, arcoíris, desenfoque…). En
  Windows cada pantalla se abre sola en el siguiente monitor/proyector libre. «＋» en la barra P1, P2…
  de arriba del lienzo (o «Número de pantallas» en En vivo → Pantallas y más) añade la siguiente.
- **🖥 Organizar por pantallas (como Resolume)**: ☰ → 3 · Crear, o En vivo → «Por pantalla». Una
  columna por pantalla con ON/OFF, brillo y efecto de esa pantalla, y cada superficie con su miniatura
  y botones directos **🎞 Animación · 🎬 Video · 📷 Cámara · ✨ Efecto · 🔷 Forma**, más «Sale por» para
  pasarla a otra pantalla. «＋ Superficie» / «🔷» añaden otra en esa pantalla y «＋ Añadir pantalla» la
  siguiente. Todo sin ir de pestaña en pestaña.
- **Ratón**: arrastra desde cualquier punto de dentro para mover; esquinas (puntos amarillos), lados
  y giro (círculo azul). El cursor avisa qué vas a mover. El arrastre se calcula una vez por fotograma
  y a la salida solo van los puntos que cambian (antes se rehacía la barra de botones y se reenviaba
  el proyecto entero en cada movimiento: ~42 veces más trabajo en la página, medido en las pruebas).
  **⊡ Cuadrar** (Mayús+Q) deja una superficie torcida recta, en el mismo sitio.
- **📌 Clips que recuerdan cómo eran**: «Guardar en la mesa» guarda en una casilla el contenido con sus
  efectos y, si es video, su tramo, el modo (bucle, una vez, reversa, ida y vuelta), al ritmo y la
  velocidad. **Toda la salida** (en la franja de capas): brillo general, apagón con fundido, estrobo
  mientras se mantiene pulsado y un color para todas las pantallas a la vez.
- **🖼 Marcos y líneas**: Crear → Línea, Marco, Ventana (con divisiones) o Marco neón. Grosor en
  píxeles, color, divisiones, brillo y animación del borde. Las líneas se estiran e inclinan por sus
  extremos (Mayús: de 15 en 15°). Para cualquier forma, el cuadrito **⤡** (o Alt + rueda, «＋/－»,
  teclas [ y ]) agranda o achica sin deformar; los círculos se mueven enteros (sin 48 puntos sueltos).
- **Formas 3D listas**: cubo, caja alargada, torre, cubos apilados, escalera, casa, pirámide, prisma hexagonal y cilindro, con sus caras en un grupo (Crear → «Objetos 3D»). Una paleta cambia los colores de todas las caras a la vez (Animado, Liso con sombras o Degradado).
- **Más como Resolume**: Solo de capa (S), «Al tocar» Normal / Alternar / Piano, Ignorar columna, Velocidad global, casillas de solo efecto, mezclas «Lo más claro» y «Restar luz», y efectos favoritos (♡).
- **Varios efectos a la vez**: los efectos de la biblioteca se suman (✓ = puesto; tocarlo otra vez lo quita) y se arrastran a una casilla, a una columna o a una capa de la mesa de clips. Las animaciones puestas encima (Capas de dentro) entran «Aclarando» y no tapan lo de abajo.
- **Diseño elegante y temas de color**: interfaz ónix con oro champán, cabecera agrupada (Aprender · Herramientas · Edición), barra lateral por grupos (Crear · Show · Más) y menú numerado del 1 al 9. En ☰ → «5 · Apariencia»: Champán, Zafiro, Esmeralda o Neón. Solo cambia la interfaz, no lo que se proyecta.
- **Diseño tipo Resolume (en el ordenador)**: menús a la izquierda con nombres claros (Crear, Qué se
  ve, Efectos, Forma, Orden, Escenas, En vivo, Música…), vista grande arriba, franja de **Capas** abajo
  (una fila por superficie con fader, ojo y casillas de clips; «▶ n» lanza una columna entera; «Cómo
  entra el clip»: corte o fundido de ¼ a 4 s) y a la derecha siempre los **Ajustes** de lo elegido.
  **Capas de dentro**: hasta 8 imágenes encima del contenido de una superficie, cada una con su
  transparencia y mezcla (Normal, Sumar luz, Aclarar, Oscurecer). **Grupos**: un fader para varias.
  En el móvil el diseño no cambia.
- **Varias formas a la vez**: arrastra un recuadro en el vacío, Ctrl+clic en cada una o
  Ctrl+A. Arrastra una y se mueven todas (también flechas, Duplicar y Suprimir); la animación
  o el efecto que elijas va a todas. El asa **✥** del centro coge una forma entera de un clic.
  Esc deja solo una; para desplazar la vista con el ratón, botón central o Alt + arrastrar.
- **🎤 Micrófono**: Audio → elige la entrada (micrófono del equipo, USB, interfaz de audio o «Mezcla
  estéreo»), con medidor de «Entrada». El ruido de la sala se descuenta solo (medido: con ruido de
  ventilador los graves pasan de 100 % a ~23 % y ya no inventa un tempo), el decaimiento va por tiempo
  (igual a 30, 60 o 144 fps), la sensibilidad se recuerda y, si se desconecta, avisa y sigue el BPM.
- **✨ Efectos ordenados**: arriba «Puesto ahora» con ✕ para quitar cada efecto, luego la biblioteca
  por grupos con icono (🎨 Color, 💡 Luz, 🔄 Movimiento, 🌀 Distorsión…), después «Ajustar a mano» y al
  final cámara y comparar antes/después.
- **🧩 Varias pantallas con un solo HDMI (mosaico)**: Proyectar → «Varias pantallas con un solo
  HDMI». Un *splitter* HDMI 1×2/1×4 **copia la misma imagen** en todas sus salidas, así que con él
  no se pueden mostrar proyecciones distintas (es eléctrico: ningún programa lo evita). «❓ ¿Veo la
  MISMA imagen en todas?» trae una prueba de 10 segundos con «Identificar pantallas» para saber si tu
  caja copia (splitter) o reparte (videowall), y las salidas reales: videowall, o proyector y monitor
  en dos salidas del PC con Windows + P → «Extender». Con el mosaico, la salida 1 lleva P1, P2… en
  casillas (2 lado a lado, 2 arriba y abajo, 3 o 4 lado a lado, 2×2, 3×2, 2×3, 6 lado a lado, 4×2,
  8 lado a lado, 3×3, 4×3 y 4×4: hasta 16) y un **controlador de videowall HDMI**
  (2×2, 1×4…) o un **adaptador multipantalla** (tipo TripleHead2Go) corta cada casilla hacia su
  pantalla. Funciona en Windows, Mac, navegador y en el HDMI del móvil Android. **Contenido distinto
  en cada pantalla**: al encender el mosaico, lo que había pasa a P1 y cada pantalla recibe su
  superficie a pantalla completa. Arriba del lienzo (y en Añadir y Contenido) eliges **P1, P2…**: el
  editor muestra solo esa pantalla y el video, la foto, el GIF, la animación o el texto que pongas sale
  solo en ella. «Todas» muestra todo junto. «Identificar pantallas» pone el patrón con «P1», «P2»…
  grande en cada una durante unos segundos. Se respetan el brillo, el estrobo y
  el ON/OFF de cada pantalla; los efectos de color por pantalla no. Sin aparato extra, cada salida
  física del PC (puertos de la tarjeta gráfica, hub DisplayPort MST o adaptadores USB → HDMI) es
  una pantalla P2, P3… aparte.
- **Proyección interactiva (cualquier cámara o sensor)**: una cámara apuntando a la persona o al
  artista convierte su silueta en animación en tiempo real con IA (MediaPipe,
  incluida en la app, funciona sin internet): silueta animada, contorno neón,
  estela de movimiento, sombra, persona sin fondo o solo movimiento. Sin IA usa
  la detección de movimiento.
- **Varias cámaras**: cada fuente elige su cámara (USB, capturadora, la del móvil,
  trasera o frontal); unas para proyectar con efectos, otras como cuerpo y otras
  como **sensores**: cuando alguien se mueve en una zona (izquierda, centro,
  derecha, arriba, abajo) cambia la animación, hace un golpe de luz, cambia de
  escena o enciende/apaga superficies.
- **Pantalla completa en un toque** (barra de la superficie, Contenido o Shift+G).
- Biblioteca de **122 efectos** (color, retro, glitch, distorsión, caleidoscopio,
  movimiento, luz y cámara: chroma key, luma key, bordes, térmica, visión nocturna…).
- Videos, fotos y **GIF animados** (también WebP/APNG animados).
- **Texto animado**: marquesina, créditos, máquina de escribir, letra a letra, ola,
  rebote, arcoíris, karaoke, pulso con la música, neón, glitch, zoom… con brillo
  y contorno.
- **Conversión automática de video al importar** (como Alley de Resolume): si un
  video es pesado (ProRes, HEVC, 4K en una salida 1080p, bitrate altísimo…) se
  convierte solo a H.264 ligero usando la tarjeta gráfica; si ya es adecuado se
  importa al instante.
- **Videos HAP .mov** (los de Resolume, MadMapper, TouchDesigner…): Hap, Hap Alpha,
  Hap Q, Hap Q Alpha y Alpha-Only se importan **sin convertir** y se reproducen
  descomprimiendo en la tarjeta gráfica (DXT/RGTC), con su transparencia; saltar y
  cambiar de velocidad es instantáneo porque cada fotograma es independiente. El
  .mov no se carga entero en memoria: se lee fotograma a fotograma. Hap R (BC7)
  necesita una tarjeta que lo admita (se avisa). El audio de un .mov HAP no se
  reproduce: ponlo como pista de audio aparte.

**Dibujar en la pared**
- Pinceles **neón** con resplandor, pincel normal, línea, rectángulo, círculo y
  borrador de trazos; relleno opcional; 10 colores y selector libre.
- Trazos **animados**: se dibujan solos, flujo, pulso al ritmo, arcoíris y parpadeo.
- Lo que dibujas aparece en el proyector en tiempo real. Cada lienzo es una
  superficie más: se puede deformar, enmascarar o llevar efectos.

**Contenido**
- Video (MP4, WebM, MOV…), imagen (JPG, PNG, WebP, SVG), **GIF y WebP animados**.
- 16 animaciones generadas en GPU con colores, velocidad y escala en vivo: plasma,
  arcoíris, túnel, ondas, rayas, damero, nubes, fuego, estrellas, espiral, láser,
  neón grid, líneas, degradado, ladrillos y patrón de calibración.
- Texto con fuentes, colores, fondo y marquesina; color sólido; cámara en vivo.
- Encaje estirar / recortar / ajustar; velocidad y volumen por video.

**Efectos** (todos en un único shader, tiempo real)
- 12 efectos rápidos (Neón, Glitch, VHS, Caleidoscopio, Espejo, Ondas, B/N,
  Negativo, Pixel, Contorno, Estroboscopio).
- Borde neón sobre el contorno con animación de persecución, pulso o arcoíris
  (también sin relleno: líneas de luz sobre la arquitectura).
- Brillo, contraste, saturación, tono, negativo, zoom, rotación, giro continuo,
  desplazamiento, ondas, caleidoscopio, espejos, pixelado, separación RGB,
  desenfoque, ruido y estroboscopio. Opacidad y 4 modos de mezcla.
- **📼 Analógico y película** (efectos propios de LumaMap, en la GPU, sobre video, cámara, imagen
  o animaciones; van antes que el resto y se combinan con todo; 28 listos en la biblioteca):
  · **Película**: curva de copia de cine con 7 caracteres (natural, cálida, naranja y verde
  azulado, blanqueo de plata, blanco y negro, proceso cruzado, desvaída), vaivén de la ventanilla,
  parpadeo, **grano**, **halación**, **polvo y rayones**, **fugas de luz y quemaduras** con
  destellos. · **Cinta y señal**: **VHS** (color corrido hacia la derecha, realce de bordes, banda
  de tracking, cambio de cabezas, dropouts) y **circuito doblado** (pierde la sincronía y rueda,
  bandas rasgadas, canales cambiados y en negativo). · **Pantalla**: subpíxeles de **tubo**
  (rejilla, máscara de puntos, ranuras de arcade), **LCD** y **pared de LED**, nunca más pequeños
  que un píxel de la salida (sin muaré), y la **pantalla fotografiada** (lente, cámara en mano,
  bordes desenfocados y reflejo del cristal). · **Tiempo** (recuerdan 48 fotogramas por
  superficie): **datamosh** (vectores de movimiento por bloques como un códec; los bloques se
  arrastran nítidos y se limpia solo cada pocos segundos; en cada golpe empuja más), **slit-scan**
  (5 direcciones), **ecos de movimiento** y **congelar fotogramas** (también al golpe). Todo es
  determinista: sale igual en todas las salidas y al exportar el show. Se trabaja al tamaño real
  de la superficie en la salida (rápido incluso sin tarjeta gráfica potente).

**Audio y ritmo**
- El micrófono analiza graves, medios, agudos y volumen con ganancia automática,
  detecta cada **golpe (beat)** y calcula el **BPM** de la música (probado con
  pistas de 95 y 128 BPM: detecta 94,7 y 128,1).
- **Al compás:** con el tempo detectado, los efectos caen sobre una rejilla exacta
  enganchada al bombo (no a la caja ni a los platos) que se corrige sola con cada
  golpe. Botones ½× / 2× / ±1 / «1» (primer tiempo) y ajuste de **sincronía** en ms
  por si el proyector o el altavoz añaden retardo.
- **Modo ritmo** (se activa solo al encender el micrófono): todo el mapping late
  con cada golpe: destello de luz, golpe de zoom, cambio de color, aceleración de
  las animaciones y parpadeo, con intensidad regulable. Puede **cambiar de escena
  cada N golpes**.
- Sin micrófono, el pulso sigue el BPM marcado con el botón **TAP**.
- Además, cada superficie puede reaccionar por su cuenta a una banda concreta.

**Show**
- Escenas: mismo mapeo con distinto contenido; fundido o corte, duración, avance
  automático y bucle. Teclas 1-9, MIDI, mando remoto u OSC para cambiarlas.
- Brillo general, apagón, patrones de prueba (cuadrícula, blanco, barras, RGB) y
  guías de alineación en el proyector.

**Proyectos**
- Autoguardado continuo y restauración al abrir. Guardar, abrir, guardar como.
- Exportar/importar `.lumamap` con los medios incluidos. Abre proyectos de
  LumaMap v1. Deshacer/rehacer ilimitado (80 pasos). Resolución de salida
  configurable (incluida la del proyector conectado).

## Android

**Proyector que se desconectaba:** Windows apagaba la pantalla por inactividad
durante los shows (nadie toca el ratón): LumaMap ahora lo impide mientras está
abierto. La ventana de salida se recupera sola si su proceso o la GPU se reinician,
espera 3 s ante un parpadeo del HDMI antes de moverse y se recoloca si el
proyector cambia de resolución. En Android, si el sistema cierra la salida
(pantalla bloqueada, parpadeo del cable) se vuelve a abrir sola.

El módulo `android/` empaqueta la app web en el APK (sin servidor ni internet) y
añade lo nativo:

- **Salida al proyector** por HDMI, USB-C (DisplayPort) o pantalla inalámbrica con
  `Presentation`: el proyector muestra solo la imagen y el teléfono sigue siendo el
  editor. Se detecta al conectar y, si se desconecta el cable, vuelve sola.
- Selector de archivos del sistema, permisos de cámara y micrófono, exportar con el
  selector de documentos, pantalla siempre encendida, modo inmersivo, vibración al
  agarrar puntos y botón Atrás (doble pulsación para salir, así el show no se
  cierra por accidente).
- **Luces por Wi-Fi o cable de red** (Art-Net, sACN, búsqueda de nodos y detección
  RDM) con los sockets UDP nativos de Android: el mismo motor que en Windows.
- **MIDI** (controladores USB y los Bluetooth ya conectados al teléfono) con el MIDI
  de Android, **OSC** en el puerto UDP 9129, **IA local** con Ollama en un PC de tu
  red e **interfaz USB-DMX** con cable OTG (ver la tabla de abajo).
- **Rápida en cualquier móvil:** la primera vez mide la velocidad del teléfono y, si
  va justo, baja la calidad de la vista previa (la salida al proyector no cambia).
  ☰ → «Prueba de velocidad» la repite cuando quieras. Las pruebas automáticas
  miden cada versión en un móvil simulado con la CPU 4 veces más lenta.
- **Recuperación automática:** si el motor de la WebView se cae (poca memoria,
  GPU), la app lo recrea y restaura el proyecto en lugar de cerrarse.
- APK *release* optimizado (≈300 KB) firmado siempre con la misma clave
  (`android/lumamap-test.jks`, solo para pruebas; para Google Play usa tu clave con
  `keystore.properties`).

Compilar desde la raíz del repositorio:

```bash
./gradlew :lumamap:assembleRelease
# APK: lumamap/android/build/outputs/apk/release/lumamap-release.apk
```

Requiere Android 8.0+ y Android System WebView / Chrome actualizado (WebGL2).

## Descargas

La última versión se publica sola en la página **Releases** del repositorio
(versión preliminar «LumaMap (última versión)»):

- **Windows:** `LumaMap-Setup.exe` → doble clic, instala y crea
  accesos directos en el escritorio y el menú Inicio. Requiere Windows 10 u 11 de
  64 bits. Si aparece «Windows protegió su PC»: *Más información → Ejecutar de
  todas formas* (el instalador no lleva certificado de pago).
- **Android:** `LumaMap-Android.apk`. Todas las versiones se firman con la misma
  clave, así que cada APK nuevo se instala **encima** del anterior sin perder tus
  proyectos (solo hay que desinstalar una vez las versiones 2.0 y 2.1).
- **Android: una sola app (LumaMap).** `LujanMapping-Android.apk` sigue funcionando como enlace pero ya entrega la misma app: LUJAN MAPPING (la primera app nativa, en `app/`) ya no se publica aparte porque LumaMap hace todo lo que hacía y más. Su código y sus pruebas se conservan.
- **Mac:** `LumaMap-Mac-AppleSilicon.dmg` (Mac con M1, M2, M3 o M4) o
  `LumaMap-Mac-Intel.dmg`. Abre el .dmg y arrastra LumaMap a *Aplicaciones*. La primera vez:
  clic derecho sobre LumaMap → *Abrir* → *Abrir* (no lleva certificado de Apple). Todo funciona
  igual que en Windows salvo los plugins FFGL (.dll, son programas de Windows) y la
  actualización automática (en el Mac se descarga el .dmg nuevo).

**Se actualiza sola (sin reinstalar a mano):** la app busca la versión nueva al abrirse y cada
4 horas, y con **«Actualizar sola»** (☰ → Ayuda y sistema, activado de serie) la **descarga sola
en segundo plano**:
- **Windows:** comprueba su firma SHA-256 y la **instala al cerrar LumaMap**, en silencio y sin
  volver a abrirla (nunca corta un show); la próxima vez que la abres ya es la nueva. Si la
  quieres ya: ☰ → *Buscar actualizaciones* → **Instalar ahora** (cierra, instala y vuelve a
  abrir). Con copia de seguridad y vuelta atrás si algo falla.
- **Android:** la primera vez Android pide confirmar con «Actualizar» (y permitir «Instalar apps
  desconocidas» para LumaMap); desde ahí, en Android 12 o más, **se instala sola al salir de
  la app** (nunca mientras proyecta).
- **Mac:** sin certificado de Apple no puede instalarse sola: avisa y abre la descarga.

Con «Actualizar sola» apagado, avisa con el botón **Actualizar** como antes.

## Windows (PC)

`desktop/` empaqueta la misma app con Electron y añade:

- **Menú de la ventana** con todas las acciones y sus atajos (Archivo, Editar,
  Añadir, Ver, Proyección, Escenas, Audio, Ayuda).
- **Salida al proyector** a pantalla completa en la segunda pantalla (Win + P →
  Extender), con selector de pantalla en *Proyección → Pantalla de salida* y
  recolocación automática al reconectar.
- Micrófono, cámara y MIDI sin pedir permisos cada vez.
- **Motor compartido:** las ventanas de salida (P1-P4) usan los videos y cámaras
  ya decodificados por el editor: cada video se decodifica una sola vez aunque
  salga por cuatro proyectores, y todas las salidas van con el mismo reloj.
- **Servicios en procesos aparte:** la red DMX (Art-Net/sACN) y el mando remoto/OSC
  corren en su propio proceso; si se caen, se reinician solos sin parar el show.
  Si el editor se minimiza, el show sigue (reloj, salidas, luces, MIDI).
- **Mando remoto:** ☰ → *Mando remoto y OSC* muestra la dirección para abrir en el
  teléfono y el PIN. OSC en el puerto UDP 9129 (`/lumamap/param/<parámetro>`,
  `/lumamap/timecode`, `/lumamap/go` y cualquier dirección con *Aprender*).
- **Actualizar con seguridad:** al pulsar *Actualizar* se guarda el proyecto, se
  liberan cámaras/MIDI/DMX, se descarga el instalador y se comprueba su SHA-256;
  un actualizador independiente espera a que LumaMap se cierre, hace copia de la
  versión instalada, instala, verifica y, si algo falla, **vuelve sola a la versión
  anterior**. ☰ → *Volver a la versión anterior* y *Reparar instalación*.
- **Desinstalar** conserva proyectos, medios y ajustes (pregunta si quieres
  borrarlos). Registros en ☰ → *Abrir registros*.

```bash
cd lumamap/desktop
npm install
npm start               # probar en tu PC
npm run installer:win   # dist/LumaMap-Setup-<versión>.exe (en Linux necesita Wine)
npm run dist:win        # alternativa portable: dist/LumaMap-<versión>-Windows-x64.zip
```

## Windows y Android: lo mismo en los dos

El editor, el motor de mapping, los efectos, el show, el 3D, el tracking, el
asistente y las luces son **el mismo código** en las dos apps. Solo cambia lo que
toca el sistema (lo que en Windows hace `window.LumaDesktop` y en Android
`window.LumaNative`). Estado real de cada cosa:

| Función | Windows | Android |
|---|---|---|
| Salida al proyector (P1) | Ventana a pantalla completa | **Igual** (HDMI / USB-C / inalámbrica con `Presentation`) |
| Salidas P2…P16 | Ventanas en otros monitores | **Adaptado:** un teléfono tiene una sola salida externa, pero con el **mosaico** lleva P1, P2… (hasta 16) en casillas por ese HDMI hacia un controlador de videowall |
| Detectar proyector al enchufarlo | Sí | **Igual** |
| Luces Art-Net / sACN / RDM | Servicio en proceso aparte | **Igual** (mismo motor, sockets UDP nativos) |
| Interfaz USB-DMX (DMX USB Pro, FTDI) | Web Serial | **Adaptado:** USB host con cable OTG (`UsbDmx.kt`). **Sin probar todavía con hardware real**; si no responde, usa Art-Net por Wi-Fi |
| MIDI (notas, CC, clock, MTC, feedback) | Web MIDI | **Adaptado:** MIDI de Android (`MidiHub.kt`) con la misma interfaz que Web MIDI. Bluetooth: solo aparatos que el sistema ya tenga conectados (LumaMap no los busca) |
| OSC de entrada (puerto 9129) | Servicio de mando remoto | **Adaptado:** UDP nativo y lector OSC en la página (`osc-web.js`); ☰ → *Mando remoto y OSC* muestra la IP del teléfono |
| Mando remoto desde el navegador de otro teléfono (PIN) | Sí | **No disponible:** necesita el servidor de la app de Windows. En Android se controla por OSC |
| IA local (Ollama) | Sí | **Adaptado:** la app hace la petición (`LocalAi.kt`), solo a este teléfono o a la red local. Ollama va en un PC de la red (`OLLAMA_HOST=0.0.0.0`) |
| IA remota (Claude) | Sí (clave cifrada) | **No disponible:** solo en Windows; la app lo dice en Ajustes de IA |
| Optimizar videos al importarlos | Sí | **Igual** (transcodificación por hardware de Android) |
| Actualizar la app | Instalador con copia de seguridad | **Adaptado:** descarga el APK nuevo y abre el instalador de Android |
| Volver a la versión anterior / Reparar instalación | Sí | **No aplica:** es del instalador de Windows. En Android se instala el APK anterior encima |
| Menú de la ventana | Sí | **No aplica:** en Android están ☰ y la paleta de comandos |
| Mandos de Xbox / PlayStation | Gamepad API | **Igual** (el botón B/○ del mando ya no hace «Atrás») |
| Otro móvil como cámara (Wi-Fi/USB) | https propio + WebRTC | **Adaptado:** en Android se usa la cámara del propio móvil o tablet; recibir la cámara de OTRO móvil está en la app de Windows |
| Buscar GIF animados | Descarga el proceso principal | **Igual** (descarga la app, `NetGet.kt`) |
| Holograma con 2-4 proyectores | Sí (P1-P4) | **Adaptado:** el holograma funciona igual, pero por P1 (una salida HDMI); para 2-4 proyectores, Windows |
| Registros (☰ → Abrir registros) y métricas de CPU/GPU del sistema | Sí | **No disponible:** en Android los mensajes van a `logcat`; el panel de rendimiento muestra lo que mide la página |
| Diagnóstico de hardware para la IA | Medido por Windows | **Adaptado:** lo que dice la WebView (núcleos, memoria aproximada) |

## Comandos y atajos

- **Ctrl+K** abre la paleta de comandos: escribe lo que quieres hacer («estrella»,
  «grabar», «apagón»…) y pulsa Enter. Hay más de 70 comandos.
- **Clic derecho** (o mantener pulsado en táctil) sobre una superficie: duplicar,
  copiar/pegar, copiar/pegar estilo, traer al frente, centrar, máscara, bloquear…
- **Grabar video** de la salida (Ctrl+R) con la música del micrófono, y **capturar
  imagen** PNG (Ctrl+Mayús+P).
- **F1** muestra todos los atajos. Algunos: Espacio reproducir · B apagón · G guías ·
  M micrófono · R modo ritmo · T tap · D dibujar · Mayús+R/M/C rectángulo/malla/círculo ·
  C centrar · L bloquear · H ocultar · Ctrl+C/V/D copiar/pegar/duplicar · 1-9 escenas.

## Navegador (PC, tablet, PWA)

```bash
cd lumamap
npm start            # http://localhost:8080 (y la IP de tu red local)
```

- `/` editor · `/output.html` salida (llévala al proyector y pulsa *Pantalla
  completa*) · `/controller.html` mando remoto para otro teléfono en la misma WiFi.
- OSC por UDP en el puerto 9129: `/lumap/play`, `/lumap/pause`, `/lumap/stop`,
  `/lumap/next`, `/lumap/prev`, `/lumap/scene <i>`, `/lumap/brightness <0-1>`,
  `/lumap/opacity <0-1>`, `/lumap/blackout`.
- MIDI (Chrome/Edge): notas 36-51 = escenas 1-16, 60 play, 61 pausa, 62 stop,
  63/64 siguiente/anterior, CC1 brillo general, CC21 opacidad.

## Pruebas

```bash
cd lumamap
npm test                 # geometría, modelo, historial, dibujo, motor de parámetros, MIDI,
                         # Art-Net/sACN, pixel mapping, timecode LTC, show, servidor y OSC,
                         # y las piezas de Android (OSC, MIDI, USB-DMX, IA) con puentes falsos,
                         # móvil por cable (adb simulado), plugins/ISF, el Estudio de shaders
                         # y la salida Spout (con un spoutsend falso; el real, en la CI de Windows)
npm run test:browser     # extremo a extremo en Chromium (necesita Playwright), y CADA efecto,
                         # estilo, animación y shader dibujado de verdad en la GPU
npm run test:perf        # velocidad como en un móvil (412×915, CPU ×4) con límites:
                         # arranque, pestañas, fotograma, luces, interactivo, memoria
xvfb-run -a node tests/desktop.e2e.mjs   # app de escritorio real con red de verdad
                                         # (Art-Net, sACN, nodos, entrada DMX, OSC, mando,
                                         # móvil por cable, conversión de archivos pesados)
```

## Estructura

```
lumamap/
├── web/                 app (HTML + ES modules, sin compilación)
│   ├── index.html       editor táctil
│   ├── output.html      salida limpia para el proyector
│   ├── controller.html  mando remoto
│   └── js/
│       ├── editor.js    estado, gestos, proyección, archivos
│       ├── panels.js    paneles (Añadir, Dibujar, Contenido, Efectos…)
│       ├── renderer.js  motor WebGL2: warp, malla, generadores, efectos
│       ├── compose.js   resuelve el contenido de cada superficie
│       ├── math.js      homografías, malla, triangulación
│       ├── model.js     proyecto, escenas, plantillas, migración v1
│       ├── drawing.js   pinceles y animaciones del dibujo
│       ├── sources.js   videos, GIF, cámara, texto
│       ├── audio.js     análisis del micrófono y tempo
│       ├── link.js      canal editor ↔ salida (BroadcastChannel / Android)
│       ├── params.js    motor de parámetros (MIDI, OSC, DMX, audio, tracking…)
│       ├── midi.js      controladores MIDI, clock y time code
│       ├── dmx.js       pixel mapping, fixtures, universos (muestreo en GPU)
│       ├── dmxproto.js  Art-Net, sACN y parcheo de píxeles
│       ├── show.js      timecode, cues, automatización
│       ├── ltc-core.js  decodificador LTC (AudioWorklet)
│       ├── three3d.js   espacio 3D y proyectores virtuales (three.js)
│       └── panels-*.js  paneles del modo profesional
├── android/             app Android (WebView + Presentation)
├── desktop/             app de escritorio (Electron: Windows, macOS, Linux)
│   ├── dmx-service.mjs  red DMX (proceso aparte)
│   ├── remote-service.mjs mando remoto y OSC (proceso aparte)
│   └── updater.ps1      actualizador independiente con copia y rollback
├── server/              servidor opcional: estáticos, mando remoto, OSC
└── tests/
```

Detalles técnicos en [ARCHITECTURE.md](ARCHITECTURE.md).

## Licencia

MIT.
