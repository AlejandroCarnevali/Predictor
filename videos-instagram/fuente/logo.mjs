// Rasteriza logo.svg a PNG transparente 1024x1024 para los carruseles.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '..', '..');
const SALIDA = join(AQUI, 'assets');
mkdirSync(SALIDA, { recursive: true });
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PUERTO = 4292;
const CDP = 9392;
const DORMIR = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.svg': 'image/svg+xml' };
const servidor = createServer((req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, 'http://127.0.0.1:' + PUERTO).pathname);
  const archivo = resolve(RAIZ, '.' + ruta);
  if (!archivo.startsWith(RAIZ) || !existsSync(archivo) || !statSync(archivo).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[extname(archivo).toLowerCase()] || 'application/octet-stream' });
  createReadStream(archivo).pipe(res);
});
await new Promise((ok) => servidor.listen(PUERTO, '127.0.0.1', ok));

const perfil = mkdtempSync(join(tmpdir(), 'predictor-logo-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--window-size=1100,1100', '--remote-debugging-port=' + CDP, '--user-data-dir=' + perfil, 'about:blank',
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
    const pendientes = new Map(); let id = 0;
    ws.addEventListener('open', () => ok({ enviar, cerrar }));
    ws.addEventListener('error', (ev) => mal(new Error('WebSocket: ' + ev.message)));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pendientes.has(msg.id)) {
        const { ok: okk, mal: malm } = pendientes.get(msg.id); pendientes.delete(msg.id);
        if (msg.error) malm(new Error(msg.error.message)); else okk(msg.result);
      }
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
  await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 1024, height: 1024, deviceScaleFactor: 1, mobile: false });
  await cdp.enviar('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await cdp.enviar('Page.navigate', { url: 'http://127.0.0.1:' + PUERTO + '/logo.svg' });
  await DORMIR(600);
  await cdp.enviar('Runtime.evaluate', { expression: `(() => { const s = document.documentElement; s.setAttribute('width','1024'); s.setAttribute('height','1024'); s.setAttribute('style','display:block;width:1024px;height:1024px'); return s.tagName; })()`, returnByValue: true });
  await DORMIR(300);
  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: true, omitBackground: true, clip: { x: 0, y: 0, width: 1024, height: 1024, scale: 1 } });
  const png = Buffer.from(shot.data, 'base64');
  writeFileSync(join(SALIDA, 'logo.png'), png);
  console.log('logo', png.length, 'bytes');
  cdp.cerrar();
} catch (e) {
  console.error('FALLO', e.message);
  process.exitCode = 1;
} finally {
  try { chrome.kill(); } catch (e) {}
  await DORMIR(400);
  try { rmSync(perfil, { recursive: true, force: true }); } catch (e) {}
  await new Promise((ok) => servidor.close(ok));
}
