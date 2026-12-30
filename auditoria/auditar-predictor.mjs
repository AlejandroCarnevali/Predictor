// Auditoría de predictor/predictor.html.
// Extrae el <script>, lo ejecuta en un contexto aislado (sin navegador) y
// comprueba indicadores, estrategias, niveles, motor, formato, almacén,
// vistas, acciones y el arranque completo contra un DOM simulado.
//
// Ejecutar:  node predictor/auditoria/auditar-predictor.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const aqui = dirname(fileURLToPath(import.meta.url));
const RUTA = join(aqui, '..', 'predictor.html');
const html = readFileSync(RUTA, 'utf8');

/* ------------------------------------------------------------ mini marco de pruebas */

let total = 0;
let fallos = 0;
const detalle = [];

async function prueba(nombre, fn) {
  total += 1;
  try {
    await fn();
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

function casi(actual, esperado, tolerancia, mensaje) {
  if (!(Math.abs(actual - esperado) <= tolerancia)) {
    throw new Error(mensaje + ' — esperado ~' + esperado + ', obtenido ' + actual);
  }
}

/* ------------------------------------------------------------ carga aislada */

const bloque = /<script>([\s\S]*?)<\/script>/.exec(html);
if (!bloque) {
  console.error('No se encontró el bloque <script> en predictor.html');
  process.exit(2);
}
const codigo = bloque[1];

function lienzoFalso(ancho = 900, alto = 400) {
  const contexto = new Proxy({}, {
    get: (destino, clave) => (clave in destino ? destino[clave] : () => {}),
    set: (destino, clave, valor) => { destino[clave] = valor; return true; }
  });
  return {
    clientWidth: ancho,
    clientHeight: alto,
    width: 0,
    height: 0,
    getContext: () => contexto,
    addEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: ancho, height: alto })
  };
}

function crearSandbox({ conDOM = false, conAlmacen = true, conFetch = false, fetchImpl = null } = {}) {
  const memoria = new Map();
  const sesion = new Map();
  const elementos = new Map();
  const oyentes = new Map();
  let alCargar = null;

  const elemento = (id) => {
    if (elementos.has(id)) return elementos.get(id);
    const base = {
      id,
      innerHTML: '',
      textContent: '',
      hidden: false,
      className: '',
      style: {},
      dataset: {},
      value: '',
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      getAttribute: () => null,
      setAttribute: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      querySelector: () => null,
      querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 400 }),
      focus: () => {},
      appendChild: () => {}
    };
    elementos.set(id, base);
    return base;
  };

  for (const id of ['velas', 'rsi', 'oscilador', 'equidad']) elementos.set(id, lienzoFalso());

  const documento = {
    readyState: conDOM ? 'loading' : 'complete',
    hidden: false,
    documentElement: { className: 'oscuro' },
    getElementById: (id) => (conDOM ? elemento(id) : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (tipo, fn) => {
      if (!oyentes.has(tipo)) oyentes.set(tipo, []);
      oyentes.get(tipo).push(fn);
      if (tipo === 'DOMContentLoaded') alCargar = fn;
    },
    removeEventListener: () => {}
  };

  const sandbox = {
    console,
    Intl,
    Date,
    Math,
    JSON,
    Number,
    String,
    Array,
    Object,
    Boolean,
    Promise,
    Error,
    RegExp,
    Map,
    Set,
    Uint8Array,
    TextEncoder,
    TextDecoder,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    document: documento,
    window: {
      addEventListener: () => {},
      devicePixelRatio: 1,
      open: () => null,
      location: { href: 'file:///predictor.html' }
    },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    navigator: { userAgent: 'node' },
    crypto: webcrypto,
    sessionStorage: {
      getItem: (k) => (sesion.has(k) ? sesion.get(k) : null),
      setItem: (k, v) => { sesion.set(k, String(v)); },
      removeItem: (k) => { sesion.delete(k); }
    }
  };
  if (conAlmacen) {
    sandbox.localStorage = {
      getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
      setItem: (k, v) => { memoria.set(k, String(v)); },
      removeItem: (k) => { memoria.delete(k); }
    };
  }
  if (fetchImpl) sandbox.fetch = fetchImpl;
  else if (conFetch) sandbox.fetch = async () => { throw new Error('red no disponible en la auditoría'); };

  vm.createContext(sandbox);
  vm.runInContext(codigo, sandbox, { filename: 'predictor.html' });

  return { sandbox, documento, elementos, oyentes, memoria, cargar: () => (alCargar ? alCargar() : null) };
}

const base = crearSandbox();
const P = base.sandbox.Panel;
const I = base.sandbox.Interfaz;
const G = base.sandbox.Grafico;

if (!P || !I || !G) {
  console.error('predictor.html no expuso Panel/Interfaz/Grafico; no se puede auditar.');
  process.exit(2);
}

const velasDemo = P.Datos.velasDemo('BTC/USDT', '15m', 500);
const params = {
  bbLen: 20, bbDesv: 2, rsiLen: 14, rsiPiso: 40, rsiTecho: 60,
  emaRapida: 10, emaLenta: 50, momento: 3,
  bbrsiBB: 100, bbrsiRsi: 8, bbrsiPiso: 50, bbrsiTecho: 50,
  tp: 2, sl: 1, espejo: false
};

const esperar = (ms = 40) => new Promise((listo) => setTimeout(listo, ms));

/* ------------------------------------------------------------ estructura */

console.log('\nestructura del archivo');

await prueba('es un documento HTML completo y con contenedor', () => {
  afirmar(/^<!doctype html>/i.test(html.trim()), 'debe empezar con doctype');
  afirmar(/<\/html>\s*$/.test(html), 'debe cerrar html');
  afirmar(html.includes('id="app"'), 'debe tener el contenedor app');
  afirmar(html.includes('id="velas"'), 'debe tener el lienzo de velas');
});

await prueba('un solo <style> y un solo <script>, sin código externo', () => {
  igual((html.match(/<style/gi) || []).length, 1, 'hojas de estilo');
  igual((html.match(/<script/gi) || []).length, 1, 'scripts');
  afirmar(!/<script[^>]+src=/i.test(html), 'sin scripts externos');
  afirmar(!/<link[^>]+rel=["']stylesheet/i.test(html), 'sin hojas externas');
});

await prueba('solo habla con los hosts declarados', () => {
  const urls = html.match(/https?:\/\/[^\s'"`)]+/g) || [];
  const permitidas = /^(https:\/\/api\.binance\.com|https:\/\/data-api\.binance\.vision|https:\/\/stream\.binance\.com|https:\/\/api\.alternative\.me|https:\/\/api\.rss2json\.com|https:\/\/www\.criptonoticias\.com|https:\/\/criptonoticias\.com|https:\/\/cointelegraph\.com|https:\/\/t\.me)/;
  const intrusas = urls.filter((u) => !permitidas.test(u));
  afirmar(intrusas.length === 0, 'URLs no permitidas: ' + intrusas.slice(0, 3).join(', '));
});

await prueba('no queda el área de API de Binance', () => {
  afirmar(!html.includes('panel-conexion'), 'sin contenedor de conexión');
  afirmar(!/X-MBX-APIKEY/.test(codigo), 'sin cabecera de clave privada');
  afirmar(!/api\.binance\.com\/api\/v3\/account/.test(codigo), 'sin consulta de cuenta');
  afirmar(!codigo.includes('probarConexion'), 'sin comprobación de credenciales');
  afirmar(html.includes('id="panel-noticias"'), 'con contenedor de noticias');
});

await prueba('lleva el aviso de autoría', () => {
  afirmar(html.includes('© 2026 Alejandro Carnevali'), 'falta el aviso de autoría');
  afirmar(/name="author" content="Alejandro Carnevali"/.test(html), 'falta el metadato de autoría');
});

await prueba('lleva el nombre del producto', () => {
  afirmar(/<title>Predictor Cripto ·/.test(html), 'el título debe nombrar el producto');
  afirmar(html.includes('<h1>Predictor Cripto</h1>'), 'la cabecera debe nombrar el producto');
  afirmar(!/Timón Cripto/.test(html), 'no deben quedar restos del nombre anterior');
});

await prueba('no usa salidas peligrosas ni evaluación dinámica', () => {
  afirmar(!/\balert\s*\(/.test(codigo), 'no debe usar alert');
  afirmar(!/document\.write/.test(codigo), 'no debe usar document.write');
  afirmar(!/\beval\s*\(/.test(codigo), 'no debe usar eval');
  afirmar(!/new Function\s*\(/.test(codigo), 'no debe construir funciones desde texto');
});

await prueba('las etiquetas del documento están balanceadas', () => {
  const sinScript = html.replace(/<script>[\s\S]*?<\/script>/g, '').replace(/<style>[\s\S]*?<\/style>/g, '');
  for (const etiqueta of ['div', 'section', 'aside', 'main', 'header', 'footer', 'nav', 'form']) {
    const abre = (sinScript.match(new RegExp('<' + etiqueta + '(\\s|>)', 'g')) || []).length;
    const cierra = (sinScript.match(new RegExp('</' + etiqueta + '>', 'g')) || []).length;
    igual(abre, cierra, 'etiquetas <' + etiqueta + '>');
  }
});

await prueba('el entregable tiene tamaño de producto, no de esbozo', () => {
  afirmar(html.length > 60 * 1024, 'debe superar 60 KB, mide ' + Math.round(html.length / 1024) + ' KB');
  afirmar(!/\bTODO\b|\bFIXME\b|pendiente de implementar/.test(codigo), 'sin tareas pendientes en el código');
});

/* ------------------------------------------------------------ indicadores */

console.log('\nindicadores');

await prueba('sma rellena con NaN y promedia la ventana', () => {
  const s = P.Ind.sma([1, 2, 3, 4, 5], 3);
  igual(s.length, 5, 'longitud');
  afirmar(Number.isNaN(s[0]) && Number.isNaN(s[1]), 'los dos primeros deben ser NaN');
  igual(s[2], 2, 'media de 1..3');
  igual(s[4], 4, 'media de 3..5');
});

await prueba('sma con ventana mayor que la serie devuelve todo NaN', () => {
  const s = P.Ind.sma([1, 2, 3], 10);
  afirmar(s.every((v) => Number.isNaN(v)), 'todo NaN');
});

await prueba('ema de una serie constante es la constante', () => {
  const s = P.Ind.ema([7, 7, 7, 7, 7], 4);
  s.forEach((v) => casi(v, 7, 1e-12, 'ema constante'));
});

await prueba('ema arranca en el primer dato y converge a la media', () => {
  const s = P.Ind.ema([10, 20], 3);
  igual(s[0], 10, 'primer valor');
  casi(s[1], 10 * 0.5 + 20 * 0.5, 1e-12, 'segundo paso');
});

await prueba('desvío estándar poblacional con fixture exacto', () => {
  const s = P.Ind.desvio([2, 4, 4, 4, 5, 5, 7, 9], 8);
  casi(s[7], 2, 1e-12, 'desvío de 2,4,4,4,5,5,7,9');
});

await prueba('bandas: media, sigma y amplitud coherentes', () => {
  const b = P.Ind.bandas([2, 4, 4, 4, 5, 5, 7, 9], 8, 2);
  casi(b.media[7], 5, 1e-12, 'media');
  casi(b.superior[7] - b.media[7], 4, 1e-12, 'superior = media + 2 sigma');
  casi(b.ancho[7], 8, 1e-12, 'ancho = 4 sigma');
});

await prueba('bandas: NaN durante el calentamiento', () => {
  const b = P.Ind.bandas([1, 2, 3, 4, 5], 4, 2);
  afirmar(Number.isNaN(b.media[2]) && Number.isNaN(b.inferior[2]), 'NaN antes de la ventana');
  afirmar(Number.isFinite(b.media[3]), 'valor válido al completar la ventana');
});

await prueba('rsi de una serie que solo sube es 100', () => {
  const serie = Array.from({ length: 40 }, (_, i) => 100 + i);
  const r = P.Ind.rsi(serie, 14);
  casi(r[39], 100, 1e-9, 'rsi sin pérdidas');
});

await prueba('rsi de una serie que solo baja es 0', () => {
  const serie = Array.from({ length: 40 }, (_, i) => 200 - i);
  const r = P.Ind.rsi(serie, 14);
  casi(r[39], 0, 1e-9, 'rsi sin ganancias');
});

await prueba('rsi: calentamiento NaN y rango 0..100 con datos reales', () => {
  const r = P.Ind.rsi(velasDemo.map((v) => v.cierre), 14);
  afirmar(r.slice(0, 14).every((v) => Number.isNaN(v)), 'primeros 14 NaN');
  const validos = r.filter((v) => Number.isFinite(v));
  afirmar(validos.length > 400, 'debe haber valores válidos');
  afirmar(validos.every((v) => v >= 0 && v <= 100), 'rango 0..100');
});

await prueba('atr: cero en un mercado plano y positivo con rango', () => {
  const planas = Array.from({ length: 30 }, (_, i) => ({ hora: i, abrir: 100, alto: 100, bajo: 100, cierre: 100, volumen: 1 }));
  casi(P.Ind.atr(planas, 14)[29], 0, 1e-12, 'atr plano');
  afirmar(P.Ind.atr(velasDemo, 14)[499] > 0, 'atr con mercado real');
});

/* ------------------------------------------------------------ gráfico profesional */

console.log('\ngráfico y herramientas');

await prueba('el lector de pares entiende el símbolo del enlace público', () => {
  igual(P.normalizarPar('KUCOIN:SOLUSDT'), 'SOL/USDT', 'prefijo de exchange');
  igual(P.normalizarPar('solusdt'), 'SOL/USDT', 'sin barra');
  igual(P.normalizarPar(' SOL/USDT '), 'SOL/USDT', 'espacios y minúsculas');
  igual(P.normalizarPar('BINANCE:BTCUSDT'), 'BTC/USDT', 'otro exchange');
  igual(P.normalizarPar('USDT/USDT'), null, 'base y cotización iguales');
  igual(P.normalizarPar('SOL'), null, 'sin cotización');
  igual(P.normalizarPar(''), null, 'vacío');
  igual(P.normalizarPar('BTC/EUR'), 'BTC/EUR', 'cotización admitida');
  igual(P.normalizarPar('BTC/JPY'), null, 'cotización no admitida');
});

await prueba('el gráfico ofrece cinco tipos y cinco osciladores', () => {
  igual(G.TIPOS.length, 5, 'tipos');
  igual(G.OSCILADORES.length, 5, 'osciladores');
  igual(G.SUPERPUESTOS.length, 5, 'superpuestos');
  afirmar(G.TIPOS.some((t) => t.id === 'heikin'), 'heikin ashi');
  afirmar(G.OSCILADORES.some((o) => o.id === 'macd'), 'macd');
});

await prueba('heikin ashi conserva horas y suaviza los precios', () => {
  const ha = G.Indicadores.heikinAshi(velasDemo.slice(0, 10));
  igual(ha.length, 10, 'longitud');
  igual(ha[0].hora, velasDemo[0].hora, 'hora');
  casi(ha[0].cierre, (velasDemo[0].abrir + velasDemo[0].alto + velasDemo[0].bajo + velasDemo[0].cierre) / 4, 1e-12, 'cierre HA');
  casi(ha[0].abrir, (velasDemo[0].abrir + velasDemo[0].cierre) / 2, 1e-12, 'apertura HA');
  for (const v of ha) {
    afirmar(v.alto >= Math.max(v.abrir, v.cierre) - 1e-9, 'máximo coherente');
    afirmar(v.bajo <= Math.min(v.abrir, v.cierre) + 1e-9, 'mínimo coherente');
  }
});

await prueba('macd alinea línea, señal e histograma', () => {
  const cierres = velasDemo.map((v) => v.cierre);
  const m = G.Indicadores.macd(cierres, 12, 26, 9);
  igual(m.linea.length, cierres.length, 'línea');
  igual(m.senal.length, cierres.length, 'señal');
  igual(m.histograma.length, cierres.length, 'histograma');
  for (const i of [30, 120, 300, 499]) {
    casi(m.histograma[i], m.linea[i] - m.senal[i], 1e-9, 'histograma en ' + i);
  }
});

await prueba('el estocástico queda entre 0 y 100', () => {
  const est = G.Indicadores.estocastico(velasDemo, 14, 3, 3);
  const validos = est.k.filter((v) => Number.isFinite(v));
  afirmar(validos.length > 400, 'hay valores');
  afirmar(validos.every((v) => v >= 0 && v <= 100), 'rango de %K');
  afirmar(est.d.filter((v) => Number.isFinite(v)).every((v) => v >= 0 && v <= 100), 'rango de %D');
});

await prueba('el vwap se reinicia cada día y pondera por volumen', () => {
  const dia = Date.UTC(2026, 0, 1, 0, 0, 0);
  const velas = [
    { hora: dia, abrir: 10, alto: 10, bajo: 10, cierre: 10, volumen: 2 },
    { hora: dia + 60000, abrir: 20, alto: 20, bajo: 20, cierre: 20, volumen: 2 },
    { hora: dia + 86400000, abrir: 30, alto: 30, bajo: 30, cierre: 30, volumen: 1 }
  ];
  const v = G.Indicadores.vwap(velas, true);
  casi(v[0], 10, 1e-9, 'primera vela');
  casi(v[1], 15, 1e-9, 'media ponderada del día');
  casi(v[2], 30, 1e-9, 'reinicio al día siguiente');
});

await prueba('la serie de la vista reúne todos los indicadores', () => {
  const s = G.Indicadores.series(velasDemo, '15m');
  igual(s.sma20.length, velasDemo.length, 'sma20');
  igual(s.ema200.length, velasDemo.length, 'ema200');
  igual(s.heikin.length, velasDemo.length, 'heikin');
  igual(s.macd.linea.length, velasDemo.length, 'macd');
  igual(s.estocastico.k.length, velasDemo.length, 'estocástico');
  igual(s.vwap.length, velasDemo.length, 'vwap');
  afirmar(Number.isFinite(s.rsi[velasDemo.length - 1]), 'rsi final');
});

await prueba('la ventana recorta y respeta el desplazamiento', () => {
  const v = G.Geom.ventana(100, 30, 10);
  igual(v.inicio, 60, 'inicio');
  igual(v.fin, 90, 'fin');
  igual(v.n, 30, 'cantidad');
  const corta = G.Geom.ventana(10, 30, 0);
  igual(corta.n, 10, 'no pide más velas que las que hay');
  const atras = G.Geom.ventana(100, 30, 999);
  igual(atras.inicio, 0, 'tope por la izquierda');
  igual(atras.fin, 30, 'fin con tope');
});

await prueba('el zoom conserva el ancla y no se sale del histórico', () => {
  const z = G.Geom.zoomVentana(500, 120, 0, 0.5, 380, 0.5);
  igual(z.visibles, 60, 'mitad de velas');
  igual(z.desplazamiento, 90, 'desplazamiento calculado');
  const borde = G.Geom.zoomVentana(500, 120, 0, 4, 499, 0.5);
  igual(borde.visibles, 480, 'zoom máximo');
  afirmar(borde.desplazamiento >= 0, 'no negativo');
  const movimiento = G.Geom.moverVentana(500, 120, 0, 20);
  igual(movimiento.desplazamiento, 20, 'paneo hacia atrás');
  igual(G.Geom.moverVentana(500, 120, 0, -5).desplazamiento, 0, 'no pasa del presente');
});

await prueba('el mapeo de precio a píxel es reversible en lineal y logarítmico', () => {
  const lineal = G.Geom.yDePrecio(120, 10, 300, 200, 100, false);
  casi(lineal, 250, 1e-9, 'y lineal');
  casi(G.Geom.precioDeY(lineal, 10, 300, 200, 100, false), 120, 1e-9, 'vuelta lineal');
  const log = G.Geom.yDePrecio(120, 10, 300, 200, 100, true);
  casi(G.Geom.precioDeY(log, 10, 300, 200, 100, true), 120, 1e-6, 'vuelta logarítmica');
  afirmar(log < lineal, 'el log comprime la parte baja hacia arriba');
});

await prueba('el rango de precios incluye velas, indicadores y dibujos', () => {
  const s = G.Indicadores.series(velasDemo, '15m');
  const dibujo = G.Dibujos.crear('horizontal', { t: velasDemo[10].hora, p: 9000 }, { t: velasDemo[10].hora, p: 9000 });
  const r = G.Geom.rangoPrecios(velasDemo, s, { inicio: 0, fin: 500, superpuestos: { sma20: true, bb: true }, dibujos: [dibujo] });
  afirmar(r.maximo > 9000, 'incluye el dibujo');
  afirmar(r.minimo < Math.min(...velasDemo.map((v) => v.bajo)), 'deja margen inferior');
  const sinDatos = G.Geom.rangoPrecios([], null, {});
  afirmar(sinDatos.maximo > sinDatos.minimo, 'rango de respaldo');
});

await prueba('los niveles de Fibonacci van de 0 a 1', () => {
  const f = G.Dibujos.fib(100, 200);
  igual(f.length, 7, 'siete niveles');
  casi(f[0].precio, 100, 1e-12, 'nivel 0');
  casi(f[3].precio, 150, 1e-12, 'nivel 0,5');
  casi(f[6].precio, 200, 1e-12, 'nivel 1');
});

await prueba('el impacto de un dibujo distingue el trazo de la lejanía', () => {
  const velas = velasDe([100, 101, 102, 103, 104]);
  const horizontal = G.Dibujos.crear('horizontal', { t: velas[1].hora, p: 101 }, { t: velas[1].hora, p: 101 }, { id: 'h' });
  afirmar(G.Dibujos.impacto(horizontal, { t: velas[3].hora, p: 101.005 }, velas, { rango: 10 }), 'toca la horizontal');
  afirmar(!G.Dibujos.impacto(horizontal, { t: velas[3].hora, p: 103 }, velas, { rango: 10 }), 'lejos de la horizontal');
  const tendencia = G.Dibujos.crear('tendencia', { t: velas[0].hora, p: 100 }, { t: velas[4].hora, p: 104 }, { id: 't' });
  afirmar(G.Dibujos.impacto(tendencia, { t: velas[2].hora, p: 102 }, velas, { rango: 10 }), 'sobre la tendencia');
  afirmar(!G.Dibujos.impacto(tendencia, { t: velas[2].hora, p: 110 }, velas, { rango: 10 }), 'lejos de la tendencia');
  const rectangulo = G.Dibujos.crear('rectangulo', { t: velas[0].hora, p: 100 }, { t: velas[4].hora, p: 104 }, { id: 'r' });
  afirmar(G.Dibujos.impacto(rectangulo, { t: velas[2].hora, p: 102 }, velas, { rango: 10 }), 'dentro del rectángulo');
  afirmar(!G.Dibujos.impacto(rectangulo, { t: velas[2].hora, p: 110 }, velas, { rango: 10 }), 'fuera del rectángulo');
  const fib = G.Dibujos.crear('fib', { t: velas[0].hora, p: 100 }, { t: velas[4].hora, p: 200 }, { id: 'f' });
  afirmar(G.Dibujos.impacto(fib, { t: velas[2].hora, p: 150 }, velas, { rango: 100 }), 'nivel 0,5');
  afirmar(!G.Dibujos.impacto(fib, { t: velas[2].hora, p: 155 }, velas, { rango: 100 }), 'entre niveles');
});

await prueba('sanitizar dibujos descarta basura, duplicados y excesos', () => {
  const bueno = G.Dibujos.crear('horizontal', { t: 1, p: 100 }, { t: 1, p: 100 }, { id: 'uno' });
  const lista = [bueno, { tipo: 'inventado' }, null, { ...bueno }, { ...bueno, id: 'dos', p1: -1 }];
  for (let i = 0; i < 250; i += 1) lista.push(G.Dibujos.crear('tendencia', { t: i, p: 100 }, { t: i + 1, p: 101 }, { id: 'mas-' + i }));
  const limpio = G.Dibujos.sanitizar(lista);
  igual(limpio.length, 200, 'tope de doscientos');
  igual(limpio[0].id, 'uno', 'conserva el primero');
  afirmar(limpio.every((d) => d.p1 > 0 && d.p2 > 0), 'precios positivos');
  igual(G.Dibujos.sanitizar('no es lista').length, 0, 'entrada inválida');
});

await prueba('mover un dibujo desplaza sus dos puntos sin precio negativo', () => {
  const d = G.Dibujos.crear('tendencia', { t: 1000, p: 100 }, { t: 2000, p: 110 }, { id: 'm' });
  const movido = G.Dibujos.mover(d, 500, 5);
  igual(movido.t1, 1500, 'tiempo inicial');
  igual(movido.t2, 2500, 'tiempo final');
  igual(movido.p1, 105, 'precio inicial');
  igual(movido.p2, 115, 'precio final');
  const bajo = G.Dibujos.mover(d, 0, -500);
  afirmar(bajo.p1 > 0 && bajo.p2 > 0, 'nunca precio negativo');
});

await prueba('crear una alerta valida precio y RSI', () => {
  const a = G.Alertas.crear({ simbolo: 'SOL/USDT', tipo: 'precio', condicion: 'arriba', valor: 100 }, { ahora: 1000 });
  afirmar(a && a.id, 'alerta creada');
  igual(a.disparada, false, 'nace sin disparar');
  igual(a.creada, 1000, 'marca de creación');
  igual(G.Alertas.crear({ simbolo: 'SOL/USDT', tipo: 'precio', valor: 0 }), null, 'precio cero');
  igual(G.Alertas.crear({ simbolo: 'SOL/USDT', tipo: 'rsi', valor: 120 }), null, 'rsi fuera de rango');
  igual(G.Alertas.crear({ simbolo: '', tipo: 'precio', valor: 10 }), null, 'sin símbolo');
  afirmar(G.Alertas.crear({ simbolo: 'SOL/USDT', tipo: 'rsi', valor: 70 }), 'rsi válido');
});

await prueba('una alerta de precio cruza una sola vez', () => {
  const a = G.Alertas.crear({ simbolo: 'SOL/USDT', tipo: 'precio', condicion: 'arriba', valor: 100 }, { ahora: 1000 });
  const sinCruce = G.Alertas.evaluar(a, { precio: 101, precioPrevio: 100.5, ahora: 2000 });
  igual(sinCruce.disparada, false, 'no cruza si ya estaba arriba');
  const cruce = G.Alertas.evaluar(a, { precio: 101, precioPrevio: 99, ahora: 2000 });
  igual(cruce.disparada, true, 'cruza al alza');
  igual(cruce.alerta.disparada, true, 'queda marcada');
  casi(cruce.alerta.valorAlDisparar, 101, 1e-12, 'valor al disparar');
  const otraVez = G.Alertas.evaluar(cruce.alerta, { precio: 103, precioPrevio: 101 });
  igual(otraVez.disparada, false, 'no vuelve a disparar');
  const abajo = G.Alertas.crear({ simbolo: 'SOL/USDT', tipo: 'precio', condicion: 'abajo', valor: 100 });
  igual(G.Alertas.evaluar(abajo, { precio: 99, precioPrevio: 101 }).disparada, true, 'cruza a la baja');
  igual(G.Alertas.evaluar(abajo, { precio: 98, precioPrevio: 99 }).disparada, false, 'ya estaba abajo');
});

await prueba('revisar alertas separa las disparadas de las que siguen', () => {
  const arriba = G.Alertas.crear({ simbolo: 'SOL/USDT', tipo: 'precio', condicion: 'arriba', valor: 100 }, { ahora: 1 });
  const abajo = G.Alertas.crear({ simbolo: 'SOL/USDT', tipo: 'precio', condicion: 'abajo', valor: 50 }, { ahora: 1 });
  const rsi = G.Alertas.crear({ simbolo: 'SOL/USDT', tipo: 'rsi', condicion: 'arriba', valor: 70 }, { ahora: 1 });
  const r = G.Alertas.revisar([arriba, abajo, rsi], { precio: 101, precioPrevio: 99, rsi: 72, rsiPrevio: 68, ahora: 2000 });
  igual(r.disparadas.length, 2, 'dos disparadas');
  igual(r.alertas.length, 3, 'tres alertas conservadas');
  afirmar(r.alertas.find((a) => a.tipo === 'rsi').disparada, 'rsi disparada');
  const limpio = G.Alertas.sanitizar([arriba, { tipo: 'x' }, null, { ...arriba }, abajo]);
  igual(limpio.length, 2, 'sin duplicados ni basura');
});

await prueba('la cuenta de cierre y el nombre de la captura', () => {
  const ts = new Date(2026, 0, 1, 10, 0, 0).getTime();
  igual(G.segundosParaCierre(ts, '15m', ts + 5 * 60000), 600, 'diez minutos');
  igual(G.segundosParaCierre(ts, '1h', ts + 59 * 60000), 60, 'un minuto');
  igual(G.segundosParaCierreActual('1h', Date.UTC(2026, 0, 1, 10, 30, 0)), 1800, 'media hora para cerrar');
  igual(G.segundosParaCierreActual('15m', Date.UTC(2026, 0, 1, 10, 14, 0)), 60, 'un minuto para cerrar');
  igual(G.formatearCuenta(600), '10 min 00 s', 'minutos y segundos');
  igual(G.formatearCuenta(3661), '1 h 01 min', 'con horas');
  igual(G.formatearCuenta(45), '45 s', 'solo segundos');
  igual(G.formatearCuenta(NaN), '—', 'sin dato');
  igual(G.nombreCaptura('SOL/USDT', '15m', 'velas', new Date(2026, 0, 1).getTime()),
    'predictor-SOLUSDT-15m-velas-2026-01-01.png', 'nombre de archivo');
});

/* ------------------------------------------------------------ estrategias */

console.log('\nestrategias');

function velasDe(cierres, volumen = 10) {
  return cierres.map((c, i) => ({ hora: i * 900000, abrir: i ? cierres[i - 1] : c, alto: c * 1.001, bajo: c * 0.999, cierre: c, volumen }));
}

await prueba('momentum detecta tres cierres al alza', () => {
  const velas = velasDe([100, 101, 103, 106, 110]);
  const r = P.calcularSenales('momento', velas, params);
  igual(r.senales[4].accion, 'LONG', 'última vela');
  afirmar(r.senales[4].motivo.includes('3'), 'el motivo menciona el periodo');
});

await prueba('momentum detecta tres cierres a la baja', () => {
  const velas = velasDe([110, 108, 105, 101, 96]);
  const r = P.calcularSenales('momento', velas, params);
  igual(r.senales[4].accion, 'SHORT', 'última vela');
});

await prueba('momentum no dispara con serie corta', () => {
  const r = P.calcularSenales('momento', velasDe([100, 101]), params);
  afirmar(r.senales.every((s) => s.accion === 'NONE'), 'sin señales');
});

await prueba('las señales quedan alineadas con las velas y con motivo', () => {
  for (const id of ['bb', 'ema', 'momento', 'bbrsi']) {
    const r = P.calcularSenales(id, velasDemo, params);
    igual(r.senales.length, velasDemo.length, 'longitud en ' + id);
    for (const s of r.senales) {
      if (s.accion === 'NONE') igual(s.motivo, '', 'NONE sin motivo');
      else {
        afirmar(['LONG', 'SHORT'].includes(s.accion), 'acción válida');
        afirmar(s.motivo.length > 20, 'motivo explicativo en ' + id);
      }
    }
  }
});

await prueba('bandas de Bollinger produce disparos reales', () => {
  const r = P.calcularSenales('bb', velasDemo, params);
  afirmar(r.senales.filter((s) => s.accion === 'LONG').length >= 1, 'al menos una compra');
  afirmar(r.metricas.rsi && r.metricas.inferior, 'expone métricas para el gráfico');
});

await prueba('cruce de EMA produce disparos reales', () => {
  const r = P.calcularSenales('ema', velasDemo, params);
  afirmar(r.senales.filter((s) => s.accion !== 'NONE').length >= 1, 'al menos una señal');
  afirmar(r.metricas.rapida && r.metricas.lenta, 'expone las dos medias');
});

await prueba('BB + RSI doble filtro produce disparos reales', () => {
  const r = P.calcularSenales('bbrsi', velasDemo, params);
  afirmar(r.senales.filter((s) => s.accion !== 'NONE').length >= 1, 'al menos una señal');
});

await prueba('el modo espejo añade cortos a las bandas', () => {
  const normal = P.calcularSenales('bb', velasDemo, params);
  const espejo = P.calcularSenales('bb', velasDemo, { ...params, espejo: true });
  igual(normal.senales.filter((s) => s.accion === 'SHORT').length, 0, 'sin cortos por defecto');
  afirmar(espejo.senales.filter((s) => s.accion === 'SHORT').length > 0, 'con espejo debe haber cortos');
});

await prueba('sin velas no hay señales ni error', () => {
  const r = P.calcularSenales('bb', [], params);
  igual(r.senales.length, 0, 'sin señales');
  igual(Object.keys(r.metricas).length, 0, 'sin métricas');
});

await prueba('una estrategia desconocida cae en las bandas', () => {
  const r = P.calcularSenales('inexistente', velasDemo, params);
  afirmar(r.metricas.inferior, 'debe devolver métricas de bandas');
});

/* ------------------------------------------------------------ niveles y señales */

console.log('\nniveles y órdenes');

await prueba('niveles de compra por encima y por debajo del precio', () => {
  const n = P.calcularNiveles(100, 'LONG', 2, 1);
  igual(n.tp, 102, 'toma');
  igual(n.sl, 99, 'pérdida');
});

await prueba('niveles de venta invertidos', () => {
  const n = P.calcularNiveles(100, 'SHORT', 2, 1);
  igual(n.tp, 98, 'toma');
  igual(n.sl, 101, 'pérdida');
});

await prueba('los niveles respetan porcentajes extremos', () => {
  const ancho = P.calcularNiveles(250, 'LONG', 10, 0.1);
  casi(ancho.tp, 275, 1e-9, 'toma al 10 %');
  casi(ancho.sl, 249.75, 1e-9, 'pérdida al 0,1 %');
});

await prueba('filtrarSenales solo deja disparos y los ordena del más nuevo al más viejo', () => {
  const r = P.calcularSenales('bb', velasDemo, params);
  const lista = P.filtrarSenales(velasDemo, r.senales, 2, 1);
  afirmar(lista.length > 0, 'debe haber señales');
  afirmar(lista.every((s) => s.accion === 'LONG' || s.accion === 'SHORT'), 'solo disparos');
  for (let i = 1; i < lista.length; i += 1) {
    afirmar(lista[i - 1].indice > lista[i].indice, 'orden descendente por índice');
  }
});

await prueba('cada señal filtrada trae niveles coherentes con su acción', () => {
  const r = P.calcularSenales('momento', velasDemo, params);
  const lista = P.filtrarSenales(velasDemo, r.senales, 2, 1);
  for (const s of lista) {
    if (s.accion === 'LONG') {
      afirmar(s.tp > s.precio && s.sl < s.precio, 'compra: tp arriba y sl abajo');
    } else {
      afirmar(s.tp < s.precio && s.sl > s.precio, 'venta: tp abajo y sl arriba');
    }
    afirmar(typeof s.hora === 'string' && s.hora.length > 0, 'hora formateada');
  }
});

await prueba('soporte y resistencia acotan la ventana pedida', () => {
  const { soporte, resistencia } = P.soporteResistencia(velasDemo, 50);
  const tramo = velasDemo.slice(-50);
  igual(soporte, Math.min(...tramo.map((v) => v.bajo)), 'soporte');
  igual(resistencia, Math.max(...tramo.map((v) => v.alto)), 'resistencia');
});

await prueba('acotar respeta los extremos', () => {
  igual(P.acotar(5, 0, 10), 5, 'dentro');
  igual(P.acotar(-5, 0, 10), 0, 'por debajo');
  igual(P.acotar(50, 0, 10), 10, 'por encima');
});

/* ------------------------------------------------------------ motor */

console.log('\nmotor de análisis');

await prueba('tendencia alcista en una serie que sube', () => {
  const velas = Array.from({ length: 120 }, (_, i) => ({ cierre: 100 + i }));
  const t = P.Motor.tendencia(velas, 20, 50);
  igual(t.direccion, 'alza', 'dirección');
  afirmar(t.fuerza > 0.2, 'fuerza apreciable');
});

await prueba('tendencia bajista en una serie que baja', () => {
  const velas = Array.from({ length: 120 }, (_, i) => ({ cierre: 400 - i }));
  const t = P.Motor.tendencia(velas, 20, 50);
  igual(t.direccion, 'baja', 'dirección');
});

await prueba('la confianza se queda entre 50 y 95', () => {
  const d = P.Motor.diagnosticar({ simbolo: 'X', marco: '1m', velas: velasDemo, senal: { accion: 'LONG', motivo: 'm' }, indicadores: { rsi: 20, posicionBB: 0.1 }, tendencias: {}, miedo: 10, volumenRelativo: 2 });
  afirmar(d.confianza >= 50 && d.confianza <= 95, 'confianza en rango: ' + d.confianza);
});

await prueba('la dirección acompaña al signo de la puntuación', () => {
  const contexto = {
    simbolo: 'BTC/USDT', marco: '15m', velas: velasDemo,
    senal: { accion: 'LONG', motivo: 'x' },
    indicadores: { rsi: 25, posicionBB: 0.2 },
    tendencias: { hora: { direccion: 'alza', fuerza: 0.8 }, cuatro: { direccion: 'alza', fuerza: 0.8 } },
    miedo: 30, volumenRelativo: 1.8
  };
  const d = P.Motor.diagnosticar(contexto);
  afirmar(d.puntos > 0, 'puntos positivos');
  igual(d.direccion, 'alza', 'dirección coherente');
});

await prueba('la lectura es determinista para el mismo contexto', () => {
  const contexto = {
    simbolo: 'ETH/USDT', marco: '1h', velas: velasDemo, senal: null,
    indicadores: { rsi: 55, posicionBB: 0.5 },
    tendencias: { hora: { direccion: 'lateral', fuerza: 0.1 }, cuatro: { direccion: 'lateral', fuerza: 0.1 } },
    miedo: 50, volumenRelativo: 1
  };
  const a = P.Motor.diagnosticar(contexto);
  const b = P.Motor.diagnosticar(contexto);
  igual(a.texto, b.texto, 'texto estable');
  igual(a.confianza, b.confianza, 'confianza estable');
  igual(a.direccion, b.direccion, 'dirección estable');
});

await prueba('los motivos explican cada factor con datos', () => {
  const d = P.Motor.diagnosticar({
    simbolo: 'BTC/USDT', marco: '15m', velas: velasDemo,
    senal: { accion: 'LONG', motivo: 'El precio rebotó en la banda inferior con el RSI en zona neutra.' },
    indicadores: { rsi: 28, posicionBB: 0.1, atrPct: 1.4 },
    tendencias: { hora: { direccion: 'alza', fuerza: 0.5 }, cuatro: { direccion: 'baja', fuerza: 0.4 } },
    miedo: 18, volumenRelativo: 1.9
  });
  afirmar(d.motivos.length >= 6, 'debe explicar varios factores, hay ' + d.motivos.length);
  for (const m of d.motivos) {
    afirmar(typeof m.clave === 'string' && m.clave.length > 0, 'clave');
    afirmar(typeof m.texto === 'string' && m.texto.length > 10, 'texto');
  }
  afirmar(d.motivos.some((m) => m.clave === 'RSI'), 'incluye el RSI');
  afirmar(d.motivos.some((m) => m.clave === 'Miedo/Greed'), 'incluye el sentimiento');
});

await prueba('el texto pertenece al catálogo de su dirección', () => {
  const d = P.Motor.diagnosticar({ simbolo: 'A', marco: '1h', velas: velasDemo, senal: null, indicadores: { rsi: 50, posicionBB: 0.5 }, tendencias: {}, miedo: 50, volumenRelativo: 1 });
  afirmar(P.Motor.TEXTOS[d.direccion].includes(d.texto), 'texto del catálogo');
});

await prueba('diagnosticar sin velas no revienta', () => {
  const d = P.Motor.diagnosticar({ simbolo: 'X', marco: '1m', velas: [], senal: null, indicadores: {}, tendencias: {}, miedo: null, volumenRelativo: NaN });
  igual(d.direccion, 'lateral', 'sin datos → lateral');
  afirmar(d.motivos.length >= 1, 'al menos un motivo');
});

await prueba('medirIndicadores devuelve valores utilizables', () => {
  const r = P.calcularSenales('bb', velasDemo, params);
  const ind = P.Motor.medirIndicadores(velasDemo, params, r.metricas);
  afirmar(ind.rsi >= 0 && ind.rsi <= 100, 'rsi');
  afirmar(ind.posicionBB >= 0 && ind.posicionBB <= 1, 'posición en bandas');
  afirmar(ind.atrPct > 0, 'volatilidad');
  afirmar(ind.volumenRelativo > 0, 'volumen relativo');
});

/* ------------------------------------------------------------ formato */

console.log('\nformato');

await prueba('precio con dos decimales y separador de miles', () => {
  igual(P.Formato.precio(1234.5), '1.234,50', 'precio es-VE');
});

await prueba('precio pequeño gana decimales', () => {
  igual(P.Formato.precio(0.00012345), '0,00012345', 'ocho decimales en valores ínfimos');
  igual(P.Formato.precio(0.005), '0,005000', 'seis decimales');
  igual(P.Formato.precio(0.5), '0,5000', 'cuatro decimales');
});

await prueba('porcentaje con signo solo cuando es positivo', () => {
  igual(P.Formato.porcentaje(1.234), '+1,23 %', 'positivo');
  igual(P.Formato.porcentaje(-2), '-2,00 %', 'negativo');
  igual(P.Formato.porcentaje(0), '0,00 %', 'cero');
});

await prueba('número entero sin decimales', () => {
  igual(P.Formato.numero(1234.7, 0), '1.235', 'redondeo entero');
});

await prueba('fechas cortas y largas en formato local', () => {
  const ts = new Date(2026, 10, 22, 9, 5).getTime();
  igual(P.Formato.horaCorta(ts), '22/11 09:05', 'hora corta');
  igual(P.Formato.fechaLarga(ts), '22/11/2026 09:05', 'fecha larga');
});

await prueba('los valores no finitos se muestran como raya', () => {
  igual(P.Formato.precio(NaN), '—', 'precio NaN');
  igual(P.Formato.porcentaje(Infinity), '—', 'porcentaje infinito');
});

/* ------------------------------------------------------------ almacén */

console.log('\nalmacén');

await prueba('guardar y leer conservan el estado', () => {
  P.Almacen.guardar({ simbolo: 'ETH/USDT', diario: [1, 2] });
  const leido = P.Almacen.leer();
  igual(leido.simbolo, 'ETH/USDT', 'símbolo');
  igual(leido.diario.length, 2, 'diario');
});

await prueba('borrar deja el almacén vacío', () => {
  P.Almacen.borrar();
  igual(P.Almacen.leer(), null, 'sin datos');
});

await prueba('un almacén corrupto no lanza', () => {
  base.sandbox.localStorage.setItem(P.Almacen.clave, '{no es json');
  igual(P.Almacen.leer(), null, 'devuelve null');
  P.Almacen.borrar();
});

await prueba('sin localStorage el almacén funciona en memoria', () => {
  const sinAlmacen = crearSandbox({ conAlmacen: false });
  const A = sinAlmacen.sandbox.Panel.Almacen;
  igual(A.disponible(), false, 'no disponible');
  A.guardar({ a: 1 });
  igual(A.leer().a, 1, 'memoria de respaldo');
});

/* ------------------------------------------------------------ estado y vistas */

console.log('\nestado y vistas');

await prueba('el estado inicial es coherente', () => {
  const e = I.estadoInicial();
  igual(e.simbolo, 'BTC/USDT', 'par por defecto');
  igual(e.marco, '15m', 'marco por defecto');
  igual(e.estrategia, 'bb', 'estrategia por defecto');
  igual(P.PARES.length, 20, 'pares');
  igual(P.MARCOS.length, 12, 'marcos');
  afirmar(P.MARCOS.some((m) => m.id === '1M'), 'incluye mensual');
  afirmar(P.MARCOS.some((m) => m.id === '30m'), 'incluye 30m');
  igual(P.ESTRATEGIAS.length, 4, 'estrategias');
  for (const clave of ['bbLen', 'bbDesv', 'rsiLen', 'tp', 'sl', 'espejo']) {
    afirmar(clave in e.parametros, 'parámetro ' + clave);
  }
});

await prueba('la cinta pinta los 20 pares y marca el activo', () => {
  const v = I.Vistas.cinta(I.estado);
  igual((v.match(/data-accion="par"/g) || []).length, 20, 'botones de par');
  igual((v.match(/aria-pressed="true"/g) || []).length, 1, 'un solo activo');
  afirmar(v.includes('BTC/USDT'), 'incluye el par activo');
});

await prueba('la cinta muestra precio y variación cuando hay datos', () => {
  const e = I.estadoInicial();
  e.tickers['BTC/USDT'] = { precio: 61234.5, cambio: 2.345 };
  e.tickers['ETH/USDT'] = { precio: 3010.2, cambio: -1.2 };
  const v = I.Vistas.cinta(e);
  afirmar(v.includes('61.234,50'), 'precio formateado');
  afirmar(v.includes('+2.35 %'), 'variación positiva'); // toFixed usa punto
  afirmar(v.includes('par-cambio baja'), 'clase de bajada');
});

await prueba('la cinta admite pares añadidos, favoritos y búsqueda', () => {
  const e = I.estadoInicial();
  e.grafico.paresPersonalizados = ['PEPE/USDT'];
  e.grafico.favoritos = ['SOL/USDT'];
  const todos = I.Vistas.cinta(e);
  afirmar(todos.includes('PEPE/USDT'), 'par añadido');
  igual((todos.match(/data-accion="par"/g) || []).length, 21, 'veintiuno con el añadido');
  e.grafico.filtroCinta = 'favoritos';
  const favoritos = I.Vistas.cinta(e);
  igual((favoritos.match(/data-accion="par"/g) || []).length, 1, 'solo el favorito');
  e.grafico.filtroCinta = 'todos';
  e.grafico.busquedaPar = 'KUCOIN:SOLUSDT';
  const buscado = I.Vistas.cinta(e);
  igual((buscado.match(/data-accion="par"/g) || []).length, 1, 'la búsqueda resuelve el símbolo');
  afirmar(buscado.includes('SOL/USDT'), 'encuentra SOL');
  e.grafico.busquedaPar = 'ZZZZ';
  afirmar(I.Vistas.cinta(e).includes('Ningún par coincide'), 'aviso de búsqueda vacía');
});

await prueba('la barra del gráfico ofrece herramientas, tipos e indicadores', () => {
  const e = I.estadoInicial();
  e.grafico.superpuestos.ema50 = true;
  const v = I.Vistas.barraGrafico(e);
  for (const id of ['horizontal', 'tendencia', 'rectangulo', 'fib', 'medir', 'borrar']) {
    afirmar(v.includes('data-herramienta="' + id + '"'), 'herramienta ' + id);
  }
  afirmar(v.includes('data-cambio="tipo-grafico"'), 'selector de tipo');
  afirmar(v.includes('data-cambio="oscilador"'), 'selector de oscilador');
  afirmar(v.includes('data-cambio="plantilla"'), 'selector de plantilla');
  afirmar(v.includes('data-superpuesto="ema50"'), 'superpuesto EMA 50');
  afirmar(v.includes('aria-pressed="true"') && v.includes('EMA 50'), 'marca el activo');
  afirmar(v.includes('data-accion="captura"') && v.includes('data-accion="pantalla"'), 'captura y pantalla');
  afirmar(v.includes('data-accion="borrar-dibujo"'), 'borrar seleccionado');
  afirmar(!v.includes('undefined') && !v.includes('NaN'), 'sin huecos');
});

await prueba('la leyenda muestra OHLC, variación y los indicadores activos', () => {
  const e = I.estadoInicial();
  e.velas = velasDemo;
  e.series = G.Indicadores.series(velasDemo, '15m');
  e.leyendaIndice = 499;
  const v = I.Vistas.leyenda(e);
  afirmar(v.includes('BTC/USDT') && v.includes('15m'), 'par y marco');
  afirmar(v.includes('O ') && v.includes('H ') && v.includes('L ') && v.includes('C '), 'OHLC');
  afirmar(v.includes('SMA20'), 'media simple');
  afirmar(v.includes('BB inf'), 'banda inferior');
  afirmar(v.includes('Vol'), 'volumen');
  afirmar(!v.includes('undefined') && !v.includes('NaN'), 'sin huecos');
  afirmar(I.Vistas.leyenda(I.estadoInicial()).includes('Sin velas'), 'sin velas avisa en la leyenda');
});

await prueba('el panel de alertas distingue vacío, vigilando y disparada', () => {
  const vacio = I.Vistas.alertas(I.estadoInicial());
  afirmar(vacio.includes('Sin alertas'), 'estado vacío');
  afirmar(vacio.includes('id="alerta-valor"'), 'campo de valor');
  const e = I.estadoInicial();
  e.precioEnVivo = 123.45;
  e.grafico.alertas = [
    G.Alertas.crear({ simbolo: 'SOL/USDT', tipo: 'precio', condicion: 'arriba', valor: 130, nota: 'ruptura' }, { ahora: 1000 }),
    { ...G.Alertas.crear({ simbolo: 'BTC/USDT', tipo: 'rsi', condicion: 'abajo', valor: 30 }), disparada: true, disparadaEn: 2000, valorAlDisparar: 28 }
  ];
  const v = I.Vistas.alertas(e);
  afirmar(v.includes('Vigilando') && v.includes('Disparada'), 'dos estados');
  afirmar(v.includes('SOL/USDT') && v.includes('BTC/USDT'), 'dos símbolos');
  afirmar(v.includes('data-accion="borrar-alerta"'), 'botón de borrar');
  afirmar(v.includes('value="123.45"'), 'propone el precio actual');
  afirmar(!v.includes('undefined') && !v.includes('NaN'), 'sin huecos');
});

await prueba('el panel de señales distingue vacío de disparos', () => {
  const vacio = I.Vistas.senales({ velas: velasDemo, senalesRecientes: [], verTodo: false });
  afirmar(vacio.includes('Sin señales'), 'estado vacío');
  const r = P.calcularSenales('bb', velasDemo, params);
  const lista = P.filtrarSenales(velasDemo, r.senales, 2, 1);
  const lleno = I.Vistas.senales({ velas: velasDemo, senalesRecientes: lista, verTodo: false });
  afirmar(lleno.includes('COMPRA') || lleno.includes('VENTA'), 'tarjetas de señal');
  afirmar(lleno.includes('Toma') && lleno.includes('Pérdida'), 'niveles en la tarjeta');
});

await prueba('la predicción muestra dirección, confianza y cuatro niveles', () => {
  const e = I.estadoInicial();
  e.velas = velasDemo;
  e.tendencias = { hora: { direccion: 'alza', fuerza: 0.5 }, cuatro: { direccion: 'alza', fuerza: 0.6 } };
  e.miedo = 70;
  e.senales = P.calcularSenales('bb', velasDemo, params).senales;
  e.senalesRecientes = P.filtrarSenales(velasDemo, e.senales, 2, 1);
  e.indicadores = P.Motor.medirIndicadores(velasDemo, params, {});
  e.diagnostico = P.Motor.diagnosticar({
    simbolo: e.simbolo, marco: e.marco, velas: velasDemo, senal: I.senalUltima(),
    indicadores: e.indicadores, tendencias: e.tendencias, miedo: e.miedo, volumenRelativo: e.indicadores.volumenRelativo
  });
  const v = I.Vistas.prediccion(e);
  afirmar(v.includes('Confianza'), 'confianza');
  afirmar(v.includes('Toma de ganancias') && v.includes('Límite de pérdida'), 'TP y SL');
  afirmar(v.includes('Resistencia') && v.includes('Soporte'), 'soporte y resistencia');
  afirmar(!v.includes('undefined') && !v.includes('NaN'), 'sin huecos');
  e.usuario = { correo: 'ana@ejemplo.com', nombre: 'Ana' };
  afirmar(!I.Vistas.prediccion(e).includes('Enviar a Telegram'), 'las cuentas normales no ven el envío a Telegram');
  e.usuario = { correo: 'racarnevalig@gmail.com', nombre: 'Alejandro' };
  afirmar(I.Vistas.prediccion(e).includes('Enviar a Telegram'), 'el master conserva el envío a Telegram');
});

await prueba('la predicción sin diagnóstico no rompe', () => {
  const v = I.Vistas.prediccion(I.estadoInicial());
  afirmar(v.includes('Analizando'), 'estado de espera');
  afirmar(!v.includes('undefined'), 'sin undefined');
});

await prueba('el diario vacío y el lleno se distinguen', () => {
  const vacio = I.Vistas.diario({ diario: [] });
  afirmar(vacio.includes('Todavía no hay nada guardado'), 'vacío');
  const lleno = I.Vistas.diario({
    diario: [{ id: 'a1', fecha: '22/11/2026 09:00', simbolo: 'BTC/USDT', marco: '15m', texto: 'Sesgo alcista', confianza: 84, entrada: 100, tp: 102, sl: 99 }]
  });
  afirmar(lleno.includes('BTC/USDT') && lleno.includes('84'), 'fila del diario');
  afirmar(lleno.includes('data-accion="borrar-diario"'), 'botón de borrar');
});

await prueba('el panel de Botsito muestra vacío y lectura', () => {
  const vacio = I.Vistas.botsito(I.estadoInicial());
  afirmar(vacio.includes('Botsito') && vacio.includes('Leyendo el mercado'), 'estado vacío');
  const e = I.estadoInicial();
  e.velas = velasDemo;
  e.tendencias = { hora: { direccion: 'alza', fuerza: 0.5 }, cuatro: { direccion: 'alza', fuerza: 0.6 } };
  e.botsito = P.Botsito.leer(velasDemo, e.tendencias, params, '15m');
  const v = I.Vistas.botsito(e);
  afirmar(v.includes('Botsito') && v.includes(e.botsito.etiqueta), 'indicación');
  afirmar(v.includes('Entrada') && v.includes('Stop') && v.includes('Objetivo'), 'niveles');
  afirmar(v.includes('Fuerza'), 'fuerza');
  afirmar(v.includes('No es asesoría financiera'), 'aviso');
  afirmar(!v.includes('undefined') && !v.includes('NaN'), 'sin huecos');
});

await prueba('Botsito escapa los textos del mercado', () => {
  const e = I.estadoInicial();
  e.botsito = {
    ...P.Botsito.leer(velasDemo, null, params, '15m'),
    aFavor: ['<img src=x onerror=alert(1)>'],
    enContra: [],
    cautelas: [],
    resumen: '<b>hola</b>'
  };
  const v = I.Vistas.botsito(e);
  afirmar(!v.includes('<img src=x'), 'no inyecta');
  afirmar(v.includes('&lt;img'), 'escapa');
});

await prueba('el chat de Botsito se pinta y escapa lo que escribes', () => {
  const e = I.estadoInicial();
  e.botsitoChat = [
    { rol: 'usuario', texto: '<img src=x onerror=alert(1)>', hora: '10:00' },
    { rol: 'botsito', texto: 'Hola, soy Botsito.', hora: '10:00' }
  ];
  const v = I.Vistas.botsito(e);
  afirmar(v.includes('Pregúntale a Botsito'), 'título del chat');
  afirmar(v.includes('botsito-pregunta'), 'campo de pregunta');
  afirmar(v.includes('botsito-sugerencias'), 'sugerencias');
  afirmar(!v.includes('<img src=x'), 'no inyecta');
  afirmar(v.includes('&lt;img'), 'escapa');
  afirmar(v.includes('Hola, soy Botsito.'), 'respuesta');
});

await prueba('las sugerencias de Botsito usan el par abierto', () => {
  const e = I.estadoInicial();
  e.simbolo = 'SOL/USDT';
  const v = I.Vistas.botsitoSugerencias(e);
  afirmar(v.includes('¿Compro SOL?'), 'sugerencia con SOL');
  afirmar(v.includes('data-accion="preguntar-botsito"'), 'acción de preguntar');
});

await prueba('Botsito ordena las oportunidades por fuerza', () => {
  const filas = [
    { simbolo: 'A/USDT', puntuacion: 10 },
    { simbolo: 'B/USDT', puntuacion: -60 },
    { simbolo: 'C/USDT', puntuacion: 45 },
    { simbolo: 'D/USDT', puntuacion: 0 }
  ];
  const top = P.Botsito.ranking(filas, 3);
  igual(top.length, 3, 'tres');
  igual(top[0].simbolo, 'B/USDT', 'la más fuerte primero');
  igual(top[1].simbolo, 'C/USDT', 'segunda');
  igual(P.Botsito.ranking([], 10).length, 0, 'vacío');
});

await prueba('el panel de oportunidades pinta el top y el próximo escaneo', () => {
  const e = I.estadoInicial();
  e.botsitoTop = {
    filas: [
      { simbolo: 'SOL/USDT', accion: 'comprar', etiqueta: 'Comprar', puntuacion: 68, fuerza: 68, precio: 191.5, cambio: 4.8, tendencia: 'alcista', marco: '15m' },
      { simbolo: 'XRP/USDT', accion: 'vender', etiqueta: 'Vender', puntuacion: -41, fuerza: 41, precio: 0.77, cambio: -1.2, tendencia: 'bajista', marco: '15m' }
    ],
    momento: Date.now() - 60000, escaneando: false, error: '', marco: '15m', claras: 2
  };
  const v = I.Vistas.oportunidades(e);
  afirmar(v.includes('Top 10 oportunidades'), 'título');
  afirmar(v.includes('SOL/USDT') && v.includes('XRP/USDT'), 'pares');
  afirmar(v.includes('Comprar') && v.includes('Vender'), 'señales');
  afirmar(v.includes('oportunidades-estado'), 'estado');
  afirmar(v.includes('Escanear ahora'), 'botón');
  afirmar(!v.includes('undefined') && !v.includes('NaN'), 'sin huecos');
  const vacio = I.Vistas.oportunidades(I.estadoInicial());
  afirmar(vacio.includes('Aún sin escanear'), 'estado inicial');
});

await prueba('el radar pinta los pares y sus variaciones', () => {
  const e = I.estadoInicial();
  e.tickers['BTC/USDT'] = { precio: 100, cambio: 2.5 };
  e.tickers['ETH/USDT'] = { precio: 20, cambio: -1.5 };
  e.miedo = 30;
  const v = I.Vistas.radar(e);
  afirmar(v.includes('Radar del mercado'), 'título');
  afirmar(v.includes('data-accion="par"') && v.includes('BTC/USDT'), 'par clickable');
  afirmar(v.includes('+2,50 %') && v.includes('-1,50 %'), 'variaciones');
  afirmar(v.includes('Miedo y codicia: 30/100'), 'miedo');
  afirmar(v.includes('1 suben · 1 bajan'), 'conteo');
});

await prueba('la calculadora de posición calcula tamaño y riesgo', () => {
  const e = I.estadoInicial();
  e.precioEnVivo = 100;
  const v = I.Vistas.calculadoraResultado(e);
  afirmar(v.includes('500,00 USDT'), 'tamaño con 1000 USDT, 1 % y stop 2 %');
  afirmar(v.includes('10,00 USDT'), 'pérdida');
  afirmar(v.includes('5,0000'), 'cantidad');
  afirmar(v.includes('98,00'), 'stop si entra ahora');
  e.calculadora = { capital: 0, riesgo: 1, stop: 2 };
  afirmar(I.Vistas.calculadoraResultado(e).includes('mayores que cero'), 'entrada inválida');
});

await prueba('el análisis se pinta aunque falte contexto', () => {
  const v = I.Vistas.analisis(I.estadoInicial());
  afirmar(v.includes('Motor de análisis'), 'título');
  afirmar(v.includes('Estado técnico'), 'bloque técnico');
  afirmar(!v.includes('undefined') && !v.includes('NaN'), 'sin huecos');
});

await prueba('el análisis explica los motivos disponibles', () => {
  const e = I.estadoInicial();
  e.velas = velasDemo;
  e.indicadores = { rsi: 62, posicionBB: 0.8, atrPct: 1.1, volumenRelativo: 1.7 };
  e.tendencias = { hora: { direccion: 'alza', fuerza: 0.5 }, cuatro: { direccion: 'baja', fuerza: 0.3 } };
  e.miedo = 74;
  e.diagnostico = P.Motor.diagnosticar({
    simbolo: 'BTC/USDT', marco: '15m', velas: velasDemo, senal: { accion: 'LONG', motivo: 'rebote' },
    indicadores: e.indicadores, tendencias: e.tendencias, miedo: e.miedo, volumenRelativo: 1.7
  });
  const v = I.Vistas.analisis(e);
  afirmar(v.includes('Por qué esta lectura'), 'sección de motivos');
  afirmar(v.includes('RSI'), 'ficha del RSI');
  afirmar(v.includes('Calendario macro'), 'calendario');
});

await prueba('MACD: alineación, cero en serie plana y positivo en tendencia', () => {
  const plano = P.Ind.macd(new Array(80).fill(10), 12, 26, 9);
  igual(plano.histograma.length, 80, 'longitud');
  casi(plano.histograma[79], 0, 1e-9, 'serie plana');
  const sube = P.Ind.macd(Array.from({ length: 80 }, (_, i) => 100 + i * i * 0.01), 12, 26, 9);
  afirmar(sube.linea[79] > 0, 'línea positiva al alza');
  afirmar(sube.histograma[79] > 0, 'histograma positivo al alza');
  const rampa = P.Ind.macd(Array.from({ length: 80 }, (_, i) => 100 + i), 12, 26, 9);
  afirmar(rampa.linea[79] > 0, 'rampa lineal con línea positiva');
});

await prueba('Botsito lee el mercado y devuelve indicación con niveles', () => {
  const lectura = P.Botsito.leer(
    velasDemo,
    { hora: { direccion: 'alza', fuerza: 0.6 }, cuatro: { direccion: 'alza', fuerza: 0.7 } },
    params,
    '15m'
  );
  afirmar(lectura, 'hay lectura');
  for (const clave of ['accion', 'etiqueta', 'fuerza', 'confianza', 'precio', 'entrada', 'stop', 'objetivo', 'ratio', 'aFavor', 'enContra', 'cautelas', 'marcos', 'resumen']) {
    afirmar(clave in lectura, 'campo ' + clave);
  }
  afirmar(['comprar', 'vender', 'esperar'].includes(lectura.accion), 'acción válida');
  afirmar(lectura.fuerza >= 0 && lectura.fuerza <= 100, 'fuerza en rango');
  igual(lectura.marcos.length, 3, 'tres marcos');
  if (lectura.accion === 'comprar') {
    afirmar(lectura.stop < lectura.precio && lectura.precio < lectura.objetivo, 'niveles de compra ordenados');
  } else if (lectura.accion === 'vender') {
    afirmar(lectura.stop > lectura.precio && lectura.precio > lectura.objetivo, 'niveles de venta ordenados');
  }
  afirmar(!JSON.stringify(lectura).includes('NaN'), 'sin NaN');
});

await prueba('Botsito es determinista y tolera pocas velas', () => {
  const t = { hora: { direccion: 'alza', fuerza: 0.5 }, cuatro: { direccion: 'baja', fuerza: 0.2 } };
  const a = P.Botsito.leer(velasDemo, t, params, '15m');
  const b = P.Botsito.leer(velasDemo, t, params, '15m');
  igual(JSON.stringify(a), JSON.stringify(b), 'misma lectura');
  igual(P.Botsito.leer(velasDemo.slice(0, 40), t, params, '15m'), null, 'sin velas suficientes');
});

await prueba('los marcos superiores pesan en la lectura', () => {
  const base = P.Botsito.leer(velasDemo, null, params, '15m');
  const alza = P.Botsito.leer(
    velasDemo,
    { hora: { direccion: 'alza', fuerza: 1 }, cuatro: { direccion: 'alza', fuerza: 1 } },
    params,
    '15m'
  );
  afirmar(alza.puntuacion >= base.puntuacion, 'las tendencias al alza empujan la puntuación');
});

await prueba('Botsito entiende preguntas sobre el mercado', () => {
  const op = { simboloActual: 'BTC/USDT', pares: P.PARES };
  igual(P.Botsito.interpretar('¿Cuánto vale BTC?', op).intencion, 'precio', 'precio');
  igual(P.Botsito.interpretar('¿Cuánto vale BTC?', op).simbolo, 'BTC/USDT', 'símbolo');
  igual(P.Botsito.interpretar('¿Compro SOL ahora?', op).intencion, 'analisis', 'análisis');
  igual(P.Botsito.interpretar('¿Compro SOL ahora?', op).simbolo, 'SOL/USDT', 'símbolo del análisis');
  igual(P.Botsito.interpretar('¿Cómo está el mercado?', op).intencion, 'mercado', 'mercado');
  igual(P.Botsito.interpretar('¿Qué sube más?', op).intencion, 'movers', 'movers');
  igual(P.Botsito.interpretar('¿Miedo y codicia?', op).intencion, 'sentimiento', 'sentimiento');
  igual(P.Botsito.interpretar('¿Noticias?', op).intencion, 'noticias', 'noticias');
  igual(P.Botsito.interpretar('¿Qué es el RSI?', op).intencion, 'educacion', 'educación');
  igual(P.Botsito.interpretar('¿Qué es el RSI?', op).tema, 'rsi', 'tema');
  igual(P.Botsito.interpretar('tendencia de BTC en 4h', op).intencion, 'tendencia', 'tendencia');
  igual(P.Botsito.interpretar('tendencia de BTC en 4h', op).marco, '4h', 'marco');
  igual(P.Botsito.interpretar('compara BTC y ETH', op).intencion, 'comparar', 'comparar');
  igual(P.Botsito.interpretar('compara BTC y ETH', op).simbolos.length, 2, 'dos símbolos');
  igual(P.Botsito.interpretar('hola', op).intencion, 'saludo', 'saludo');
  igual(P.Botsito.interpretar('¿cuánto arriesgo?', op).intencion, 'riesgo', 'riesgo');
  igual(P.Botsito.interpretar('y ETH?', op).simbolo, 'ETH/USDT', 'símbolo suelto');
  igual(P.Botsito.interpretar('¿va a subir BTC?', op).intencion, 'tendencia', 'pronóstico');
  afirmar(P.Botsito.interpretar('¿va a subir BTC?', op).pronostico, 'marca pronóstico');
  igual(P.Botsito.interpretar('', op).intencion, 'vacia', 'vacía');
  igual(P.Botsito.interpretar('¿Qué es el MACD?', op).tema, 'macd', 'MACD');
  afirmar(P.Botsito.explicar('rsi').toLowerCase().includes('sobrecompra'), 'explicación del RSI');
});

/* ------------------------------------------------------------ datos */

console.log('\ncapa de datos');

await prueba('la URL de velas usa el par sin barra', () => {
  igual(
    P.Datos.urlVelas('https://api.binance.com', 'BTC/USDT', '15m', 500),
    'https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=15m&limit=500',
    'URL de klines'
  );
});

await prueba('la cinta usa el canal combinado de Binance', () => {
  const url = P.Datos.urlCinta(['BTC/USDT', 'ETH/USDT']);
  igual(url, 'wss://stream.binance.com:9443/stream?streams=btcusdt@ticker/ethusdt@ticker', 'streams');
});

await prueba('la lista de tickers pide solo los pares del panel', () => {
  const url = P.Datos.urlTickers(['BTC/USDT', 'ETH/USDT']);
  afirmar(url.startsWith('https://api.binance.com/api/v3/ticker/24hr?symbols='), 'ruta de tickers');
  igual(decodeURIComponent(url.split('symbols=')[1]), '["BTCUSDT","ETHUSDT"]', 'pares codificados');
});

await prueba('normalizarVelas convierte texto en números', () => {  const v = P.Datos.normalizarVelas([['1700000000000', '1.5', '2.5', '1.0', '2.0', '123.4']]);
  igual(v[0].hora, 1700000000000, 'hora');
  igual(v[0].abrir, 1.5, 'apertura');
  igual(v[0].volumen, 123.4, 'volumen');
});

await prueba('las velas de demostración son deterministas y válidas', () => {
  const a = P.Datos.velasDemo('BTC/USDT', '15m', 120, 1700000000000);
  const b = P.Datos.velasDemo('BTC/USDT', '15m', 120, 1700000000000);
  igual(a.length, 120, 'cantidad');
  igual(a[5].cierre, b[5].cierre, 'misma semilla');
  afirmar(a.every((v) => v.alto >= Math.max(v.abrir, v.cierre) - 1e-9), 'máximo coherente');
  afirmar(a.every((v) => v.bajo <= Math.min(v.abrir, v.cierre) + 1e-9), 'mínimo coherente');
});

/* ------------------------------------------------------------ noticias */

console.log('\nnoticias cripto');

const N = base.sandbox.Noticias;

if (!N) {
  console.error('predictor.html no expuso Noticias; no se puede auditar.');
  process.exit(2);
}

const feedDemo = {
  status: 'ok',
  items: [
    { title: ' Bitcoin &amp; ether suben ', link: 'https://www.criptonoticias.com/a/?utm_source=x', pubDate: '2026-11-25 10:00:00', author: 'Ana', description: '<p>Primera <b>nota</b> del día.</p>' },
    { title: 'Segunda nota', link: 'https://www.criptonoticias.com/b/', pubDate: '2026-11-25 08:00:00', description: 'Resumen corto' },
    { title: 'Bitcoin &amp; ether suben', link: 'https://www.criptonoticias.com/a/', pubDate: '2026-11-25 09:00:00', description: 'repetida' },
    { title: 'Sin enlace', pubDate: '2026-11-25 07:00:00' }
  ]
};

await prueba('la dirección del feed pasa por el puente y codifica el RSS', () => {
  const url = N.urlNoticias(N.FUENTES[0], 12);
  afirmar(url.startsWith('https://api.rss2json.com/v1/api.json?'), 'puente rss2json');
  afirmar(url.includes('rss_url=' + encodeURIComponent('https://www.criptonoticias.com/feed/')), 'feed codificado');
  afirmar(url.endsWith('&count=12'), 'cantidad pedida');
  igual(N.FUENTES.length, 2, 'fuente principal y respaldo');
  igual(N.FUENTES[1].id, 'cointelegraph', 'respaldo');
});

await prueba('normalizar limpia el HTML, ordena y quita repetidos', () => {
  const items = N.normalizar(feedDemo, N.FUENTES[0]);
  igual(items.length, 2, 'dos titulares únicos');
  igual(items[0].titulo, 'Bitcoin & ether suben', 'entidades y espacios');
  igual(items[0].resumen, 'Primera nota del día.', 'resumen sin etiquetas');
  igual(items[0].fuente, 'CriptoNoticias', 'fuente');
  afirmar(items[0].fecha > items[1].fecha, 'del más nuevo al más viejo');
});

await prueba('las fechas del feed se leen en UTC', () => {
  igual(N.aFecha('2026-11-25 10:00:00'), Date.UTC(2026, 10, 25, 10, 0, 0), 'formato del puente');
  igual(N.aFecha('2026-11-25T10:00:00Z'), Date.UTC(2026, 10, 25, 10, 0, 0), 'ISO');
  afirmar(Number.isNaN(N.aFecha('')), 'vacío sin fecha');
});

await prueba('el tiempo relativo se lee en español', () => {
  const ahora = Date.UTC(2026, 10, 25, 18, 0, 0);
  igual(N.haceCuanto(ahora, ahora), 'ahora mismo', 'recién');
  igual(N.haceCuanto(ahora - 30 * 60000, ahora), 'hace 30 minutos', 'media hora');
  igual(N.haceCuanto(ahora - 2 * 3600000, ahora), 'hace 2 horas', 'dos horas');
  igual(N.haceCuanto(ahora - 26 * 3600000, ahora), 'ayer', 'ayer');
});

await prueba('las tres principales priorizan el día y completan con las recientes', () => {
  const hoy = (hora) => new Date(2026, 10, 25, hora, 0, 0).getTime();
  const ayer = new Date(2026, 10, 24, 20, 0, 0).getTime();
  const ahora = new Date(2026, 10, 25, 18, 0, 0).getTime();
  const lista = [
    { titulo: 'Vieja', enlace: 'https://x.test/1', fecha: ayer },
    { titulo: 'A', enlace: 'https://x.test/2', fecha: hoy(9) },
    { titulo: 'B', enlace: 'https://x.test/3', fecha: hoy(11) }
  ];
  const tres = N.principales(lista, ahora);
  igual(tres.length, 3, 'tres');
  igual(tres[0].titulo, 'B', 'la más nueva primero');
  igual(tres[1].titulo, 'A', 'segunda');
  igual(tres[2].titulo, 'Vieja', 'completa con la reciente');
  igual(N.delDia(lista, ahora), 2, 'dos son de hoy');
});

await prueba('la lectura usa el feed y cae en el respaldo', async () => {
  const pedidas = [];
  const red = crearSandbox({
    fetchImpl: async (url) => {
      pedidas.push(String(url));
      if (String(url).includes('criptonoticias')) return { ok: false, status: 503, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => feedDemo };
    }
  });
  const r = await red.sandbox.Noticias.pedirNoticias({ ahora: Date.UTC(2026, 10, 25, 18, 0, 0) });
  igual(pedidas.length, 2, 'dos intentos');
  afirmar(r.items.length === 2, 'titulares normalizados');
  igual(r.fuente.id, 'cointelegraph', 'usó el respaldo');
  igual(r.error, null, 'sin error');
});

await prueba('el caché guarda y recupera los titulares', () => {
  const items = N.normalizar(feedDemo, N.FUENTES[0]);
  afirmar(N.cacheGuardar(items, 'CriptoNoticias', 1700000000000), 'guardado');
  const leido = N.cacheLeer();
  igual(leido.items.length, 2, 'dos titulares');
  igual(leido.fuente, 'CriptoNoticias', 'fuente');
  igual(leido.actualizado, 1700000000000, 'marca de tiempo');
});

await prueba('la vista pinta las tres noticias con enlace seguro', () => {
  const ahora = Date.now();
  // Mediodía local: la vista cuenta "de hoy" y una prueba de madrugada no debe cruzar el día.
  const mediodia = new Date();
  mediodia.setHours(12, 0, 0, 0);
  const e = I.estadoInicial();
  e.noticias = {
    estado: 'listo', actualizado: ahora, fuente: 'CriptoNoticias', error: '',
    items: [1, 2, 3].map((i) => ({
      titulo: 'Titular ' + i, resumen: 'Resumen ' + i, enlace: 'https://www.criptonoticias.com/n' + i,
      fuente: 'CriptoNoticias', autor: 'Ana', fecha: mediodia.getTime() - i * 3600000
    }))
  };
  e.noticias.items[2].enlace = 'javascript:alert(1)';
  const v = I.Vistas.noticias(e);
  afirmar(v.includes('Noticias cripto del día'), 'título');
  igual((v.match(/class="noticia"/g) || []).length, 3, 'tres tarjetas');
  afirmar(v.includes('target="_blank"') && v.includes('rel="noopener noreferrer"'), 'enlace externo seguro');
  afirmar(!v.includes('javascript:'), 'descarta enlaces peligrosos');
  afirmar(v.includes('data-accion="noticias"'), 'botón de actualizar');
  afirmar(v.includes('3 de hoy'), 'cuenta las de hoy');
  afirmar(!v.includes('undefined') && !v.includes('NaN'), 'sin huecos');
});

await prueba('la vista avisa cuando no hay noticias y deja reintentar', () => {
  const e = I.estadoInicial();
  e.noticias = { estado: 'error', items: [], actualizado: null, fuente: '', error: 'Sin conexión con el feed.' };
  const v = I.Vistas.noticias(e);
  afirmar(v.includes('Sin noticias'), 'mensaje de vacío');
  afirmar(v.includes('Sin conexión con el feed.'), 'motivo');
  afirmar(v.includes('data-accion="noticias"'), 'botón de reintentar');
  afirmar(!v.includes('undefined'), 'sin huecos');
});

await prueba('la carga escribe el estado y el panel', async () => {
  const red = crearSandbox({ conDOM: true, fetchImpl: async () => ({ ok: true, status: 200, json: async () => feedDemo }) });
  const IR = red.sandbox.Interfaz;
  igual(await IR.cargarNoticias(), true, 'cargó');
  igual(IR.estado.noticias.estado, 'listo', 'estado');
  afirmar(IR.estado.noticias.items.length >= 2, 'al menos dos titulares');
  afirmar(red.elementos.get('panel-noticias').innerHTML.includes('Noticias cripto del día'), 'panel pintado');
});

/* ------------------------------------------------------------ acciones */

console.log('\nacciones');

await prueba('aplicar un parámetro recalcula las señales', () => {
  I.estado.velas = velasDemo;
  const antes = I.estado.velas.length;
  I.aplicarParametro('bbLen', 34);
  igual(I.estado.parametros.bbLen, 34, 'valor aplicado');
  igual(I.estado.velas.length, antes, 'no toca las velas');
  afirmar(I.estado.diagnostico !== null, 'deja diagnóstico');
  I.aplicarParametro('bbLen', params.bbLen);
});

await prueba('los parámetros fuera de catálogo se ignoran', () => {
  I.aplicarParametro('inventado', 5);
  afirmar(!('inventado' in I.estado.parametros), 'no se crea');
});

await prueba('cambiar de estrategia recalcula y persiste', () => {
  I.estado.velas = velasDemo;
  I.Acciones.estrategia('momento');
  igual(I.estado.estrategia, 'momento', 'estrategia');
  afirmar(I.estado.senales.some((s) => s.accion !== 'NONE'), 'señales recalculadas');
  afirmar(I.estado.metricas !== null, 'métricas');
});

await prueba('el historial alterna entre corto y completo', () => {
  const antes = I.estado.verTodo;
  I.Acciones.historial();
  igual(I.estado.verTodo, !antes, 'alternado');
  I.Acciones.historial();
});

await prueba('el tema alterna y se escribe en el documento', () => {
  const antes = I.estado.tema;
  I.Acciones.tema();
  afirmar(I.estado.tema !== antes, 'cambia el tema');
  I.Acciones.tema();
});

await prueba('un par desconocido no cambia el estado', () => {
  const antes = I.estado.simbolo;
  I.Acciones.par('XXX/USDT');
  igual(I.estado.simbolo, antes, 'símbolo intacto');
});

await prueba('un marco desconocido no cambia el estado', () => {
  const antes = I.estado.marco;
  I.Acciones.marco('7m');
  igual(I.estado.marco, antes, 'marco intacto');
});

await prueba('guardar en el diario crea una entrada con niveles', () => {
  I.estado.velas = velasDemo;
  I.estado.simbolo = 'BTC/USDT';
  I.estado.marco = '15m';
  I.estado.senales = [];
  I.recalcular();
  I.estado.diario = [];
  afirmar(I.agregarDiario(), 'debe aceptar');
  igual(I.estado.diario.length, 1, 'una entrada');
  const d = I.estado.diario[0];
  afirmar(d.id && d.fecha && d.texto, 'campos mínimos');
  afirmar(d.tp > d.entrada && d.sl < d.entrada, 'niveles de compra');
  afirmar(d.confianza >= 50 && d.confianza <= 95, 'confianza');
});

await prueba('la entrada del diario sobrevive al guardado', () => {
  const id = I.estado.diario[0].id;
  I.guardarEstado();
  const guardado = P.Almacen.leer();
  igual(guardado.diario.length, 1, 'diario persistido');
  I.borrarDiario(id);
  igual(I.estado.diario.length, 0, 'borrado');
});

/* ------------------------------------------------------------ herramientas del gráfico */

console.log('\nacciones del gráfico');

await prueba('el tipo de gráfico cambia, ignora inventos y se guarda', () => {
  const antes = I.estado.grafico.tipo;
  I.Acciones['tipo-grafico']('heikin');
  igual(I.estado.grafico.tipo, 'heikin', 'heikin ashi');
  I.Acciones['tipo-grafico']('inventado');
  igual(I.estado.grafico.tipo, 'heikin', 'ignora el tipo desconocido');
  igual(P.Almacen.leer().grafico.tipo, 'heikin', 'persistido');
  I.Acciones['tipo-grafico'](antes);
});

await prueba('los superpuestos se encienden y apagan', () => {
  const antes = Boolean(I.estado.grafico.superpuestos.ema50);
  I.Acciones.superpuesto('ema50');
  igual(I.estado.grafico.superpuestos.ema50, !antes, 'alternado');
  I.Acciones.superpuesto('inventado');
  igual(I.estado.grafico.superpuestos.ema50, !antes, 'ignora el desconocido');
  I.Acciones.superpuesto('ema50');
});

await prueba('el oscilador cambia y la escala logarítmica alterna', () => {
  const antes = I.estado.grafico.oscilador;
  I.Acciones.oscilador('macd');
  igual(I.estado.grafico.oscilador, 'macd', 'macd');
  I.Acciones.oscilador('inventado');
  igual(I.estado.grafico.oscilador, 'macd', 'ignora el desconocido');
  const log = I.estado.grafico.log;
  I.Acciones.escala();
  igual(I.estado.grafico.log, !log, 'alterna log');
  I.Acciones.escala();
  I.Acciones.oscilador(antes);
});

await prueba('aplicar una plantilla enciende indicadores y oscilador', () => {
  I.Acciones.plantilla('reversion');
  igual(I.estado.grafico.oscilador, 'rsi', 'oscilador de la plantilla');
  igual(I.estado.grafico.tipo, 'velas', 'tipo de la plantilla');
  afirmar(I.estado.grafico.superpuestos.bb, 'bandas encendidas');
  afirmar(!I.estado.grafico.superpuestos.ema200, 'ema200 apagada');
  I.Acciones.plantilla('limpio');
  afirmar(!I.estado.grafico.superpuestos.bb, 'plantilla limpia');
  I.Acciones.plantilla('inventada');
});

await prueba('la herramienta de dibujo se selecciona y se puede cancelar', () => {
  I.Acciones.herramienta('tendencia');
  igual(I.estado.grafico.herramienta, 'tendencia', 'tendencia');
  I.Acciones.herramienta('inventada');
  igual(I.estado.grafico.herramienta, 'tendencia', 'ignora la desconocida');
  I.Acciones.herramienta('ninguna');
  igual(I.estado.grafico.herramienta, 'ninguna', 'vuelve al cursor');
});

await prueba('el zoom y el recentrado ajustan la ventana', () => {
  I.estado.velas = velasDemo;
  I.estado.grafico.visibles = 120;
  I.estado.grafico.desplazamiento = 0;
  I.Acciones.zoom(0.5);
  igual(I.estado.grafico.visibles, 60, 'zoom a la mitad');
  I.Acciones['reset-vista']();
  igual(I.estado.grafico.visibles, 120, 'vuelve a 120');
  igual(I.estado.grafico.desplazamiento, 0, 'pegado al presente');
});

await prueba('los dibujos se crean, seleccionan, persisten y se borran', () => {
  I.estado.simbolo = 'BTC/USDT';
  I.estado.velas = velasDemo;
  I.estado.grafico.dibujos = {};
  const hora = velasDemo[450].hora;
  const precio = velasDemo[450].cierre;
  const dibujo = I.insertarDibujo('horizontal', { t: hora, p: precio }, { t: hora, p: precio });
  afirmar(dibujo && dibujo.id, 'dibujo creado');
  igual(I.estado.grafico.dibujos['BTC/USDT'].length, 1, 'guardado en el par');
  igual(I.estado.grafico.seleccion, dibujo.id, 'seleccionado');
  igual(P.Almacen.leer().grafico.dibujos['BTC/USDT'].length, 1, 'persistido');
  const encontrado = I.dibujoEnPunto({ i: 450, p: precio });
  afirmar(encontrado && encontrado.id === dibujo.id, 'se encuentra por impacto');
  afirmar(I.borrarSeleccion(), 'se borra el seleccionado');
  igual(I.estado.grafico.dibujos['BTC/USDT'].length, 0, 'sin dibujos');
  I.insertarDibujo('tendencia', { t: velasDemo[10].hora, p: velasDemo[10].cierre }, { t: velasDemo[20].hora, p: velasDemo[20].cierre });
  I.borrarDibujosSimbolo();
  igual(I.estado.grafico.dibujos['BTC/USDT'].length, 0, 'limpieza total');
});

await prueba('crear y disparar una alerta de precio deja aviso y estado', () => {
  I.estado.simbolo = 'BTC/USDT';
  I.estado.grafico.alertas = [];
  I.estado.precioEnVivo = 100;
  I.estado.precioPrevio = 99;
  const alerta = I.Acciones['crear-alerta']({ tipo: 'precio', condicion: 'arriba', valor: 100, nota: 'prueba' });
  afirmar(alerta && alerta.id, 'alerta creada');
  igual(I.estado.grafico.alertas.length, 1, 'una alerta');
  igual(I.estado.grafico.alertas[0].disparada, false, 'vigilando');
  I.estado.precioEnVivo = 101;
  I.revisarAlertasPrecio();
  igual(I.estado.grafico.alertas[0].disparada, true, 'disparada');
  afirmar(I.estado.aviso && I.estado.aviso.texto.includes('Alerta de BTC/USDT'), 'aviso');
  I.Acciones['borrar-alerta'](alerta.id);
  igual(I.estado.grafico.alertas.length, 0, 'borrada');
});

await prueba('una alerta de RSI se dispara solo en su símbolo al cruzar el nivel', () => {
  I.estado.grafico.alertas = [];
  I.estado.simbolo = 'BTC/USDT';
  const alerta = I.Acciones['crear-alerta']({ tipo: 'rsi', condicion: 'arriba', valor: 70 });
  afirmar(alerta, 'alerta RSI creada');
  I.estado.rsiPrevio = 65;
  I.estado.indicadores = { rsi: 72 };
  I.estado.simbolo = 'SOL/USDT';
  I.revisarAlertasRSI();
  igual(I.estado.grafico.alertas[0].disparada, false, 'no dispara en otro símbolo');
  I.estado.simbolo = 'BTC/USDT';
  I.revisarAlertasRSI();
  igual(I.estado.grafico.alertas[0].disparada, true, 'cruzó el 70 en su símbolo');
  I.estado.grafico.alertas = [];
  I.estado.aviso = null;
});

await prueba('añadir un par del enlace, marcarlo favorito y filtrar', () => {
  I.estado.simbolo = 'BTC/USDT';
  I.estado.grafico.paresPersonalizados = [];
  I.estado.grafico.favoritos = [];
  I.estado.grafico.filtroCinta = 'todos';
  const agregado = I.Acciones['agregar-par']('KUCOIN:SOLUSDT');
  igual(agregado, 'SOL/USDT', 'símbolo del enlace');
  igual(I.estado.simbolo, 'SOL/USDT', 'lo selecciona');
  I.Acciones['agregar-par']('inventado');
  igual(I.estado.simbolo, 'SOL/USDT', 'no cambia con basura');
  afirmar(I.estado.aviso && I.estado.aviso.tipo === 'error', 'avisa del par inválido');
  I.Acciones.favorito('SOL/USDT');
  afirmar(I.estado.grafico.favoritos.includes('SOL/USDT'), 'favorito');
  I.Acciones['filtro-cinta']('favoritos');
  igual(I.estado.grafico.filtroCinta, 'favoritos', 'filtro');
  I.Acciones['filtro-cinta']('todos');
  I.Acciones.favorito('SOL/USDT');
  I.estado.simbolo = 'BTC/USDT';
  I.estado.grafico.paresPersonalizados = [];
  I.estado.aviso = null;
});

await prueba('la captura y la pantalla completa degradan sin romper', () => {
  igual(I.capturarGrafico(), false, 'sin canvas no inventa una captura');
  const antes = I.estado.grafico.pantallaCompleta;
  I.alternarPantalla();
  igual(I.estado.grafico.pantallaCompleta, !antes, 'alterna la pantalla');
  I.alternarPantalla();
  igual(I.estado.grafico.pantallaCompleta, antes, 'vuelve');
});

await prueba('el estado guarda y recupera la configuración del gráfico', () => {
  I.estado.grafico.tipo = 'area';
  I.estado.grafico.oscilador = 'atr';
  I.estado.grafico.superpuestos.ema200 = true;
  I.estado.grafico.visibles = 77;
  I.estado.grafico.dibujos = { 'ETH/USDT': [G.Dibujos.crear('horizontal', { t: 1, p: 2000 }, { t: 1, p: 2000 }, { id: 'd1' })] };
  I.estado.grafico.alertas = [G.Alertas.crear({ simbolo: 'ETH/USDT', tipo: 'precio', condicion: 'arriba', valor: 2500 })];
  I.guardarEstado();
  I.estado.grafico.tipo = 'velas';
  I.estado.grafico.oscilador = 'volumen';
  I.estado.grafico.superpuestos.ema200 = false;
  I.estado.grafico.visibles = 120;
  I.estado.grafico.dibujos = {};
  I.estado.grafico.alertas = [];
  I.cargarEstadoGuardado();
  igual(I.estado.grafico.tipo, 'area', 'tipo recuperado');
  igual(I.estado.grafico.oscilador, 'atr', 'oscilador recuperado');
  igual(I.estado.grafico.superpuestos.ema200, true, 'superpuesto recuperado');
  igual(I.estado.grafico.visibles, 77, 'zoom recuperado');
  igual(I.estado.grafico.dibujos['ETH/USDT'].length, 1, 'dibujos recuperados');
  igual(I.estado.grafico.alertas.length, 1, 'alertas recuperadas');
  I.estado.grafico.tipo = 'velas';
  I.estado.grafico.oscilador = 'volumen';
  I.estado.grafico.superpuestos.ema200 = false;
  I.estado.grafico.visibles = 120;
  I.estado.grafico.dibujos = {};
  I.estado.grafico.alertas = [];
  I.guardarEstado();
});

/* ------------------------------------------------------------ integración con DOM simulado */

console.log('\narranque con DOM simulado');

const integracion = crearSandbox({ conDOM: true });
const II = integracion.sandbox.Interfaz;
II.iniciar();
await esperar(60);

await prueba('el arranque pinta todas las secciones', () => {
  for (const id of ['cinta', 'marcos', 'barra-grafico', 'insignia-rsi', 'medidor-miedo', 'panel-estrategia', 'panel-noticias', 'panel-oportunidades', 'panel-radar', 'calculadora-resultado', 'botsito-lectura', 'botsito-hilo', 'botsito-sugerencias', 'panel-senales', 'panel-alertas', 'panel-rsi', 'panel-prediccion', 'panel-analisis', 'panel-diario', 'panel-educacion', 'leyenda-grafico', 'titulo-grafico']) {
    afirmar(integracion.elementos.get(id), 'existe ' + id);
    afirmar(integracion.elementos.get(id).innerHTML.length > 0, 'se pinta ' + id);
  }
});

await prueba('sin red avisa y ofrece datos de demostración', () => {
  const aviso = integracion.elementos.get('aviso');
  igual(aviso.hidden, false, 'aviso visible');
  afirmar(aviso.innerHTML.includes('No se pudo traer las velas'), 'mensaje de error');
  afirmar(aviso.innerHTML.includes('data-accion="demo"'), 'botón de demo');
});

await prueba('la cinta tolera quedarse sin red', async () => {
  igual(await II.cargarCinta(), false, 'devuelve false sin red');
});

await prueba('el modo demostración pinta velas, señales y cabecera', async () => {
  II.estado.demo = true;
  await II.cargarVelas();
  afirmar(integracion.elementos.get('titulo-grafico').innerHTML.includes('USDT'), 'cabecera con precio');
  const senales = integracion.elementos.get('panel-senales').innerHTML;
  afirmar(senales.length > 100, 'panel de señales poblado');
  afirmar(!senales.includes('undefined'), 'sin undefined');
  igual(II.estado.velas.length, 500, 'velas cargadas');
  igual(integracion.elementos.get('aviso').hidden, true, 'aviso oculto en demo');
  const botsito = integracion.elementos.get('botsito-lectura').innerHTML;
  afirmar(botsito.includes('Botsito'), 'panel de Botsito poblado');
  afirmar(botsito.includes('Entrada') && botsito.includes('Stop') && botsito.includes('Objetivo'), 'niveles de Botsito');
  afirmar(!botsito.includes('undefined') && !botsito.includes('NaN'), 'Botsito sin huecos');
});

await prueba('Botsito responde en el chat con datos de la demo', async () => {
  II.estado.demo = true;
  const campo = integracion.documento.getElementById('botsito-pregunta');
  campo.value = '¿Compro SOL?';
  await II.Acciones['preguntar-botsito']();
  await esperar(80);
  const hilo = integracion.elementos.get('botsito-hilo').innerHTML;
  afirmar(hilo.includes('¿Compro SOL?'), 'eco de la pregunta');
  afirmar(hilo.includes('SOL/USDT'), 'respuesta sobre SOL');
  igual(campo.value, '', 'limpia el campo');
  afirmar(!hilo.includes('undefined') && !hilo.includes('NaN'), 'sin huecos');
});

await prueba('Botsito contesta un saludo al instante', async () => {
  const campo = integracion.documento.getElementById('botsito-pregunta');
  campo.value = 'hola';
  await II.Acciones['preguntar-botsito']();
  const hilo = integracion.elementos.get('botsito-hilo').innerHTML;
  afirmar(hilo.includes('Hola'), 'saludo respondido');
  igual(II.estado.botsitoPensando, false, 'deja de pensar');
});

await prueba('Botsito escanea el mercado y deja el top 10', async () => {
  II.estado.demo = true;
  await II.Acciones['escanear-botsito']();
  const panel = integracion.elementos.get('panel-oportunidades').innerHTML;
  afirmar(panel.includes('Top 10 oportunidades'), 'título');
  afirmar(panel.includes('data-accion="par"'), 'pares pulsables');
  afirmar((panel.match(/data-accion="par"/g) || []).length <= 10, 'máximo diez');
  igual(II.estado.botsitoTop.filas.length, 10, 'diez filas');
  igual(II.estado.botsitoTop.escaneando, false, 'termina');
  afirmar(!panel.includes('undefined') && !panel.includes('NaN'), 'sin huecos');
});

await prueba('el dibujo del canvas y del RSI no lanza', () => {
  II.recalcular();
  II.pintar();
  afirmar(integracion.elementos.get('panel-rsi').innerHTML.includes('canvas'), 'panel del RSI');
});

await prueba('los cinco tipos y los cinco osciladores se dibujan sin lanzar', () => {
  II.estado.velas = velasDemo;
  II.recalcular();
  II.estado.grafico.superpuestos = { sma20: true, ema50: true, ema200: true, bb: true, vwap: true };
  for (const tipo of G.TIPOS) {
    II.estado.grafico.tipo = tipo.id;
    II.pintar();
    afirmar(integracion.elementos.get('barra-grafico').innerHTML.includes(tipo.nombre), 'barra con ' + tipo.id);
  }
  for (const osc of G.OSCILADORES) {
    II.estado.grafico.oscilador = osc.id;
    II.pintar();
    afirmar(integracion.elementos.get('panel-rsi').innerHTML.includes('oscilador'), 'oscilador ' + osc.id);
  }
  II.estado.grafico.tipo = 'velas';
  II.estado.grafico.oscilador = 'volumen';
  II.estado.grafico.log = true;
  II.pintar();
  II.estado.grafico.log = false;
  II.pintar();
});

await prueba('la barra, la leyenda y las alertas se pintan en el DOM', () => {
  const barra = integracion.elementos.get('barra-grafico').innerHTML;
  afirmar(barra.includes('data-cambio="tipo-grafico"'), 'selector de tipo');
  afirmar(barra.includes('data-accion="captura"'), 'botón de captura');
  const leyenda = integracion.elementos.get('leyenda-grafico').innerHTML;
  afirmar(leyenda.includes('BTC/USDT'), 'leyenda con el par');
  afirmar(leyenda.includes('SMA20'), 'leyenda con indicador');
  afirmar(leyenda.includes('O ') && leyenda.includes('C '), 'OHLC en la leyenda');
  const alertas = integracion.elementos.get('panel-alertas').innerHTML;
  afirmar(alertas.includes('Alertas'), 'título de alertas');
  afirmar(alertas.includes('Sin alertas'), 'estado vacío');
});

await prueba('el puntero se traduce a precio, índice y hora', () => {
  const punto = II.puntoDeEvento({ clientX: 450, clientY: 200 });
  afirmar(punto, 'hay punto');
  afirmar(Number.isFinite(punto.p) && punto.p > 0, 'precio');
  afirmar(Number.isFinite(punto.i), 'índice');
  afirmar(Number.isFinite(punto.t), 'hora');
  const vista = II.vistaActual();
  afirmar(vista.n >= 20 && vista.fin <= II.estado.velas.length, 'ventana coherente');
});

await prueba('un dibujo creado se ve en la barra y se puede quitar', () => {
  II.estado.grafico.dibujos = {};
  II.estado.grafico.seleccion = null;
  const hora = II.estado.velas[450].hora;
  const precio = II.estado.velas[450].cierre;
  const dibujo = II.insertarDibujo('rectangulo', { t: hora, p: precio }, { t: hora + 900000, p: precio * 1.01 });
  afirmar(dibujo && dibujo.id, 'creado');
  afirmar(integracion.elementos.get('barra-grafico').innerHTML.includes('data-accion="borrar-dibujo"'), 'acción de borrar');
  afirmar(!integracion.elementos.get('barra-grafico').innerHTML.includes('data-accion="borrar-dibujo" disabled'), 'borrar habilitado');
  afirmar(II.borrarSeleccion(), 'borrado');
  igual(II.estado.grafico.dibujos['BTC/USDT'].length, 0, 'sin dibujos');
});

await prueba('crear una alerta desde el formulario y dispararla actualiza el panel', () => {
  II.estado.grafico.alertas = [];
  II.estado.simbolo = 'BTC/USDT';
  II.estado.precioEnVivo = 100;
  II.estado.precioPrevio = 99;
  const campo = (valor) => ({ value: valor, getAttribute: () => null, dataset: {} });
  integracion.elementos.set('alerta-tipo', campo('precio'));
  integracion.elementos.set('alerta-condicion', campo('arriba'));
  integracion.elementos.set('alerta-valor', campo('100'));
  integracion.elementos.set('alerta-nota', campo('desde el formulario'));
  const alerta = II.Acciones['crear-alerta']();
  afirmar(alerta && alerta.id, 'creada desde el formulario');
  afirmar(integracion.elementos.get('panel-alertas').innerHTML.includes('Vigilando'), 'vigilando en el panel');
  II.estado.precioEnVivo = 101;
  II.revisarAlertasPrecio();
  afirmar(integracion.elementos.get('panel-alertas').innerHTML.includes('Disparada'), 'disparada en el panel');
  afirmar(integracion.elementos.get('aviso').innerHTML.includes('Alerta'), 'aviso visible');
  II.estado.grafico.alertas = [];
  II.estado.aviso = null;
});

await prueba('un clic delegado cambia el tema', () => {
  const antes = II.estado.tema;
  const objetivo = { getAttribute: () => 'tema', dataset: {}, classList: { add() {}, remove() {} } };
  const evento = { target: { closest: () => objetivo }, preventDefault: () => {} };
  // Se usa el manejador real registrado por iniciar().
  const manejadores = integracion.oyentes.get('click') || [];
  afirmar(manejadores.length > 0, 'hay manejador de clic');
  manejadores.forEach((fn) => fn(evento));
  afirmar(II.estado.tema !== antes, 'el tema cambió');
});

await prueba('el diario se pinta en el DOM al guardar', () => {
  II.estado.diario = [];
  II.recalcular();
  afirmar(II.agregarDiario(), 'guardado');
  afirmar(integracion.elementos.get('panel-diario').innerHTML.includes('Diario de operaciones'), 'tabla del diario');
  afirmar(integracion.elementos.get('panel-diario').innerHTML.includes('data-accion="borrar-diario"'), 'botón de borrar');
});

await prueba('la vela en curso se descarta para calcular', async () => {  const red = crearSandbox({
    conDOM: true,
    fetchImpl: async (url) => {
      if (String(url).includes('/klines')) {
        return {
          ok: true,
          json: async () => [
            [1, '10', '11', '9', '10.5', '5'],
            [2, '10.5', '12', '10', '11', '6'],
            [3, '11', '12', '10.5', '11.5', '1']
          ]
        };
      }
      return { ok: false, json: async () => ({}) };
    }
  });
  const IR = red.sandbox.Interfaz;
  await IR.cargarVelas();
  await esperar(30);
  igual(IR.estado.velas.length, 2, 'queda con las velas cerradas');
  igual(IR.estado.precioEnVivo, 11, 'precio de la última vela cerrada');
});

await prueba('el muro de pago responde al clic cuando la suscripción venció', async () => {
  const CI = integracion.sandbox.Cuenta;
  await CI.registrar({
    nombre: 'Ana', correo: 'ana@ejemplo.com', clave: 'Clave1234',
    repetida: 'Clave1234', pregunta: '¿Ciudad donde naciste?', respuesta: 'Caracas'
  });
  const datos = CI.leer();
  datos.usuarios[0].vence = '2020-01-01T00:00:00.000Z';
  CI.guardar(datos);
  const usuario = CI.buscar('ana@ejemplo.com');

  II.estado.usuario = usuario;
  II.estado.suscripcion = CI.estado(usuario);
  II.estado.muro = true;
  II.pintar();
  igual(II.estado.suscripcion.estado, 'vencida', 'arranca vencida');

  const objetivo = {
    getAttribute: (nombre) => (nombre === 'data-accion' ? 'activar-plan' : null),
    dataset: { plan: 'pro' },
    classList: { add() {}, remove() {} }
  };
  const evento = { target: { closest: () => objetivo }, preventDefault: () => {} };
  const manejadores = integracion.oyentes.get('click') || [];
  manejadores.forEach((fn) => fn(evento));

  igual(II.estado.suscripcion.plan, 'prueba', 'no activa el plan sin aprobación');
  const pendiente = CI.solicitudPendiente(usuario.id);
  afirmar(pendiente && pendiente.planId === 'pro', 'solicitud pendiente desde el muro');
  igual(CI.resolverSolicitud(pendiente.id, true).ok, true, 'el master aprueba');
  const usuarioAprobado = CI.buscar('ana@ejemplo.com');
  igual(CI.estado(usuarioAprobado).plan, 'pro', 'plan activado tras aprobar');
  igual(CI.estado(usuarioAprobado).estado, 'activa', 'cuenta activa');
});

await prueba('las pestañas de Educación cambian de sección en el DOM', () => {
  II.estado.educacion.seccion = 'velas';
  II.Acciones['educacion-tab']('graficos');
  igual(II.estado.educacion.seccion, 'graficos', 'estado');
  let panel = integracion.elementos.get('panel-educacion').innerHTML;
  afirmar(panel.includes('Hombro-cabeza-hombro'), 'contenido gráfico');
  afirmar(!panel.includes('Tres soldados blancos'), 'sin velas');
  igual(II.Acciones['educacion-tab']('no-existe'), false, 'sección inválida');
  igual(II.estado.educacion.seccion, 'graficos', 'no cambia');
  const objetivo = {
    getAttribute: (nombre) => (nombre === 'data-accion' ? 'educacion-tab' : null),
    dataset: { seccion: 'riesgo' }
  };
  const evento = { target: { closest: () => objetivo }, preventDefault: () => {} };
  const manejadores = integracion.oyentes.get('click') || [];
  manejadores.forEach((fn) => fn(evento));
  igual(II.estado.educacion.seccion, 'riesgo', 'clic delegado');
  panel = integracion.elementos.get('panel-educacion').innerHTML;
  afirmar(panel.includes('Control de riesgo'), 'contenido de riesgo');
});

/* ------------------------------------------------------------ educación */

console.log('\neducación');

await prueba('el panel incluye la sección de Educación y su atajo', () => {
  afirmar(html.includes('id="panel-educacion"'), 'contenedor de Educación');
  afirmar(html.includes('href="#panel-educacion"'), 'atajo a Educación');
  afirmar(html.includes('enlace-educacion'), 'clase del atajo');
  afirmar(integracion.elementos.get('panel-educacion').innerHTML.includes('Educación'), 'se pinta en el DOM');
});

await prueba('Educación tiene cuatro pestañas', () => {
  const e = I.estadoInicial();
  e.educacion.seccion = 'velas';
  const v = I.Vistas.educacion(e);
  afirmar(v.includes('Educación'), 'título');
  for (const [id, nombre] of [['velas', 'Patrones de velas'], ['graficos', 'Patrones gráficos'], ['riesgo', 'Control de riesgo'], ['estrategias', 'Estrategias']]) {
    afirmar(v.includes('data-seccion="' + id + '"'), 'pestaña ' + id);
    afirmar(v.includes(nombre), 'nombre ' + nombre);
  }
  afirmar(v.includes('aria-pressed="true"'), 'pestaña activa');
});

await prueba('Educación reúne los 16 patrones de velas', () => {
  const e = I.estadoInicial();
  const v = I.Vistas.educacion(e);
  const grupos = I.Educacion.velas.grupos;
  const items = grupos.reduce((acc, g) => acc.concat(g.items), []);
  igual(items.length, 16, '16 patrones');
  for (const p of items) {
    afirmar(v.includes(p.nombre), 'falta ' + p.nombre);
    afirmar(p.identificacion && p.lectura && p.confirmacion, 'ficha completa ' + p.id);
    afirmar(Array.isArray(p.velas) && p.velas.length >= 2, 'velas de ' + p.id);
  }
  for (const g of grupos) afirmar(v.includes(g.nombre), 'grupo ' + g.nombre);
  igual((v.match(/<details class="edu-patron"/g) || []).length, 16, '16 fichas');
  igual((v.match(/<svg class="edu-svg"/g) || []).length, 16, '16 diagramas');
});

await prueba('Educación reúne los 11 patrones gráficos', () => {
  const e = I.estadoInicial();
  e.educacion.seccion = 'graficos';
  const v = I.Vistas.educacion(e);
  igual(I.Educacion.graficos.items.length, 11, '11 patrones');
  for (const p of I.Educacion.graficos.items) {
    afirmar(v.includes(p.nombre), 'falta ' + p.nombre);
    afirmar(p.identificacion && p.lectura && p.confirmacion, 'ficha completa ' + p.id);
    afirmar(Array.isArray(p.puntos) && p.puntos.length >= 2, 'puntos de ' + p.id);
  }
  igual((v.match(/<details class="edu-patron"/g) || []).length, 11, '11 fichas');
  igual((v.match(/<svg class="edu-svg"/g) || []).length, 11, '11 diagramas');
});

await prueba('Educación incluye el control de riesgo completo', () => {
  const e = I.estadoInicial();
  e.educacion.seccion = 'riesgo';
  const v = I.Vistas.educacion(e);
  igual(I.Educacion.riesgo.bloques.length, 6, '6 bloques');
  for (const t of [
    'Control de riesgo', 'Uso del capital', 'Tolerancia a la pérdida', 'Relación beneficio/riesgo',
    'orden OCO', '1 % a 1,5 %', '50 % del capital', '25 %', '2:1', '100 USDT', '102 USDT',
    '99 USDT', '98.9 USDT', '100.5 USDT', '100.4 USDT'
  ]) afirmar(v.includes(t), 'falta ' + t);
  for (const t of ['0,5:1', '0,75:1', '1:1', '2:1', '3:1', '−500', '+1.000', '+2.000']) afirmar(v.includes(t), 'tabla ' + t);
});

await prueba('Educación relaciona las cuatro estrategias con el documento', () => {
  const e = I.estadoInicial();
  e.educacion.seccion = 'estrategias';
  const v = I.Vistas.educacion(e);
  igual(I.Educacion.estrategias.items.length, 4, '4 estrategias');
  for (const t of ['Bandas de Bollinger + RSI', 'Cruce de EMA', 'Momentum (3 velas)', 'BB + RSI doble filtro']) {
    afirmar(v.includes(t), 'panel ' + t);
  }
  for (const t of ['RSI + Bollinger Bands', 'Cruce de EMAs', 'Momentum Estrategia', 'Cambio en el RSI + Bollinger inferior']) {
    afirmar(v.includes(t), 'documento ' + t);
  }
  for (const s of I.Educacion.estrategias.items) afirmar(s.documento && s.panel && s.parametros, 'completa ' + s.id);
});

await prueba('Educación bloquea descarga, copia y se oculta al imprimir', () => {
  const e = I.estadoInicial();
  for (const seccion of ['velas', 'graficos', 'riesgo', 'estrategias']) {
    e.educacion.seccion = seccion;
    const v = I.Vistas.educacion(e);
    afirmar(!/<a\b/i.test(v), 'sin enlaces ' + seccion);
    afirmar(!/download/i.test(v), 'sin descargas ' + seccion);
    afirmar(!/<img\b/i.test(v), 'sin imágenes descargables ' + seccion);
    afirmar(!/<script\b/i.test(v), 'sin scripts ' + seccion);
  }
  afirmar(html.includes('-webkit-user-select: none; user-select: none;'), 'CSS sin selección');
  afirmar(html.includes('#panel-educacion, .enlace-educacion { display: none !important; }'), 'CSS de impresión');
  const manejadores = integracion.oyentes.get('copy') || [];
  afirmar(manejadores.length > 0, 'manejador de copia');
  let bloqueado = false;
  const dentro = {
    target: { closest: (sel) => (sel === '#panel-educacion' ? {} : null) },
    preventDefault: () => { bloqueado = true; }
  };
  manejadores.forEach((fn) => fn(dentro));
  afirmar(bloqueado, 'copy bloqueado dentro');
  bloqueado = false;
  const fuera = { target: { closest: () => null }, preventDefault: () => { bloqueado = true; } };
  manejadores.forEach((fn) => fn(fuera));
  afirmar(!bloqueado, 'copy fuera no se bloquea');
  afirmar((integracion.oyentes.get('contextmenu') || []).length > 0, 'menú contextual bloqueado');
  afirmar((integracion.oyentes.get('dragstart') || []).length > 0, 'arrastre bloqueado');
});

await prueba('las fichas de Educación recuerdan su estado abierto', () => {
  const toggles = integracion.oyentes.get('toggle') || [];
  afirmar(toggles.length > 0, 'manejador de toggle');
  const detalle = { dataset: { educacion: 'martillo' }, open: true };
  toggles.forEach((fn) => fn({ target: detalle }));
  igual(II.estado.educacion.abiertos.martillo, true, 'abierta');
  II.estado.educacion.seccion = 'velas';
  II.pintar();
  let panel = integracion.elementos.get('panel-educacion').innerHTML;
  afirmar(panel.includes('data-educacion="martillo" open'), 'se dibuja abierta');
  detalle.open = false;
  toggles.forEach((fn) => fn({ target: detalle }));
  II.pintar();
  panel = integracion.elementos.get('panel-educacion').innerHTML;
  afirmar(panel.includes('data-educacion="martillo">'), 'se dibuja cerrada');
});

/* ------------------------------------------------------------ backtest */

console.log('\nbacktest');

const B = base.sandbox.Backtest;

function velaBT(i, abrir, alto, bajo, cierre) {
  return { hora: i * 900000, abrir, alto, bajo, cierre, volumen: 10 };
}

const senalesBT = (largo, posiciones) => {
  const lista = Array.from({ length: largo }, () => ({ accion: 'NONE', motivo: '' }));
  for (const [indice, accion, motivo] of posiciones) lista[indice] = { accion, motivo: motivo || 'regla' };
  return lista;
};

const velasLargas = [
  velaBT(0, 100, 100.5, 99.5, 100),
  velaBT(1, 100, 101, 99.8, 100.5),
  velaBT(2, 100.5, 101.2, 100.2, 101),
  velaBT(3, 101, 103, 100.8, 102.5),
  velaBT(4, 102.5, 102.8, 102, 102.2),
  velaBT(5, 102.2, 102.4, 101.8, 102)
];

await prueba('una compra que toca el objetivo gana el 2 % exacto sin costes', () => {
  const r = B.ejecutar(velasLargas, senalesBT(6, [[1, 'LONG']]), { comision: 0, deslizamiento: 0, tp: 2, sl: 1 });
  igual(r.operaciones.length, 1, 'una operación');
  igual(r.operaciones[0].motivo, 'objetivo', 'salida por objetivo');
  casi(r.operaciones[0].pnl, 2, 1e-9, 'ganancia');
  casi(r.metricas.retorno, 2, 1e-9, 'retorno');
});

await prueba('una compra que toca el stop pierde el 1 % exacto', () => {
  const velas = [
    velaBT(0, 100, 100.5, 99.5, 100),
    velaBT(1, 100, 101, 99.8, 100.5),
    velaBT(2, 100.5, 100.8, 98.5, 99),
    velaBT(3, 99, 99.4, 98.8, 99.2)
  ];
  const r = B.ejecutar(velas, senalesBT(4, [[1, 'LONG']]), { comision: 0, deslizamiento: 0, tp: 2, sl: 1 });
  igual(r.operaciones[0].motivo, 'stop', 'salida por stop');
  casi(r.operaciones[0].pnl, -1, 1e-9, 'pérdida');
});

await prueba('la comisión y el deslizamiento reducen el resultado', () => {
  const r = B.ejecutar(velasLargas, senalesBT(6, [[1, 'LONG']]), { comision: 0.1, deslizamiento: 0.02, tp: 2, sl: 1 });
  afirmar(r.operaciones[0].pnl < 2, 'menos que sin costes');
  casi(r.operaciones[0].pnl, 1.7796, 0.001, 'coste esperado');
});

await prueba('el modo espejo abre cortos y acierta a la baja', () => {
  const velas = [
    velaBT(0, 100, 100.5, 99.5, 100),
    velaBT(1, 100, 100.4, 99.6, 99.8),
    velaBT(2, 99.8, 100, 97, 97.5),
    velaBT(3, 97.5, 98, 97, 97.2)
  ];
  const r = B.ejecutar(velas, senalesBT(4, [[1, 'SHORT']]), { comision: 0, deslizamiento: 0, tp: 2, sl: 1 });
  igual(r.operaciones[0].direccion, 'SHORT', 'dirección');
  casi(r.operaciones[0].pnl, 2, 1e-9, 'objetivo del corto');
});

await prueba('una señal contraria cierra la posición', () => {
  const velas = [
    velaBT(0, 100, 100.5, 99.5, 100),
    velaBT(1, 100, 100.4, 99.8, 100),
    velaBT(2, 100, 100.4, 99.9, 100.1),
    velaBT(3, 100.1, 100.5, 100, 100.2),
    velaBT(4, 100.2, 100.6, 100.1, 100.4),
    velaBT(5, 100.4, 100.8, 100.3, 100.5)
  ];
  const senales = senalesBT(6, [[1, 'LONG'], [4, 'SHORT']]);
  const r = B.ejecutar(velas, senales, { comision: 0, deslizamiento: 0, tp: 5, sl: 5, maxVelas: 99 });
  igual(r.operaciones.length, 1, 'una operación');
  igual(r.operaciones[0].motivo, 'señal contraria', 'motivo');
});

await prueba('sin objetivo ni stop, sale por tiempo', () => {
  const velas = [
    velaBT(0, 100, 100.5, 99.5, 100),
    velaBT(1, 100, 100.4, 99.8, 100),
    velaBT(2, 100, 100.4, 99.9, 100.1),
    velaBT(3, 100.1, 100.5, 100, 100.2),
    velaBT(4, 100.2, 100.6, 100.1, 100.4)
  ];
  const r = B.ejecutar(velas, senalesBT(5, [[1, 'LONG']]), { comision: 0, deslizamiento: 0, tp: 9, sl: 9, maxVelas: 1 });
  igual(r.operaciones[0].motivo, 'tiempo', 'salida por tiempo');
  igual(r.operaciones[0].barras, 1, 'una vela dentro');
});

await prueba('las métricas cuadran con las operaciones', () => {
  const r = B.ejecutar(velasLargas, senalesBT(6, [[1, 'LONG']]), { comision: 0, deslizamiento: 0, tp: 2, sl: 1 });
  const m = r.metricas;
  igual(m.total, 1, 'total');
  igual(m.ganadoras, 1, 'ganadoras');
  igual(m.acierto, 100, 'acierto');
  casi(m.expectativa, 2, 1e-9, 'expectativa');
  casi(m.caidaMaxima, 0, 1e-9, 'sin caída');
  igual(m.largos, 1, 'largos');
  igual(m.cortos, 0, 'cortos');
});

await prueba('comparar devuelve las cuatro estrategias', () => {
  const filas = B.comparar(velasDemo, params, { tp: 2, sl: 1 });
  igual(filas.length, 4, 'cuatro filas');
  for (const fila of filas) {
    afirmar(fila.id && fila.nombre, 'identidad');
    afirmar(fila.metricas && typeof fila.metricas.retorno === 'number', 'retorno numérico');
    afirmar(Array.isArray(fila.curva) && fila.curva.length >= 1, 'curva');
  }
});

await prueba('sin velas el backtest no rompe', () => {
  const r = B.ejecutar([], [], {});
  igual(r.operaciones.length, 0, 'sin operaciones');
  igual(r.metricas.total, 0, 'sin métricas');
  igual(B.comparar([], params).length, 0, 'sin comparación');
});

/* ------------------------------------------------------------ cuentas */

console.log('\ncuentas y suscripción');

const C = base.sandbox.Cuenta;
let usuarioDemo = null;

await prueba('el registro rechaza datos flojos', async () => {
  const r = await C.registrar({ nombre: 'A', correo: 'malo', clave: 'corta', repetida: 'otra', pregunta: 'x', respuesta: 'y' });
  igual(r.ok, false, 'no debe registrar');
  afirmar(r.errores.length >= 5, 'acumula errores');
});

await prueba('el alta crea una cuenta en prueba de 14 días y abre sesión', async () => {
  const r = await C.registrar({
    nombre: 'Ana Pérez', correo: 'ana@ejemplo.com', clave: 'Clave1234',
    repetida: 'Clave1234', pregunta: '¿Ciudad donde naciste?', respuesta: 'Caracas'
  });
  igual(r.ok, true, 'registro correcto');
  usuarioDemo = r.usuario;
  igual(r.usuario.plan, 'prueba', 'plan inicial');
  igual(r.usuario.correo, 'ana@ejemplo.com', 'correo normalizado');
  casi(C.estado(r.usuario).dias, 14, 0, 'días de prueba');
  afirmar(C.sesionActiva(), 'sesión abierta');
});

await prueba('no se puede repetir el correo', async () => {
  const r = await C.registrar({
    nombre: 'Otra', correo: 'ANA@ejemplo.com', clave: 'Clave1234',
    repetida: 'Clave1234', pregunta: '¿Ciudad donde naciste?', respuesta: 'x'
  });
  igual(r.ok, false, 'rechazado');
  afirmar(r.errores.join(' ').includes('Ya existe'), 'motivo de duplicado');
});

await prueba('la clave se guarda cifrada con sal', () => {
  const crudo = JSON.stringify(base.sandbox.localStorage.getItem(C.CLAVE_CUENTAS));
  afirmar(!crudo.includes('Clave1234'), 'sin la clave en claro');
  const usuario = C.buscar('ana@ejemplo.com');
  igual(usuario.hash.length, 64, 'hash hexadecimal de 256 bits');
  afirmar(usuario.sal.length >= 16, 'sal propia');
  afirmar(usuario.salRespuesta, 'sal para la respuesta');
});

await prueba('ingresar valida la clave', async () => {
  igual((await C.ingresar('ana@ejemplo.com', 'incorrecta1')).ok, false, 'clave mala');
  igual((await C.ingresar('ANA@ejemplo.com', 'Clave1234')).ok, true, 'clave buena y correo sin distinguir mayúsculas');
});

await prueba('la recuperación cambia la clave', async () => {
  igual((await C.recuperar('ana@ejemplo.com', 'Quito', 'Nueva12345')).ok, false, 'respuesta mala');
  igual((await C.recuperar('ana@ejemplo.com', 'Caracas', 'Nueva12345')).ok, true, 'respuesta buena');
  igual((await C.ingresar('ana@ejemplo.com', 'Nueva12345')).ok, true, 'clave nueva');
  igual((await C.ingresar('ana@ejemplo.com', 'Clave1234')).ok, false, 'clave vieja ya no sirve');
});

await prueba('activar un plan extiende la suscripción 30 días', () => {
  const r = C.activarPlan(usuarioDemo.id, 'pro');
  igual(r.ok, true, 'activado');
  igual(r.suscripcion.plan, 'pro', 'plan');
  afirmar(r.suscripcion.dias > 40, 'suma al tiempo restante: ' + r.suscripcion.dias);
  igual(r.usuario.activaciones.length, 1, 'registro de activación');
  igual(r.usuario.activaciones[0].simulado, true, 'marcada como simulada');
  igual(C.activarPlan(usuarioDemo.id, 'inexistente').ok, false, 'plan inválido');
});

await prueba('el estado pasa a vencida cuando llega la fecha', () => {
  const usuario = C.buscar('ana@ejemplo.com');
  const vencido = { ...usuario, vence: new Date(Date.now() - 86400000).toISOString() };
  igual(C.estado(vencido).estado, 'vencida', 'vencida');
  igual(C.estado(vencido).dias, 0, 'sin días');
});

await prueba('cerrar sesión deja de dar acceso', () => {
  C.cerrarSesion();
  igual(C.sesionActiva(), null, 'sin sesión');
  C.abrirSesion(usuarioDemo.id);
  afirmar(C.sesionActiva(), 'sesión recuperada');
});

await prueba('una sesión caducada no vale', () => {
  C.abrirSesion(usuarioDemo.id);
  igual(C.sesionActiva(Date.now() + 13 * 60 * 60 * 1000), null, 'caducó a las 12 horas');
});

/* ------------------------------------------------------------ vistas de cuenta y backtest */

console.log('\nvistas nuevas');

await prueba('la ficha de cuenta muestra nombre, plan y salida', () => {
  const v = I.Vistas.cuenta({
    usuario: { nombre: 'Ana Pérez', correo: 'ana@ejemplo.com' },
    suscripcion: { estado: 'prueba', dias: 9, plan: 'prueba' }
  });
  afirmar(v.includes('Ana Pérez'), 'nombre');
  afirmar(v.includes('Prueba · 9 d'), 'plan y días');
  afirmar(v.includes('data-accion="salir"'), 'botón de salir');
  afirmar(v.includes('AP'), 'iniciales');
});

await prueba('sin usuario la ficha queda vacía', () => {
  igual(I.Vistas.cuenta({ usuario: null }), '', 'vacío');
});

await prueba('el muro de planes ofrece las dos tarifas', () => {
  const v = I.Vistas.muro({ suscripcion: { estado: 'vencida', plan: 'pro' } });
  afirmar(v.includes('venció'), 'mensaje de vencimiento');
  afirmar(v.includes('US$ 19') && v.includes('US$ 49'), 'precios');
  igual((v.match(/data-accion="activar-plan"/g) || []).length, 2, 'dos botones de activación');
  afirmar(v.includes('demostración'), 'avisa que el cobro es simulado');
});

await prueba('el panel de backtest invita a ejecutarlo', () => {
  const v = I.Vistas.backtest(I.estadoInicial());
  afirmar(v.includes('Ejecutar backtest'), 'botón');
  afirmar(v.includes('1000 velas'), 'explica el alcance');
});

await prueba('el resultado del backtest pinta tabla y curva', () => {
  const filas = B.comparar(velasDemo, params, { tp: 2, sl: 1 });
  const estadoFalso = I.estadoInicial();
  estadoFalso.backtest = { filas, mejor: B.mejorPorRetorno(filas), velas: velasDemo.length, simbolo: 'BTC/USDT', marco: '15m' };
  const v = I.Vistas.backtest(estadoFalso);
  afirmar(v.includes('tabla-backtest'), 'tabla');
  afirmar(v.includes('id="equidad"'), 'lienzo de la curva');
  afirmar(v.includes('Mejor estrategia'), 'resumen');
  afirmar(!v.includes('undefined') && !v.includes('NaN'), 'sin huecos');
});

await prueba('solicitar un plan desde la interfaz requiere aprobación', () => {
  I.estado.usuario = C.buscar('ana@ejemplo.com');
  I.estado.suscripcion = C.estado(I.estado.usuario);
  I.estado.muro = true;
  const ok = I.Acciones['activar-plan']('basico');
  igual(ok, true, 'solicitud enviada');
  igual(I.estado.suscripcion.plan, 'pro', 'el plan no cambia hasta aprobar');
  const pendiente = C.solicitudPendiente(I.estado.usuario.id);
  afirmar(pendiente && pendiente.planId === 'basico', 'solicitud pendiente del plan básico');
  igual(C.resolverSolicitud(pendiente.id, true).ok, true, 'aprobación');
  I.estado.usuario = C.buscar('ana@ejemplo.com');
  I.estado.suscripcion = C.estado(I.estado.usuario);
  igual(I.estado.suscripcion.plan, 'basico', 'plan activado tras aprobar');
  I.estado.muro = false;
});

await prueba('el backtest corre sobre datos de demostración', async () => {
  I.estado.demo = true;
  I.estado.velas = velasDemo;
  const ok = await I.Acciones.backtest();
  igual(ok, true, 'corrió');
  afirmar(I.estado.backtest, 'hay resultado');
  igual(I.estado.backtest.filas.length, 4, 'cuatro estrategias');
  afirmar(I.estado.backtest.velas >= 900, 'usa el histórico completo');
});

await prueba('salir de la cuenta limpia la sesión', () => {
  I.Acciones.salir();
  igual(I.estado.usuario, null, 'sin usuario');
  igual(I.estado.suscripcion, null, 'sin suscripción');
  igual(base.sandbox.Cuenta.sesionActiva(), null, 'sin sesión');
});

await prueba('la cuenta del autor es master ilimitada y no vence', async () => {
  const r = await C.registrar({
    nombre: 'Alejandro Carnevali', correo: 'racarnevalig@gmail.com', clave: 'Clave1234',
    repetida: 'Clave1234', pregunta: '¿Ciudad donde naciste?', respuesta: 'Caracas'
  });
  igual(r.ok, true, 'registro del autor');
  igual(r.usuario.master, true, 'marcado como master');
  igual(r.usuario.plan, 'autor', 'plan del autor');
  igual(C.estado(r.usuario).estado, 'ilimitada', 'estado ilimitado');
  igual(C.estado({ ...r.usuario, vence: new Date(Date.now() - 86400000).toISOString() }).estado, 'ilimitada', 'sigue ilimitada con fecha vencida');
  igual(C.activarPlan(r.usuario.id, 'pro').ok, false, 'no requiere ni permite activar un plan');
  igual(C.baja(r.usuario.id).ok, false, 'no se puede eliminar');
  afirmar(C.sesionActiva() && C.sesionActiva().suscripcion.estado === 'ilimitada', 'la sesión del autor es ilimitada');
});

await prueba('la ficha del autor muestra Master Ilimitada con acceso a solicitudes', () => {
  const u = C.buscar('racarnevalig@gmail.com');
  const v = I.Vistas.cuenta({ usuario: u, suscripcion: C.estado(u) });
  afirmar(v.includes('Master · Ilimitada'), 'muestra perfil master ilimitado');
  afirmar(v.includes('Solicitudes'), 'ofrece revisar solicitudes');
  igual(v.includes('>Plan</button>'), false, 'no ofrece comprar planes');
});

await prueba('la interfaz del autor abre solicitudes y no activa planes', () => {
  I.estado.usuario = C.buscar('racarnevalig@gmail.com');
  I.estado.suscripcion = C.estado(I.estado.usuario);
  I.estado.muro = false;
  I.Acciones.planes();
  igual(I.estado.muro, true, 'abre el panel de solicitudes');
  afirmar(I.Vistas.muro(I.estado).includes('Solicitudes de suscripción'), 'título de solicitudes');
  igual(I.Acciones['activar-plan']('pro'), false, 'rechaza activar un plan');
});

await prueba('el master aprueba y rechaza solicitudes de plan', () => {
  const ana = C.buscar('ana@ejemplo.com');
  const peticion = C.solicitarPlan(ana.id, 'pro');
  afirmar(peticion.ok, 'solicitud creada');
  I.estado.usuario = C.buscar('racarnevalig@gmail.com');
  I.estado.suscripcion = C.estado(I.estado.usuario);
  I.estado.muro = true;
  const vista = I.Vistas.muro(I.estado);
  afirmar(vista.includes('solicitud-aprobar'), 'botón aprobar');
  afirmar(vista.includes('solicitud-rechazar'), 'botón rechazar');
  igual(I.Acciones['solicitud-aprobar'](peticion.solicitud.id), true, 'aprobada por el master');
  igual(C.buscar('ana@ejemplo.com').plan, 'pro', 'plan activado tras aprobar');
  const rechazo = C.solicitarPlan(ana.id, 'basico');
  afirmar(rechazo.ok, 'segunda solicitud creada');
  igual(I.Acciones['solicitud-rechazar'](rechazo.solicitud.id), true, 'rechazada por el master');
  igual(C.buscar('ana@ejemplo.com').plan, 'pro', 'el rechazo no cambia el plan');
  igual(C.solicitudPendiente(ana.id), null, 'sin solicitudes pendientes');
});

await prueba('el reporte de aciertos por TP/stop pinta muestra, intervalo, línea base y tramos', () => {
  const e = I.estadoInicial();
  e.aciertos = {
    cargando: false,
    error: '',
    datos: {
      ok: true,
      version: 2,
      criterio: 'tp-sl',
      topeHoras: 48,
      muestraMinimaTramo: 10,
      backfill: { senales: 15, origen: 'telegram-estado@79e8cf5', criterio: 'tp-sl' },
      actualizado: '2026-12-26T15:00:00.000Z',
      desde: '2026-12-26T10:00:00.000Z',
      resumen: {
        senales: 6,
        aciertos: 2,
        fallos: 1,
        sinCierre: 1,
        empates: 0,
        sinDatos: 0,
        pendientes: 2,
        cerradas: 3,
        muestra: 3,
        tasa: 66.7,
        intervalo: { confianza: 95, minimo: 20.8, maximo: 93.9 }
      },
      lineaBase: {
        nombre: 'Siempre compra',
        aciertos: 1,
        fallos: 2,
        sinCierre: 0,
        muestra: 3,
        tasa: 33.3,
        intervalo: { confianza: 95, minimo: 6.1, maximo: 79.2 }
      },
      tramos: [
        { id: '66-70', etiqueta: '66–70', muestra: 2, aciertos: 1, fallos: 1, tasa: 50, intervalo: { confianza: 95, minimo: 9.5, maximo: 90.5 }, suficiente: false },
        { id: '71-80', etiqueta: '71–80', muestra: 1, aciertos: 1, fallos: 0, tasa: 100, intervalo: { confianza: 95, minimo: 20.8, maximo: 100 }, suficiente: false },
        { id: '81-100', etiqueta: '81–100', muestra: 0, aciertos: 0, fallos: 0, tasa: null, intervalo: null, suficiente: false }
      ],
      porPar: {
        'SOL/USDT': { senales: 2, aciertos: 1, fallos: 1, muestra: 2, tasa: 50 },
        'ETH/USDT': { senales: 1, aciertos: 0, fallos: 0, muestra: 0, tasa: null }
      },
      pendientes: [{ simbolo: 'ETH/USDT', accion: 'comprar', estado: 'pendiente' }],
      ultimas: [
        { simbolo: 'SOL/USDT', accion: 'comprar', confianza: 'alta', fuerza: 72, velaHora: 1766500000000, estado: 'cerrada', resultado: 'acierto', nivelSalida: 'objetivo' },
        { simbolo: 'ETH/USDT', accion: 'vender', confianza: 'alta', fuerza: 80, velaHora: 1766490000000, estado: 'pendiente', resultado: null }
      ]
    }
  };
  const v = I.Vistas.aciertos(e);
  afirmar(v.includes('Reporte de aciertos'), 'título');
  afirmar(v.includes('Muestra histórica') && v.includes('15 señales'), 'aviso de la muestra histórica');
  afirmar(v.includes('66,7 %') && v.includes('n=3'), 'tasa con tamaño de muestra');
  afirmar(v.includes('Aciertos') && v.includes('Fallos') && v.includes('Muestra') && v.includes('En curso'), 'KPIs');
  afirmar(v.includes('IC 95 % (Wilson)') && v.includes('20,8 %–93,9 %'), 'intervalo global');
  afirmar(v.includes('Línea base') && v.includes('Siempre compra') && v.includes('33,3 %'), 'línea base');
  afirmar(v.includes('Calibración por tramos de fuerza') && v.includes('66–70') && v.includes('81–100'), 'tramos de fuerza');
  afirmar(v.includes('al menos 10 cierres') && v.includes('—'), 'tramos sin muestra suficiente');
  afirmar(v.includes('SOL/USDT') && v.includes('ETH/USDT'), 'pares');
  afirmar(v.includes('Acertó · objetivo') && v.includes('En curso'), 'resultados por objetivo/stop');
  afirmar(v.includes('Nivel') && v.includes('72/100') && v.includes('80/100'),
    'cada última señal muestra su nivel numérico de confianza');
  afirmar(v.includes('data-accion="refrescar-aciertos"'), 'botón de actualizar');
  afirmar(v.includes('tope 48 h'), 'tope del reporte');
  afirmar(!v.includes('Por confianza'), 'ya no se muestra el desglose antiguo por confianza');
  afirmar(!v.includes('undefined') && !v.includes('NaN'), 'sin huecos');
  const vacio = I.Vistas.aciertos(I.estadoInicial());
  afirmar(vacio.includes('se está preparando') || vacio.includes('Cargando'), 'estado inicial');
});

await prueba('un reporte de la versión anterior se marca como en actualización', () => {
  const e = I.estadoInicial();
  e.aciertos = {
    cargando: false,
    error: '',
    datos: {
      ok: true,
      version: 1,
      horizonteMin: 60,
      actualizado: '2026-12-25T15:00:00.000Z',
      resumen: { senales: 15, aciertos: 4, fallos: 9, empates: 1, tasa: 28.6 }
    }
  };
  const v = I.Vistas.aciertos(e);
  afirmar(v.includes('Actualizando el reporte al criterio de TP/stop'), 'aviso de transición');
  afirmar(v.includes('las predicciones abiertas de Telegram se conservan'), 'conserva abiertas');
  afirmar(!v.includes('28,6 %'), 'no muestra las cifras viejas como si fueran nuevas');
});

await prueba('el reporte RSI 25/40 muestra variantes separadas, tiempo real y últimas señales', () => {
  const e = I.estadoInicial();
  e.aciertos = {
    cargando: false,
    error: '',
    datos: {
      ok: true,
      version: 3,
      criterio: 'rsi25-40',
      topeHoras: 48,
      actualizado: '2026-12-29T12:00:00.000Z',
      desde: '2026-12-29T10:00:00.000Z',
      variantes: {
        rsi_tp12: {
          nombre: 'TP 1,2 % sin SL', pares: 17, senales: 2, abiertas: 1,
          objetivos: 1, stops: 0, cierresRsi: 1, sinCierre: 0,
          tiempoPromedioCierreMs: 1200000, tiempoPromedioObjetivoMs: 1800000
        },
        rsi_sl3: {
          nombre: 'SL 3 % sin TP', pares: 13, senales: 1, abiertas: 0,
          objetivos: 0, stops: 1, cierresRsi: 0, sinCierre: 0,
          tiempoPromedioCierreMs: 3600000, tiempoPromedioObjetivoMs: null
        }
      },
      ultimas: [
        { variante: 'rsi_tp12', simbolo: 'BTC/USDT', rsi: 22.4, velaHora: 1767000000000, estado: 'cerrada', resultado: 'objetivo', precioEntrada: 100, precioSalida: 101.2, gananciaPct: 1.2, tiempoMs: 1800000, horaCierre: '2026-12-30T20:00:00.000Z' },
        { variante: 'rsi_sl3', simbolo: 'ETH/USDT', rsi: 24.1, velaHora: 1767000000000, estado: 'cerrada', resultado: 'stop', precioEntrada: 100, precioSalida: 97, gananciaPct: -3, tiempoMs: 3600000, horaCierre: '2026-12-30T21:00:00.000Z' },
        { variante: 'rsi_tp12', simbolo: 'XRP/USDT', rsi: 23.8, velaHora: 1767000000000, estado: 'cerrada', resultado: 'cierreRsi', precioEntrada: 100, precioSalida: 100.8, gananciaPct: 0.8, tiempoMs: 900000, horaCierre: '2026-12-30T22:00:00.000Z' },
        { variante: 'rsi_tp12', simbolo: 'SOL/USDT', rsi: 23.2, velaHora: 1767000000000, estado: 'pendiente', resultado: null, precioEntrada: 100, precioSalida: null, gananciaPct: null, tiempoMs: null, horaCierre: null }
      ],
      historicoBotsito: { version: 2, criterio: 'tp-sl' }
    }
  };
  const v = I.Vistas.aciertos(e);
  afirmar(v.includes('Reporte de aciertos · RSI 25/40'), 'título RSI');
  afirmar(v.includes('TP 1,2 % sin SL') && v.includes('17 pares positivos'), 'variante TP');
  afirmar(v.includes('SL 3 % sin TP') && v.includes('13 pares positivos'), 'variante SL');
  afirmar(v.includes('Tiempo promedio al cierre'), 'tiempo de cierre');
  afirmar(v.includes('20 min') && v.includes('30 min') && v.includes('1,0 h'), 'tiempos formateados');
  afirmar(v.includes('Objetivos') && v.includes('Stops') && v.includes('Cierre RSI'), 'contadores');
  afirmar(v.includes('Objetivo') && v.includes('Stop') && v.includes('En curso'), 'resultados');
  afirmar(v.includes('Cierre RSI · 100,80'), 'precio en cierre RSI');
  afirmar(v.includes('<th>Cierre</th>'), 'columna de hora de cierre');
  afirmar(v.includes('Entrada') && v.includes('Salida') && v.includes('Ganancia/Pérdida'), 'columnas de operación');
  afirmar(v.includes('100,00') && v.includes('101,20') && v.includes('+1,20 %') && v.includes('-3,00 %'), 'precios y ganancia/pérdida');
  afirmar(v.includes('El reporte anterior de Botsito se conserva aparte'), 'histórico separado');
  afirmar(!v.includes('undefined') && !v.includes('NaN'), 'sin huecos');
});

/* ------------------------------------------------------------ resumen */

const ok = total - fallos;
console.log('\n' + '─'.repeat(52));
console.log('Auditoría del panel: ' + ok + '/' + total + ' pruebas en verde');
if (fallos) {
  console.log('Fallos: ' + fallos);
  for (const d of detalle.filter((x) => !x.ok)) console.log(' · ' + d.nombre + ' → ' + d.error);
}
console.log('─'.repeat(52));
process.exit(fallos ? 1 : 0);
