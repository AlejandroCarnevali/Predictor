// Verifica los MP4 producidos con el decodificador de Chrome (metadatos, audio y un fotograma).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearServidor } from './servidor.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const SALIDA = resolve(AQUI, '..');
const VERIFICACION = join(AQUI, 'verificacion');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PUERTO = 4198;
const CDP = 9376;
const DORMIR = (ms) => new Promise((r) => setTimeout(r, ms));
const SOLO = Number((process.argv.find((a) => a.startsWith('--solo=')) || '--solo=0').split('=')[1]);
const MINIMO = 15;
const datos = JSON.parse(readFileSync(join(AQUI, 'reels.json'), 'utf8'));
const reelsVerificar = datos.reels.filter((r) => !SOLO || Number(r.id) === SOLO);
mkdirSync(VERIFICACION, { recursive: true });

const servidor = crearServidor({ puerto: PUERTO, raiz: AQUI, salida: SALIDA });
await new Promise((ok, mal) => servidor.server.listen(PUERTO, '127.0.0.1', ok).once('error', mal));
const perfil = mkdtempSync(join(tmpdir(), 'predictor-verifica-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--autoplay-policy=no-user-gesture-required',
  '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--window-size=1280,1000', '--remote-debugging-port=' + CDP, '--user-data-dir=' + perfil, 'about:blank',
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
  await cdp.enviar('Page.navigate', { url: 'http://127.0.0.1:' + PUERTO + '/reels.html?reel=1' });
  await DORMIR(1500);

  const filas = [];
  for (const reel of reelsVerificar) {
    const nombre = 'reel-' + String(reel.id).padStart(2, '0') + '-' + reel.slug + '.mp4';
    const ruta = join(SALIDA, nombre);
    const esperado = sumar(reel.escenas.map((e) => e.dur));
    if (!existsSync(ruta)) throw new Error('Falta ' + ruta);
    if (esperado < MINIMO) throw new Error(nombre + ': el guion dura ' + esperado + ' s, menos de ' + MINIMO + ' s');
    const bytesArchivo = readFileSync(ruta);
    const cajas = cajasSuperiores(bytesArchivo);
    if (cajas.some((c) => c.tipo === 'moof')) {
      throw new Error(nombre + ': MP4 fragmentado (moof). Hay que remuxearlo con arreglar-mp4.py');
    }
    const posMoov = cajas.findIndex((c) => c.tipo === 'moov');
    const posMdat = cajas.findIndex((c) => c.tipo === 'mdat');
    if (posMoov < 0 || posMdat < 0 || posMoov > posMdat) {
      throw new Error(nombre + ': falta moov antes de mdat');
    }
    const resultado = await evaluar(`(async()=>{
      const resp=await fetch('/videos/${nombre}',{cache:'no-store'});
      if(!resp.ok) throw new Error('HTTP '+resp.status);
      const bytes=await resp.arrayBuffer();
      const blob=new Blob([bytes],{type:'video/mp4'});
      const v=document.createElement('video');
      v.playsInline=true; v.muted=true; v.preload='auto'; v.src=URL.createObjectURL(blob);
      v.style.cssText='position:fixed;left:-9999px;top:0;width:320px;height:auto;';
      document.body.appendChild(v);
      await new Promise((res,rej)=>{v.onloadedmetadata=res; v.onerror=()=>rej(new Error('No se pudo cargar el video'));});
      const meta={duration:v.duration,width:v.videoWidth,height:v.videoHeight};
      const cReal=document.createElement('canvas'); cReal.width=v.videoWidth; cReal.height=v.videoHeight;
      try {
        // Reproduce de verdad hasta 15 s de contenido (a 2× para no tardar 15 s reales).
        // Un archivo fragmentado que solo entrega el primer fragmento se queda en ~3 s.
        v.playbackRate=2;
        await v.play();
        const tPlay=performance.now();
        await new Promise((resolve)=>{
          const timer=setInterval(()=>{
            if (v.currentTime>=15 || v.ended || performance.now()-tPlay>=12000) { clearInterval(timer); resolve(); }
          },100);
        });
        v.pause();
        meta.tiempoReal=v.currentTime;
        meta.termino=v.ended;
        cReal.getContext('2d').drawImage(v,0,0,cReal.width,cReal.height);
      } catch(e) { meta.tiempoReal=0; }
      const dataReal=cReal.toDataURL('image/png');
      meta.audioDecodificado=v.webkitAudioDecodedByteCount||0;
      meta.tiempoActual=v.currentTime;
      try {
        const ac=new OfflineAudioContext(1,1,44100);
        const audio=await ac.decodeAudioData(bytes.slice(0));
        const canal=audio.getChannelData(0); let pico=0;
        for(let i=0;i<canal.length;i+=4){const a=Math.abs(canal[i]); if(a>pico) pico=a;}
        meta.audio={duracion:audio.duration,canales:audio.numberOfChannels,frecuencia:audio.sampleRate,pico:pico};
      } catch(e) { meta.audio={error:e.message}; }
      const t=Math.min(16,Math.max(0.1,meta.duration-0.25));
      v.pause();
      v.currentTime=t;
      await new Promise((res)=>{v.onseeked=res; setTimeout(res,2500);});
      if (typeof v.requestVideoFrameCallback === 'function') {
        await new Promise((res)=>{v.requestVideoFrameCallback(()=>res()); setTimeout(res,1200);});
      }
      await new Promise((res)=>setTimeout(res,350));
      meta.tiempoBuscado=t;
      meta.tiempoDespuesDeBuscar=v.currentTime;
      const c=document.createElement('canvas'); c.width=v.videoWidth; c.height=v.videoHeight;
      c.getContext('2d').drawImage(v,0,0,c.width,c.height);
      const data=c.toDataURL('image/png');
      v.remove();
      return JSON.stringify({meta,data,dataReal});
    })()`);
    const obj = JSON.parse(resultado);
    const framePath = join(VERIFICACION, nombre.replace(/\.mp4$/, '-frame.png'));
    writeFileSync(framePath, Buffer.from(obj.data.split(',')[1], 'base64'));
    const frameRealPath = join(VERIFICACION, nombre.replace(/\.mp4$/, '-frame-real.png'));
    writeFileSync(frameRealPath, Buffer.from(obj.dataReal.split(',')[1], 'base64'));
    const tam = statSize(ruta);
    if (obj.meta.width !== 1080 || obj.meta.height !== 1920) throw new Error(nombre + ': dimensiones ' + obj.meta.width + 'x' + obj.meta.height);
    if (!Number.isFinite(obj.meta.duration) || obj.meta.duration < MINIMO) throw new Error(nombre + ': duración ' + obj.meta.duration + ' menor que ' + MINIMO + ' s');
    if (Math.abs(obj.meta.duration - esperado) > 0.9) throw new Error(nombre + ': duración ' + obj.meta.duration + ' vs ' + esperado);
    if (!(obj.meta.tiempoReal >= MINIMO)) throw new Error(nombre + ': la reproducción se detuvo en ' + obj.meta.tiempoReal + ' s (se esperaban al menos ' + MINIMO + ' s)');
    if (!obj.meta.audio || obj.meta.audio.error) throw new Error(nombre + ': audio no decodificable');
    if (!(obj.meta.audio.duracion > esperado - 1) || !(obj.meta.audio.pico > 0.05)) throw new Error(nombre + ': audio incompleto');
    if (tam < 2 * 1024 * 1024) throw new Error(nombre + ': archivo demasiado pequeño');
    filas.push({ reel: reel.id, nombre, bytes: tam, duracion: obj.meta.duration, esperado, ancho: obj.meta.width, alto: obj.meta.height, audio: obj.meta.audioDecodificado, frame: framePath });
    console.log('Verificado', nombre, JSON.stringify(obj.meta), 'bytes', tam);
  }
  console.log('\nResumen:');
  filas.forEach((f) => console.log(JSON.stringify(f)));
  console.log('Errores de consola:', JSON.stringify(cdp.errores));
  console.log('VERIFICACIÓN OK: ' + filas.length + ' reels estándar con 1080×1920, audio y reproducción de al menos 15 s.');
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

function sumar(ns) { return ns.reduce((a, b) => a + Number(b), 0); }
function statSize(p) { try { return readFileSync(p).length; } catch (e) { return 0; } }
function cajasSuperiores(buf) {
  const out = [];
  let i = 0;
  while (i + 8 <= buf.length) {
    let size = buf.readUInt32BE(i);
    const tipo = buf.toString('latin1', i + 4, i + 8);
    if (size === 1) size = Number(buf.readBigUInt64BE(i + 8));
    else if (size === 0) size = buf.length - i;
    if (size < 8 || i + size > buf.length) break;
    out.push({ tipo, tam: size });
    i += size;
  }
  return out;
}
