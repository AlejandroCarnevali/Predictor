// Humo de la sección Educación en Chrome real.
// Comprueba contenido, pestañas, fichas, ausencia de descargas, bloqueo de
// copia y menú contextual, ocultación al imprimir y errores de consola.
// Uso: node auditoria/humo-educacion.mjs
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '..');
const SALIDA = join(RAIZ, 'capturas');
mkdirSync(SALIDA, { recursive: true });
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PUERTO = 4294;
const CDP = 9394;
const DORMIR = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };

const servidor = createServer((req, res) => {
  let ruta = decodeURIComponent(new URL(req.url, 'http://127.0.0.1:' + PUERTO).pathname);
  if (ruta === '/') ruta = '/index.html';
  const archivo = resolve(RAIZ, '.' + ruta);
  if (!archivo.startsWith(RAIZ) || !existsSync(archivo) || !statSync(archivo).isFile()) { res.writeHead(404); res.end('No encontrado'); return; }
  res.writeHead(200, { 'Content-Type': MIME[extname(archivo).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(archivo).pipe(res);
});
await new Promise((ok) => servidor.listen(PUERTO, '127.0.0.1', ok));

const perfil = mkdtempSync(join(tmpdir(), 'predictor-educacion-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
  '--window-size=1600,1200', '--remote-debugging-port=' + CDP, '--user-data-dir=' + perfil, 'about:blank'
], { stdio: 'ignore' });

async function esperarJson(url, intentos = 120) {
  for (let i = 0; i < intentos; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) {}
    await DORMIR(150);
  }
  throw new Error('CDP no respondió');
}
function conectar(wsUrl) {
  return new Promise((ok, mal) => {
    const ws = new WebSocket(wsUrl);
    const pendientes = new Map(); let id = 0; const errores = [];
    ws.addEventListener('open', () => ok({ enviar, cerrar, errores }));
    ws.addEventListener('error', (ev) => mal(new Error('WebSocket: ' + ev.message)));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pendientes.has(msg.id)) {
        const { ok: okk, mal: malm } = pendientes.get(msg.id); pendientes.delete(msg.id);
        if (msg.error) malm(new Error(msg.error.message)); else okk(msg.result);
      }
      if (msg.method === 'Runtime.exceptionThrown') errores.push((msg.params.exceptionDetails.exception || {}).description || 'excepción');
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errores.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
    });
    function enviar(method, params) {
      const mio = ++id;
      return new Promise((okk, malm) => { pendientes.set(mio, { ok: okk, mal: malm }); ws.send(JSON.stringify({ id: mio, method, params: params || {} })); });
    }
    function cerrar() { ws.close(); }
  });
}

let cdp = null;
const chequeos = [];
function check(nombre, ok, extra) {
  chequeos.push({ nombre, ok: Boolean(ok), extra: extra || '' });
  console.log((ok ? '  ok    ' : '  FALLO ') + nombre + (extra ? ' — ' + extra : ''));
}
try {
  await esperarJson('http://127.0.0.1:' + CDP + '/json/version');
  const destinos = await esperarJson('http://127.0.0.1:' + CDP + '/json');
  const pagina = destinos.find((d) => d.type === 'page');
  cdp = await conectar(pagina.webSocketDebuggerUrl);
  await cdp.enviar('Runtime.enable'); await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1100, deviceScaleFactor: 1, mobile: false });
  const evaluar = async (expression, awaitPromise = false) => {
    const r = await cdp.enviar('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
    if (r.exceptionDetails) throw new Error('JS: ' + ((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text));
    return r.result ? r.result.value : undefined;
  };
  const capturar = async (nombre) => {
    const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png', fromSurface: true });
    writeFileSync(join(SALIDA, nombre + '.png'), Buffer.from(shot.data, 'base64'));
    console.log('captura', nombre);
  };

  await cdp.enviar('Page.navigate', { url: 'http://127.0.0.1:' + PUERTO + '/index.html' });
  await DORMIR(700);
  await evaluar(`(() => {
    const vence = new Date(Date.now() + 30 * 86400000).toISOString();
    localStorage.setItem('predictor.cuentas.v1', JSON.stringify({ version: 1, usuarios: [{ id: 'u-edu', nombre: 'Alejandro', correo: 'edu@predictor.test', plan: 'basico', vence, sal: 'x', hash: 'x', salRespuesta: 'x', respuestaHash: 'x', creado: new Date().toISOString(), activaciones: [] }] }));
    sessionStorage.setItem('predictor.sesion.v1', JSON.stringify({ usuarioId: 'u-edu', expira: Date.now() + 86400000 }));
    return true;
  })()`);
  await cdp.enviar('Page.navigate', { url: 'http://127.0.0.1:' + PUERTO + '/predictor.html' });
  for (let i = 0; i < 100; i++) {
    await DORMIR(150);
    try { if (await evaluar(`Boolean(document.querySelector('#panel-educacion .educacion'))`)) break; } catch (e) {}
  }
  await DORMIR(800);

  check('la sección Educación existe y se pinta', await evaluar(`Boolean(document.querySelector('#panel-educacion .educacion'))`));
  check('tiene 4 pestañas', (await evaluar(`document.querySelectorAll('#panel-educacion [data-accion="educacion-tab"]').length`)) === 4);
  check('abre en Patrones de velas con 16 fichas', (await evaluar(`document.querySelectorAll('#panel-educacion details.edu-patron').length`)) === 16);
  check('los diagramas son SVG propios', (await evaluar(`document.querySelectorAll('#panel-educacion svg.edu-svg').length`)) === 16);
  check('sin enlaces, imágenes ni descargas dentro de Educación', (await evaluar(`document.querySelectorAll('#panel-educacion a, #panel-educacion img, #panel-educacion [download]').length`)) === 0);
  check('sin desbordamiento horizontal de la página', await evaluar(`document.documentElement.scrollWidth <= window.innerWidth + 2`), await evaluar(`document.documentElement.scrollWidth + ' / ' + window.innerWidth`));

  // Captura limpia de la sección, con su cabecera y la pestaña inicial.
  await evaluar(`(() => { const el = document.getElementById('panel-educacion'); const y = el.getBoundingClientRect().top + window.scrollY - 86; window.scrollTo(0, Math.max(0, y)); return true; })()`);
  await DORMIR(400);
  await capturar('educacion');

  // Copia bloqueada dentro y permitida fuera.
  const copia = await evaluar(`(() => {
    const nodo = document.querySelector('#panel-educacion .edu-figura');
    const ev = new Event('copy', { bubbles: true, cancelable: true });
    nodo.dispatchEvent(ev);
    const fuera = new Event('copy', { bubbles: true, cancelable: true });
    document.body.dispatchEvent(fuera);
    return JSON.stringify({ dentro: ev.defaultPrevented, fuera: fuera.defaultPrevented });
  })()`);
  const cp = JSON.parse(copia);
  check('copy bloqueado dentro de Educación', cp.dentro === true, copia);
  check('copy no bloqueado fuera de Educación', cp.fuera === false, copia);

  // Pestañas y contenido.
  await evaluar(`document.querySelector('#panel-educacion [data-seccion="graficos"]').click()`);
  await DORMIR(250);
  check('pestaña Patrones gráficos muestra 11 fichas', (await evaluar(`document.querySelectorAll('#panel-educacion details.edu-patron').length`)) === 11);
  check('Patrones gráficos contiene Hombro-cabeza-hombro', await evaluar(`document.querySelector('#panel-educacion').innerText.includes('Hombro-cabeza-hombro')`));

  await evaluar(`document.querySelector('#panel-educacion [data-seccion="riesgo"]').click()`);
  await DORMIR(250);
  check('Control de riesgo contiene tabla y OCO', await evaluar(`(() => { const t = document.querySelector('#panel-educacion').innerText; return t.includes('Relación beneficio/riesgo') && t.includes('OCO') && t.includes('98.9 USDT'); })()`));
  check('Control de riesgo tiene 5 filas de tabla', (await evaluar(`document.querySelectorAll('#panel-educacion .edu-tabla tbody tr').length`)) === 5);

  await evaluar(`document.querySelector('#panel-educacion [data-seccion="estrategias"]').click()`);
  await DORMIR(250);
  check('Estrategias muestra 4 tarjetas', (await evaluar(`document.querySelectorAll('#panel-educacion .edu-estrategia').length`)) === 4);
  check('Estrategias enlaza documento y panel', await evaluar(`document.querySelector('#panel-educacion').innerText.includes('En el documento') && document.querySelector('#panel-educacion').innerText.includes('BB + RSI doble filtro')`));

  await evaluar(`document.querySelector('#panel-educacion [data-seccion="velas"]').click()`);
  await DORMIR(250);
  // Abrir la primera ficha y comprobar que queda abierta tras repintar.
  await evaluar(`document.querySelector('#panel-educacion details.edu-patron summary').click()`);
  await DORMIR(200);
  check('la ficha se abre en el navegador', await evaluar(`document.querySelector('#panel-educacion details.edu-patron').open`));
  await evaluar(`Interfaz.pintar()`);
  await DORMIR(150);
  check('la ficha sigue abierta tras repintar', await evaluar(`document.querySelector('#panel-educacion details.edu-patron').open`));

  // Probar que la Educación se oculta al imprimir.
  await cdp.enviar('Emulation.setEmulatedMedia', { media: 'print' });
  await DORMIR(200);
  check('Educación se oculta en impresión', await evaluar(`getComputedStyle(document.getElementById('panel-educacion')).display === 'none'`));
  await cdp.enviar('Emulation.setEmulatedMedia', { media: '' });

  // Menú contextual bloqueado dentro.
  const menu = await evaluar(`(() => {
    const nodo = document.querySelector('#panel-educacion .edu-figura');
    const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    nodo.dispatchEvent(ev);
    return ev.defaultPrevented;
  })()`);
  check('menú contextual bloqueado dentro de Educación', menu === true);

  check('sin errores de consola', (cdp.errores || []).length === 0, (cdp.errores || []).slice(0, 3).join(' | '));
  const fallos = chequeos.filter((c) => !c.ok);
  console.log('\n' + '─'.repeat(52));
  console.log('Humo de la Educación: ' + (chequeos.length - fallos.length) + '/' + chequeos.length + ' comprobaciones');
  console.log('Captura: ' + join(SALIDA, 'educacion.png'));
  console.log('─'.repeat(52));
  if (fallos.length) process.exitCode = 1;
  cdp.cerrar();
} catch (e) {
  console.error('FALLO', e.message);
  process.exitCode = 1;
} finally {
  try { chrome.kill(); } catch (e) {}
  await DORMIR(500);
  try { rmSync(perfil, { recursive: true, force: true }); } catch (e) {}
  await new Promise((ok) => servidor.close(ok));
}
