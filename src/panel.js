/* ============================================================
   Predictor Cripto — núcleo de cálculo (sin DOM).
   Indicadores, estrategias, niveles, formato, almacén, datos y
   motor de análisis. Todo puro y verificable desde Node.
   ============================================================ */
'use strict';

const VERSION_ESTADO = 2;

const PARES = [
  'BTC/USDT', 'ETH/USDT', 'BNB/USDT', 'SOL/USDT', 'XRP/USDT',
  'ADA/USDT', 'AVAX/USDT', 'DOGE/USDT', 'TRX/USDT', 'DOT/USDT',
  'LINK/USDT', 'POL/USDT', 'SHIB/USDT', 'LTC/USDT', 'BCH/USDT',
  'ICP/USDT', 'NEAR/USDT', 'UNI/USDT', 'XLM/USDT', 'ATOM/USDT'
];

const MARCOS = [
  { id: '1m', nombre: '1m', segundos: 60, limite: 500 },
  { id: '5m', nombre: '5m', segundos: 300, limite: 500 },
  { id: '15m', nombre: '15m', segundos: 900, limite: 500 },
  { id: '30m', nombre: '30m', segundos: 1800, limite: 500 },
  { id: '1h', nombre: '1h', segundos: 3600, limite: 500 },
  { id: '2h', nombre: '2h', segundos: 7200, limite: 500 },
  { id: '4h', nombre: '4h', segundos: 14400, limite: 500 },
  { id: '6h', nombre: '6h', segundos: 21600, limite: 500 },
  { id: '12h', nombre: '12h', segundos: 43200, limite: 500 },
  { id: '1d', nombre: '1d', segundos: 86400, limite: 500 },
  { id: '1w', nombre: '1w', segundos: 604800, limite: 500 },
  { id: '1M', nombre: '1M', segundos: 2592000, limite: 500 }
];

const COTIZACIONES = ['USDT', 'USDC', 'FDUSD', 'BTC', 'ETH', 'BNB', 'EUR', 'TRY', 'BRL'];

const ESTRATEGIAS = [
  { id: 'bb', nombre: 'Bandas de Bollinger + RSI', nota: 'rebote' },
  { id: 'ema', nombre: 'Cruce de EMA', nota: 'tendencia' },
  { id: 'momento', nombre: 'Momentum (3 velas)', nota: 'impulso' },
  { id: 'bbrsi', nombre: 'BB + RSI doble filtro', nota: 'reversión' }
];

const CALENDARIO = [
  {
    hora: '10:00',
    titulo: 'Decisión de tipos de la Reserva Federal',
    impacto: 'alto',
    texto: 'Un recorte inesperado debilita el dólar y suele empujar a los activos de riesgo. Si el tipo se mantiene, es habitual ver recogida de beneficios a corto plazo.'
  },
  {
    hora: '14:30',
    titulo: 'Nóminas no agrícolas (NFP)',
    impacto: 'medio',
    texto: 'Un mercado laboral fuerte da margen para tipos altos (presión bajista). Un dato débil alimenta la expectativa de liquidez (presión alcista).'
  }
];

/* ------------------------------------------------------------ indicadores */

function sma(datos, n) {
  const salida = [];
  for (let i = 0; i < datos.length; i += 1) {
    if (i < n - 1) { salida.push(NaN); continue; }
    let suma = 0;
    for (let j = 0; j < n; j += 1) suma += datos[i - j];
    salida.push(suma / n);
  }
  return salida;
}

function ema(datos, n) {
  const salida = [];
  if (!datos.length) return salida;
  const k = 2 / (n + 1);
  let previo = datos[0];
  salida.push(previo);
  for (let i = 1; i < datos.length; i += 1) {
    previo = datos[i] * k + previo * (1 - k);
    salida.push(previo);
  }
  return salida;
}

function desvio(datos, n) {
  const salida = [];
  for (let i = 0; i < datos.length; i += 1) {
    if (i < n - 1) { salida.push(NaN); continue; }
    let suma = 0;
    for (let j = 0; j < n; j += 1) suma += datos[i - j];
    const media = suma / n;
    let varianza = 0;
    for (let j = 0; j < n; j += 1) {
      const d = datos[i - j] - media;
      varianza += d * d;
    }
    salida.push(Math.sqrt(varianza / n));
  }
  return salida;
}

function bandas(datos, n = 20, k = 2) {
  const media = sma(datos, n);
  const sigma = desvio(datos, n);
  const inferior = [];
  const superior = [];
  const ancho = [];
  for (let i = 0; i < datos.length; i += 1) {
    if (Number.isNaN(media[i]) || Number.isNaN(sigma[i])) {
      inferior.push(NaN); superior.push(NaN); ancho.push(NaN);
      continue;
    }
    inferior.push(media[i] - k * sigma[i]);
    superior.push(media[i] + k * sigma[i]);
    ancho.push(2 * k * sigma[i]);
  }
  return { media, sigma, inferior, superior, ancho };
}

function rsi(datos, n = 14) {
  const salida = new Array(datos.length).fill(NaN);
  if (datos.length <= n) return salida;

  let ganancia = 0;
  let perdida = 0;
  for (let i = 1; i <= n; i += 1) {
    const d = datos[i] - datos[i - 1];
    if (d > 0) ganancia += d;
    else perdida -= d;
  }
  let mediaGanancia = ganancia / n;
  let mediaPerdida = perdida / n;

  const valor = () => {
    if (mediaPerdida === 0) return 100;
    const rs = mediaGanancia / mediaPerdida;
    return 100 - 100 / (1 + rs);
  };

  salida[n] = valor();
  for (let i = n + 1; i < datos.length; i += 1) {
    const d = datos[i] - datos[i - 1];
    const g = d > 0 ? d : 0;
    const p = d < 0 ? -d : 0;
    mediaGanancia = (mediaGanancia * (n - 1) + g) / n;
    mediaPerdida = (mediaPerdida * (n - 1) + p) / n;
    salida[i] = valor();
  }
  return salida;
}

function atr(velas, n = 14) {
  if (!velas.length) return [];
  const rangos = velas.map((v, i) => {
    if (i === 0) return v.alto - v.bajo;
    const anterior = velas[i - 1].cierre;
    return Math.max(v.alto - v.bajo, Math.abs(v.alto - anterior), Math.abs(v.bajo - anterior));
  });
  return sma(rangos, n);
}

function macd(datos, rapida = 12, lenta = 26, senal = 9) {
  const f = ema(datos, rapida);
  const s = ema(datos, lenta);
  const linea = datos.map((_, i) => (Number.isFinite(f[i]) && Number.isFinite(s[i]) ? f[i] - s[i] : NaN));
  const primera = linea.findIndex((v) => Number.isFinite(v));
  const sig = new Array(datos.length).fill(NaN);
  if (primera >= 0) {
    const parcial = ema(linea.slice(primera), senal);
    for (let i = 0; i < parcial.length; i += 1) {
      if (Number.isFinite(parcial[i])) sig[primera + i] = parcial[i];
    }
  }
  const histograma = linea.map((v, i) => (Number.isFinite(v) && Number.isFinite(sig[i]) ? v - sig[i] : NaN));
  return { linea, senal: sig, histograma };
}

/* ------------------------------------------------------------ estrategias */

const sinSenal = () => ({ accion: 'NONE', motivo: '' });

function estrategiaBandas(velas, p) {
  const cierres = velas.map((v) => v.cierre);
  const bb = bandas(cierres, p.bbLen, p.bbDesv);
  const fuerza = rsi(cierres, p.rsiLen);
  const senales = velas.map(sinSenal);

  for (let i = Math.max(p.bbLen, p.rsiLen) + 1; i < velas.length; i += 1) {
    const r = fuerza[i];
    const neutro = !Number.isNaN(r) && r < p.rsiTecho && r > p.rsiPiso;
    if (neutro && velas[i - 1].bajo < bb.inferior[i - 1] && velas[i].bajo > bb.inferior[i]) {
      senales[i] = { accion: 'LONG', motivo: 'El precio rebotó en la banda inferior con el RSI en zona neutra.' };
      continue;
    }
    if (p.espejo && neutro && velas[i - 1].alto > bb.superior[i - 1] && velas[i].alto < bb.superior[i]) {
      senales[i] = { accion: 'SHORT', motivo: 'El precio fue rechazado en la banda superior con el RSI en zona neutra.' };
    }
  }
  return { senales, metricas: { inferior: bb.inferior, media: bb.media, superior: bb.superior, rsi: fuerza } };
}

function estrategiaCruceEMA(velas, p) {
  const cierres = velas.map((v) => v.cierre);
  const rapida = ema(cierres, p.emaRapida);
  const lenta = ema(cierres, p.emaLenta);
  const senales = velas.map(sinSenal);

  for (let i = Math.max(p.emaRapida, p.emaLenta) + 1; i < velas.length; i += 1) {
    if (
      velas[i - 1].bajo < lenta[i - 1] && velas[i].bajo > lenta[i] &&
      velas[i].bajo > rapida[i] && rapida[i] > lenta[i]
    ) {
      senales[i] = { accion: 'LONG', motivo: 'EMA rápida sobre la lenta y el precio rebotó en la EMA lenta.' };
      continue;
    }
    if (
      p.espejo &&
      velas[i - 1].alto > lenta[i - 1] && velas[i].alto < lenta[i] &&
      velas[i].alto < rapida[i] && rapida[i] < lenta[i]
    ) {
      senales[i] = { accion: 'SHORT', motivo: 'EMA rápida bajo la lenta y el precio chocó con la EMA lenta desde abajo.' };
    }
  }
  return { senales, metricas: { rapida, lenta } };
}

function estrategiaMomento(velas, p) {
  const cierres = velas.map((v) => v.cierre);
  const senales = velas.map(sinSenal);
  const n = Math.max(2, p.momento);

  for (let i = n; i < velas.length; i += 1) {
    let sube = true;
    let baja = true;
    for (let j = i - n + 1; j <= i; j += 1) {
      if (cierres[j] <= cierres[j - 1]) sube = false;
      if (cierres[j] >= cierres[j - 1]) baja = false;
    }
    if (sube) senales[i] = { accion: 'LONG', motivo: 'El precio subió en ' + n + ' cierres consecutivos.' };
    else if (baja) senales[i] = { accion: 'SHORT', motivo: 'El precio bajó en ' + n + ' cierres consecutivos.' };
  }
  return { senales, metricas: {} };
}

function estrategiaBBRSI(velas, p) {
  const cierres = velas.map((v) => v.cierre);
  const aberturas = velas.map((v) => v.abrir);
  const bb = bandas(cierres, p.bbrsiBB, 2);
  const fuerza = rsi(cierres, p.bbrsiLen);
  const senales = velas.map(sinSenal);
  const sobreventa = (i) =>
    fuerza[i] < p.bbrsiPiso || fuerza[i - 1] < p.bbrsiPiso || fuerza[i - 2] < p.bbrsiPiso;

  for (let i = Math.max(p.bbrsiBB, 3) + 1; i < velas.length; i += 1) {
    if (
      fuerza[i] / fuerza[i - 1] > 1.2 &&
      sobreventa(i - 1) &&
      aberturas[i] < bb.inferior[i] && cierres[i] > bb.inferior[i] &&
      aberturas[i - 1] < bb.inferior[i - 1] && cierres[i - 1] < bb.inferior[i - 1]
    ) {
      senales[i] = { accion: 'LONG', motivo: 'El RSI saltó más de 20 % desde sobreventa y el precio recuperó la banda inferior.' };
      continue;
    }
    if (
      fuerza[i - 1] / fuerza[i - 2] > 1.2 &&
      sobreventa(i - 2) &&
      cierres[i - 3] < bb.inferior[i - 3] && cierres[i - 2] < bb.inferior[i - 2] &&
      cierres[i - 1] > bb.inferior[i - 1] && cierres[i] > bb.inferior[i]
    ) {
      senales[i] = { accion: 'LONG', motivo: 'El RSI confirmó el giro y el precio se sostuvo sobre la banda inferior.' };
      continue;
    }
    if (p.espejo && fuerza[i - 1] / fuerza[i - 2] < 0.8 && fuerza[i - 2] > p.bbrsiTecho) {
      if (cierres[i - 1] < bb.superior[i - 1] && cierres[i] < bb.superior[i]) {
        senales[i] = { accion: 'SHORT', motivo: 'El RSI cayó más de 20 % desde sobrecompra y el precio perdió la banda superior.' };
      }
    }
  }
  return { senales, metricas: { inferior: bb.inferior, media: bb.media, superior: bb.superior, rsi: fuerza } };
}

function calcularSenales(id, velas, p) {
  if (!velas || !velas.length) return { senales: [], metricas: {} };
  if (id === 'ema') return estrategiaCruceEMA(velas, p);
  if (id === 'momento') return estrategiaMomento(velas, p);
  if (id === 'bbrsi') return estrategiaBBRSI(velas, p);
  return estrategiaBandas(velas, p);
}

function filtrarSenales(velas, senales, tpPct, slPct) {
  const lista = [];
  for (let i = 0; i < senales.length; i += 1) {
    const s = senales[i];
    if (!s || s.accion === 'NONE') continue;
    const niveles = calcularNiveles(velas[i].cierre, s.accion, tpPct, slPct);
    lista.push({
      indice: i,
      hora: horaCorta(velas[i].hora),
      precio: velas[i].cierre,
      accion: s.accion,
      motivo: s.motivo,
      tp: niveles.tp,
      sl: niveles.sl
    });
  }
  return lista.reverse();
}

/* ------------------------------------------------------------ niveles */

function acotar(n, minimo, maximo) {
  return Math.min(maximo, Math.max(minimo, n));
}

function calcularNiveles(precio, accion, tpPct, slPct) {
  const largo = accion === 'LONG';
  const tp = largo ? precio * (1 + tpPct / 100) : precio * (1 - tpPct / 100);
  const sl = largo ? precio * (1 - slPct / 100) : precio * (1 + slPct / 100);
  return { tp, sl };
}

function soporteResistencia(velas, ventana = 50) {
  if (!velas.length) return { soporte: null, resistencia: null };
  const tramo = velas.slice(-ventana);
  return {
    soporte: Math.min(...tramo.map((v) => v.bajo)),
    resistencia: Math.max(...tramo.map((v) => v.alto))
  };
}

/* ------------------------------------------------------------ formato */

const FORMATO_NUMERO = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const FORMATO_ENTERO = new Intl.NumberFormat('es-VE', { maximumFractionDigits: 0 });

function numero(n, decimales) {
  if (!Number.isFinite(n)) return '—';
  if (decimales === 0) return FORMATO_ENTERO.format(n);
  if (typeof decimales === 'number') {
    return new Intl.NumberFormat('es-VE', { minimumFractionDigits: decimales, maximumFractionDigits: decimales }).format(n);
  }
  return FORMATO_NUMERO.format(n);
}

function precio(n) {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1) return numero(n, 2);
  if (Math.abs(n) >= 0.01) return numero(n, 4);
  if (Math.abs(n) >= 0.001) return numero(n, 6);
  return numero(n, 8);
}

function porcentaje(n, conSigno = true) {
  if (!Number.isFinite(n)) return '—';
  const signo = conSigno && n > 0 ? '+' : '';
  return signo + numero(n, 2) + ' %';
}

function horaCorta(ts) {
  const d = new Date(ts);
  const dos = (x) => String(x).padStart(2, '0');
  return dos(d.getDate()) + '/' + dos(d.getMonth() + 1) + ' ' + dos(d.getHours()) + ':' + dos(d.getMinutes());
}

function fechaLarga(ts) {
  const d = new Date(ts);
  const dos = (x) => String(x).padStart(2, '0');
  return dos(d.getDate()) + '/' + dos(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + dos(d.getHours()) + ':' + dos(d.getMinutes());
}

function identidad(textoBase) {
  let h = 2166136261;
  for (let i = 0; i < textoBase.length; i += 1) {
    h ^= textoBase.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

/* ------------------------------------------------------------ almacén */

const Almacen = {
  clave: 'predictor.cripto.v1',
  memoria: null,
  disponible() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return false;
      localStorage.setItem('__prueba__', '1');
      localStorage.removeItem('__prueba__');
      return true;
    } catch (e) {
      return false;
    }
  },
  leer() {
    if (typeof localStorage === 'undefined' || !localStorage) return this.memoria;
    try {
      const crudo = localStorage.getItem(this.clave);
      if (!crudo) return this.memoria;
      const datos = JSON.parse(crudo);
      return datos && typeof datos === 'object' ? datos : null;
    } catch (e) {
      return this.memoria;
    }
  },
  guardar(datos) {
    this.memoria = datos;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        localStorage.setItem(this.clave, JSON.stringify(datos));
        return true;
      }
    } catch (e) {
      return false;
    }
    return false;
  },
  borrar() {
    this.memoria = null;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) localStorage.removeItem(this.clave);
    } catch (e) { /* sin almacén */ }
  }
};

/* ------------------------------------------------------------ datos */

const FUENTES = ['https://api.binance.com', 'https://data-api.binance.vision'];
const URL_WS = 'wss://stream.binance.com:9443/stream?streams=';
const URL_MIEDO = 'https://api.alternative.me/fng/?limit=1';

function parBinance(simbolo) { return String(simbolo).replace('/', '').toUpperCase(); }

function normalizarPar(texto) {
  if (typeof texto !== 'string') return null;
  let t = texto.trim().toUpperCase().replace(/\s+/g, '').replace(/[._-]/g, '/');
  if (!t) return null;
  // Acepta el prefijo de exchange de enlaces públicos: KUCOIN:SOLUSDT, BINANCE:BTCUSDT…
  t = t.replace(/^[A-Z0-9]{2,12}:/, '');
  let base = '';
  let cotizacion = '';
  if (t.includes('/')) {
    const partes = t.split('/').filter(Boolean);
    if (partes.length !== 2) return null;
    base = partes[0];
    cotizacion = partes[1];
  } else {
    const encontrada = COTIZACIONES.find((c) => t.endsWith(c) && t.length > c.length);
    if (encontrada) {
      base = t.slice(0, -encontrada.length);
      cotizacion = encontrada;
    } else {
      if (!/^[A-Z0-9]{5,15}$/.test(t)) return null;
      base = t.slice(0, -4);
      cotizacion = t.slice(-4);
    }
  }
  if (!/^[A-Z0-9]{2,12}$/.test(base)) return null;
  if (!COTIZACIONES.includes(cotizacion)) return null;
  if (base === cotizacion) return null;
  return base + '/' + cotizacion;
}

function urlVelas(fuente, simbolo, marco, limite) {
  return fuente + '/api/v3/klines?symbol=' + parBinance(simbolo) + '&interval=' + marco + '&limit=' + limite;
}

function urlCinta(pares) {
  return URL_WS + pares.map((p) => parBinance(p).toLowerCase() + '@ticker').join('/');
}

function urlTickers(pares) {
  return 'https://api.binance.com/api/v3/ticker/24hr?symbols=' + encodeURIComponent(JSON.stringify(pares.map(parBinance)));
}

function normalizarVelas(crudas) {
  return crudas.map((f) => ({
    hora: Number(f[0]),
    abrir: Number(f[1]),
    alto: Number(f[2]),
    bajo: Number(f[3]),
    cierre: Number(f[4]),
    volumen: Number(f[5])
  }));
}

async function pedirVelas(simbolo, marco, limite, opciones = {}) {
  const timeout = opciones.timeout || 9000;
  const control = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const temporizador = control ? setTimeout(() => control.abort(), timeout) : null;
  let ultimoError = 'Sin conexión';
  try {
    for (const fuente of FUENTES) {
      try {
        const respuesta = await fetch(urlVelas(fuente, simbolo, marco, limite), control ? { signal: control.signal } : undefined);
        if (!respuesta.ok) { ultimoError = 'HTTP ' + respuesta.status + ' en ' + fuente; continue; }
        const datos = await respuesta.json();
        if (!Array.isArray(datos) || !datos.length) { ultimoError = 'Respuesta vacía de ' + fuente; continue; }
        return { velas: normalizarVelas(datos), fuente, error: null };
      } catch (e) {
        ultimoError = e && e.message ? e.message : String(e);
      }
    }
    return { velas: [], fuente: null, error: ultimoError };
  } finally {
    if (temporizador) clearTimeout(temporizador);
  }
}

function generador(seed) {
  let x = seed || 1;
  return () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >> 17;
    x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };
}

function velasDemo(simbolo, marco, limite = 500, ahora = Date.now()) {
  const paso = (MARCOS.find((m) => m.id === marco) || MARCOS[2]).segundos * 1000;
  const azar = generador(identidad(simbolo + marco) + 7);
  const base = 100 + (identidad(simbolo) % 4000) / 10;
  const fin = Math.floor(ahora / paso) * paso;
  const velas = [];
  let cierre = base;
  for (let i = 0; i < limite; i += 1) {
    const tendencia = Math.sin(i / 37) * 0.0012 + (azar() - 0.5) * 0.016;
    const abrir = cierre;
    cierre = Math.max(0.000001, abrir * (1 + tendencia));
    const alto = Math.max(abrir, cierre) * (1 + azar() * 0.006);
    const bajo = Math.min(abrir, cierre) * (1 - azar() * 0.006);
    velas.push({
      hora: fin - (limite - 1 - i) * paso,
      abrir, alto, bajo, cierre,
      volumen: 40 + azar() * 220
    });
  }
  return velas;
}

/* ------------------------------------------------------------ motor */

function tendencia(velas, rapida = 20, lenta = 50) {
  if (!velas || velas.length < lenta + 2) return { direccion: 'lateral', fuerza: 0, pendiente: 0 };
  const cierres = velas.map((v) => v.cierre);
  const r = ema(cierres, rapida);
  const l = ema(cierres, lenta);
  const ultimo = cierres.length - 1;
  const separacion = (r[ultimo] - l[ultimo]) / l[ultimo];
  const pendiente = (r[ultimo] - r[ultimo - 10]) / r[ultimo - 10];
  const fuerza = acotar(Math.abs(separacion) * 120 + Math.abs(pendiente) * 40, 0, 1);
  let direccion = 'lateral';
  if (separacion > 0.0015 && pendiente >= 0) direccion = 'alza';
  else if (separacion < -0.0015 && pendiente <= 0) direccion = 'baja';
  return { direccion, fuerza: Number(fuerza.toFixed(3)), pendiente: Number(pendiente.toFixed(5)) };
}

function motivosDe(ctx) {
  const lista = [];
  const { velas, senal, indicadores, tendencias, miedo, volumenRelativo } = ctx;

  if (senal && senal.accion !== 'NONE') {
    lista.push({ clave: 'Señal', valor: senal.accion === 'LONG' ? 'compra' : 'venta', texto: senal.motivo });
  } else {
    lista.push({ clave: 'Señal', valor: 'sin disparo', texto: 'Ninguna regla de la estrategia se cumple en la última vela.' });
  }

  if (tendencias && tendencias.hora) {
    lista.push({ clave: '1 h', valor: tendencias.hora.direccion, texto: 'Tendencia de una hora: ' + tendencias.hora.direccion + ' (fuerza ' + Math.round(tendencias.hora.fuerza * 100) + ' %).' });
  }
  if (tendencias && tendencias.cuatro) {
    lista.push({ clave: '4 h', valor: tendencias.cuatro.direccion, texto: 'Tendencia de cuatro horas: ' + tendencias.cuatro.direccion + ' (fuerza ' + Math.round(tendencias.cuatro.fuerza * 100) + ' %).' });
  }

  if (indicadores && Number.isFinite(indicadores.rsi)) {
    const r = indicadores.rsi;
    let zona = 'neutra';
    if (r >= 70) zona = 'sobrecompra';
    else if (r <= 30) zona = 'sobreventa';
    lista.push({ clave: 'RSI', valor: r.toFixed(1), texto: 'En zona ' + zona + '.' });
  }

  if (indicadores && Number.isFinite(indicadores.posicionBB)) {
    const p = indicadores.posicionBB;
    let texto = 'Precio en la parte media de las bandas.';
    if (p > 0.85) texto = 'Precio pegado a la banda superior (extensión al alza).';
    else if (p < 0.15) texto = 'Precio pegado a la banda inferior (extensión a la baja).';
    lista.push({ clave: 'Bandas', valor: Math.round(p * 100) + ' %', texto });
  }

  if (Number.isFinite(volumenRelativo)) {
    lista.push({
      clave: 'Volumen',
      valor: volumenRelativo.toFixed(2) + '×',
      texto: volumenRelativo > 1.4 ? 'Volumen por encima de su media: el movimiento tiene participación.'
        : volumenRelativo < 0.6 ? 'Volumen flojo: el movimiento tiene poca participación.' : 'Volumen en línea con su media.'
    });
  }

  if (Number.isFinite(miedo)) {
    let lectura = 'Sentimiento neutro.';
    if (miedo >= 75) lectura = 'Codicia extrema: el mercado está cargado y es frágil.';
    else if (miedo >= 55) lectura = 'Codicia: hay apetito de riesgo.';
    else if (miedo <= 25) lectura = 'Miedo extremo: suele aparecer soporte por capitulación.';
    else if (miedo <= 45) lectura = 'Miedo: la demanda está contenida.';
    lista.push({ clave: 'Miedo/Greed', valor: String(Math.round(miedo)), texto: lectura });
  }

  if (Number.isFinite(indicadores && indicadores.atrPct)) {
    lista.push({ clave: 'Volatilidad', valor: indicadores.atrPct.toFixed(2) + ' %', texto: 'Rango medio (ATR) de las últimas velas como porcentaje del precio.' });
  }

  return lista;
}

function puntuar(ctx) {
  let puntos = 0;
  const { velas, senal, indicadores, tendencias, miedo, volumenRelativo } = ctx;

  if (senal && senal.accion === 'LONG') puntos += 34;
  if (senal && senal.accion === 'SHORT') puntos -= 34;

  if (tendencias && tendencias.hora) {
    const t = tendencias.hora;
    puntos += (t.direccion === 'alza' ? 1 : t.direccion === 'baja' ? -1 : 0) * 16 * (0.4 + t.fuerza);
  }
  if (tendencias && tendencias.cuatro) {
    const t = tendencias.cuatro;
    puntos += (t.direccion === 'alza' ? 1 : t.direccion === 'baja' ? -1 : 0) * 20 * (0.4 + t.fuerza);
  }

  if (indicadores && Number.isFinite(indicadores.rsi)) {
    if (indicadores.rsi <= 30) puntos += 12;
    else if (indicadores.rsi >= 70) puntos -= 12;
  }

  if (indicadores && Number.isFinite(indicadores.posicionBB)) {
    puntos += (indicadores.posicionBB - 0.5) * 20;
  }

  if (Number.isFinite(miedo)) puntos += ((50 - miedo) / 50) * 8;

  if (Number.isFinite(volumenRelativo) && velas.length > 1) {
    const sube = velas[velas.length - 1].cierre >= velas[velas.length - 1].abrir;
    if (volumenRelativo > 1.4) puntos += sube ? 5 : -5;
  }

  return acotar(puntos, -100, 100);
}

const TEXTOS = {
  alza: [
    'Sesgo alcista mientras el precio sostenga la zona de soporte y el impulso no se agote.',
    'Continuidad al alza si el volumen acompaña la ruptura de la resistencia cercana.',
    'Estructura de máximos crecientes: las correcciones se leen como oportunidad de compra.'
  ],
  baja: [
    'Sesgo bajista: cada rebote hacia la media se enfrenta a oferta.',
    'Presión vendedora dominante; la pérdida del soporte abriría la siguiente pierna.',
    'Máximos decrecientes y RSI débil: el camino de menor resistencia es a la baja.'
  ],
  lateral: [
    'Rango en consolidación: operar los extremos y no el centro.',
    'Sin dirección clara; conviene esperar la ruptura del rango antes de comprometer tamaño.',
    'Mercado comprimido: la volatilidad suele expandirse tras la compresión.'
  ]
};

function diagnosticar(ctx) {
  const puntos = puntuar(ctx);
  const direccion = puntos > 10 ? 'alza' : puntos < -10 ? 'baja' : 'lateral';
  const confianza = Math.round(acotar(50 + Math.abs(puntos) * 0.9, 50, 95));
  const semilla = identidad(
    (ctx.simbolo || '') + (ctx.marco || '') + direccion + Math.round(puntos) +
    (ctx.senal ? ctx.senal.accion : 'NONE')
  );
  const opciones = TEXTOS[direccion];
  const texto = opciones[semilla % opciones.length];
  return { direccion, confianza, puntos: Math.round(puntos), texto, motivos: motivosDe(ctx) };
}

function medirIndicadores(velas, params, metricas) {
  const cierres = velas.map((v) => v.cierre);
  const bb = bandas(cierres, params.bbLen, params.bbDesv);
  const r = rsi(cierres, params.rsiLen);
  const ultimo = velas.length - 1;
  const media = bb.media[ultimo];
  const ancho = bb.ancho[ultimo];
  const posicion = Number.isFinite(ancho) && ancho > 0 ? (cierres[ultimo] - bb.inferior[ultimo]) / ancho : 0.5;
  const atrSerie = atr(velas, 14);
  const atrPct = Number.isFinite(atrSerie[ultimo]) ? (atrSerie[ultimo] / cierres[ultimo]) * 100 : NaN;
  const volumenes = velas.map((v) => v.volumen);
  const volumenMedio = sma(volumenes, 20)[ultimo];
  const volumenRelativo = Number.isFinite(volumenMedio) && volumenMedio > 0 ? volumenes[ultimo] / volumenMedio : NaN;

  return {
    rsi: Number.isFinite(r[ultimo]) ? r[ultimo] : (metricas && metricas.rsi ? metricas.rsi[ultimo] : NaN),
    posicionBB: acotar(posicion, 0, 1),
    mediaBB: media,
    atrPct,
    volumenRelativo
  };
}

const Motor = { tendencia, puntuar, diagnosticar, motivosDe, medirIndicadores, TEXTOS };

/* ------------------------------------------------------------ Botsito */

function mediana(valores) {
  const validos = valores.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!validos.length) return NaN;
  const medio = Math.floor(validos.length / 2);
  return validos.length % 2 ? validos[medio] : (validos[medio - 1] + validos[medio]) / 2;
}

function puntuacionRSI(valor) {
  if (!Number.isFinite(valor)) return 0;
  if (valor >= 70) return -0.4;
  if (valor >= 55) return 0.6;
  if (valor <= 30) return 0.4;
  if (valor <= 45) return -0.6;
  return 0;
}

/**
 * Lectura de Botsito con las velas del marco activo y las tendencias de 1h y 4h
 * que el panel ya calcula. Mismas reglas que el Botsito del bot automático:
 * tendencia, estructura, MACD, RSI y estrategias, con los marcos superiores
 * pesando más. Devuelve null si no hay velas suficientes.
 */
function leerBotsito(velas, tendencias, parametros, marco, etiquetas) {
  if (!Array.isArray(velas) || velas.length < 60) return null;
  const p = parametros || {};
  const nombres = etiquetas || {};
  const cierres = velas.map((v) => v.cierre);
  const n = velas.length;
  const ultimo = n - 1;

  const e20 = ema(cierres, 20);
  const e50 = ema(cierres, 50);
  const rsiSerie = rsi(cierres, 14);
  const atrSerie = atr(velas, 14);
  const macdRes = macd(cierres, 12, 26, 9);
  const volumenSerie = sma(velas.map((v) => v.volumen), 20);

  const rapida = e20[ultimo];
  const lenta = e50[ultimo];
  const baseRapida = n > 5 ? e20[ultimo - 5] : NaN;
  const pendiente = Number.isFinite(rapida) && Number.isFinite(baseRapida) && baseRapida > 0
    ? ((rapida - baseRapida) / baseRapida) * 100
    : NaN;

  let tendencia = 'indefinida';
  if (Number.isFinite(rapida) && Number.isFinite(lenta) && Number.isFinite(pendiente)) {
    if (rapida > lenta && pendiente > 0.1) tendencia = 'alcista';
    else if (rapida < lenta && pendiente < -0.1) tendencia = 'bajista';
    else tendencia = 'lateral';
  }

  const hist = macdRes.histograma[ultimo];
  const histPrevio = n > 1 ? macdRes.histograma[ultimo - 1] : NaN;
  let momento = 'neutro';
  if (Number.isFinite(hist) && Number.isFinite(histPrevio)) {
    if (hist > 0 && hist > histPrevio) momento = 'positivo';
    else if (hist < 0 && hist < histPrevio) momento = 'negativo';
  }

  const tramo = velas.slice(-55);
  const maximo = Math.max(...tramo.map((v) => v.alto));
  const minimo = Math.min(...tramo.map((v) => v.bajo));
  const posicion = maximo > minimo ? (cierres[ultimo] - minimo) / (maximo - minimo) : 0.5;

  const medianaAtr = mediana(atrSerie.slice(-60));
  const volatilidadRel = Number.isFinite(atrSerie[ultimo]) && medianaAtr > 0
    ? atrSerie[ultimo] / medianaAtr
    : NaN;
  const volatilidad = !Number.isFinite(volatilidadRel) ? 'normal'
    : volatilidadRel < 0.75 ? 'baja' : volatilidadRel > 1.4 ? 'alta' : 'normal';

  const volumenRel = Number.isFinite(volumenSerie[ultimo]) && volumenSerie[ultimo] > 0
    ? velas[ultimo].volumen / volumenSerie[ultimo]
    : NaN;
  const volumenEstado = !Number.isFinite(volumenRel) ? 'normal'
    : volumenRel > 1.3 ? 'alto' : volumenRel < 0.7 ? 'bajo' : 'normal';

  const ids = ['bb', 'ema', 'momento', 'bbrsi'];
  const votos = {};
  let suma = 0;
  let conVoto = 0;
  for (const id of ids) {
    let direccion = 0;
    try {
      const r = calcularSenales(id, velas, p);
      const s = r && r.senales && r.senales[ultimo];
      if (s && s.accion === 'LONG') direccion = 1;
      else if (s && s.accion === 'SHORT') direccion = -1;
    } catch (error) {
      direccion = 0;
    }
    votos[id] = direccion;
    if (direccion !== 0) {
      suma += direccion;
      conVoto += 1;
    }
  }
  const puntuacionEstrategias = conVoto ? suma / conVoto : 0;

  const componentes = [
    { valor: tendencia === 'alcista' ? 1 : tendencia === 'bajista' ? -1 : 0, peso: 1.0 },
    { valor: (posicion - 0.5) * 2, peso: 0.7 },
    {
      valor: Number.isFinite(hist) && Number.isFinite(histPrevio)
        ? (hist > 0 && hist > histPrevio ? 1 : hist < 0 && hist < histPrevio ? -1 : 0)
        : 0,
      peso: 0.8
    },
    { valor: puntuacionRSI(rsiSerie[ultimo]), peso: 0.5 },
    { valor: puntuacionEstrategias, peso: 1.2 }
  ];
  let sumaPesos = 0;
  let sumaValores = 0;
  for (const c of componentes) {
    sumaPesos += c.peso;
    sumaValores += c.valor * c.peso;
  }
  const base = acotar(sumaPesos ? sumaValores / sumaPesos : 0, -1, 1);

  const marcos = [{ intervalo: marco || '—', puntuacion: Math.round(base * 100), peso: 1, disponible: true }];
  let acumulado = base;
  let pesoTotal = 1;
  const superiores = [[nombres.hora || '1h', 'hora', 1.35], [nombres.cuatro || '4h', 'cuatro', 1.7]];
  for (const [intervalo, clave, peso] of superiores) {
    const t = tendencias ? tendencias[clave] : null;
    if (t && t.direccion) {
      const signo = t.direccion === 'alza' ? 1 : t.direccion === 'baja' ? -1 : 0;
      const fuerzaT = Number.isFinite(t.fuerza) ? acotar(t.fuerza, 0, 1) : 0;
      const valor = signo * (0.5 + 0.5 * fuerzaT);
      marcos.push({ intervalo, puntuacion: Math.round(valor * 100), peso, disponible: true });
      acumulado += valor * peso;
      pesoTotal += peso;
    } else {
      marcos.push({ intervalo, puntuacion: 0, peso, disponible: false });
    }
  }

  const total = acotar(acumulado / pesoTotal, -1, 1);
  const puntuacion = Math.round(total * 100);
  const fuerza = Math.abs(puntuacion);
  const accion = puntuacion >= 25 ? 'comprar' : puntuacion <= -25 ? 'vender' : 'esperar';
  const etiqueta = accion === 'comprar' ? 'Comprar' : accion === 'vender' ? 'Vender' : 'Esperar';
  const confianza = fuerza < 25 ? 'baja' : fuerza < 55 ? 'media' : 'alta';

  let acuerdo = 0;
  let pesoConSigno = 0;
  for (const m of marcos) {
    if (!m.disponible) continue;
    pesoConSigno += m.peso;
    if ((m.puntuacion >= 0) === (puntuacion >= 0)) acuerdo += m.peso;
  }
  acuerdo = pesoConSigno ? acuerdo / pesoConSigno : 0;

  const precio = cierres[ultimo];
  const atrValor = Number.isFinite(atrSerie[ultimo]) && atrSerie[ultimo] > 0
    ? atrSerie[ultimo]
    : precio * 0.005;
  const slPct = Number.isFinite(p.sl) && p.sl > 0 ? p.sl : 1;
  const tpPct = Number.isFinite(p.tp) && p.tp > 0 ? p.tp : 2;
  const distanciaStop = Math.max(atrValor * 1.2, (precio * slPct) / 100);
  const distanciaObjetivo = (precio * tpPct) / 100;
  const largo = puntuacion >= 0;
  const stop = largo ? precio - distanciaStop : precio + distanciaStop;
  const objetivo = largo ? precio + distanciaObjetivo : precio - distanciaObjetivo;
  const entrada = largo
    ? [precio - atrValor * 0.25, precio + atrValor * 0.05]
    : [precio - atrValor * 0.05, precio + atrValor * 0.25];
  const ratio = distanciaStop > 0 ? distanciaObjetivo / distanciaStop : NaN;

  const etiquetaMarco = marco || 'el marco activo';
  const aFavor = [];
  const enContra = [];
  if (tendencia === 'alcista') aFavor.push('Tendencia alcista en ' + etiquetaMarco + ': la EMA 20 va sobre la 50 y sube.');
  else if (tendencia === 'bajista') enContra.push('Tendencia bajista en ' + etiquetaMarco + ': la EMA 20 va bajo la 50 y baja.');
  else if (tendencia === 'lateral') enContra.push('Sin tendencia clara en ' + etiquetaMarco + '.');
  if (posicion >= 0.66) aFavor.push('Precio en la parte alta del rango de 55 velas.');
  else if (posicion <= 0.34) enContra.push('Precio en la parte baja del rango de 55 velas.');
  if (momento === 'positivo') aFavor.push('MACD positivo y creciendo.');
  else if (momento === 'negativo') enContra.push('MACD negativo y cayendo.');
  const rsiVal = rsiSerie[ultimo];
  if (Number.isFinite(rsiVal)) {
    if (rsiVal >= 70) enContra.push('RSI ' + rsiVal.toFixed(0) + ': sobrecompra, el precio puede descansar.');
    else if (rsiVal <= 30) aFavor.push('RSI ' + rsiVal.toFixed(0) + ': sobreventa, margen para un rebote.');
    else if (rsiVal >= 55) aFavor.push('RSI ' + rsiVal.toFixed(0) + ': momento comprador sin agotarse.');
    else if (rsiVal <= 45) enContra.push('RSI ' + rsiVal.toFixed(0) + ': momento vendedor.');
  }
  if (conVoto) {
    const aF = ids.filter((id) => votos[id] > 0).length;
    const aC = ids.filter((id) => votos[id] < 0).length;
    if (aF) aFavor.push(aF + ' de ' + conVoto + ' estrategias ven compra.');
    if (aC) enContra.push(aC + ' de ' + conVoto + ' estrategias ven venta.');
  } else {
    enContra.push('Ninguna estrategia tiene señal clara.');
  }

  const cautelas = [];
  if (volatilidad === 'alta') cautelas.push('Volatilidad alta: el stop queda lejos; reduce el tamaño.');
  if (Number.isFinite(ratio) && ratio < 1.2) cautelas.push('Objetivo y stop casi a la par (R/B ' + ratio.toFixed(2) + ').');
  if (acuerdo < 0.6) cautelas.push('Los marcos temporales no coinciden.');
  if (volumenEstado === 'bajo') cautelas.push('Volumen bajo: el movimiento puede engañar.');
  if (accion === 'esperar') cautelas.push('Sin ventaja clara: esperar también evita comisiones.');

  const resumen = accion === 'esperar'
    ? 'Botsito no ve ventaja clara en ' + etiquetaMarco + ' (fuerza ' + fuerza + '/100)'
      + (tendencias && tendencias.hora ? '; ' + (nombres.hora || '1h') + ' ' + tendencias.hora.direccion : '')
      + (tendencias && tendencias.cuatro ? ' y ' + (nombres.cuatro || '4h') + ' ' + tendencias.cuatro.direccion : '') + '.'
    : 'Botsito ve ' + (accion === 'comprar' ? 'compra' : 'venta') + ' en ' + etiquetaMarco
      + ' con fuerza ' + fuerza + '/100'
      + (tendencias && tendencias.hora ? '; ' + (nombres.hora || '1h') + ' ' + tendencias.hora.direccion : '')
      + (tendencias && tendencias.cuatro ? ' y ' + (nombres.cuatro || '4h') + ' ' + tendencias.cuatro.direccion : '') + '.';

  return {
    marco: etiquetaMarco,
    accion,
    etiqueta,
    fuerza,
    confianza,
    puntuacion,
    acuerdo,
    direccion: largo ? 'alcista' : 'bajista',
    precio,
    entrada,
    stop,
    objetivo,
    ratio,
    tendencia,
    momento,
    volatilidad,
    volumen: volumenEstado,
    rsi: Number.isFinite(rsiVal) ? rsiVal : null,
    aFavor,
    enContra,
    cautelas,
    resumen,
    marcos,
    estrategias: votos
  };
}

const Botsito = { leer: leerBotsito, interpretar, explicar, ranking: rankingBotsito };

/* ------------------------------------------------------------ entender preguntas */

const NOMBRES_SIMBOLO = {
  'bitcoin cash': 'BCH/USDT',
  bitcoin: 'BTC/USDT',
  ethereum: 'ETH/USDT',
  ether: 'ETH/USDT',
  'binance coin': 'BNB/USDT',
  solana: 'SOL/USDT',
  ripple: 'XRP/USDT',
  cardano: 'ADA/USDT',
  avalanche: 'AVAX/USDT',
  dogecoin: 'DOGE/USDT',
  doge: 'DOGE/USDT',
  tron: 'TRX/USDT',
  polkadot: 'DOT/USDT',
  chainlink: 'LINK/USDT',
  polygon: 'POL/USDT',
  'shiba inu': 'SHIB/USDT',
  shiba: 'SHIB/USDT',
  litecoin: 'LTC/USDT',
  'internet computer': 'ICP/USDT',
  'near protocol': 'NEAR/USDT',
  near: 'NEAR/USDT',
  uniswap: 'UNI/USDT',
  stellar: 'XLM/USDT',
  cosmos: 'ATOM/USDT',
  btc: 'BTC/USDT', eth: 'ETH/USDT', bnb: 'BNB/USDT', sol: 'SOL/USDT',
  xrp: 'XRP/USDT', ada: 'ADA/USDT', avax: 'AVAX/USDT', trx: 'TRX/USDT',
  dot: 'DOT/USDT', link: 'LINK/USDT', matic: 'POL/USDT', pol: 'POL/USDT', shib: 'SHIB/USDT',
  ltc: 'LTC/USDT', bch: 'BCH/USDT', icp: 'ICP/USDT', uni: 'UNI/USDT',
  xlm: 'XLM/USDT', atom: 'ATOM/USDT'
};

const CLAVES_SIMBOLO = Object.keys(NOMBRES_SIMBOLO).sort((a, b) => b.length - a.length);
const RE_SIMBOLOS = new RegExp(
  '\\b(' + CLAVES_SIMBOLO.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('|') + ')\\b',
  'gi'
);

function normalizarTexto(texto) {
  return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function detectarSimbolos(original, texto, pares) {
  const permitidos = pares && pares.length ? pares : PARES;
  const hallados = [];
  let m;
  RE_SIMBOLOS.lastIndex = 0;
  while ((m = RE_SIMBOLOS.exec(texto))) {
    const clave = m[1].toLowerCase().replace(/\s+/g, ' ');
    const par = NOMBRES_SIMBOLO[clave];
    if (par) hallados.push({ i: m.index, par });
  }
  const rePar = /\b([A-Z0-9]{2,12})\s*[\/\-]?\s*(USDT|USDC|FDUSD|BTC|ETH|BNB|EUR|BRL|TRY)\b/g;
  let p;
  while ((p = rePar.exec(original))) {
    const par = normalizarPar(p[0]);
    if (par && permitidos.includes(par)) hallados.push({ i: p.index, par });
  }
  hallados.sort((a, b) => a.i - b.i);
  const salida = [];
  for (const h of hallados) if (!salida.includes(h.par)) salida.push(h.par);
  return salida;
}

function detectarMarco(original, texto) {
  const directo = original.match(/\b(1M|1w|1d|12h|8h|6h|4h|2h|1h|30m|15m|5m|3m|1m)\b/);
  if (directo) return directo[1];
  if (/quince minutos|15 minutos/.test(texto)) return '15m';
  if (/cinco minutos|5 minutos/.test(texto)) return '5m';
  if (/media hora|30 minutos/.test(texto)) return '30m';
  if (/una hora|1 hora/.test(texto)) return '1h';
  if (/dos horas/.test(texto)) return '2h';
  if (/cuatro horas/.test(texto)) return '4h';
  if (/diari|un dia|1 dia/.test(texto)) return '1d';
  if (/semanal|una semana/.test(texto)) return '1w';
  if (/mensual|un mes/.test(texto)) return '1M';
  return null;
}

function detectarTema(texto) {
  const reglas = [
    ['rsi', /\brsi\b/],
    ['macd', /\bmacd\b/],
    ['atr', /\batr\b/],
    ['bandas', /\bbandas?\b|bollinger/],
    ['volumen', /\bvolumen\b/],
    ['ema', /\bema\b|media movil|media exponencial/],
    ['sma', /\bsma\b|media simple/],
    ['tendencia', /\btendencia\b/],
    ['soporte', /\bsoporte\b|\bresistencia\b/],
    ['stop', /\bstop\b|limite de perdida/],
    ['apalancamiento', /apalancamiento|leverage/],
    ['miedo', /\bmiedo\b|\bcodicia\b|fear|greed/],
    ['volatilidad', /volatilidad/],
    ['vela', /\bvelas?\b/],
    ['liquidez', /liquidez/],
    ['ordenes', /orden a mercado|orden limitada|\bordenes\b/],
    ['marco', /marco temporal|timeframe/],
    ['rentabilidad', /rentabilidad|rendimiento/]
  ];
  for (const [tema, re] of reglas) if (re.test(texto)) return tema;
  return null;
}

function interpretar(texto, opciones) {
  const original = String(texto || '').trim();
  const t = normalizarTexto(original);
  const op = opciones || {};
  const simboloActual = op.simboloActual || null;

  if (!t || !/[a-z0-9]/.test(t)) {
    return { intencion: 'vacia', simbolo: null, simbolos: [], marco: null, tema: null, direccion: null, pronostico: false };
  }

  const simbolos = detectarSimbolos(original, t, op.pares || PARES);
  const marco = detectarMarco(original, t);
  const tema = detectarTema(t);
  const pregunta = /(que es|que son|que significa|explic|como se calcula|como funciona|definicion)/.test(t);
  const pronostico = /(va a subir|va a bajar|subira|bajara|va a caer|predic|pronostic|futuro)/.test(t);
  const saludoSolo = /^(hola|buenas|hey|holi|que tal|buenos dias|buenas tardes|buenas noches)(\s+(botsito|amigo|asistente))?[\s!?.,]*$/.test(t);

  let intencion = 'desconocida';
  let direccion = null;

  if (saludoSolo) intencion = 'saludo';
  else if (/^(gracias|perfecto|genial|listo|ok|vale|de acuerdo|entendido)\b/.test(t)) intencion = 'gracias';
  else if (pregunta && tema) intencion = 'educacion';
  else if (/(noticia|titular|novedad|ultimas noticias|que pasa en el mundo)/.test(t)) intencion = 'noticias';
  else if (/(que puedes|que sabes|tus funciones|capacidades|comandos|ayuda|como funcionas|para que sirves|que haces)/.test(t)) intencion = 'ayuda';
  else if (/(sube|subiendo).*(baja|bajando)|(baja|bajando).*(sube|subiendo)/.test(t)) intencion = 'mercado';
  else if (/(compara|comparar|\bvs\b|contra|mejor que|o cual|cual es mejor)/.test(t)) intencion = 'comparar';
  else if (/(miedo|codicia|sentimiento|fear|greed)/.test(t)) intencion = 'sentimiento';
  else if (/(mercado|panorama|resumen|como esta todo|situacion|como van|en general)/.test(t)) intencion = 'mercado';
  else if (/(mas sube|que sube|que esta subiendo|subidas|ganador|mejor par|mas fuerte|top)/.test(t)) { intencion = 'movers'; direccion = 'arriba'; }
  else if (/(mas baja|que baja|que esta bajando|bajadas|perdedor|peor par|mas debil)/.test(t)) { intencion = 'movers'; direccion = 'abajo'; }
  else if (/(riesgo|cuanto (invierto|arriesgo|meto|pongo)|tamano|gestion|donde pongo el stop|cuanto pongo)/.test(t)) intencion = 'riesgo';
  else if (/(tendencia|hacia donde|direccion|va a subir|va a bajar|subira|bajara|pronostic|predic)/.test(t)) intencion = 'tendencia';
  else if (/(rsi|macd|atr|volatilidad|bandas|bollinger|volumen|ema|sma|momentum|indicador)/.test(t)) intencion = 'indicadores';
  else if (/(compr|vend|analiz|conviene|entrar|senal|operar|buen momento|invertir|que hago|posicion|abrir|cerrar|caro|barato|sobrecomprad|sobrevendid)/.test(t)) intencion = 'analisis';
  else if (/(precio|cuanto vale|cuanto esta|cuanto cuesta|cotiza|a como|valor|como va|como esta|en vivo|ahora)/.test(t) || simbolos.length) intencion = 'precio';
  else if (pregunta) intencion = 'ayuda';

  const necesitaSimbolo = ['precio', 'analisis', 'tendencia', 'indicadores', 'comparar', 'riesgo'];
  const simbolo = simbolos[0] || (necesitaSimbolo.includes(intencion) ? simboloActual : null);

  return {
    intencion,
    simbolo,
    simbolos,
    marco,
    tema,
    direccion,
    pronostico
  };
}

const EXPLICACIONES = {
  rsi: 'El RSI (Índice de Fuerza Relativa) mide cómo de fuerte es un movimiento comparando las subidas y las bajadas recientes. Va de 0 a 100: por encima de 70 se suele hablar de sobrecompra y por debajo de 30, de sobreventa. Un RSI alto no significa que el precio vaya a caer; solo avisa de que subió mucho.',
  macd: 'El MACD compara dos medias (12 y 26) y le resta una señal (9). Su línea y su histograma indican si el impulso comprador crece o se agota. Se usa para confirmar tendencia, no para adivinar el futuro.',
  atr: 'El ATR (Rango Verdadero Medio) mide cuánto se mueve el precio por vela. Sirve para dimensionar el stop: si el ATR es alto, el precio se mueve más y el stop debe quedar más lejos.',
  bandas: 'Las bandas de Bollinger rodean la media con dos desviaciones estándar. El precio en la banda superior indica extensión al alza; en la inferior, extensión a la baja. No son muros: el precio puede seguir pegado a ellas.',
  volumen: 'El volumen dice cuánto dinero se movió en una vela. Un movimiento con volumen alto tiene más participación; con volumen bajo, puede engañar.',
  ema: 'La EMA (media móvil exponencial) da más peso a los precios recientes. La EMA 20 frente a la 50 se usa para leer la tendencia: si la rápida está por encima y sube, el sesgo es alcista.',
  sma: 'La SMA (media móvil simple) es el promedio de las últimas velas. Suaviza el precio y ayuda a ver la dirección general.',
  tendencia: 'La tendencia alcista se suele ver con máximos y mínimos crecientes y la media rápida sobre la lenta. La bajista, al revés. Cuando no hay dirección clara se llama lateral.',
  soporte: 'Un soporte es una zona donde el precio paró antes de caer; una resistencia, donde paró antes de subir. Son zonas, no líneas exactas.',
  stop: 'El stop (stop loss) es una orden para cerrar la posición si el precio va en contra. Se decide antes de entrar y limita la pérdida. En el bot se usa un stop protector en el exchange.',
  apalancamiento: 'El apalancamiento multiplica la posición y también la pérdida. Con apalancamiento ×10, un movimiento del 10 % en contra liquida la cuenta. Sin formación y sin un stop claro, es la vía rápida a perder el capital.',
  miedo: 'El índice de Miedo y Codicia va de 0 a 100. Por debajo de 25 hay miedo extremo; por encima de 75, codicia extrema. Es un sentimiento del mercado, no una señal de compra o venta.',
  volatilidad: 'La volatilidad es cuánto se mueve el precio. En mercados volátiles el stop debe estar más lejos y el tamaño de la operación debe ser menor.',
  vela: 'Una vela resume el precio de un periodo: apertura, máximo, mínimo y cierre. La mecha muestra hasta dónde llegó el precio y el cuerpo, dónde abrió y cerró.',
  liquidez: 'La liquidez es la facilidad para comprar o vender sin mover el precio. Los pares con más volumen son más líquidos y tienen menos deslizamiento.',
  ordenes: 'Una orden a mercado se ejecuta ya al precio disponible; una orden limitada fija el precio que quieres pagar o cobrar. El bot usa órdenes limitadas para el stop y las entradas.',
  marco: 'El marco temporal es el periodo de cada vela: 15m son velas de quince minutos, 1h de una hora, 4h de cuatro horas. Los marcos mayores muestran la tendencia de fondo.',
  rentabilidad: 'La rentabilidad es el resultado en porcentaje. Mirar solo la rentabilidad sin la peor caída no cuenta la historia: un sistema puede ganar mucho y arruinarse por el camino.'
};

function explicar(tema) {
  return EXPLICACIONES[tema] || null;
}

function rankingBotsito(filas, cuantas) {
  const lista = (filas || []).filter((f) => f && Number.isFinite(f.puntuacion));
  return lista.slice()
    .sort((a, b) => Math.abs(b.puntuacion) - Math.abs(a.puntuacion) ||
      String(a.simbolo).localeCompare(String(b.simbolo)))
    .slice(0, cuantas || 10);
}

/* ------------------------------------------------------------ exportación */

const Panel = {
  VERSION_ESTADO,
  PARES,
  MARCOS,
  COTIZACIONES,
  ESTRATEGIAS,
  CALENDARIO,
  normalizarPar,
  parBinance,
  Ind: { sma, ema, desvio, bandas, rsi, atr, macd },
  Estrategias: { bandas: estrategiaBandas, cruceEMA: estrategiaCruceEMA, momento: estrategiaMomento, bbrsi: estrategiaBBRSI },
  calcularSenales,
  Botsito,
  filtrarSenales,
  calcularNiveles,
  soporteResistencia,
  Formato: { numero, precio, porcentaje, horaCorta, fechaLarga },
  Almacen,
  Datos: { FUENTES, URL_WS, URL_MIEDO, parBinance, urlVelas, urlCinta, urlTickers, normalizarVelas, pedirVelas, velasDemo },
  Motor,
  acotar,
  identidad
};

if (typeof globalThis !== 'undefined') globalThis.Panel = Panel;
