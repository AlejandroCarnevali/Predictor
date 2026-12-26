# Predictor Cripto

> **Términos y condiciones:** [documento legal](TERMINOS-Y-CONDICIONES.md) · [versión pública para imprimir](terminos.html). Versión 1.0, vigente desde el 18/12/2026. Los términos del bot automático están en [Predictor Automático](../predictor-automatico/TERMINOS-Y-CONDICIONES.md).

Panel de trading algorítmico con un **gráfico profesional propio**, velas de Binance,
doce marcos, cuatro estrategias técnicas, dibujos, indicadores, alertas, noticias
cripto del día, backtest con comisiones, cuentas de usuario y suscripciones. Todo
en archivos estáticos: sin servidor, sin dependencias y sin proceso de compilación
externo. **No pide claves de API ni se conecta a cuentas de exchange**: solo lee
datos públicos.

**© 2026 Alejandro Carnevali · Todos los derechos reservados.**

```powershell
.\abrir-predictor.cmd        # abre la landing (index.html)
```

---

## 1. Las páginas

| Archivo | Qué es |
|---|---|
| `index.html` | **Landing** comercial: propuesta, funciones, cómo funciona, precios, preguntas y llamadas a la acción. Sin JavaScript. Contacto por **Telegram** con botón flotante, en el cierre y en el pie (enlace externo, sin scripts). |
| `acceso.html` | **Registro, ingreso y recuperación** de clave, con las tres pestañas. |
| `predictor.html` | **Panel**: gráfico, estrategias, señales, **Botsito** (lectura y chat en vivo), motor de análisis, noticias, backtest y diario. Exige sesión. |
| `automatico.html` | **Panel del bot automático**: cuando se sirve desde Predictor lee la simulación en la nube de GitHub Actions; con el motor local habla con `predictor-automatico` por `127.0.0.1:8790`. |
| `manual.html` | **Manual del usuario**: 17 secciones con capturas, pasos, tablas, glosario y solución de problemas. Sin JavaScript y con estilos de impresión. |

Flujo: landing → crear cuenta (14 días de prueba) → panel → al vencer, muro de
planes → solicitar → aprobación del master → panel. La cuenta del autor es
master ilimitada. «Salir» cierra la sesión y vuelve al acceso.

## 2. Qué hace el panel

| Bloque | Contenido |
|---|---|
| Cinta | 20 pares USDT con precio y variación 20 h; REST + WebSocket; búsqueda, pares añadidos y favoritos |
| Gráfico | Canvas propio: 5 tipos, 12 marcos, 5 superpuestos, 5 osciladores, zoom, paneo, cruz, escala logarítmica y captura PNG |
| Dibujos | Línea horizontal, tendencia, rectángulo, Fibonacci, medición, selección y borrado; se guardan por par |
| Alertas | Precio o RSI, cruce arriba/abajo, aviso en el panel y lista de disparadas; se guardan en el navegador |
| Estrategias | BB + RSI, cruce de EMA, momentum de 3 velas y BB + RSI de doble filtro |
| Parámetros | Cada estrategia expone sus longitudes y umbrales con controles |
| Riesgo | Toma de ganancias y límite de pérdida en %; modo espejo para cortos |
| Señales | Últimas tres (o historial completo) con motivo, precio y niveles |
| Botsito | Asistente en la columna derecha: indicación, fuerza, entrada/stop/objetivo, razones y aviso legal; confirma con las tendencias de 1h y 4h. **Chat que responde en vivo**: precios, análisis de cualquier par, tendencias, mercado, subidas/bajadas, miedo y codicia, noticias e indicadores |
| Oportunidades | **Top 10 cada 5 minutos**: Botsito escanea los pares del panel y publica los diez con más fuerza, con señal, precio, 24 h, tendencia y marco |
| Radar | Mapa de los veinte pares con su variación de 24 h; un clic abre el par en el gráfico |
| Calculadora | Tamaño de posición según capital, riesgo y distancia del stop; muestra la pérdida y el stop si entras ahora |
| Motor | Lectura explicable con 8 factores y confianza 50–95 |
| Predicción | Sesgo, confianza, TP/SL, soporte/resistencia; Telegram solo master; guardar |
| Backtest | Las cuatro estrategias sobre 1000 velas, con tabla y curva de capital |
| Educación | Cuatro pestañas de solo lectura: 16 patrones de velas, 11 patrones gráficos, control de riesgo (con tabla de beneficio/riesgo y ejemplo OCO) y las cuatro estrategias. Diagramas SVG propios; sin descargas, copia ni impresión |
| Noticias | Las tres noticias cripto principales del día desde CriptoNoticias (respaldo Cointelegraph), con fuente, hora, autor y enlace |
| Diario | Persistente en `localStorage`, con borrado por fila |
| Cuenta | Ficha con nombre, plan, días restantes, «Plan» y «Salir» |

> **Protección de Educación.** La tarjeta de solo lectura no incluye archivos, enlaces ni botones de descarga; bloquea copia, arrastre, menú contextual e impresión y sus diagramas son SVG propios. Es una protección de interfaz: al ser una página estática, el HTML/JS sigue siendo visible con las herramientas del navegador; no sustituye un DRM ni un servidor de contenidos.

### 2.1 Gráfico profesional

El gráfico se dibuja en canvas, sin librerías. La barra superior permite elegir
entre **velas, barras OHLC, línea, área y Heikin Ashi**; **SMA 20, EMA 50, EMA 200,
Bollinger (20, 2) y VWAP**; y un oscilador entre **volumen, RSI (10), MACD
(12, 26, 9), estocástico (10, 3, 3) y ATR (10)**. Las plantillas Tendencia,
Reversión, Limpio y Momento encienden varias piezas a la vez.

La rueda hace zoom sobre el cursor, arrastrar desplaza, el doble clic recentra y
la tecla `0` vuelve a la vista inicial. La cruz dibuja las etiquetas de precio y
hora, la leyenda muestra OHLC, variación, volumen y los indicadores activos, y la
regla (`M`) mide porcentaje, velas y tiempo entre dos puntos. Los dibujos
(horizontal, tendencia, rectángulo y Fibonacci) se seleccionan y se borran con
`Supr`; se guardan por par en `localStorage`. La cámara descarga una captura del
precio y del oscilador.

El buscador acepta `SOL/USDT`, `SOLUSDT` y el prefijo de un enlace público como
`KUCOIN:SOLUSDT`, que se resuelve al par **SOL/USDT**; los precios siguen siendo
públicos de **Binance** (no se consulta KuCoin). Los favoritos y los pares
añadidos se conservan al recargar.

Las alertas se revisan con cada tick de la cinta (precio) o con cada vela cerrada
(RSI); solo se disparan al **cruzar** el nivel en la dirección elegida, avisan
dentro del panel y quedan registradas con hora y valor. No envían correo, SMS ni
Telegram automático.

> **Sin área de API.** La versión anterior permitía pegar una clave de Binance
> para consultar saldos. Se retiró por completo: el panel no pide credenciales,
> no firma peticiones privadas y no guarda claves. Solo usa la API pública de
> mercado (velas, precios y tickers).

## 3. Backtest

`src/backtest.js` recorre velas cerradas y aplica una posición a la vez:

1. la señal se ejecuta en la **apertura de la vela siguiente**;
2. se aplica **deslizamiento** (0,02 % por lado) y **comisión** (0,1 % por lado);
3. la salida ocurre por **objetivo**, **stop**, **señal contraria** o **40 velas**;
4. si en la misma vela se tocan stop y objetivo, se asume el stop (conservador).

Devuelve operaciones, curva de capital y métricas: total, acierto, factor de
beneficio, expectativa, caída máxima, retorno, mejor, peor, barras medias,
largos y cortos. La tabla compara las cuatro estrategias con los parámetros
vigentes y resalta la de mayor retorno.

## 4. Noticias del día

`src/noticias.js` lee el feed público de **CriptoNoticias** y, si falla, el de
**Cointelegraph**. La consulta pasa por el puente `rss2json`, que entrega JSON
con CORS abierto: es la forma de leer un RSS desde una página estática abierta
incluso con `file://`.

| Paso | Qué ocurre |
|---|---|
| Consulta | `GET api.rss2json.com/v1/api.json?rss_url=<feed>&count=12`, con 12 s de espera |
| Limpieza | Se quitan etiquetas HTML, se decodifican entidades y el resumen se recorta a 220 caracteres |
| Orden | Del más nuevo al más viejo, sin enlaces ni títulos repetidos |
| Selección | Primero las de **hoy**; si el día aún no tiene tres, se completan con las más recientes |
| Caché | Los titulares se guardan en `localStorage` bajo `predictor.noticias.v1` |
| Sin red | Se muestran los guardados con la etiqueta «Sin conexión»; si nunca hubo lectura, se ofrece «Reintentar» |

El bloque muestra número, titular enlazado (pestaña nueva, `rel="noopener
noreferrer"`), resumen, fuente, hora relativa y autor. El botón **Actualizar**
vuelve a leer el feed. Las noticias **no entran** en el motor de señales: son
contexto, no una variable del cálculo.

## 5. Cuentas y suscripciones

| Tema | Decisión |
|---|---|
| Claves | PBKDF2-SHA256, 120 000 iteraciones y sal de 16 bytes; nunca se guardan en claro |
| Sesión | 12 horas, en `sessionStorage`, se invalida al cerrar sesión |
| Recuperación | Pregunta secreta con respuesta también derivada con PBKDF2 |
| Planes | Prueba 14 días · Básico US$ 19/30 d · Pro US$ 49/30 d |
| Vencimiento | El panel se bloquea con el muro de planes; los datos no se tocan |
| Activación | **Simulada**: no hay pasarela de pago conectada (se avisa en pantalla) |
| Aprobación | Las cuentas normales **solicitan** el plan; el master lo aprueba o rechaza desde «Solicitudes» |
| Telegram manual | El botón «Enviar a Telegram» de la predicción queda reservado a la cuenta master |
| Autor/master | La cuenta del autor tiene acceso **ilimitado**: nunca vence ni necesita plan |
| Alcance | La cuenta vive en **este navegador**; no hay servidor ni sincronización |

El muro también ofrece «Cerrar sesión» y explica que, al conectar una pasarela,
esa misma pantalla sirve para cobrar. La cuenta del autor se reconoce por la
constante `CUENTAS_AUTOR`; las demás cuentas normales no pueden activar un plan
directamente. Al abrir el muro ven un botón «Solicitar» y, cuando el master inicia
sesión en el mismo navegador, ve la solicitud en su botón «Solicitudes». Desde
allí la aprueba o la rechaza. La aprobación es local a las cuentas de ese
navegador; para clientes en otros equipos habrá que conectar la Central de
Suscripciones o un backend equivalente.

## 6. Diferencias con el app original

El original se analizó a partir del código exportado (`../aistudio-app/`). La
reconstrucción es **funcionalmente equivalente, no una copia**: código, diseño,
textos y arquitectura son propios.

| Aspecto | Original | Aquí |
|---|---|---|
| «IA» | Texto fijo y confianza aleatoria | Motor determinista de reglas con motivos numéricos |
| Miedo y codicia | Valor fijo `72` | API pública de alternative.me |
| Cinta | Solo WebSocket | REST + WebSocket, arranca poblada |
| Vela en curso | Contaminaba los indicadores | Se descarta: solo velas cerradas |
| Diario | Solo memoria | Persistente |
| Backtest | No existía | Motor propio con costes y curva |
| Cuentas | No existían | Registro, sesión, recuperación y planes |
| Gráficos | 2 librerías | Canvas propio |

No se ejecuta ninguna orden de compra o venta. El panel **no opera**.

## 7. Arquitectura y construcción

```
predictor/
├── index.html               ← landing (estática, escrita a mano)
├── manual.html              ← manual del usuario (estático, imprimible)
├── acceso.html              ← generada por build.mjs
├── predictor.html           ← panel (generado)
├── automatico.html          ← panel del bot automático (generado)
├── api/[...ruta].js         ← API en la nube que sirve el estado al panel
├── automatizacion/automatico_nube.py ← simulación en papel para GitHub Actions
├── .github/workflows/automatico-nube.yml ← ejecución programada del bot
├── logo.svg                 ← marca: velas ascendentes + flecha de predicción
├── build.mjs                ← ensambla las dos páginas
├── src/
│   ├── plantilla.html       ← esqueleto del panel
│   ├── acceso-plantilla.html← esqueleto del acceso
│   ├── estilos.css          ← temas oscuro/claro, maqueta y formularios
│   ├── panel.js             ← indicadores, estrategias, niveles, motor, datos y pares
│   ├── grafico.js           ← tipos, indicadores de la vista, dibujos, alertas y geometría
│   ├── backtest.js          ← motor de backtest
│   ├── noticias.js          ← feed de noticias, limpieza, selección y caché
│   ├── cuenta.js            ← cuentas, sesión y suscripción
│   ├── dibujo.js            ← canvas del precio, osciladores, dibujos y puntero
│   ├── educacion.js         ← contenido de la sección Educación (datos y fichas)
│   ├── interfaz.js          ← estado, vistas, acciones y eventos
│   ├── automatico.js        ← lógica del panel del bot automático
│   ├── automatico.css       ← estilos propios del panel automático
│   └── acceso.js            ← lógica de las tres pestañas
├── auditoria/
│   ├── auditar-predictor.mjs← 196 pruebas del panel
│   ├── auditar-paginas.mjs  ← 22 pruebas de landing, acceso, manual y panel
│   ├── auditar-automatico.mjs ← 40 pruebas del panel automático (DOM simulado)
│   ├── auditar-radar.mjs    ← 11 pruebas del reporte TP/stop
│   ├── humo-navegador.mjs   ← 28 comprobaciones en Chrome real
│   ├── humo-grafico.mjs     ← 19 comprobaciones del gráfico en Chrome real
│   └── humo-educacion.mjs   ← 19 comprobaciones de Educación en Chrome real
└── capturas/
    ├── capturar.mjs         ← capturas con Chrome headless + CDP
    └── *.png
```

```powershell
node build.mjs
```

## 8. Puerta de calidad

```powershell
node build.mjs
node auditoria/auditar-predictor.mjs   # 196/196
node auditoria/auditar-paginas.mjs     # 22/22
node auditoria/auditar-automatico.mjs  # 40/40 (sin navegador)
node auditoria/auditar-radar.mjs       # 11/11 (reporte por TP/stop)
node auditoria/humo-navegador.mjs      # 28/28 en Chrome real
node auditoria/humo-grafico.mjs        # 19/19 en Chrome real (sin red)
node auditoria/humo-educacion.mjs      # 19/19 en Chrome real
```

La auditoría del panel ejecuta el `<script>` en un contexto aislado y comprueba
indicadores contra fixtures, las cuatro estrategias, TP/SL, el motor (incluido
el determinismo), el formato es-VE, el almacén, las cuentas (PBKDF2, sesión,
recuperación, planes), el backtest (objetivo, stop, costes, tiempo, métricas), el
feed de noticias (URL, limpieza, fechas, selección, respaldo, caché y vistas), el
**gráfico** (pares, doce marcos, Heikin Ashi, MACD, estocástico, VWAP, geometría,
dibujos, Fibonacci, alertas, captura y persistencia), la **Educación** (16 patrones
de velas, 11 patrones gráficos, control de riesgo, estrategias, pestañas, fichas y
bloqueo de copia/impresión) y el arranque completo sobre un DOM simulado, incluido
el dibujo en canvas.

La de páginas revisa estructura, enlaces, precios, avisos legales, recursos
locales, que `?modo=registro` abra de verdad la pestaña de registro y que el
manual exista, esté completo, no cargue nada remoto y enlace las tres páginas.

Además se ejecuta un humo real en Chrome (28 comprobaciones): landing → registro
→ panel → noticias del día → backtest → salir → entrar → recuperación → vencer
→ muro → activar → manual. El humo del gráfico (19 comprobaciones, sin red) abre
el modo demostración y comprueba la barra, los tipos, los osciladores, un dibujo
hecho con dos clics, el paneo, la rueda, el formulario de alertas y la captura.
El humo de la Educación (19 comprobaciones) abre el panel, cambia las cuatro
pestañas, comprueba los 16 y 11 patrones, la tabla de riesgo, las estrategias, el
bloqueo de copia y menú contextual y la ocultación al imprimir.

## 9. Capturas

En `capturas/`, tomadas con Chrome headless vía CDP y 0 errores de consola:

- `landing.png` y `landing-movil.png` — la landing;
- `acceso.png` — registro abierto desde el CTA;
- `panel.png` — panel con cuenta y datos reales (sin el área de API);
- `grafico-profesional.png` — Heikin Ashi, medias, RSI, tendencia dibujada y alerta;
- `educacion.png` — la sección Educación con sus cuatro pestañas y los patrones de velas;
- `noticias.png` — las tres noticias del día con fuente, hora y autor;
- `panel-completo.png` — página completa con el backtest corrido;
- `backtest.png` — tabla y curva de capital;
- `muro.png` — muro de planes al vencer;
- `claro.png`, `movil.png`, `demo.png` — tema claro, móvil y modo sin red.

## 10. Límites conocidos

| Límite | Efecto |
|---|---|
| Cuenta local | Vive en el navegador; no viaja entre equipos ni se recupera sin la pregunta secreta |
| Cobro simulado | No hay pasarela: activar no cobra. Conectar Stripe/MercadoPago es trabajo pendiente |
| Necesita internet | Sin red avisa y ofrece modo demostración con velas sintéticas y los titulares guardados |
| Bloqueo geográfico | Si Binance responde 451, se usa el mismo aviso |
| Noticias | Dependen del feed de CriptoNoticias y del puente rss2json; con el feed caído se usan los titulares guardados |
| Sin ejecución de órdenes | Es un panel de lectura, a propósito |
| Dibujos y alertas locales | Viven en `localStorage`; no viajan a otro equipo ni se envían a un exchange |
| Sin backtesting intradía | Usa velas cerradas del marco elegido, sin datos de tick |
| No es asesoría financiera | Las reglas técnicas no predicen el mercado |

## 11. Límite legal

Producto propio. La app de AI Studio que sirvió de referencia es del autor y se
estudió a partir de su export; no se reutilizó su código ni sus dependencias.
Los datos son públicos (Binance, alternative.me y CriptoNoticias). El nombre, el
logo, los textos y el diseño son originales.

El **gráfico profesional** se inspiró en funciones estándar de análisis técnico y
en un enlace público de TradingView con el par `KUCOIN:SOLUSDT`. No se copió
código, diseño, textos ni marca de TradingView; no hay afiliación, patrocinio ni
licencia. El enlace solo se usó para identificar funciones y el par de ejemplo; los
precios siguen viniendo de la API pública de Binance.

## 12. Contenido para Instagram

La carpeta [`videos-instagram/`](videos-instagram/README.md) reúne **3 reels**
verticales (1080×1920, 30 fps, H.264/AAC) y **3 carruseles** de 7 slides
(1080×1350) sobre Predictor Cripto y Botsito, con portadas y hojas de contacto.
Los textos, hashtags, orden y textos alternativos para publicar están en
[`videos-instagram/PUBLICACION.md`](videos-instagram/PUBLICACION.md).

Es material de marketing: no forma parte del panel ni de sus auditorías. Las
capturas son reales (sesión de prueba, datos públicos en vivo) y no se modificó
el producto. Se regenera con los scripts de `videos-instagram/fuente/` (Chrome,
Node 24 y Python con Pillow/numpy; no hace falta ffmpeg) y se verifica desde
`videos-instagram/fuente/` con `node verificar-videos.mjs` (3/3) y
`python verificar-carruseles.py` (21 slides, 3 hojas, 3 portadas).

## 13. Radar de Telegram (20 pares)

El flujo [`.github/workflows/telegram.yml`](.github/workflows/telegram.yml)
corre en GitHub Actions (cada 15 minutos y también a mano) sin depender de que el
navegador o el PC estén encendidos. El script
[`automatizacion/telegram_radar.mjs`](automatizacion/telegram_radar.mjs) escanea
los **20 pares activos** de `Panel.PARES` en 15m con la lectura multi-marco de
Botsito (15m, 1h y 4h) y los ordena por fuerza. **Solo se envían las señales
claras (Comprar/Vender) con fuerza mayor a 65/100**; las de 65 o menos se
descartan del mensaje y del reporte. El mensaje lista esas señales en un bloque
monoespaciado y detalla la entrada, el Stop y el Objetivo de las cinco nuevas de
mayor confianza.
Ya no consulta el motor `Predictor-Automatico` ni envía bloques exclusivos de
BTC/USDT o LTC/USDT; ambos se escanean como un par más.

**MATIC/USDT fue sustituido por POL/USDT** porque Binance deslistó MATIC y
devolvía velas de 2024. Además, el radar descarga cada par con su última vela y
descarta cualquier lectura con datos de más de dos horas, para no emitir señales
atrasadas.

**Una predicción abierta bloquea su par.** El radar guarda en `aciertos.json` un
registro `abiertas` por par con la entrada, el Stop y el Objetivo. Mientras esté
abierta, el par aparece como «En curso» en el listado y no se reenvía como señal
nueva; se libera cuando una vela cerrada posterior a la emisión toca su Stop o su
Objetivo (si una misma vela toca ambos, se toma el Stop). No hay cierre por
tiempo: si no toca ninguno, el par sigue abierto. Las señales nuevas de otros
pares continúan saliendo. El reporte de aciertos mide el primer toque de Stop u
Objetivo con un tope de 48 h; el control de reenvío de Telegram no cambia.

Envía el resumen al chat privado de Telegram configurado. Los secretos viven en
GitHub Actions como `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`; nunca se escriben
en el repositorio. El reporte de aciertos se guarda en la rama
`telegram-estado`. Para probar sin enviar:

```powershell
$env:DRY_RUN = '1'
$env:RADAR_ESTADO_DIR = 'C:\ruta\para\el\estado'
node automatizacion\telegram_radar.mjs
```

Telegram no permite color por palabra en el texto de un bot; para distinguir las
acciones y los niveles, el mensaje usa marcadores de color y negritas:
- 🟢 **Comprar** y 🔴 **Vender** (⚪ **Esperar**);
- 🔵 **Entrada**, 🔴 **Stop** y 🟢 **Objetivo**.

En canales y grupos el bot envía el mensaje con `protect_content: true`: Telegram
bloquea reenvío, guardado, copia y captura en los clientes oficiales para ese
mensaje. La API no permite una excepción por usuario; para que el dueño conserve
una copia libre, se puede definir el secreto `TELEGRAM_OWNER_CHAT_ID` con su chat
privado. El bot enviará una copia sin protección y silenciosa a ese chat, y la
versión protegida al canal. Esa copia debe ir a un chat privado, nunca a otro canal.
Ninguna API puede impedir una foto tomada con otra cámara; la protección cubre el
mensaje dentro de Telegram.

El botón «Enviar a Telegram» del panel sigue siendo un enlace de compartir
manual y quedó reservado a la cuenta master; las demás cuentas no lo ven ni pueden
invocarlo. El radar automático es independiente. Los mensajes son informativos y no
son asesoría financiera ni promesa de rendimiento.

## 14. Bot automático en la nube (simulación)

El panel del bot está incrustado en la sección **Bot automático** del panel
principal (`predictor.html`), pero **el acceso y la sección están ocultos
temporalmente** para los perfiles con el atributo `hidden`; el código sigue ahí
para reactivarlo. La landing ya no lo anuncia ni lo enlaza. La cabecera del panel
tiene un acceso directo y el iframe ajusta su altura al contenido. Tampoco
depende de tu PC para mostrar la simulación. El
flujo [`.github/workflows/automatico-nube.yml`](.github/workflows/automatico-nube.yml)
corre en GitHub Actions, ejecuta los cinco bots en modo **papel** con datos
públicos de Binance y publica el estado en la rama `automatico-nube` del
repositorio. La API [`api/[...ruta].js`](api/%5B...ruta%5D.js) lee ese estado y
responde en `/api/*` con la misma forma que el servidor local.

- **Sin claves ni órdenes reales.** El script
  [`automatizacion/automatico_nube.py`](automatizacion/automatico_nube.py) elimina
  las variables de Binance del entorno y ejecuta solo `paper`.
- **Selección y simulación por usuario en la nube.** En «Elegir bot» hay un
  selector para cada uno de los cinco bots con los 20 pares. Cada cuenta local de
  Predictor usa su propio ID (la API guarda solo su hash) y guarda su selección
  en `usuarios` de `pares.json` en la rama `automatico-config`. El flujo corre
  los cinco bots con una cartera y un estado propios en
  `estado/usuarios/<hash>/automatico.json`; mientras ese estado no existe, el
  panel muestra la simulación base. El guardado no pide token en el navegador:
  la API lo hace en GitHub con el token del servidor configurado en Vercel para
  **Production**. Se admiten `PREDICTOR_GITHUB_TOKEN`, `GITHUB_TOKEN`, `GH_TOKEN`
  o `GITHUB_PAT`, con permiso `Contents: Read and write` sobre Predictor.
  El cambio se aplica en la siguiente corrida. Cada usuario agrega cinco bots a
  la corrida; por ahora se ejecutan en serie. La separación por usuario se apoya
  en el ID local de la cuenta; todavía no es una autenticación de servidor de la
  Central.
- **Solo lectura operativa.** El panel oculta encender, detener, freno, cierre y
  reinicio. Las rutas de control no están habilitadas en la nube; esta fase no
  opera.
- **Cada 5 minutos (UTC).** GitHub puede retrasar o agrupar el cron; no es un
  proceso continuo. Además se refresca cuando termina el radar de Telegram
  (`workflow_run`), que sirve de respaldo. Para dinero real hace falta un servidor
  siempre encendido.
- **Rama de estado.** `automatico-nube` guarda `estado/automatico.json`, la cartera
  simulada y los diarios; cada ejecución reemplaza un único commit para no inflar
  el repositorio.
- **Datos visibles.** El estado incluye los bots, la lectura de Botsito, el diario
  y el backtest precalculado. El chat libre de Botsito no está disponible en la
  nube; sí la lectura actual.

## 15. Reporte de aciertos

La sección **Reporte de aciertos** del panel principal (`#panel-aciertos`) lee
`/api/aciertos`, que sirve el estado de la rama `telegram-estado`. El radar
registra únicamente las señales claras (Comprar/Vender) con **fuerza mayor a
65/100** de los 20 pares; las de 65 o menos se descartan. No se duplica una señal
mientras siga pendiente la misma combinación de par y dirección. El resultado es
el **primer toque de objetivo o stop** de una vela cerrada posterior a la
emisión:

- **acierto** si primero toca el objetivo;
- **fallo** si primero toca el stop;
- si una misma vela toca ambos, se cuenta **stop** (criterio conservador);
- si no toca ninguno en **48 h**, queda **sin cierre** y no entra en la tasa.

Muestra = aciertos + fallos. La tasa es aciertos / muestra, con un intervalo de
confianza de Wilson al 95 %. El panel muestra **Aciertos, Fallos, Tasa, Muestra,
En curso y Sin cierre**; la tasa global lleva `n` y, con menos de 30 cierres, se
marca como preliminar. La tarjeta de última hora anterior (cierre a una hora) se
descartó: el reporte se reinició al cambiar el criterio, pero las predicciones
`abiertas` de Telegram se conservaron para no reenviar un par que ya tiene una
señal en curso.

**Muestra histórica inicial.** Las 15 señales del reporte anterior (medición a
una hora) se recalcularon con velas públicas de 15m y el mismo criterio TP/stop,
y se incluyen en el nuevo reporte con el aviso «Muestra histórica». No son
señales nuevas de Telegram; las que sigan abiertas continúan en `pendientes`.

Además:

- **Línea base «Siempre compra»:** misma señal y mismas distancias de stop y
  objetivo, operando siempre al alza (para las ventas se espejan las distancias),
  con el mismo tope de 48 h. Se muestran su muestra, tasa e intervalo; su muestra
  puede no coincidir con la del sistema porque cada regla resuelve cuando toca
  sus propios niveles.
- **Calibración por tramos de fuerza:** `66–70`, `71–80` y `81–100`. Cada tramo
  muestra muestra, aciertos, fallos, tasa e intervalo solo cuando acumula al
  menos **10 cierres**; con menos se ve «—» para no sacar conclusiones de
  muestras mínimas.
- **Últimas señales:** conserva las columnas Emitida, Par, Señal, Nivel
  (`fuerza/100`) y Confianza, y el resultado indica `Acertó · objetivo`,
  `Falló · stop`, `Sin cierre` o `En curso`.
- **Por par:** señales, muestra, aciertos, fallos y tasa. Un empate ya no existe:
  las reglas nuevas solo comparan niveles.

El toque de niveles no descuenta comisiones ni deslizamiento. El control de
reenvío de Telegram sigue **sin tope de tiempo**: una operación puede quedar
«En curso» más de 48 h mientras el reporte de aciertos ya la cerró como «sin
cierre». El reporte no se edita a mano; se llena con las corridas reales, se
refresca cada 5 minutos y ofrece «Actualizar reporte». La rama de estado se
reemplaza con un único commit por ejecución, igual que `automatico-nube`.

