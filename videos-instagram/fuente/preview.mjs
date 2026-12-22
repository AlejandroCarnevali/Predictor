// Genera fotogramas de control de cada escena (sin grabar video).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearServidor } from './servidor.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const SALIDA = resolve(AQUI, '..');
const PREVIEW = join(AQUI, 'preview');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PUERTO = 4197;
const CDP = 9375;
const DORMIR = (ms) => new Promise((r) => setTimeout(r, ms));

const datos = JSON.parse(readFileSync(join(AQUI, 'reels.json'), 'utf8'));
mkdirSync(PREVIEW, { recursive: true });

const servidor = crearServidor({ puerto: PUERTO, raiz: AQUI, salida: SALIDA });
await new Promise((ok, mal) => servidor.server.listen(PUERTO, '127.0.0.1', ok).once('error', mal));
const perfil = mkdtempSync(join(tmpdir(), 'predictor-preview-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--autoplay-policy=no-user-gesture-required',
  '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--window-size=1280,1000', '--remote-debugging-port=' + CDP,
  '--user-data-dir=' + perfil, 'about:blank',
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
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errores.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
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
  cdp = await conectar(pagina.webSocketDebuggerUrl);
  await cdp.enviar('Runtime.enable'); await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
  const evaluar = async (expression) => {
    const r = await cdp.enviar('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text);
    return r.result ? r.result.value : undefined;
  };
  for (const reel of datos.reels) {
    await cdp.enviar('Page.navigate', { url: 'http://127.0.0.1:' + PUERTO + '/reels.html?reel=' + reel.id });
    for (let i = 0; i < 120; i++) {
      await DORMIR(120);
      try {
        const ok = await evaluar(`(()=>JSON.stringify({listo: !!window.__listo, error: window.__error || ''}))()`);
        const st = JSON.parse(ok);
        if (st.error) throw new Error(st.error);
        if (st.listo) break;
        if (i === 119) throw new Error('No quedó listo');
      } catch (err) {
        if (!/Execution context|context was destroyed|Target closed|No context/i.test(err.message)) throw err;
      }
    }
    let inicio = 0;
    for (let n = 0; n < reel.escenas.length; n++) {
      const dur = reel.escenas[n].dur;
      const t = inicio + Math.max(0, (n === reel.escenas.length - 1 ? Math.min(dur - 0.1, 2.2) : dur * 0.72));
      const dataUrl = await evaluar(`window.portada(${t})`);
      const archivo = join(PREVIEW, 'reel-' + String(reel.id).padStart(2, '0') + '-escena-' + (n + 1) + '.png');
      writeFileSync(archivo, Buffer.from(String(dataUrl).split(',')[1], 'base64'));
      console.log('preview', reel.id, n + 1, 't=' + t.toFixed(2), archivo);
      inicio += dur;
    }
    await DORMIR(200);
  }
  console.log('Errores:', JSON.stringify(cdp.errores));
} catch (err) {
  console.error('FALLO:', err.message);
  process.exitCode = 1;
} finally {
  try { if (cdp) cdp.cerrar(); } catch (e) {}
  try { chrome.kill(); } catch (e) {}
  await DORMIR(600);
  await new Promise((ok) => servidor.server.close(ok));
  try { rmSync(perfil, { recursive: true, force: true }); } catch (e) {}
}
