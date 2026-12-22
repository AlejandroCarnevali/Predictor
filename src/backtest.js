/* ============================================================
   Predictor Cripto — motor de backtest.
   Recorre velas cerradas, abre en la apertura siguiente a la señal
   y resuelve la salida con TP/SL, señal contraria o tiempo.
   Todo puro: se puede verificar desde Node sin navegador.
   ============================================================ */
'use strict';

const OPCIONES_BACKTEST = {
  comision: 0.1,        // % por lado
  deslizamiento: 0.02,  // % por lado
  maxVelas: 40,
  salirEnContraria: true,
  tp: 2,
  sl: 1
};

function porcentajeCorto(a, b) { return a > 0 ? ((b - a) / a) * 100 : 0; }

function ejecutarBacktest(velas, senales, opciones) {
  const o = Object.assign({}, OPCIONES_BACKTEST, opciones || {});
  const comision = o.comision / 100;
  const deslizamiento = o.deslizamiento / 100;
  const operaciones = [];
  const curva = [];
  let capital = 100;
  let pico = 100;
  let caidaMaxima = 0;
  let abierta = null;

  if (!velas || velas.length < 3) {
    return {
      operaciones,
      curva: [{ indice: 0, capital }],
      metricas: metricasDe(operaciones, [{ indice: 0, capital }])
    };
  }

  const cerrar = (actual, indice, precioBruto, motivo) => {
    const precioSalida = abierta.direccion === 'LONG'
      ? precioBruto * (1 - deslizamiento)
      : precioBruto * (1 + deslizamiento);
    const bruto = abierta.direccion === 'LONG'
      ? precioSalida / abierta.precio - 1
      : 1 - precioSalida / abierta.precio;
    const neto = (bruto - 2 * comision) * 100;
    capital *= 1 + neto / 100;
    pico = Math.max(pico, capital);
    caidaMaxima = Math.max(caidaMaxima, ((pico - capital) / pico) * 100);
    operaciones.push({
      direccion: abierta.direccion,
      entrada: abierta.precio,
      salida: precioSalida,
      barras: indice - abierta.indice,
      motivo,
      iniciada: abierta.hora,
      cerrada: actual.hora,
      pnl: neto,
      capital
    });
    curva.push({ indice, capital });
    abierta = null;
  };

  for (let i = 0; i < velas.length; i += 1) {
    const vela = velas[i];
    const senal = senales[i];

    if (abierta) {
      if (i <= abierta.indice) continue;
      const tocaStop = abierta.direccion === 'LONG' ? vela.bajo <= abierta.sl : vela.alto >= abierta.sl;
      const tocaObjetivo = abierta.direccion === 'LONG' ? vela.alto >= abierta.tp : vela.bajo <= abierta.tp;
      if (tocaStop) {
        cerrar(vela, i, abierta.sl, 'stop');
        continue;
      }
      if (tocaObjetivo) {
        cerrar(vela, i, abierta.tp, 'objetivo');
        continue;
      }
      const contraria = senal && senal.accion !== 'NONE' && senal.accion !== abierta.direccion;
      if (o.salirEnContraria && contraria) {
        cerrar(vela, i, vela.cierre, 'señal contraria');
        continue;
      }
      if (i - abierta.indice >= o.maxVelas) {
        cerrar(vela, i, vela.cierre, 'tiempo');
        continue;
      }
      continue;
    }

    if (!senal || senal.accion === 'NONE' || i + 1 >= velas.length) continue;

    const siguiente = velas[i + 1];
    const precio = senal.accion === 'LONG'
      ? siguiente.abrir * (1 + deslizamiento)
      : siguiente.abrir * (1 - deslizamiento);
    const niveles = Panel.calcularNiveles(precio, senal.accion, o.tp, o.sl);
    abierta = {
      direccion: senal.accion,
      precio,
      tp: niveles.tp,
      sl: niveles.sl,
      indice: i + 1,
      hora: siguiente.hora
    };
  }

  if (abierta) {
    const ultima = velas[velas.length - 1];
    cerrar(ultima, velas.length - 1, ultima.cierre, 'fin de datos');
  }

  if (!curva.length) curva.push({ indice: 0, capital: 100 });

  return { operaciones, curva, metricas: metricasDe(operaciones, curva) };
}

function metricasDe(operaciones, curva) {
  const total = operaciones.length;
  const ganadoras = operaciones.filter((o) => o.pnl > 0);
  const perdedoras = operaciones.filter((o) => o.pnl <= 0);
  const sumaGanancias = ganadoras.reduce((a, o) => a + o.pnl, 0);
  const sumaPerdidas = Math.abs(perdedoras.reduce((a, o) => a + o.pnl, 0));
  const retorno = curva.length ? curva[curva.length - 1].capital - 100 : 0;
  let pico = curva.length ? curva[0].capital : 100;
  let caida = 0;
  for (const punto of curva) {
    pico = Math.max(pico, punto.capital);
    caida = Math.max(caida, ((pico - punto.capital) / pico) * 100);
  }

  return {
    total,
    ganadoras: ganadoras.length,
    perdedoras: perdedoras.length,
    acierto: total ? (ganadoras.length / total) * 100 : 0,
    factor: sumaPerdidas > 0 ? sumaGanancias / sumaPerdidas : null,
    expectativa: total ? operaciones.reduce((a, o) => a + o.pnl, 0) / total : 0,
    retorno,
    caidaMaxima: caida,
    mejor: total ? Math.max(...operaciones.map((o) => o.pnl)) : 0,
    peor: total ? Math.min(...operaciones.map((o) => o.pnl)) : 0,
    barrasMedia: total ? operaciones.reduce((a, o) => a + o.barras, 0) / total : 0,
    largos: operaciones.filter((o) => o.direccion === 'LONG').length,
    cortos: operaciones.filter((o) => o.direccion === 'SHORT').length
  };
}

function compararEstrategias(velas, parametros, opciones) {
  if (!velas || velas.length < 3) return [];
  return Panel.ESTRATEGIAS.map((estrategia) => {
    const calculo = Panel.calcularSenales(estrategia.id, velas, parametros);
    const corrida = ejecutarBacktest(velas, calculo.senales, {
      ...OPCIONES_BACKTEST,
      tp: parametros.tp,
      sl: parametros.sl,
      ...(opciones || {})
    });
    return {
      id: estrategia.id,
      nombre: estrategia.nombre,
      metricas: corrida.metricas,
      curva: corrida.curva,
      operaciones: corrida.operaciones
    };
  });
}

function mejorPorRetorno(filas) {
  if (!filas || !filas.length) return null;
  return filas.reduce((mejor, fila) => (fila.metricas.retorno > mejor.metricas.retorno ? fila : mejor), filas[0]);
}

const Backtest = {
  OPCIONES: OPCIONES_BACKTEST,
  ejecutar: ejecutarBacktest,
  metricasDe,
  comparar: compararEstrategias,
  mejorPorRetorno,
  porcentajeCorto
};

if (typeof globalThis !== 'undefined') globalThis.Backtest = Backtest;
