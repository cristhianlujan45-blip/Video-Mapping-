// desktop/spout/spoutsend.cpp
// SALIDA SPOUT (Windows): LumaMap manda sus fotogramas (RGBA) por la entrada estándar y este
// proceso los publica como un «sender» de Spout (textura compartida de DirectX 11, sin copiar por
// la CPU del receptor): OBS (plugin Spout2), TouchDesigner (Spout In TOP), Resolume, MadMapper,
// Millumin, Unity, Unreal… la ven al instante y sin la interfaz de LumaMap.
// Usa el SDK de Spout2 (SpoutDX, licencia BSD-2) — https://github.com/leadedge/Spout2
//
//   spoutsend --name "LumaMap"     lee fotogramas por stdin y los publica
//   spoutsend --selftest           crea un sender, lo recibe en el mismo proceso y compara los píxeles
//   spoutsend --list               lista los senders de Spout que hay en el equipo
//
// Protocolo (stdin, binario, little-endian), cada fotograma:
//   "LMF1"  u32 ancho  u32 alto  u32 opciones (bit 0: filas de abajo arriba, como readPixels de WebGL)
//   ancho × alto × 4 bytes RGBA
// Por stdout, una línea al empezar: «READY <nombre> <adaptador>» o «ERR <motivo>»; luego cada
// segundo «STAT <fotogramas> <ancho>x<alto>». Si stdin se cierra (LumaMap se cierra o se cae), el
// sender se libera y el proceso termina: nunca queda un sender «fantasma».
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <fcntl.h>
#include <io.h>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <cstring>
#include <string>
#include <vector>
#include "SpoutDX.h"

static const uint32_t MAX_SIDE = 8192;

static bool readAll(void* dst, size_t n) {
  uint8_t* p = (uint8_t*)dst;
  while (n) {
    size_t got = fread(p, 1, n, stdin);
    if (!got) return false;
    p += got; n -= got;
  }
  return true;
}

static std::string adapterName(spoutDX& sp) {
  char name[256] = { 0 };
  if (sp.GetAdapterName(sp.GetAdapter(), name, 256)) return name;
  return "DirectX 11";
}

static int runSend(const char* name) {
  spoutDX sp;
  if (!sp.OpenDirectX11()) { printf("ERR No se pudo abrir DirectX 11 (tarjeta gráfica o controlador)\n"); fflush(stdout); return 2; }
  sp.SetSenderFormat(DXGI_FORMAT_R8G8B8A8_UNORM);   // lo que da WebGL: RGBA
  if (!sp.SetSenderName(name)) { printf("ERR Nombre de sender no válido\n"); fflush(stdout); return 2; }
  printf("READY %s|%s\n", name, adapterName(sp).c_str()); fflush(stdout);

  std::vector<uint8_t> buf, flip;
  uint32_t frames = 0, lastW = 0, lastH = 0;
  DWORD lastStat = GetTickCount();
  for (;;) {
    char magic[4]; uint32_t hdr[3];
    if (!readAll(magic, 4) || !readAll(hdr, sizeof hdr)) break;       // LumaMap cerró: fin
    if (memcmp(magic, "LMF1", 4) != 0) { printf("ERR Datos no válidos\n"); fflush(stdout); return 3; }
    const uint32_t w = hdr[0], h = hdr[1], opt = hdr[2];
    if (!w || !h || w > MAX_SIDE || h > MAX_SIDE) { printf("ERR Tamaño no válido %ux%u\n", w, h); fflush(stdout); return 3; }
    const size_t row = (size_t)w * 4, size = row * h;
    buf.resize(size);
    if (!readAll(buf.data(), size)) break;
    const uint8_t* px = buf.data();
    if (opt & 1) {                                                     // de abajo arriba → de arriba abajo
      flip.resize(size);
      for (uint32_t y = 0; y < h; y++) memcpy(&flip[(size_t)y * row], &buf[(size_t)(h - 1 - y) * row], row);
      px = flip.data();
    }
    if (sp.SendImage(px, w, h)) { frames++; lastW = w; lastH = h; }
    const DWORD now = GetTickCount();
    if (now - lastStat >= 1000) { lastStat = now; printf("STAT %u %ux%u\n", frames, lastW, lastH); fflush(stdout); }
  }
  sp.ReleaseSender();
  sp.CloseDirectX11();
  return 0;
}

/** Envía una imagen conocida y la recibe por Spout en el mismo proceso: prueba el camino completo. */
static int runSelftest() {
  const char* name = "LumaMap selftest";
  const uint32_t w = 64, h = 32;
  spoutDX tx, rx;
  if (!tx.OpenDirectX11()) { printf("ERR selftest: DirectX 11 no disponible\n"); return 2; }
  tx.SetSenderFormat(DXGI_FORMAT_R8G8B8A8_UNORM);
  tx.SetSenderName(name);
  std::vector<uint8_t> img((size_t)w * h * 4), got((size_t)w * h * 4, 0);
  for (uint32_t y = 0; y < h; y++) for (uint32_t x = 0; x < w; x++) {
    uint8_t* p = &img[((size_t)y * w + x) * 4];
    p[0] = (uint8_t)(x * 4); p[1] = (uint8_t)(y * 8); p[2] = (uint8_t)((x ^ y) * 3); p[3] = 255;
  }
  if (!tx.SendImage(img.data(), w, h)) { printf("ERR selftest: no se pudo enviar\n"); return 3; }
  if (!rx.OpenDirectX11()) { printf("ERR selftest: el receptor no abre DirectX 11\n"); return 2; }
  rx.SetReceiverName(name);
  // 1) Encontrar el sender. Al encontrarlo, ReceiveImage avisa (IsUpdated) sin copiar: hay que
  //    llamar a IsUpdated() para que la siguiente vuelta ya copie.
  bool connected = false;
  for (int i = 0; i < 100 && !connected; i++) {
    tx.SendImage(img.data(), w, h);
    if (rx.ReceiveImage(got.data(), w, h)) {
      rx.IsUpdated();
      connected = rx.IsConnected() && rx.GetSenderWidth() == w && rx.GetSenderHeight() == h;
    }
    if (!connected) Sleep(20);
  }
  if (!connected) { printf("ERR selftest: el receptor no encontró el sender\n"); return 4; }
  // 2) Recibir: el receptor lee con dos texturas que se turnan (llega con un fotograma de retraso),
  //    así que se mandan varios hasta que llega la imagen entera.
  size_t diff = img.size();
  for (int k = 0; k < 20 && diff; k++) {
    tx.SendImage(img.data(), w, h);
    Sleep(15);
    if (!rx.ReceiveImage(got.data(), w, h)) continue;
    if (rx.IsUpdated()) continue;
    diff = 0;
    for (size_t q = 0; q < img.size(); q++) if (abs((int)img[q] - (int)got[q]) > 1) diff++;
  }
  const std::vector<std::string> list = tx.GetSenderList();
  bool listed = false;
  for (const auto& s : list) if (s == name) listed = true;
  printf("%s %ux%u diff=%zu listed=%d adapter=%s\n", diff == 0 && listed ? "SELFTEST OK" : "SELFTEST FAIL", w, h, diff, listed ? 1 : 0, adapterName(tx).c_str());
  rx.ReleaseReceiver(); tx.ReleaseSender();
  return diff == 0 && listed ? 0 : 5;
}

static int runList() {
  spoutDX sp;
  for (const auto& s : sp.GetSenderList()) printf("%s\n", s.c_str());
  return 0;
}

int main(int argc, char** argv) {
  _setmode(_fileno(stdin), _O_BINARY);
  setvbuf(stdin, nullptr, _IOFBF, 1 << 20);
  std::string name = "LumaMap";
  for (int i = 1; i < argc; i++) {
    if (!strcmp(argv[i], "--selftest")) return runSelftest();
    if (!strcmp(argv[i], "--list")) return runList();
    if (!strcmp(argv[i], "--name") && i + 1 < argc) name = argv[++i];
  }
  if (name.empty() || name.size() > 250) name = "LumaMap";
  return runSend(name.c_str());
}
