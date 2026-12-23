// Auditoría de las páginas públicas de predictor/: index.html y acceso.html.
// Comprueba estructura, enlaces, precios, avisos legales y recursos locales.
//
// Ejecutar:  node predictor/auditoria/auditar-paginas.mjs
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..');
const leer = (nombre) => readFileSync(join(raiz, nombre), 'utf8');

const landing = leer('index.html');
const acceso = leer('acceso.html');
const manual = leer('manual.html');
const panel = leer('predictor.html');

let total = 0;
let fallos = 0;
const detalle = [];

function prueba(nombre, fn) {
  total += 1;
  try {
    fn();
    detalle.push({ nombre, ok: true });
    console.log('  ok    ' + nombre);
  } catch (e) {
    fallos += 1;
    detalle.push({ nombre, ok: false, error: e.message });
    console.log('  FALLO ' + nombre + ' — ' + e.message);
  }
}

function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

function igual(actual, esperado, mensaje) {
  if (actual !== esperado) {
    throw new Error(mensaje + ' — esperado ' + JSON.stringify(esperado) + ', obtenido ' + JSON.stringify(actual));
  }
}

function etiquetasBalanceadas(html, etiqueta) {
  const abre = (html.match(new RegExp('<' + etiqueta + '(\\s|>)', 'g')) || []).length;
  const cierra = (html.match(new RegExp('</' + etiqueta + '>', 'g')) || []).length;
  return abre === cierra;
}

console.log('\nlanding');

prueba('es un documento completo y con contenido', () => {
  afirmar(/^<!doctype html>/i.test(landing.trim()), 'doctype');
  afirmar(/<\/html>\s*$/.test(landing), 'cierre');
  afirmar(landing.includes('class="hero"'), 'hero');
  afirmar(landing.length > 12000, 'tamaño de landing, no de esbozo');
});

prueba('lleva el nombre, la propuesta y el aviso de autoría', () => {
  afirmar(landing.includes('<title>Predictor Cripto'), 'título');
  afirmar(/<h1>[\s\S]*?reglas[\s\S]*?<\/h1>/.test(landing), 'titular');
  afirmar(landing.includes('© 2026 Alejandro Carnevali'), 'autoría');
  afirmar(/name="author" content="Alejandro Carnevali"/.test(landing), 'metadato de autoría');
  afirmar(landing.includes('No es asesoría financiera'), 'aviso legal');
});

prueba('no carga nada de fuera: sin scripts ni hojas externas', () => {
  igual((landing.match(/<script/gi) || []).length, 0, 'la landing no necesita JavaScript');
  afirmar(!/<link[^>]+rel=["']stylesheet/i.test(landing), 'sin hojas externas');
  const recursos = landing.match(/(?:src|poster|data)="(https?:)?\/\/[^"]+"/g) || [];
  const hojas = landing.match(/<link[^>]+href="(https?:)?\/\/[^"]+"/g) || [];
  igual(recursos.length + hojas.length, 0, 'sin recursos remotos: ' + recursos.concat(hojas).slice(0, 2).join(', '));
});

prueba('el Bot automático está oculto en los perfiles pero conserva su código', () => {
  afirmar(!landing.includes('automatico.html'), 'la landing no debe enlazar el bot');
  afirmar(!landing.includes('id="automatico"'), 'la landing no debe tener la sección del bot');
  afirmar(!/bot autom[áa]tico/i.test(landing), 'la landing no debe anunciar el bot automático');
  afirmar(panel.includes('id="panel-automatico"'), 'el panel principal debe conservar la sección del bot');
  afirmar(panel.includes('src="automatico.html?embebido=1"'), 'el bot debe conservar el iframe en el panel');
  afirmar(/<a[^>]*class="[^"]*enlace-automatico[^"]*"[^>]*\shidden(?:\s|>)/.test(panel), 'el acceso al bot debe estar oculto');
  afirmar(/<section[^>]*id="panel-automatico"[^>]*\shidden(?:\s|>)/.test(panel), 'la sección del bot debe estar oculta');
  afirmar(panel.includes('id="panel-aciertos"'), 'el panel debe tener el reporte de aciertos');
  afirmar(panel.includes('href="#panel-aciertos"'), 'el panel debe tener acceso directo al reporte');
});

prueba('enlaza con el registro, el acceso y el panel', () => {
  afirmar(landing.includes('href="acceso.html?modo=registro"'), 'registro');
  afirmar(landing.includes('href="acceso.html"'), 'acceso');
  afirmar(landing.includes('href="predictor.html"'), 'panel');
  afirmar(landing.includes('href="index.html"'), 'inicio');
  afirmar(landing.includes('href="manual.html"'), 'manual del usuario');
  afirmar(landing.includes('href="https://t.me/AlejandroCarnevaliCriptoTrading"'), 'contacto de Telegram');
  afirmar(/<a class="tg-flotante" href="https:\/\/t\.me\/AlejandroCarnevaliCriptoTrading" target="_blank" rel="noopener noreferrer"/.test(landing), 'botón de Telegram en otra pestaña y con rel seguro');
});

prueba('presenta las tres tarifas y la prueba', () => {
  afirmar(landing.includes('US$ 0') && landing.includes('US$ 19') && landing.includes('US$ 49'), 'precios');
  afirmar(landing.includes('14 días'), 'prueba');
  igual((landing.match(/class="precio[ "]/g) || []).length >= 3, true, 'tres tarjetas de precio');
  afirmar(landing.includes('demostración'), 'avisa que el cobro es simulado');
});

prueba('anuncia el gráfico profesional y aclara que es propio', () => {
  afirmar(landing.includes('Gráfico profesional'), 'tarjeta del gráfico');
  afirmar(landing.includes('Dibujos y alertas'), 'tarjeta de dibujos y alertas');
  afirmar(landing.includes('12') && landing.includes('marcos'), 'doce marcos');
  afirmar(landing.includes('Heikin Ashi'), 'tipos de gráfico');
  afirmar(landing.includes('sin afiliación con TradingView'), 'aviso de no afiliación');
  afirmar(landing.includes('KUCOIN:SOLUSDT'), 'símbolo del enlace público');
});

prueba('explica lo que el producto no hace', () => {
  afirmar(landing.includes('no envía órdenes') || landing.includes('no ejecuta'), 'sin ejecución de órdenes');
  afirmar(landing.includes('pide claves de exchange'), 'no pide claves de exchange');
  afirmar(!/clave de Binance|Clave API/i.test(landing), 'sin área de API de Binance');
});

prueba('las etiquetas están balanceadas', () => {
  for (const etiqueta of ['div', 'section', 'header', 'footer', 'main', 'article', 'details', 'summary', 'nav', 'a']) {
    afirmar(etiquetasBalanceadas(landing, etiqueta), '<' + etiqueta + '>');
  }
});

prueba('los recursos locales existen', () => {
  afirmar(existsSync(join(raiz, 'logo.svg')), 'falta logo.svg');
  afirmar(existsSync(join(raiz, 'capturas', 'panel.png')), 'falta la captura del panel');
  afirmar(landing.includes('src="logo.svg"'), 'no referencia el logo');
  afirmar(landing.includes('capturas/panel.png'), 'no muestra la captura');
});

console.log('\nacceso');

prueba('es un documento completo con los tres formularios', () => {
  afirmar(/^<!doctype html>/i.test(acceso.trim()), 'doctype');
  afirmar(acceso.includes('id="f-ingresar"'), 'ingreso');
  afirmar(acceso.includes('id="f-registrar"'), 'registro');
  afirmar(acceso.includes('id="f-recuperar"'), 'recuperación');
  afirmar(acceso.includes('Predictor Cripto'), 'marca');
});

prueba('es autocontenida: un estilo y un script', () => {
  igual((acceso.match(/<style/gi) || []).length, 1, 'un estilo');
  igual((acceso.match(/<script/gi) || []).length, 1, 'un script');
  afirmar(!/<script[^>]+src=/i.test(acceso), 'sin scripts externos');
  afirmar(!/<link[^>]+rel=["']stylesheet/i.test(acceso), 'sin hojas externas');
});

prueba('lleva el logo incrustado y el aviso de autoría', () => {
  afirmar(acceso.includes('<svg'), 'logo vectorial incrustado');
  afirmar(acceso.includes('© 2026 Alejandro Carnevali'), 'autoría');
  afirmar(acceso.includes('no hay servidor') || acceso.includes('No hay servidor'), 'explica que la cuenta es local');
});

prueba('enlaza con la landing y con el panel', () => {
  afirmar(acceso.includes('href="index.html"'), 'volver al inicio');
  afirmar(acceso.includes("destino: 'predictor.html'"), 'destino tras entrar');
});

prueba('no guarda ni muestra claves en el marcado', () => {
  afirmar(!/value="[^"]{8,}"/.test(acceso), 'sin valores precargados');
  afirmar(!/Clave1234|contraseña real/i.test(acceso), 'sin credenciales de ejemplo');
});

prueba('el enlace ?modo=registro abre la pestaña de registro', () => {
  const codigo = /<script>([\s\S]*?)<\/script>/.exec(acceso)[1];
  const formularios = {
    ingresar: { hidden: false, addEventListener() {} },
    registrar: { hidden: true, addEventListener() {} },
    recuperar: { hidden: true, addEventListener() {} }
  };
  const botones = ['ingresar', 'registrar'].map((modo) => ({
    modo,
    attrs: { 'data-modo': modo },
    getAttribute(nombre) { return this.attrs[nombre] ?? null; },
    setAttribute(nombre, valor) { this.attrs[nombre] = valor; },
    addEventListener() {}
  }));
  const porSelector = {
    '#f-ingresar': formularios.ingresar,
    '#f-registrar': formularios.registrar,
    '#f-recuperar': formularios.recuperar,
    '#mensaje': { hidden: true, className: '', textContent: '' },
    '#pregunta-mostrada': { hidden: true, textContent: '' },
    '#ir-recuperar': { addEventListener() {} },
    '#f-recuperar [name="correo"]': { addEventListener() {}, value: '' }
  };
  const documento = {
    readyState: 'complete',
    querySelector: (selector) => porSelector[selector] || null,
    querySelectorAll: (selector) => (selector === '[data-modo]' ? botones : []),
    addEventListener() {}
  };
  const sandbox = {
    console, document: documento, URLSearchParams,
    window: { location: { search: '?modo=registro', href: '' } },
    crypto: webcrypto, TextEncoder, setTimeout, clearTimeout,
    FormData: class { forEach() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }
  };
  vm.createContext(sandbox);
  vm.runInContext(codigo, sandbox, { filename: 'acceso.html' });

  afirmar(!formularios.registrar.hidden, 'el formulario de registro debe verse');
  afirmar(formularios.ingresar.hidden, 'el de ingreso debe quedar oculto');
  afirmar(formularios.recuperar.hidden, 'el de recuperación debe quedar oculto');
  igual(botones.find((b) => b.modo === 'registrar').attrs['aria-pressed'], 'true', 'pestaña activa');
});

console.log('\nmanual del usuario');

prueba('es un documento completo, con contenido y autoría', () => {
  afirmar(/^<!doctype html>/i.test(manual.trim()), 'doctype');
  afirmar(/<\/html>\s*$/.test(manual), 'cierre');
  afirmar(manual.includes('<title>Predictor Cripto · Manual del usuario</title>'), 'título');
  afirmar(/name="author" content="Alejandro Carnevali"/.test(manual), 'metadato de autoría');
  afirmar(manual.includes('© 2026 Alejandro Carnevali'), 'aviso de autoría');
  afirmar(manual.length > 18000, 'tamaño de manual, no de esbozo');
});

prueba('es autocontenido y sin recursos remotos', () => {
  igual((manual.match(/<script/gi) || []).length, 0, 'sin scripts');
  afirmar(!/<link[^>]+rel=["']stylesheet/i.test(manual), 'sin hojas externas');
  const recursos = manual.match(/(?:src|href)="(https?:)?\/\/[^"]+"/g) || [];
  igual(recursos.length, 0, 'sin recursos remotos: ' + recursos.slice(0, 2).join(', '));
  afirmar(manual.includes('src="logo.svg"'), 'logo local');
});

prueba('enlaza con la landing, el acceso y el panel', () => {
  afirmar(manual.includes('href="index.html"'), 'inicio');
  afirmar(manual.includes('href="acceso.html"'), 'acceso');
  afirmar(manual.includes('href="predictor.html"'), 'panel');
});

prueba('cubre los temas que el usuario necesita', () => {
  for (const ancla of ['#que-es', '#cuenta', '#panel', '#grafico', '#estrategias', '#noticias', '#backtest', '#planes', '#problemas', '#limites']) {
    afirmar(manual.includes('id="' + ancla.slice(1) + '"'), 'falta la sección ' + ancla);
    afirmar(manual.includes('href="' + ancla + '"'), 'falta el enlace ' + ancla);
  }
  afirmar(/tres noticias/i.test(manual), 'explica las tres noticias del día');
  afirmar(/no pide claves/i.test(manual), 'aclara que no pide claves');
});

prueba('el manual explica el gráfico, los dibujos y las alertas', () => {
  afirmar(manual.includes('El gráfico profesional'), 'título de la sección');
  for (const tema of ['Heikin Ashi', 'Fibonacci', 'ATR', 'VWAP', 'Alertas', 'KUCOIN:SOLUSDT', 'Atajos de teclado']) {
    afirmar(manual.includes(tema), 'falta ' + tema);
  }
  afirmar(manual.includes('sin afiliación con TradingView'), 'límite de marca');
  afirmar(manual.includes('capturas/grafico-profesional.png'), 'captura del gráfico');
});

prueba('las imágenes que muestra existen y las etiquetas están balanceadas', () => {
  for (const captura of ['capturas/panel.png', 'capturas/acceso.png', 'capturas/backtest.png', 'capturas/muro.png', 'capturas/noticias.png', 'capturas/grafico-profesional.png']) {
    afirmar(existsSync(join(raiz, captura)), 'falta ' + captura);
    afirmar(manual.includes(captura), 'no muestra ' + captura);
  }
  for (const etiqueta of ['div', 'section', 'header', 'footer', 'article', 'aside', 'table', 'figure', 'ol', 'ul', 'nav']) {
    afirmar(etiquetasBalanceadas(manual, etiqueta), '<' + etiqueta + '>');
  }
});

const ok = total - fallos;
console.log('\n' + '─'.repeat(52));
console.log('Auditoría de páginas: ' + ok + '/' + total + ' pruebas en verde');
if (fallos) {
  console.log('Fallos: ' + fallos);
  for (const d of detalle.filter((x) => !x.ok)) console.log(' · ' + d.nombre + ' → ' + d.error);
}
console.log('─'.repeat(52));
process.exit(fallos ? 1 : 0);
