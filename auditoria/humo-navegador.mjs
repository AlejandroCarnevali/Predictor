// Humo de extremo a extremo en Chrome real: landing, registro, panel, backtest,
// salida, ingreso, vencimiento, muro de planes, solicitud y aprobación del master.
//
// Uso: node auditoria/humo-navegador.mjs
// Requiere Chrome instalado y permiso para crear canales con nombre; dentro de
// un sandbox restrictivo hay que ejecutarlo con acceso pleno.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const chrome = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const base = join(dirname(fileURLToPath(import.meta.url)), '..') + '\\';
const puerto = 9811;
const perfil = mkdtempSync(join(tmpdir(), 'humo-'));

const proceso = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-breakpad', '--disable-crash-reporter',
  '--disable-gpu', '--hide-scrollbars', '--window-size=1600,1100',
  '--remote-debugging-port=' + puerto, '--user-data-dir=' + perfil,
  'file:///' + (base + 'index.html').replace(/\\/g, '/')
], { stdio: 'ignore' });

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
let url = null;
for (let i = 0; i < 50 && !url; i += 1) {
  try {
    const r = await fetch('http://127.0.0.1:' + puerto + '/json');
    const lista = await r.json();
    const p = lista.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (p) url = p.webSocketDebuggerUrl;
  } catch (e) { /* arrancando */ }
  if (!url) await dormir(300);
}
if (!url) { console.error('sin página'); process.exit(1); }

const ws = new WebSocket(url);
await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; });
let id = 0;
const pend = new Map();
const errores = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') {
    errores.push(String(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 160));
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errores.push('CONSOLA: ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 160));
  }
};
const enviar = (method, params = {}) => {
  id += 1;
  const actual = id;
  return new Promise((ok) => { pend.set(actual, ok); ws.send(JSON.stringify({ id: actual, method, params })); });
};
const ev = async (expression) => {
  const r = await enviar('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    throw new Error(String(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text).slice(0, 200));
  }
  return r.result?.result?.value;
};

const resultados = [];
function comprobar(nombre, condicion, dato) {
  resultados.push({ nombre, ok: Boolean(condicion) });
  console.log((condicion ? '  ok    ' : '  FALLO ') + nombre + (dato !== undefined ? ' -> ' + JSON.stringify(dato).slice(0, 120) : ''));
}

await enviar('Runtime.enable');
await enviar('Page.enable');
await dormir(3000);

comprobar('la landing carga', await ev("document.title.includes('Predictor Cripto')"));
comprobar('la landing tiene precios', await ev("document.body.textContent.includes('US$ 49')"));
await ev("document.querySelector('.hero .boton-primario').click()");
await dormir(4000);
comprobar('el CTA lleva al registro',
  await ev("location.pathname.endsWith('acceso.html') && location.search.includes('modo=registro')"),
  await ev('location.href.split("/").pop()'));
comprobar('el formulario de registro se ve', await ev("!document.querySelector('#f-registrar').hidden"));

await ev(`(() => { const f = document.querySelector('#f-registrar');
  f.nombre.value = 'Ana Pérez'; f.correo.value = 'ana@ejemplo.com';
  f.clave.value = 'Clave1234'; f.repetida.value = 'Clave1234'; f.respuesta.value = 'Caracas';
  f.requestSubmit(); return 1; })()`);
await dormir(7000);
comprobar('el registro entra al panel', await ev("location.pathname.endsWith('predictor.html')"),
  await ev('location.pathname.split("/").pop()'));
comprobar('la sesión tiene usuario',
  await ev("typeof Interfaz !== 'undefined' && Interfaz.estado.usuario && Interfaz.estado.usuario.nombre === 'Ana Pérez'"));
comprobar('la cabecera muestra la cuenta', await ev("document.querySelector('#cuenta').textContent.includes('Ana Pérez')"));
comprobar('las velas se cargaron', await ev("Interfaz.estado.velas.length > 100"), await ev('Interfaz.estado.velas.length'));
comprobar('el plan es la prueba de 14 días',
  await ev("Interfaz.estado.suscripcion.estado === 'prueba' && Interfaz.estado.suscripcion.dias > 0"));
comprobar('ya no existe el área de API de Binance',
  await ev("!document.querySelector('#panel-conexion') && !document.body.textContent.includes('Cuenta de Binance')"));

let noticiasListas = false;
for (let i = 0; i < 12 && !noticiasListas; i += 1) {
  noticiasListas = Boolean(await ev("Interfaz.estado.noticias.items.length === 3"));
  if (!noticiasListas) await dormir(1000);
}
comprobar('llegan las tres noticias del día', noticiasListas,
  await ev("(Interfaz.estado.noticias.items || []).map(n => n.titulo.slice(0, 40)).join(' | ')"));
comprobar('las tres noticias se pintan con enlace',
  await ev("document.querySelectorAll('#panel-noticias .noticia').length === 3 && !!document.querySelector('#panel-noticias .noticia-titulo')"),
  await ev("document.querySelectorAll('#panel-noticias .noticia').length"));

await ev("document.querySelector('[data-accion=\"backtest\"]').click()");
await dormir(9000);
comprobar('el backtest corrió', await ev('!!Interfaz.estado.backtest'),
  await ev("Interfaz.estado.backtest ? Interfaz.estado.backtest.filas.map(f => f.id + ':' + f.metricas.total).join(',') : null"));
comprobar('el backtest pinta cuatro filas', await ev("document.querySelectorAll('table.tabla-backtest tbody tr').length === 4"));
comprobar('la curva de capital se dibuja', await ev("!!document.querySelector('#equidad')"));

await ev("document.querySelector('[data-accion=\"salir\"]').click()");
await dormir(5000);
comprobar('salir lleva al acceso', await ev("location.pathname.endsWith('acceso.html')"),
  await ev('location.pathname.split("/").pop()'));
comprobar('la sesión quedó cerrada', await ev('!Cuenta.sesionActiva()'));

await ev(`(() => { const f = document.querySelector('#f-ingresar');
  f.correo.value = 'ana@ejemplo.com'; f.clave.value = 'Clave1234'; f.requestSubmit(); return 1; })()`);
await dormir(7000);
comprobar('volver a entrar funciona',
  await ev("location.pathname.endsWith('predictor.html') && Interfaz.estado.usuario.nombre === 'Ana Pérez'"));

// Recuperación de clave desde el acceso
await ev("document.querySelector('[data-accion=\"salir\"]').click()");
await dormir(5000);
await ev("document.querySelector('#ir-recuperar').click()");
await dormir(300);
await ev(`(() => { const c = document.querySelector('#f-recuperar [name="correo"]');
  c.value = 'ana@ejemplo.com'; c.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
await dormir(500);
comprobar('la recuperación muestra la pregunta',
  await ev("!document.querySelector('#pregunta-mostrada').hidden && document.querySelector('#pregunta-mostrada').textContent.includes('Pregunta')"),
  await ev("document.querySelector('#pregunta-mostrada').textContent"));

await ev(`(() => { const f = document.querySelector('#f-recuperar');
  f.respuesta.value = 'Caracas'; f.clave.value = 'Nueva12345'; f.requestSubmit(); return 1; })()`);
await dormir(3000);
comprobar('la clave se cambia desde el acceso',
  await ev("!document.querySelector('#f-ingresar').hidden && document.querySelector('#mensaje').textContent.includes('clave')"),
  await ev("document.querySelector('#mensaje').textContent.trim().slice(0, 60)"));

await ev(`(() => { const f = document.querySelector('#f-ingresar');
  f.correo.value = 'ana@ejemplo.com'; f.clave.value = 'Nueva12345'; f.requestSubmit(); return 1; })()`);
await dormir(7000);
comprobar('entrar con la clave nueva', await ev("location.pathname.endsWith('predictor.html') && !!Interfaz.estado.usuario"));

await ev(`(() => { const k = 'predictor.cuentas.v1'; const d = JSON.parse(localStorage.getItem(k));
  d.usuarios[0].vence = '2020-01-01T00:00:00.000Z'; localStorage.setItem(k, JSON.stringify(d)); location.reload(); return 1; })()`);
await dormir(7000);
comprobar('el vencimiento bloquea con el muro', await ev("!document.querySelector('#muro').hidden"));
comprobar('el muro ofrece dos planes', await ev("document.querySelectorAll('[data-accion=\"activar-plan\"]').length === 2"));

await ev("document.querySelector('[data-accion=\"activar-plan\"][data-plan=\"pro\"]').click()");
await dormir(3000);
comprobar('solicitar Pro queda pendiente de aprobación',
  await ev("!document.querySelector('#muro').hidden && Interfaz.estado.suscripcion.plan !== 'pro' && document.querySelector('#muro').textContent.includes('Solicitud pendiente: Pro')"),
  await ev("Interfaz.estado.suscripcion.plan + ' / ' + document.querySelector('#muro').textContent.includes('Solicitud pendiente: Pro')"));

// La cuenta del autor/master ya existe en este navegador. Se crea aquí para aprobar.
await ev(`(async () => {
  const r = await Cuenta.registrar({
    nombre: 'Alejandro Carnevali', correo: 'racarnevalig@gmail.com',
    clave: 'Master1234', repetida: 'Master1234',
    pregunta: '¿Ciudad donde naciste?', respuesta: 'Caracas'
  });
  if (!r.ok) throw new Error(r.error || 'no se pudo crear la cuenta master');
  return 1;
})()`);
await ev("location.reload(); 1");
await dormir(7000);
await ev("document.querySelector('[data-accion=\"planes\"]').click()");
await dormir(500);
await ev("document.querySelector('[data-accion=\"solicitud-aprobar\"]').click()");
await dormir(500);
await ev("document.querySelector('[data-accion=\"cerrar-muro\"]').click()");
await dormir(300);
await ev("document.querySelector('[data-accion=\"salir\"]').click()");
await dormir(5000);
await ev(`(() => { const f = document.querySelector('#f-ingresar');
  f.correo.value = 'ana@ejemplo.com'; f.clave.value = 'Nueva12345'; f.requestSubmit(); return 1; })()`);
await dormir(7000);
comprobar('el master aprueba Pro y Ana recupera el panel',
  await ev("location.pathname.endsWith('predictor.html') && Interfaz.estado.usuario.correo === 'ana@ejemplo.com' && Interfaz.estado.suscripcion.plan === 'pro' && document.querySelector('#muro').hidden"),
  await ev("Interfaz.estado.usuario.nombre + ' / ' + Interfaz.estado.suscripcion.plan + ' / muro=' + !document.querySelector('#muro').hidden"));

await ev("location.href = 'manual.html'");
await dormir(2500);
comprobar('el manual abre con su índice',
  await ev("document.title.includes('Manual del usuario') && document.querySelectorAll('.indice a').length >= 10"));
comprobar('el manual explica las noticias y el área de API retirada',
  await ev("document.body.textContent.includes('tres noticias cripto principales del día') && document.body.textContent.includes('Se retiró por completo el área')"));

comprobar('sin errores de consola', errores.length === 0, errores.slice(0, 3));

const fallos = resultados.filter((r) => !r.ok).length;
console.log('\n' + '-'.repeat(52));
console.log('Humo de extremo a extremo: ' + (resultados.length - fallos) + '/' + resultados.length + ' comprobaciones');
console.log('-'.repeat(52));

ws.close();
proceso.kill();
process.exit(fallos ? 1 : 0);
