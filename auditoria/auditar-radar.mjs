// Auditoría de la lógica del reporte del radar de Telegram.
// No toca red, Telegram ni GitHub: prueba el cierre por primer toque de
// objetivo/stop, el tope de 48 h, el reinicio, la línea base y los tramos.
import {
  actualizarReporte,
  actualizarReporteEstrategias,
  construirMensajeEstrategias,
  ESTRATEGIAS_RSI,
  intervaloWilson,
  reporteInicial,
  reporteInicialEstrategias,
  CRITERIO,
  CRITERIO_ESTRATEGIAS,
  VERSION_REPORTE,
  VERSION_REPORTE_ESTRATEGIAS,
  TOPE_HORAS,
  TRAMOS_FUERZA,
  MIN_MUESTRA_TRAMO
} from '../automatizacion/telegram_radar.mjs';

const T0 = Date.UTC(2026, 11, 26, 0, 0, 0);
const VELA = 15 * 60 * 1000;
const HORA = 60 * 60 * 1000;
const TOPE = T0 + VELA + TOPE_HORAS * HORA;

let total = 0;
let fallos = 0;
const nombresFallidos = [];

function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje || 'condición falsa');
}
function igual(real, esperado, mensaje) {
  if (real !== esperado) {
    throw new Error((mensaje || 'valor') + ': esperado ' + JSON.stringify(esperado) + ' y recibido ' + JSON.stringify(real));
  }
}

async function prueba(nombre, fn) {
  total += 1;
  try {
    await fn();
    console.log('  [OK] ' + nombre);
  } catch (error) {
    fallos += 1;
    nombresFallidos.push(nombre + ': ' + (error && error.message ? error.message : error));
    console.log('  [FALLO] ' + nombre + ' → ' + (error && error.message ? error.message : error));
  }
}

function vela(hora, alto, bajo, cierre) {
  return {
    hora,
    apertura: cierre,
    alto,
    bajo,
    cierre: cierre === undefined ? (alto + bajo) / 2 : cierre
  };
}

function lectura(simbolo, accion, fuerza, opciones = {}) {
  const precio = opciones.precio === undefined ? 100 : opciones.precio;
  return {
    simbolo,
    accion,
    etiqueta: accion === 'comprar' ? 'Comprar' : 'Vender',
    puntuacion: 50,
    fuerza,
    confianza: 'alta',
    precio,
    entrada: [precio * 0.99, precio * 1.01],
    stop: opciones.stop === undefined ? (accion === 'comprar' ? precio * 0.99 : precio * 1.01) : opciones.stop,
    objetivo: opciones.objetivo === undefined ? (accion === 'comprar' ? precio * 1.02 : precio * 0.98) : opciones.objetivo,
    velaHora: opciones.velaHora === undefined ? T0 : opciones.velaHora
  };
}

function agregar(lecturas, ahora = T0 + VELA) {
  return actualizarReporte(null, { lecturas, velasPorPar: new Map() }, ahora);
}

function evaluar(reporte, velas, ahora) {
  return actualizarReporte(reporte, { lecturas: [], velasPorPar: new Map(Object.entries(velas || {})) }, ahora);
}

await prueba('intervalo de Wilson y encabezado versionado del reporte', () => {
  const ic = intervaloWilson(4, 14);
  afirmar(ic && ic.confianza === 95, 'IC 95');
  afirmar(Math.abs(ic.minimo - 11.7) < 0.15, 'límite inferior de 4/14');
  afirmar(Math.abs(ic.maximo - 54.6) < 0.15, 'límite superior de 4/14');
  igual(intervaloWilson(0, 0), null, 'sin muestra no hay intervalo');
  const r = reporteInicial(T0);
  igual(r.version, VERSION_REPORTE, 'versión');
  igual(r.criterio, CRITERIO, 'criterio');
  igual(r.topeHoras, TOPE_HORAS, 'tope de horas');
  igual(r.muestraMinimaTramo, MIN_MUESTRA_TRAMO, 'mínimo por tramo');
  igual(r.totales.sinCierre, 0, 'contador sin cierre');
  igual(r.lineaBase.nombre, 'Siempre compra', 'línea base');
  igual(r.tramos.length, 0, 'tramos se calculan al actualizar');
});

await prueba('una compra que toca el objetivo primero es acierto por TP/stop', () => {
  let r = agregar([lectura('AAA/USDT', 'comprar', 72)]);
  r = evaluar(r, {
    'AAA/USDT': [
      vela(T0 + VELA, 102.5, 99.5),
      vela(T0 + 2 * VELA, 103.5, 101)
    ]
  }, T0 + VELA + 2 * HORA);
  igual(r.totales.aciertos, 1, 'aciertos');
  igual(r.totales.fallos, 0, 'fallos');
  igual(r.resumen.muestra, 1, 'muestra');
  igual(r.resumen.tasa, 100, 'tasa');
  igual(r.ultimas[0].resultado, 'acierto', 'resultado');
  igual(r.ultimas[0].nivelSalida, 'objetivo', 'nivel de salida');
  igual(r.resumen.intervalo && r.resumen.intervalo.confianza, 95, 'intervalo en el resumen');
});

await prueba('una compra que toca el stop primero es fallo', () => {
  let r = agregar([lectura('BBB/USDT', 'comprar', 68)]);
  r = evaluar(r, {
    'BBB/USDT': [vela(T0 + VELA, 100.5, 98.5)]
  }, T0 + VELA + 2 * HORA);
  igual(r.totales.aciertos, 0, 'aciertos');
  igual(r.totales.fallos, 1, 'fallos');
  igual(r.resumen.tasa, 0, 'tasa');
  igual(r.ultimas[0].nivelSalida, 'stop', 'nivel de salida');
  igual(r.ultimas[0].precioSalida, 99, 'precio del stop');
});

await prueba('una venta que toca el objetivo es acierto y su línea base pierde', () => {
  let r = agregar([lectura('CCC/USDT', 'vender', 85)]);
  r = evaluar(r, {
    'CCC/USDT': [vela(T0 + VELA, 100.5, 97.5)]
  }, T0 + VELA + 2 * HORA);
  igual(r.totales.aciertos, 1, 'acierto de la venta');
  igual(r.ultimas[0].nivelSalida, 'objetivo', 'objetivo de la venta');
  igual(r.lineaBase.muestra, 1, 'muestra de la base');
  igual(r.lineaBase.fallos, 1, 'la base siempre compra pierde');
  igual(r.lineaBase.aciertos, 0, 'la base no acierta');
  igual(r.lineaBase.tasa, 0, 'tasa de la base');
});

await prueba('si una vela toca objetivo y stop, se cierra como stop', () => {
  let r = agregar([lectura('DDD/USDT', 'comprar', 90)]);
  r = evaluar(r, {
    'DDD/USDT': [vela(T0 + VELA, 102.5, 98.5)]
  }, T0 + VELA + 2 * HORA);
  igual(r.ultimas[0].resultado, 'fallo', 'resultado conservador');
  igual(r.ultimas[0].nivelSalida, 'stop', 'stop primero por criterio conservador');
  igual(r.totales.fallos, 1, 'fallo contado');
});

await prueba('el toque del objetivo después de una hora también cierra la señal', () => {
  let r = agregar([lectura('EEE/USDT', 'comprar', 73)]);
  r = evaluar(r, {
    'EEE/USDT': [
      vela(T0 + VELA, 100.5, 99.5),
      vela(T0 + 2 * HORA, 100.4, 99.8),
      vela(T0 + 3 * HORA, 102.2, 100.1)
    ]
  }, T0 + VELA + 4 * HORA);
  igual(r.ultimas[0].resultado, 'acierto', 'acierto fuera de la hora');
  igual(r.ultimas[0].nivelSalida, 'objetivo', 'nivel');
  igual(r.resumen.muestra, 1, 'muestra');
});

await prueba('sin tocar ningún nivel queda pendiente y a las 48 h pasa a sin cierre', () => {
  let r = agregar([lectura('FFF/USDT', 'comprar', 70)]);
  r = evaluar(r, {
    'FFF/USDT': [
      vela(T0 + VELA, 100.8, 99.6),
      vela(T0 + 24 * HORA, 101.2, 99.9)
    ]
  }, TOPE - 1);
  igual(r.ultimas[0].estado, 'pendiente', 'sigue pendiente');
  igual(r.resumen.pendientes, 1, 'pendiente en resumen');
  igual(r.resumen.muestra, 0, 'sin muestra');
  r = evaluar(r, {}, TOPE);
  igual(r.ultimas[0].resultado, 'sinCierre', 'sin cierre al tope');
  igual(r.resumen.pendientes, 0, 'ya no pendiente');
  igual(r.resumen.muestra, 0, 'sin muestra por vencimiento');
  igual(r.resumen.tasa, null, 'sin tasa');
  igual(r.resumen.sinCierre, 1, 'sin cierre contado');
  igual(r.lineaBase.sinCierre, 1, 'base también sin cierre');
  igual(r.resumen.intervalo, null, 'sin intervalo');
});

await prueba('los tramos de fuerza separan aciertos, fallos y pendientes; la base de compra coincide', () => {
  let r = agregar([
    lectura('AAA/USDT', 'comprar', 66),
    lectura('BBB/USDT', 'comprar', 68),
    lectura('CCC/USDT', 'comprar', 72),
    lectura('DDD/USDT', 'comprar', 88)
  ]);
  r = evaluar(r, {
    'AAA/USDT': [vela(T0 + VELA, 102.5, 99.5)],
    'BBB/USDT': [vela(T0 + VELA, 100.5, 98.5)],
    'CCC/USDT': [vela(T0 + VELA, 102.5, 99.5)],
    'DDD/USDT': [vela(T0 + VELA, 100.5, 99.5)]
  }, T0 + VELA + 2 * HORA);
  igual(r.tramos.length, TRAMOS_FUERZA.length, 'tres tramos');
  const [bajo, medio, alto] = r.tramos;
  igual(bajo.id, '66-70', 'tramo bajo');
  igual(bajo.muestra, 2, 'muestra 66-70');
  igual(bajo.aciertos, 1, 'aciertos 66-70');
  igual(bajo.fallos, 1, 'fallos 66-70');
  igual(bajo.tasa, 50, 'tasa 66-70');
  igual(bajo.suficiente, false, 'muestra insuficiente con 2');
  igual(medio.id, '71-80', 'tramo medio');
  igual(medio.muestra, 1, 'muestra 71-80');
  igual(medio.tasa, 100, 'tasa 71-80');
  igual(alto.id, '81-100', 'tramo alto');
  igual(alto.muestra, 0, 'muestra 81-100');
  igual(alto.suficiente, false, 'sin muestra suficiente');
  igual(r.lineaBase.muestra, 3, 'base resuelta en las compras');
  igual(r.lineaBase.aciertos, 2, 'base aciertos');
  igual(r.lineaBase.fallos, 1, 'base fallos');
  igual(r.totales.senales, 4, 'cuatro señales nuevas');
  igual(r.resumen.pendientes, 1, 'un pendiente');
});

await prueba('un estado guardado y recargado conserva la línea base pendiente', () => {
  let r = agregar([lectura('GGG/USDT', 'vender', 71)]);
  r = evaluar(r, {
    'GGG/USDT': [vela(T0 + VELA, 101.2, 99.5)]
  }, T0 + VELA + 2 * HORA);
  igual(r.totales.fallos, 1, 'el sistema cierra por stop');
  afirmar(r.ultimas[0].base && r.ultimas[0].base.estado === 'pendiente', 'la base sigue pendiente');
  const guardado = JSON.parse(JSON.stringify(r));
  igual(guardado.lineaBase.aciertos, 0, 'base sin aciertos antes de la recarga');
  const r2 = evaluar(guardado, {
    'GGG/USDT': [
      vela(T0 + VELA, 101.2, 99.5),
      vela(T0 + 3 * HORA, 102.5, 100.5)
    ]
  }, T0 + VELA + 4 * HORA);
  igual(r2.ultimas[0].base.resultado, 'acierto', 'la base acierta después');
  igual(r2.lineaBase.aciertos, 1, 'acierto de base contado una vez');
  igual(r2.lineaBase.fallos, 0, 'sin fallo de base');
  igual(r2.totales.fallos, 1, 'el fallo del sistema no se duplica');
  igual(r2.totales.aciertos, 0, 'el sistema no suma acierto');
});

await prueba('un tramo muestra tasa e intervalo cuando alcanza la muestra mínima', () => {
  const previo = reporteInicial(T0);
  previo.porTramo['66-70'] = {
    senales: 10,
    aciertos: 4,
    fallos: 6,
    empates: 0,
    sinDatos: 0,
    sinCierre: 1
  };
  const r = actualizarReporte(previo, { lecturas: [], velasPorPar: new Map() }, T0 + VELA);
  const tramo = r.tramos.find((t) => t.id === '66-70');
  igual(tramo.muestra, 10, 'muestra del tramo');
  igual(tramo.tasa, 40, 'tasa del tramo');
  igual(tramo.suficiente, true, 'muestra suficiente con 10');
  afirmar(tramo.intervalo && tramo.intervalo.confianza === 95, 'intervalo del tramo');
  igual(r.tramos.find((t) => t.id === '71-80').suficiente, false, 'sin muestra no es suficiente');
});

await prueba('al cambiar el criterio se reinician las cifras pero se conservan las abiertas', () => {
  const anterior = {
    ok: true,
    version: 1,
    horizonteMin: 60,
    umbralConfianza: 65,
    actualizado: '2026-12-25T00:00:00.000Z',
    desde: '2026-12-25T00:00:00.000Z',
    totales: { senales: 15, aciertos: 4, fallos: 9, empates: 1, sinDatos: 0 },
    porPar: {},
    porConfianza: {},
    pendientes: [{ id: 'BTC/USDT|comprar|1', simbolo: 'BTC/USDT' }],
    abiertas: {
      'BTC/USDT': {
        simbolo: 'BTC/USDT',
        accion: 'comprar',
        etiqueta: 'Comprar',
        confianza: 'alta',
        fuerza: 72,
        precio: 100,
        entrada: [99, 101],
        stop: 99,
        objetivo: 102,
        velaHora: T0,
        abiertaEn: '2026-12-25T00:00:00.000Z'
      }
    },
    enCurso: ['BTC/USDT'],
    ultimas: [{ id: 'BTC/USDT|comprar|1', simbolo: 'BTC/USDT', estado: 'cerrada', resultado: 'acierto' }],
    resumen: { tasa: 28.6 }
  };
  const r = actualizarReporte(anterior, {
    lecturas: [lectura('ETH/USDT', 'comprar', 74, { velaHora: T0 + VELA })],
    velasPorPar: new Map()
  }, T0 + 2 * VELA);
  igual(r.version, VERSION_REPORTE, 'nueva versión');
  igual(r.criterio, CRITERIO, 'nuevo criterio');
  igual(r.totales.senales, 1, 'solo la señal nueva cuenta');
  igual(r.ultimas.length, 1, 'historial anterior descartado');
  afirmar(r.abiertas['BTC/USDT'], 'la predicción abierta se conserva');
  igual(r.ultimas.filter((s) => s.simbolo === 'BTC/USDT').length, 0,
    'la señal vieja no entra al nuevo reporte');
  afirmar(r.abiertas['ETH/USDT'], 'la nueva señal también queda abierta para Telegram');
  igual(r.desde, new Date(T0 + 2 * VELA).toISOString(), 'nuevo inicio del reporte');
});

await prueba('el reporte RSI 25/40 abre y cierra por objetivo, stop y RSI con tiempos reales', () => {
  const velas = new Map();
  const rsis = new Map();
  const scan = (lecturas) => ({ lecturas, velasPorPar: velas, rsiPorPar: rsis });
  const nueva = (simbolo, variante, extra) => Object.assign({
    id: variante + '|' + simbolo + '|' + T0,
    variante, simbolo, accion: 'comprar', rsi: 22, precio: 100,
    stop: null, objetivo: null, velaHora: T0, velaEntrada: T0 + VELA
  }, extra || {});

  let r = reporteInicialEstrategias(T0);
  igual(r.version, VERSION_REPORTE_ESTRATEGIAS, 'versión RSI');
  igual(r.criterio, CRITERIO_ESTRATEGIAS, 'criterio RSI');
  igual(ESTRATEGIAS_RSI.length, 2, 'dos variantes');

  const tp = nueva('AAA/USDT', 'rsi_tp12', { objetivo: 101.2 });
  const sl = nueva('BBB/USDT', 'rsi_sl3', { stop: 97 });
  r = actualizarReporteEstrategias(null, scan([tp]), T0 + VELA);
  igual(r.variantes.rsi_tp12.abiertas, 1, 'TP abierta');
  r = actualizarReporteEstrategias(r, scan([sl]), T0 + VELA);
  igual(r.variantes.rsi_sl3.abiertas, 1, 'SL abierta');
  // Simula un ciclo guardado/recargado: abiertas y ultimas dejan de compartir objeto.
  r = JSON.parse(JSON.stringify(r));
  velas.set('AAA/USDT', [vela(T0 + VELA, 102.5, 99.5, 101.7)]);
  velas.set('BBB/USDT', [vela(T0 + VELA, 100.5, 96.5, 97)]);
  rsis.set('AAA/USDT', [45]);
  rsis.set('BBB/USDT', [20]);
  r = actualizarReporteEstrategias(r, scan([]), T0 + VELA + HORA);
  igual(r.variantes.rsi_tp12.objetivos, 1, 'cierre por objetivo');
  igual(r.variantes.rsi_sl3.stops, 1, 'cierre por stop');
  igual(r.variantes.rsi_tp12.tiempoPromedioObjetivoMs, 0, 'tiempo al objetivo');
  igual(r.variantes.rsi_tp12.tiempoPromedioCierreMs, 0, 'tiempo de cierre');
  const tpCerrada = r.ultimas.find((u) => u.simbolo === 'AAA/USDT' && u.variante === 'rsi_tp12');
  igual(tpCerrada.precioEntrada, 100, 'precio de entrada TP');
  igual(tpCerrada.precioSalida, 101.2, 'precio de salida TP');
  afirmar(Math.abs(tpCerrada.gananciaPct - 1.2) < 1e-9, 'ganancia TP');
  igual(tpCerrada.tiempoMs, 0, 'duración TP');
  igual(tpCerrada.horaCierre, new Date(T0 + VELA).toISOString(), 'hora de cierre TP');
  const slCerrada = r.ultimas.find((u) => u.simbolo === 'BBB/USDT' && u.variante === 'rsi_sl3');
  igual(slCerrada.precioEntrada, 100, 'precio de entrada SL');
  igual(slCerrada.precioSalida, 97, 'precio de salida SL');
  afirmar(Math.abs(slCerrada.gananciaPct + 3) < 1e-9, 'pérdida SL');

  const rsi = nueva('CCC/USDT', 'rsi_tp12', { objetivo: 101.2 });
  r = actualizarReporteEstrategias(r, scan([rsi]), T0 + VELA);
  r = JSON.parse(JSON.stringify(r));
  velas.set('CCC/USDT', [vela(T0 + VELA, 100.5, 99.8, 100.2)]);
  rsis.set('CCC/USDT', [45]);
  r = actualizarReporteEstrategias(r, scan([]), T0 + VELA + HORA);
  igual(r.variantes.rsi_tp12.cierresRsi, 1, 'cierre por RSI');
  const rsiCerrada = r.ultimas.find((u) => u.simbolo === 'CCC/USDT');
  igual(rsiCerrada.precioEntrada, 100, 'precio de entrada RSI');
  igual(rsiCerrada.precioSalida, 100.2, 'precio de salida RSI');
  afirmar(Math.abs(rsiCerrada.gananciaPct - 0.2) < 1e-9, 'ganancia RSI');
  igual(rsiCerrada.horaCierre, new Date(T0 + 2 * VELA).toISOString(), 'hora de cierre RSI');
  delete rsiCerrada.horaCierre;
  r = actualizarReporteEstrategias(r, scan([]), T0 + 3 * VELA);
  igual(r.ultimas.find((u) => u.simbolo === 'CCC/USDT').horaCierre,
    new Date(T0 + 2 * VELA).toISOString(), 'backfill de hora de cierre');
});

await prueba('el mensaje RSI muestra tiempo promedio y ya no usa Botsito', () => {
  let r = reporteInicialEstrategias(T0);
  const s = {
    id: 'rsi_tp12|AAA/USDT|' + T0, variante: 'rsi_tp12', simbolo: 'AAA/USDT',
    accion: 'comprar', rsi: 22, precio: 100, stop: null, objetivo: 101.2,
    velaHora: T0, velaEntrada: T0 + VELA
  };
  const sl = {
    id: 'rsi_sl3|BBB/USDT|' + T0, variante: 'rsi_sl3', simbolo: 'BBB/USDT',
    accion: 'comprar', rsi: 22, precio: 100, stop: 97, objetivo: null,
    velaHora: T0, velaEntrada: T0 + VELA
  };
  r = actualizarReporteEstrategias(null, { lecturas: [s, sl], velasPorPar: new Map(), rsiPorPar: new Map() }, T0 + VELA);
  const m = construirMensajeEstrategias([], r, { Formato: { precio: (x) => Number(x).toFixed(2) } }, T0);
  afirmar(m.startsWith('Predictor\n\n'), 'título Predictor');
  afirmar(m.includes('TP 1,2 % sin SL · 17 pares · 1 abiertas (LONG)'), 'variante TP LONG');
  afirmar(m.includes('SL 3 % sin TP · 13 pares · 1 abiertas (LONG)'), 'variante SL LONG');
  afirmar(m.includes('Tiempo prom. cierre'), 'tiempo promedio');
  afirmar(m.includes('🔵 Entrada 100.00') && m.includes('🟢 TP 101.20'), 'entrada azul y TP verde');
  afirmar(m.includes('🔴 SL 97.00'), 'SL rojo');
  afirmar(m.includes('🟢 TP 101.20') && m.includes('🔴 SL 97.00'), 'TP y SL en el bloque SL');
  afirmar(!m.includes('Botsito'), 'sin Botsito');
});

console.log('\n' + '─'.repeat(52));
console.log('Auditoría del radar: ' + (total - fallos) + '/' + total + ' pruebas en verde');
if (fallos) {
  console.log('Fallos: ' + fallos);
  for (const detalle of nombresFallidos) console.log(' · ' + detalle);
}
console.log('─'.repeat(52));
process.exit(fallos ? 1 : 0);
