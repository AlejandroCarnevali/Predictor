/* ============================================================
   Predictor Cripto — noticias cripto del día (sin DOM).
   Lee el feed público de CriptoNoticias (con Cointelegraph como
   respaldo) por el puente rss2json, que entrega JSON y permite
   CORS desde file:// o desde cualquier origen.
   Todo puro y verificable desde Node; la red se inyecta aparte.
   ============================================================ */
'use strict';

const FUENTES_NOTICIAS = [
  {
    id: 'criptonoticias',
    nombre: 'CriptoNoticias',
    sitio: 'https://www.criptonoticias.com',
    feed: 'https://www.criptonoticias.com/feed/'
  },
  {
    id: 'cointelegraph',
    nombre: 'Cointelegraph',
    sitio: 'https://cointelegraph.com',
    feed: 'https://cointelegraph.com/rss'
  }
];

const PUENTE_NOTICIAS = 'https://api.rss2json.com/v1/api.json';
const CLAVE_NOTICIAS = 'predictor.noticias.v1';
const MAXIMO_CACHE = 12;

/* ------------------------------------------------------------ red */

function urlNoticias(fuente, cantidad = 12) {
  const destino = fuente && fuente.feed ? fuente.feed : FUENTES_NOTICIAS[0].feed;
  return PUENTE_NOTICIAS + '?rss_url=' + encodeURIComponent(destino) + '&count=' + cantidad;
}

/* ------------------------------------------------------------ texto */

const ENTIDADES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’',
  ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', deg: '°',
  euro: '€', pound: '£', times: '×', middot: '·', bull: '•'
};

function decodificar(texto) {
  return String(texto == null ? '' : texto).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (todo, clave) => {
    const nombre = String(clave).toLowerCase();
    if (nombre.charAt(0) === '#') {
      const hexadecimal = nombre.charAt(1) === 'x';
      const numero = parseInt(hexadecimal ? nombre.slice(2) : nombre.slice(1), hexadecimal ? 16 : 10);
      if (!Number.isFinite(numero) || numero < 0 || numero > 0x10ffff) return todo;
      try { return String.fromCodePoint(numero); } catch (e) { return todo; }
    }
    return Object.prototype.hasOwnProperty.call(ENTIDADES, nombre) ? ENTIDADES[nombre] : todo;
  });
}

// Convierte el HTML del feed en una línea de texto legible.
function textoPlano(html) {
  return decodificar(
    String(html == null ? '' : html)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
  ).replace(/\s+/g, ' ').trim();
}

// Recorta sin partir palabras y cierra con puntos suspensivos.
function recortar(texto, maximo = 200) {
  const limpio = String(texto == null ? '' : texto).trim();
  if (limpio.length <= maximo) return limpio;
  const corte = limpio.slice(0, maximo);
  const espacio = corte.lastIndexOf(' ');
  const base = espacio > maximo * 0.6 ? corte.slice(0, espacio) : corte;
  return base.replace(/[\s.,;:¡!¿?–—-]+$/, '') + '…';
}

/* ------------------------------------------------------------ fechas */

// rss2json entrega «2026-11-25 09:50:49» en UTC. También se aceptan ISO y RFC.
function aFecha(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : NaN;
  const texto = String(valor == null ? '' : valor).trim();
  if (!texto) return NaN;
  const plano = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?$/.exec(texto);
  if (plano) {
    return Date.UTC(Number(plano[1]), Number(plano[2]) - 1, Number(plano[3]),
      Number(plano[4]), Number(plano[5]), Number(plano[6]));
  }
  const ms = Date.parse(texto);
  return Number.isFinite(ms) ? ms : NaN;
}

function fechaCorta(ms) {
  if (!Number.isFinite(ms)) return 'sin fecha';
  try {
    return new Intl.DateTimeFormat('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(ms));
  } catch (e) {
    const d = new Date(ms);
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }
}

function haceCuanto(ms, ahora = Date.now()) {
  if (!Number.isFinite(ms)) return 'sin fecha';
  const diferencia = Math.max(0, Number(ahora) - ms);
  const minutos = Math.floor(diferencia / 60000);
  if (minutos < 1) return 'ahora mismo';
  if (minutos < 60) return 'hace ' + minutos + (minutos === 1 ? ' minuto' : ' minutos');
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return 'hace ' + horas + (horas === 1 ? ' hora' : ' horas');
  const dias = Math.floor(horas / 24);
  if (dias === 1) return 'ayer';
  if (dias < 7) return 'hace ' + dias + ' días';
  return fechaCorta(ms);
}

/* ------------------------------------------------------------ normalización */

// Del JSON del puente saca titulares limpios, sin repetidos y del más nuevo al más viejo.
function normalizar(datos, fuente) {
  const lista = datos && Array.isArray(datos.items) ? datos.items : [];
  const nombre = (fuente && fuente.nombre) || FUENTES_NOTICIAS[0].nombre;
  const vistos = Object.create(null);
  const salida = [];
  for (const crudo of lista) {
    if (!crudo || !crudo.title || !crudo.link) continue;
    const enlace = String(crudo.link).trim();
    if (!/^https?:\/\//i.test(enlace)) continue;
    const titulo = textoPlano(crudo.title);
    if (!titulo) continue;
    const llaveEnlace = enlace.replace(/[?#].*$/, '').replace(/\/$/, '').toLowerCase();
    const llaveTitulo = titulo.toLowerCase();
    if (vistos[llaveEnlace] || vistos[llaveTitulo]) continue;
    vistos[llaveEnlace] = true;
    vistos[llaveTitulo] = true;
    salida.push({
      titulo,
      resumen: recortar(textoPlano(crudo.description || crudo.content || ''), 220),
      enlace,
      fuente: nombre,
      autor: textoPlano(crudo.author || '') || '',
      fecha: aFecha(crudo.pubDate || crudo.pubDateMs)
    });
  }
  salida.sort((a, b) => (Number.isFinite(b.fecha) ? b.fecha : 0) - (Number.isFinite(a.fecha) ? a.fecha : 0));
  return salida;
}

function mismoDia(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const uno = new Date(a);
  const otro = new Date(b);
  return uno.getFullYear() === otro.getFullYear() && uno.getMonth() === otro.getMonth() && uno.getDate() === otro.getDate();
}

function delDia(lista, ahora = Date.now()) {
  return (Array.isArray(lista) ? lista : []).filter((n) => n && mismoDia(n.fecha, ahora)).length;
}

// Las tres principales: primero las de hoy y, si el día aún no tiene tres, las más recientes.
function principales(lista, ahora = Date.now(), cantidad = 3) {
  const orden = (Array.isArray(lista) ? lista : [])
    .filter((n) => n && n.titulo && n.enlace)
    .slice()
    .sort((a, b) => (Number.isFinite(b.fecha) ? b.fecha : 0) - (Number.isFinite(a.fecha) ? a.fecha : 0));
  const hoy = orden.filter((n) => mismoDia(n.fecha, ahora));
  const resto = orden.filter((n) => hoy.indexOf(n) === -1);
  return hoy.concat(resto).slice(0, Math.max(0, cantidad));
}

/* ------------------------------------------------------------ caché local */

function cacheLeer() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null;
    const crudo = localStorage.getItem(CLAVE_NOTICIAS);
    if (!crudo) return null;
    const datos = JSON.parse(crudo);
    if (!datos || !Array.isArray(datos.items) || !datos.items.length) return null;
    return {
      items: datos.items.filter((n) => n && n.titulo && /^https?:\/\//i.test(String(n.enlace || ''))).slice(0, MAXIMO_CACHE),
      fuente: String(datos.fuente || ''),
      actualizado: Number.isFinite(Number(datos.actualizado)) ? Number(datos.actualizado) : null
    };
  } catch (e) {
    return null;
  }
}

function cacheGuardar(items, fuente, actualizado) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return false;
    const lista = (Array.isArray(items) ? items : []).filter((n) => n && n.titulo && n.enlace).slice(0, MAXIMO_CACHE);
    if (!lista.length) return false;
    localStorage.setItem(CLAVE_NOTICIAS, JSON.stringify({
      items: lista,
      fuente: String(fuente || ''),
      actualizado: Number(actualizado) || Date.now()
    }));
    return true;
  } catch (e) {
    return false;
  }
}

/* ------------------------------------------------------------ lectura del feed */

// Prueba cada fuente en orden; devuelve los titulares o el motivo del fallo.
async function pedirNoticias(opciones = {}) {
  if (typeof fetch !== 'function') {
    return { items: [], fuente: null, actualizado: Date.now(), error: 'Este navegador no permite consultar el feed.' };
  }
  const cantidad = opciones.cantidad || MAXIMO_CACHE;
  const ahora = opciones.ahora || Date.now();
  const fuentes = Array.isArray(opciones.fuentes) && opciones.fuentes.length ? opciones.fuentes : FUENTES_NOTICIAS;
  const espera = opciones.tiempo || 12000;
  let ultimoError = 'Sin conexión con el feed de noticias.';
  for (const fuente of fuentes) {
    let reloj = null;
    try {
      const control = typeof AbortController !== 'undefined' ? new AbortController() : null;
      if (control) reloj = setTimeout(() => control.abort(), espera);
      const respuesta = await fetch(urlNoticias(fuente, cantidad), control ? { signal: control.signal } : undefined);
      if (reloj) { clearTimeout(reloj); reloj = null; }
      if (!respuesta || !respuesta.ok) {
        ultimoError = 'El feed respondió HTTP ' + ((respuesta && respuesta.status) || '?') + '.';
        continue;
      }
      const datos = await respuesta.json();
      if (datos && datos.status && datos.status !== 'ok') {
        ultimoError = String(datos.message || 'El puente rechazó el feed.');
        continue;
      }
      const items = normalizar(datos, fuente);
      if (!items.length) {
        ultimoError = 'El feed llegó vacío.';
        continue;
      }
      return { items, fuente, actualizado: ahora, error: null };
    } catch (e) {
      ultimoError = (e && e.message) || 'No se pudo leer el feed.';
    } finally {
      if (reloj) clearTimeout(reloj);
    }
  }
  return { items: [], fuente: null, actualizado: ahora, error: ultimoError };
}

const Noticias = {
  FUENTES: FUENTES_NOTICIAS,
  PUENTE: PUENTE_NOTICIAS,
  CLAVE_CACHE: CLAVE_NOTICIAS,
  urlNoticias,
  textoPlano,
  recortar,
  aFecha,
  fechaCorta,
  haceCuanto,
  normalizar,
  delDia,
  principales,
  cacheLeer,
  cacheGuardar,
  pedirNoticias
};

if (typeof globalThis !== 'undefined') globalThis.Noticias = Noticias;
