// Radar automático de Predictor: escanea los 20 pares del panel con Botsito,
// ordena las señales por confianza, las envía a Telegram y guarda un reporte
// de aciertos para el dashboard. Se ejecuta desde GitHub Actions (cada 15
// minutos o a mano).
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
const HORIZONTE_MIN = 60;
const HORIZONTE_MS = HORIZONTE_MIN * 60 * 1000;
const VELA_MS = 15 * 60 * 1000;
const MAX_ULTIMAS = 60;
const MAX_PENDIENTES = 200;
const HORAS_ESPERA_SIN_DATOS = 6;
const CONFIANZA_MINIMA = 65;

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
  lineas.push('Comprar/Vender son lecturas técnicas, no órdenes. El reporte de aciertos del dashboard usa solo las señales con confianza mayor a 65/100.');
  lineas.push('Radar automático de Predictor · revisión cada 15 minutos · no es asesoría financiera ni promesa de rendimiento.');

  return lineas.join('\n');
}

function contador() {
  return { senales: 0, aciertos: 0, fallos: 0, empates: 0, sinDatos: 0 };
}

function reporteInicial(ahora = Date.now()) {
  return {
    ok: true,
    version: 1,
    horizonteMin: HORIZONTE_MIN,
    umbralConfianza: CONFIANZA_MINIMA,
    actualizado: new Date(ahora).toISOString(),
    desde: new Date(ahora).toISOString(),
    totales: contador(),
    porPar: {},
    porConfianza: {},
    pendientes: [],
    abiertas: {},
    enCurso: [],
    ultimas: [],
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
  if (!previo || previo.version !== 1 || previo.horizonteMin !== HORIZONTE_MIN
    || previo.umbralConfianza !== CONFIANZA_MINIMA) {
    return reporteInicial(ahora);
  }
  const r = previo;
  r.ok = true;
  r.totales = Object.assign(contador(), r.totales || {});
  r.porPar = r.porPar && typeof r.porPar === 'object' ? r.porPar : {};
  r.porConfianza = r.porConfianza && typeof r.porConfianza === 'object' ? r.porConfianza : {};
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
  const clave = { acierto: 'aciertos', fallo: 'fallos', empate: 'empates' }[campo] || campo;
  reporte.totales[clave] += 1;
  asegurarContador(reporte.porPar, senal.simbolo)[clave] += 1;
  asegurarContador(reporte.porConfianza, senal.confianza || 'media')[clave] += 1;
}

function actualizarUltima(reporte, senal) {
  const igual = reporte.ultimas.find((u) => u.id === senal.id);
  if (igual) Object.assign(igual, senal);
}

function evaluarPendientes(reporte, velasPorPar, ahora) {
  const restantes = [];
  for (const senal of reporte.pendientes) {
    if (ahora < senal.vence) {
      restantes.push(senal);
      continue;
    }
    const velas = velasPorPar.get(senal.simbolo) || [];
    const horaObjetivo = senal.velaHora + HORIZONTE_MIN * 60 * 1000;
    const velaObjetivo = velas.find((v) => v.hora === horaObjetivo);

    if (!velaObjetivo) {
      if (ahora > senal.vence + HORAS_ESPERA_SIN_DATOS * 60 * 60 * 1000) {
        senal.estado = 'cerrada';
        senal.resultado = 'sinDatos';
        senal.evaluadoEn = new Date(ahora).toISOString();
        sumar(reporte, senal, 'sinDatos');
        actualizarUltima(reporte, senal);
      } else {
        restantes.push(senal);
      }
      continue;
    }

    const cierre = velaObjetivo.cierre;
    let resultado;
    if (cierre === senal.precioEntrada) resultado = 'empate';
    else if ((senal.accion === 'comprar' && cierre > senal.precioEntrada)
      || (senal.accion === 'vender' && cierre < senal.precioEntrada)) resultado = 'acierto';
    else resultado = 'fallo';

    senal.estado = 'cerrada';
    senal.resultado = resultado;
    senal.precioCierre = cierre;
    senal.evaluadoEn = new Date(ahora).toISOString();
    sumar(reporte, senal, resultado);
    actualizarUltima(reporte, senal);
  }
  reporte.pendientes = restantes;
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
    const velas = velasPorPar.get(simbolo) || [];
    for (const vela of velas) {
      if (!(vela.hora > prediccion.velaHora)) continue;
      const alto = Number(vela.alto);
      const bajo = Number(vela.bajo);
      let tocada = false;
      if (prediccion.accion === 'comprar') {
        if (bajo <= stop) tocada = true;
        else if (alto >= objetivo) tocada = true;
      } else {
        if (alto >= stop) tocada = true;
        else if (bajo <= objetivo) tocada = true;
      }
      if (tocada) {
        // Si una misma vela toca Stop y Objetivo, se cierra como Stop
        // (criterio conservador).
        delete reporte.abiertas[simbolo];
        break;
      }
    }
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
      vence: lectura.velaHora + VELA_MS + HORIZONTE_MS,
      estado: 'pendiente',
      resultado: null,
      precioCierre: null,
      evaluadoEn: null
    };

    if (reporte.pendientes.some((p) => p.id === senal.id)) continue;

    reporte.pendientes.push(senal);
    reporte.ultimas.push(senal);
    if (reporte.pendientes.length > MAX_PENDIENTES) reporte.pendientes.splice(0, reporte.pendientes.length - MAX_PENDIENTES);
    if (reporte.ultimas.length > MAX_ULTIMAS) reporte.ultimas.splice(0, reporte.ultimas.length - MAX_ULTIMAS);
    sumar(reporte, senal, 'senales');
  }
}

function enriquecer(mapa) {
  const salida = {};
  for (const [clave, c] of Object.entries(mapa || {})) {
    const cerradas = c.aciertos + c.fallos + c.empates;
    salida[clave] = Object.assign({}, c, {
      cerradas,
      tasa: cerradas > 0 ? Number((c.aciertos / cerradas * 100).toFixed(1)) : null
    });
  }
  return salida;
}

function calcularResumen(reporte) {
  const t = reporte.totales;
  const cerradas = t.aciertos + t.fallos + t.empates;
  const pendientes = reporte.pendientes.length;
  return {
    senales: t.senales,
    aciertos: t.aciertos,
    fallos: t.fallos,
    empates: t.empates,
    sinDatos: t.sinDatos,
    cerradas,
    pendientes,
    tasa: cerradas > 0 ? Number((t.aciertos / cerradas * 100).toFixed(1)) : null
  };
}

function actualizarReporte(previo, scan, ahora = Date.now()) {
  const reporte = normalizarReporte(previo, ahora);
  const velasPorPar = scan.velasPorPar || new Map();
  evaluarPendientes(reporte, velasPorPar, ahora);
  evaluarAbiertas(reporte, velasPorPar);
  const enCurso = new Set(Object.keys(reporte.abiertas || {}));
  agregarSenales(reporte, scan.lecturas || [], enCurso);
  registrarAbiertas(reporte, scan.lecturas || [], enCurso, ahora);
  reporte.enCurso = Array.from(enCurso).sort();
  reporte.actualizado = new Date(ahora).toISOString();
  reporte.resumen = calcularResumen(reporte);
  reporte.porPar = enriquecer(reporte.porPar);
  reporte.porConfianza = enriquecer(reporte.porConfianza);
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

async function principal() {
  const ahora = Date.now();
  const P = await cargarPanel();
  if (!P) throw new Error('no se pudo cargar el motor de Predictor Cripto');

  const scan = await escanearPares(ahora);
  if (!scan.lecturas.length) {
    throw new Error('no hubo datos para calcular las señales de los 20 pares');
  }

  const reportePrevio = await cargarReporte();
  const reporte = actualizarReporte(reportePrevio, scan, ahora);
  await guardarReporte(reporte);

  const mensaje = construirMensaje(scan.lecturas, {
    totalPares: scan.totalPares,
    errores: scan.errores,
    enCurso: reporte.enCurso
  }, P, ahora);
  const resumen = reporte.resumen;

  if (!ESTADO_DIR) {
    console.error('Aviso: RADAR_ESTADO_DIR no está definido; no se guardó el reporte de aciertos.');
  }
  console.log('Reporte de aciertos: ' + JSON.stringify(resumen));

  const hayPredicciones = (scan.lecturas || []).some(esPrediccion);
  if (!hayPredicciones) {
    console.log('Sin predicciones con confianza mayor a 65/100; no se envía mensaje de Telegram.');
    if (DRY) console.log(mensaje);
    return;
  }

  if (DRY) {
    console.log(mensaje);
    console.log('\n[DRY_RUN] mensaje no enviado (' + mensaje.length + ' caracteres)');
    return;
  }

  const proteger = esChatGrupal(CHAT_ID);
  await enviarTelegram(mensaje, CHAT_ID, { protegido: proteger });
  console.log('Mensaje enviado a Telegram · ' + mensaje.length + ' caracteres' +
    (proteger ? ' · contenido protegido' : ''));

  if (OWNER_CHAT_ID && OWNER_CHAT_ID !== CHAT_ID) {
    await enviarTelegram(mensaje, OWNER_CHAT_ID, { protegido: false, silencioso: true });
    console.log('Copia privada para el dueño enviada sin protección (para poder copiarla).');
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
  HORIZONTE_MIN,
  PARAMETROS,
  MARCO,
  actualizarReporte,
  construirMensaje,
  escanearPares,
  ordenarLecturas,
  reporteInicial,
  calcularResumen
};
