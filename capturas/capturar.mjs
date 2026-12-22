// Genera las capturas de verificación con Chrome headless vía CDP.
//
// Uso:  node capturas/capturar.mjs <ancho> <alto> <oscuro|claro|demo|backtest|completo|noticias|simple|sol|muro> <salida.png> [pagina.html]
// Ej.:  node capturas/capturar.mjs 1600 1150 oscuro capturas/panel.png
//       node capturas/capturar.mjs 1600 1150 sol capturas/panel.png
//       node capturas/capturar.mjs 1600 1000 muro capturas/muro.png
//       node capturas/capturar.mjs 1600 1200 simple capturas/landing.png index.html
//       node capturas/capturar.mjs 1600 1500 backtest capturas/backtest.png
//       node capturas/capturar.mjs 1600 1100 completo capturas/panel-completo.png
//       node capturas/capturar.mjs 1600 900 noticias capturas/noticias.png
//       node capturas/capturar.mjs 420 900 movil capturas/movil.png
//
// Requiere Chrome instalado y permiso para crear canales con nombre: dentro de
// un sandbox restrictivo Chrome no arranca ("Acceso denegado" en mojo).
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const [ancho = '1600', alto = '1100', modo = 'oscuro', salida = join(aqui, 'panel.png'), paginaHtml = 'predictor.html'] = process.argv.slice(2);
const [rutaHtml, consulta] = paginaHtml.split('?');
const pagina = resolve(aqui, '..', rutaHtml) + (consulta ? '?' + consulta : '');
const puerto = 9500 + Math.floor(Math.random() * 90);
const perfil = mkdtempSync(join(tmpdir(), 'predictor-shot-'));

const argumentos = [
  '--headless=new', '--no-sandbox', '--disable-breakpad', '--disable-crash-reporter',
  '--disable-gpu', '--hide-scrollbars', '--window-size=' + ancho + ',' + alto,
  '--remote-debugging-port=' + puerto, '--user-data-dir=' + perfil
];
if (modo === 'demo') argumentos.push('--host-resolver-rules=MAP * ~NOTFOUND');
argumentos.push('file:///' + pagina.replace(/\\/g, '/'));

const proceso = spawn(CHROME, argumentos, { stdio: 'ignore' });
const dormir = (ms) => new Promise((listo) => setTimeout(listo, ms));

let url = null;
for (let i = 0; i < 40 && !url; i += 1) {
  try {
    const r = await fetch('http://127.0.0.1:' + puerto + '/json');
    const lista = await r.json();
    const objetivo = lista.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (objetivo) url = objetivo.webSocketDebuggerUrl;
  } catch (e) { /* Chrome todavía arrancando */ }
  if (!url) await dormir(300);
}
if (!url) {
  console.error('Chrome no expuso ninguna página. ¿Está instalado y sin sandbox?');
  process.exit(1);
}

const ws = new WebSocket(url);
await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; });

let secuencia = 0;
const pendientes = new Map();
const errores = [];
ws.onmessage = (evento) => {
  const m = JSON.parse(evento.data);
  if (m.id && pendientes.has(m.id)) { pendientes.get(m.id)(m); pendientes.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') {
    errores.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errores.push('CONSOLA: ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  }
};
const enviar = (method, params = {}) => {
  secuencia += 1;
  const actual = secuencia;
  return new Promise((ok) => { pendientes.set(actual, ok); ws.send(JSON.stringify({ id: actual, method, params })); });
};

await enviar('Runtime.enable');
await enviar('Page.enable');
if (Number(ancho) <= 500) {
  await enviar('Emulation.setDeviceMetricsOverride', {
    width: Number(ancho), height: Number(alto), deviceScaleFactor: 1, mobile: true
  });
}
await dormir(7000);

const evaluar = async (expression) => {
  const r = await enviar('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
};

// El panel exige sesión: si redirigió al acceso, se crea una cuenta y se vuelve.
const esPanel = rutaHtml.indexOf('predictor.html') !== -1;
const enPanel = await evaluar('typeof Interfaz !== "undefined"');
if (esPanel && !enPanel) {
  await evaluar(`Cuenta.registrar({nombre:'Ana Pérez',correo:'ana@ejemplo.com',clave:'Clave1234',repetida:'Clave1234',pregunta:'¿Ciudad donde naciste?',respuesta:'Caracas'})`);
  await dormir(400);
  await evaluar("location.href = 'predictor.html'");
  await dormir(7000);
}

if (modo === 'claro' || modo === 'solclaro') {
  await enviar('Runtime.evaluate', { expression: 'typeof Interfaz !== "undefined" && Interfaz.estado.tema === "oscuro" && Interfaz.Acciones.tema()', returnByValue: true });
  await dormir(900);
}
if (modo === 'demo') {
  await enviar('Runtime.evaluate', { expression: 'document.querySelector(\'[data-accion="demo"]\').click()' });
  await dormir(2500);
}
if (modo === 'sol' || modo === 'solclaro') {
  await evaluar("document.querySelector('[data-accion=\"par\"][data-par=\"SOL/USDT\"]').click()");
  await dormir(1200);
  await evaluar("document.querySelector('[data-accion=\"marco\"][data-marco=\"1h\"]').click()");
  await dormir(6500);
}
if (modo === 'muro') {
  await evaluar(`(() => {
    const k = 'predictor.cuentas.v1';
    const d = JSON.parse(localStorage.getItem(k));
    d.usuarios[0].vence = '2020-01-01T00:00:00.000Z';
    localStorage.setItem(k, JSON.stringify(d));
    location.reload();
    return 1;
  })()`);
  await dormir(4500);
}
if (modo === 'backtest' || modo === 'completo') {
  await evaluar('document.querySelector(\'[data-accion="backtest"]\').click()');
  await dormir(8000);
  if (modo === 'backtest') {
    await evaluar("document.querySelector('#panel-backtest').scrollIntoView({ block: 'start' })");
    await dormir(700);
  }
}
if (modo === 'noticias') {
  await evaluar("document.querySelector('#panel-noticias').scrollIntoView({ block: 'center' })");
  await dormir(2000);
}

// En el panel se espera a que las noticias del día hayan llegado antes de capturar.
if (esPanel && modo !== 'demo') {
  for (let i = 0; i < 12; i += 1) {
    const listo = await evaluar("typeof Interfaz !== 'undefined' && Interfaz.estado.noticias && Interfaz.estado.noticias.items.length >= 1");
    if (listo) break;
    await dormir(1000);
  }
  if (modo === 'noticias') {
    await evaluar("document.querySelector('#panel-noticias').scrollIntoView({ block: 'center' })");
    await dormir(600);
  }
}

const estado = await enviar('Runtime.evaluate', {
  expression: 'JSON.stringify({velas: (typeof Interfaz !== "undefined" ? Interfaz.estado.velas.length : null), tema: (typeof Interfaz !== "undefined" ? Interfaz.estado.tema : null), precio: (typeof Interfaz !== "undefined" ? Interfaz.estado.precioEnVivo : null), usuario: (typeof Interfaz !== "undefined" && Interfaz.estado.usuario ? Interfaz.estado.usuario.nombre : null), noticias: (typeof Interfaz !== "undefined" && Interfaz.estado.noticias ? Interfaz.estado.noticias.items.length : null), backtest: (typeof Interfaz !== "undefined" && Interfaz.estado.backtest ? Interfaz.estado.backtest.filas.map(function (f) { return f.id + ":" + f.metricas.total; }).join(",") : null)})',
  returnByValue: true
});

let parametrosCaptura = { format: 'png' };
if (modo === 'completo') {
  const metricas = await enviar('Page.getLayoutMetrics');
  const tam = metricas.result.cssContentSize || metricas.result.contentSize;
  parametrosCaptura = {
    format: 'png',
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width: Math.ceil(tam.width), height: Math.ceil(tam.height), scale: 1 }
  };
}
const captura = await enviar('Page.captureScreenshot', parametrosCaptura);
writeFileSync(salida, Buffer.from(captura.result.data, 'base64'));

console.log(salida + ' · ' + estado.result.result.value + ' · errores: ' + errores.length);
errores.slice(0, 4).forEach((e) => console.log(' · ' + e));
ws.close();
proceso.kill();
process.exit(errores.length ? 1 : 0);
