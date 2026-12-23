'use strict';

const crypto = require('node:crypto');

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
const ESTADO_USUARIOS_URL = process.env.PREDICTOR_AUTOMATICO_ESTADO_USUARIOS_URL
  || 'https://raw.githubusercontent.com/AlejandroCarnevali/Predictor/automatico-nube/estado/usuarios';
const GITHUB_REPO = 'AlejandroCarnevali/Predictor';
const CONFIG_RAMA = 'automatico-config';
const CONFIG_ARCHIVO = 'pares.json';
const GITHUB_TOKEN = process.env.PREDICTOR_GITHUB_TOKEN
  || process.env.GITHUB_TOKEN
  || process.env.GH_TOKEN
  || process.env.GITHUB_PAT
  || process.env.Predictor
  || process.env.PREDICTOR
  || '';
const CACHE_MS = 15000;
let cache = { at: 0, data: null };
let cacheReporte = { at: 0, data: null };
let cachePares = { at: 0, data: null };
const cacheUsuarios = new Map();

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

function slugUsuario(usuarioId) {
  const id = String(usuarioId || '').trim();
  if (!id || id.length > 200) return '';
  return crypto.createHash('sha256').update(id).digest('hex').slice(0, 24);
}

function usuarioDe(consulta, cuerpo) {
  return String((cuerpo && cuerpo.usuario) || consulta.get('usuario') || '').trim();
}

function seleccionDeUsuario(config, slug) {
  const base = config && config.seleccion && typeof config.seleccion === 'object' ? config.seleccion : {};
  const usuarios = config && config.usuarios && typeof config.usuarios === 'object' ? config.usuarios : {};
  const propio = slug && usuarios[slug] && usuarios[slug].seleccion;
  return {
    seleccion: Object.assign({}, base, propio && typeof propio === 'object' ? propio : {}),
    personalizado: Boolean(propio)
  };
}

function validarSeleccion(seleccion, disponibles, base) {
  if (!seleccion || typeof seleccion !== 'object' || Array.isArray(seleccion)) {
    throw Object.assign(new Error('La selección debe ser un objeto bot → par.'), { status: 400 });
  }
  const permitidos = new Set((disponibles || []).map(String));
  const bots = Object.keys(base || {});
  const salida = {};
  for (const bot of bots) {
    const par = String(seleccion[bot] || '');
    if (!permitidos.has(par)) {
      throw Object.assign(new Error('El par de ' + bot + ' no está entre los 20 disponibles.'), { status: 400 });
    }
    salida[bot] = par;
  }
  return salida;
}

function cabecerasGitHub(extra) {
  return Object.assign({
    Authorization: 'Bearer ' + GITHUB_TOKEN,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Predictor'
  }, extra || {});
}

async function leerConfigGitHub() {
  const url = 'https://api.github.com/repos/' + GITHUB_REPO + '/contents/' + CONFIG_ARCHIVO +
    '?ref=' + CONFIG_RAMA + '&t=' + Date.now();
  const respuesta = await fetch(url, { headers: cabecerasGitHub(), cache: 'no-store' });
  if (!respuesta.ok) {
    throw Object.assign(new Error('GitHub respondió ' + respuesta.status + ' al leer la configuración.'), { status: respuesta.status });
  }
  const contenido = await respuesta.json();
  const texto = Buffer.from(contenido.content || '', 'base64').toString('utf8');
  return { config: JSON.parse(texto), sha: contenido.sha };
}

async function guardarConfigGitHub(config, sha) {
  const url = 'https://api.github.com/repos/' + GITHUB_REPO + '/contents/' + CONFIG_ARCHIVO;
  const respuesta = await fetch(url, {
    method: 'PUT',
    headers: cabecerasGitHub({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      message: 'chore: actualizar selección de pares',
      content: Buffer.from(JSON.stringify(config, null, 2) + '\n').toString('base64'),
      sha: sha,
      branch: CONFIG_RAMA
    })
  });
  if (!respuesta.ok) {
    let detalle = null;
    try { detalle = await respuesta.json(); } catch (error) { detalle = null; }
    throw Object.assign(new Error('GitHub rechazó el guardado: ' +
      ((detalle && detalle.message) || ('HTTP ' + respuesta.status))), { status: respuesta.status });
  }
}

async function actualizarSeleccionUsuario(seleccion, slug) {
  for (let intento = 0; intento < 3; intento += 1) {
    const { config, sha } = await leerConfigGitHub();
    const validada = validarSeleccion(seleccion, config.disponibles, config.seleccion || {});
    config.version = 2;
    config.usuarios = config.usuarios && typeof config.usuarios === 'object' ? config.usuarios : {};
    config.usuarios[slug] = {
      seleccion: validada,
      actualizado: new Date().toISOString()
    };
    try {
      await guardarConfigGitHub(config, sha);
      cachePares = { at: 0, data: null };
      return validada;
    } catch (error) {
      if (error.status === 409 && intento < 2) continue;
      throw error;
    }
  }
  throw new Error('No se pudo guardar la selección por conflictos repetidos.');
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

async function estadoDeUsuario(slug) {
  if (!slug) return { estado: await estadoNube(), personalizado: false };
  const ahora = Date.now();
  const guardado = cacheUsuarios.get(slug);
  if (guardado && ahora - guardado.at < CACHE_MS) return guardado.value;
  const url = ESTADO_USUARIOS_URL + '/' + slug + '/automatico.json';
  const respuesta = await fetch(url + '?t=' + Math.floor(ahora / CACHE_MS), { cache: 'no-store' });
  let estado = null;
  if (respuesta.ok) {
    estado = await respuesta.json();
  } else if (respuesta.status !== 404) {
    throw new Error('El estado del usuario respondió ' + respuesta.status + '.');
  }
  const valor = estado
    ? { estado: estado, personalizado: true }
    : { estado: await estadoNube(), personalizado: false };
  cacheUsuarios.set(slug, { at: ahora, value: valor });
  return valor;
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
  const usuarioId = usuarioDe(consulta, cuerpo);
  const slug = slugUsuario(usuarioId);

  if (ruta === 'salud') {
    return json(res, 200, { ok: true, nube: true, version: 'nube', origen: 'github-actions' });
  }

  if (ruta === 'config') {
    if (metodo === 'GET') {
      try {
        const datos = await configPares();
        const actual = seleccionDeUsuario(datos, slug);
        return json(res, 200, {
          ok: true,
          origen: 'automatico-config',
          disponibles: Array.isArray(datos.disponibles) ? datos.disponibles : [],
          seleccion: actual.seleccion,
          personalizado: actual.personalizado,
          escritura: Boolean(GITHUB_TOKEN)
        });
      } catch (error) {
        return json(res, 503, {
          ok: false,
          error: 'No se pudo leer la selección de pares del bot automático.'
        });
      }
    }
    if (metodo !== 'POST') {
      return json(res, 405, { ok: false, error: 'Método no permitido para la configuración de pares.' });
    }
    if (!GITHUB_TOKEN) {
      return json(res, 503, {
        ok: false,
        error: 'El guardado en la nube no está configurado: falta el token de GitHub en Vercel.'
      });
    }
    if (!slug) {
      return json(res, 400, { ok: false, error: 'Falta identificar al usuario de la selección.' });
    }
    try {
      const seleccion = await actualizarSeleccionUsuario(cuerpo.seleccion, slug);
      return json(res, 200, {
        ok: true,
        seleccion: seleccion,
        personalizado: true,
        escritura: true
      });
    } catch (error) {
      return json(res, error.status || 502, {
        ok: false,
        error: 'No se pudo guardar la selección: ' + (error.message || String(error))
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
  let personalizado = false;
  try {
    const fuente = await estadoDeUsuario(slug);
    estado = fuente.estado;
    personalizado = fuente.personalizado;
  } catch (error) {
    return json(res, 503, { ok: false, error: 'El estado de la nube todavía no está disponible. La vista se actualizará en unos minutos.' });
  }

  const bot = String(cuerpo.bot || consulta.get('bot') || '').trim();

  if (ruta === 'bots') {
    return json(res, 200, Object.assign({ ok: true, nube: true, bots: [], personalizado: personalizado }, estado.bots || {}));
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
