// Radar automático de Predictor: escanea los 20 pares del panel con Botsito
// (legado) y, desde la versión 3, envía las dos reglas RSI 25/40 en sus pares
// positivos de diciembre. Guarda un reporte separado por variante para el
// dashboard. Se ejecuta desde GitHub Actions (cada 15 minutos o a mano).
//
// Variables de entorno:
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID  secretos de GitHub; nunca en el repo.
//   RADAR_ESTADO_DIR                      carpeta con el historial de aciertos.
//   DRY_RUN=1                             muestra el mensaje sin enviarlo.
//
// Uso local (PowerShell):
//   $env:TELEGRAM_BOT_TOKEN='...'; $env:TELEGRAM_CHAT_ID='...'
//   $env:RADAR_ESTADO_DIR='C:\ruta\estado'
//   node automatizacion\telegram_radar.mjs
//
// No ejecuta órdenes ni consulta cuentas de Binance: solo datos públicos del
// mercado y las reglas técnicas del producto.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const CHAT_ID = (process.env.TELEGRAM_CHAT_ID || '').trim();
const OWNER_CHAT_ID = (process.env.TELEGRAM_OWNER_CHAT_ID || '').trim();
const DRY = process.env.DRY_RUN === '1';
const ESTADO_DIR = process.env.RADAR_ESTADO_DIR ? path.resolve(process.env.RADAR_ESTADO_DIR) : null;
const ARCHIVO_REPORTE = ESTADO_DIR ? path.join(ESTADO_DIR, 'aciertos.json') : null;

const MARCO = '15m';
const CRITERIO = 'tp-sl';
const VERSION_REPORTE = 2;
const TOPE_HORAS = 48;
const TOPE_MS = TOPE_HORAS * 60 * 60 * 1000;
const VELA_MS = 15 * 60 * 1000;
const MAX_ULTIMAS = 60;
const MAX_PENDIENTES = 200;
const CONFIANZA_MINIMA = 65;
const MIN_MUESTRA_TRAMO = 10;
const TRAMOS_FUERZA = Object.freeze([
  { id: '66-70', etiqueta: '66–70', desde: 66, hasta: 70 },
  { id: '71-80', etiqueta: '71–80', desde: 71, hasta: 80 },
  { id: '81-100', etiqueta: '81–100', desde: 81, hasta: 100 }
]);

// Versión 3: dos variantes de la regla RSI(12) 25/40 en los pares que fueron
// positivos en el backtest de diciembre (5–26 dic 2026), cruzados con Panel.PARES.
const VERSION_REPORTE_ESTRATEGIAS = 3;
const CRITERIO_ESTRATEGIAS = 'rsi25-40';
const ENTRADA_RSI_ESTRATEGIAS = 25;
const SALIDA_RSI_ESTRATEGIAS = 40;
const ESTRATEGIAS_RSI = Object.freeze([
  {
    id: 'rsi_tp12', nombre: 'TP 1,2 % sin SL', etiqueta: 'RSI 25/40 · TP 1,2 %',
    tpPct: 0.012, slPct: null,
    pares: ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'ADAUSDT',
      'AVAXUSDT', 'DOGEUSDT', 'DOTUSDT', 'LINKUSDT', 'SHIBUSDT', 'LTCUSDT',
      'BCHUSDT', 'ICPUSDT', 'UNIUSDT', 'XLMUSDT', 'ATOMUSDT']
  },
  {
    id: 'rsi_sl3', nombre: 'SL 3 % sin TP', etiqueta: 'RSI 25/40 · SL 3 %',
    tpPct: null, slPct: 0.03,
    pares: ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'AVAXUSDT',
      'DOGEUSDT', 'LINKUSDT', 'SHIBUSDT', 'LTCUSDT', 'UNIUSDT', 'XLMUSDT', 'ATOMUSDT']
  }
]);
const PARES_ESTRATEGIAS = Array.from(new Set(ESTRATEGIAS_RSI.flatMap((e) => e.pares)));

// Valores por defecto que usa el panel de Predictor Cripto.
const PARAMETROS = {
  bbLen: 20, bbDesv: 2, rsiLen: 14, rsiPiso: 40, rsiTecho: 60,
  emaRapida: 10, emaLenta: 50,
  momento: 3,
  bbrsiBB: 100, bbrsiRsi: 8, bbrsiPiso: 50, bbrsiTecho: 50,
  tp: 2, sl: 1, espejo: false
};

let panelPromesa = null;

function formatoFechaVenezuela(ms) {
  const fecha = new Date(Number(ms) || Date.now());
  return new Intl.DateTimeFormat('es-VE', {
    timeZone: 'America/Caracas',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(fecha);
}

function limpiar(texto, maximo = 180) {
  const plano = String(texto || '').replace(/\s+/g, ' ').trim();
  return plano.length > maximo ? plano.slice(0, maximo - 1) + '…' : plano;
}

function escaparHtml(texto) {
  return String(texto == null ? '' : texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Telegram no permite color por palabra en el texto de un bot. Usamos un
// marcador de color y negrita; la API solo admite estilos como <b>, <i>, etc.
function iconoAccion(accion) {
  return accion === 'comprar' ? '🟢' : accion === 'vender' ? '🔴' : '⚪';
}

function marcaAccion(accion, etiqueta) {
  return iconoAccion(accion) + ' <b>' + escaparHtml(etiqueta || accion || 'Sin lectura') + '</b>';
}

function esChatGrupal(destino) {
  const id = String(destino || '').trim();
  return id.startsWith('-') || id.startsWith('@');
}

function esPrediccion(lectura) {
  if (!lectura) return false;
  if (lectura.accion !== 'comprar' && lectura.accion !== 'vender') return false;
  const fuerza = Number(lectura.fuerza);
  return Number.isFinite(fuerza) && fuerza > CONFIANZA_MINIMA;
}

// Intervalo de confianza de Wilson (95 %) para una proporción. Se guarda en
// porcentaje y sirve para que el reporte muestre el margen de la muestra.
function intervaloWilson(aciertos, muestra) {
  const n = Number(muestra);
  const k = Number(aciertos);
  if (!Number.isFinite(n) || n <= 0 || !Number.isFinite(k)) return null;
  const z = 1.959964;
  const p = Math.min(1, Math.max(0, k / n));
  const den = 1 + (z * z) / n;
  const centro = (p + (z * z) / (2 * n)) / den;
  const mitad = (z / den) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  const pct = (x) => Number((Math.min(1, Math.max(0, x)) * 100).toFixed(1));
  return { confianza: 95, minimo: pct(centro - mitad), maximo: pct(centro + mitad) };
}

function tramoDeFuerza(fuerza) {
  const f = Number(fuerza);
  if (!Number.isFinite(f)) return null;
  return TRAMOS_FUERZA.find((t) => f >= t.desde && f <= t.hasta) || null;
}

// Primer toque de stop u objetivo en velas cerradas posteriores a la vela de
// la señal. Si una misma vela toca ambos niveles se cuenta el stop (criterio
// conservador), porque con alto/bajo no se puede saber cuál ocurrió primero.
function primerToque(velas, velaHora, accion, stop, objetivo, hastaOpen = Infinity) {
  if (!Array.isArray(velas)) return null;
  if (accion !== 'comprar' && accion !== 'vender') return null;
  const s = Number(stop);
  const o = Number(objetivo);
  if (!Number.isFinite(s) || !Number.isFinite(o)) return null;
  const limite = Number.isFinite(hastaOpen) ? hastaOpen : Infinity;
  for (const vela of velas) {
    if (!vela) continue;
    const hora = Number(vela.hora);
    if (!Number.isFinite(hora) || hora <= velaHora || hora > limite) continue;
    const alto = Number(vela.alto);
    const bajo = Number(vela.bajo);
    if (!Number.isFinite(alto) || !Number.isFinite(bajo)) continue;
    if (accion === 'comprar') {
      if (bajo <= s) return { nivel: 'stop', vela };
      if (alto >= o) return { nivel: 'objetivo', vela };
    } else {
      if (alto >= s) return { nivel: 'stop', vela };
      if (bajo <= o) return { nivel: 'objetivo', vela };
    }
  }
  return null;
}

// Niveles de la línea base «siempre compra»: misma distancia de stop y de
// objetivo que la señal, pero operando al alza. Para las señales de venta se
// espejan las distancias.
function nivelesBase(senal) {
  const entrada = Number(senal && senal.precioEntrada);
  const stop = Number(senal && senal.stop);
  const objetivo = Number(senal && senal.objetivo);
  if (![entrada, stop, objetivo].every(Number.isFinite)) return null;
  const distStop = Math.abs(entrada - stop);
  const distObjetivo = Math.abs(objetivo - entrada);
  if (!(distStop > 0) || !(distObjetivo > 0)) return null;
  return {
    accion: 'comprar',
    stop: entrada - distStop,
    objetivo: entrada + distObjetivo
  };
}

async function cargarPanel() {
  if (!panelPromesa) {
    panelPromesa = (async () => {
      const codigo = await readFile(path.join(ROOT, 'src', 'panel.js'), 'utf8');
      const contexto = vm.createContext({
        console: { log() {}, warn() {}, error() {} },
        fetch,
        AbortController,
        setTimeout,
        clearTimeout,
        URL,
        Intl,
        TextEncoder,
        TextDecoder
      });
      vm.runInContext(codigo, contexto, { filename: 'src/panel.js' });
      return contexto.Panel;
    })();
  }
  return panelPromesa;
}

async function mapaLimite(elementos, limite, fn) {
  const salida = new Array(elementos.length);
  let siguiente = 0;
  async function trabajador() {
    while (siguiente < elementos.length) {
      const i = siguiente;
      siguiente += 1;
      salida[i] = await fn(elementos[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, elementos.length) }, trabajador));
  return salida;
}

function cortarVelaEnCurso(velas) {
  return velas.length > 2 ? velas.slice(0, -1) : velas;
}

function ordenarLecturas(lecturas) {
  return lecturas.slice().sort((a, b) =>
    (Number(b.fuerza) || 0) - (Number(a.fuerza) || 0)
    || String(a.simbolo).localeCompare(String(b.simbolo))
  );
}

async function escanearPares(ahora = Date.now()) {
  const P = await cargarPanel();
  if (!P) throw new Error('no se pudo cargar el motor de Predictor Cripto');

  const pares = P.PARES.slice(0, 20);
  const velasPorPar = new Map();
  const errores = [];

  const lecturas = await mapaLimite(pares, 4, async (simbolo) => {
    try {
      const [base, unaHora, cuatroHoras] = await Promise.all([
        P.Datos.pedirVelas(simbolo, MARCO, 220),
        P.Datos.pedirVelas(simbolo, '1h', 220),
        P.Datos.pedirVelas(simbolo, '4h', 220)
      ]);

      const velas = cortarVelaEnCurso(base.velas || []);
      if (velas.length < 60) throw new Error('sin velas suficientes de ' + MARCO);
      const ultima = velas[velas.length - 1];
      if (!Number.isFinite(ultima.hora) || ahora - ultima.hora > 2 * 60 * 60 * 1000) {
        throw new Error('datos atrasados: la última vela no es reciente');
      }
      velasPorPar.set(simbolo, velas);

      const velas1h = cortarVelaEnCurso(unaHora.velas || []);
      const velas4h = cortarVelaEnCurso(cuatroHoras.velas || []);
      const tendenciaHora = velas1h.length >= 60 ? P.Motor.tendencia(velas1h, 20, 50) : null;
      const tendenciaCuatro = velas4h.length >= 60 ? P.Motor.tendencia(velas4h, 20, 50) : null;
      const lectura = P.Botsito.leer(
        velas,
        { hora: tendenciaHora, cuatro: tendenciaCuatro },
        PARAMETROS,
        MARCO,
        { hora: '1h', cuatro: '4h' }
      );
      if (!lectura) throw new Error('Botsito no pudo leer el par');

      return {
        simbolo,
        accion: lectura.accion,
        etiqueta: lectura.etiqueta,
        puntuacion: lectura.puntuacion,
        fuerza: lectura.fuerza,
        confianza: lectura.confianza,
        precio: lectura.precio,
        entrada: lectura.entrada,
        stop: lectura.stop,
        objetivo: lectura.objetivo,
        tendencia: lectura.tendencia,
        acuerdo: lectura.acuerdo,
        velaHora: Number(ultima.hora),
        resumen: lectura.resumen
      };
    } catch (error) {
      errores.push({ simbolo, error: limpiar(error && error.message ? error.message : error, 160) });
      return null;
    }
  });

  return {
    lecturas: ordenarLecturas(lecturas.filter(Boolean)),
    velasPorPar,
    errores,
    totalPares: pares.length,
    ahora
  };
}

function construirMensaje(lecturas, meta, P, ahora) {
  const orden = ordenarLecturas(lecturas);
  const elegibles = orden.filter(esPrediccion);
  const abiertos = new Set((meta && Array.isArray(meta.enCurso)) ? meta.enCurso : []);
  const claras = elegibles.filter((l) => !abiertos.has(l.simbolo));
  const enCurso = elegibles.filter((l) => abiertos.has(l.simbolo)).length;
  const lineas = [];

  lineas.push('📈 <b>Predicciones con confianza mayor a 65/100 · Predictor</b>');
  lineas.push('Escaneo de los 20 pares en 15m · Botsito con 1h y 4h');
  lineas.push('Actualizado: ' + formatoFechaVenezuela(ahora) + ' (hora de Venezuela)');
  lineas.push('');

  if (!orden.length) {
    lineas.push('Sin datos suficientes en esta pasada.');
  } else if (!elegibles.length) {
    lineas.push('⚪ <b>No hay predicciones con confianza mayor a 65/100 en esta pasada.</b>');
  } else {
    const textoNuevas = claras.length === 1 ? '1 señal nueva' : claras.length + ' señales nuevas';
    lineas.push(textoNuevas + ' de ' + orden.length + ' pares con datos' +
      (enCurso ? '; ' + enCurso + ' en curso' : '') +
      (meta && meta.totalPares && meta.totalPares !== orden.length ? ' (de ' + meta.totalPares + ' pares)' : '') + '.');
    lineas.push('');
    lineas.push('Señales con confianza mayor a 65/100:');
    const anchoPar = Math.max(...elegibles.map((l) => String(l.simbolo).length));
    const anchoAccion = Math.max(
      ...elegibles.map((l) => String(l.etiqueta || l.accion || 'Sin lectura').length),
      'En curso'.length
    );
    const filasRanking = elegibles.map((l, i) => {
      const numero = String(i + 1).padStart(2, ' ');
      const par = String(l.simbolo).padEnd(anchoPar, ' ');
      const enMarcha = abiertos.has(l.simbolo);
      const etiqueta = enMarcha ? 'En curso' : String(l.etiqueta || l.accion || 'Sin lectura');
      const icono = enMarcha ? '⏳' : iconoAccion(l.accion);
      const accion = icono + ' ' + etiqueta.padEnd(anchoAccion, ' ');
      const fuerza = String(Number.isFinite(l.fuerza) ? l.fuerza : '—').padStart(3, ' ');
      return numero + '. ' + par + ' — ' + accion + ' · ' + fuerza + '/100' +
        (l.confianza ? ' (' + l.confianza + ')' : '');
    });
    // El listado va en <pre>: Telegram no alinea columnas con proporcional.
    lineas.push('<pre>' + filasRanking.join('\n') + '</pre>');

    if (claras.length) {
      const totalDetalle = Math.min(5, claras.length);
      lineas.push('');
      lineas.push('<b>Detalle de ' + (totalDetalle === 1
        ? 'la nueva de mayor confianza'
        : 'las ' + totalDetalle + ' nuevas de mayor confianza') + ':</b>');
      lineas.push('');
      for (const l of claras.slice(0, 5)) {
        const entrada = Array.isArray(l.entrada) && l.entrada.length >= 2
          ? P.Formato.precio(l.entrada[0]) + '–' + P.Formato.precio(l.entrada[1])
          : '—';
        lineas.push('• ' + escaparHtml(l.simbolo) + ' · ' + marcaAccion(l.accion, l.etiqueta) +
          ' · ' + l.fuerza + '/100 (' + escaparHtml(l.confianza || '—') + ')');
        lineas.push('🔵 <b>Entrada:</b> ' + entrada + ' ·');
        lineas.push('🔴 <b>Stop:</b> ' + P.Formato.precio(l.stop) + ' ·');
        lineas.push('🟢 <b>Objetivo:</b> ' + P.Formato.precio(l.objetivo));
        lineas.push('');
      }
    } else {
      lineas.push('');
      lineas.push(enCurso === 1
        ? '⚪ <b>No hay señales nuevas; 1 sigue en curso.</b>'
        : '⚪ <b>No hay señales nuevas; ' + enCurso + ' siguen en curso.</b>');
    }
  }

  if (meta && Array.isArray(meta.errores) && meta.errores.length) {
    lineas.push('');
    lineas.push('Sin datos: ' + meta.errores.map((e) => escaparHtml(e.simbolo)).join(', '));
  }

  lineas.push('');
  lineas.push('Solo se consideran señales con fuerza mayor a 65/100; las de 65 o menos se descartan.');
  lineas.push('No se envía otra predicción de un par hasta que su anterior toque Stop u Objetivo; mientras tanto figura «En curso».');
  lineas.push('Comprar/Vender son lecturas técnicas, no órdenes. El reporte de aciertos del dashboard mide qué ocurre primero: toca Objetivo (acierto) o Stop (fallo), con tope de 48 h, y usa solo las señales con confianza mayor a 65/100.');
  lineas.push('Radar automático de Predictor · revisión cada 15 minutos · no es asesoría financiera ni promesa de rendimiento.');

  return lineas.join('\n');
}

function contador() {
  return { senales: 0, aciertos: 0, fallos: 0, empates: 0, sinDatos: 0, sinCierre: 0 };
}

function contadorBase() {
  return { aciertos: 0, fallos: 0, sinCierre: 0 };
}

function reporteInicial(ahora = Date.now()) {
  const porTramo = {};
  for (const tramo of TRAMOS_FUERZA) porTramo[tramo.id] = contador();
  return {
    ok: true,
    version: VERSION_REPORTE,
    criterio: CRITERIO,
    topeHoras: TOPE_HORAS,
    umbralConfianza: CONFIANZA_MINIMA,
    muestraMinimaTramo: MIN_MUESTRA_TRAMO,
    actualizado: new Date(ahora).toISOString(),
    desde: new Date(ahora).toISOString(),
    totales: contador(),
    porPar: {},
    porConfianza: {},
    porTramo,
    lineaBase: Object.assign({ nombre: 'Siempre compra' }, contadorBase()),
    pendientes: [],
    abiertas: {},
    enCurso: [],
    ultimas: [],
    tramos: [],
    resumen: {}
  };
}

function abrirPrediccion(lectura, ahora) {
  return {
    simbolo: lectura.simbolo,
    accion: lectura.accion,
    etiqueta: lectura.etiqueta,
    confianza: lectura.confianza || 'media',
    fuerza: lectura.fuerza,
    precio: lectura.precio,
    entrada: lectura.entrada,
    stop: lectura.stop,
    objetivo: lectura.objetivo,
    velaHora: lectura.velaHora,
    abiertaEn: new Date(ahora).toISOString()
  };
}

function normalizarReporte(previo, ahora) {
  const abiertasPrevias = previo && previo.abiertas
    && typeof previo.abiertas === 'object' && !Array.isArray(previo.abiertas)
    ? previo.abiertas
    : null;
  if (!previo || previo.version !== VERSION_REPORTE || previo.criterio !== CRITERIO
    || previo.topeHoras !== TOPE_HORAS || previo.umbralConfianza !== CONFIANZA_MINIMA) {
    const r = reporteInicial(ahora);
    // El cambio de criterio reinicia las cifras, pero las predicciones abiertas
    // que controla el radar se conservan para no reenviar un par abierto.
    if (abiertasPrevias && Object.keys(abiertasPrevias).length) {
      r.abiertas = abiertasPrevias;
      r.enCurso = Object.keys(abiertasPrevias).sort();
    }
    return r;
  }
  const r = previo;
  r.ok = true;
  r.muestraMinimaTramo = MIN_MUESTRA_TRAMO;
  r.totales = Object.assign(contador(), r.totales || {});
  r.porPar = r.porPar && typeof r.porPar === 'object' ? r.porPar : {};
  r.porConfianza = r.porConfianza && typeof r.porConfianza === 'object' ? r.porConfianza : {};
  r.porTramo = r.porTramo && typeof r.porTramo === 'object' ? r.porTramo : {};
  for (const tramo of TRAMOS_FUERZA) {
    r.porTramo[tramo.id] = Object.assign(contador(), r.porTramo[tramo.id] || {});
  }
  r.lineaBase = Object.assign({ nombre: 'Siempre compra' }, contadorBase(), r.lineaBase || {});
  r.pendientes = Array.isArray(r.pendientes) ? r.pendientes : [];
  r.ultimas = Array.isArray(r.ultimas) ? r.ultimas : [];
  if (!r.abiertas || typeof r.abiertas !== 'object' || Array.isArray(r.abiertas)) {
    r.abiertas = {};
    // Migración: las señales que ya estaban abiertas antes de una regla nueva
    // quedan como predicciones en curso.
    for (const senal of r.pendientes) {
      if (!senal || !senal.simbolo) continue;
      r.abiertas[senal.simbolo] = Object.assign(abrirPrediccion({
        simbolo: senal.simbolo,
        accion: senal.accion,
        etiqueta: senal.etiqueta,
        confianza: senal.confianza,
        fuerza: senal.fuerza,
        precio: senal.precioEntrada,
        entrada: senal.entrada,
        stop: senal.stop,
        objetivo: senal.objetivo,
        velaHora: senal.velaHora
      }, ahora), { idOriginal: senal.id || null });
    }
  }
  r.enCurso = Array.isArray(r.enCurso) ? r.enCurso : [];
  if (!r.desde) r.desde = new Date(ahora).toISOString();
  return r;
}

function asegurarContador(mapa, clave) {
  if (!mapa[clave]) mapa[clave] = contador();
  else mapa[clave] = Object.assign(contador(), mapa[clave]);
  return mapa[clave];
}

function sumar(reporte, senal, campo) {
  const clave = {
    acierto: 'aciertos',
    fallo: 'fallos',
    empate: 'empates',
    sinCierre: 'sinCierre'
  }[campo] || campo;
  reporte.totales[clave] += 1;
  asegurarContador(reporte.porPar, senal.simbolo)[clave] += 1;
  asegurarContador(reporte.porConfianza, senal.confianza || 'media')[clave] += 1;
  if (senal.tramo) asegurarContador(reporte.porTramo, senal.tramo)[clave] += 1;
}

function sumarBase(reporte, resultado) {
  const clave = { acierto: 'aciertos', fallo: 'fallos', sinCierre: 'sinCierre' }[resultado];
  if (!clave) return;
  if (!reporte.lineaBase) {
    reporte.lineaBase = Object.assign({ nombre: 'Siempre compra' }, contadorBase());
  }
  reporte.lineaBase[clave] = (Number(reporte.lineaBase[clave]) || 0) + 1;
}

function actualizarUltima(reporte, senal) {
  const igual = reporte.ultimas.find((u) => u.id === senal.id);
  if (!igual) return;
  const base = [igual.base, senal.base].find((b) => b && b.estado !== 'pendiente')
    || senal.base || igual.base;
  Object.assign(igual, senal);
  if (base) igual.base = base;
}

function evaluarPendientes(reporte, velasPorPar, ahora) {
  const restantes = [];
  for (const senal of reporte.pendientes) {
    const velaHora = Number(senal.velaHora);
    const stop = Number(senal.stop);
    const objetivo = Number(senal.objetivo);
    const tope = Number(senal.tope) || (velaHora + VELA_MS + TOPE_MS);
    const nivelesValidos = Number.isFinite(velaHora)
      && Number.isFinite(stop) && Number.isFinite(objetivo);

    if (nivelesValidos) {
      const toque = primerToque(
        velasPorPar.get(senal.simbolo) || [],
        velaHora,
        senal.accion,
        stop,
        objetivo,
        velaHora + TOPE_MS
      );
      if (toque) {
        const resultado = toque.nivel === 'objetivo' ? 'acierto' : 'fallo';
        senal.estado = 'cerrada';
        senal.resultado = resultado;
        senal.nivelSalida = toque.nivel;
        senal.precioSalida = toque.nivel === 'objetivo' ? objetivo : stop;
        senal.velaSalida = toque.vela.hora;
        senal.evaluadoEn = new Date(ahora).toISOString();
        sumar(reporte, senal, resultado);
        actualizarUltima(reporte, senal);
        continue;
      }
    }

    if (ahora >= tope) {
      senal.estado = 'cerrada';
      senal.resultado = 'sinCierre';
      senal.nivelSalida = 'sinCierre';
      senal.precioSalida = null;
      senal.velaSalida = null;
      senal.evaluadoEn = new Date(ahora).toISOString();
      sumar(reporte, senal, 'sinCierre');
      actualizarUltima(reporte, senal);
      continue;
    }
    restantes.push(senal);
  }
  reporte.pendientes = restantes;
}

function evaluarBase(reporte, velasPorPar, ahora) {
  const vistos = new Set();
  const ocurrencias = [...(reporte.ultimas || []), ...(reporte.pendientes || [])];
  for (const senal of ocurrencias) {
    if (!senal || !senal.id || vistos.has(senal.id)) continue;
    vistos.add(senal.id);

    let base = senal.base;
    if (!base) {
      const niveles = nivelesBase(senal);
      if (!niveles) continue;
      base = {
        estado: 'pendiente',
        resultado: null,
        stop: niveles.stop,
        objetivo: niveles.objetivo,
        nivelSalida: null,
        precioSalida: null,
        velaSalida: null,
        evaluadoEn: null
      };
      for (const copia of ocurrencias) {
        if (copia && copia.id === senal.id) copia.base = base;
      }
    }
    if (base.estado !== 'pendiente') {
      for (const copia of ocurrencias) {
        if (copia && copia.id === senal.id) copia.base = base;
      }
      continue;
    }

    const velaHora = Number(senal.velaHora);
    const tope = velaHora + VELA_MS + TOPE_MS;
    const toque = primerToque(
      velasPorPar.get(senal.simbolo) || [],
      velaHora,
      'comprar',
      Number(base.stop),
      Number(base.objetivo),
      velaHora + TOPE_MS
    );
    let resultado = null;
    if (toque) {
      resultado = toque.nivel === 'objetivo' ? 'acierto' : 'fallo';
      base.nivelSalida = toque.nivel;
      base.precioSalida = toque.nivel === 'objetivo' ? Number(base.objetivo) : Number(base.stop);
      base.velaSalida = toque.vela.hora;
    } else if (ahora >= tope) {
      resultado = 'sinCierre';
      base.nivelSalida = 'sinCierre';
    }
    if (resultado) {
      base.estado = 'cerrada';
      base.resultado = resultado;
      base.evaluadoEn = new Date(ahora).toISOString();
      sumarBase(reporte, resultado);
      for (const copia of ocurrencias) {
        if (copia && copia.id === senal.id) copia.base = base;
      }
    }
  }
}

function evaluarAbiertas(reporte, velasPorPar) {
  for (const [simbolo, prediccion] of Object.entries(reporte.abiertas || {})) {
    if (!prediccion) {
      delete reporte.abiertas[simbolo];
      continue;
    }
    const stop = Number(prediccion.stop);
    const objetivo = Number(prediccion.objetivo);
    if (!Number.isFinite(stop) || !Number.isFinite(objetivo)) continue;
    const toque = primerToque(
      velasPorPar.get(simbolo) || [],
      Number(prediccion.velaHora),
      prediccion.accion,
      stop,
      objetivo
    );
    if (!toque) continue;
    // El mapa de abiertas controla el reenvío en Telegram: no tiene tope de
    // tiempo, igual que antes de este cambio. Si una misma vela toca Stop y
    // Objetivo, se cierra como Stop (criterio conservador).
    delete reporte.abiertas[simbolo];
  }
}

function registrarAbiertas(reporte, lecturas, enCurso, ahora) {
  for (const lectura of ordenarLecturas(lecturas)) {
    if (!esPrediccion(lectura)) continue;
    if (enCurso.has(lectura.simbolo)) continue;
    if (!Number.isFinite(lectura.velaHora)) continue;
    if (!Number.isFinite(Number(lectura.stop)) || !Number.isFinite(Number(lectura.objetivo))) continue;
    reporte.abiertas[lectura.simbolo] = abrirPrediccion(lectura, ahora);
  }
}

function agregarSenales(reporte, lecturas, enCurso = new Set()) {
  for (const lectura of ordenarLecturas(lecturas)) {
    // Solo entran al reporte las predicciones con fuerza mayor a 65/100.
    if (!esPrediccion(lectura)) continue;
    if (enCurso.has(lectura.simbolo)) continue;
    if (!Number.isFinite(lectura.velaHora)) continue;
    if (reporte.pendientes.some((p) => p.simbolo === lectura.simbolo && p.accion === lectura.accion)) continue;

    const baseNiveles = nivelesBase({
      precioEntrada: lectura.precio,
      stop: lectura.stop,
      objetivo: lectura.objetivo
    });
    const tramo = tramoDeFuerza(lectura.fuerza);
    const senal = {
      id: lectura.simbolo + '|' + lectura.accion + '|' + lectura.velaHora,
      simbolo: lectura.simbolo,
      accion: lectura.accion,
      etiqueta: lectura.etiqueta,
      puntuacion: lectura.puntuacion,
      fuerza: lectura.fuerza,
      confianza: lectura.confianza || 'media',
      precioEntrada: lectura.precio,
      entrada: lectura.entrada,
      stop: lectura.stop,
      objetivo: lectura.objetivo,
      velaHora: lectura.velaHora,
      tramo: tramo ? tramo.id : null,
      tope: lectura.velaHora + VELA_MS + TOPE_MS,
      estado: 'pendiente',
      resultado: null,
      nivelSalida: null,
      precioSalida: null,
      velaSalida: null,
      evaluadoEn: null,
      base: baseNiveles ? {
        estado: 'pendiente',
        resultado: null,
        stop: baseNiveles.stop,
        objetivo: baseNiveles.objetivo,
        nivelSalida: null,
        precioSalida: null,
        velaSalida: null,
        evaluadoEn: null
      } : null
    };

    if (reporte.pendientes.some((p) => p.id === senal.id)) continue;

    reporte.pendientes.push(senal);
    reporte.ultimas.push(senal);
    if (reporte.pendientes.length > MAX_PENDIENTES) reporte.pendientes.splice(0, reporte.pendientes.length - MAX_PENDIENTES);
    if (reporte.ultimas.length > MAX_ULTIMAS) reporte.ultimas.splice(0, reporte.ultimas.length - MAX_ULTIMAS);
    sumar(reporte, senal, 'senales');
  }
}

function enriquecerContador(contadorCrudo) {
  const c = Object.assign(contador(), contadorCrudo || {});
  const aciertos = Number(c.aciertos) || 0;
  const fallos = Number(c.fallos) || 0;
  const muestra = aciertos + fallos;
  return Object.assign({}, c, {
    cerradas: muestra,
    muestra,
    tasa: muestra > 0 ? Number((aciertos / muestra * 100).toFixed(1)) : null,
    intervalo: intervaloWilson(aciertos, muestra)
  });
}

function enriquecer(mapa) {
  const salida = {};
  for (const [clave, c] of Object.entries(mapa || {})) {
    salida[clave] = enriquecerContador(c);
  }
  return salida;
}

function enriquecerLineaBase(lineaBase) {
  const b = Object.assign({ nombre: 'Siempre compra' }, contadorBase(), lineaBase || {});
  const aciertos = Number(b.aciertos) || 0;
  const fallos = Number(b.fallos) || 0;
  const muestra = aciertos + fallos;
  return Object.assign({}, b, {
    nombre: 'Siempre compra',
    muestra,
    tasa: muestra > 0 ? Number((aciertos / muestra * 100).toFixed(1)) : null,
    intervalo: intervaloWilson(aciertos, muestra)
  });
}

function construirTramos(reporte) {
  return TRAMOS_FUERZA.map((tramo) => {
    const c = reporte.porTramo && reporte.porTramo[tramo.id]
      ? reporte.porTramo[tramo.id]
      : contador();
    const enriquecido = enriquecerContador(c);
    return Object.assign({
      id: tramo.id,
      etiqueta: tramo.etiqueta,
      desde: tramo.desde,
      hasta: tramo.hasta
    }, enriquecido, {
      suficiente: enriquecido.muestra >= MIN_MUESTRA_TRAMO
    });
  });
}

function calcularResumen(reporte) {
  const t = reporte.totales;
  const muestra = (Number(t.aciertos) || 0) + (Number(t.fallos) || 0);
  return {
    senales: t.senales,
    aciertos: t.aciertos,
    fallos: t.fallos,
    sinCierre: Number(t.sinCierre) || 0,
    empates: Number(t.empates) || 0,
    sinDatos: Number(t.sinDatos) || 0,
    cerradas: muestra,
    pendientes: reporte.pendientes.length,
    muestra,
    tasa: muestra > 0 ? Number((Number(t.aciertos) / muestra * 100).toFixed(1)) : null,
    intervalo: intervaloWilson(Number(t.aciertos) || 0, muestra)
  };
}

function actualizarReporte(previo, scan, ahora = Date.now()) {
  const reporte = normalizarReporte(previo, ahora);
  const velasPorPar = scan.velasPorPar || new Map();
  // La línea base se evalúa antes de cerrar las señales del sistema para que
  // una señal que cierra ahora conserve el estado de su base (actualizarUltima
  // copia la señal pendiente sobre la última).
  evaluarBase(reporte, velasPorPar, ahora);
  evaluarPendientes(reporte, velasPorPar, ahora);
  evaluarAbiertas(reporte, velasPorPar);
  const enCurso = new Set(Object.keys(reporte.abiertas || {}));
  agregarSenales(reporte, scan.lecturas || [], enCurso);
  registrarAbiertas(reporte, scan.lecturas || [], enCurso, ahora);
  reporte.enCurso = Array.from(enCurso).sort();
  reporte.actualizado = new Date(ahora).toISOString();
  reporte.porPar = enriquecer(reporte.porPar);
  reporte.porConfianza = enriquecer(reporte.porConfianza);
  reporte.tramos = construirTramos(reporte);
  reporte.lineaBase = enriquecerLineaBase(reporte.lineaBase);
  reporte.resumen = calcularResumen(reporte);
  return reporte;
}

async function cargarReporte() {
  if (!ARCHIVO_REPORTE) return null;
  try {
    return JSON.parse(await readFile(ARCHIVO_REPORTE, 'utf8'));
  } catch (error) {
    return null;
  }
}

async function guardarReporte(reporte) {
  if (!ARCHIVO_REPORTE) return;
  await mkdir(ESTADO_DIR, { recursive: true });
  await writeFile(ARCHIVO_REPORTE, JSON.stringify(reporte, null, 2) + '\n', 'utf8');
}

function dividirTexto(texto, maximo = 3800) {
  if (texto.length <= maximo) return [texto];
  const partes = [];
  let actual = '';
  for (const linea of texto.split('\n')) {
    if (actual && actual.length + 1 + linea.length > maximo) {
      partes.push(actual);
      actual = linea;
    } else {
      actual = actual ? actual + '\n' + linea : linea;
    }
  }
  if (actual) partes.push(actual);
  return partes;
}

async function enviarTelegram(texto, destino = CHAT_ID, opciones = {}) {
  if (!TOKEN || !destino) {
    throw new Error('faltan TELEGRAM_BOT_TOKEN o el chat de destino');
  }
  for (const parte of dividirTexto(texto)) {
    let respuesta;
    try {
      respuesta = await fetch('https://api.telegram.org/bot' + TOKEN + '/sendMessage', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chat_id: destino,
          text: parte,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
          // En canales/grupos Telegram bloquea reenvío, guardado, copia y
          // captura (según el cliente). En el privado del dueño se envía aparte.
          protect_content: Boolean(opciones.protegido),
          disable_notification: Boolean(opciones.silencioso)
        }),
        signal: AbortSignal.timeout(20000)
      });
    } catch (e) {
      throw new Error('no se pudo conectar con Telegram: ' + limpiar(e.message, 120));
    }
    const cuerpo = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok || !cuerpo.ok) {
      throw new Error('Telegram rechazó el envío: ' + limpiar(cuerpo.description || ('HTTP ' + respuesta.status), 160));
    }
  }
}

function formatoDuracionMs(ms) {
  if (ms === null || ms === undefined) return '—';
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 60 * 1000) return '0 min';
  if (n < 60 * 60 * 1000) return Math.max(1, Math.round(n / (60 * 1000))) + ' min';
  return (n / (60 * 60 * 1000)).toFixed(1).replace('.', ',') + ' h';
}

function contadorEstrategia() {
  return {
    senales: 0, objetivos: 0, stops: 0, cierresRsi: 0, sinCierre: 0,
    nCierreMs: 0, sumaCierreMs: 0, nObjetivoMs: 0, sumaObjetivoMs: 0
  };
}

function reporteInicialEstrategias(ahora = Date.now(), historicoBotsito = null) {
  const variantes = {};
  for (const e of ESTRATEGIAS_RSI) {
    variantes[e.id] = Object.assign(contadorEstrategia(), {
      nombre: e.nombre,
      etiqueta: e.etiqueta,
      pares: e.pares.length
    });
  }
  return {
    ok: true,
    version: VERSION_REPORTE_ESTRATEGIAS,
    criterio: CRITERIO_ESTRATEGIAS,
    topeHoras: TOPE_HORAS,
    actualizado: new Date(ahora).toISOString(),
    desde: new Date(ahora).toISOString(),
    variantes,
    abiertas: {},
    ultimas: [],
    historicoBotsito: historicoBotsito || null
  };
}

function normalizarReporteEstrategias(previo, ahora) {
  if (!previo || previo.version !== VERSION_REPORTE_ESTRATEGIAS || previo.criterio !== CRITERIO_ESTRATEGIAS) {
    return reporteInicialEstrategias(ahora, previo || null);
  }
  const r = previo;
  r.ok = true;
  r.variantes = r.variantes && typeof r.variantes === 'object' ? r.variantes : {};
  for (const e of ESTRATEGIAS_RSI) {
    r.variantes[e.id] = Object.assign(contadorEstrategia(),
      r.variantes[e.id] || {}, {
        nombre: e.nombre,
        etiqueta: e.etiqueta,
        pares: e.pares.length
      });
  }
  r.abiertas = r.abiertas && typeof r.abiertas === 'object' ? r.abiertas : {};
  r.ultimas = Array.isArray(r.ultimas) ? r.ultimas : [];
  if (!('historicoBotsito' in r)) r.historicoBotsito = null;
  if (!r.desde) r.desde = new Date(ahora).toISOString();
  return r;
}

function enriquecerEstrategias(reporte) {
  for (const e of ESTRATEGIAS_RSI) {
    const v = reporte.variantes[e.id];
    v.abiertas = Object.keys(reporte.abiertas || {})
      .filter((k) => k.startsWith(e.id + '|')).length;
    v.cerradas = (Number(v.objetivos) || 0) + (Number(v.stops) || 0) + (Number(v.cierresRsi) || 0);
    v.tiempoPromedioCierreMs = v.nCierreMs > 0 ? v.sumaCierreMs / v.nCierreMs : null;
    v.tiempoPromedioObjetivoMs = v.nObjetivoMs > 0 ? v.sumaObjetivoMs / v.nObjetivoMs : null;
  }
}

function agregarSenalesEstrategias(reporte, lecturas) {
  let nuevas = 0;
  for (const lectura of lecturas || []) {
    if (!lectura || lectura.accion !== 'comprar') continue;
    const variante = reporte.variantes[lectura.variante];
    if (!variante) continue;
    const clave = lectura.variante + '|' + lectura.simbolo;
    if (reporte.abiertas[clave]) continue;
    if (reporte.ultimas.some((u) => u.id === lectura.id)) continue;
    const senal = Object.assign({}, lectura, {
      estado: 'pendiente',
      resultado: null,
      precioEntrada: Number(lectura.precio),
      precioSalida: null,
      gananciaPct: null,
      horaCierre: null,
      velaSalida: null,
      tiempoMs: null,
      cerradaEn: null
    });
    reporte.abiertas[clave] = senal;
    reporte.ultimas.push(senal);
    variante.senales += 1;
    nuevas += 1;
  }
  if (reporte.ultimas.length > MAX_ULTIMAS) {
    reporte.ultimas.splice(0, reporte.ultimas.length - MAX_ULTIMAS);
  }
  return nuevas;
}

function aplicarCierreEstrategia(posicion, resultado, precioSalida, vela, ahora) {
  const tiempoMs = resultado !== 'sinCierre' && vela
    ? Math.max(0, Number(vela.hora) - Number(posicion.velaEntrada || (posicion.velaHora + VELA_MS)))
    : null;
  const entrada = Number(posicion.precioEntrada !== undefined ? posicion.precioEntrada : posicion.precio);
  const salida = precioSalida === null || precioSalida === undefined ? NaN : Number(precioSalida);
  posicion.estado = 'cerrada';
  posicion.resultado = resultado;
  posicion.precioSalida = precioSalida;
  posicion.gananciaPct = resultado !== 'sinCierre' && Number.isFinite(entrada) && entrada > 0 && Number.isFinite(salida)
    ? (salida / entrada - 1) * 100
    : null;
  // En RSI la salida se conoce al cierre de la vela; en TP/SL la vela solo
  // identifica el intervalo, no el minuto intrabar exacto.
  posicion.horaCierre = resultado !== 'sinCierre' && vela
    ? new Date(Number(vela.hora) + (resultado === 'cierreRsi' ? VELA_MS : 0)).toISOString()
    : null;
  posicion.velaSalida = vela ? vela.hora : null;
  posicion.tiempoMs = tiempoMs;
  posicion.cerradaEn = new Date(ahora).toISOString();
  return tiempoMs;
}

function sincronizarUltima(reporte, posicion) {
  const copia = (reporte.ultimas || []).find((u) => u && u.id === posicion.id);
  if (!copia || copia === posicion) return;
  for (const campo of ['estado', 'resultado', 'precioEntrada', 'precioSalida', 'gananciaPct',
    'horaCierre', 'velaSalida', 'tiempoMs', 'cerradaEn']) {
    copia[campo] = posicion[campo];
  }
}

function cerrarEstrategia(reporte, posicion, resultado, precioSalida, vela, ahora) {
  const v = reporte.variantes[posicion.variante];
  if (!v) return;
  const tiempoMs = aplicarCierreEstrategia(posicion, resultado, precioSalida, vela, ahora);
  if (resultado === 'objetivo') v.objetivos += 1;
  else if (resultado === 'stop') v.stops += 1;
  else if (resultado === 'cierreRsi') v.cierresRsi += 1;
  else if (resultado === 'sinCierre') v.sinCierre += 1;
  if (resultado !== 'sinCierre' && tiempoMs !== null) {
    v.nCierreMs += 1;
    v.sumaCierreMs += tiempoMs;
  }
  if (resultado === 'objetivo' && tiempoMs !== null) {
    v.nObjetivoMs += 1;
    v.sumaObjetivoMs += tiempoMs;
  }
  sincronizarUltima(reporte, posicion);
  delete reporte.abiertas[posicion.variante + '|' + posicion.simbolo];
}

function buscarCierreEstrategia(posicion, scan, ahora) {
  const velas = (scan.velasPorPar && scan.velasPorPar.get(posicion.simbolo)) || [];
  const rsiSerie = (scan.rsiPorPar && scan.rsiPorPar.get(posicion.simbolo)) || [];
  for (let i = 0; i < velas.length; i += 1) {
    const vela = velas[i];
    if (Number(vela.hora) <= Number(posicion.velaHora)) continue;
    if (posicion.stop !== null && posicion.stop !== undefined
      && Number.isFinite(Number(posicion.stop)) && Number(vela.bajo) <= Number(posicion.stop)) {
      return { resultado: 'stop', precio: Number(posicion.stop), vela };
    }
    if (posicion.objetivo !== null && posicion.objetivo !== undefined
      && Number.isFinite(Number(posicion.objetivo)) && Number(vela.alto) >= Number(posicion.objetivo)) {
      return { resultado: 'objetivo', precio: Number(posicion.objetivo), vela };
    }
    if (Number.isFinite(Number(rsiSerie[i])) && Number(rsiSerie[i]) > SALIDA_RSI_ESTRATEGIAS) {
      return { resultado: 'cierreRsi', precio: Number(vela.cierre), vela };
    }
  }
  const tope = Number(posicion.velaHora) + VELA_MS + TOPE_MS;
  if (ahora >= tope) return { resultado: 'sinCierre', precio: null, vela: null };
  return null;
}

function evaluarAbiertasEstrategias(reporte, scan, ahora) {
  for (const posicion of Object.values(reporte.abiertas || {})) {
    if (!posicion || posicion.estado !== 'pendiente') continue;
    const cierre = buscarCierreEstrategia(posicion, scan, ahora);
    if (cierre) cerrarEstrategia(reporte, posicion, cierre.resultado, cierre.precio, cierre.vela, ahora);
  }
}

function repararUltimasEstrategias(reporte, scan, ahora) {
  const abiertas = new Set(Object.keys(reporte.abiertas || {}));
  for (const senal of reporte.ultimas || []) {
    if (!senal) continue;
    if (senal.estado === 'cerrada') {
      if (!senal.horaCierre && senal.velaSalida !== null && senal.velaSalida !== undefined) {
        senal.horaCierre = new Date(Number(senal.velaSalida) +
          (senal.resultado === 'cierreRsi' ? VELA_MS : 0)).toISOString();
      }
      continue;
    }
    if (senal.estado !== 'pendiente') continue;
    const clave = senal.variante + '|' + senal.simbolo;
    if (abiertas.has(clave)) continue;
    const cierre = buscarCierreEstrategia(senal, scan, ahora);
    if (!cierre) continue;
    aplicarCierreEstrategia(senal, cierre.resultado, cierre.precio, cierre.vela, ahora);
  }
}

function actualizarReporteEstrategias(previo, scan, ahora = Date.now()) {
  const reporte = normalizarReporteEstrategias(previo, ahora);
  evaluarAbiertasEstrategias(reporte, scan, ahora);
  repararUltimasEstrategias(reporte, scan, ahora);
  reporte.nuevasSenales = agregarSenalesEstrategias(reporte, scan.lecturas || []);
  enriquecerEstrategias(reporte);
  reporte.actualizado = new Date(ahora).toISOString();
  return reporte;
}

function construirMensajeEstrategias(lecturas, reporte, P, ahora) {
  const lineas = [];
  lineas.push('Predictor');
  lineas.push('');
  const abiertas = Object.values(reporte.abiertas || {})
    .sort((a, b) => String(a.variante).localeCompare(String(b.variante))
      || String(a.simbolo).localeCompare(String(b.simbolo)));
  for (const e of ESTRATEGIAS_RSI) {
    const v = reporte.variantes[e.id] || {};
    const items = abiertas.filter((s) => s.variante === e.id);
    lineas.push(e.nombre + ' · ' + e.pares.length + ' pares · ' +
      items.length + ' abiertas (LONG)');
    lineas.push('Tiempo prom. cierre: ' + formatoDuracionMs(v.tiempoPromedioCierreMs));
    if (!items.length) {
      lineas.push('Sin señales abiertas.');
    } else {
      const filas = items.map((s) => {
        const entrada = Number(s.precioEntrada !== undefined ? s.precioEntrada : s.precio);
        const tpPct = e.tpPct !== null && e.tpPct !== undefined
          ? e.tpPct
          : (e.id === 'rsi_sl3' ? 0.012 : 0);
        const tp = s.objetivo !== null && s.objetivo !== undefined
          ? Number(s.objetivo)
          : entrada * (1 + tpPct);
        const sl = s.stop !== null && s.stop !== undefined
          ? Number(s.stop)
          : entrada * (1 - (e.slPct || 0));
        const base = String(s.simbolo).padEnd(10, ' ') + ' · 🔵 Entrada ' + P.Formato.precio(entrada) +
          ' · 🟢 TP ' + P.Formato.precio(tp);
        return base + (e.id === 'rsi_sl3' ? ' - 🔴 SL ' + P.Formato.precio(sl) : '');
      });
      lineas.push('<pre>' + escaparHtml(filas.join('\n')) + '</pre>');
    }
    lineas.push('');
  }
  lineas.push('El tiempo promedio se calcula con las señales reales ya cerradas del radar; «—» indica que aún no hay cierres.');
  lineas.push('No es asesoría financiera ni promesa de rendimiento. El radar no ejecuta órdenes.');
  return lineas.join('\n');
}

async function escanearEstrategias(ahora = Date.now()) {
  const P = await cargarPanel();
  if (!P) throw new Error('no se pudo cargar el motor de Predictor Cripto');
  const pares = P.PARES.filter((p) => PARES_ESTRATEGIAS.includes(String(p).replace('/', '')));
  const velasPorPar = new Map();
  const rsiPorPar = new Map();
  const errores = [];
  const lecturas = [];
  await mapaLimite(pares, 4, async (simbolo) => {
    try {
      const base = await P.Datos.pedirVelas(simbolo, MARCO, 220);
      const velas = cortarVelaEnCurso(base.velas || []);
      if (velas.length < 60) throw new Error('sin velas suficientes de ' + MARCO);
      const ultima = velas[velas.length - 1];
      if (!Number.isFinite(ultima.hora) || ahora - ultima.hora > 2 * 60 * 60 * 1000) {
        throw new Error('datos atrasados: la última vela no es reciente');
      }
      const serie = P.Ind.rsi(velas.map((v) => v.cierre), 12);
      const rsiValor = serie[serie.length - 1];
      velasPorPar.set(simbolo, velas);
      rsiPorPar.set(simbolo, serie);
      if (!Number.isFinite(rsiValor) || !(rsiValor < ENTRADA_RSI_ESTRATEGIAS)) return;
      const baseSinBarra = String(simbolo).replace('/', '');
      const precio = Number(ultima.cierre);
      for (const e of ESTRATEGIAS_RSI) {
        if (!e.pares.includes(baseSinBarra)) continue;
        const stop = e.slPct ? precio * (1 - e.slPct) : null;
        const objetivo = e.tpPct ? precio * (1 + e.tpPct) : null;
        lecturas.push({
          id: e.id + '|' + simbolo + '|' + ultima.hora,
          variante: e.id,
          simbolo,
          accion: 'comprar',
          etiqueta: 'Comprar',
          rsi: Number(rsiValor),
          precio,
          entrada: [precio, precio],
          stop,
          objetivo,
          velaHora: Number(ultima.hora),
          velaEntrada: Number(ultima.hora) + VELA_MS,
          tope: Number(ultima.hora) + VELA_MS + TOPE_MS
        });
      }
    } catch (error) {
      errores.push({ simbolo, error: limpiar(error && error.message ? error.message : error, 160) });
    }
  });
  return {
    lecturas: lecturas.sort((a, b) => String(a.variante).localeCompare(String(b.variante))
      || String(a.simbolo).localeCompare(String(b.simbolo))),
    velasPorPar,
    rsiPorPar,
    errores,
    totalPares: pares.length,
    ahora
  };
}

async function principal() {
  const ahora = Date.now();
  const P = await cargarPanel();
  if (!P) throw new Error('no se pudo cargar el motor de Predictor Cripto');

  const scan = await escanearEstrategias(ahora);
  if (!scan.velasPorPar.size) {
    throw new Error('no hubo datos para calcular las señales RSI de los pares positivos');
  }

  const reportePrevio = await cargarReporte();
  const reporte = actualizarReporteEstrategias(reportePrevio, scan, ahora);
  await guardarReporte(reporte);

  const mensaje = construirMensajeEstrategias(scan.lecturas, reporte, P, ahora);
  const resumen = Object.fromEntries(ESTRATEGIAS_RSI.map((e) => {
    const v = reporte.variantes[e.id] || {};
    return [e.id, {
      senales: v.senales, abiertas: v.abiertas, objetivos: v.objetivos,
      stops: v.stops, cierresRsi: v.cierresRsi, sinCierre: v.sinCierre,
      tiempoPromedioCierreMs: v.tiempoPromedioCierreMs,
      tiempoPromedioObjetivoMs: v.tiempoPromedioObjetivoMs
    }];
  }));

  if (!ESTADO_DIR) {
    console.error('Aviso: RADAR_ESTADO_DIR no está definido; no se guardó el reporte.');
  }
  console.log('Reporte RSI 25/40: ' + JSON.stringify(resumen));
  console.log('Señales nuevas: ' + reporte.nuevasSenales);

  if (!reporte.nuevasSenales) {
    console.log('Sin señales nuevas RSI 25/40; no se envía mensaje de Telegram.');
    if (DRY) console.log(mensaje);
    return;
  }

  if (DRY) {
    console.log(mensaje);
    console.log('\n[DRY_RUN] mensaje no enviado (' + mensaje.length + ' caracteres)');
    return;
  }

  // Las predicciones no deben poder copiarse ni reenviarse desde Telegram.
  // protect_content se aplica también al chat privado y a la copia del dueño.
  const proteger = true;
  await enviarTelegram(mensaje, CHAT_ID, { protegido: proteger });
  console.log('Mensaje enviado a Telegram · ' + mensaje.length + ' caracteres' +
    (proteger ? ' · contenido protegido' : ''));

  if (OWNER_CHAT_ID && OWNER_CHAT_ID !== CHAT_ID) {
    await enviarTelegram(mensaje, OWNER_CHAT_ID, { protegido: true, silencioso: true });
    console.log('Copia privada para el dueño enviada con protección.');
  }
}

const esPrincipal = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esPrincipal) {
  principal().catch((e) => {
    console.error('Radar de Telegram:', limpiar(e.message, 400));
    process.exitCode = 1;
  });
}

export {
  CONFIANZA_MINIMA,
  CRITERIO,
  VERSION_REPORTE,
  VERSION_REPORTE_ESTRATEGIAS,
  CRITERIO_ESTRATEGIAS,
  ESTRATEGIAS_RSI,
  PARES_ESTRATEGIAS,
  TOPE_HORAS,
  MIN_MUESTRA_TRAMO,
  TRAMOS_FUERZA,
  PARAMETROS,
  MARCO,
  actualizarReporte,
  actualizarReporteEstrategias,
  construirMensaje,
  construirMensajeEstrategias,
  escanearPares,
  escanearEstrategias,
  ordenarLecturas,
  reporteInicial,
  reporteInicialEstrategias,
  calcularResumen,
  intervaloWilson
};
