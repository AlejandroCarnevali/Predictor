// Radar automático de Predictor: calcula la predicción de Predictor Cripto y
// las lecturas/señales de los bots de Predictor Automático, y las envía a
// Telegram. Se ejecuta desde GitHub Actions (cada 15 minutos o a mano).
//
// Variables de entorno:
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID  secretos de GitHub; nunca en el repo.
//   PREDICTOR_AUTOMATICO_DIR              ruta al repo Predictor Automático.
//   DRY_RUN=1                             muestra el mensaje sin enviarlo.
//
// Uso local (PowerShell):
//   $env:TELEGRAM_BOT_TOKEN='...'; $env:TELEGRAM_CHAT_ID='...'
//   $env:PREDICTOR_AUTOMATICO_DIR='..\predictor-automatico'
//   node automatizacion\telegram_radar.mjs
//
// No ejecuta órdenes ni consulta cuentas de Binance: solo datos públicos del
// mercado y las reglas técnicas del producto.

import { spawn } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AUTO_DIR = path.resolve(
  process.env.PREDICTOR_AUTOMATICO_DIR || path.join(ROOT, '..', 'predictor-automatico')
);
const TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const CHAT_ID = (process.env.TELEGRAM_CHAT_ID || '').trim();
const DRY = process.env.DRY_RUN === '1';
const PYTHON = process.env.PREDICTOR_PYTHON || 'python';

// Valores por defecto que usa el panel de Predictor Cripto.
const WEB_SIMBOLO = process.env.PREDICTOR_TELEGRAM_SIMBOLO || 'BTC/USDT';
const WEB_MARCO = process.env.PREDICTOR_TELEGRAM_MARCO || '15m';
const WEB_ESTRATEGIA = process.env.PREDICTOR_TELEGRAM_ESTRATEGIA || 'bb';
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

function parBonito(simbolo) {
  const s = String(simbolo || '').toUpperCase();
  for (const cotizacion of ['USDT', 'USDC', 'FDUSD', 'BUSD', 'BTC', 'ETH', 'BNB']) {
    if (s.length > cotizacion.length && s.endsWith(cotizacion)) {
      return s.slice(0, -cotizacion.length) + '/' + cotizacion;
    }
  }
  return s || '—';
}

function etiquetaSesgo(direccion) {
  if (direccion === 'alza') return 'Sesgo alcista';
  if (direccion === 'baja') return 'Sesgo bajista';
  return 'Rango lateral';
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

async function predecirWeb() {
  const P = await cargarPanel();
  if (!P) throw new Error('no se pudo cargar el motor de Predictor Cripto');

  const [base, tendenciaHora, tendenciaCuatro, miedoRespuesta] = await Promise.all([
    P.Datos.pedirVelas(WEB_SIMBOLO, WEB_MARCO, 500),
    P.Datos.pedirVelas(WEB_SIMBOLO, '1h', 220).then((r) => (r.velas.length ? P.Motor.tendencia(r.velas, 20, 50) : null)),
    P.Datos.pedirVelas(WEB_SIMBOLO, '4h', 220).then((r) => (r.velas.length ? P.Motor.tendencia(r.velas, 20, 50) : null)),
    fetch(P.Datos.URL_MIEDO)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
  ]);

  if (!base.velas.length) {
    throw new Error('sin velas de Binance (' + (base.error || 'sin detalle') + ')');
  }

  // La última vela de Binance está en curso; el panel también la descarta.
  const velas = base.velas.length > 2 ? base.velas.slice(0, -1) : base.velas;
  const miedo = miedoRespuesta && miedoRespuesta.data && miedoRespuesta.data[0]
    ? Number(miedoRespuesta.data[0].value)
    : null;

  const resultados = P.calcularSenales(WEB_ESTRATEGIA, velas, PARAMETROS);
  let senal = null;
  for (let i = resultados.senales.length - 1; i >= 0; i -= 1) {
    if (resultados.senales[i] && resultados.senales[i].accion !== 'NONE') {
      senal = resultados.senales[i];
      break;
    }
  }
  const indicadores = P.Motor.medirIndicadores(velas, PARAMETROS, resultados.metricas);
  const diagnostico = P.Motor.diagnosticar({
    simbolo: WEB_SIMBOLO,
    marco: WEB_MARCO,
    velas,
    senal,
    indicadores,
    tendencias: { hora: tendenciaHora, cuatro: tendenciaCuatro },
    miedo,
    volumenRelativo: indicadores.volumenRelativo
  });

  const ultima = velas[velas.length - 1];
  const niveles = P.calcularNiveles(
    ultima.cierre,
    diagnostico.direccion === 'baja' ? 'SHORT' : 'LONG',
    PARAMETROS.tp,
    PARAMETROS.sl
  );
  const soporteResistencia = P.soporteResistencia(velas, 50);
  const estrategia = P.ESTRATEGIAS.find((e) => e.id === WEB_ESTRATEGIA);

  const lineas = [
    '📊 Predictor Cripto',
    'PAR: ' + WEB_SIMBOLO,
    'Temporalidad: ' + WEB_MARCO,
    etiquetaSesgo(diagnostico.direccion) + ' · Confianza ' + diagnostico.confianza + ' %',
    '',
    diagnostico.texto,
    '',
    'Precio: ' + P.Formato.precio(ultima.cierre),
    'TP: ' + P.Formato.precio(niveles.tp) + ' · SL: ' + P.Formato.precio(niveles.sl),
    'Soporte: ' + P.Formato.precio(soporteResistencia.soporte) +
      ' · Resistencia: ' + P.Formato.precio(soporteResistencia.resistencia),
    '',
    'Señal (' + (estrategia ? estrategia.nombre : WEB_ESTRATEGIA) + '): ' +
      (senal
        ? (senal.accion === 'LONG' ? 'LONG' : 'SHORT') + ' — ' + limpiar(senal.motivo, 160)
        : 'sin disparo'),
    'Última vela: ' + formatoFechaVenezuela(ultima.hora) + ' (hora de Venezuela)',
    'Fuente: ' + (base.fuente || 'Binance')
  ];

  return { ok: true, mensaje: lineas.join('\n') };
}

function ejecutarMotor(args) {
  return new Promise((resolve, reject) => {
    const entorno = { ...process.env };
    delete entorno.TELEGRAM_BOT_TOKEN;
    delete entorno.TELEGRAM_CHAT_ID;
    entorno.PYTHONIOENCODING = 'utf-8';
    if (!entorno.PREDICTOR_LOG_LEVEL) entorno.PREDICTOR_LOG_LEVEL = 'ERROR';

    const proceso = spawn(PYTHON, ['-m', 'predictor_automatico', ...args], {
      cwd: AUTO_DIR,
      env: entorno,
      windowsHide: true
    });
    let salida = '';
    let error = '';
    const temporizador = setTimeout(() => {
      proceso.kill();
      reject(new Error('el motor automático tardó demasiado'));
    }, 120000);

    proceso.stdout.setEncoding('utf8');
    proceso.stderr.setEncoding('utf8');
    proceso.stdout.on('data', (d) => { salida += d; });
    proceso.stderr.on('data', (d) => { error += d; });
    proceso.on('error', (e) => {
      clearTimeout(temporizador);
      reject(e);
    });
    proceso.on('close', (codigo) => {
      clearTimeout(temporizador);
      if (codigo === 0) {
        resolve(salida);
      } else {
        reject(new Error('el motor automático terminó con código ' + codigo + ': ' + limpiar(error.slice(-300), 300)));
      }
    });
  });
}

async function leerBots() {
  const carpeta = path.join(AUTO_DIR, 'config', 'bots');
  const archivos = (await readdir(carpeta)).filter((f) => f.endsWith('.json')).sort();
  const bots = [];
  for (const archivo of archivos) {
    const config = JSON.parse(await readFile(path.join(carpeta, archivo), 'utf8'));
    if (config.enabled === false) continue;
    bots.push({
      nombre: config.name || archivo.replace(/\.json$/, ''),
      simbolo: config.market && config.market.symbol,
      intervalo: config.market && config.market.interval,
      estrategia: config.strategy && config.strategy.key,
      config
    });
  }
  return bots;
}

async function predecirMotor() {
  const bots = await leerBots();
  if (!bots.length) throw new Error('no hay bots habilitados en Predictor Automático');

  // GitHub Actions sale por una región que Binance restringe. El panel web ya
  // usa data-api.binance.vision como respaldo; aquí se preparan copias
  // temporales de los bots apuntando a ese origen público (solo lectura), sin
  // modificar los archivos del repositorio.
  const temporal = await mkdtemp(path.join(tmpdir(), 'predictor-radar-'));
  let lecturas = [];
  let senales = [];
  try {
    for (const bot of bots) {
      const copia = JSON.parse(JSON.stringify(bot.config));
      copia.exchange = Object.assign({}, copia.exchange || {}, {
        testnet: false,
        base_url: 'https://data-api.binance.vision'
      });
      const archivo = path.join(temporal, bot.nombre.replace(/[^A-Za-z0-9._-]/g, '_') + '.json');
      await writeFile(archivo, JSON.stringify(copia), 'utf8');
      bot.archivoConfig = archivo;
    }

    // Botsito se calcula una vez por par/marco y luego se listan las señales de
    // cada bot. Todos los bots del proyecto usan el mismo par de mercado.
    const grupos = new Map();
    for (const bot of bots) {
      const clave = String(bot.simbolo) + '|' + String(bot.intervalo);
      if (!grupos.has(clave)) grupos.set(clave, bot);
    }

    for (const bot of grupos.values()) {
      try {
        const bruto = await ejecutarMotor(['botsito', '--bot', bot.archivoConfig, '--json']);
        const datos = JSON.parse(bruto);
        lecturas.push({ ok: true, bot, datos });
      } catch (e) {
        console.error('Botsito ' + bot.nombre + ':', limpiar(e.message, 300));
        lecturas.push({ ok: false, bot, error: e.message });
      }
    }

    for (const bot of bots) {
      try {
        const bruto = await ejecutarMotor(['signal', '--bot', bot.archivoConfig, '--json']);
        senales.push({ ok: true, bot, datos: JSON.parse(bruto) });
      } catch (e) {
        console.error('Señal ' + bot.nombre + ':', limpiar(e.message, 300));
        senales.push({ ok: false, bot, error: e.message });
      }
    }
  } finally {
    await rm(temporal, { recursive: true, force: true });
  }

  if (!lecturas.some((l) => l.ok) && !senales.some((s) => s.ok)) {
    throw new Error('el motor automático no devolvió lecturas ni señales');
  }

  const lineas = ['🤖 Predictor Automático · lecturas y señales'];
  lineas.push('Lectura Botsito:');
  for (const lectura of lecturas) {
    const bot = lectura.bot;
    if (!lectura.ok) {
      lineas.push('• ' + parBonito(bot.simbolo) + ' ' + bot.intervalo + ' — sin lectura');
      continue;
    }
    const b = lectura.datos;
    const ind = b.indicacion || {};
    const etiqueta = b.etiqueta || ind.etiqueta || b.accion || 'Sin lectura';
    const fuerza = b.fuerza ?? ind.fuerza;
    lineas.push(
      '• ' + parBonito(b.simbolo || bot.simbolo) + ' ' + (b.intervalo || bot.intervalo) +
      ' — ' + etiqueta +
      ' · fuerza ' + (fuerza !== undefined && fuerza !== null ? fuerza : '—') + '/100' +
      ' · dirección ' + (b.direccion || ind.direccion || '—')
    );
    const zona = ind.entrada && ind.entrada.zona;
    if (Array.isArray(zona) && zona.length >= 2) {
      lineas.push(
        '  Entrada: ' + zona[0] + '–' + zona[1] +
        ' · Stop: ' + (ind.stop && ind.stop.precio !== undefined ? ind.stop.precio : '—') +
        ' · Objetivo: ' + (ind.objetivo && ind.objetivo.precio !== undefined ? ind.objetivo.precio : '—')
      );
    }
    lineas.push('');
  }

  lineas.push('Señales por bot:');
  for (const senal of senales) {
    const bot = senal.bot;
    if (!senal.ok) {
      lineas.push('• ' + bot.nombre + ' · ' + bot.intervalo + ' — sin datos');
      continue;
    }
    const s = senal.datos;
    const direccion = s.long ? 'LONG' : s.short ? 'SHORT' : 'sin señal';
    const motivo = direccion !== 'sin señal' && s.reason ? ' — ' + limpiar(s.reason, 150) : '';
    lineas.push('• ' + bot.nombre + ' · ' + (s.interval || bot.intervalo) + ' — ' + direccion + motivo);
  }

  return { ok: true, mensaje: lineas.join('\n') };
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

async function enviarTelegram(texto) {
  if (!TOKEN || !CHAT_ID) {
    throw new Error('faltan TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID');
  }
  for (const parte of dividirTexto(texto)) {
    let respuesta;
    try {
      respuesta = await fetch('https://api.telegram.org/bot' + TOKEN + '/sendMessage', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chat_id: CHAT_ID,
          text: parte,
          disable_web_page_preview: true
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
  let web = null;
  let motor = null;
  const avisos = [];

  try {
    web = await predecirWeb();
  } catch (e) {
    console.error('Predictor Cripto:', limpiar(e.message, 300));
    avisos.push('⚠️ No se pudo calcular la predicción de Predictor Cripto en esta corrida.');
  }

  try {
    motor = await predecirMotor();
  } catch (e) {
    console.error('Predictor Automático:', limpiar(e.message, 300));
    avisos.push('⚠️ No se pudo consultar el motor de Predictor Automático en esta corrida.');
  }

  if (!web && !motor) {
    throw new Error('no hubo datos para enviar');
  }

  const secciones = [];
  if (web) secciones.push(web.mensaje);
  if (motor) secciones.push(motor.mensaje);
  if (avisos.length) secciones.push(avisos.join('\n'));
  secciones.push(
    'Actualizado: ' + formatoFechaVenezuela(Date.now()) + ' (hora de Venezuela)\n' +
    'Radar automático de Predictor · revisión cada 15 minutos · no es asesoría financiera ni promesa de rendimiento.'
  );

  const mensaje = secciones.join('\n\n──────────\n\n');
  if (DRY) {
    console.log(mensaje);
    console.log('\n[DRY_RUN] mensaje no enviado (' + mensaje.length + ' caracteres)');
    return;
  }

  await enviarTelegram(mensaje);
  console.log('Mensaje enviado a Telegram · ' + mensaje.length + ' caracteres');
}

principal().catch((e) => {
  console.error('Radar de Telegram:', limpiar(e.message, 400));
  process.exitCode = 1;
});
