// Graba los reels con Chrome y el renderizador local.
// Uso: node grabar-todo.mjs [--solo=1] [--puerto=4196]
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearServidor } from './servidor.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const SALIDA = resolve(AQUI, '..');
const PORTADAS = join(SALIDA, 'portadas');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PYTHON = process.env.PREDICTOR_PYTHON || 'C:\\Users\\aleja\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe';
const REMUX = join(AQUI, 'arreglar-mp4.py');
const PUERTO = Number((process.argv.find((a) => a.startsWith('--puerto=')) || ('--puerto=' + (4196 + (process.pid % 200)))).split('=')[1]);
const SOLO = Number((process.argv.find((a) => a.startsWith('--solo=')) || '--solo=0').split('=')[1]);
const CON_VENTANA = process.argv.includes('--con-ventana');
const CDP = 9380 + (process.pid % 200);
const DORMIR = (ms) => new Promise((r) => setTimeout(r, ms));

if (!existsSync(CHROME)) throw new Error('No se encontró Chrome en ' + CHROME);
const datos = JSON.parse(readFileSync(join(AQUI, 'reels.json'), 'utf8'));
const reels = datos.reels.filter((r) => !SOLO || Number(r.id) === SOLO);
mkdirSync(PORTADAS, { recursive: true });
mkdirSync(SALIDA, { recursive: true });

const servidor = crearServidor({ puerto: PUERTO, raiz: AQUI, salida: SALIDA });
await new Promise((ok, mal) => servidor.server.listen(PUERTO, '127.0.0.1', ok).once('error', mal));
console.log('Servidor de reels: http://127.0.0.1:' + PUERTO + '/reels.html');

const perfil = mkdtempSync(join(tmpdir(), 'predictor-reels-'));
const chrome = spawn(CHROME, [
  ...(CON_VENTANA ? [] : ['--headless=new']),
  '--autoplay-policy=no-user-gesture-required',
  '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--window-size=1280,1000',
  '--remote-debugging-port=' + CDP,
  '--user-data-dir=' + perfil,
  'about:blank',
], { stdio: 'ignore' });

async function esperarJson(url, intentos = 100) {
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
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        errores.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        errores.push((msg.params.exceptionDetails.exception || {}).description || 'excepción');
      }
    });
    function enviar(method, params) {
      const mio = ++id;
      return new Promise((okk, malm) => {
        pendientes.set(mio, { ok: okk, mal: malm });
        ws.send(JSON.stringify({ id: mio, method, params: params || {} }));
      });
    }
    function cerrar() { ws.close(); }
  });
}

let cdp = null;
let resultado = false;
try {
  await esperarJson('http://127.0.0.1:' + CDP + '/json/version');
  const destinos = await esperarJson('http://127.0.0.1:' + CDP + '/json');
  const pagina = destinos.find((d) => d.type === 'page');
  if (!pagina) throw new Error('No hay pestaña de Chrome');
  cdp = await conectar(pagina.webSocketDebuggerUrl);
  await cdp.enviar('Runtime.enable'); await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
  const evaluar = async (expression) => {
    const r = await cdp.enviar('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('JS: ' + (r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text));
    return r.result ? r.result.value : undefined;
  };

  for (const reel of reels) {
    console.log('\n── Reel ' + String(reel.id).padStart(2, '0') + ' · ' + reel.slug + ' ──');
    await cdp.enviar('Page.navigate', { url: 'http://127.0.0.1:' + PUERTO + '/reels.html?reel=' + reel.id });
    let listo = false;
    for (let i = 0; i < 160; i++) {
      await DORMIR(150);
      try {
        const estado = await evaluar(`(()=>JSON.stringify({listo: !!window.__listo, error: window.__error || '', titulo: document.title, info: window.__reel || null}))()`);
        const st = JSON.parse(estado || '{}');
        if (st.error) throw new Error('Carga: ' + st.error);
        if (st.listo) { listo = true; console.log('Listo:', st.titulo, JSON.stringify(st.info)); break; }
      } catch (err) {
        if (!/Execution context was destroyed|Cannot find context|Target closed|No context/i.test(err.message)) throw err;
      }
    }
    if (!listo) throw new Error('La página no quedó lista');

    const mime = await evaluar(`(()=>{const c=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4;codecs=avc1.42E01E','video/mp4']; return c.find(m=>window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';})()`);
    console.log('MediaRecorder:', mime || 'SIN MP4');
    if (!mime) throw new Error('Chrome no soporta grabar MP4');
    const rect = JSON.parse(await evaluar(`(()=>{const r=document.getElementById('grabar').getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2});})()`));
    await cdp.enviar('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
    await cdp.enviar('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
    console.log('Grabando… ' + (await evaluar(`window.__reel ? window.__reel.total.toFixed(1) : ''`)) + ' s');
    await DORMIR(700);
    const t0 = Date.now();
    let fin = false;
    while (Date.now() - t0 < 150000) {
      await DORMIR(400);
      try {
        const st = JSON.parse(await evaluar(`(()=>JSON.stringify({hecho: !!window.__hecho, error: window.__error || '', estado: (document.getElementById('estado')||{}).textContent || ''}))()`));
        if (st.error) throw new Error('Grabación: ' + st.error);
        if (st.hecho) {
          const video = JSON.parse(await evaluar(`JSON.stringify(window.__video || {})`));
          console.log('Video:', JSON.stringify(video));
          fin = true;
          break;
        }
        if (st.estado && /Grabando|Guardando/.test(st.estado)) {
          if (Date.now() - t0 < 3000) console.log('Estado:', st.estado);
        }
      } catch (err) {
        if (!/Execution context was destroyed|Cannot find context|Target closed|No context/i.test(err.message)) throw err;
      }
    }
    if (!fin) throw new Error('Tiempo de espera agotado grabando el reel');

    // Chrome guarda MP4 fragmentado con mvhd de duración cero. Se reempaqueta sin
    // recodificar para que los reproductores e Instagram reproduzcan todo el reel.
    const rutaVideo = join(SALIDA, 'reel-' + String(reel.id).padStart(2, '0') + '-' + reel.slug + '.mp4');
    const remux = spawnSync(PYTHON, [REMUX, rutaVideo], { encoding: 'utf8' });
    if (remux.status !== 0) {
      throw new Error('No se pudo remuxear ' + rutaVideo + ': ' + ((remux.stderr || '') + (remux.stdout || '')).trim());
    }
    console.log('Remux estándar:', (remux.stdout || '').trim());

    console.log('Guardando portada…');
    const dataUrl = await evaluar(`window.portada(${Number(reel.portadaT) || 2.2})`);
    if (!String(dataUrl).startsWith('data:image/png;base64,')) throw new Error('Portada inválida');
    const rutaPortada = join(PORTADAS, 'reel-' + String(reel.id).padStart(2, '0') + '-' + reel.slug + '.png');
    writeFileSync(rutaPortada, Buffer.from(String(dataUrl).split(',')[1], 'base64'));
    console.log('Portada:', rutaPortada);
    await DORMIR(700);
  }
  console.log('\nErrores de consola:', JSON.stringify(cdp.errores));
  resultado = true;
} catch (err) {
  console.error('FALLO:', err.message);
} finally {
  try { if (cdp) cdp.cerrar(); } catch (e) {}
  try { spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
  try { chrome.kill(); } catch (e) {}
  await DORMIR(900);
  await new Promise((ok) => servidor.server.close(ok));
  try { rmSync(perfil, { recursive: true, force: true }); } catch (e) {}
  if (!resultado) process.exitCode = 1;
}
