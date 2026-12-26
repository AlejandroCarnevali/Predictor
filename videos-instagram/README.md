# Predictor Cripto · Videos y carruseles para Instagram

Material de marketing listo para publicar: **3 reels verticales** y **3 carruseles**
de 7 slides. Se apoya en capturas reales del panel y de la landing, con datos en
vivo de Binance, y en tarjetas diseñadas para que el mensaje se lea en el móvil.

No se modificó el código del producto para esta entrega: las capturas se tomaron
con una sesión de prueba y datos públicos. El producto y sus auditorías siguen
intactos.

## Entregables

| Archivo | Qué es | Formato |
|---|---|---|
| `reel-01-botsito.mp4` | **Botsito** lee el mercado, responde y publica su top 10. | 20,4 s · 1080×1920 · 30 fps |
| `reel-02-panel-con-reglas.mp4` | **Panel**: gráfico, estrategias y backtest. | 20,2 s · 1080×1920 · 30 fps |
| `reel-03-lo-que-no-hace.mp4` | **Transparencia**: 3 cosas que el panel no hace. | 24,8 s · 1080×1920 · 30 fps |
| `portadas/reel-*.png` | Portada 1080×1920 de cada reel. | PNG |
| `carruseles/carrusel-01-botsito/01.png` … `07.png` | Carrusel **Botsito**. | 7 × 1080×1350 · PNG |
| `carruseles/carrusel-02-panel-con-reglas/01.png` … `07.png` | Carrusel **Un panel, no una bola de cristal**. | 7 × 1080×1350 · PNG |
| `carruseles/carrusel-03-lo-que-no-hace/01.png` … `07.png` | Carrusel **3 cosas que este panel NO hace**. | 7 × 1080×1350 · PNG |
| `carruseles/contacto-01.png` … `contacto-03.png` | Hoja de contacto con las 7 slides de cada carrusel. | PNG |
| `PUBLICACION.md` | Captions, hashtags, orden, alt y notas para publicar. | Markdown |
| `fuente/` | Capturas, assets, guion, audio, renderizadores y verificación. | — |

### Especificaciones

- **Reels:** 1080×1920 (9:16), 30 fps, MP4 estándar (H.264 + AAC), audio
  instrumental propio incluido, sin locución; el mensaje está en pantalla.
- **Carruseles:** PNG RGB de 1080×1350 (4:5), 7 slides por carrusel, con la
  portada en `01.png` y el cierre con la CTA en `07.png`.
- **Portadas:** PNG 1080×1920, listas para elegir al subir el reel.
- **Marca:** el logo y la paleta son los del producto (cian `#22d3ee`, violeta
  `#a78bfa`, verde `#10b981`, oro `#e3b95a`; fondo `#070b14`).
- **CTA:** «Escríbeme por Telegram» → https://t.me/AlejandroCarnevaliCriptoTrading
  (usuario @AlejandroCarnevaliCriptoTrading).

## Cómo ver y publicar

1. Abre `PUBLICACION.md` para copiar los textos y ver el orden sugerido.
2. Sube cada `reel-*.mp4` como Reel y asocia la portada correspondiente.
3. Sube cada carrusel como publicación de varias imágenes, en orden `01` → `07`.
4. El audio de los reels ya va incluido; si añades música de Instagram, silencia
   el audio original.
5. La CTA pide escribir por Telegram. En Instagram el enlace del caption no es
   clicable: deja https://t.me/AlejandroCarnevaliCriptoTrading en la bio.

## Contenido y honestidad

- Los textos describen funciones reales del panel: 4 estrategias, 12 marcos, 5
  tipos de gráfico, backtest sobre 1000 velas, alertas, noticias y Botsito.
- Botsito lee el marco activo y dos superiores; pondera tendencia, estructura,
  MACD, RSI y la votación de las cuatro estrategias. La fuerza va de 0 a 100.
- En el panel principal Botsito es un motor de reglas determinista que explica
  cada punto con su peso y motivo; no es un modelo de lenguaje. Las piezas no lo
  presentan como un oráculo ni prometen aciertos.
- El escaneo de «Top 10 cada 5 minutos» se ejecuta **mientras el panel está
  abierto**; no es un proceso 24/7 en un servidor. El material lo aclara.
- «No es asesoría financiera» aparece en todas las piezas. Los reels y
  carruseles dicen también que «Comprar» y «Vender» son análisis, no órdenes, y
  que el trading conlleva riesgo.
- Las cifras de las capturas son **ejemplos** (capturas del 21/12/2026 con datos
  públicos en vivo). Los precios y señales cambian con el mercado.
- La prueba de «14 días gratis» y el «sin claves» vienen de la landing actual.
  Si cambian las condiciones, hay que actualizar la landing y estas piezas.

## Fuente y regeneración

La carpeta `fuente/` conserva el flujo completo:

| Archivo | Qué hace |
|---|---|
| `capturar.mjs` | Abre el panel y la landing en Chrome, siembra una sesión de prueba, pregunta a Botsito, espera el escaneo y ejecuta un backtest real; guarda capturas @2x en `capturas/`. |
| `logo.mjs` | Rasteriza `logo.svg` a PNG transparente en `assets/logo.png`. |
| `preparar-assets.py` | Ajusta las capturas y diseña las tarjetas `botsito-chat.png` y `senales-top5.png`. |
| `carruseles.py` | Renderiza los 3 carruseles (portada, contenido, cita y cierre) y las hojas de contacto. |
| `verificar-carruseles.py` | Comprueba 21 slides 1080×1350, 3 hojas de contacto, 3 portadas y 3 reels. |
| `diseno.py` | Utilidades de diseño compartidas (tipografía, colores, tarjetas, chips, barras). |
| `reels.json` | Guion de los 3 reels: escenas, duración, textos, imágenes, acentos y audio. |
| `reels.html` | Renderizador en canvas 1080×1920 y grabación con `MediaRecorder`. |
| `generar-audios.py` | Recorta la música base a la duración exacta de cada reel, con fundidos. |
| `audio/musica-base.wav` | Música instrumental propia (la misma pista base de los reels de Costear). |
| `preview.mjs` | Genera fotogramas de control de cada escena en `preview/`. |
| `grabar-todo.mjs` | Graba los 3 reels con Chrome headless, remuxea los MP4 y genera las portadas. |
| `arreglar-mp4.py` | Reempaqueta el MP4 fragmentado de Chrome a MP4 estándar (sin recodificar). |
| `verificar-videos.mjs` | Exige 1080×1920, duración, audio decodificable, reproducción real ≥15 s y un fotograma de control. |
| `servidor.mjs` | Servidor local que sirve el renderizador y guarda los MP4. |
| `capturas/`, `assets/`, `preview/`, `verificacion/` | Capturas originales, assets preparados, fotogramas y frames de verificación. |

### Requisitos

- Windows con Chrome en `C:\Program Files\Google\Chrome\Application\chrome.exe`.
- Node.js 24 (`C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe`).
- Python con Pillow y numpy
  (`C:\Users\aleja\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`).
- No se necesita `ffmpeg`: Chrome graba, Python reempaqueta el MP4 y Chrome
  verifica.

### Regenerar

```powershell
cd C:\Users\aleja\Desktop\REA\predictor\videos-instagram\fuente

# 1) Capturas reales del producto y logo
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' capturar.mjs
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' logo.mjs

# 2) Assets y carruseles
& 'C:\Users\aleja\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' preparar-assets.py
& 'C:\Users\aleja\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' carruseles.py
& 'C:\Users\aleja\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' verificar-carruseles.py

# 3) Audio, fotogramas de control y grabación de los reels
& 'C:\Users\aleja\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' generar-audios.py
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' preview.mjs
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' grabar-todo.mjs
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' verificar-videos.mjs
```

`capturar.mjs`, `logo.mjs`, `preview.mjs`, `grabar-todo.mjs` y `verificar-videos.mjs`
lanzan Chrome: en un sandbox restrictivo hay que ejecutarlos con acceso pleno
(`danger-full-access`). Si cambias el texto o las duraciones de `reels.json`,
vuelve a ejecutar `generar-audios.py` antes de grabar.

### Verificación de esta entrega

- `node verificar-videos.mjs`: **3/3** reels estándar, 1080×1920, con audio y
  reproducción real de al menos 15 s.
  - `reel-01-botsito.mp4`: 20,436 s · 10,99 MB
  - `reel-02-panel-con-reglas.mp4`: 20,216 s · 10,97 MB
  - `reel-03-lo-que-no-hace.mp4`: 24,847 s · 14,24 MB
- `python verificar-carruseles.py`: **OK** · 21 slides 1080×1350, 3 hojas de
  contacto, 3 portadas 1080×1920, 3 reels.
- La landing y el panel del producto no se tocaron. Sus auditorías se ejecutaron
  de nuevo y siguen en verde: panel 196/196, páginas 22/22, bot automático
  40/40, radar 11/11, backend 17/17 + 361 pruebas.
