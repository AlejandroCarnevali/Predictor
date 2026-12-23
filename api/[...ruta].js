'use strict';

/**
 * API en la nube del Bot automático de Predictor.
 *
 * El motor se ejecuta en GitHub Actions y deja su estado en la rama
 * `automatico-nube` del repositorio Predictor. Esta función solo lee ese
 * estado y conserva la forma que espera `automatico.js` (el mismo contrato
 * del servidor Python local). En esta fase es simulación: no se enciende, no
 * se apaga y no se envían órdenes. La única configuración editable es un par
 * por bot: el panel la guarda directamente en GitHub con el token del dueño.
 */

const ESTADO_URL = process.env.PREDICTOR_AUTOMATICO_ESTADO_URL
  || 'https://raw.githubusercontent.com/AlejandroCarnevali/Predictor/automatico-nube/estado/automatico.json';
const REPORTE_RADAR_URL = process.env.PREDICTOR_TELEGRAM_REPORTE_URL
  || 'https://raw.githubusercontent.com/AlejandroCarnevali/Predictor/telegram-estado/estado/aciertos.json';
const CONFIG_PARES_URL = process.env.PREDICTOR_AUTOMATICO_PARES_URL
  || 'https://raw.githubusercontent.com/AlejandroCarnevali/Predictor/automatico-config/pares.json';
const CACHE_MS = 15000;
let cache = { at: 0, data: null };
let cacheReporte = { at: 0, data: null };
let cachePares = { at: 0, data: null };

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.end(JSON.stringify(payload));
}

function queryOf(req) {
  try {
    return new URL(req.url || '/', 'http://localhost').searchParams;
  } catch (error) {
    return new URLSearchParams();
  }
}

function routeOf(req) {
  try {
    return new URL(req.url || '/', 'http://localhost').pathname
      .replace(/^\/api\/?/, '')
      .replace(/\/+$/, '');
  } catch (error) {
    return '';
  }
}

function bodyOf(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body || '{}'); } catch (error) { body = {}; }
  }
  return body && typeof body === 'object' ? body : {};
}

async function configPares() {
  const ahora = Date.now();
  if (cachePares.data && ahora - cachePares.at < CACHE_MS) return cachePares.data;
  const respuesta = await fetch(CONFIG_PARES_URL + '?t=' + Math.floor(ahora / CACHE_MS), {
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  });
  if (!respuesta.ok) throw new Error('La configuración de pares respondió ' + respuesta.status + '.');
  const datos = await respuesta.json();
  cachePares = { at: ahora, data: datos };
  return datos;
}

async function estadoNube() {
  const ahora = Date.now();
  if (cache.data && ahora - cache.at < CACHE_MS) return cache.data;
  const respuesta = await fetch(ESTADO_URL + '?t=' + Math.floor(ahora / CACHE_MS), {
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  });
  if (!respuesta.ok) throw new Error('El estado de la nube respondió ' + respuesta.status + '.');
  const datos = await respuesta.json();
  cache = { at: ahora, data: datos };
  return datos;
}

async function reporteRadar() {
  const ahora = Date.now();
  if (cacheReporte.data && ahora - cacheReporte.at < CACHE_MS) return cacheReporte.data;
  const respuesta = await fetch(REPORTE_RADAR_URL + '?t=' + Math.floor(ahora / CACHE_MS), {
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  });
  if (!respuesta.ok) throw new Error('El reporte del radar respondió ' + respuesta.status + '.');
  const datos = await respuesta.json();
  cacheReporte = { at: ahora, data: datos };
  return datos;
}

module.exports = async function handler(req, res) {
  const ruta = routeOf(req);
  const consulta = queryOf(req);
  const cuerpo = bodyOf(req);
  const metodo = String(req.method || 'GET').toUpperCase();

  if (ruta === 'salud') {
    return json(res, 200, { ok: true, nube: true, version: 'nube', origen: 'github-actions' });
  }

  if (ruta === 'config') {
    if (metodo !== 'GET') {
      return json(res, 409, { ok: false, error: 'La selección de pares se guarda desde el panel con el token de GitHub del dueño.' });
    }
    try {
      const datos = await configPares();
      return json(res, 200, Object.assign({}, datos, { ok: true, origen: 'automatico-config' }));
    } catch (error) {
      return json(res, 503, {
        ok: false,
        error: 'No se pudo leer la selección de pares del bot automático.'
      });
    }
  }

  if (ruta === 'aciertos') {
    if (metodo !== 'GET') {
      return json(res, 409, { ok: false, error: 'El reporte de aciertos es de solo lectura.' });
    }
    try {
      const datos = await reporteRadar();
      return json(res, 200, Object.assign({}, datos, { ok: true, origen: 'telegram-estado' }));
    } catch (error) {
      return json(res, 503, {
        ok: false,
        error: 'El reporte de aciertos todavía no está disponible. Se actualizará en la próxima corrida del radar.'
      });
    }
  }

  const soloLectura = new Set(['bots', 'resumen', 'cuenta', 'diario', 'botsito', 'backtest', 'motor']);
  const primera = ruta.split('/')[0];
  if (!soloLectura.has(primera) && ruta !== 'motor/iniciar') {
    return json(res, 404, { ok: false, error: 'Ruta del Bot automático no encontrada.' });
  }

  if (metodo !== 'GET' && ruta !== 'backtest' && ruta !== 'botsito') {
    return json(res, 409, {
      ok: false,
      error: 'El Bot automático corre en la nube en simulación y se gestiona automáticamente; no se enciende ni se apaga desde este panel.'
    });
  }

  let estado;
  try {
    estado = await estadoNube();
  } catch (error) {
    return json(res, 503, { ok: false, error: 'El estado de la nube todavía no está disponible. La vista se actualizará en unos minutos.' });
  }

  const bot = String(cuerpo.bot || consulta.get('bot') || '').trim();

  if (ruta === 'bots') {
    return json(res, 200, Object.assign({ ok: true, nube: true, bots: [] }, estado.bots || {}));
  }
  if (ruta === 'motor') {
    const motor = estado.meta || {};
    return json(res, 200, { ok: true, motor: { activo: true, modo: 'paper', desde: motor.inicio || null } });
  }
  if (ruta === 'resumen') {
    return json(res, 200, (estado.resumen || {})[bot] || {
      ok: false,
      error: 'Todavía no hay estado para el bot ' + (bot || 'seleccionado') + '.'
    });
  }
  if (ruta === 'cuenta') {
    return json(res, 200, (estado.cuenta || {})[bot] || {
      ok: true,
      cuenta: { ok: false, motivo: 'El bot está en simulación en la nube; no hay cuenta real configurada.', saldos: [] }
    });
  }
  if (ruta === 'diario') {
    return json(res, 200, (estado.diario || {})[bot] || {
      ok: true,
      diario: { existe: false, ok: true, registros: 0, eventos: [] }
    });
  }
  if (ruta === 'botsito') {
    if (metodo === 'GET' || !bot || !cuerpo.pregunta) {
      return json(res, 200, (estado.botsito || {})[bot] || {
        ok: true,
        lectura: { simbolo: '', intervalo: '', etiqueta: 'Sin lectura', resumen: 'La lectura de Botsito aparecerá en la próxima actualización.', voz: {}, indicacion: {} }
      });
    }
    return json(res, 409, { ok: false, error: 'El chat de Botsito no está disponible en la nube; puedes consultar la lectura actual.' });
  }
  if (ruta === 'backtest' || ruta === 'bot') {
    return json(res, 200, (estado.backtest || {})[bot] || {
      ok: false,
      error: 'Todavía no hay backtest en la nube para el bot ' + (bot || 'seleccionado') + '.'
    });
  }

  return json(res, 404, { ok: false, error: 'Ruta del Bot automático no encontrada.' });
};
