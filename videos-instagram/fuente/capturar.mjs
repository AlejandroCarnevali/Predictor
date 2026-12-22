// Captura el panel y la landing actuales de Predictor Cripto para los reels y carruseles.
// Usa una sesión simulada y datos en vivo de Binance. Guarda capturas @2x en fuente/capturas.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '..', '..');
const SALIDA = join(AQUI, 'capturas');
mkdirSync(SALIDA, { recursive: true });
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PUERTO = 4291;
const CDP = 9391;
const DORMIR = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const servidor = createServer((req, res) => {
  let ruta = decodeURIComponent(new URL(req.url, 'http://127.0.0.1:' + PUERTO).pathname);
  if (ruta === '/') ruta = '/index.html';
  const archivo = resolve(RAIZ, '.' + ruta);
  if (!archivo.startsWith(RAIZ) || !existsSync(archivo) || !statSync(archivo).isFile()) { res.writeHead(404); res.end('No encontrado'); return; }
  res.writeHead(200, { 'Content-Type': MIME[extname(archivo).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(archivo).pipe(res);
});
await new Promise((ok) => servidor.listen(PUERTO, '127.0.0.1', ok));

const perfil = mkdtempSync(join(tmpdir(), 'predictor-capturas-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--hide-scrollbars', '--window-size=1600,1200',
  '--remote-debugging-port=' + CDP, '--user-data-dir=' + perfil, 'about:blank',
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
    });
    function enviar(method, params) {
      const mio = ++id;
      return new Promise((okk, malm) => { pendientes.set(mio, { ok: okk, mal: malm }); ws.send(JSON.stringify({ id: mio, method, params: params || {} })); });
    }
    function cerrar() { ws.close(); }
  });
}

let cdp = null;
try {
  await esperarJson('http://127.0.0.1:' + CDP + '/json/version');
  const destinos = await esperarJson('http://127.0.0.1:' + CDP + '/json');
  const pagina = destinos.find((d) => d.type === 'page');
  if (!pagina) throw new Error('No hay pestaña de Chrome');
  cdp = await conectar(pagina.webSocketDebuggerUrl);
  await cdp.enviar('Runtime.enable'); await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1200, deviceScaleFactor: 2, mobile: false });
  const evaluar = async (expression, awaitPromise = false) => {
    const r = await cdp.enviar('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
    if (r.exceptionDetails) throw new Error('JS: ' + ((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text));
    return r.result ? r.result.value : undefined;
  };
  const capturar = async (nombre, clip) => {
    const params = { format: 'png', fromSurface: true };
    if (clip) { params.clip = clip; params.captureBeyondViewport = true; }
    const shot = await cdp.enviar('Page.captureScreenshot', params);
    writeFileSync(join(SALIDA, nombre + '.png'), Buffer.from(shot.data, 'base64'));
    console.log('captura', nombre, clip ? JSON.stringify(clip) : 'viewport');
  };

  // Semilla de sesión y cuenta (mismo origen HTTP).
  await cdp.enviar('Page.navigate', { url: 'http://127.0.0.1:' + PUERTO + '/index.html' });
  await DORMIR(900);
  await evaluar(`(() => {
    const vence = new Date(Date.now() + 30 * 86400000).toISOString();
    localStorage.setItem('predictor.cuentas.v1', JSON.stringify({ version: 1, usuarios: [{ id: 'u-reels', nombre: 'Alejandro', correo: 'reels@predictor.test', plan: 'basico', vence, sal: 'x', hash: 'x', salRespuesta: 'x', respuestaHash: 'x', creado: new Date().toISOString(), activaciones: [] }] }));
    sessionStorage.setItem('predictor.sesion.v1', JSON.stringify({ usuarioId: 'u-reels', expira: Date.now() + 86400000 }));
    return 'ok';
  })()`);
  await cdp.enviar('Page.navigate', { url: 'http://127.0.0.1:' + PUERTO + '/predictor.html' });
  await DORMIR(1200);

  // Esperar velas reales.
  let velas = 0;
  for (let i = 0; i < 200; i++) {
    await DORMIR(200);
    try {
      velas = await evaluar(`(window.Interfaz && Interfaz.estado && Interfaz.estado.velas) ? Interfaz.estado.velas.length : 0`);
      if (velas >= 60) break;
    } catch (e) {}
  }
  console.log('velas', velas);
  if (velas < 60) {
    await evaluar(`(async () => { Interfaz.estado.demo = true; await Interfaz.cargarVelas(); return 'demo'; })()`, true);
    await DORMIR(800);
  }

  // Pregunta real a Botsito (sobre el par abierto, para que la lectura y la respuesta coincidan).
  try {
    await evaluar(`(async () => { await Interfaz.Acciones['preguntar-botsito']('¿Compro BTC?'); return true; })()`, true);
  } catch (e) { console.log('pregunta falló:', e.message); }

  // Esperar el escaneo de oportunidades (cada 5 minutos).
  let top = 0;
  for (let i = 0; i < 300; i++) {
    await DORMIR(200);
    try {
      const st = JSON.parse(await evaluar(`JSON.stringify({ n: (Interfaz.estado.botsitoTop && Interfaz.estado.botsitoTop.filas.length) || 0, scan: Interfaz.estado.botsitoTop && Interfaz.estado.botsitoTop.escaneando })`));
      top = st.n;
      if (top >= 3 && !st.scan) break;
    } catch (e) {}
  }
  console.log('top', top);
  await DORMIR(600);

  // Backtest real sobre 1000 velas, para la captura de la tarjeta.
  try {
    await evaluar(`(async () => { await Interfaz.Acciones.backtest(); return true; })()`, true);
  } catch (e) { console.log('backtest falló:', e.message); }
  await DORMIR(500);

  // Mostrar el hilo de Botsito completo (sin recorte ni scroll) para la captura.
  await evaluar(`(() => {
    const s = document.createElement('style');
    s.id = 'estilo-reels';
    s.textContent = '#botsito-hilo{max-height:none!important;overflow:visible!important}';
    document.head.appendChild(s);
    const h = document.getElementById('botsito-hilo');
    if (h) h.scrollTop = 0;
    window.scrollTo(0, 0);
    return 'ok';
  })()`);
  await DORMIR(300);

  const rect = async (sel) => JSON.parse(await evaluar(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return 'null'; const r = e.getBoundingClientRect(); return JSON.stringify({ x: Math.max(0, Math.round(r.left + window.scrollX)), y: Math.max(0, Math.round(r.top + window.scrollY)), width: Math.round(r.width), height: Math.round(r.height) }); })()`));

  const alto = await evaluar(`document.documentElement.scrollHeight`);
  console.log('alto de pagina', alto);
  await capturar('panel-completo', { x: 0, y: 0, width: 1600, height: alto, scale: 1 });
  await capturar('panel-vista');

  for (const [nombre, sel] of [
    ['botsito', '#panel-botsito'],
    ['top10', '#panel-oportunidades'],
    ['radar', '#panel-radar'],
    ['calculadora', '#panel-calculadora'],
    ['grafico', '#panel-grafico'],
    ['alertas', '#panel-alertas'],
    ['prediccion', '#panel-prediccion'],
    ['senales', '#panel-senales'],
    ['noticias', '#panel-noticias'],
    ['analisis', '#panel-analisis'],
    ['backtest', '#panel-backtest'],
  ]) {
    const caja = await rect(sel);
    if (caja && caja.width > 10 && caja.height > 10) await capturar(nombre, { x: caja.x, y: caja.y, width: caja.width, height: caja.height, scale: 1 });
    else console.log('sin caja', sel);
  }

  // Landing nueva (con Telegram).
  await cdp.enviar('Page.navigate', { url: 'http://127.0.0.1:' + PUERTO + '/index.html' });
  await DORMIR(900);
  await capturar('landing');
  await evaluar(`window.scrollTo(0, document.documentElement.scrollHeight)`);
  await DORMIR(500);
  await capturar('landing-pie');

  console.log('errores', JSON.stringify(cdp.errores));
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
