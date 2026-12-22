// Humo del gráfico profesional en Chrome real y sin red (modo demostración).
// Comprueba cinta, marcos, barra de herramientas, tipos, indicadores,
// osciladores, dibujo con el ratón, zoom, alerta y captura de pantalla.
//
// Uso: node auditoria/humo-grafico.mjs [salida.png]
// Requiere Chrome instalado y permiso para crear canales con nombre.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..');
const salida = process.argv[2] || join(raiz, 'capturas', 'grafico-profesional.png');
const chrome = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const puerto = 9871;
const perfil = mkdtempSync(join(tmpdir(), 'humo-grafico-'));
const pagina = 'file:///' + resolve(raiz, 'predictor.html').replace(/\\/g, '/');

const proceso = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-breakpad', '--disable-crash-reporter',
  '--disable-gpu', '--hide-scrollbars', '--window-size=1600,1100',
  '--host-resolver-rules=MAP * ~NOTFOUND',
  '--remote-debugging-port=' + puerto, '--user-data-dir=' + perfil,
  pagina
], { stdio: 'ignore' });

const dormir = (ms) => new Promise((listo) => setTimeout(listo, ms));
let url = null;
for (let i = 0; i < 50 && !url; i += 1) {
  try {
    const r = await fetch('http://127.0.0.1:' + puerto + '/json');
    const lista = await r.json();
    const objetivo = lista.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (objetivo) url = objetivo.webSocketDebuggerUrl;
  } catch (e) { /* Chrome todavía arrancando */ }
  if (!url) await dormir(300);
}
if (!url) { console.error('Chrome no expuso ninguna página'); process.exit(1); }

const ws = new WebSocket(url);
await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; });
let id = 0;
const pendientes = new Map();
const errores = [];
ws.onmessage = (evento) => {
  const m = JSON.parse(evento.data);
  if (m.id && pendientes.has(m.id)) { pendientes.get(m.id)(m); pendientes.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') {
    errores.push(String(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 220));
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errores.push('CONSOLA: ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 220));
  }
};
const enviar = (method, params = {}) => {
  id += 1;
  const actual = id;
  return new Promise((ok) => { pendientes.set(actual, ok); ws.send(JSON.stringify({ id: actual, method, params })); });
};
const ev = async (expression) => {
  const r = await enviar('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    throw new Error(String(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text).slice(0, 240));
  }
  return r.result?.result?.value;
};

const resultados = [];
function comprobar(nombre, condicion, dato) {
  resultados.push({ nombre, ok: Boolean(condicion) });
  console.log((condicion ? '  ok    ' : '  FALLO ') + nombre + (dato !== undefined ? ' -> ' + JSON.stringify(dato).slice(0, 140) : ''));
}

await enviar('Runtime.enable');
await enviar('Page.enable');
await dormir(2500);

// El panel exige sesión: si redirigió al acceso, se crea una cuenta y se vuelve.
if (!(await ev('typeof Interfaz !== "undefined"'))) {
  await ev(`Cuenta.registrar({nombre:'Ana Pérez',correo:'ana@ejemplo.com',clave:'Clave1234',repetida:'Clave1234',pregunta:'¿Ciudad donde naciste?',respuesta:'Caracas'})`);
  await dormir(400);
  await ev("location.href = 'predictor.html'");
  await dormir(2500);
}
comprobar('el panel arranca', await ev('typeof Interfaz !== "undefined"' && 'typeof Grafico !== "undefined"'));
await ev("document.querySelector('[data-accion=\"demo\"]').click()");
await dormir(2200);

comprobar('el modo demostración carga velas', await ev('Interfaz.estado.velas.length === 500'), await ev('Interfaz.estado.velas.length'));
comprobar('la cinta muestra los veinte pares', await ev("document.querySelectorAll('#cinta [data-accion=\"par\"]').length === 20"));
comprobar('la cabecera ofrece doce marcos', await ev("document.querySelectorAll('#marcos button').length === 12"));
comprobar('la barra ofrece siete herramientas', await ev("document.querySelectorAll('#barra-grafico .herramienta').length === 7"));
comprobar('la barra ofrece los cinco indicadores', await ev("document.querySelectorAll('#barra-grafico [data-superpuesto]').length === 5"));
comprobar('la leyenda muestra el símbolo y el OHLC', await ev("document.querySelector('#leyenda-grafico').textContent.includes('BTC/USDT') && document.querySelector('#leyenda-grafico').textContent.includes('O ')"));

// Tipos de gráfico, indicadores y osciladores.
await ev("Interfaz.Acciones['tipo-grafico']('heikin')");
comprobar('el gráfico cambia a Heikin Ashi', await ev("Interfaz.estado.grafico.tipo === 'heikin'"));
await ev("Interfaz.Acciones.superpuesto('ema50'); Interfaz.Acciones.superpuesto('ema200')");
comprobar('las medias se encienden', await ev("Interfaz.estado.grafico.superpuestos.ema50 && Interfaz.estado.grafico.superpuestos.ema200"));
await ev("Interfaz.Acciones.oscilador('rsi')");
comprobar('el oscilador cambia a RSI', await ev("document.querySelector('#panel-rsi').textContent.includes('RSI')"), await ev("document.querySelector('#panel-rsi').textContent.trim().slice(0, 40)"));
await ev("Interfaz.Acciones.escala()");
comprobar('la escala logarítmica se activa', await ev('Interfaz.estado.grafico.log === true'));
await ev("Interfaz.Acciones.escala()");

// Dibujo con el ratón: tendencia entre dos puntos del lienzo.
const caja = await ev("(() => { const c = document.querySelector('#velas').getBoundingClientRect(); return {x:c.x,y:c.y,w:c.width,h:c.height}; })()");
const p1 = { x: Math.round(caja.x + caja.w * 0.25), y: Math.round(caja.y + caja.h * 0.62) };
const p2 = { x: Math.round(caja.x + caja.w * 0.68), y: Math.round(caja.y + caja.h * 0.30) };
await ev("document.querySelector('[data-herramienta=\"tendencia\"]').click()");
for (const p of [p1, p2]) {
  await enviar('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 });
  await enviar('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
  await dormir(200);
}
comprobar('dos clics crean una línea de tendencia', await ev("(Interfaz.estado.grafico.dibujos[Interfaz.estado.simbolo] || []).length === 1"),
  await ev("(Interfaz.estado.grafico.dibujos[Interfaz.estado.simbolo] || []).map(d => d.tipo).join(',')"));
comprobar('el dibujo queda seleccionado', await ev("Boolean(Interfaz.estado.grafico.seleccion)"));

// Paneo con el ratón y zoom con la rueda.
await ev("Interfaz.Acciones.herramienta('ninguna')");
const antesAtras = await ev('Interfaz.estado.grafico.desplazamiento');
await enviar('Input.dispatchMouseEvent', { type: 'mousePressed', x: Math.round(caja.x + caja.w * 0.5), y: Math.round(caja.y + caja.h * 0.5), button: 'left', clickCount: 1 });
await enviar('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(caja.x + caja.w * 0.5 + 80), y: Math.round(caja.y + caja.h * 0.5), button: 'left', buttons: 1 });
await enviar('Input.dispatchMouseEvent', { type: 'mouseReleased', x: Math.round(caja.x + caja.w * 0.5 + 80), y: Math.round(caja.y + caja.h * 0.5), button: 'left', clickCount: 1 });
await dormir(200);
comprobar('arrastrar desplaza la ventana al pasado', await ev('Interfaz.estado.grafico.desplazamiento > ' + antesAtras), await ev('Interfaz.estado.grafico.desplazamiento'));
const antesVisibles = await ev('Interfaz.estado.grafico.visibles');
await enviar('Input.dispatchMouseEvent', { type: 'mouseWheel', x: Math.round(caja.x + caja.w * 0.5), y: Math.round(caja.y + caja.h * 0.5), deltaY: -120, deltaX: 0 });
await dormir(300);
comprobar('la rueda hace zoom', await ev('Interfaz.estado.grafico.visibles < ' + antesVisibles), await ev('Interfaz.estado.grafico.visibles'));

// Alerta desde el formulario, con un nivel cercano al precio real.
const nivelAlerta = await ev('(() => { const p = Interfaz.estado.precioEnVivo || 400; return Number((p * 1.02).toFixed(2)); })()');
await ev(`(() => {
  document.querySelector('#alerta-tipo').value = 'precio';
  document.querySelector('#alerta-condicion').value = 'arriba';
  document.querySelector('#alerta-valor').value = '${nivelAlerta}';
  document.querySelector('#alerta-nota').value = 'ruptura de resistencia';
  document.querySelector('[data-accion="crear-alerta"]').click();
  return 1;
})()`);
await dormir(300);
comprobar('el formulario crea una alerta', await ev('Interfaz.estado.grafico.alertas.length === 1'));
comprobar('la alerta se pinta en su panel', await ev("document.querySelector('#panel-alertas').textContent.includes('Vigilando')"));
await ev(`(() => {
  const a = Interfaz.estado.grafico.alertas[0];
  Interfaz.estado.precioPrevio = a.valor - 1;
  Interfaz.estado.precioEnVivo = a.valor + 1;
  Interfaz.revisarAlertasPrecio();
  return 1;
})()`);
await dormir(300);
comprobar('la alerta se dispara y avisa', await ev("Interfaz.estado.grafico.alertas[0].disparada && document.querySelector('#panel-alertas').textContent.includes('Disparada')"));

// Captura final con el dibujo y el RSI.
await enviar('Page.captureScreenshot', { format: 'png' }).then((r) => writeFileSync(salida, Buffer.from(r.result.data, 'base64')));
comprobar('sin errores de consola', errores.length === 0, errores.slice(0, 3));

const fallos = resultados.filter((r) => !r.ok).length;
console.log('\n' + '─'.repeat(52));
console.log('Humo del gráfico: ' + (resultados.length - fallos) + '/' + resultados.length + ' comprobaciones');
console.log('Captura: ' + salida);
console.log('─'.repeat(52));

ws.close();
proceso.kill();
process.exit(fallos ? 1 : 0);
