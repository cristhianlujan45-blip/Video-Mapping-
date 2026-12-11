# Hoja de ruta

Estado real a diciembre de 2026 (versión 2.3). Lo que dice «EN DESARROLLO» en la app es exactamente
lo de la segunda lista: no se simula nada.

## Hecho
- **Mapeo**: corner pin, malla Catmull-Rom, formas libres, esquinas unidas, máscaras con borde suave,
  calibración con la cámara (patrón proyectado y luz estructurada), 3D con proyectores virtuales y
  calibración por puntos.
- **Contenido**: más de 260 animaciones en GPU, 175 efectos, video, cámara, texto, GIF,
  dibujo en vivo, Estudio de shaders (GLSL, Shadertoy, ISF) con IA opcional, Python, redes de nodos
  al estilo TouchDesigner.
- **Show**: escenas con 8 transiciones, línea de tiempo con cues, mezcla A/B, VJ automático al ritmo,
  timecode LTC/MTC, modo actuación, temporizadores.
- **Salidas**: varias pantallas P1–P4, bordes suaves (edge blending), **mosaico** (P1–P4 por un solo
  HDMI hacia un controlador de videowall), salida por red MJPEG, Spout (Windows), grabar y exportar a
  video (MP4 H.264/H.265, WebM, HAP). **Reproducir videos HAP .mov** sin convertir
  (Hap, Hap Alpha, Hap Q, Hap Q Alpha, Alpha-Only; descompresión en la tarjeta gráfica).
- **Control**: mando remoto con PIN, OSC, MIDI (con aprendizaje), mandos de consola, teclado,
  DMX/Art-Net/sACN/RDM, interfaces USB-DMX, agentes de IA por MCP.
- **Interactivo**: cuerpo y manos con IA (MediaPipe, sin internet), sensores de movimiento, el móvil
  como cámara (Wi-Fi o cable).
- **Plataformas**: Windows (instalador con actualización, reparación y vuelta atrás), Mac (Apple
  Silicon e Intel), Android (HDMI/USB-C con `Presentation`), navegador (PWA sin conexión).

## EN DESARROLLO (visible en la app como tal)
- NDI y Syphon (Mac); cámaras IP / RTSP / NDI como entrada.
- Sensores de profundidad con esqueleto 3D y nube de puntos (hoy funcionan en modo sensor); LiDAR del
  iPhone y ToF de Android.
- Escanear objetos en 3D desde LumaMap (hoy: importar OBJ/GLB/PLY y calibrar).
- Dibujar con láseres por red (los láseres DMX ya funcionan como luces).
- ISF con imágenes empaquetadas (IMPORTED); audio FFT para plugins FFGL.

## Siguiente (por prioridad, de la auditoría de diciembre de 2026)
1. **Interfaz en inglés** (y portugués): hoy todo el texto está en español dentro del código; hace
   falta un catálogo de textos con claves y una prueba que detecte claves sin traducir.
2. **Android 16 (API 36)**: Google Play lo exige a las apps nuevas y actualizaciones desde el
   31 de agosto de 2026 (hoy `targetSdk` = 35). Revisar pantalla de borde a borde y gesto atrás.
3. **Máscaras con curvas Bézier**, varias máscaras por superficie y pincel de máscara.
4. **Sincronizar varios equipos** (un PC por proyector) con el mismo reloj y las mismas escenas.
5. **NDI** de entrada y salida (el formato que más piden después de Spout; necesita aceptar la
   licencia del SDK de NDI). Audio de los .mov HAP (hoy va como pista aparte).
6. **Dividir los módulos más grandes** (`editor.js`, `panels-network.js`) y separar `browser.test.js`
   en archivos por área; quitar las dos pruebas intermitentes (audio multipista e imagen en redes de
   nodos) haciéndolas deterministas.
7. **Herramientas de compilación**: actualizar `electron-builder` cuando su versión nueva no rompa el
   instalador (hoy arrastra `tar`, `glob` y `minimatch` con avisos; solo procesan archivos propios).
8. **Biblioteca de proyectos de ejemplo** descargable y plantillas de shows completos.
