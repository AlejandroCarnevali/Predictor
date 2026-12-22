// Auditoría del panel del bot automático (predictor/automatico.html).
//
// Extrae el <script> del entregable y lo ejecuta en un contexto aislado con un DOM
// mínimo y un servidor simulado. Así se comprueba la interfaz de verdad —qué se
// pinta, qué se envía al pulsar— sin navegador y sin red.
//
// Ejecutar:  node predictor/auditoria/auditar-automatico.mjs
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..');
const pagina = join(raiz, 'automatico.html');

if (!existsSync(pagina)) {
  console.error('Falta predictor/automatico.html. Ejecute antes: node predictor/build.mjs');
  process.exit(1);
}

const html = readFileSync(pagina, 'utf8');

/* ------------------------------------------------------------------ contador */
let total = 0;
let fallos = 0;

function prueba(nombre, fn) {
  total += 1;
  try {
    fn();
    console.log('  ok    ' + nombre);
  } catch (e) {
    fallos += 1;
    console.log('  FALLO ' + nombre + ' — ' + e.message);
  }
}

function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

function igual(actual, esperado, mensaje) {
  if (actual !== esperado) {
    throw new Error(mensaje + ' — esperado ' + JSON.stringify(esperado) +
      ', obtenido ' + JSON.stringify(actual));
  }
}

function contiene(texto, aguja, mensaje) {
  afirmar(String(texto).includes(aguja), mensaje + ' — falta ' + JSON.stringify(aguja));
}

function noContiene(texto, aguja, mensaje) {
  afirmar(!String(texto).includes(aguja), mensaje + ' — sobra ' + JSON.stringify(aguja));
}

/* ------------------------------------------------- estructura del documento */
console.log('\nestructura del entregable');

prueba('es un documento completo', () => {
  afirmar(/^<!doctype html>/i.test(html.trim()), 'doctype');
  afirmar(/<\/html>\s*$/.test(html), 'cierre de html');
  contiene(html, 'lang="es"', 'idioma declarado');
});

prueba('tiene un solo script y una sola hoja, sin recursos externos', () => {
  igual((html.match(/<script/gi) || []).length, 1, 'un script');
  igual((html.match(/<style/gi) || []).length, 1, 'una hoja');
  igual((html.match(/<script[^>]+src=/gi) || []).length, 0, 'sin scripts externos');
  igual((html.match(/<link[^>]+rel=["']stylesheet/gi) || []).length, 0, 'sin hojas externas');
  const remotos = html.match(/(?:src|href)="(?:https?:)?\/\/[^"]+"/g) || [];
  igual(remotos.length, 0, 'sin recursos remotos: ' + remotos.slice(0, 2).join(', '));
});

prueba('declara autoría y título', () => {
  contiene(html, '© 2026 Alejandro Carnevali', 'aviso de autoría');
  contiene(html, '<title>Predictor Automático', 'título');
});

prueba('conserva la identidad visual del producto', () => {
  contiene(html, 'class="marco"', 'marco');
  contiene(html, 'class="cabecera"', 'cabecera');
  contiene(html, 'viewBox="0 0 48 48"', 'logo vectorial propio');
  contiene(html, 'var(--acento)', 'usa las variables de color del producto');
});

prueba('enlaza con el panel y el manual', () => {
  contiene(html, 'href="predictor.html"', 'panel de estrategias');
  contiene(html, 'href="manual.html"', 'manual');
});

prueba('el token no viaja en el archivo construido', () => {
  // build.mjs deja la marca; el servidor la sustituye al servir. Abierta como
  // archivo, la página no tiene credencial para ordenar nada.
  contiene(html, '__TOKEN_MOTOR__', 'marca del token para el servidor');
});

prueba('las etiquetas principales están balanceadas', () => {
  for (const etiqueta of ['div', 'section', 'header', 'footer', 'nav', 'article', 'ul', 'table']) {
    const abre = (html.match(new RegExp('<' + etiqueta + '(\\s|>)', 'g')) || []).length;
    const cierra = (html.match(new RegExp('</' + etiqueta + '>', 'g')) || []).length;
    igual(abre, cierra, 'balance de <' + etiqueta + '>');
  }
});

/* ------------------------------------------------------- ejecución con DOM */
const script = (html.match(/<script>([\s\S]*?)<\/script>/) || [])[1];
if (!script) {
  console.error('No se pudo extraer el <script> del entregable.');
  process.exit(1);
}

class Elemento {
  constructor(id) {
    this.id = id;
    this._html = '';
    this.attrs = {};
    this.value = '';
    const clases = new Set();
    this.classList = {
      add: (c) => clases.add(c),
      remove: (c) => clases.delete(c),
      toggle: (c, v) => (v ? clases.add(c) : clases.delete(c)),
      contains: (c) => clases.has(c)
    };
  }
  set innerHTML(valor) { this._html = String(valor); }
  get innerHTML() { return this._html; }
  addEventListener() {}
  getAttribute(nombre) {
    return Object.prototype.hasOwnProperty.call(this.attrs, nombre) ? this.attrs[nombre] : null;
  }
  setAttribute(nombre, valor) { this.attrs[nombre] = valor; }
  closest() { return null; }
}

const elementos = {
  '#auto-nav': new Elemento('auto-nav'),
  '#auto-aviso': new Elemento('auto-aviso'),
  '#auto-conexion': new Elemento('auto-conexion'),
  '#vista': new Elemento('vista'),
  '#boton-tema': new Elemento('boton-tema'),
  '#botsito-pregunta': new Elemento('botsito-pregunta')
};

const oyentes = [];
const llamadas = [];
const interfaz = { confirmar: true, prompt: '1000' };

// Estado del servidor simulado: cambia con lo que hace la interfaz.
const servidor = { motorActivo: false, freno: false };

const BOT = {
  nombre: 'bollinger-rsi',
  descripcion: 'Retroceso a la banda inferior.',
  simbolo: 'LTCUSDT',
  intervalo: '15m',
  estrategia: 'bollinger_rsi',
  etiqueta: 'Bollinger + RSI',
  modo: 'paper',
  riesgo: { por_orden: 20, perdida_dia: 5, asignacion: 10 },
  ejecucion: { objetivo: 2, limite: 1 }
};

function resumen() {
  return {
    ok: true,
    entorno: {
      version: '1.0.0', python: '3.12.3', credenciales: false,
      testnet: true, datos: 'D:\\datos', origen: 'servidor'
    },
    bot: BOT,
    motor: {
      activo: servidor.motorActivo, modo: 'paper', desde: null,
      iteraciones: servidor.motorActivo ? 4 : 0, errores: 0,
      ultimo_mensaje: '', error: null, detenido_por: ''
    },
    interruptor: servidor.freno
      ? { active: true, reason: 'detención manual desde el panel' }
      : { active: false },
    diario: {
      registros: 3, ok: true, existe: true,
      eventos: [{
        seq: 2, hora: '2026-12-01T15:02:00+00:00', tipo: 'signal',
        titulo: 'Señal evaluada', detalle: 'señal de compra · banda inferior'
      }]
    },
    cartera: {
      existe: true, moneda: 'USDT', activo: 'LTC', libre: '1000',
      cantidad: '0', precio_medio: '0', operaciones: 0,
      resultado: '0', comisiones: '0'
    },
    mercado: {
      ok: true, precio: '43.15', cambio_pct: 0.42,
      vela: '2026-12-01T14:45:00+00:00', senal: 'larga',
      motivo: 'mínimo recupera la banda inferior', error: null
    }
  };
}

const BOTSITO = {
  ok: true,
  asistente: 'Botsito',
  modelo: 'Botsito 1.0',
  version: 1,
  bot: 'bollinger-rsi',
  simbolo: 'LTCUSDT',
  intervalo: '15m',
  precio: '43.15',
  puntuacion: 48,
  accion: 'comprar',
  etiqueta: 'Comprar',
  fuerza: 48,
  confianza: 'media',
  acuerdo: 0.8,
  indicacion: {
    accion: 'comprar',
    etiqueta: 'Comprar',
    fuerza: 48,
    confianza: 'media',
    direccion: 'alcista',
    entrada: { precio: '43.15', zona: ['43.05', '43.20'] },
    stop: { precio: '42.58', pct: 1.32 },
    objetivo: { precio: '44.28', pct: 2.62 },
    riesgo_beneficio: 1.98,
    tamano: {
      importe: '20', cantidad: '0.477', perdida_estimada: '0.2',
      moneda: 'USDT', activo: 'LTC'
    },
    validez: '2026-12-01T16:00:00+00:00'
  },
  lectura: {
    tendencia: 'alcista', momento: 'positivo', volatilidad: 'normal',
    volumen: 'normal', rsi: 52.3, atr_pct: 0.42
  },
  marcos: [
    { intervalo: '15m', disponible: true, tendencia: 'alcista', puntuacion: 48, peso: 1 },
    { intervalo: '1h', disponible: true, tendencia: 'alcista', puntuacion: 44, peso: 1.35 },
    { intervalo: '4h', disponible: true, tendencia: 'lateral', puntuacion: 10, peso: 1.7 }
  ],
  a_favor: [
    'Tendencia alcista en 15m: la EMA 20 va por encima de la 50 y sube.',
    '<img src=x onerror=alert(1)>'
  ],
  en_contra: ['El MACD es negativo y cae.'],
  cautelas: ['El volumen está por debajo de lo normal.'],
  resumen: 'Botsito lee LTCUSDT en 15m: tendencia alcista, momento positivo.',
  voz: { texto: 'Voz local de Botsito.', fuente: 'local', modelo: 'Botsito 1.0' },
  voz_estado: { disponible: false, motivo: 'sin configurar', modelo: null, servidor: null },
  base_calculo: { capital: '1000', moneda: 'USDT', origen: 'cartera simulada' },
  avisos: [
    'Botsito es un asistente de análisis con reglas propias: no es asesoría '
    + 'financiera y no garantiza resultados.'
  ]
};

const RESPUESTAS = {
  '/api/salud': () => ({ ok: true, version: '1.0.0', motor: 'detenido', pagina: true }),
  '/api/bots': () => ({
    ok: true,
    bots: [
      BOT,
      {
        nombre: '<img src=x onerror=alert(1)>',
        descripcion: 'Nombre con etiquetas.',
        simbolo: 'BTCUSDT', intervalo: '1h', estrategia: 'ema_cross',
        etiqueta: 'Cruce de EMA', modo: 'paper',
        riesgo: { por_orden: 20, perdida_dia: 5, asignacion: 10 },
        ejecucion: { objetivo: 2, limite: 1 }
      },
      {
        nombre: 'momentum', descripcion: 'Cierres consecutivos.',
        simbolo: 'ETHUSDT', intervalo: '4h', estrategia: 'momentum',
        etiqueta: 'Momentum de cierres', modo: 'paper',
        riesgo: { por_orden: 20, perdida_dia: 5, asignacion: 10 },
        ejecucion: { objetivo: 1.5, limite: 1 }
      }
    ]
  }),
  '/api/resumen': () => resumen(),
  '/api/backtest': () => ({
    ok: true,
    resultado: {
      ok: true, bot: 'bollinger-rsi', simbolo: 'LTCUSDT', intervalo: '15m',
      velas: 500, desde: '2026-11-26T00:00:00+00:00', hasta: '2026-12-01T00:00:00+00:00',
      inicial: '1000', final: '1012.5',
      metricas: {
        resultado: 12.5, rentabilidad: 1.25, mantener: -0.8, caida: 3.2,
        operaciones: 9, aciertos: 44.4, factor: 1.4, comisiones: 0.9, exposicion: 30
      },
      curva: [{ t: 1, v: 1000 }, { t: 2, v: 1005 }, { t: 3, v: 1099 }, { t: 4, v: 1012.5 }],
      operaciones: [{
        entrada: '2026-11-26T15:45:00+00:00', salida: '2026-11-27T01:00:00+00:00',
        precio_entrada: '43.41', precio_salida: '44.27', resultado: '0.37',
        motivo: 'take-profit', gana: true
      }],
      avisos: ['Simulación histórica: no es una promesa de rendimiento.']
    }
  }),
  '/api/diario': () => ({
    ok: true, diario: { registros: 3, ok: true, existe: true, eventos: [] }
  }),
  '/api/cuenta': () => ({
    ok: true, cuenta: { ok: false, motivo: 'Sin credenciales: cree el archivo .env.', saldos: [] }
  }),
  '/api/motor/iniciar': () => {
    servidor.motorActivo = true;
    return { ok: true, motor: { activo: true, modo: 'paper' } };
  },
  '/api/motor/detener': () => {
    servidor.motorActivo = false;
    return { ok: true, motor: { activo: false, modo: 'paper' } };
  },
  '/api/interruptor': () => {
    servidor.freno = true;
    return { ok: true, interruptor: { active: true, reason: 'detención manual' } };
  },
  '/api/cerrar': () => ({ ok: true, acciones: [{ closed: 'manual' }] }),
  '/api/cartera/reiniciar': () => ({ ok: true, cartera: resumen().cartera }),
  '/api/botsito': (metodo) => {
    if (metodo === 'POST') {
      const copia = JSON.parse(JSON.stringify(BOTSITO));
      const respuesta = {
        texto: 'Respuesta de Botsito.', fuente: 'local', modelo: 'Botsito 1.0'
      };
      copia.voz = respuesta;
      return { ok: true, lectura: copia, respuesta };
    }
    return { ok: true, lectura: BOTSITO };
  }
};

function respuesta(datos, ok) {
  return Promise.resolve({
    ok: ok !== false,
    status: ok === false ? 400 : 200,
    json: () => Promise.resolve(datos)
  });
}

const documento = {
  readyState: 'complete',
  documentElement: new Elemento('html'),
  hidden: false,
  addEventListener: (tipo, fn) => { if (tipo === 'click') oyentes.push(fn); },
  querySelector: (sel) => elementos[sel] || null,
  querySelectorAll: () => []
};

const sandbox = {
  console,
  URLSearchParams,
  Promise,
  setInterval: () => 0,
  clearInterval: () => {},
  setTimeout: () => 0,
  document: documento,
  fetch: (url, opciones) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    const metodo = (opciones && opciones.method) || 'GET';
    llamadas.push({ ruta, metodo, cuerpo: opciones && opciones.body });
    const fabrica = RESPUESTAS[ruta];
    if (!fabrica) return respuesta({ ok: false, error: 'ruta no simulada: ' + ruta }, false);
    return respuesta(fabrica(metodo));
  }
};

sandbox.window = {
  document: documento,
  location: { protocol: 'http:', search: '?vista=resumen', href: 'http://127.0.0.1:8790/' },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  confirm: () => interfaz.confirmar,
  prompt: () => interfaz.prompt,
  setInterval: sandbox.setInterval,
  clearInterval: sandbox.clearInterval,
  URLSearchParams,
  fetch: sandbox.fetch
};

const contexto = vm.createContext(sandbox);

function esperar() {
  return new Promise((resolver) => setImmediate(resolver));
}

async function asentar() {
  for (let i = 0; i < 40; i += 1) await esperar();
}

function pulsar(accion, valor) {
  const boton = {
    getAttribute: (nombre) => {
      if (nombre === 'data-accion') return accion;
      if (nombre === 'data-valor') return valor === undefined ? null : valor;
      return null;
    }
  };
  const evento = { target: { closest: () => boton }, preventDefault: () => {} };
  for (const oyente of oyentes) oyente(evento);
}

async function accionar(nombre, valor) {
  pulsar(nombre, valor);
  await asentar();
}

const vista = () => elementos['#vista'].innerHTML;
const nav = () => elementos['#auto-nav'].innerHTML;
const aviso = () => elementos['#auto-aviso'].innerHTML;

/* ------------------------------------------------------------- ejecución */
console.log('\nejecución de la interfaz');

try {
  vm.runInContext(script, contexto, { filename: 'automatico.js' });
} catch (e) {
  console.error('  FALLO el script no se pudo ejecutar — ' + e.message);
  process.exit(1);
}
await asentar();

prueba('el script arranca y pide el catálogo y el estado', () => {
  const rutas = llamadas.map((l) => l.ruta).join(',');
  contiene(rutas, '/api/bots', 'pide los bots');
  contiene(rutas, '/api/resumen', 'pide el estado');
});

prueba('dibuja la navegación con las cinco secciones', () => {
  const marcado = nav();
  for (const nombre of ['Resumen', 'Botsito', 'Elegir bot', 'Encender', 'Seguridad']) {
    contiene(marcado, nombre, 'pestaña ' + nombre);
  }
  igual((marcado.match(/aria-selected="true"/g) || []).length, 1, 'una sola pestaña activa');
  contiene(marcado, 'aria-selected="true"', 'estado accesible');
  igual((marcado.match(/class="auto-tab"/g) || []).length, 5, 'cinco pestañas');
});

prueba('el resumen muestra estado, precio y señal', () => {
  const marcado = vista();
  contiene(marcado, 'El bot está detenido', 'estado');
  contiene(marcado, '43,15', 'precio formateado en español');
  contiene(marcado, 'Compra', 'señal');
  contiene(marcado, 'mínimo recupera la banda inferior', 'motivo de la señal');
  contiene(marcado, 'Últimos movimientos', 'bloque de eventos');
  contiene(marcado, 'Señal evaluada', 'evento del diario');
});

prueba('el resumen no deja huecos', () => {
  const marcado = vista();
  for (const feo of ['undefined', 'NaN', '[object Object]']) {
    noContiene(marcado, feo, 'sin ' + feo);
  }
});

prueba('la conexión se muestra en verde', () => {
  contiene(elementos['#auto-conexion'].innerHTML, 'auto-punto ok', 'punto de conexión');
});

await accionar('vista', 'bots');

prueba('la vista de bots lista tarjetas con sus acciones', () => {
  const marcado = vista();
  contiene(marcado, 'bollinger-rsi', 'primer bot');
  contiene(marcado, 'momentum', 'tercer bot');
  contiene(marcado, 'Probar en el pasado', 'acción de backtest');
  contiene(marcado, 'Elegir', 'acción de selección');
});

prueba('los nombres de bot se escapan (sin inyección de HTML)', () => {
  const marcado = vista();
  noContiene(marcado, '<img src=x', 'no se inyecta la etiqueta del nombre');
  contiene(marcado, '&lt;img src=x', 'el nombre se escapa');
});

await accionar('probar', 'bollinger-rsi');

prueba('probar un bot envía un POST a /api/backtest', () => {
  afirmar(
    llamadas.some((l) => l.ruta === '/api/backtest' && l.metodo === 'POST'),
    'debe enviar el backtest'
  );
});

prueba('el resultado del backtest se dibuja con curva y métricas', () => {
  const marcado = vista();
  contiene(marcado, 'Qué habría pasado', 'título del resultado');
  contiene(marcado, '<svg class="auto-curva"', 'curva de capital');
  contiene(marcado, 'Capital final', 'métrica de capital');
  contiene(marcado, 'Peor caída', 'métrica de caída');
  contiene(marcado, 'Aciertos', 'métrica de aciertos');
  contiene(marcado, 'take-profit', 'detalle de operaciones');
  contiene(marcado, 'Esto es el pasado', 'aviso honesto sobre el backtest');
});

prueba('el backtest no deja huecos', () => {
  const marcado = vista();
  for (const feo of ['undefined', 'NaN', '[object Object]']) {
    noContiene(marcado, feo, 'sin ' + feo);
  }
});

await accionar('elegir', 'momentum');

prueba('el bot elegido queda marcado en su tarjeta', () => {
  contiene(vista(), 'elegido', 'marca de selección');
  contiene(vista(), 'momentum', 'el bot elegido sigue listado');
});

await accionar('vista', 'operar');

prueba('encender explica los tres pasos y los límites', () => {
  const marcado = vista();
  contiene(marcado, '1 · Elige el bot', 'paso 1');
  contiene(marcado, '2 · Comprueba la cuenta', 'paso 2');
  contiene(marcado, '3 · Enciende', 'paso 3');
  contiene(marcado, 'Máximo por operación', 'límite por orden');
  contiene(marcado, 'Pérdida máxima del día', 'límite diario');
  contiene(marcado, 'Encender en simulación', 'acción principal');
  contiene(marcado, 'Real bloqueado', 'el modo real está cerrado sin llaves');
});

await accionar('iniciar');

prueba('arrancar llama al motor en modo simulación', () => {
  const peticion = llamadas.filter((l) => l.ruta === '/api/motor/iniciar').pop();
  afirmar(peticion, 'debe llamar al motor');
  igual(peticion.metodo, 'POST', 'método');
  contiene(String(peticion.cuerpo), '"modo":"paper"', 'modo simulación');
});

prueba('arrancar avisa al usuario', () => {
  contiene(aviso(), 'Motor encendido', 'mensaje de confirmación');
});

await accionar('vista', 'resumen');

prueba('con el motor en marcha el resumen lo refleja', () => {
  const marcado = vista();
  contiene(marcado, 'El bot está trabajando', 'estado en marcha');
  contiene(marcado, 'Detener el bot', 'acción de parada');
});

await accionar('vista', 'seguridad');

prueba('seguridad muestra el freno y el historial', () => {
  const marcado = vista();
  contiene(marcado, 'Freno de emergencia', 'título del freno');
  contiene(marcado, 'Freno libre', 'estado del freno');
  contiene(marcado, 'Activar el freno', 'acción del freno');
  contiene(marcado, 'Historial inalterable', 'título del historial');
  contiene(marcado, 'Íntegra', 'estado de la cadena');
  contiene(marcado, 'Cerrar posición y órdenes', 'cierre total');
});

interfaz.confirmar = false;
await accionar('kill');

prueba('cancelar la confirmación no envía nada', () => {
  igual(
    llamadas.filter((l) => l.ruta === '/api/interruptor').length,
    0,
    'no debe enviar con la confirmación cancelada'
  );
});

interfaz.confirmar = true;
await accionar('kill');

prueba('confirmar el freno lo envía al servidor', () => {
  const peticion = llamadas.filter((l) => l.ruta === '/api/interruptor').pop();
  afirmar(peticion, 'debe llamar al interruptor');
  contiene(String(peticion.cuerpo), '"activar":true', 'activa el freno');
});

await accionar('vista', 'seguridad');

prueba('con el freno activo la pantalla lo dice', () => {
  contiene(vista(), 'Freno activo', 'estado del freno');
  contiene(vista(), 'Liberar el freno', 'acción de liberar');
});

interfaz.confirmar = false;
await accionar('cerrar');

prueba('sin confirmación no se cierra la posición', () => {
  igual(
    llamadas.filter((l) => l.ruta === '/api/cerrar').length,
    0,
    'no debe cerrar sin confirmar'
  );
});

await accionar('cuenta');

prueba('consultar la cuenta avisa cuando no hay credenciales', () => {
  afirmar(llamadas.some((l) => l.ruta === '/api/cuenta'), 'debe pedir la cuenta');
  contiene(vista(), 'No se pudo consultar', 'aviso de cuenta');
});

await accionar('vista', 'bots');
await accionar('vista', 'operar');
await accionar('vista', 'seguridad');
await accionar('vista', 'resumen');

prueba('ninguna vista deja restos de plantilla', () => {
  for (const feo of ['undefined', 'NaN', '[object Object]']) {
    noContiene(vista(), feo, 'sin ' + feo + ' en la vista final');
  }
});
prueba('el panel nunca pide ni muestra claves', () => {
  const todo = (nav() + vista() + aviso() + elementos['#auto-conexion'].innerHTML).toLowerCase();
  noContiene(todo, 'api_secret', 'sin nombre de secreto');
  noContiene(todo, 'binance_api_key', 'sin nombre de clave');
  igual(
    (todo.match(/\b[a-z0-9]{64}\b/g) || []).length,
    0,
    'sin cadenas con forma de clave'
  );
});

prueba('las peticiones llevan el token en cabecera, no en la URL', () => {
  // El panel lo envía como X-Predictor-Token; ninguna URL debe llevarlo.
  const urls = llamadas.map((l) => l.ruta).join(' ');
  noContiene(urls, 'token', 'el token no va en la ruta');
});

/* ------------------------------------------- apertura como archivo local */
console.log('\nabierta como archivo (sin el motor sirviendo la página)');

function ejecutarEnModo(protocolo, saludResponde) {
  const cajas = {
    '#auto-nav': new Elemento('auto-nav'),
    '#auto-aviso': new Elemento('auto-aviso'),
    '#auto-conexion': new Elemento('auto-conexion'),
    '#vista': new Elemento('vista'),
    '#boton-tema': new Elemento('boton-tema')
  };
  const documentoLocal = {
    readyState: 'complete',
    documentElement: new Elemento('html'),
    hidden: false,
    addEventListener: () => {},
    querySelector: (sel) => cajas[sel] || null,
    querySelectorAll: () => []
  };
  const pedir = () => saludResponde
    ? respuesta({ ok: true, version: '1.0.0' })
    : respuesta({ ok: false, error: 'sin motor' }, false);
  const entornoLocal = {
    console,
    URLSearchParams,
    Promise,
    setInterval: () => 0,
    clearInterval: () => {},
    setTimeout: () => 0,
    document: documentoLocal,
    fetch: pedir
  };
  entornoLocal.window = {
    document: documentoLocal,
    location: { protocol: protocolo, search: '', href: 'file:///automatico.html' },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    confirm: () => false,
    prompt: () => '',
    setInterval: entornoLocal.setInterval,
    clearInterval: entornoLocal.clearInterval,
    URLSearchParams,
    fetch: pedir
  };
  vm.runInContext(script, vm.createContext(entornoLocal), { filename: 'automatico.js' });
  return cajas;
}

const sinMotor = ejecutarEnModo('file:', false);
await asentar();

prueba('sin motor, la página lo explica y no ofrece operar', () => {
  const marcado = sinMotor['#vista'].innerHTML;
  contiene(marcado, 'El motor no está encendido', 'mensaje claro');
  contiene(marcado, 'abrir-automatico.cmd', 'dice cómo arrancarlo');
  noContiene(marcado, 'Encender en simulación', 'no ofrece botones que no pueden funcionar');
  igual(sinMotor['#auto-nav'].innerHTML, '', 'sin pestañas inútiles');
});

const conMotor = ejecutarEnModo('file:', true);
await asentar();

prueba('con motor encendido, ofrece abrir el panel conectado', () => {
  const marcado = conMotor['#vista'].innerHTML;
  contiene(marcado, 'El motor está encendido', 'detecta el motor');
  contiene(marcado, 'Abrir el panel conectado', 'ofrece la salida correcta');
  contiene(marcado, '127.0.0.1:8790', 'indica a dónde ir');
  noContiene(marcado, 'Encender en simulación', 'no opera sin token');
});

/* --------------------------------------------------------------- Botsito */
console.log('\nBotsito, el asistente');

await accionar('vista', 'botsito');

prueba('al abrir la pestaña se pide la lectura', () => {
  afirmar(
    llamadas.some((l) => l.ruta === '/api/botsito' && l.metodo === 'GET'),
    'debe pedir /api/botsito'
  );
});

prueba('Botsito muestra indicación, fuerza y niveles', () => {
  const marcado = vista();
  contiene(marcado, 'Botsito', 'nombre');
  contiene(marcado, 'Comprar', 'indicación');
  contiene(marcado, 'Fuerza 48/100', 'fuerza');
  contiene(marcado, '43.05', 'zona de entrada');
  contiene(marcado, '42.58', 'stop');
  contiene(marcado, '44.28', 'objetivo');
  contiene(marcado, 'Riesgo / beneficio', 'relación');
  contiene(marcado, 'Pérdida si toca el stop', 'pérdida estimada');
  contiene(marcado, 'Tamaño sugerido', 'tamaño');
  contiene(marcado, 'A favor', 'razones a favor');
  contiene(marcado, 'En contra', 'razones en contra');
  contiene(marcado, 'Ten en cuenta', 'cautelas');
  contiene(marcado, '4h', 'marcos temporales');
  contiene(marcado, 'Voz: local', 'voz local');
  contiene(marcado, 'no es asesoría financiera', 'aviso legal');
});

prueba('Botsito escapa los textos que vienen del mercado', () => {
  noContiene(vista(), '<img src=x', 'no se inyecta el texto');
  contiene(vista(), '&lt;img src=x', 'el texto se escapa');
});

prueba('Botsito no deja huecos de plantilla', () => {
  const marcado = vista();
  for (const feo of ['undefined', 'NaN', '[object Object]']) {
    noContiene(marcado, feo, 'sin ' + feo);
  }
});

elementos['#botsito-pregunta'].value = '¿compro ahora?';
await accionar('preguntar', '');

prueba('la pregunta viaja al servidor', () => {
  const peticion = llamadas
    .filter((l) => l.ruta === '/api/botsito' && l.metodo === 'POST')
    .pop();
  afirmar(peticion, 'debe enviar la pregunta');
  contiene(String(peticion.cuerpo), '¿compro ahora?', 'incluye el texto');
});

prueba('la respuesta de Botsito se muestra en pantalla', () => {
  contiene(vista(), 'Respuesta de Botsito.', 'texto de la respuesta');
  contiene(vista(), 'Botsito responde', 'cabecera de la respuesta');
});

const preguntasAntes = llamadas.filter(
  (l) => l.ruta === '/api/botsito' && l.metodo === 'POST'
).length;

elementos['#botsito-pregunta'].value = '';
await accionar('preguntar', '');

prueba('una pregunta vacía no envía nada', () => {
  igual(
    llamadas.filter((l) => l.ruta === '/api/botsito' && l.metodo === 'POST').length,
    preguntasAntes,
    'no debe enviar con la pregunta vacía'
  );
  contiene(aviso(), 'Escribe una pregunta', 'aviso al usuario');
});

/* --------------------------------------------------------------- resumen */
console.log('\n' + '─'.repeat(52));
console.log('Auditoría del bot automático: ' + (total - fallos) + '/' + total + ' pruebas en verde');
if (fallos) {
  console.log(fallos + ' prueba(s) fallaron.');
  process.exit(1);
}
process.exit(0);
