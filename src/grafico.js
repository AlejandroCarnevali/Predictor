/* ============================================================
   Predictor Cripto — motor del gráfico (sin DOM).
   Tipos de gráfico, indicadores de la vista, geometría de la
   ventana, dibujos a mano y alertas. Todo puro y verificable.

   Las funciones son propias. Las herramientas imitan las
   funciones habituales de un gráfico profesional (velas, medias,
   osciladores, líneas, Fibonacci, alertas); no se copia código,
   diseño ni marca de terceros.
   ============================================================ */
'use strict';

const TIPOS_GRAFICO = [
  { id: 'velas', nombre: 'Velas', corto: 'Velas' },
  { id: 'barras', nombre: 'Barras OHLC', corto: 'Barras' },
  { id: 'linea', nombre: 'Línea', corto: 'Línea' },
  { id: 'area', nombre: 'Área', corto: 'Área' },
  { id: 'heikin', nombre: 'Heikin Ashi', corto: 'Heikin' }
];

const SUPERPUESTOS = [
  { id: 'sma20', nombre: 'Media simple de 20', corto: 'SMA 20', color: '#22d3ee', tipo: 'media' },
  { id: 'ema50', nombre: 'Media exponencial de 50', corto: 'EMA 50', color: '#e3b95a', tipo: 'media' },
  { id: 'ema200', nombre: 'Media exponencial de 200', corto: 'EMA 200', color: '#a78bfa', tipo: 'media' },
  { id: 'bb', nombre: 'Bandas de Bollinger (20, 2)', corto: 'BB 20,2', color: '#3b82f6', tipo: 'bandas' },
  { id: 'vwap', nombre: 'Precio medio ponderado por volumen', corto: 'VWAP', color: '#10b981', tipo: 'linea' }
];

const OSCILADORES = [
  { id: 'volumen', nombre: 'Volumen', corto: 'Volumen' },
  { id: 'rsi', nombre: 'RSI (14)', corto: 'RSI 14' },
  { id: 'macd', nombre: 'MACD (12, 26, 9)', corto: 'MACD' },
  { id: 'estocastico', nombre: 'Estocástico (14, 3, 3)', corto: 'Estocástico' },
  { id: 'atr', nombre: 'ATR (14)', corto: 'ATR 14' }
];

const HERRAMIENTAS = [
  { id: 'ninguna', nombre: 'Cursor y desplazamiento', tecla: 'V' },
  { id: 'horizontal', nombre: 'Línea horizontal', tecla: 'H' },
  { id: 'tendencia', nombre: 'Línea de tendencia', tecla: 'T' },
  { id: 'rectangulo', nombre: 'Rectángulo', tecla: 'R' },
  { id: 'fib', nombre: 'Retroceso de Fibonacci', tecla: 'F' },
  { id: 'medir', nombre: 'Medir distancia', tecla: 'M' },
  { id: 'borrar', nombre: 'Borrar dibujo', tecla: 'E' }
];

const TIPOS_DIBUJO = ['horizontal', 'tendencia', 'rectangulo', 'fib'];
const NIVELES_FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
const COLOR_DIBUJO = '#f472b6';
const COLOR_SELECCION = '#22d3ee';

const PLANTILLAS = [
  {
    id: 'tendencia', nombre: 'Tendencia',
    tipo: 'velas', oscilador: 'volumen',
    superpuestos: { sma20: true, ema50: true, ema200: true, bb: false, vwap: false }
  },
  {
    id: 'reversion', nombre: 'Reversión',
    tipo: 'velas', oscilador: 'rsi',
    superpuestos: { sma20: false, ema50: false, ema200: false, bb: true, vwap: false }
  },
  {
    id: 'limpio', nombre: 'Limpio',
    tipo: 'velas', oscilador: 'volumen',
    superpuestos: { sma20: false, ema50: false, ema200: false, bb: false, vwap: false }
  },
  {
    id: 'momento', nombre: 'Momento',
    tipo: 'heikin', oscilador: 'macd',
    superpuestos: { sma20: false, ema50: true, ema200: false, bb: false, vwap: true }
  }
];

/* ------------------------------------------------------------ base */

function indBase() {
  return (typeof globalThis !== 'undefined' && globalThis.Panel) ? globalThis.Panel.Ind : null;
}

function acotarG(n, minimo, maximo) {
  return Math.min(maximo, Math.max(minimo, n));
}

/* ------------------------------------------------------------ indicadores de la vista */

function smaSegura(datos, n) {
  const salida = new Array(datos.length).fill(NaN);
  if (!datos.length || n < 1) return salida;
  for (let i = n - 1; i < datos.length; i += 1) {
    let suma = 0;
    let validos = 0;
    for (let j = 0; j < n; j += 1) {
      const v = datos[i - j];
      if (Number.isFinite(v)) { suma += v; validos += 1; }
    }
    salida[i] = validos === n ? suma / n : NaN;
  }
  return salida;
}

function heikinAshi(velas) {
  const salida = [];
  let aperturaPrevia = NaN;
  let cierrePrevio = NaN;
  for (let i = 0; i < velas.length; i += 1) {
    const v = velas[i];
    const cierre = (v.abrir + v.alto + v.bajo + v.cierre) / 4;
    const apertura = i === 0
      ? (v.abrir + v.cierre) / 2
      : (aperturaPrevia + cierrePrevio) / 2;
    const alto = Math.max(v.alto, apertura, cierre);
    const bajo = Math.min(v.bajo, apertura, cierre);
    salida.push({ hora: v.hora, abrir: apertura, alto, bajo, cierre, volumen: v.volumen });
    aperturaPrevia = apertura;
    cierrePrevio = cierre;
  }
  return salida;
}

function macd(cierres, rapida = 12, lenta = 26, senal = 9) {
  const base = indBase();
  if (!base || !cierres.length) return { linea: [], senal: [], histograma: [] };
  const emaRapida = base.ema(cierres, rapida);
  const emaLenta = base.ema(cierres, lenta);
  const linea = cierres.map((_, i) => emaRapida[i] - emaLenta[i]);
  const senalSerie = base.ema(linea, senal);
  const histograma = linea.map((v, i) => v - senalSerie[i]);
  return { linea, senal: senalSerie, histograma };
}

function estocastico(velas, k = 14, suavizado = 3, d = 3) {
  const bruto = new Array(velas.length).fill(NaN);
  for (let i = k - 1; i < velas.length; i += 1) {
    let alto = -Infinity;
    let bajo = Infinity;
    for (let j = i - k + 1; j <= i; j += 1) {
      if (velas[j].alto > alto) alto = velas[j].alto;
      if (velas[j].bajo < bajo) bajo = velas[j].bajo;
    }
    const rango = alto - bajo;
    bruto[i] = rango > 0 ? ((velas[i].cierre - bajo) / rango) * 100 : 50;
  }
  const kSerie = smaSegura(bruto, suavizado);
  const dSerie = smaSegura(kSerie, d);
  return { k: kSerie, d: dSerie };
}

function vwap(velas, resetDiario = true) {
  const salida = [];
  let acumulado = 0;
  let volumen = 0;
  let dia = '';
  for (let i = 0; i < velas.length; i += 1) {
    const v = velas[i];
    const clave = resetDiario
      ? new Date(v.hora).toISOString().slice(0, 10)
      : 'sesion';
    if (clave !== dia) { dia = clave; acumulado = 0; volumen = 0; }
    const tipico = (v.alto + v.bajo + v.cierre) / 3;
    if (Number.isFinite(v.volumen) && v.volumen > 0) {
      acumulado += tipico * v.volumen;
      volumen += v.volumen;
    }
    salida.push(volumen > 0 ? acumulado / volumen : NaN);
  }
  return salida;
}

function esIntradia(marco) {
  const base = (typeof globalThis !== 'undefined' && globalThis.Panel) ? globalThis.Panel : null;
  const def = base ? base.MARCOS.find((m) => m.id === marco) : null;
  return def ? def.segundos < 86400 : true;
}

function series(velas, marco) {
  const base = indBase();
  const vacio = {
    sma20: [], ema50: [], ema200: [],
    bb: { media: [], inferior: [], superior: [], ancho: [] },
    vwap: [], rsi: [], atr: [],
    macd: { linea: [], senal: [], histograma: [] },
    estocastico: { k: [], d: [] },
    volumenMedia: [], heikin: []
  };
  if (!base || !velas || !velas.length) return vacio;
  const cierres = velas.map((v) => v.cierre);
  const volumenes = velas.map((v) => v.volumen);
  return {
    sma20: base.sma(cierres, 20),
    ema50: base.ema(cierres, 50),
    ema200: base.ema(cierres, 200),
    bb: base.bandas(cierres, 20, 2),
    vwap: vwap(velas, esIntradia(marco)),
    rsi: base.rsi(cierres, 14),
    atr: base.atr(velas, 14),
    macd: macd(cierres, 12, 26, 9),
    estocastico: estocastico(velas, 14, 3, 3),
    volumenMedia: base.sma(volumenes, 20),
    heikin: heikinAshi(velas)
  };
}

/* ------------------------------------------------------------ geometría */

const Geom = {
  ventana(total, visibles, desplazamiento) {
    const nTotal = Math.max(0, Math.round(total) || 0);
    if (!nTotal) return { inicio: 0, fin: 0, n: 0 };
    const n = Math.max(1, Math.min(Math.round(visibles) || 120, nTotal));
    const maxAtras = Math.max(0, nTotal - n);
    const atras = Math.max(0, Math.min(Math.round(desplazamiento) || 0, maxAtras));
    const fin = nTotal - atras;
    const inicio = Math.max(0, fin - n);
    return { inicio, fin, n: fin - inicio };
  },

  xDeIndice(i, izq, anchoUtil, n) {
    if (!(n > 0) || !(anchoUtil > 0)) return izq;
    return izq + ((i + 0.5) / n) * anchoUtil;
  },

  indiceDeX(x, izq, anchoUtil, n) {
    if (!(n > 0) || !(anchoUtil > 0)) return 0;
    return ((x - izq) / anchoUtil) * n - 0.5;
  },

  yDePrecio(precio, arr, altoUtil, maximo, minimo, log) {
    if (!Number.isFinite(precio)) return arr;
    if (log && maximo > 0 && minimo > 0) {
      const lMax = Math.log(maximo);
      const lMin = Math.log(minimo);
      const lP = Math.log(Math.max(precio, 1e-12));
      return arr + ((lMax - lP) / (lMax - lMin || 1)) * altoUtil;
    }
    return arr + ((maximo - precio) / (maximo - minimo || 1)) * altoUtil;
  },

  precioDeY(y, arr, altoUtil, maximo, minimo, log) {
    if (!(altoUtil > 0)) return minimo;
    const fraccion = (y - arr) / altoUtil;
    if (log && maximo > 0 && minimo > 0) {
      const lMax = Math.log(maximo);
      const lMin = Math.log(minimo);
      return Math.exp(lMax - fraccion * (lMax - lMin));
    }
    return maximo - fraccion * (maximo - minimo);
  },

  zoomVentana(total, visibles, desplazamiento, factor, anclaI, anclaRatio) {
    const actual = Geom.ventana(total, visibles, desplazamiento);
    if (!actual.n) return { visibles: 0, desplazamiento: 0 };
    const f = Number.isFinite(factor) && factor > 0 ? factor : 1;
    const minimo = Math.min(20, total);
    const n = Math.max(minimo, Math.min(total, Math.round(actual.n * f)));
    const ratio = acotarG(Number.isFinite(anclaRatio) ? anclaRatio : 0.5, 0, 1);
    const ancla = Number.isFinite(anclaI) ? anclaI : actual.inicio + ratio * actual.n;
    const inicio = acotarG(Math.round(ancla - ratio * n), 0, Math.max(0, total - n));
    return { visibles: n, desplazamiento: total - (inicio + n) };
  },

  moverVentana(total, visibles, desplazamiento, delta) {
    const actual = Geom.ventana(total, visibles, desplazamiento);
    if (!actual.n) return { visibles: 0, desplazamiento: 0 };
    const maxAtras = Math.max(0, total - actual.n);
    const atras = acotarG(Math.round((Math.round(desplazamiento) || 0) + (Number(delta) || 0)), 0, maxAtras);
    return { visibles: actual.n, desplazamiento: atras };
  },

  rangoPrecios(velas, seriesVista, opciones = {}) {
    const { inicio = 0, fin = velas.length, superpuestos = {}, dibujos = [], log = false } = opciones;
    let minimo = Infinity;
    let maximo = -Infinity;
    const suma = (v) => {
      if (!Number.isFinite(v)) return;
      if (v < minimo) minimo = v;
      if (v > maximo) maximo = v;
    };
    for (let i = inicio; i < fin && i < velas.length; i += 1) {
      const v = velas[i];
      suma(v.bajo);
      suma(v.alto);
    }
    if (seriesVista) {
      const tramo = (arr) => {
        if (!Array.isArray(arr)) return;
        for (let i = inicio; i < fin && i < arr.length; i += 1) suma(arr[i]);
      };
      if (superpuestos.sma20) tramo(seriesVista.sma20);
      if (superpuestos.ema50) tramo(seriesVista.ema50);
      if (superpuestos.ema200) tramo(seriesVista.ema200);
      if (superpuestos.bb && seriesVista.bb) {
        tramo(seriesVista.bb.inferior);
        tramo(seriesVista.bb.superior);
      }
      if (superpuestos.vwap) tramo(seriesVista.vwap);
    }
    for (const d of dibujos) {
      if (!d) continue;
      suma(d.p1);
      suma(d.p2);
      if (d.tipo === 'fib') {
        for (const nivel of fibNiveles(d.p1, d.p2)) suma(nivel.precio);
      }
    }
    if (!Number.isFinite(minimo) || !Number.isFinite(maximo)) return { minimo: 0, maximo: 1 };
    if (log && minimo <= 0) minimo = Math.max(maximo * 0.0001, 1e-9);
    const margen = (maximo - minimo) * 0.06 || maximo * 0.01 || 1;
    return { minimo: minimo - margen, maximo: maximo + margen };
  }
};

/* ------------------------------------------------------------ dibujos */

function nuevoId(prefijo, ahora) {
  return prefijo + '-' + (ahora || Date.now()).toString(36) + '-' +
    Math.floor(Math.random() * 1e6).toString(36);
}

function puntoDibujo(punto) {
  if (!punto || typeof punto !== 'object') return null;
  const t = Number(punto.t);
  const p = Number(punto.p);
  if (!Number.isFinite(t) || !Number.isFinite(p) || p <= 0) return null;
  return { t, p };
}

function crearDibujo(tipo, a, b, opciones = {}) {
  if (!TIPOS_DIBUJO.includes(tipo)) return null;
  const uno = puntoDibujo(a);
  const dos = puntoDibujo(b) || uno;
  if (!uno || !dos) return null;
  const id = typeof opciones.id === 'string' && opciones.id ? opciones.id : nuevoId('dib', opciones.ahora);
  return {
    id,
    tipo,
    color: typeof opciones.color === 'string' && /^#[0-9a-f]{6}$/i.test(opciones.color) ? opciones.color : COLOR_DIBUJO,
    t1: uno.t,
    p1: uno.p,
    t2: tipo === 'horizontal' ? uno.t : dos.t,
    p2: tipo === 'horizontal' ? uno.p : dos.p,
    nota: String(opciones.nota || '').slice(0, 80)
  };
}

function dibujoValido(d) {
  if (!d || typeof d !== 'object') return false;
  if (!TIPOS_DIBUJO.includes(d.tipo)) return false;
  if (!Number.isFinite(Number(d.t1)) || !Number.isFinite(Number(d.p1))) return false;
  if (!Number.isFinite(Number(d.t2)) || !Number.isFinite(Number(d.p2))) return false;
  return Number(d.p1) > 0 && Number(d.p2) > 0;
}

function sanitizarDibujos(lista, maximo = 200) {
  if (!Array.isArray(lista)) return [];
  const salida = [];
  const vistos = new Set();
  for (const d of lista) {
    if (salida.length >= maximo) break;
    if (!dibujoValido(d)) continue;
    const id = typeof d.id === 'string' && d.id ? d.id.slice(0, 64) : nuevoId('dib');
    if (vistos.has(id)) continue;
    vistos.add(id);
    salida.push({
      id,
      tipo: d.tipo,
      color: typeof d.color === 'string' && /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : COLOR_DIBUJO,
      t1: Number(d.t1), p1: Number(d.p1),
      t2: Number(d.t2), p2: Number(d.p2),
      nota: String(d.nota || '').slice(0, 80)
    });
  }
  return salida;
}

function sanitizarDibujosPorSimbolo(mapa, maximo = 40) {
  const salida = {};
  if (!mapa || typeof mapa !== 'object') return salida;
  let claves = 0;
  for (const clave of Object.keys(mapa)) {
    if (claves >= maximo) break;
    if (typeof clave !== 'string' || !clave || clave.length > 24) continue;
    salida[clave] = sanitizarDibujos(mapa[clave]);
    claves += 1;
  }
  return salida;
}

function fibNiveles(p1, p2) {
  const inicio = Number(p1);
  const fin = Number(p2);
  if (!Number.isFinite(inicio) || !Number.isFinite(fin)) return [];
  const diferencia = fin - inicio;
  return NIVELES_FIB.map((nivel) => ({ nivel, precio: inicio + diferencia * nivel }));
}

function distanciaPuntoSegmento(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const largo = dx * dx + dy * dy;
  if (largo === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / largo;
  t = acotarG(t, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function tiempoAIndice(velas, t) {
  if (!velas || !velas.length) return 0;
  if (t <= velas[0].hora) return 0;
  if (t >= velas[velas.length - 1].hora) return velas.length - 1;
  let bajo = 0;
  let alto = velas.length - 1;
  while (alto - bajo > 1) {
    const medio = (bajo + alto) >> 1;
    if (velas[medio].hora <= t) bajo = medio;
    else alto = medio;
  }
  const desde = velas[bajo].hora;
  const hasta = velas[alto].hora || desde + 1;
  return bajo + (t - desde) / (hasta - desde);
}

function indiceATiempo(velas, i) {
  if (!velas || !velas.length) return 0;
  const base = Math.floor(i);
  const fraccion = i - base;
  if (base < 0) return velas[0].hora;
  if (base >= velas.length - 1) return velas[velas.length - 1].hora;
  return velas[base].hora + (velas[base + 1].hora - velas[base].hora) * fraccion;
}

function impactoDibujo(d, punto, velas, opciones = {}) {
  if (!dibujoValido(d) || !punto) return false;
  const i = Number.isFinite(punto.i) ? punto.i : tiempoAIndice(velas, punto.t);
  const p = Number(punto.p);
  if (!Number.isFinite(i) || !Number.isFinite(p)) return false;
  const i1 = tiempoAIndice(velas, d.t1);
  const i2 = tiempoAIndice(velas, d.t2);
  const rango = Number.isFinite(opciones.rango) && opciones.rango > 0 ? opciones.rango : Math.max(d.p1, d.p2) * 0.05;
  const tolP = Number.isFinite(opciones.toleranciaPrecio) ? opciones.toleranciaPrecio : Math.max(rango * 0.006, 1e-9);
  const tolI = Number.isFinite(opciones.toleranciaIndice) ? opciones.toleranciaIndice : 2.5;
  if (d.tipo === 'horizontal') return Math.abs(p - d.p1) <= tolP;
  const desde = Math.min(i1, i2) - tolI;
  const hasta = Math.max(i1, i2) + tolI;
  if (i < desde || i > hasta) return false;
  if (d.tipo === 'tendencia') {
    const pendiente = (d.p2 - d.p1) / ((i2 - i1) || 1);
    const esperado = d.p1 + pendiente * (i - i1);
    return Math.abs(p - esperado) <= tolP;
  }
  if (d.tipo === 'rectangulo') {
    const pMin = Math.min(d.p1, d.p2) - tolP;
    const pMax = Math.max(d.p1, d.p2) + tolP;
    return p >= pMin && p <= pMax;
  }
  if (d.tipo === 'fib') {
    for (const nivel of fibNiveles(d.p1, d.p2)) {
      if (Math.abs(p - nivel.precio) <= tolP) return true;
    }
  }
  return false;
}

function moverDibujo(d, deltaTiempo, deltaPrecio) {
  if (!dibujoValido(d)) return null;
  const dt = Number(deltaTiempo) || 0;
  const dp = Number(deltaPrecio) || 0;
  const p1 = Math.max(1e-12, d.p1 + dp);
  const p2 = Math.max(1e-12, d.p2 + dp);
  return {
    ...d,
    t1: d.t1 + dt,
    t2: d.t2 + dt,
    p1,
    p2: d.tipo === 'horizontal' ? p1 : p2
  };
}

/* ------------------------------------------------------------ alertas */

const TIPOS_ALERTA = ['precio', 'rsi'];
const CONDICIONES_ALERTA = ['arriba', 'abajo'];

function crearAlerta(datos = {}, opciones = {}) {
  const tipo = TIPOS_ALERTA.includes(datos.tipo) ? datos.tipo : 'precio';
  const condicion = CONDICIONES_ALERTA.includes(datos.condicion) ? datos.condicion : 'arriba';
  const valor = Number(datos.valor);
  if (!Number.isFinite(valor) || valor <= 0) return null;
  if (tipo === 'rsi' && valor > 100) return null;
  const simbolo = typeof datos.simbolo === 'string' && datos.simbolo ? datos.simbolo.slice(0, 24) : '';
  if (!simbolo) return null;
  return {
    id: nuevoId('alerta', opciones.ahora),
    simbolo,
    tipo,
    condicion,
    valor,
    nota: String(datos.nota || '').slice(0, 80),
    creada: Number(opciones.ahora) || Date.now(),
    disparada: false,
    disparadaEn: null,
    valorAlDisparar: null
  };
}

function evaluarAlerta(alerta, contexto = {}) {
  if (!alerta || alerta.disparada) return { alerta, disparada: false };
  const ahora = alerta.tipo === 'precio' ? Number(contexto.precio) : Number(contexto.rsi);
  const antes = alerta.tipo === 'precio' ? Number(contexto.precioPrevio) : Number(contexto.rsiPrevio);
  if (!Number.isFinite(ahora) || !Number.isFinite(antes)) return { alerta, disparada: false };
  const cruza = alerta.condicion === 'arriba'
    ? antes < alerta.valor && ahora >= alerta.valor
    : antes > alerta.valor && ahora <= alerta.valor;
  if (!cruza) return { alerta, disparada: false };
  const nueva = {
    ...alerta,
    disparada: true,
    disparadaEn: Number(contexto.ahora) || Date.now(),
    valorAlDisparar: ahora
  };
  return { alerta: nueva, disparada: true };
}

function revisarAlertas(lista, contexto = {}) {
  const siguientes = [];
  const disparadas = [];
  const ahora = Number(contexto.ahora) || Date.now();
  for (const alerta of Array.isArray(lista) ? lista : []) {
    const propio = {
      precio: contexto.precio,
      precioPrevio: contexto.precioPrevio,
      rsi: contexto.rsi,
      rsiPrevio: contexto.rsiPrevio,
      ahora
    };
    const resultado = evaluarAlerta(alerta, propio);
    siguientes.push(resultado.alerta);
    if (resultado.disparada) disparadas.push(resultado.alerta);
  }
  return { alertas: siguientes, disparadas };
}

function sanitizarAlertas(lista, maximo = 60) {
  if (!Array.isArray(lista)) return [];
  const salida = [];
  const vistos = new Set();
  for (const a of lista) {
    if (salida.length >= maximo) break;
    if (!a || typeof a !== 'object') continue;
    if (!TIPOS_ALERTA.includes(a.tipo)) continue;
    if (!CONDICIONES_ALERTA.includes(a.condicion)) continue;
    const valor = Number(a.valor);
    if (!Number.isFinite(valor) || valor <= 0) continue;
    if (a.tipo === 'rsi' && valor > 100) continue;
    const simbolo = typeof a.simbolo === 'string' ? a.simbolo.slice(0, 24) : '';
    if (!simbolo) continue;
    const id = typeof a.id === 'string' && a.id ? a.id.slice(0, 64) : nuevoId('alerta');
    if (vistos.has(id)) continue;
    vistos.add(id);
    salida.push({
      id,
      simbolo,
      tipo: a.tipo,
      condicion: a.condicion,
      valor,
      nota: String(a.nota || '').slice(0, 80),
      creada: Number(a.creada) || Date.now(),
      disparada: Boolean(a.disparada),
      disparadaEn: a.disparadaEn === null || a.disparadaEn === undefined || a.disparadaEn === ''
        ? null
        : (Number.isFinite(Number(a.disparadaEn)) ? Number(a.disparadaEn) : null),
      valorAlDisparar: a.valorAlDisparar === null || a.valorAlDisparar === undefined || a.valorAlDisparar === ''
        ? null
        : (Number.isFinite(Number(a.valorAlDisparar)) ? Number(a.valorAlDisparar) : null)
    });
  }
  return salida;
}

/* ------------------------------------------------------------ sesión y configuración */

function segundosParaCierre(hora, marco, ahora) {
  const base = (typeof globalThis !== 'undefined' && globalThis.Panel) ? globalThis.Panel : null;
  const def = base ? base.MARCOS.find((m) => m.id === marco) : null;
  if (!def || !Number.isFinite(Number(hora))) return null;
  const fin = Number(hora) + def.segundos * 1000;
  return Math.max(0, Math.ceil((fin - (Number(ahora) || Date.now())) / 1000));
}

function formatearCuenta(segundos) {
  if (!Number.isFinite(segundos) || segundos < 0) return '—';
  const total = Math.floor(segundos);
  const horas = Math.floor(total / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const seg = total % 60;
  const dos = (n) => String(n).padStart(2, '0');
  if (horas > 0) return horas + ' h ' + dos(minutos) + ' min';
  if (minutos > 0) return minutos + ' min ' + dos(seg) + ' s';
  return seg + ' s';
}

function segundosParaCierreActual(marco, ahora) {
  const base = (typeof globalThis !== 'undefined' && globalThis.Panel) ? globalThis.Panel : null;
  const def = base ? base.MARCOS.find((m) => m.id === marco) : null;
  if (!def) return null;
  const paso = def.segundos * 1000;
  const t = Number(ahora) || Date.now();
  const inicio = Math.floor(t / paso) * paso;
  return Math.max(0, Math.ceil((inicio + paso - t) / 1000));
}

function nombreCaptura(simbolo, marco, tipo, fecha) {
  const limpiar = (t) => String(t || '').replace(/[^0-9a-z]+/gi, '').slice(0, 24) || 'grafico';
  const d = new Date(fecha || Date.now());
  const dos = (n) => String(n).padStart(2, '0');
  const sello = d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
  return 'predictor-' + limpiar(simbolo) + '-' + limpiar(marco) + '-' + limpiar(tipo) + '-' + sello + '.png';
}

function normalizarSuperpuestos(valor) {
  const salida = {};
  for (const s of SUPERPUESTOS) salida[s.id] = Boolean(valor && valor[s.id]);
  return salida;
}

function normalizarConfig(datos = {}) {
  return {
    tipo: TIPOS_GRAFICO.some((t) => t.id === datos.tipo) ? datos.tipo : 'velas',
    log: Boolean(datos.log),
    superpuestos: normalizarSuperpuestos(datos.superpuestos || { sma20: true, bb: true }),
    oscilador: OSCILADORES.some((o) => o.id === datos.oscilador) ? datos.oscilador : 'volumen',
    visibles: acotarG(Math.round(Number(datos.visibles)) || 120, 20, 500),
    dibujos: sanitizarDibujosPorSimbolo(datos.dibujos),
    herramienta: HERRAMIENTAS.some((h) => h.id === datos.herramienta) ? datos.herramienta : 'ninguna'
  };
}

/* ------------------------------------------------------------ exportación */

const Grafico = {
  TIPOS: TIPOS_GRAFICO,
  SUPERPUESTOS,
  OSCILADORES,
  HERRAMIENTAS,
  TIPOS_DIBUJO,
  NIVELES_FIB,
  CONDICIONES_ALERTA,
  TIPOS_ALERTA,
  PLANTILLAS,
  COLOR_DIBUJO,
  COLOR_SELECCION,
  Indicadores: { macd, estocastico, vwap, heikinAshi, smaSegura, series, esIntradia },
  Geom,
  Dibujos: {
    crear: crearDibujo,
    valido: dibujoValido,
    sanitizar: sanitizarDibujos,
    porSimbolo: sanitizarDibujosPorSimbolo,
    fib: fibNiveles,
    impacto: impactoDibujo,
    mover: moverDibujo,
    tiempoAIndice,
    indiceATiempo,
    distanciaPuntoSegmento
  },
  Alertas: {
    crear: crearAlerta,
    evaluar: evaluarAlerta,
    revisar: revisarAlertas,
    sanitizar: sanitizarAlertas
  },
  segundosParaCierre,
  segundosParaCierreActual,
  formatearCuenta,
  nombreCaptura,
  normalizarSuperpuestos,
  normalizarConfig,
  acotar: acotarG
};

if (typeof globalThis !== 'undefined') globalThis.Grafico = Grafico;
