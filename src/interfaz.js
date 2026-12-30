/* ============================================================
   Predictor Cripto — interfaz, vistas y dibujo.
   Sin dependencias: DOM propio, canvas propio, eventos delegados.
   ============================================================ */
'use strict';

const P = (typeof globalThis !== 'undefined' && globalThis.Panel) ? globalThis.Panel : null;
const G = (typeof globalThis !== 'undefined' && globalThis.Grafico) ? globalThis.Grafico : null;

/* ------------------------------------------------------------ estado */

function estadoInicial() {
  return {
    simbolo: 'BTC/USDT',
    marco: '15m',
    estrategia: 'bb',
    tema: 'oscuro',
    parametros: {
      bbLen: 20, bbDesv: 2, rsiLen: 14, rsiPiso: 40, rsiTecho: 60,
      emaRapida: 10, emaLenta: 50,
      momento: 3,
      bbrsiBB: 100, bbrsiRsi: 8, bbrsiPiso: 50, bbrsiTecho: 50,
      tp: 2, sl: 1, espejo: false
    },
    diario: [],
    noticias: { estado: 'inactivo', items: [], actualizado: null, fuente: '', error: '' },
    verTodo: false,
    demo: false,
    cargando: true,
    aviso: null,
    velas: [],
    precioEnVivo: null,
    precioPrevio: null,
    preciosPrevios: {},
    rsiPrevio: null,
    senales: [],
    metricas: {},
    series: null,
    fuente: null,
    miedo: null,
    tendencias: { hora: null, cuatro: null },
    diagnostico: null,
    botsito: null,
    botsitoChat: [],
    botsitoPensando: false,
    botsitoContexto: null,
    botsitoTop: { filas: [], momento: null, escaneando: false, error: '', marco: '', claras: 0 },
    aciertos: { cargando: false, datos: null, error: '' },
    calculadora: { capital: 1000, riesgo: 1, stop: 2 },
    educacion: { seccion: 'velas', abiertos: {} },
    analizando: false,
    tickers: {},
    raton: null,
    usuario: null,
    suscripcion: null,
    muro: false,
    backtest: null,
    backtestCargando: false,
    grafico: {
      tipo: 'velas',
      log: false,
      superpuestos: { sma20: true, ema50: false, ema200: false, bb: true, vwap: false },
      oscilador: 'volumen',
      herramienta: 'ninguna',
      dibujos: {},
      alertas: [],
      favoritos: [],
      paresPersonalizados: [],
      filtroCinta: 'todos',
      busquedaPar: '',
      visibles: 120,
      desplazamiento: 0,
      seleccion: null,
      pendiente: null,
      pendienteHasta: null,
      medicion: null,
      pantallaCompleta: false
    },
    leyendaIndice: null,
    alertaReciente: null
  };
}

const estado = estadoInicial();

/* ------------------------------------------------------------ utilidades DOM */

function nodo(id) {
  if (typeof document === 'undefined' || !document) return null;
  return document.getElementById(id);
}

function escribir(id, html) {
  const n = nodo(id);
  if (n) n.innerHTML = html;
  return n;
}

function escapar(t) {
  return String(t == null ? '' : t)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function color(nombre, respaldo) {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();
    return v || respaldo;
  } catch (e) {
    return respaldo;
  }
}

function icono(nombre) {
  const trazos = {
    actividad: '<path d="M3 12h4l2-7 4 14 2-7h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    barras: '<path d="M5 20V10M12 20V4M19 20v-7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    capas: '<path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    reloj: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    libro: '<path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2V5z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 7h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    escudo: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    rayo: '<path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    brújula: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 8.5l-2 5-5 2 2-5 5-2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'
  };
  return '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">' + (trazos[nombre] || '') + '</svg>';
}

function iconoGrafico(nombre) {
  const trazos = {
    cursor: '<path d="M5 3l14 8-6 1.6L10 19 5 3z" fill="currentColor" stroke="none"/>',
    horizontal: '<path d="M4 12h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="7" cy="12" r="1.7" fill="currentColor"/><circle cx="17" cy="12" r="1.7" fill="currentColor"/>',
    tendencia: '<path d="M5 18L19 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="5" cy="18" r="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="19" cy="5" r="2" fill="none" stroke="currentColor" stroke-width="2"/>',
    rectangulo: '<rect x="4" y="6" width="16" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/>',
    fib: '<path d="M4 6h16M4 10h16M4 14h16M4 18h16" stroke="currentColor" stroke-width="1.6" opacity="0.85"/><path d="M7 4v16" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2 3"/>',
    medir: '<path d="M3 14l11-11 7 7-11 11-7-7z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 9l2 2M11 6l2 2M14 3l2 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    borrar: '<path d="M4 16l8-8 6 6-5 5H7l-3-3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M10 10l6 6" stroke="currentColor" stroke-width="2"/>',
    papelera: '<path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    log: '<path d="M4 19V5M4 19h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7 16c3-1 4-3 5-6s2-4 5-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    pantalla: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    camara: '<path d="M4 8h3l2-3h6l2 3h3v11H4V8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/>',
    reset: '<path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    estrella: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L2.9 9.7l5.7-.8L12 3.6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    campana: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2.5H4.5L6 16z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M10 20a2 2 0 0 0 4 0" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  };
  return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' + (trazos[nombre] || '') + '</svg>';
}

/* ------------------------------------------------------------ pares y series */

function paresBase(e) {
  const base = P.PARES.slice();
  const extra = ((e.grafico && e.grafico.paresPersonalizados) || [])
    .filter((p) => !base.includes(p));
  return base.concat(extra);
}

function paresVisibles(e) {
  const g = e.grafico || {};
  let lista = paresBase(e);
  if (g.filtroCinta === 'favoritos') {
    const favoritos = g.favoritos || [];
    lista = lista.filter((p) => favoritos.includes(p));
  }
  const consulta = String(g.busquedaPar || '').trim();
  if (consulta) {
    const normal = P.normalizarPar(consulta);
    const clave = normal ? P.parBinance(normal) : consulta.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clave) lista = lista.filter((p) => P.parBinance(p).includes(clave));
  }
  return lista;
}

function dibujosDe(e, simbolo) {
  const mapa = (e.grafico && e.grafico.dibujos) || {};
  return Array.isArray(mapa[simbolo]) ? mapa[simbolo] : [];
}

function ultimoIndice(e) {
  const total = (e.velas || []).length;
  return total ? total - 1 : -1;
}

function valorDeSerie(serie, indice) {
  return Array.isArray(serie) && Number.isFinite(serie[indice]) ? serie[indice] : NaN;
}

function resumenOscilador(e) {
  const s = e.series || {};
  const i = ultimoIndice(e);
  if (i < 0) return '—';
  const cual = (e.grafico && e.grafico.oscilador) || 'volumen';
  if (cual === 'rsi') {
    const v = valorDeSerie(s.rsi, i);
    return Number.isFinite(v) ? v.toFixed(1) : '—';
  }
  if (cual === 'macd') {
    const m = s.macd || {};
    const linea = valorDeSerie(m.linea, i);
    return Number.isFinite(linea) ? P.Formato.numero(linea, 2) : '—';
  }
  if (cual === 'estocastico') {
    const est = s.estocastico || {};
    const k = valorDeSerie(est.k, i);
    return Number.isFinite(k) ? k.toFixed(1) : '—';
  }
  if (cual === 'atr') {
    const v = valorDeSerie(s.atr, i);
    return Number.isFinite(v) ? P.Formato.precio(v) : '—';
  }
  const volumen = (e.velas[i] || {}).volumen;
  return Number.isFinite(volumen) ? P.Formato.numero(volumen, 0) : '—';
}

/* ------------------------------------------------------------ vistas */

function esCuentaMasterDe(usuario) {
  return !!(usuario && usuario.correo && typeof Cuenta !== 'undefined'
    && typeof Cuenta.esCuentaAutor === 'function'
    && Cuenta.esCuentaAutor(usuario.correo));
}

const Vistas = {
  marcos(e) {
    return P.MARCOS.map((m) =>
      '<button type="button" data-accion="marco" data-marco="' + m.id + '" aria-pressed="' + (e.marco === m.id) + '">' + m.nombre + '</button>'
    ).join('');
  },

  cinta(e) {
    const lista = paresVisibles(e);
    const favoritos = (e.grafico && e.grafico.favoritos) || [];
    if (!lista.length) {
      return '<div class="cinta-vacia">Ningún par coincide con la búsqueda. Prueba con <b>SOL/USDT</b> o <b>KUCOIN:SOLUSDT</b>.</div>';
    }
    return lista.map((par) => {
      const t = e.tickers[par];
      const cambio = t ? t.cambio : NaN;
      const clase = !Number.isFinite(cambio) ? 'neutro' : cambio >= 0 ? 'sube' : 'baja';
      const textoCambio = !Number.isFinite(cambio) ? '—' : (cambio >= 0 ? '+' : '') + cambio.toFixed(2) + ' %';
      const precio = t ? P.Formato.precio(t.precio) : '···';
      const activo = par === e.simbolo;
      const favorito = favoritos.includes(par);
      return '<div class="par' + (activo ? ' activo' : '') + '">' +
        '<button type="button" class="par-boton" data-accion="par" data-par="' + escapar(par) + '" aria-pressed="' + activo + '">' +
        '<span class="par-nombre">' + escapar(par) + '</span>' +
        '<span class="par-precio">' + precio + '</span>' +
        '<span class="par-cambio ' + clase + '">' + textoCambio + '</span>' +
        '</button>' +
        '<button type="button" class="par-favorito' + (favorito ? ' activo' : '') + '" data-accion="favorito" data-par="' + escapar(par) + '" aria-pressed="' + favorito + '" title="' + (favorito ? 'Quitar de favoritos' : 'Añadir a favoritos') + '">' +
        iconoGrafico('estrella') + '</button>' +
        '</div>';
    }).join('');
  },

  barraGrafico(e) {
    const g = e.grafico || {};
    const seleccion = g.seleccion || null;
    const herramientas = G.HERRAMIENTAS.map((h) => {
      const activa = (g.herramienta || 'ninguna') === h.id;
      return '<button type="button" class="herramienta' + (activa ? ' activa' : '') + '" data-accion="herramienta" data-herramienta="' + h.id + '" aria-pressed="' + activa + '" title="' + escapar(h.nombre) + ' (' + h.tecla + ')">' +
        iconoGrafico(h.id === 'ninguna' ? 'cursor' : h.id === 'medir' ? 'medir' : h.id === 'borrar' ? 'borrar' : h.id) +
        '</button>';
    }).join('');

    const tipos = G.TIPOS.map((t) =>
      '<option value="' + t.id + '"' + (g.tipo === t.id ? ' selected' : '') + '>' + escapar(t.nombre) + '</option>'
    ).join('');

    const osciladores = G.OSCILADORES.map((o) =>
      '<option value="' + o.id + '"' + (g.oscilador === o.id ? ' selected' : '') + '>' + escapar(o.nombre) + '</option>'
    ).join('');

    const plantillas = G.PLANTILLAS.map((p) =>
      '<option value="' + p.id + '">' + escapar(p.nombre) + '</option>'
    ).join('');

    const superpuestos = G.SUPERPUESTOS.map((s) => {
      const activo = Boolean(g.superpuestos && g.superpuestos[s.id]);
      return '<button type="button" class="indicador' + (activo ? ' activo' : '') + '" data-accion="superpuesto" data-superpuesto="' + s.id + '" aria-pressed="' + activo + '" title="' + escapar(s.nombre) + '" style="--tono:' + s.color + '">' +
        '<i></i>' + escapar(s.corto) + '</button>';
    }).join('');

    return '<div class="barra-grafico">' +
      '<div class="grupo-herramientas" role="group" aria-label="Herramientas de dibujo">' + herramientas + '</div>' +
      '<div class="grupo-selectores">' +
      '<label class="selector"><span>Tipo</span><select data-cambio="tipo-grafico" aria-label="Tipo de gráfico">' + tipos + '</select></label>' +
      '<label class="selector"><span>Oscilador</span><select data-cambio="oscilador" aria-label="Oscilador">' + osciladores + '</select></label>' +
      '<label class="selector"><span>Plantilla</span><select data-cambio="plantilla" aria-label="Plantilla de indicadores"><option value="">Aplicar…</option>' + plantillas + '</select></label>' +
      '</div>' +
      '<div class="grupo-indicadores" role="group" aria-label="Indicadores superpuestos">' + superpuestos + '</div>' +
      '<div class="grupo-acciones" role="group" aria-label="Acciones del gráfico">' +
      '<button type="button" class="boton-herramienta' + (g.log ? ' activa' : '') + '" data-accion="escala" aria-pressed="' + Boolean(g.log) + '" title="Escala logarítmica">' + iconoGrafico('log') + '</button>' +
      '<button type="button" class="boton-herramienta" data-accion="reset-vista" title="Recentrar el gráfico">' + iconoGrafico('reset') + '</button>' +
      '<button type="button" class="boton-herramienta" data-accion="pantalla" aria-pressed="' + Boolean(g.pantallaCompleta) + '" title="Pantalla completa">' + iconoGrafico('pantalla') + '</button>' +
      '<button type="button" class="boton-herramienta" data-accion="captura" title="Descargar imagen del gráfico">' + iconoGrafico('camara') + '</button>' +
      '<button type="button" class="boton-herramienta" data-accion="limpiar-dibujos" title="Borrar todos los dibujos del par">' + iconoGrafico('borrar') + '</button>' +
      '<button type="button" class="boton-herramienta" data-accion="borrar-dibujo"' + (seleccion ? '' : ' disabled') + ' title="Borrar el dibujo seleccionado">' + iconoGrafico('papelera') + '</button>' +
      '</div>' +
      '</div>' +
      '<div class="pista-grafico">Rueda: zoom · Arrastrar: desplazar · Doble clic: recentrar · V H T R F M E: herramientas · Esc: cancelar</div>';
  },

  leyenda(e) {
    const velas = e.velas || [];
    const indice = Number.isFinite(e.leyendaIndice) ? e.leyendaIndice : ultimoIndice(e);
    const v = velas[indice];
    if (!v) return '<div class="leyenda-fila"><span class="leyenda-vacio">Sin velas todavía</span></div>';
    const previa = indice > 0 ? velas[indice - 1] : null;
    const variacion = previa && previa.cierre ? ((v.cierre - previa.cierre) / previa.cierre) * 100 : NaN;
    const clase = variacion >= 0 ? 'sube' : 'baja';
    const s = e.series || {};
    const fichas = [];
    const ficha = (nombre, valor, color) => {
      if (!Number.isFinite(valor)) return;
      fichas.push('<span class="leyenda-indicador"><i style="background:' + color + '"></i>' + escapar(nombre) + ' ' +
        (Math.abs(valor) >= 1000 ? P.Formato.numero(valor, 0) : P.Formato.numero(valor, 2)) + '</span>');
    };
    const g = e.grafico || {};
    const sup = g.superpuestos || {};
    if (sup.sma20) ficha('SMA20', valorDeSerie(s.sma20, indice), '#22d3ee');
    if (sup.ema50) ficha('EMA50', valorDeSerie(s.ema50, indice), '#e3b95a');
    if (sup.ema200) ficha('EMA200', valorDeSerie(s.ema200, indice), '#a78bfa');
    if (sup.bb && s.bb) ficha('BB inf', valorDeSerie(s.bb.inferior, indice), '#3b82f6');
    if (sup.vwap) ficha('VWAP', valorDeSerie(s.vwap, indice), '#10b981');

    return '<div class="leyenda-fila">' +
      '<span class="leyenda-par">' + escapar(e.simbolo) + '</span>' +
      '<span class="leyenda-marco">' + escapar(e.marco) + '</span>' +
      '<span class="leyenda-ohlc">O <b>' + P.Formato.precio(v.abrir) + '</b> H <b class="sube">' + P.Formato.precio(v.alto) + '</b> L <b class="baja">' + P.Formato.precio(v.bajo) + '</b> C <b>' + P.Formato.precio(v.cierre) + '</b></span>' +
      '<span class="leyenda-cambio ' + clase + '">' + P.Formato.porcentaje(variacion) + '</span>' +
      '<span class="leyenda-volumen">Vol <b>' + P.Formato.numero(v.volumen, 0) + '</b></span>' +
      '</div>' +
      (fichas.length ? '<div class="leyenda-fila leyenda-indicadores">' + fichas.join('') + '</div>' : '');
  },

  rsiPanel(e) {
    const def = G.OSCILADORES.find((o) => o.id === ((e.grafico && e.grafico.oscilador) || 'volumen')) || G.OSCILADORES[0];
    return '<div class="oscilador-cabecera"><span class="oscilador-titulo">' + escapar(def.nombre) + '</span>' +
      '<span class="oscilador-valor">' + escapar(resumenOscilador(e)) + '</span></div>' +
      '<div class="lienzo-oscilador"><canvas id="oscilador" aria-label="' + escapar(def.nombre) + '"></canvas></div>';
  },

  botsitoVivo(e) {
    const precio = Number.isFinite(e.precioEnVivo)
      ? e.precioEnVivo
      : (e.velas && e.velas.length ? e.velas[e.velas.length - 1].cierre : NaN);
    if (!Number.isFinite(precio)) return 'Sin precio en vivo';
    const t = (e.tickers || {})[e.simbolo];
    const cambio = t && Number.isFinite(t.cambio) ? ' · ' + P.Formato.porcentaje(t.cambio) + ' 24 h' : '';
    return 'Precio ' + P.Formato.precio(precio) + cambio + ' · en vivo ' + horaActual();
  },

  botsitoLectura(e) {
    const b = e.botsito;
    if (!b) {
      return '<h2 class="tarjeta-titulo">' + icono('brújula') + ' Botsito</h2>' +
        '<div class="vacio"><strong>Leyendo el mercado</strong>Cuando haya velas suficientes verás aquí su indicación.</div>' +
        '<p class="nota">Pregúntale lo que quieras más abajo.</p>';
    }
    const chip = b.accion === 'comprar' ? 'alza' : b.accion === 'vender' ? 'baja' : 'oro';
    const lista = (items, clase) => (items && items.length)
      ? '<ul class="botsito-lista ' + clase + '">' +
        items.slice(0, 2).map((texto) => '<li>' + escapar(texto) + '</li>').join('') +
        '</ul>'
      : '';
    const cautelas = (b.cautelas || []).slice(0, 2).map((texto) => escapar(texto)).join(' ');

    return '<h2 class="tarjeta-titulo">' + icono('brújula') + ' Botsito' +
      '<span class="chip ' + chip + '">' + escapar(b.etiqueta) + '</span></h2>' +
      '<p class="nota">Lee ' + escapar(b.marco) + ' y confirma con 1h y 4h. Fuerza ' +
      escapar(String(b.fuerza)) + '/100 · confianza ' + escapar(b.confianza) + '.</p>' +
      '<p class="nota botsito-vivo" id="botsito-vivo">' + Vistas.botsitoVivo(e) + '</p>' +
      '<div class="botsito-barra" aria-hidden="true"><span style="width:' +
      Math.max(0, Math.min(100, Number(b.fuerza) || 0)) + '%"></span></div>' +
      '<p class="botsito-texto">' + escapar(b.resumen) + '</p>' +
      '<div class="botsito-niveles">' +
      '<div><b>Entrada</b><span>' + P.Formato.precio(b.entrada[0]) + '–' + P.Formato.precio(b.entrada[1]) + '</span></div>' +
      '<div><b>Stop</b><span>' + P.Formato.precio(b.stop) + '</span></div>' +
      '<div><b>Objetivo</b><span>' + P.Formato.precio(b.objetivo) + '</span></div>' +
      '</div>' +
      lista(b.aFavor, 'a-favor') +
      lista(b.enContra, 'en-contra') +
      (cautelas ? '<p class="nota">' + cautelas + '</p>' : '') +
      '<p class="nota">No es asesoría financiera. Botsito lee el mercado; no ejecuta órdenes.</p>';
  },

  botsitoHilo(e) {
    const mensajes = (e.botsitoChat || []).slice(-8);
    const cuerpo = mensajes.length
      ? mensajes.map((m) => '<div class="botsito-msg ' + (m.rol === 'usuario' ? 'usuario' : 'asistente') + '">' +
          '<p>' + escapar(m.texto) + '</p>' +
          (m.hora ? '<span class="botsito-hora">' + escapar(m.hora) + '</span>' : '') +
          '</div>').join('')
      : '<p class="botsito-vacio-chat">Pregúntame lo que quieras del mercado: precios, análisis, tendencias, miedo y codicia, noticias…</p>';
    const pensando = e.botsitoPensando
      ? '<div class="botsito-msg asistente pensando"><p>Botsito está mirando el mercado…</p></div>'
      : '';
    return cuerpo + pensando;
  },

  botsitoSugerencias(e) {
    const base = String(e.simbolo || 'BTC/USDT').split('/')[0];
    const lista = ['¿Cómo está el mercado?', '¿Compro ' + base + '?', '¿Qué sube más?', '¿Miedo y codicia?', '¿Noticias?'];
    return lista.map((p) => '<button type="button" class="botsito-sugerencia" data-accion="preguntar-botsito" data-pregunta="' +
      escapar(p) + '">' + escapar(p) + '</button>').join('');
  },

  botsito(e) {
    return '<div id="botsito-lectura">' + Vistas.botsitoLectura(e) + '</div>' +
      '<div id="botsito-chat">' +
      '<h3 class="botsito-chat-titulo">Pregúntale a Botsito</h3>' +
      '<div class="botsito-hilo" id="botsito-hilo">' + Vistas.botsitoHilo(e) + '</div>' +
      '<div class="botsito-sugerencias" id="botsito-sugerencias">' + Vistas.botsitoSugerencias(e) + '</div>' +
      '<div class="botsito-entrada">' +
      '<input id="botsito-pregunta" type="text" maxlength="500" autocomplete="off" aria-label="Pregunta para Botsito" placeholder="¿Compro SOL? ¿Cómo está BTC?">' +
      '<button type="button" class="boton-mini" data-accion="preguntar-botsito">Enviar</button>' +
      '</div>' +
      '<p class="nota">Respuestas con datos públicos en vivo. No es asesoría financiera.</p>' +
      '</div>';
  },

  oportunidadesEstado(e) {
    const t = e.botsitoTop || {};
    if (t.escaneando) return 'Revisando el mercado…';
    if (!t.momento) return 'Aún sin escanear; el primero llega en unos segundos.';
    const falta = Math.max(0, (t.momento + 5 * 60 * 1000) - Date.now());
    const min = Math.floor(falta / 60000);
    const seg = Math.floor((falta % 60000) / 1000);
    const reloj = String(min).padStart(2, '0') + ':' + String(seg).padStart(2, '0');
    const hora = new Date(t.momento).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
    return 'Marco ' + escapar(t.marco || e.marco) + ' · actualizado ' + escapar(hora) + ' · próximo en ' + reloj +
      ' · ' + (t.claras || 0) + ' con señal clara';
  },

  oportunidades(e) {
    const t = e.botsitoTop || {};
    const filas = t.filas || [];
    const escaneando = Boolean(t.escaneando);
    const totalPares = P.PARES.length + ((e.grafico && e.grafico.paresPersonalizados) || []).length;
    const cuerpo = filas.map((f, i) => {
      const chip = f.accion === 'comprar' ? 'alza' : f.accion === 'vender' ? 'baja' : 'neutral';
      const cambio = Number.isFinite(f.cambio)
        ? '<span class="' + (f.cambio >= 0 ? 'sube' : 'baja') + '">' + P.Formato.porcentaje(f.cambio) + '</span>'
        : '—';
      return '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td><button type="button" class="botsito-par" data-accion="par" data-par="' + escapar(f.simbolo) + '">' + escapar(f.simbolo) + '</button></td>' +
        '<td><span class="chip ' + chip + '">' + escapar(f.etiqueta || '') + '</span></td>' +
        '<td><span class="oportunidad-barra" aria-hidden="true"><i style="width:' + Math.max(0, Math.min(100, Number(f.fuerza) || 0)) + '%"></i></span>' +
        '<span class="oportunidad-fuerza">' + escapar(String(f.fuerza)) + '</span></td>' +
        '<td class="num">' + P.Formato.precio(f.precio) + '</td>' +
        '<td class="num">' + cambio + '</td>' +
        '<td>' + escapar(f.tendencia || '—') + '</td>' +
        '<td class="num">' + escapar(f.marco || t.marco || '') + '</td>' +
        '</tr>';
    }).join('');

    return '<h2 class="tarjeta-titulo">' + icono('rayo') + ' Top 10 oportunidades de Botsito' +
      '<span class="chip oro">cada 5 min</span></h2>' +
      '<p class="nota">Botsito revisa los ' + totalPares + ' pares del panel en el marco activo y ordena los diez con más fuerza. ' +
      '<span id="oportunidades-estado">' + Vistas.oportunidadesEstado(e) + '</span></p>' +
      (escaneando ? '<p class="nota"><span class="giro"></span> Botsito está revisando el mercado…</p>' : '') +
      (filas.length
        ? '<div class="tabla-envoltura"><table class="tabla tabla-oportunidades"><thead><tr>' +
          '<th>#</th><th>Par</th><th>Señal</th><th>Fuerza</th><th class="num">Precio</th><th class="num">24 h</th><th>Tendencia</th><th class="num">Marco</th>' +
          '</tr></thead><tbody>' + cuerpo + '</tbody></table></div>'
        : '') +
      (t.error ? '<p class="nota">' + escapar(t.error) + '</p>' : '') +
      '<div class="oportunidades-pie"><button type="button" class="boton-mini" data-accion="escanear-botsito"' +
      (escaneando ? ' disabled' : '') + '>Escanear ahora</button>' +
      '<span class="nota">Ranking por fuerza de la lectura. «Comprar» y «Vender» son análisis, no órdenes. No es asesoría financiera.</span></div>';
  },

  radar(e) {
    const pares = P.PARES.concat((e.grafico && e.grafico.paresPersonalizados) || []);
    const tickers = e.tickers || {};
    const conDatos = pares.filter((p) => tickers[p] && Number.isFinite(tickers[p].cambio));
    const suben = conDatos.filter((p) => tickers[p].cambio > 0).length;
    const bajan = conDatos.filter((p) => tickers[p].cambio < 0).length;
    const fichas = pares.map((p) => {
      const t = tickers[p];
      const cambio = t && Number.isFinite(t.cambio) ? t.cambio : null;
      const clase = cambio == null ? '' : cambio >= 0 ? ' sube' : ' baja';
      return '<button type="button" class="radar-par' + clase + '" data-accion="par" data-par="' + escapar(p) + '">' +
        '<span class="radar-nombre">' + escapar(p) + '</span>' +
        '<span class="radar-cambio">' + (cambio == null ? '—' : P.Formato.porcentaje(cambio)) + '</span>' +
        '</button>';
    }).join('');
    const miedo = Number.isFinite(e.miedo) ? 'Miedo y codicia: ' + Math.round(e.miedo) + '/100.' : '';
    return '<h2 class="tarjeta-titulo">' + icono('actividad') + ' Radar del mercado' +
      '<span class="chip ' + (suben >= bajan ? 'alza' : 'baja') + '">' + suben + ' suben · ' + bajan + ' bajan</span></h2>' +
      '<p class="nota">Variación de las últimas 24 horas de cada par. Un clic lo carga en el gráfico. ' + miedo + '</p>' +
      '<div class="radar">' + fichas + '</div>';
  },

  calculadoraResultado(e) {
    const c = e.calculadora || {};
    const capital = Number(c.capital);
    const riesgo = Number(c.riesgo);
    const stop = Number(c.stop);
    if (!(capital > 0) || !(riesgo > 0) || !(stop > 0)) {
      return '<p class="nota">Escribe capital, riesgo y distancia del stop mayores que cero.</p>';
    }
    const riesgoUsdt = capital * riesgo / 100;
    const tamano = riesgoUsdt / (stop / 100);
    const precio = Number.isFinite(e.precioEnVivo)
      ? e.precioEnVivo
      : (e.velas && e.velas.length ? e.velas[e.velas.length - 1].cierre : NaN);
    const cantidad = Number.isFinite(precio) && precio > 0 ? tamano / precio : NaN;
    return '<div class="calculadora-salida">' +
      '<div><span>Tamaño máximo</span><strong>' + P.Formato.precio(tamano) + ' USDT</strong></div>' +
      '<div><span>Pérdida si toca el stop</span><strong>' + P.Formato.precio(riesgoUsdt) + ' USDT</strong></div>' +
      '<div><span>Cantidad al precio actual</span><strong>' + (Number.isFinite(cantidad) ? P.Formato.numero(cantidad, 4) : '—') + '</strong></div>' +
      '<div><span>Stop si entras ahora</span><strong>' + (Number.isFinite(precio) && precio > 0 ? P.Formato.precio(precio * (1 - stop / 100)) : '—') + '</strong></div>' +
      '</div>';
  },

  alertas(e) {
    const g = e.grafico || {};
    const alertas = Array.isArray(g.alertas) ? g.alertas : [];
    const precio = Number.isFinite(e.precioEnVivo) ? e.precioEnVivo
      : (e.velas.length ? e.velas[e.velas.length - 1].cierre : NaN);
    const defecto = Number.isFinite(precio) && precio > 0
      ? Number(precio >= 1 ? precio.toFixed(2) : precio.toFixed(6))
      : '';
    const activas = alertas.filter((a) => !a.disparada).length;
    const filas = alertas.map((a) => {
      const tipo = a.tipo === 'rsi' ? 'RSI' : 'Precio';
      const regla = (a.tipo === 'rsi' ? 'RSI ' : 'Precio ') + (a.condicion === 'arriba' ? 'cruza arriba de ' : 'cruza abajo de ') +
        (a.tipo === 'rsi' ? P.Formato.numero(a.valor, 1) : P.Formato.precio(a.valor));
      const cuando = a.disparada
        ? (a.disparadaEn ? 'Disparada ' + P.Formato.fechaLarga(a.disparadaEn) + ' en ' + P.Formato.precio(a.valorAlDisparar) : 'Disparada')
        : 'Vigilando desde ' + P.Formato.fechaLarga(a.creada);
      return '<article class="alerta' + (a.disparada ? ' disparada' : '') + '">' +
        '<div class="alerta-cabecera"><strong>' + escapar(a.simbolo) + ' · ' + tipo + '</strong>' +
        '<span class="chip ' + (a.disparada ? 'oro' : 'alza') + '">' + (a.disparada ? 'Disparada' : 'Vigilando') + '</span></div>' +
        '<p class="alerta-regla">' + escapar(regla) + (a.nota ? ' · ' + escapar(a.nota) : '') + '</p>' +
        '<p class="alerta-cuando">' + escapar(cuando) + '</p>' +
        '<button type="button" class="boton-borrar alerta-quitar" data-accion="borrar-alerta" data-id="' + escapar(a.id) + '" title="Eliminar la alerta">' +
        iconoGrafico('papelera') + '</button></article>';
    }).join('');

    return '<div class="tarjeta"><h2 class="tarjeta-titulo">' + iconoGrafico('campana') + ' Alertas' +
      (alertas.length ? '<span class="contador">' + activas + ' / ' + alertas.length + '</span>' : '') + '</h2>' +
      '<p class="nota" style="margin:0 0 10px">Se revisan con cada precio en vivo y con cada vela cerrada. Avisan dentro del panel; no envían notificaciones fuera del navegador.</p>' +
      '<div class="formulario-alerta">' +
      '<label>Tipo<select id="alerta-tipo" class="campo"><option value="precio">Precio</option><option value="rsi">RSI</option></select></label>' +
      '<label>Condición<select id="alerta-condicion" class="campo"><option value="arriba">Cruza arriba</option><option value="abajo">Cruza abajo</option></select></label>' +
      '<label>Valor<input id="alerta-valor" class="campo" type="number" step="any" min="0" value="' + (defecto === '' ? '' : defecto) + '" placeholder="' + (defecto === '' ? 'Precio o RSI' : String(defecto)) + '"></label>' +
      '<label>Nota<input id="alerta-nota" class="campo" type="text" maxlength="80" placeholder="Opcional"></label>' +
      '<button type="button" class="boton boton-primario" data-accion="crear-alerta">Crear alerta</button>' +
      '</div>' +
      (filas ? '<div class="lista-alertas">' + filas + '</div>' : '<div class="vacio" style="margin-top:10px"><strong>Sin alertas</strong>Crea una para que el panel te avise cuando el precio o el RSI crucen un nivel.</div>') +
      '</div>';
  },

  rsiInsignia(e) {
    const v = e.indicadores ? e.indicadores.rsi : NaN;
    if (!Number.isFinite(v)) {
      return '<div class="insignia"><div><span class="insignia-titulo">RSI (14)</span><span class="insignia-valor" style="color:var(--tenue-2)">—</span></div></div>';
    }
    let tono = 'var(--aviso)';
    if (v >= 70) tono = 'var(--baja)';
    else if (v <= 30) tono = 'var(--sube)';
    return '<div class="insignia" title="Índice de fuerza relativa de 14 velas">' +
      '<div><span class="insignia-titulo">RSI (14)</span><span class="insignia-valor" style="color:' + tono + '">' + v.toFixed(1) + '</span></div>' +
      '<div class="medidor"><div class="medidor-pista"><span class="medidor-aguja" style="left:' + Math.max(0, Math.min(100, v)) + '%"></span></div>' +
      '<div class="medidor-escala"><span>0</span><span>50</span><span>100</span></div></div>' +
      '</div>';
  },

  miedo(e) {
    const v = e.miedo;
    if (!Number.isFinite(v)) {
      return '<div class="insignia" title="Índice de miedo y codicia (alternative.me)"><div><span class="insignia-titulo">Mercado</span><span class="insignia-valor" style="color:var(--tenue-2)">sin dato</span></div></div>';
    }
    let etiqueta = 'Neutral';
    let tono = 'var(--aviso)';
    if (v <= 25) { etiqueta = 'Miedo extremo'; tono = 'var(--baja)'; }
    else if (v <= 45) { etiqueta = 'Miedo'; tono = '#fb923c'; }
    else if (v <= 55) { etiqueta = 'Neutral'; tono = 'var(--aviso)'; }
    else if (v <= 75) { etiqueta = 'Codicia'; tono = 'var(--sube)'; }
    else { etiqueta = 'Codicia extrema'; tono = 'var(--sube)'; }
    return '<div class="insignia" title="Índice de miedo y codicia (alternative.me)">' +
      '<div><span class="insignia-titulo">Mercado</span><span class="insignia-valor" style="color:' + tono + '">' + escapar(etiqueta) + '</span></div>' +
      '<div class="medidor"><div class="medidor-pista"><span class="medidor-aguja" style="left:' + Math.max(0, Math.min(100, v)) + '%"></span></div>' +
      '<div class="medidor-escala"><span>0</span><span>50</span><span>100</span></div></div>' +
      '</div>';
  },

  rango(clave, etiqueta, minimo, maximo, paso, valor, sufijo) {
    const mostrado = typeof valor === 'number' ? (paso < 1 ? valor.toFixed(1) : String(valor)) : String(valor);
    return '<div class="rango">' +
      '<div class="rango-cabecera"><span>' + escapar(etiqueta) + '</span>' +
      '<span class="rango-valor" data-valor="' + clave + '">' + mostrado + (sufijo || '') + '</span></div>' +
      '<input type="range" data-param="' + clave + '" min="' + minimo + '" max="' + maximo + '" step="' + paso + '" value="' + valor + '" aria-label="' + escapar(etiqueta) + '">' +
      '</div>';
  },

  estrategia(e) {
    const lista = P.ESTRATEGIAS.map((s) =>
      '<button type="button" data-accion="estrategia" data-estrategia="' + s.id + '" aria-pressed="' + (e.estrategia === s.id) + '">' +
      '<span>' + escapar(s.nombre) + '</span><span class="marca-lado">' + escapar(s.nota) + '</span></button>'
    ).join('');
    const p = e.parametros;
    let propios = '';
    if (e.estrategia === 'bb') {
      propios = Vistas.rango('bbLen', 'Longitud de las bandas', 5, 100, 1, p.bbLen) +
        Vistas.rango('bbDesv', 'Desviación estándar', 0.5, 4, 0.1, p.bbDesv, ' σ') +
        Vistas.rango('rsiLen', 'Longitud del RSI', 2, 50, 1, p.rsiLen) +
        Vistas.rango('rsiPiso', 'RSI piso (zona neutra)', 0, 50, 1, p.rsiPiso) +
        Vistas.rango('rsiTecho', 'RSI techo (zona neutra)', 50, 100, 1, p.rsiTecho);
    } else if (e.estrategia === 'ema') {
      propios = Vistas.rango('emaRapida', 'EMA rápida', 2, 50, 1, p.emaRapida) +
        Vistas.rango('emaLenta', 'EMA lenta', 10, 200, 1, p.emaLenta);
    } else if (e.estrategia === 'momento') {
      propios = Vistas.rango('momento', 'Velas consecutivas', 2, 20, 1, p.momento);
    } else {
      propios = Vistas.rango('bbrsiBB', 'Longitud de las bandas', 10, 200, 1, p.bbrsiBB) +
        Vistas.rango('bbrsiRsi', 'Longitud del RSI', 2, 50, 1, p.bbrsiRsi) +
        Vistas.rango('bbrsiPiso', 'RSI de sobreventa', 0, 50, 1, p.bbrsiPiso) +
        Vistas.rango('bbrsiTecho', 'RSI de sobrecompra', 50, 100, 1, p.bbrsiTecho);
    }

    return '<h2 class="tarjeta-titulo">' + icono('barras') + ' Estrategia</h2>' +
      '<div class="lista-estrategias">' + lista + '</div>' +
      '<h3 class="subtitulo">Parámetros</h3>' + propios +
      '<h3 class="subtitulo">Gestión de riesgo</h3>' +
      Vistas.rango('tp', 'Toma de ganancias', 0.1, 10, 0.1, p.tp, ' %') +
      Vistas.rango('sl', 'Límite de pérdida', 0.1, 10, 0.1, p.sl, ' %') +
      '<label class="fila" style="margin-top:4px;font-size:11.5px;color:var(--tenue);cursor:pointer">' +
      '<input type="checkbox" data-accion="espejo" ' + (p.espejo ? 'checked' : '') + ' style="accent-color:var(--acento);width:14px;height:14px">' +
      '<span>Permitir también cortos (reglas espejo)</span></label>';
  },

  noticias(e) {
    const n = e.noticias || {};
    const lista = Array.isArray(n.items) ? n.items.slice(0, 3) : [];
    const sitio = 'https://www.criptonoticias.com';
    const titulo = '<h2 class="tarjeta-titulo">' + icono('libro') + ' Noticias cripto del día' +
      (lista.length ? '<span class="contador">' + lista.length + '</span>' : '') + '</h2>';

    if (!lista.length) {
      const cargando = n.estado === 'cargando';
      const cuerpo = cargando
        ? '<div class="noticias-vacio"><span class="giro"></span> Buscando los titulares del día…</div>'
        : '<div class="vacio"><strong>Sin noticias por ahora</strong>' + escapar(n.error || 'No se pudo consultar el feed de noticias.') + '</div>';
      return '<div class="tarjeta">' + titulo + cuerpo +
        '<div class="noticia-pie"><span class="noticia-fuente">Fuente: CriptoNoticias</span>' +
        '<div class="noticia-acciones">' +
        '<button type="button" class="boton-mini" data-accion="noticias"' + (cargando ? ' disabled' : '') + '>' +
        (cargando ? 'Buscando…' : 'Reintentar') + '</button>' +
        '<a class="noticia-enlace" href="' + sitio + '" target="_blank" rel="noopener noreferrer">Abrir el sitio</a>' +
        '</div></div></div>';
    }

    const cuando = n.actualizado || Date.now();
    const hoy = typeof Noticias !== 'undefined' ? Noticias.delDia(lista, cuando) : 0;
    const filas = lista.map((item, i) => {
      const hora = typeof Noticias !== 'undefined' ? Noticias.haceCuanto(item.fecha, cuando) : '';
      const enlace = /^https?:\/\//i.test(String(item.enlace || '')) ? item.enlace : sitio;
      const meta = [escapar(item.fuente || n.fuente || 'CriptoNoticias'), escapar(hora), item.autor ? escapar(item.autor) : '']
        .filter(Boolean).join(' · ');
      return '<article class="noticia">' +
        '<span class="noticia-rango">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<div class="noticia-cuerpo">' +
        '<a class="noticia-titulo" href="' + escapar(enlace) + '" target="_blank" rel="noopener noreferrer">' + escapar(item.titulo) + '</a>' +
        (item.resumen ? '<p class="noticia-resumen">' + escapar(item.resumen) + '</p>' : '') +
        '<div class="noticia-meta">' + meta + '</div>' +
        '</div></article>';
    }).join('');

    const sello = n.estado === 'guardado'
      ? '<span class="noticia-sello">Sin conexión · titulares guardados ' + escapar(typeof Noticias !== 'undefined' ? Noticias.haceCuanto(n.actualizado, Date.now()) : '') + '</span>'
      : '<span class="noticia-sello">' + hoy + ' de hoy · actualizado ' + escapar(typeof Noticias !== 'undefined' ? Noticias.haceCuanto(n.actualizado, Date.now()) : '') + '</span>';

    return '<div class="tarjeta">' + titulo +
      '<div class="noticias">' + filas + '</div>' +
      '<div class="noticia-pie">' + sello +
      '<div class="noticia-acciones">' +
      '<button type="button" class="boton-mini" data-accion="noticias">Actualizar</button>' +
      '<a class="noticia-enlace" href="' + sitio + '" target="_blank" rel="noopener noreferrer">CriptoNoticias</a>' +
      '</div></div></div>';
  },

  senales(e) {
    const todas = e.senalesRecientes || [];
    const visibles = e.verTodo ? todas : todas.slice(0, 3);
    const cuerpo = visibles.length
      ? visibles.map((s) => {
        const largo = s.accion === 'LONG';
        return '<article class="senal ' + (largo ? 'long' : 'short') + '">' +
          '<div class="senal-cabecera">' +
          '<div><span class="senal-accion">' + (largo ? '▲ COMPRA' : '▼ VENTA') + '</span> ' +
          '<span class="senal-fecha">' + escapar(s.hora) + '</span></div>' +
          '<span class="senal-precio">' + P.Formato.precio(s.precio) + '</span>' +
          '</div>' +
          '<p class="senal-motivo">' + escapar(s.motivo) + '</p>' +
          '<div class="senal-niveles">' +
          '<div class="tp"><span>Toma</span><strong>' + P.Formato.precio(s.tp) + '</strong></div>' +
          '<div class="sl"><span>Pérdida</span><strong>' + P.Formato.precio(s.sl) + '</strong></div>' +
          '</div></article>';
      }).join('')
      : '<div class="vacio"><strong>Sin señales en el periodo</strong>La estrategia no disparó ninguna regla en las últimas ' + P.Formato.numero(e.velas.length, 0) + ' velas.</div>';

    const boton = todas.length > 3
      ? '<button type="button" class="boton boton-plano" data-accion="historial" style="margin-top:8px">' +
        (e.verTodo ? 'Mostrar solo las recientes' : 'Ver historial completo (' + todas.length + ')') + '</button>'
      : '';

    return '<h2 class="tarjeta-titulo">' + icono('actividad') + ' Señales recientes</h2>' +
      '<div class="lista-senales">' + cuerpo + '</div>' + boton;
  },

  prediccion(e) {
    const d = e.diagnostico;
    if (!d) {
      return '<div class="tarjeta-prediccion"><div class="prediccion-texto cargando-texto">Analizando el contexto de mercado…</div></div>';
    }
    const chipClase = d.direccion === 'alza' ? 'alza' : d.direccion === 'baja' ? 'baja' : 'neutral';
    const chipTexto = d.direccion === 'alza' ? 'Sesgo alcista' : d.direccion === 'baja' ? 'Sesgo bajista' : 'Rango lateral';
    const precio = Number.isFinite(e.precioEnVivo)
      ? e.precioEnVivo
      : (e.velas.length ? e.velas[e.velas.length - 1].cierre : NaN);
    const niveles = P.calcularNiveles(precio, d.direccion === 'baja' ? 'SHORT' : 'LONG', e.parametros.tp, e.parametros.sl);
    const { soporte, resistencia } = P.soporteResistencia(e.velas, 50);

    const diferencia = (valor) => Number.isFinite(valor) && Number.isFinite(precio) && precio
      ? ((valor - precio) / precio) * 100 : NaN;
    const claseDif = (v) => (!Number.isFinite(v) ? '' : v >= 0 ? 'sube' : 'baja');
    const textoDif = (v) => Number.isFinite(v) ? P.Formato.porcentaje(v) : '—';

    return '<div class="tarjeta-prediccion">' +
      '<div class="prediccion-cabecera">' +
      '<span class="chip ' + chipClase + '">' + chipTexto + '</span>' +
      '<span class="chip oro">Confianza ' + d.confianza + ' %</span>' +
      '</div>' +
      '<p class="prediccion-texto">' + escapar(d.texto) + '</p>' +
      '<div class="acciones-prediccion">' +
      '<button type="button" class="boton boton-primario" data-accion="predecir" ' + (e.analizando ? 'disabled' : '') + '>' +
      (e.analizando ? 'Analizando…' : 'Volver a analizar') + '</button>' +
      (esCuentaMasterDe(e.usuario) ? '<button type="button" class="boton" data-accion="telegram">Enviar a Telegram</button>' : '') +
      '<button type="button" class="boton" data-accion="guardar-diario">Guardar en el diario</button>' +
      '</div>' +
      '<div class="rejilla-niveles">' +
      nivel('tp', 'Toma de ganancias', niveles.tp, textoDif(diferencia(niveles.tp)), claseDif(diferencia(niveles.tp))) +
      nivel('sl', 'Límite de pérdida', niveles.sl, textoDif(diferencia(niveles.sl)), claseDif(diferencia(niveles.sl))) +
      nivel('resistencia', 'Resistencia (50 velas)', resistencia, '', '') +
      nivel('soporte', 'Soporte (50 velas)', soporte, '', '') +
      '</div></div>';
  },

  analisis(e) {
    const ind = e.indicadores || {};
    const t = e.tendencias || {};
    const fichas = [];

    if (t.hora) fichas.push(ficha('1 hora', 'Tendencia ' + t.hora.direccion, 'Fuerza ' + Math.round(t.hora.fuerza * 100) + ' %', t.hora.direccion === 'alza' ? 'var(--sube)' : t.hora.direccion === 'baja' ? 'var(--baja)' : 'var(--tenue)'));
    if (t.cuatro) fichas.push(ficha('4 horas', 'Tendencia ' + t.cuatro.direccion, 'Fuerza ' + Math.round(t.cuatro.fuerza * 100) + ' %', t.cuatro.direccion === 'alza' ? 'var(--sube)' : t.cuatro.direccion === 'baja' ? 'var(--baja)' : 'var(--tenue)'));

    if (Number.isFinite(ind.rsi)) {
      fichas.push(ficha('RSI', ind.rsi.toFixed(1), ind.rsi >= 70 ? 'Zona de sobrecompra' : ind.rsi <= 30 ? 'Zona de sobreventa' : 'Zona neutra', ind.rsi >= 70 ? 'var(--baja)' : ind.rsi <= 30 ? 'var(--sube)' : 'var(--tenue)'));
    }
    if (Number.isFinite(ind.posicionBB)) {
      fichas.push(ficha('Bandas', Math.round(ind.posicionBB * 100) + ' %', 'Posición dentro de las bandas', 'var(--acento)'));
    }
    if (Number.isFinite(ind.volumenRelativo)) {
      fichas.push(ficha('Volumen', ind.volumenRelativo.toFixed(2) + '×', 'Frente a su media de 20 velas', 'var(--oro)'));
    }
    if (Number.isFinite(ind.atrPct)) {
      fichas.push(ficha('Volatilidad', ind.atrPct.toFixed(2) + ' %', 'Rango medio (ATR 14)', 'var(--oro)'));
    }
    if (Number.isFinite(e.miedo)) {
      fichas.push(ficha('Miedo/Greed', String(Math.round(e.miedo)), 'Índice de sentimiento', 'var(--acento)'));
    }

    const motivos = (e.diagnostico && e.diagnostico.motivos) || [];
    const listaMotivos = motivos.length
      ? '<ul class="motivos">' + motivos.map((m) => '<li><span><b>' + escapar(m.clave) + ':</b> ' + escapar(m.texto) + '</span></li>').join('') + '</ul>'
      : '<p class="nota">Todavía no hay contexto suficiente para explicar la lectura.</p>';

    const eventos = P.CALENDARIO.map((ev) =>
      '<div class="evento"><div class="evento-cabecera"><span class="evento-hora">' + escapar(ev.hora) + '</span>' +
      '<span class="evento-impacto ' + escapar(ev.impacto) + '">Impacto ' + escapar(ev.impacto) + '</span></div>' +
      '<div class="evento-titulo">' + escapar(ev.titulo) + '</div>' +
      '<p class="evento-texto">' + escapar(ev.texto) + '</p></div>'
    ).join('');

    const estadoCinta = e.conectado ? 'Cinta en vivo' : 'Cinta desconectada';
    const fuente = e.demo ? 'datos de demostración' : (e.fuente ? e.fuente.replace('https://', '') : 'sin datos');

    return '<div class="tarjeta">' +
      '<h2 class="tarjeta-titulo">' + icono('brújula') + ' Motor de análisis</h2>' +
      '<div class="rejilla-analisis">' + (fichas.join('') || ficha('Sin contexto', '—', 'Esperando datos de mercado', 'var(--tenue)')) + '</div>' +
      '<h3 class="subtitulo">Por qué esta lectura</h3>' + listaMotivos +
      '<div class="separador"></div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px">' +
      '<div><h3 class="tarjeta-titulo" style="margin-bottom:10px">' + icono('reloj') + ' Calendario macro (ejemplo)</h3><div class="calendario">' + eventos + '</div></div>' +
      '<div><h3 class="tarjeta-titulo" style="margin-bottom:10px">' + icono('rayo') + ' Estado técnico</h3>' +
      '<div class="ficha" style="margin-bottom:8px"><div class="ficha-cabecera"><span class="ficha-titulo">' + icono('rayo') + ' ' + escapar(estadoCinta) + '</span></div>' +
      '<p class="ficha-texto">Precios por WebSocket de Binance.</p></div>' +
      '<div class="ficha"><div class="ficha-cabecera"><span class="ficha-titulo">' + icono('capas') + ' Origen de las velas</span></div>' +
      '<p class="ficha-texto">' + escapar(fuente) + ' · ' + escapar(e.marco) + ' · ' + P.Formato.numero(e.velas.length, 0) + ' velas</p></div>' +
      '</div></div>' +
      '</div>';
  },

  diario(e) {
    const entradas = e.diario || [];
    if (!entradas.length) {
      return '<div class="tarjeta"><h2 class="tarjeta-titulo">' + icono('libro') + ' Diario de operaciones</h2>' +
        '<div class="vacio"><strong>Todavía no hay nada guardado</strong>Cuando guardes una lectura, quedará aquí con su par, su confianza y sus niveles de salida.</div></div>';
    }
    const filas = entradas.map((d) => {
      const clase = d.confianza >= 80 ? 'confianza-alta' : d.confianza >= 65 ? 'confianza-media' : 'confianza-baja';
      return '<tr>' +
        '<td><div class="par-celda">' + escapar(d.simbolo) + '</div><div class="hora-celda">' + escapar(d.fecha) + ' · ' + escapar(d.marco) + '</div></td>' +
        '<td><div>' + escapar(d.texto) + '</div><div class="hora-celda">Entrada ' + P.Formato.precio(d.entrada) + ' · <span class="' + clase + '">' + d.confianza + ' %</span></div></td>' +
        '<td><span class="tp-texto">' + P.Formato.precio(d.tp) + '</span><br><span class="sl-texto">' + P.Formato.precio(d.sl) + '</span></td>' +
        '<td style="text-align:right"><button type="button" class="boton-borrar" data-accion="borrar-diario" data-id="' + escapar(d.id) + '" title="Eliminar del diario">' +
        '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>' +
        '</button></td></tr>';
    }).join('');
    return '<div class="tarjeta"><h2 class="tarjeta-titulo">' + icono('libro') + ' Diario de operaciones' +
      '<span class="contador">' + entradas.length + '</span></h2>' +
      '<div class="tabla-envoltura"><table class="tabla"><thead><tr>' +
      '<th>Par / fecha</th><th>Lectura</th><th>TP / SL</th><th style="text-align:right">Quitar</th>' +
      '</tr></thead><tbody>' + filas + '</tbody></table></div></div>';
  },

  cabeceraGrafico(e) {
    const ultima = e.velas.length ? e.velas[e.velas.length - 1] : null;
    const titulo = '<h2 id="titulo-par">' + escapar(e.simbolo) + '<small>Acción del precio e indicadores</small></h2>';
    if (!ultima) return titulo;
    const precio = Number.isFinite(e.precioEnVivo) ? e.precioEnVivo : ultima.cierre;
    const previa = e.velas.length > 1 ? e.velas[e.velas.length - 2].cierre : ultima.cierre;
    const variacion = previa ? ((precio - previa) / previa) * 100 : 0;
    const clase = variacion >= 0 ? 'sube' : 'baja';
    const moneda = String(e.simbolo || '').split('/')[1] || 'USDT';
    return titulo + '<div class="precio-actual">' + escapar(moneda) + ' ' + P.Formato.precio(precio) +
      '<span class="variacion ' + clase + '">' + P.Formato.porcentaje(variacion) + '</span></div>';
  },

  cuenta(e) {
    const u = e.usuario;
    if (!u) return '';
    const sus = e.suscripcion || { estado: 'prueba', dias: 0, plan: 'prueba' };
    const plan = (typeof Cuenta !== 'undefined' && Cuenta.planPorId(sus.plan)) || { nombre: 'Prueba' };
    const ilimitada = sus.estado === 'ilimitada';
    const iniciales = String(u.nombre || '?').split(/\s+/).slice(0, 2)
      .map((parte) => parte.charAt(0)).join('').toUpperCase();
    const detalle = sus.estado === 'vencida'
      ? 'Vencida'
      : ilimitada ? 'Master · Ilimitada' : plan.nombre + ' · ' + sus.dias + ' d';
    const pendientes = ilimitada && typeof Cuenta !== 'undefined' && Cuenta.listarSolicitudes
      ? Cuenta.listarSolicitudes().length : 0;
    return '<div class="cuenta-chip" title="' + escapar(u.correo) + '">' +
      '<span class="cuenta-avatar">' + escapar(iniciales) + '</span>' +
      '<span class="cuenta-datos"><span class="cuenta-nombre">' + escapar(u.nombre) + '</span>' +
      '<span class="cuenta-plan ' + (ilimitada ? 'activa' : escapar(sus.estado)) + '">' + escapar(detalle) + '</span></span>' +
      (ilimitada
        ? '<button type="button" class="boton-mini" data-accion="planes">Solicitudes' + (pendientes ? ' (' + pendientes + ')' : '') + '</button>'
        : '<button type="button" class="boton-mini" data-accion="planes">Plan</button>') +
      '<button type="button" class="boton-mini" data-accion="salir">Salir</button>' +
      '</div>';
  },

  muro(e) {
    const sus = e.suscripcion || { estado: 'prueba', dias: 0 };
    if (sus.estado === 'ilimitada') {
      const solicitudes = (typeof Cuenta !== 'undefined' && Cuenta.listarSolicitudes)
        ? Cuenta.listarSolicitudes() : [];
      const tarjetas = solicitudes.length
        ? solicitudes.map((s) => {
            const usuario = s.usuario;
            const nombre = usuario ? usuario.nombre : 'Cuenta eliminada';
            const correo = usuario ? usuario.correo : '';
            const plan = s.plan ? s.plan.nombre : 'Plan';
            return '<article class="plan">' +
              '<div class="plan-nombre">Solicitud de ' + escapar(plan) + '</div>' +
              '<p class="plan-lema">' + escapar(nombre) + (correo ? ' · ' + escapar(correo) : '') + '</p>' +
              '<div class="acciones-form" style="display:flex;gap:8px;flex-wrap:wrap">' +
              '<button type="button" class="boton boton-primario" data-accion="solicitud-aprobar" data-id="' + escapar(s.id) + '">Aprobar</button>' +
              '<button type="button" class="boton" data-accion="solicitud-rechazar" data-id="' + escapar(s.id) + '">Rechazar</button>' +
              '</div></article>';
          }).join('')
        : '<p class="ayuda">No hay solicitudes pendientes.</p>';
      return '<div class="muro-caja">' +
        '<div class="muro-cabecera"><h2 class="muro-titulo">Solicitudes de suscripción</h2>' +
        '<button type="button" class="boton-mini" data-accion="cerrar-muro">Cerrar</button></div>' +
        '<p class="muro-texto">Tu cuenta de autor/master tiene acceso ilimitado. Aquí apruebas o rechazas los planes solicitados.</p>' +
        '<div class="planes">' + tarjetas + '</div>' +
        '<p class="ayuda" style="margin-top:14px">La aprobación se aplica a las cuentas de este navegador. Para clientes en otros equipos se conectará la Central de Suscripciones.</p>' +
        '</div>';
    }
    const vencida = sus.estado === 'vencida';
    const titulo = vencida ? 'Tu suscripción venció' : 'Tu plan';
    const texto = vencida
      ? 'Los datos siguen en tu navegador: elige un plan para volver a operar el panel.'
      : 'Estás en ' + (sus.estado === 'prueba' ? 'la prueba de 14 días' : 'un plan activo') + '. Puedes cambiar o extender el plan cuando quieras.';
    const pendiente = e.usuario && typeof Cuenta !== 'undefined' && Cuenta.solicitudPendiente
      ? Cuenta.solicitudPendiente(e.usuario.id) : null;
    const planes = (typeof Cuenta !== 'undefined' ? Cuenta.PLANES : []).filter((p) => p.id !== 'prueba');
    const tarjetas = planes.map((plan) => {
      const activo = sus.plan === plan.id && !vencida;
      const enEspera = pendiente && pendiente.planId === plan.id;
      return '<article class="plan' + (plan.id === 'pro' ? ' destacado' : '') + '">' +
        '<div class="plan-nombre">' + escapar(plan.nombre) + '</div>' +
        '<div class="plan-precio">US$ ' + plan.precio + ' <small>/ ' + plan.dias + ' días</small></div>' +
        '<p class="plan-lema">' + escapar(plan.lema) + '</p>' +
        '<ul class="plan-rasgos">' + plan.rasgos.map((r) => '<li>' + escapar(r) + '</li>').join('') + '</ul>' +
        '<button type="button" class="boton' + (plan.id === 'pro' ? ' boton-primario' : '') + '" data-accion="activar-plan" data-plan="' + plan.id + '"' + (enEspera ? ' disabled' : '') + '>' +
        (enEspera ? 'Solicitud pendiente' : activo ? 'Solicitar extensión' : 'Solicitar ' + escapar(plan.nombre)) + '</button>' +
        '</article>';
    }).join('');

    return '<div class="muro-caja">' +
      '<div class="muro-cabecera"><h2 class="muro-titulo">' + escapar(titulo) + '</h2>' +
      '<button type="button" class="boton-mini" data-accion="salir">Cerrar sesión</button></div>' +
      '<p class="muro-texto">' + escapar(texto) + '</p>' +
      (pendiente
        ? '<p class="ayuda" style="margin-top:14px">Solicitud pendiente: ' + escapar(pendiente.plan ? pendiente.plan.nombre : 'plan') + '. El master debe aprobarla.</p>'
        : '') +
      '<div class="planes">' + tarjetas + '</div>' +
      '<p class="ayuda" style="margin-top:14px">Solicitud de demostración: no se cobra nada y no hay pasarela de pago conectada. El master debe aprobar la solicitud; al aprobarla se activa el plan. Al conectar una pasarela (Stripe, MercadoPago) esta misma pantalla sirve para cobrar.</p>' +
      '</div>';
  },

  aciertos(e) {
    const a = e.aciertos || {};
    const d = a.datos;
    const cargando = Boolean(a.cargando);
    const fecha = (iso) => {
      const t = Date.parse(iso || '');
      return Number.isFinite(t) ? P.Formato.fechaLarga(t) : '—';
    };
    const formatoTasa = (valor) => valor === null || valor === undefined
      ? '—' : P.Formato.numero(Number(valor), 1) + ' %';
    const formatoIntervalo = (ic) => ic
      && Number.isFinite(Number(ic.minimo)) && Number.isFinite(Number(ic.maximo))
      ? P.Formato.numero(Number(ic.minimo), 1) + ' %–' + P.Formato.numero(Number(ic.maximo), 1) + ' %'
      : '—';
    const mostrarNumero = (valor) => P.Formato.numero(Number(valor) || 0, 0);
    const titulo = (extra) => '<h2 class="tarjeta-titulo">' + icono('actividad') + ' Reporte de aciertos' + (extra || '') + '</h2>';
    const notaGeneral = '<p class="nota">Resultado de las señales con <b>confianza mayor a 65/100</b> (fuerza de Botsito) del radar de Telegram (20 pares, 15m). Una señal se cierra cuando una vela toca <b>primero el objetivo (acierto) o el stop (fallo)</b>; si no toca ninguno en <b>48 h</b> queda <b>sin cierre</b>. El toque no descuenta comisiones ni deslizamiento. El radar de Telegram mantiene sus «En curso» hasta que toquen stop u objetivo, sin tope; este reporte cierra la medición a las 48 h. No es asesoría financiera.</p>';
    const boton = (extra) => '<button type="button" class="boton-mini" data-accion="refrescar-aciertos"' + (extra || '') + '>Actualizar reporte</button>';

    if (!d) {
      return '<div class="tarjeta">' + titulo() + notaGeneral +
        '<div class="vacio">' + (cargando
          ? '<span class="giro"></span> Cargando el reporte…'
          : escapar(a.error || 'El reporte se está preparando.')) + '</div></div>';
    }

    if (d.version === 3 && d.criterio === 'rsi25-40') {
      const variantes = d.variantes || {};
      const duracion = (ms) => {
        if (ms === null || ms === undefined) return '—';
        const n = Number(ms);
        if (!Number.isFinite(n) || n < 0) return '—';
        if (n < 60 * 60 * 1000) return Math.max(0, Math.round(n / 60000)) + ' min';
        return P.Formato.numero(n / (60 * 60 * 1000), 1) + ' h';
      };
      const nombres = ['rsi_tp12', 'rsi_sl3'];
      const bloques = nombres.map((id) => {
        const v = variantes[id] || {};
        const kpi = (etiqueta, valor, clase) => '<div class="aciertos-kpi' + (clase ? ' ' + clase : '') + '">' +
          '<span>' + etiqueta + '</span><b>' + valor + '</b></div>';
        return '<h3 class="aciertos-subtitulo">' + escapar(v.nombre || id) +
          ' · ' + mostrarNumero(v.pares) + ' pares positivos</h3>' +
          '<div class="aciertos-kpis">' +
          kpi('Señales', mostrarNumero(v.senales)) +
          kpi('Abiertas', mostrarNumero(v.abiertas)) +
          kpi('Objetivos', mostrarNumero(v.objetivos), 'ok') +
          kpi('Stops', mostrarNumero(v.stops), 'mal') +
          kpi('Cierre RSI', mostrarNumero(v.cierresRsi)) +
          kpi('Sin cierre', mostrarNumero(v.sinCierre)) +
          '</div>' +
          '<p class="aciertos-meta">Tiempo promedio al cierre: <b>' + duracion(v.tiempoPromedioCierreMs) +
          '</b> · al objetivo: <b>' + duracion(v.tiempoPromedioObjetivoMs) + '</b></p>';
      }).join('');
      const resultado = (u) => {
        if (u.estado !== 'cerrada') return '<span class="chip oro">En curso</span>';
        if (u.resultado === 'objetivo') return '<span class="chip alza">Objetivo</span>';
        if (u.resultado === 'stop') return '<span class="chip baja">Stop</span>';
        if (u.resultado === 'cierreRsi') {
          const salida = u.precioSalida === null || u.precioSalida === undefined ? NaN : Number(u.precioSalida);
          return '<span class="chip">Cierre RSI' +
            (Number.isFinite(salida) ? ' · ' + P.Formato.precio(salida) : '') + '</span>';
        }
        if (u.resultado === 'sinCierre') return '<span class="chip">Sin cierre</span>';
        return '<span class="chip">Cerrada</span>';
      };
      const nombreVariante = (id) => {
        if (id === 'rsi_tp12') return 'TP 1,2 % sin SL';
        if (id === 'rsi_sl3') return 'SL 3 % sin TP';
        return id || '—';
      };
      const ultimas = Array.isArray(d.ultimas) ? d.ultimas.slice().reverse().slice(0, 12) : [];
      const aNumero = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
      const filas = ultimas.map((u) => {
        const rsi = aNumero(u.rsi);
        const entrada = aNumero(u.precioEntrada !== undefined ? u.precioEntrada : u.precio);
        const salida = aNumero(u.precioSalida);
        const ganancia = aNumero(u.gananciaPct);
        const horaCierre = aNumero(u.horaCierre);
        const velaSalida = aNumero(u.velaSalida);
        const cierreMs = Number.isFinite(horaCierre)
          ? horaCierre
          : (Number.isFinite(velaSalida)
            ? velaSalida + (u.resultado === 'cierreRsi' ? 15 * 60 * 1000 : 0)
            : NaN);
        return '<tr>' +
          '<td>' + (Number.isFinite(u.velaHora) ? P.Formato.horaCorta(u.velaHora) : '—') + '</td>' +
          '<td>' + (Number.isFinite(cierreMs) ? P.Formato.fechaLarga(cierreMs) : '—') + '</td>' +
          '<td>' + escapar(nombreVariante(u.variante)) + '</td>' +
          '<td>' + escapar(u.simbolo || '—') + '</td>' +
          '<td class="num">' + (Number.isFinite(rsi) ? P.Formato.numero(rsi, 1) : '—') + '</td>' +
          '<td class="num">' + (Number.isFinite(entrada) ? P.Formato.precio(entrada) : '—') + '</td>' +
          '<td class="num">' + (Number.isFinite(salida) ? P.Formato.precio(salida) : '—') + '</td>' +
          '<td class="num">' + (Number.isFinite(ganancia) ? P.Formato.porcentaje(ganancia) : '—') + '</td>' +
          '<td>' + resultado(u) + '</td>' +
          '<td>' + duracion(u.tiempoMs) + '</td>' +
          '</tr>';
      }).join('');
      const notaNueva = '<p class="nota">Señales reales del radar con <b>RSI(12)</b>: entrada cuando RSI &lt; 25, salida cuando RSI &gt; 40 o al nivel de la variante. <b>TP 1,2 % sin SL</b> en 17 pares positivos; <b>SL 3 % sin TP</b> en 13 pares positivos. La ganancia/pérdida es bruta, sin comisiones ni slippage. La hora de cierre es la del cierre de la vela RSI; en TP/SL es la vela que tocó el nivel (el intrabar de 15m no permite el minuto exacto). Los tiempos se calculan con las señales ya cerradas del radar y se actualizan en cada corrida. No se mezclan las variantes. No es asesoría financiera.</p>';
      const cuerpo = bloques +
        (filas
          ? '<h3 class="aciertos-subtitulo">Últimas señales RSI</h3>' +
            '<div class="tabla-envoltura"><table class="tabla"><thead><tr>' +
            '<th>Emitida</th><th>Cierre</th><th>Variante</th><th>Par</th><th class="num">RSI</th>' +
            '<th class="num">Entrada</th><th class="num">Salida</th>' +
            '<th class="num">Ganancia/Pérdida</th><th>Resultado</th><th>Tiempo</th>' +
            '</tr></thead><tbody>' + filas + '</tbody></table></div>'
          : '<p class="nota">Aún no hay señales RSI registradas.</p>') +
        (d.historicoBotsito
          ? '<p class="nota">El reporte anterior de Botsito se conserva aparte dentro del historial del radar; no se suma a estas cifras.</p>'
          : '');
      return '<div class="tarjeta">' + titulo(' · RSI 25/40') + notaNueva + cuerpo +
        '<div class="aciertos-pie">' + boton(cargando ? ' disabled' : '') +
        '<span class="nota">' + (d.actualizado ? 'Actualizado ' + fecha(d.actualizado) : 'Sin actualizar') +
        ' · tope ' + mostrarNumero(d.topeHoras || 48) + ' h</span></div></div>';
    }

    if (d.version !== 2 || d.criterio !== 'tp-sl') {
      return '<div class="tarjeta">' + titulo() + notaGeneral +
        '<div class="vacio"><strong>Actualizando el reporte al criterio de TP/stop</strong>' +
        'El radar está reiniciando las cifras del cierre a una hora. La próxima corrida guardará el nuevo reporte; las predicciones abiertas de Telegram se conservan.</div>' +
        '<div class="aciertos-pie">' + boton(cargando ? ' disabled' : '') +
        '<span class="nota">' + (d.actualizado ? 'Actualizado ' + fecha(d.actualizado) : 'Sin actualizar') + '</span></div></div>';
    }

    const r = d.resumen || {};
    const muestra = Number(r.muestra) || 0;
    const avisoBackfill = d.backfill && Number(d.backfill.senales) > 0
      ? '<p class="nota"><b>Muestra histórica:</b> incluye ' + mostrarNumero(d.backfill.senales) +
        ' señales del reporte anterior (medición a 1 h) reevaluadas con velas de 15m y el mismo criterio TP/stop; ' +
        'no son señales nuevas de Telegram.</p>'
      : '';
    const chip = r.tasa !== null && r.tasa !== undefined
      ? '<span class="chip ' + (muestra < 30 ? '' : r.tasa >= 55 ? 'alza' : r.tasa >= 45 ? 'oro' : 'baja') +
        '" title="' + (muestra < 30 ? 'Muestra preliminar: menos de 30 cierres' : 'Tasa de acierto por TP/stop') +
        '">' + formatoTasa(r.tasa) + ' · n=' + mostrarNumero(muestra) + '</span>'
      : '';
    const kpi = (etiqueta, valor, clase) => '<div class="aciertos-kpi' + (clase ? ' ' + clase : '') + '">' +
      '<span>' + etiqueta + '</span><b>' + valor + '</b></div>';
    const kpis = '<div class="aciertos-kpis">' +
      kpi('Aciertos', mostrarNumero(r.aciertos), 'ok') +
      kpi('Fallos', mostrarNumero(r.fallos), 'mal') +
      kpi('Tasa de acierto', formatoTasa(r.tasa), 'ok') +
      kpi('Muestra', mostrarNumero(muestra)) +
      kpi('En curso', mostrarNumero(r.pendientes)) +
      kpi('Sin cierre', mostrarNumero(r.sinCierre)) +
      '</div>';
    const meta = '<p class="aciertos-meta">IC 95 % (Wilson): <b>' + formatoIntervalo(r.intervalo) + '</b>' +
      (muestra < 30 ? ' · Muestra preliminar: menos de 30 cierres.' : '') + '</p>';

    const b = d.lineaBase;
    const lineaBase = b ? '<div class="aciertos-base"><strong>Línea base · Siempre compra</strong> ' +
      '<span>Mismas señales, mismas distancias de stop y objetivo, mismo tope. Muestra ' + mostrarNumero(b.muestra) + ': ' +
      mostrarNumero(b.aciertos) + ' aciertos / ' + mostrarNumero(b.fallos) + ' fallos · Tasa ' + formatoTasa(b.tasa) +
      ' · IC 95 % ' + formatoIntervalo(b.intervalo) + '. Su muestra puede no coincidir con la del sistema.</span></div>' : '';

    const tramos = Array.isArray(d.tramos) ? d.tramos : [];
    const minimoTramo = Number(d.muestraMinimaTramo) || 10;
    let calibracion = '';
    if (tramos.length) {
      const filasTramos = tramos.map((t) => {
        const suficiente = Boolean(t.suficiente);
        return '<tr>' +
          '<td>' + escapar(t.etiqueta || t.id || '—') + '</td>' +
          '<td class="num">' + mostrarNumero(t.muestra) + '</td>' +
          '<td class="num">' + mostrarNumero(t.aciertos) + '</td>' +
          '<td class="num">' + mostrarNumero(t.fallos) + '</td>' +
          '<td class="num">' + (suficiente ? formatoTasa(t.tasa) : '—') + '</td>' +
          '<td class="num">' + (suficiente ? formatoIntervalo(t.intervalo) : '—') + '</td>' +
          '</tr>';
      }).join('');
      calibracion = '<h3 class="aciertos-subtitulo">Calibración por tramos de fuerza</h3>' +
        '<div class="tabla-envoltura"><table class="tabla"><thead><tr>' +
        '<th>Tramo</th><th class="num">Muestra</th><th class="num">Aciertos</th><th class="num">Fallos</th>' +
        '<th class="num">Tasa</th><th class="num">IC 95 %</th>' +
        '</tr></thead><tbody>' + filasTramos + '</tbody></table></div>' +
        '<p class="nota">La tasa y el intervalo de cada tramo se muestran cuando hay al menos ' +
        mostrarNumero(minimoTramo) + ' cierres; con menos se muestra «—» para no sacar conclusiones de muestras mínimas.</p>';
    }

    const pares = Object.keys(d.porPar || {}).map((simbolo) => Object.assign({ simbolo }, d.porPar[simbolo]))
      .filter((p) => Number(p.senales) > 0)
      .sort((x, y) => (y.senales - x.senales) || (y.aciertos - x.aciertos) || x.simbolo.localeCompare(y.simbolo));
    const filasPares = pares.map((p) => {
      const muestraPar = p.muestra !== undefined
        ? Number(p.muestra) : (Number(p.aciertos) || 0) + (Number(p.fallos) || 0);
      return '<tr>' +
        '<td>' + escapar(p.simbolo) + '</td>' +
        '<td class="num">' + mostrarNumero(p.senales) + '</td>' +
        '<td class="num">' + mostrarNumero(muestraPar) + '</td>' +
        '<td class="num">' + mostrarNumero(p.aciertos) + '</td>' +
        '<td class="num">' + mostrarNumero(p.fallos) + '</td>' +
        '<td class="num">' + formatoTasa(p.tasa) + '</td>' +
        '</tr>';
    }).join('');

    const ultimas = Array.isArray(d.ultimas) ? d.ultimas.slice().reverse().slice(0, 8) : [];
    const resultado = (u) => {
      if (u.estado !== 'cerrada') return '<span class="chip oro">En curso</span>';
      if (u.resultado === 'acierto') return '<span class="chip alza" title="Tocó primero el objetivo">Acertó · objetivo</span>';
      if (u.resultado === 'fallo') return '<span class="chip baja" title="Tocó primero el stop">Falló · stop</span>';
      if (u.resultado === 'sinCierre') return '<span class="chip">Sin cierre</span>';
      if (u.resultado === 'empate') return '<span class="chip">Empate</span>';
      if (u.resultado === 'sinDatos') return '<span class="chip">Sin datos</span>';
      return '<span class="chip">Cerrada</span>';
    };
    const filasUltimas = ultimas.map((u) => {
      const accion = u.accion === 'comprar' ? 'Comprar' : u.accion === 'vender' ? 'Vender' : escapar(u.accion || '—');
      const fuerza = u.fuerza !== null && u.fuerza !== undefined && u.fuerza !== ''
        ? Number(u.fuerza) : NaN;
      const nivel = Number.isFinite(fuerza) ? P.Formato.numero(fuerza, 0) + '/100' : '—';
      return '<tr>' +
        '<td>' + (Number.isFinite(u.velaHora) ? P.Formato.horaCorta(u.velaHora) : '—') + '</td>' +
        '<td>' + escapar(u.simbolo || '—') + '</td>' +
        '<td>' + accion + '</td>' +
        '<td class="num">' + nivel + '</td>' +
        '<td>' + escapar(u.confianza || '—') + '</td>' +
        '<td>' + resultado(u) + '</td>' +
        '</tr>';
    }).join('');

    let cuerpo = kpis;
    if (!Number(r.senales)) {
      cuerpo += '<div class="vacio"><strong>Aún no hay señales con confianza mayor a 65/100</strong>' +
        'El radar guardará las señales y las cerrará cuando el precio toque primero el objetivo o el stop; ' +
        'si no tocan ninguno en 48 h quedan «sin cierre».</div>';
    } else {
      cuerpo += meta + lineaBase + calibracion;
      if (filasPares) {
        cuerpo += '<h3 class="aciertos-subtitulo">Por par</h3>' +
          '<div class="tabla-envoltura"><table class="tabla"><thead><tr>' +
          '<th>Par</th><th class="num">Señales</th><th class="num">Muestra</th>' +
          '<th class="num">Aciertos</th><th class="num">Fallos</th><th class="num">Tasa</th>' +
          '</tr></thead><tbody>' + filasPares + '</tbody></table></div>';
      }
      if (filasUltimas) {
        cuerpo += '<h3 class="aciertos-subtitulo">Últimas señales</h3>' +
          '<div class="tabla-envoltura"><table class="tabla"><thead><tr>' +
          '<th>Emitida</th><th>Par</th><th>Señal</th>' +
          '<th class="num" title="Nivel de confianza (fuerza de Botsito) sobre 100">Nivel</th>' +
          '<th>Confianza</th><th>Resultado</th>' +
          '</tr></thead><tbody>' + filasUltimas + '</tbody></table></div>';
      }
    }

    const pie = '<div class="aciertos-pie">' + boton(cargando ? ' disabled' : '') +
      '<span class="nota">' + (d.actualizado ? 'Actualizado ' + fecha(d.actualizado) : 'Sin actualizar') +
      (d.desde ? ' · desde ' + fecha(d.desde) : '') +
      ' · tope ' + mostrarNumero(d.topeHoras || 48) + ' h</span></div>';

    return '<div class="tarjeta">' + titulo(chip) + notaGeneral + avisoBackfill + cuerpo + pie + '</div>';
  },

  backtest(e) {
    const boton = '<button type="button" class="boton boton-primario" data-accion="backtest" ' +
      (e.backtestCargando ? 'disabled' : '') + ' style="width:auto">' +
      (e.backtestCargando ? 'Calculando…' : 'Ejecutar backtest') + '</button>';
    const b = e.backtest;
    if (!b) {
      return '<div class="tarjeta"><h2 class="tarjeta-titulo">' + icono('barras') + ' Backtest</h2>' +
        '<p class="nota" style="margin:0 0 12px">Corre las cuatro estrategias sobre las últimas 1000 velas cerradas de ' +
        escapar(e.simbolo) + ' (' + escapar(e.marco) + ') y compara resultado, acierto y caída máxima. ' +
        'Comisión 0,1 % por lado y deslizamiento 0,02 %.</p>' + boton + '</div>';
    }
    const m = b.mejor.metricas;
    const signo = (valor) => (valor >= 0 ? 'pos' : 'neg');
    const kpi = (titulo, valor, clase) => '<div class="kpi"><div class="kpi-titulo">' + escapar(titulo) + '</div>' +
      '<div class="kpi-valor ' + (clase || '') + '">' + valor + '</div></div>';
    const factor = m.factor === null ? '—' : P.Formato.numero(m.factor, 2);

    const filas = b.filas.map((fila) => {
      const mm = fila.metricas;
      const mejor = fila.id === b.mejor.id;
      return '<tr class="' + (mejor ? 'fila-mejor' : '') + '">' +
        '<td>' + escapar(fila.nombre) + (mejor ? ' <span class="chip alza" style="font-size:8px">mejor</span>' : '') + '</td>' +
        '<td class="num">' + mm.total + '</td>' +
        '<td class="num">' + P.Formato.numero(mm.acierto, 1) + ' %</td>' +
        '<td class="num">' + (mm.factor === null ? '—' : P.Formato.numero(mm.factor, 2)) + '</td>' +
        '<td class="num ' + signo(mm.expectativa) + '">' + P.Formato.porcentaje(mm.expectativa) + '</td>' +
        '<td class="num neg">' + P.Formato.numero(mm.caidaMaxima, 1) + ' %</td>' +
        '<td class="num ' + signo(mm.retorno) + '">' + P.Formato.porcentaje(mm.retorno) + '</td>' +
        '</tr>';
    }).join('');

    return '<div class="tarjeta"><h2 class="tarjeta-titulo">' + icono('barras') + ' Backtest' +
      '<span class="contador">' + b.velas + ' velas · ' + escapar(b.simbolo) + ' ' + escapar(b.marco) + '</span></h2>' +
      '<div class="fila" style="justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">' +
      '<p class="nota" style="margin:0">Mejor estrategia: <b>' + escapar(b.mejor.nombre) + '</b>. ' +
      'Resultados con comisión y deslizamiento; el pasado no garantiza el futuro.</p>' + boton + '</div>' +
      '<div class="kpis">' +
      kpi('Operaciones', String(m.total)) +
      kpi('Acierto', P.Formato.numero(m.acierto, 1) + ' %') +
      kpi('Factor de beneficio', factor) +
      kpi('Expectativa', P.Formato.porcentaje(m.expectativa), signo(m.expectativa)) +
      kpi('Caída máxima', P.Formato.numero(m.caidaMaxima, 1) + ' %', 'neg') +
      kpi('Retorno', P.Formato.porcentaje(m.retorno), signo(m.retorno)) +
      '</div>' +
      '<div class="tabla-envoltura"><table class="tabla tabla-backtest"><thead><tr>' +
      '<th>Estrategia</th><th class="num">Ops</th><th class="num">Acierto</th><th class="num">Factor</th>' +
      '<th class="num">Expectativa</th><th class="num">Caída</th><th class="num">Retorno</th>' +
      '</tr></thead><tbody>' + filas + '</tbody></table></div>' +
      '<h3 class="subtitulo">Curva de capital · ' + escapar(b.mejor.nombre) + '</h3>' +
      '<div class="lienzo" style="height:170px"><canvas id="equidad" aria-label="Curva de capital del backtest"></canvas></div>' +
      '<p class="nota">Una posición a la vez, entrada en la apertura siguiente a la señal, salida por objetivo, stop, ' +
      'señal contraria o 40 velas. La curva arranca en 100.</p>' +
      '</div>';
  },
  educacion(e) {
    return vistaEducacion(e);
  }
};

/* ------------------------------------------------------------ educación */

function chipEducacion(direccion) {
  const clase = direccion === 'Alcista' ? 'alza' : direccion === 'Bajista' ? 'baja' : 'neutral';
  return '<span class="chip ' + clase + ' edu-chip">' + escapar(direccion) + '</span>';
}

function svgVelasEducacion(p) {
  const velas = Array.isArray(p.velas) ? p.velas : [];
  const W = 320, H = 165, izq = 14, der = 14, arriba = 12, abajo = 18;
  const n = Math.max(1, velas.length);
  const min = Math.min.apply(null, velas.map((v) => v[3])) - 4;
  const max = Math.max.apply(null, velas.map((v) => v[2])) + 4;
  const ancho = W - izq - der;
  const paso = ancho / n;
  const y = (v) => arriba + ((max - v) / (max - min || 1)) * (H - arriba - abajo);
  const x = (i) => izq + paso * (i + 0.5);
  let s = '<svg class="edu-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + escapar('Diagrama de velas: ' + p.nombre) + '">';
  for (let k = 1; k <= 3; k += 1) {
    const yy = arriba + ((H - arriba - abajo) * k) / 4;
    s += '<line class="edu-rejilla" x1="' + izq + '" x2="' + (W - der) + '" y1="' + yy + '" y2="' + yy + '"/>';
  }
  if (Array.isArray(p.zona)) {
    const a = Math.max(0, p.zona[0]);
    const b = Math.min(n - 1, p.zona[1]);
    const zx = izq + paso * a + 1;
    const zw = paso * (b - a + 1) - 2;
    s += '<rect class="edu-zona" x="' + zx.toFixed(1) + '" y="' + (arriba - 2) + '" width="' + Math.max(4, zw).toFixed(1) + '" height="' + (H - arriba - abajo + 4) + '" rx="8"/>';
  }
  velas.forEach((v, i) => {
    const o = v[0], c = v[1], h = v[2], l = v[3];
    const clase = c > o ? 'alza' : c < o ? 'baja' : 'neutro';
    const xc = x(i);
    const top = Math.min(y(o), y(c));
    const cuerpo = Math.max(1.6, Math.abs(y(o) - y(c)));
    s += '<line class="edu-mecha ' + clase + '" x1="' + xc.toFixed(1) + '" x2="' + xc.toFixed(1) + '" y1="' + y(h).toFixed(1) + '" y2="' + y(l).toFixed(1) + '"/>';
    s += '<rect class="edu-cuerpo ' + clase + '" x="' + (xc - 5).toFixed(1) + '" y="' + top.toFixed(1) + '" width="10" height="' + cuerpo.toFixed(1) + '" rx="1.6"/>';
  });
  s += '</svg>';
  return s;
}

function svgGraficoEducacion(p) {
  const W = 320, H = 165, izq = 14, der = 14, arriba = 12, abajo = 18;
  const xt = (t) => izq + (t / 100) * (W - izq - der);
  const yt = (v) => arriba + ((100 - v) / 100) * (H - arriba - abajo);
  let s = '<svg class="edu-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + escapar('Diagrama esquemático: ' + p.nombre) + '">';
  for (let k = 1; k <= 3; k += 1) {
    const yy = arriba + ((H - arriba - abajo) * k) / 4;
    s += '<line class="edu-rejilla" x1="' + izq + '" x2="' + (W - der) + '" y1="' + yy + '" y2="' + yy + '"/>';
  }
  (p.tendencias || []).forEach((linea) => {
    const pts = linea.map((pt) => xt(pt[0]).toFixed(1) + ',' + yt(pt[1]).toFixed(1)).join(' ');
    s += '<polyline class="edu-tendencia" points="' + pts + '"/>';
  });
  (p.niveles || []).forEach((n) => {
    const x1 = xt(n.desde == null ? 0 : n.desde);
    const x2 = xt(n.hasta == null ? 100 : n.hasta);
    const yy = yt(n.p);
    s += '<line class="edu-nivel ' + (n.tipo || 'nivel') + '" x1="' + x1.toFixed(1) + '" y1="' + yy.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + yy.toFixed(1) + '"/>';
    if (n.etiqueta) {
      s += '<text class="edu-etiqueta ' + (n.tipo || 'nivel') + '" x="' + (x2 - 2).toFixed(1) + '" y="' + Math.max(10, yy - 4).toFixed(1) + '" text-anchor="end">' + escapar(n.etiqueta) + '</text>';
    }
  });
  const pts = (p.puntos || []).map((pt) => xt(pt[0]).toFixed(1) + ',' + yt(pt[1]).toFixed(1)).join(' ');
  s += '<polyline class="edu-trayectoria" points="' + pts + '"/>';
  s += '</svg>';
  return s;
}

function tarjetaEducacion(p, tipo, abiertos) {
  const abierto = abiertos && abiertos[p.id] ? ' open' : '';
  const figura = tipo === 'vela' ? svgVelasEducacion(p) : svgGraficoEducacion(p);
  const secciones = tipo === 'vela'
    ? [['Cómo se identifica', p.identificacion], ['Lectura', p.lectura], ['Confirmación y gestión', p.confirmacion]]
    : [['Cómo se forma', p.identificacion], ['Lectura', p.lectura], ['Entrada, stop y objetivo', p.confirmacion]];
  const cuerpo = secciones.map(([titulo, texto]) => '<p><b>' + titulo + '.</b> ' + escapar(texto) + '</p>').join('');
  const tipoTxt = tipo === 'vela' ? '' : ' <span class="edu-patron-tipo">' + escapar(p.tipo || '') + '</span>';
  return '<details class="edu-patron" data-educacion="' + escapar(p.id) + '"' + abierto + '>' +
    '<summary class="edu-patron-resumen">' +
      '<span class="edu-figura">' + figura + '</span>' +
      '<span class="edu-patron-cabecera"><strong>' + escapar(p.nombre) + '</strong>' + chipEducacion(p.direccion) + '</span>' +
      tipoTxt +
      '<span class="edu-patron-frase">' + escapar(p.resumen) + '</span>' +
    '</summary>' +
    '<div class="edu-patron-cuerpo">' + cuerpo + '</div>' +
  '</details>';
}

function vistaVelasEducacion(abiertos) {
  const v = Educacion.velas;
  let html = '<div class="edu-intro"><h3 class="edu-seccion-titulo">' + escapar(v.titulo) + '</h3><p>' + escapar(v.intro) + '</p></div>';
  v.grupos.forEach((g) => {
    html += '<div class="edu-grupo"><h4 class="edu-grupo-titulo">' + escapar(g.nombre) + '</h4>' +
      '<p class="edu-grupo-desc">' + escapar(g.descripcion) + '</p>' +
      '<div class="edu-grid">' + g.items.map((p) => tarjetaEducacion(p, 'vela', abiertos)).join('') + '</div></div>';
  });
  html += '<p class="nota edu-aviso">Abre cada ficha para leer cómo se identifica, qué significa y cómo se confirma. Un patrón no es una orden ni una promesa: el contexto, la tendencia previa y el volumen son parte de la lectura.</p>';
  return html;
}

function vistaGraficosEducacion(abiertos) {
  const g = Educacion.graficos;
  return '<div class="edu-intro"><h3 class="edu-seccion-titulo">' + escapar(g.titulo) + '</h3><p>' + escapar(g.intro) + '</p></div>' +
    '<div class="edu-grid">' + g.items.map((p) => tarjetaEducacion(p, 'grafico', abiertos)).join('') + '</div>' +
    '<p class="nota edu-aviso">Abre cada ficha para ver cómo se forma, qué indica y cómo se plantean la entrada, el stop y el objetivo. Las líneas de «objetivo» son referencias de medición, no resultados garantizados.</p>';
}

function tablaRiesgoEducacion(r) {
  const t = r.tabla;
  const ej = r.ejemplo;
  const filas = t.filas.map((f) => {
    const primero = String(f.neto).charAt(0);
    const clase = primero === '+' ? 'pos' : (primero === '-' || primero === '−') ? 'neg' : '';
    return '<tr><td>' + escapar(f.br) + '</td><td>' + escapar(f.acierto) + '</td>' +
      '<td class="edu-num">' + escapar(f.ganancia) + '</td><td class="edu-num">' + escapar(f.perdida) + '</td>' +
      '<td class="edu-num ' + clase + '">' + escapar(f.neto) + '</td></tr>';
  }).join('');
  return '<h5 class="edu-subtitulo">' + escapar(t.titulo) + '</h5>' +
    '<div class="edu-tabla-wrap"><table class="edu-tabla"><thead><tr><th>B:R</th><th>Acierto</th><th>Ganancia A</th><th>Pérdida B</th><th>Neto A−B</th></tr></thead><tbody>' + filas + '</tbody></table></div>' +
    '<p class="edu-nota-tabla">' + escapar(t.nota) + '</p>' +
    '<div class="edu-ejemplo"><h5 class="edu-subtitulo">' + escapar(ej.titulo) + '</h5>' +
      '<div class="edu-niveles">' +
        '<div><span>Compra</span><strong>' + escapar(ej.compra) + '</strong></div>' +
        '<div><span>Objetivo</span><strong class="pos">' + escapar(ej.objetivo) + '</strong></div>' +
        '<div><span>Stop</span><strong class="neg">' + escapar(ej.stop) + '</strong></div>' +
        '<div><span>Gana</span><strong class="pos">' + escapar(ej.gana) + '</strong></div>' +
        '<div><span>Pierde</span><strong class="neg">' + escapar(ej.pierde) + '</strong></div>' +
      '</div>' +
      '<p>' + escapar(ej.texto) + '</p>' +
    '</div>';
}

function ocoRiesgoEducacion(o) {
  const bloque = (x) => '<div><h5 class="edu-subtitulo">' + escapar(x.titulo) + '</h5><ul class="edu-oco-lista">' +
    x.filas.map((f) => '<li><span>' + escapar(f[0]) + '</span><strong>' + escapar(f[1]) + '</strong></li>').join('') +
    '</ul></div>';
  return '<div class="edu-oco"><h5 class="edu-subtitulo">' + escapar(o.titulo) + '</h5>' +
    '<div class="edu-oco-grid">' + bloque(o.inicial) + bloque(o.ajuste) + '</div>' +
    '<p class="edu-nota-tabla">' + escapar(o.texto) + '</p></div>';
}

function vistaRiesgoEducacion() {
  const r = Educacion.riesgo;
  let html = '<div class="edu-intro"><h3 class="edu-seccion-titulo">Control de riesgo</h3><p>' + escapar(r.intro) + '</p>' +
    '<p class="edu-fuente"><b>Fuente:</b> ' + escapar(r.fuente) + '</p></div>';
  r.bloques.forEach((b) => {
    html += '<div class="edu-bloque"><h4>' + escapar(b.titulo) + '</h4>';
    (b.parrafos || []).forEach((p) => { html += '<p>' + escapar(p) + '</p>'; });
    if (b.lista) html += '<ul class="edu-lista">' + b.lista.map((x) => '<li>' + escapar(x) + '</li>').join('') + '</ul>';
    if (b.tabla) html += tablaRiesgoEducacion(r);
    if (b.oco) html += ocoRiesgoEducacion(r.oco);
    html += '</div>';
  });
  html += '<p class="nota edu-aviso">' + escapar(r.cierre) + '</p>';
  return html;
}

function vistaEstrategiasEducacion() {
  const es = Educacion.estrategias;
  const mapa = es.mapeo.map((f) => '<tr><td>' + escapar(f[0]) + '</td><td>' + escapar(f[1]) + '</td></tr>').join('');
  const cards = es.items.map((s) =>
    '<article class="edu-estrategia">' +
      '<h4>' + escapar(s.nombre) + ' <span class="chip neutral edu-chip">' + escapar(s.tipo) + '</span></h4>' +
      '<p><b>Idea.</b> ' + escapar(s.idea) + '</p>' +
      '<p><b>En el documento.</b> ' + escapar(s.documento) + '</p>' +
      '<p><b>En el panel.</b> ' + escapar(s.panel) + '</p>' +
      '<p class="edu-parametros"><b>Parámetros.</b> ' + escapar(s.parametros) + '</p>' +
    '</article>'
  ).join('');
  return '<div class="edu-intro"><h3 class="edu-seccion-titulo">' + escapar(es.titulo) + '</h3><p>' + escapar(es.intro) + '</p></div>' +
    '<h4 class="edu-grupo-titulo">Del documento al panel</h4>' +
    '<div class="edu-tabla-wrap"><table class="edu-tabla edu-tabla-mapa"><thead><tr><th>Documento</th><th>En el panel</th></tr></thead><tbody>' + mapa + '</tbody></table></div>' +
    '<div class="edu-grid edu-grid-estrategias">' + cards + '</div>' +
    '<div class="edu-bloque"><h4>Cómo probarlas</h4><ul class="edu-lista">' + es.usar.map((x) => '<li>' + escapar(x) + '</li>').join('') + '</ul></div>' +
    '<p class="nota edu-aviso">' + escapar(es.nota) + '</p>';
}

function vistaEducacion(e) {
  const seccion = (e && e.educacion && e.educacion.seccion) || 'velas';
  const abiertos = (e && e.educacion && e.educacion.abiertos) || {};
  const pestanas = [
    ['velas', 'Patrones de velas'],
    ['graficos', 'Patrones gráficos'],
    ['riesgo', 'Control de riesgo'],
    ['estrategias', 'Estrategias']
  ];
  const botones = pestanas.map(([id, nombre]) => {
    const activa = seccion === id;
    return '<button type="button" role="tab" aria-selected="' + activa + '" aria-pressed="' + activa + '" data-accion="educacion-tab" data-seccion="' + id + '">' + nombre + '</button>';
  }).join('');
  let cuerpo;
  if (seccion === 'graficos') cuerpo = vistaGraficosEducacion(abiertos);
  else if (seccion === 'riesgo') cuerpo = vistaRiesgoEducacion();
  else if (seccion === 'estrategias') cuerpo = vistaEstrategiasEducacion();
  else cuerpo = vistaVelasEducacion(abiertos);
  return '<div class="tarjeta educacion">' +
    '<div class="edu-cabecera"><div><h2 class="tarjeta-titulo">' + icono('libro') + ' Educación</h2>' +
    '<p class="nota">Material de estudio de Predictor Cripto: patrones de velas, patrones gráficos, control de riesgo y estrategias. <b>Solo lectura</b>: no se descarga, no se imprime y no se comparte como archivo.</p></div>' +
    '<span class="chip neutral edu-chip">Solo lectura</span></div>' +
    '<div class="pestanas edu-pestanas" role="tablist" aria-label="Temas de educación">' + botones + '</div>' +
    '<div class="edu-cuerpo" id="edu-cuerpo">' + cuerpo + '</div>' +
    '<p class="nota edu-pie">Material educativo con resúmenes y diagramas propios a partir de los apuntes aportados. No es asesoría financiera. Los patrones y las estrategias no garantizan resultados.</p>' +
  '</div>';
}

function ficha(titulo, valor, texto, tono) {
  return '<div class="ficha" style="--tono:' + (tono || 'var(--acento)') + '">' +
    '<div class="ficha-cabecera"><span class="ficha-titulo">' + icono('actividad') + ' ' + escapar(titulo) + '</span>' +
    '<span class="insignia-cifra">' + escapar(valor) + '</span></div>' +
    '<p class="ficha-texto">' + escapar(texto) + '</p></div>';
}

function nivel(clase, titulo, valor, extra, claseExtra) {
  return '<div class="nivel ' + clase + '">' +
    '<div class="nivel-titulo">' + escapar(titulo) + '</div>' +
    '<div class="nivel-cifra">' + (Number.isFinite(valor) ? P.Formato.precio(valor) : '—') + '</div>' +
    (extra ? '<div class="nivel-extra ' + (claseExtra || '') + '">' + escapar(extra) + '</div>' : '') +
    '</div>';
}

/* ------------------------------------------------------------ cálculos de la vista */

function recalcular() {
  const r = P.calcularSenales(estado.estrategia, estado.velas, estado.parametros);
  estado.senales = r.senales;
  estado.metricas = r.metricas;
  estado.senalesRecientes = P.filtrarSenales(estado.velas, r.senales, estado.parametros.tp, estado.parametros.sl);
  estado.series = G ? G.Indicadores.series(estado.velas, estado.marco) : null;
  const rsiAnterior = estado.indicadores && Number.isFinite(estado.indicadores.rsi)
    ? estado.indicadores.rsi
    : estado.rsiPrevio;
  estado.indicadores = P.Motor.medirIndicadores(estado.velas, estado.parametros, r.metricas);
  estado.rsiPrevio = Number.isFinite(rsiAnterior) ? rsiAnterior : null;
  estado.diagnostico = P.Motor.diagnosticar({
    simbolo: estado.simbolo,
    marco: estado.marco,
    velas: estado.velas,
    senal: senalUltima(),
    indicadores: estado.indicadores,
    tendencias: estado.tendencias,
    miedo: estado.miedo,
    volumenRelativo: estado.indicadores.volumenRelativo
  });
  estado.botsito = P.Botsito
    ? P.Botsito.leer(estado.velas, estado.tendencias, estado.parametros, estado.marco)
    : null;
  revisarAlertasRSI();
  return estado.diagnostico;
}

function senalUltima() {
  if (!estado.senales.length) return null;
  for (let i = estado.senales.length - 1; i >= 0; i -= 1) {
    if (estado.senales[i] && estado.senales[i].accion !== 'NONE') return estado.senales[i];
  }
  return null;
}

/* ------------------------------------------------------------ pintado */

function pintarAviso() {
  const aviso = nodo('aviso');
  if (!aviso) return;
  if (estado.aviso) {
    aviso.hidden = false;
    aviso.className = 'aviso' + (estado.aviso.tipo === 'error' ? ' error' : '');
    aviso.innerHTML = escapar(estado.aviso.texto) +
      (estado.avisoAccion ? ' <button type="button" data-accion="' + estado.avisoAccion + '">' + escapar(estado.avisoTexto || 'Reintentar') + '</button>' : '');
  } else {
    aviso.hidden = true;
    aviso.innerHTML = '';
  }
}

function pintar() {
  if (!nodo('cinta')) return;
  escribir('cinta', Vistas.cinta(estado));
  escribir('marcos', Vistas.marcos(estado));
  escribir('barra-grafico', Vistas.barraGrafico(estado));
  escribir('insignia-rsi', Vistas.rsiInsignia(estado));
  escribir('medidor-miedo', Vistas.miedo(estado));
  escribir('panel-estrategia', Vistas.estrategia(estado));
  escribir('panel-noticias', Vistas.noticias(estado));
  escribir('botsito-lectura', Vistas.botsitoLectura(estado));
  escribir('botsito-hilo', Vistas.botsitoHilo(estado));
  escribir('botsito-sugerencias', Vistas.botsitoSugerencias(estado));
  escribir('panel-oportunidades', Vistas.oportunidades(estado));
  escribir('panel-radar', Vistas.radar(estado));
  escribir('panel-aciertos', Vistas.aciertos(estado));
  escribir('calculadora-resultado', Vistas.calculadoraResultado(estado));
  escribir('panel-senales', Vistas.senales(estado));
  escribir('panel-rsi', Vistas.rsiPanel(estado));
  escribir('panel-prediccion', Vistas.prediccion(estado));
  escribir('panel-analisis', Vistas.analisis(estado));
  escribir('panel-alertas', Vistas.alertas(estado));
  escribir('panel-diario', Vistas.diario(estado));
  escribir('leyenda-grafico', Vistas.leyenda(estado));
  const titulo = nodo('titulo-grafico');
  if (titulo) titulo.innerHTML = Vistas.cabeceraGrafico(estado);
  escribir('cuenta', Vistas.cuenta(estado));
  escribir('panel-backtest', Vistas.backtest(estado));
  escribir('panel-educacion', Vistas.educacion(estado));
  actualizarFiltroBotones();
  actualizarCursor();

  const muro = nodo('muro');
  if (muro) {
    muro.hidden = !estado.muro;
    muro.innerHTML = estado.muro ? Vistas.muro(estado) : '';
  }

  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.className = estado.tema;
  }
  pintarAviso();
  const cargando = nodo('cargando');
  if (cargando) cargando.hidden = !estado.cargando;

  dibujarTodo();
}

/* ------------------------------------------------------------ curva del backtest */

function dibujarEquidad() {
  const preparado = prepararLienzo(nodo('equidad'));
  if (!preparado) return;
  const corrida = estado.backtest;
  if (!corrida || !corrida.mejor) return;
  const { ctx, ancho, alto } = preparado;
  const curva = corrida.mejor.curva;
  if (!curva || curva.length < 2) return;

  const izq = 6;
  const der = 52;
  const arr = 10;
  const aba = 8;
  const anchoUtil = ancho - izq - der;
  const altoUtil = alto - arr - aba;

  const valores = curva.map((p) => p.capital).concat([100]);
  let minimo = Math.min(...valores);
  let maximo = Math.max(...valores);
  const margen = (maximo - minimo) * 0.12 || 1;
  minimo -= margen;
  maximo += margen;
  const rango = maximo - minimo || 1;

  const x = (i) => izq + (i / (curva.length - 1)) * anchoUtil;
  const y = (v) => arr + ((maximo - v) / rango) * altoUtil;

  const tinta = color('--tenue', '#8fa3c0');
  const rejilla = color('--rejilla', 'rgba(143,163,192,0.12)');
  const acento = color('--acento', '#22d3ee');
  const sube = color('--sube', '#10b981');
  const baja = color('--baja', '#f43f5e');

  ctx.font = '9px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let k = 0; k <= 3; k += 1) {
    const valor = minimo + (rango * k) / 3;
    const py = y(valor);
    ctx.strokeStyle = rejilla;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(izq, py); ctx.lineTo(ancho - der, py); ctx.stroke();
    ctx.fillStyle = tinta;
    ctx.fillText(valor.toFixed(0), ancho - der + 6, py);
  }

  // línea base 100
  ctx.save();
  ctx.strokeStyle = tinta;
  ctx.globalAlpha = 0.45;
  ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(izq, y(100)); ctx.lineTo(ancho - der, y(100)); ctx.stroke();
  ctx.restore();

  const final = curva[curva.length - 1].capital;
  const tono = final >= 100 ? sube : baja;

  // área
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x(0), y(100));
  for (let i = 0; i < curva.length; i += 1) ctx.lineTo(x(i), y(curva[i].capital));
  ctx.lineTo(x(curva.length - 1), y(100));
  ctx.closePath();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = tono;
  ctx.fill();
  ctx.restore();

  // línea
  ctx.beginPath();
  for (let i = 0; i < curva.length; i += 1) {
    const px = x(i);
    const py = y(curva[i].capital);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = acento;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // último punto
  ctx.beginPath();
  ctx.arc(x(curva.length - 1), y(final), 2.6, 0, Math.PI * 2);
  ctx.fillStyle = tono;
  ctx.fill();

  ctx.fillStyle = tono;
  ctx.font = 'bold 10px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(final.toFixed(1), ancho - der - 2, arr);
}

/* ------------------------------------------------------------ acciones */

let solicitudVelas = 0;

async function cargarVelas() {
  const token = ++solicitudVelas;
  const simboloPedido = estado.simbolo;
  const marcoPedido = estado.marco;
  estado.cargando = true;
  estado.aviso = null;
  estado.avisoAccion = null;
  pintar();
  const limite = (P.MARCOS.find((m) => m.id === estado.marco) || P.MARCOS[2]).limite;

  if (estado.demo) {
    estado.velas = P.Datos.velasDemo(estado.simbolo, estado.marco, limite);
    estado.precioPrevio = Number.isFinite(estado.precioEnVivo) ? estado.precioEnVivo : null;
    estado.precioEnVivo = estado.velas[estado.velas.length - 1].cierre;
    estado.fuente = 'demostración';
    estado.cargando = false;
    recalcular();
    pintar();
    return;
  }

  const respuesta = await P.Datos.pedirVelas(estado.simbolo, estado.marco, limite);
  if (token !== solicitudVelas || simboloPedido !== estado.simbolo || marcoPedido !== estado.marco) return;
  if (!respuesta.velas.length) {
    estado.cargando = false;
    estado.aviso = { tipo: 'error', texto: 'No se pudo traer las velas de Binance (' + (respuesta.error || 'sin detalle') + ').' };
    estado.avisoAccion = 'demo';
    estado.avisoTexto = 'Usar datos de demostración';
    pintar();
    return;
  }
  // La última vela que devuelve Binance está en curso: se descarta para que
  // los indicadores y las señales trabajen con velas cerradas.
  const crudas = respuesta.velas;
  estado.velas = crudas.length > 2 ? crudas.slice(0, -1) : crudas;
  const ticker = estado.tickers[estado.simbolo];
  estado.precioPrevio = Number.isFinite(estado.precioEnVivo) ? estado.precioEnVivo
    : (ticker && Number.isFinite(ticker.precio) ? ticker.precio : null);
  estado.precioEnVivo = ticker && Number.isFinite(ticker.precio)
    ? ticker.precio
    : estado.velas[estado.velas.length - 1].cierre;
  estado.fuente = respuesta.fuente;
  estado.cargando = false;
  recalcular();
  pintar();
  cargarContexto();
}

async function cargarContexto() {
  const simboloPedido = estado.simbolo;
  estado.analizando = true;
  const tareas = [];
  const pedirTendencia = (marco) => P.Datos.pedirVelas(estado.simbolo, marco, 220).then((r) => (r.velas.length ? P.Motor.tendencia(r.velas, 20, 50) : null)).catch(() => null);
  tareas.push(pedirTendencia('1h').then((t) => { if (simboloPedido === estado.simbolo) estado.tendencias.hora = t; }));
  tareas.push(pedirTendencia('4h').then((t) => { if (simboloPedido === estado.simbolo) estado.tendencias.cuatro = t; }));
  tareas.push(
    fetch(P.Datos.URL_MIEDO)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const v = d && d.data && d.data[0] ? Number(d.data[0].value) : NaN;
        if (simboloPedido === estado.simbolo) estado.miedo = Number.isFinite(v) ? v : null;
      })
      .catch(() => { if (simboloPedido === estado.simbolo) estado.miedo = null; })
  );
  await Promise.all(tareas);
  if (simboloPedido !== estado.simbolo) return;
  estado.analizando = false;
  recalcular();
  pintar();
}

function guardarEstado() {
  P.Almacen.guardar({
    version: P.VERSION_ESTADO,
    simbolo: estado.simbolo,
    marco: estado.marco,
    estrategia: estado.estrategia,
    tema: estado.tema,
    parametros: estado.parametros,
    diario: estado.diario,
    grafico: {
      tipo: estado.grafico.tipo,
      log: estado.grafico.log,
      superpuestos: estado.grafico.superpuestos,
      oscilador: estado.grafico.oscilador,
      dibujos: estado.grafico.dibujos,
      alertas: estado.grafico.alertas,
      favoritos: estado.grafico.favoritos,
      paresPersonalizados: estado.grafico.paresPersonalizados,
      filtroCinta: estado.grafico.filtroCinta,
      visibles: estado.grafico.visibles,
      desplazamiento: estado.grafico.desplazamiento
    }
  });
}

function cargarEstadoGuardado() {
  const datos = P.Almacen.leer();
  if (!datos) return;
  const guardado = datos.grafico && typeof datos.grafico === 'object' ? datos.grafico : {};
  const config = G ? G.normalizarConfig(guardado) : {};
  if (config.tipo) estado.grafico.tipo = config.tipo;
  if (typeof config.log === 'boolean') estado.grafico.log = config.log;
  if (config.superpuestos) estado.grafico.superpuestos = config.superpuestos;
  if (config.oscilador) estado.grafico.oscilador = config.oscilador;
  if (config.dibujos) estado.grafico.dibujos = config.dibujos;
  if (Number.isFinite(config.visibles)) estado.grafico.visibles = config.visibles;
  estado.grafico.herramienta = 'ninguna';

  const personalizados = [];
  if (Array.isArray(guardado.paresPersonalizados)) {
    for (const bruto of guardado.paresPersonalizados.slice(0, 20)) {
      const par = P.normalizarPar(bruto);
      if (par && !P.PARES.includes(par) && !personalizados.includes(par)) personalizados.push(par);
    }
  }
  estado.grafico.paresPersonalizados = personalizados;

  const disponibles = P.PARES.concat(personalizados);
  if (Array.isArray(guardado.favoritos)) {
    estado.grafico.favoritos = guardado.favoritos
      .filter((p) => typeof p === 'string' && disponibles.includes(p))
      .slice(0, 40);
  }
  if (guardado.filtroCinta === 'favoritos' || guardado.filtroCinta === 'todos') {
    estado.grafico.filtroCinta = guardado.filtroCinta;
  }
  estado.grafico.alertas = G ? G.Alertas.sanitizar(guardado.alertas) : [];
  const atras = Math.max(0, Math.round(Number(guardado.desplazamiento) || 0));
  estado.grafico.desplazamiento = atras;

  if (typeof datos.simbolo === 'string') {
    const normal = P.normalizarPar(datos.simbolo);
    if (normal && disponibles.includes(normal)) estado.simbolo = normal;
    else if (P.PARES.includes(datos.simbolo)) estado.simbolo = datos.simbolo;
  }
  if (typeof datos.marco === 'string' && P.MARCOS.some((m) => m.id === datos.marco)) estado.marco = datos.marco;
  if (typeof datos.estrategia === 'string' && P.ESTRATEGIAS.some((s) => s.id === datos.estrategia)) estado.estrategia = datos.estrategia;
  if (datos.tema === 'claro' || datos.tema === 'oscuro') estado.tema = datos.tema;
  if (datos.parametros && typeof datos.parametros === 'object') {
    Object.keys(estado.parametros).forEach((k) => {
      if (typeof datos.parametros[k] === typeof estado.parametros[k]) estado.parametros[k] = datos.parametros[k];
    });
  }
  if (Array.isArray(datos.diario)) estado.diario = datos.diario.slice(0, 200);
}

function aplicarParametro(clave, valor) {
  const p = estado.parametros;
  if (!(clave in p)) return;
  p[clave] = typeof p[clave] === 'boolean' ? Boolean(valor) : Number(valor);
  const etiqueta = (typeof document !== 'undefined' && document.querySelector)
    ? document.querySelector('[data-valor="' + clave + '"]')
    : null;
  if (etiqueta) {
    const paso = clave === 'bbDesv' || clave === 'tp' || clave === 'sl' ? 0.1 : 1;
    const sufijo = clave === 'bbDesv' ? ' σ' : (clave === 'tp' || clave === 'sl') ? ' %' : '';
    etiqueta.textContent = (paso < 1 ? p[clave].toFixed(1) : String(p[clave])) + sufijo;
  }
  recalcular();
  escribir('panel-senales', Vistas.senales(estado));
  escribir('panel-prediccion', Vistas.prediccion(estado));
  escribir('botsito-lectura', Vistas.botsitoLectura(estado));
  escribir('panel-analisis', Vistas.analisis(estado));
  escribir('insignia-rsi', Vistas.rsiInsignia(estado));
  escribir('titulo-grafico', Vistas.cabeceraGrafico(estado));
  dibujarTodo();
  guardarEstado();
}

/* ------------------------------------------------------------ cinta en vivo */

let socket = null;

function conectarCinta() {
  if (typeof WebSocket === 'undefined') return;
  try {
    if (socket) socket.close();
    const pares = P.PARES.concat(estado.grafico.paresPersonalizados || []);
    socket = new WebSocket(P.Datos.urlCinta(pares));
    socket.onopen = () => { estado.conectado = true; };
    socket.onclose = () => { estado.conectado = false; };
    socket.onerror = () => { estado.conectado = false; };
    socket.onmessage = (evento) => {
      try {
        const datos = JSON.parse(evento.data);
        const t = datos && datos.data ? datos.data : datos;
        if (!t || !t.s) return;
        const par = pares.find((p) => P.Datos.parBinance(p) === t.s);
        if (!par) return;
        const anterior = estado.tickers[par] ? estado.tickers[par].precio : null;
        estado.preciosPrevios[par] = Number.isFinite(anterior) ? anterior : null;
        if (par === estado.simbolo) estado.precioPrevio = Number.isFinite(anterior) ? anterior : null;
        estado.tickers[par] = { precio: Number(t.c), cambio: Number(t.P) };
        if (par === estado.simbolo) estado.precioEnVivo = Number(t.c);
        programarCinta();
      } catch (e) { /* mensaje no válido */ }
    };
  } catch (e) {
    estado.conectado = false;
  }
}

let temporizadorCinta = null;

function programarCinta() {
  if (temporizadorCinta) return;
  temporizadorCinta = setTimeout(() => {
    temporizadorCinta = null;
    revisarAlertasPrecio();
    escribir('cinta', Vistas.cinta(estado));
    const vivo = nodo('botsito-vivo');
    if (vivo) vivo.innerHTML = Vistas.botsitoVivo(estado);
    if (Date.now() - ultimoRadarPintado > 2500) {
      ultimoRadarPintado = Date.now();
      escribir('panel-radar', Vistas.radar(estado));
      escribir('calculadora-resultado', Vistas.calculadoraResultado(estado));
    }
    if (estado.velas.length) {
      escribir('titulo-grafico', Vistas.cabeceraGrafico(estado));
      dibujarTodo();
    }
  }, 700);
}

async function cargarCinta() {
  if (typeof fetch !== 'function') return false;
  try {
    const pares = P.PARES.concat(estado.grafico.paresPersonalizados || []);
    const respuesta = await fetch(P.Datos.urlTickers(pares));
    if (!respuesta.ok) return false;
    const datos = await respuesta.json();
    if (!Array.isArray(datos)) return false;
    for (const fila of datos) {
      const par = pares.find((p) => P.Datos.parBinance(p) === fila.symbol);
      if (!par) continue;
      const precio = Number(fila.lastPrice);
      const cambio = Number(fila.priceChangePercent);
      if (Number.isFinite(precio) && Number.isFinite(cambio)) {
        const anterior = estado.tickers[par] ? estado.tickers[par].precio : null;
        estado.preciosPrevios[par] = Number.isFinite(anterior) ? anterior : null;
        if (par === estado.simbolo) estado.precioPrevio = Number.isFinite(anterior) ? anterior : null;
        estado.tickers[par] = { precio, cambio };
        if (par === estado.simbolo) estado.precioEnVivo = precio;
      }
    }
    revisarAlertasPrecio();
    escribir('cinta', Vistas.cinta(estado));
    escribir('panel-radar', Vistas.radar(estado));
    return true;
  } catch (e) {
    return false;
  }
}

/* ------------------------------------------------------------ noticias */

async function cargarNoticias() {
  const previo = estado.noticias || {};
  estado.noticias = { estado: 'cargando', items: previo.items || [], actualizado: previo.actualizado || null, fuente: previo.fuente || '', error: '' };
  escribir('panel-noticias', Vistas.noticias(estado));

  if (typeof Noticias === 'undefined' || typeof fetch !== 'function') {
    estado.noticias = {
      estado: 'error', items: [], actualizado: null, fuente: '',
      error: 'Este navegador no permite consultar el feed de noticias.'
    };
    escribir('panel-noticias', Vistas.noticias(estado));
    return false;
  }

  const lectura = await Noticias.pedirNoticias({ cantidad: 12 });
  if (lectura.items.length) {
    const tres = Noticias.principales(lectura.items, lectura.actualizado);
    Noticias.cacheGuardar(tres, lectura.fuente.nombre, lectura.actualizado);
    estado.noticias = {
      estado: 'listo', items: tres, actualizado: lectura.actualizado,
      fuente: lectura.fuente.nombre, error: ''
    };
  } else {
    const guardado = Noticias.cacheLeer();
    if (guardado && guardado.items.length) {
      estado.noticias = {
        estado: 'guardado',
        items: Noticias.principales(guardado.items, guardado.actualizado || Date.now()),
        actualizado: guardado.actualizado,
        fuente: guardado.fuente || 'CriptoNoticias',
        error: lectura.error || ''
      };
    } else {
      estado.noticias = {
        estado: 'error', items: [], actualizado: null, fuente: '',
        error: lectura.error || 'No se pudo consultar el feed de noticias.'
      };
    }
  }
  escribir('panel-noticias', Vistas.noticias(estado));
  return lectura.items.length > 0;
}

/* ------------------------------------------------------------ diario y telegram */

function agregarDiario() {
  const d = estado.diagnostico;
  if (!d || !estado.velas.length) return false;
  const precio = Number.isFinite(estado.precioEnVivo) ? estado.precioEnVivo : estado.velas[estado.velas.length - 1].cierre;
  const niveles = P.calcularNiveles(precio, d.direccion === 'baja' ? 'SHORT' : 'LONG', estado.parametros.tp, estado.parametros.sl);
  estado.diario.unshift({
    id: 'op-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36),
    fecha: P.Formato.fechaLarga(Date.now()),
    simbolo: estado.simbolo,
    marco: estado.marco,
    texto: d.texto,
    direccion: d.direccion,
    confianza: d.confianza,
    entrada: precio,
    tp: niveles.tp,
    sl: niveles.sl
  });
  estado.diario = estado.diario.slice(0, 200);
  guardarEstado();
  escribir('panel-diario', Vistas.diario(estado));
  return true;
}

function borrarDiario(id) {
  estado.diario = estado.diario.filter((d) => d.id !== id);
  guardarEstado();
  escribir('panel-diario', Vistas.diario(estado));
}

function enviarTelegram() {
  if (!esCuentaMasterDe(estado.usuario)) return;
  const d = estado.diagnostico;
  if (!d) return;
  const precio = Number.isFinite(estado.precioEnVivo)
    ? estado.precioEnVivo
    : (estado.velas.length ? estado.velas[estado.velas.length - 1].cierre : 0);
  const niveles = P.calcularNiveles(precio, d.direccion === 'baja' ? 'SHORT' : 'LONG', estado.parametros.tp, estado.parametros.sl);
  const texto = 'Lectura de mercado — ' + estado.simbolo + ' (' + estado.marco + ')\n' +
    'Dirección: ' + d.direccion + ' · Confianza ' + d.confianza + ' %\n' +
    d.texto + '\n' +
    'Entrada ' + P.Formato.precio(precio) + '\n' +
    'Toma ' + P.Formato.precio(niveles.tp) + ' · Pérdida ' + P.Formato.precio(niveles.sl) + '\n' +
    'Generado con Predictor Cripto';
  if (typeof window !== 'undefined' && window.open) {
    window.open('https://t.me/share/url?url=&text=' + encodeURIComponent(texto), '_blank', 'noopener');
  }
}

function volverAnalizar() {
  estado.analizando = true;
  escribir('panel-prediccion', Vistas.prediccion(estado));
  setTimeout(() => {
    estado.analizando = false;
    cargarContexto();
  }, 600);
}

/* ------------------------------------------------------------ alertas */

function textoAlerta(alerta) {
  const que = alerta.tipo === 'rsi' ? 'RSI' : 'precio';
  return 'Alerta de ' + alerta.simbolo + ': ' + que + ' cruzó ' +
    (alerta.tipo === 'rsi' ? P.Formato.numero(alerta.valor, 1) : P.Formato.precio(alerta.valor)) +
    ' hacia ' + (alerta.condicion === 'arriba' ? 'arriba' : 'abajo') +
    ' (' + (alerta.tipo === 'rsi' ? P.Formato.numero(alerta.valorAlDisparar, 1) : P.Formato.precio(alerta.valorAlDisparar)) + ').';
}

function aplicarAlertasDisparadas(siguientes, disparadas) {
  if (!disparadas.length) return;
  estado.grafico.alertas = siguientes;
  const primera = disparadas[0];
  estado.alertaReciente = primera;
  estado.aviso = { tipo: 'info', texto: textoAlerta(primera) };
  guardarEstado();
  if (typeof nodo === 'function' && nodo('panel-alertas')) {
    escribir('panel-alertas', Vistas.alertas(estado));
  }
  pintarAviso();
}

function revisarAlertasRSI() {
  if (!G || !estado.grafico.alertas.length) return;
  const actual = estado.indicadores && Number.isFinite(estado.indicadores.rsi) ? estado.indicadores.rsi : NaN;
  const previo = Number.isFinite(estado.rsiPrevio) ? estado.rsiPrevio : NaN;
  if (!Number.isFinite(actual) || !Number.isFinite(previo)) return;
  const siguientes = [];
  const disparadas = [];
  for (const alerta of estado.grafico.alertas) {
    if (alerta.tipo !== 'rsi' || alerta.simbolo !== estado.simbolo) { siguientes.push(alerta); continue; }
    const resultado = G.Alertas.evaluar(alerta, { rsi: actual, rsiPrevio: previo, ahora: Date.now() });
    siguientes.push(resultado.alerta);
    if (resultado.disparada) disparadas.push(resultado.alerta);
  }
  aplicarAlertasDisparadas(siguientes, disparadas);
}

function revisarAlertasPrecio() {
  if (!G || !estado.grafico.alertas.length) return;
  const siguientes = [];
  const disparadas = [];
  for (const alerta of estado.grafico.alertas) {
    if (alerta.tipo !== 'precio') { siguientes.push(alerta); continue; }
    const ticker = estado.tickers[alerta.simbolo];
    const precio = alerta.simbolo === estado.simbolo && Number.isFinite(estado.precioEnVivo)
      ? estado.precioEnVivo
      : (ticker ? ticker.precio : NaN);
    const previo = alerta.simbolo === estado.simbolo
      ? estado.precioPrevio
      : estado.preciosPrevios[alerta.simbolo];
    const resultado = G.Alertas.evaluar(alerta, {
      precio,
      precioPrevio: previo,
      ahora: Date.now()
    });
    siguientes.push(resultado.alerta);
    if (resultado.disparada) disparadas.push(resultado.alerta);
  }
  aplicarAlertasDisparadas(siguientes, disparadas);
}

/* ------------------------------------------------------------ eventos */

function cambiarSimbolo(valor) {
  estado.simbolo = valor;
  estado.velas = [];
  estado.senales = [];
  estado.metricas = {};
  estado.diagnostico = null;
  estado.series = null;
  estado.indicadores = null;
  estado.leyendaIndice = null;
  estado.precioEnVivo = null;
  estado.precioPrevio = null;
  estado.rsiPrevio = null;
  estado.raton = null;
  estado.grafico.desplazamiento = 0;
  estado.grafico.seleccion = null;
  estado.grafico.pendiente = null;
  estado.grafico.pendienteHasta = null;
  estado.grafico.medicion = null;
  ocultarGlobo();
  guardarEstado();
  pintar();
  if (typeof fetch === 'function') cargarVelas();
}

function valorDeCampo(id, respaldo) {
  const campo = nodo(id);
  if (campo && typeof campo.value === 'string' && campo.value.trim() !== '') return campo.value.trim();
  return respaldo;
}

/* ------------------------------------------------------------ Botsito: respuestas en vivo */

const cacheBotsito = { tickers: {}, velas: {}, mercado: null, miedo: null };

function horaActual() {
  const d = new Date();
  const dos = (x) => String(x).padStart(2, '0');
  return dos(d.getHours()) + ':' + dos(d.getMinutes());
}

function simboloBase(par) {
  return String(par || '').split('/')[0];
}

function etiquetaMiedo(valor) {
  if (valor <= 25) return 'miedo extremo';
  if (valor <= 45) return 'miedo';
  if (valor <= 55) return 'neutro';
  if (valor <= 75) return 'codicia';
  return 'codicia extrema';
}

function precioEnTexto(simbolo, ticker) {
  const moneda = String(simbolo).split('/')[1] || 'USDT';
  return P.Formato.precio(ticker.precio) + ' ' + moneda +
    (Number.isFinite(ticker.cambio) ? ' (' + P.Formato.porcentaje(ticker.cambio) + ' en 24 h)' : '');
}

async function pedirTickerBotsito(simbolo) {
  const ahora = Date.now();
  const guardado = cacheBotsito.tickers[simbolo];
  if (guardado && ahora - guardado.momento < 6000) {
    if (simbolo === estado.simbolo && Number.isFinite(estado.precioEnVivo)) {
      return Object.assign({}, guardado.datos, { precio: estado.precioEnVivo });
    }
    return guardado.datos;
  }
  let datos = null;
  if (typeof fetch === 'function') {
    try {
      const respuesta = await fetch('https://api.binance.com/api/v3/ticker/24hr?symbol=' + P.Datos.parBinance(simbolo));
      if (respuesta.ok) {
        const t = await respuesta.json();
        datos = {
          precio: Number(t.lastPrice),
          cambio: Number(t.priceChangePercent),
          alto: Number(t.highPrice),
          bajo: Number(t.lowPrice),
          volumen: Number(t.quoteVolume)
        };
      }
    } catch (e) { datos = null; }
  }
  const enMemoria = estado.tickers && estado.tickers[simbolo];
  if (!datos || !Number.isFinite(datos.precio)) {
    if (enMemoria && Number.isFinite(enMemoria.precio)) {
      datos = { precio: enMemoria.precio, cambio: enMemoria.cambio, alto: null, bajo: null, volumen: null };
    } else {
      datos = null;
    }
  }
  if (simbolo === estado.simbolo && Number.isFinite(estado.precioEnVivo)) {
    datos = Object.assign(datos || { precio: estado.precioEnVivo, cambio: null, alto: null, bajo: null, volumen: null }, { precio: estado.precioEnVivo });
  }
  if (!datos) {
    const velas = await pedirVelasBotsito(simbolo, estado.marco);
    const ultima = velas[velas.length - 1];
    if (ultima) datos = { precio: ultima.cierre, cambio: null, alto: null, bajo: null, volumen: null };
  }
  if (datos) cacheBotsito.tickers[simbolo] = { momento: ahora, datos };
  return datos;
}

async function pedirVelasBotsito(simbolo, marco) {
  const clave = simbolo + '|' + marco;
  const ahora = Date.now();
  const guardado = cacheBotsito.velas[clave];
  if (guardado && ahora - guardado.momento < 8000) return guardado.velas;
  let velas = [];
  if (estado.demo) {
    velas = P.Datos.velasDemo(simbolo, marco, 220);
  } else if (simbolo === estado.simbolo && marco === estado.marco && estado.velas && estado.velas.length >= 60) {
    velas = estado.velas;
  } else if (typeof fetch === 'function') {
    const r = await P.Datos.pedirVelas(simbolo, marco, 220);
    velas = r.velas.length > 2 ? r.velas.slice(0, -1) : r.velas;
  }
  if (velas.length) cacheBotsito.velas[clave] = { momento: ahora, velas };
  return velas;
}

async function pedirMercadoBotsito() {
  const ahora = Date.now();
  if (cacheBotsito.mercado && ahora - cacheBotsito.mercado.momento < 12000) return cacheBotsito.mercado.filas;
  const pares = P.PARES.concat(estado.grafico.paresPersonalizados || []);
  let filas = null;
  if (typeof fetch === 'function') {
    try {
      const respuesta = await fetch(P.Datos.urlTickers(pares));
      if (respuesta.ok) {
        const datos = await respuesta.json();
        if (Array.isArray(datos)) {
          filas = datos.map((fila) => {
            const par = pares.find((p) => P.Datos.parBinance(p) === fila.symbol);
            return { simbolo: par, precio: Number(fila.lastPrice), cambio: Number(fila.priceChangePercent) };
          }).filter((fila) => fila.simbolo && Number.isFinite(fila.precio) && Number.isFinite(fila.cambio));
        }
      }
    } catch (e) { filas = null; }
  }
  if (!filas || !filas.length) {
    filas = Object.keys(estado.tickers || {}).map((s) => ({
      simbolo: s,
      precio: estado.tickers[s].precio,
      cambio: estado.tickers[s].cambio
    })).filter((fila) => fila.simbolo && Number.isFinite(fila.precio) && Number.isFinite(fila.cambio));
  }
  if (filas.length) cacheBotsito.mercado = { momento: ahora, filas };
  return filas;
}

async function pedirMiedoBotsito() {
  const ahora = Date.now();
  if (cacheBotsito.miedo && ahora - cacheBotsito.miedo.momento < 60000) return cacheBotsito.miedo.valor;
  if (Number.isFinite(estado.miedo)) {
    cacheBotsito.miedo = { momento: ahora, valor: estado.miedo };
    return estado.miedo;
  }
  if (typeof fetch !== 'function') return null;
  try {
    const respuesta = await fetch(P.Datos.URL_MIEDO);
    if (respuesta.ok) {
      const datos = await respuesta.json();
      const valor = datos && datos.data && datos.data[0] ? Number(datos.data[0].value) : NaN;
      if (Number.isFinite(valor)) {
        cacheBotsito.miedo = { momento: ahora, valor };
        return valor;
      }
    }
  } catch (e) { /* sin datos */ }
  return null;
}

async function tendenciasBotsito(simbolo, marco) {
  const orden = P.MARCOS.map((m) => m.id);
  const posicion = orden.indexOf(marco);
  const candidatos = ['1h', '4h', '1d', '1w', '1M'].filter((id) => orden.indexOf(id) > posicion).slice(0, 2);
  const claves = ['hora', 'cuatro'];
  const tendencias = {};
  const etiquetas = {};
  for (let i = 0; i < candidatos.length; i += 1) {
    const velas = await pedirVelasBotsito(simbolo, candidatos[i]);
    if (velas && velas.length >= 60) {
      tendencias[claves[i]] = P.Motor.tendencia(velas, 20, 50);
      etiquetas[claves[i]] = candidatos[i];
    }
  }
  return { tendencias, etiquetas };
}

async function lecturaBotsitoPara(simbolo, marco) {
  const velas = await pedirVelasBotsito(simbolo, marco);
  if (!velas || velas.length < 60) return null;
  const { tendencias, etiquetas } = await tendenciasBotsito(simbolo, marco);
  return P.Botsito.leer(velas, tendencias, estado.parametros, marco, etiquetas);
}

async function textoPrecioBotsito(simbolo) {
  const ticker = await pedirTickerBotsito(simbolo);
  if (!ticker || !Number.isFinite(ticker.precio)) {
    return 'No pude traer el precio de ' + simbolo + ' ahora mismo. Prueba otra vez en unos segundos.';
  }
  const moneda = String(simbolo).split('/')[1] || 'USDT';
  const partes = ['Ahora mismo ' + simbolo + ' está en ' + precioEnTexto(simbolo, ticker) + '.'];
  if (Number.isFinite(ticker.alto) && Number.isFinite(ticker.bajo)) {
    partes.push('En las últimas 24 h: máximo ' + P.Formato.precio(ticker.alto) + ' y mínimo ' + P.Formato.precio(ticker.bajo) + '.');
  }
  if (Number.isFinite(ticker.volumen)) {
    partes.push('Volumen 24 h: ' + P.Formato.numero(ticker.volumen, 0) + ' ' + moneda + '.');
  }
  partes.push('Dato en vivo · ' + horaActual() + '.');
  return partes.join('\n');
}

async function textoMercadoBotsito() {
  const filas = await pedirMercadoBotsito();
  if (!filas.length) return 'No pude consultar el mercado ahora mismo. Prueba otra vez en unos segundos.';
  const ordenadas = filas.slice().sort((a, b) => b.cambio - a.cambio);
  const suben = filas.filter((f) => f.cambio > 0).length;
  const bajan = filas.filter((f) => f.cambio < 0).length;
  const partes = ['Mercado ahora (' + horaActual() + '): ' + suben + ' de ' + filas.length + ' pares suben y ' + bajan + ' bajan.'];
  partes.push('Más sube: ' + ordenadas.slice(0, 3).map((f) => simboloBase(f.simbolo) + ' ' + P.Formato.porcentaje(f.cambio)).join(' · ') + '.');
  partes.push('Más baja: ' + ordenadas.slice(-3).reverse().map((f) => simboloBase(f.simbolo) + ' ' + P.Formato.porcentaje(f.cambio)).join(' · ') + '.');
  const btc = await pedirVelasBotsito('BTC/USDT', '4h');
  if (btc && btc.length >= 60) {
    const t = P.Motor.tendencia(btc, 20, 50);
    partes.push('BTC en 4h: ' + t.direccion + ' (fuerza ' + Math.round(t.fuerza * 100) + ' %).');
  }
  const miedo = await pedirMiedoBotsito();
  if (Number.isFinite(miedo)) {
    partes.push('Miedo y codicia: ' + Math.round(miedo) + ' (' + etiquetaMiedo(miedo) + ').');
  }
  partes.push('Datos públicos de Binance en vivo; no es asesoría financiera.');
  return partes.join('\n');
}

async function textoMoversBotsito(direccion) {
  const filas = await pedirMercadoBotsito();
  if (!filas.length) return 'No pude consultar el mercado ahora mismo.';
  const ordenadas = filas.slice().sort((a, b) => (direccion === 'abajo' ? a.cambio - b.cambio : b.cambio - a.cambio));
  const lista = ordenadas.slice(0, 5);
  return 'Ahora mismo, los que más ' + (direccion === 'abajo' ? 'bajan' : 'suben') + ' (' + horaActual() + '): ' +
    lista.map((f) => simboloBase(f.simbolo) + ' ' + P.Formato.porcentaje(f.cambio)).join(' · ') + '.';
}

async function textoSentimientoBotsito() {
  const valor = await pedirMiedoBotsito();
  if (!Number.isFinite(valor)) return 'No pude consultar el índice de miedo y codicia ahora mismo.';
  const lectura = valor <= 25 ? 'Hay mucho miedo: suele coincidir con caídas fuertes y con oportunidades para quien tiene plan.'
    : valor >= 75 ? 'Hay codicia extrema: el mercado está cargado y es frágil.'
      : 'Sentimiento intermedio.';
  return 'Miedo y codicia: ' + Math.round(valor) + '/100 (' + etiquetaMiedo(valor) + '). ' + lectura + ' Es un termómetro del ánimo, no una señal.';
}

async function textoNoticiasBotsito() {
  let items = (estado.noticias && estado.noticias.items) || [];
  if (!items.length && typeof cargarNoticias === 'function') {
    try { await cargarNoticias(); } catch (e) { /* sin conexión */ }
    items = (estado.noticias && estado.noticias.items) || [];
  }
  if (!items.length) return 'No pude traer noticias ahora mismo. Puedes abrir la tarjeta «Noticias del día».';
  const partes = ['Lo más reciente (' + horaActual() + '):'];
  items.slice(0, 3).forEach((n, i) => {
    partes.push((i + 1) + ') ' + n.titulo + ' — ' + (n.fuente || 'CriptoNoticias') + '.');
  });
  partes.push('Puedes leerlas en la tarjeta «Noticias del día».');
  return partes.join('\n');
}

async function textoAnalisisBotsito(simbolo, marco) {
  const lectura = await lecturaBotsitoPara(simbolo, marco);
  if (!lectura) return 'No tengo velas suficientes de ' + simbolo + ' en ' + marco + ' para analizarlo con criterio.';
  const ticker = await pedirTickerBotsito(simbolo);
  const partes = [];
  partes.push(simbolo + ' · ' + marco + ': Botsito ve ' + lectura.etiqueta.toLowerCase() + ' (fuerza ' + lectura.fuerza + '/100, confianza ' + lectura.confianza + ').');
  if (ticker && Number.isFinite(ticker.precio)) partes.push('Ahora está en ' + precioEnTexto(simbolo, ticker) + '.');
  if (lectura.accion === 'esperar') {
    partes.push('No hay ventaja clara ahora; esperar también es una decisión.');
    partes.push('Niveles si el precio confirma: entrada ' + P.Formato.precio(lectura.entrada[0]) + '–' + P.Formato.precio(lectura.entrada[1]) + ' · stop ' + P.Formato.precio(lectura.stop) + ' · objetivo ' + P.Formato.precio(lectura.objetivo) + '.');
  } else {
    partes.push('Entrada ' + P.Formato.precio(lectura.entrada[0]) + '–' + P.Formato.precio(lectura.entrada[1]) + ' · stop ' + P.Formato.precio(lectura.stop) + ' · objetivo ' + P.Formato.precio(lectura.objetivo) + ' (R/B ' + lectura.ratio.toFixed(2) + ').');
  }
  if (lectura.aFavor.length) partes.push('A favor: ' + lectura.aFavor.slice(0, 2).join(' '));
  if (lectura.enContra.length) partes.push('En contra: ' + lectura.enContra.slice(0, 2).join(' '));
  if (lectura.cautelas.length) partes.push('Ojo: ' + lectura.cautelas.slice(0, 2).join(' '));
  partes.push('Lectura con reglas sobre datos en vivo; no es una orden ni asesoría financiera.');
  return partes.join('\n');
}

async function textoTendenciaBotsito(simbolo, marco, pronostico) {
  const velas = await pedirVelasBotsito(simbolo, marco);
  if (!velas || velas.length < 60) return 'No tengo velas suficientes de ' + simbolo + ' en ' + marco + '.';
  const base = P.Motor.tendencia(velas, 20, 50);
  const altos = await tendenciasBotsito(simbolo, marco);
  const filas = [marco + ' ' + base.direccion + ' (' + Math.round(base.fuerza * 100) + ' %)'];
  for (const clave of ['hora', 'cuatro']) {
    if (altos.tendencias[clave]) {
      filas.push(altos.etiquetas[clave] + ' ' + altos.tendencias[clave].direccion + ' (' + Math.round(altos.tendencias[clave].fuerza * 100) + ' %)');
    }
  }
  const partes = [];
  if (pronostico) {
    partes.push('No puedo predecir el precio: nadie puede. Lo que sí veo ahora en ' + simbolo + ' es esto:');
  } else {
    partes.push('Tendencia de ' + simbolo + ' ahora (' + horaActual() + '):');
  }
  partes.push(filas.join(' · ') + '.');
  if (base.direccion === 'lateral') partes.push('El marco principal está lateral: sin dirección clara.');
  partes.push('La tendencia de mayor plazo pesa más. Esto describe lo que ya pasó, no lo que va a pasar; no es asesoría financiera.');
  return partes.join('\n');
}

async function textoIndicadoresBotsito(simbolo, marco, tema) {
  const velas = await pedirVelasBotsito(simbolo, marco);
  if (!velas || velas.length < 60) return 'No tengo velas suficientes de ' + simbolo + ' en ' + marco + '.';
  const cierres = velas.map((v) => v.cierre);
  const n = velas.length - 1;
  const rsiSerie = P.Ind.rsi(cierres, 14);
  const rsiVal = rsiSerie[n];
  const macdRes = P.Ind.macd(cierres, 12, 26, 9);
  const hist = macdRes.histograma[n];
  const histPrevio = macdRes.histograma[n - 1];
  const atrSerie = P.Ind.atr(velas, 14);
  const atrPct = Number.isFinite(atrSerie[n]) ? (atrSerie[n] / cierres[n]) * 100 : NaN;
  const bb = P.Ind.bandas(cierres, 20, 2);
  const ancho = bb.ancho[n];
  const posicion = Number.isFinite(ancho) && ancho > 0 ? ((cierres[n] - bb.inferior[n]) / ancho) * 100 : NaN;
  const volumenes = velas.map((v) => v.volumen);
  const volumenMedio = P.Ind.sma(volumenes, 20)[n];
  const volumenRel = Number.isFinite(volumenMedio) && volumenMedio > 0 ? volumenes[n] / volumenMedio : NaN;

  const partes = [simbolo + ' · ' + marco + ' (' + horaActual() + '):'];
  if (Number.isFinite(rsiVal)) {
    partes.push('RSI 14: ' + rsiVal.toFixed(1) + ' (' + (rsiVal >= 70 ? 'sobrecompra' : rsiVal <= 30 ? 'sobreventa' : 'zona neutra') + ').');
  }
  if (Number.isFinite(hist)) {
    partes.push('MACD: ' + (hist >= 0 ? 'positivo' : 'negativo') +
      (Number.isFinite(histPrevio) ? (hist > histPrevio ? ' y creciendo' : hist < histPrevio ? ' y cayendo' : ' y plano') : '') + '.');
  }
  if (Number.isFinite(atrPct)) {
    partes.push('ATR 14: ' + atrPct.toFixed(2) + ' % del precio (volatilidad ' + (atrPct > 2 ? 'alta' : atrPct < 0.5 ? 'baja' : 'normal') + ').');
  }
  if (Number.isFinite(posicion)) partes.push('Bandas: precio al ' + Math.round(posicion) + ' % de la banda.');
  if (Number.isFinite(volumenRel)) partes.push('Volumen: ' + volumenRel.toFixed(2) + '× su media de 20.');
  if (tema) {
    const explicacion = P.Botsito.explicar(tema);
    if (explicacion) partes.push('— ' + explicacion);
  }
  partes.push('Datos en vivo; no es asesoría financiera.');
  return partes.join('\n');
}

async function textoCompararBotsito(simbolos, simboloActual, marco) {
  const lista = [];
  for (const s of simbolos || []) if (!lista.includes(s)) lista.push(s);
  if (lista.length < 2 && simboloActual && !lista.includes(simboloActual)) lista.push(simboloActual);
  while (lista.length < 2) {
    const relleno = ['BTC/USDT', 'ETH/USDT'].find((p) => !lista.includes(p));
    if (!relleno) break;
    lista.push(relleno);
  }
  if (lista.length < 2) return '¿Qué dos pares quieres que compare? Por ejemplo: «compara BTC y ETH».';
  const filas = [];
  const datos = [];
  for (const s of lista.slice(0, 2)) {
    const lectura = await lecturaBotsitoPara(s, marco);
    const ticker = await pedirTickerBotsito(s);
    const cambio = ticker && Number.isFinite(ticker.cambio) ? ' (' + P.Formato.porcentaje(ticker.cambio) + ' 24 h)' : '';
    if (lectura) {
      filas.push(s + ': ' + lectura.etiqueta.toLowerCase() + ' ' + lectura.fuerza + '/100' + cambio + '.');
      datos.push({ simbolo: s, fuerza: lectura.puntuacion });
    } else {
      filas.push(s + ': sin velas suficientes' + cambio + '.');
    }
  }
  const ordenados = datos.slice().sort((a, b) => Math.abs(b.fuerza) - Math.abs(a.fuerza));
  const conclusion = ordenados.length === 2
    ? 'Con los datos actuales, ' + ordenados[0].simbolo + ' muestra más fuerza relativa (' + Math.abs(ordenados[0].fuerza) + '/100).'
    : 'No tengo lectura suficiente para decidir cuál muestra más fuerza.';
  return ['Comparación en ' + marco + ' (' + horaActual() + '):'].concat(filas).concat([conclusion, 'No es una recomendación ni asesoría financiera.']).join('\n');
}

function textoRiesgoBotsito() {
  return [
    'Regla práctica: no arriesgues más del 1–2 % de tu capital por operación y decide el stop antes de entrar.',
    'Ejemplo: con 1.000 USDT y un stop del 1,5 %, el tamaño máximo sería unos 666 USDT (la pérdida si toca el stop sería de unos 10 USDT).',
    'Si el par es muy volátil, el stop debe quedar más lejos y el tamaño ser menor.',
    'Pídeme «¿compro SOL?» y te digo el stop y el objetivo que veo para esa señal, con su relación riesgo/beneficio.',
    'No es asesoría financiera.'
  ].join('\n');
}

function textoAyudaBotsito() {
  return [
    'Soy Botsito. Te respondo con datos del mercado en vivo. Puedes preguntarme:',
    '· «¿Cuánto vale BTC?» o «precio de ETH»',
    '· «¿Cómo está el mercado?» o «¿qué sube más?»',
    '· «¿Compro SOL en 15m?», «analiza BTC en 1h», «tendencia de ETH»',
    '· «RSI de SOL», «MACD de BTC»',
    '· «¿Miedo y codicia?», «¿noticias?»',
    '· «¿Qué es el RSI?», «¿qué es un stop?», «¿cuánto arriesgo?»',
    '· «compara BTC y ETH»',
    'Los datos son públicos de Binance; no ejecuto órdenes ni doy asesoría financiera.'
  ].join('\n');
}

function textoSaludoBotsito() {
  return '¡Hola! Soy Botsito. Pregúntame por el mercado en vivo: «¿cómo está BTC?», «¿compro SOL?», «¿qué sube más?», «¿miedo y codicia?» o «¿noticias?».';
}

async function responderBotsito(texto) {
  const contexto = estado.botsitoContexto || null;
  const opciones = {
    simboloActual: (contexto && contexto.simbolo) || estado.simbolo,
    pares: P.PARES.concat(estado.grafico.paresPersonalizados || [])
  };
  const a = P.Botsito.interpretar(texto, opciones);
  const marco = a.marco || (contexto && contexto.marco) || estado.marco;
  const simbolo = a.simbolo || (contexto && contexto.simbolo) || estado.simbolo;
  if (a.simbolo) estado.botsitoContexto = { simbolo: a.simbolo, marco };

  switch (a.intencion) {
    case 'saludo': return textoSaludoBotsito();
    case 'gracias': return '¡De nada! Si quieres, te leo otro par o te explico cualquier indicador.';
    case 'ayuda': return textoAyudaBotsito();
    case 'educacion': return P.Botsito.explicar(a.tema) || textoAyudaBotsito();
    case 'noticias': return textoNoticiasBotsito();
    case 'sentimiento': return textoSentimientoBotsito();
    case 'mercado': return textoMercadoBotsito();
    case 'movers': return textoMoversBotsito(a.direccion || 'arriba');
    case 'analisis': return textoAnalisisBotsito(simbolo, marco);
    case 'tendencia': return textoTendenciaBotsito(simbolo, marco, a.pronostico);
    case 'indicadores': return textoIndicadoresBotsito(simbolo, marco, a.tema);
    case 'comparar': return textoCompararBotsito(a.simbolos, opciones.simboloActual, marco);
    case 'riesgo': return textoRiesgoBotsito();
    case 'precio': return textoPrecioBotsito(simbolo);
    default: return 'No te entendí del todo. ' + textoAyudaBotsito();
  }
}

async function preguntarBotsito(preguntaDirecta) {
  if (estado.botsitoPensando) return;
  const campo = nodo('botsito-pregunta');
  const texto = String(preguntaDirecta || '').trim() ||
    (campo && typeof campo.value === 'string' ? campo.value.trim() : '');
  if (!texto) {
    estado.botsitoChat.push({ rol: 'botsito', texto: 'Escríbeme una pregunta. Por ejemplo: «¿cómo está BTC?» o «¿compro SOL?».', hora: horaActual() });
    escribir('botsito-hilo', Vistas.botsitoHilo(estado));
    return;
  }
  if (campo && typeof campo.value === 'string') campo.value = '';
  estado.botsitoChat.push({ rol: 'usuario', texto, hora: horaActual() });
  if (estado.botsitoChat.length > 24) estado.botsitoChat = estado.botsitoChat.slice(-24);
  estado.botsitoPensando = true;
  escribir('botsito-hilo', Vistas.botsitoHilo(estado));
  let respuesta;
  try {
    respuesta = await responderBotsito(texto);
  } catch (error) {
    respuesta = 'No pude consultar el mercado ahora mismo' +
      (error && error.message ? ' (' + error.message + ')' : '') + '. Prueba otra vez en unos segundos.';
  }
  estado.botsitoChat.push({ rol: 'botsito', texto: respuesta, hora: horaActual() });
  if (estado.botsitoChat.length > 24) estado.botsitoChat = estado.botsitoChat.slice(-24);
  estado.botsitoPensando = false;
  escribir('botsito-hilo', Vistas.botsitoHilo(estado));
  const hilo = nodo('botsito-hilo');
  if (hilo) hilo.scrollTop = hilo.scrollHeight;
  if (campo && typeof campo.focus === 'function') campo.focus();
}

/* ------------------------------------------------------------ Botsito: top 10 cada 5 minutos */

const TOP_BOTSITO = 10;
const INTERVALO_TOP_MS = 5 * 60 * 1000;
let temporizadorTop = null;
let temporizadorRelojTop = null;
let temporizadorAciertos = null;
let ultimoRadarPintado = 0;

async function escanearBotsito() {
  if (estado.botsitoTop.escaneando) return;
  const marco = estado.marco;
  estado.botsitoTop = Object.assign({}, estado.botsitoTop, { escaneando: true, error: '', marco });
  escribir('panel-oportunidades', Vistas.oportunidades(estado));
  const pares = P.PARES.concat(estado.grafico.paresPersonalizados || []);
  const filas = [];
  try {
    for (let i = 0; i < pares.length; i += 4) {
      const bloque = pares.slice(i, i + 4);
      const leidos = await Promise.all(bloque.map(async (simbolo) => {
        try {
          const lectura = await lecturaBotsitoPara(simbolo, marco);
          if (!lectura) return null;
          const ticker = await pedirTickerBotsito(simbolo);
          return {
            simbolo,
            accion: lectura.accion,
            etiqueta: lectura.etiqueta,
            puntuacion: lectura.puntuacion,
            fuerza: lectura.fuerza,
            precio: ticker && Number.isFinite(ticker.precio) ? ticker.precio : lectura.precio,
            cambio: ticker && Number.isFinite(ticker.cambio) ? ticker.cambio : null,
            tendencia: lectura.tendencia,
            marco
          };
        } catch (error) {
          return null;
        }
      }));
      for (const fila of leidos) if (fila) filas.push(fila);
    }
  } catch (error) { /* sigue con lo que tenga */ }
  const ranking = P.Botsito.ranking(filas, TOP_BOTSITO);
  estado.botsitoTop = {
    filas: ranking,
    momento: Date.now(),
    escaneando: false,
    error: ranking.length ? '' : 'No pude escanear el mercado ahora mismo. Se reintentará en el próximo ciclo.',
    marco,
    claras: ranking.filter((f) => f.accion !== 'esperar').length
  };
  escribir('panel-oportunidades', Vistas.oportunidades(estado));
}

async function cargarAciertos() {
  if (estado.aciertos.cargando) return;
  estado.aciertos = Object.assign({}, estado.aciertos, { cargando: true, error: '' });
  escribir('panel-aciertos', Vistas.aciertos(estado));
  const enLinea = typeof location !== 'undefined' && location && /^https?:$/.test(location.protocol || '');
  if (typeof fetch !== 'function' || !enLinea) {
    estado.aciertos = Object.assign({}, estado.aciertos, { cargando: false, error: 'El reporte de aciertos está disponible en el panel en línea.' });
    escribir('panel-aciertos', Vistas.aciertos(estado));
    return;
  }
  try {
    const respuesta = await fetch('/api/aciertos?t=' + Date.now(), { cache: 'no-store' });
    const datos = await respuesta.json();
    if (!respuesta.ok || !datos || datos.ok === false) throw new Error('HTTP ' + respuesta.status);
    estado.aciertos = { cargando: false, datos, error: '' };
  } catch (error) {
    estado.aciertos = Object.assign({}, estado.aciertos, {
      cargando: false,
      error: 'No se pudo cargar el reporte de aciertos. Se reintentará en unos minutos.'
    });
  }
  escribir('panel-aciertos', Vistas.aciertos(estado));
}

function programarAciertos() {
  if (typeof fetch !== 'function' || typeof setInterval !== 'function') return;
  cargarAciertos();
  if (temporizadorAciertos) clearInterval(temporizadorAciertos);
  temporizadorAciertos = setInterval(cargarAciertos, 5 * 60 * 1000);
}

function programarEscaneoBotsito() {
  if (typeof fetch !== 'function') return;
  if (temporizadorTop) clearInterval(temporizadorTop);
  setTimeout(() => { escanearBotsito(); }, 1800);
  temporizadorTop = setInterval(() => { escanearBotsito(); }, INTERVALO_TOP_MS);
}

function programarRelojTop() {
  if (temporizadorRelojTop) return;  temporizadorRelojTop = setInterval(() => {
    const el = nodo('oportunidades-estado');
    if (el) el.innerHTML = Vistas.oportunidadesEstado(estado);
  }, 1000);
}

const Acciones = {
  par(valor) {
    const normal = P.normalizarPar(valor);
    if (!normal) return;
    const disponibles = P.PARES.concat(estado.grafico.paresPersonalizados || []);
    if (!disponibles.includes(normal)) return;
    cambiarSimbolo(normal);
  },
  marco(valor) {
    if (!P.MARCOS.some((m) => m.id === valor)) return;
    estado.marco = valor;
    estado.velas = [];
    estado.senales = [];
    estado.metricas = {};
    estado.diagnostico = null;
    estado.series = null;
    estado.leyendaIndice = null;
    estado.raton = null;
    estado.grafico.desplazamiento = 0;
    estado.grafico.seleccion = null;
    ocultarGlobo();
    guardarEstado();
    pintar();
    if (typeof fetch === 'function') cargarVelas();
  },
  estrategia(valor) {
    if (!P.ESTRATEGIAS.some((s) => s.id === valor)) return;
    estado.estrategia = valor;
    guardarEstado();
    escribir('panel-estrategia', Vistas.estrategia(estado));
    recalcular();
    escribir('panel-senales', Vistas.senales(estado));
    escribir('botsito-lectura', Vistas.botsitoLectura(estado));
    escribir('panel-prediccion', Vistas.prediccion(estado));
    escribir('panel-analisis', Vistas.analisis(estado));
    escribir('insignia-rsi', Vistas.rsiInsignia(estado));
    dibujarTodo();
  },
  tema() {
    estado.tema = estado.tema === 'oscuro' ? 'claro' : 'oscuro';
    if (typeof document !== 'undefined' && document.documentElement) document.documentElement.className = estado.tema;
    guardarEstado();
    dibujarTodo();
  },
  espejo() {
    estado.parametros.espejo = !estado.parametros.espejo;
    recalcular();
    escribir('panel-senales', Vistas.senales(estado));
    escribir('botsito-lectura', Vistas.botsitoLectura(estado));
    escribir('panel-prediccion', Vistas.prediccion(estado));
    dibujarTodo();
    guardarEstado();
  },
  historial() {
    estado.verTodo = !estado.verTodo;
    escribir('panel-senales', Vistas.senales(estado));
  },
  refrescar() {
    const boton = (typeof document !== 'undefined' && document.querySelector)
      ? document.querySelector('[data-accion="refrescar"]')
      : null;
    if (boton) boton.classList.add('girando');
    if (typeof fetch !== 'function') return;
    cargarVelas().then(() => { if (boton) boton.classList.remove('girando'); });
  },
  demo() {
    estado.demo = true;
    cargarVelas().then(() => {
      estado.aviso = { tipo: 'info', texto: 'Modo demostración: velas generadas en el navegador, no son precios reales.' };
      estado.avisoAccion = null;
      pintar();
    });
  },
  predecir() { volverAnalizar(); },
  telegram() { enviarTelegram(); },
  'guardar-diario'() { agregarDiario(); },
  'borrar-diario'(id) { borrarDiario(id); },
  noticias() { cargarNoticias(); },
  'preguntar-botsito': function (pregunta) { return preguntarBotsito(pregunta); },
  'escanear-botsito': function () { return escanearBotsito(); },
  'refrescar-aciertos': function () { return cargarAciertos(); },
  'educacion-tab'(seccion) {
    if (!['velas', 'graficos', 'riesgo', 'estrategias'].includes(seccion)) return false;
    estado.educacion.seccion = seccion;
    escribir('panel-educacion', Vistas.educacion(estado));
    return true;
  },
  planes() {
    estado.muro = true;
    pintar();
  },
  'cerrar-muro'() {
    estado.muro = false;
    pintar();
  },
  salir() {
    if (typeof Cuenta !== 'undefined') Cuenta.cerrarSesion();
    estado.usuario = null;
    estado.suscripcion = null;
    if (typeof location !== 'undefined' && location && typeof location.replace === 'function') {
      location.replace('acceso.html');
      return;
    }
    escribir('cuenta', '');
    estado.muro = false;
    pintar();
  },
  'activar-plan'(planId) {
    if (typeof Cuenta === 'undefined' || !estado.usuario) return false;
    if (estado.suscripcion && estado.suscripcion.estado === 'ilimitada') {
      estado.aviso = { tipo: 'info', texto: 'Tu cuenta de autor/master tiene acceso ilimitado.' };
      pintar();
      return false;
    }
    const resultado = Cuenta.solicitarPlan(estado.usuario.id, planId);
    if (!resultado.ok) {
      estado.aviso = { tipo: 'error', texto: resultado.error || 'No se pudo enviar la solicitud.' };
      pintar();
      return false;
    }
    estado.aviso = { tipo: 'info', texto: 'Solicitud enviada. El master debe aprobarla.' };
    pintar();
    return true;
  },
  'solicitud-aprobar'(id) {
    if (typeof Cuenta === 'undefined' || !estado.suscripcion || estado.suscripcion.estado !== 'ilimitada') return false;
    const resultado = Cuenta.resolverSolicitud(id, true);
    if (!resultado.ok) {
      estado.aviso = { tipo: 'error', texto: resultado.error || 'No se pudo aprobar la solicitud.' };
      pintar();
      return false;
    }
    estado.aviso = { tipo: 'info', texto: 'Solicitud aprobada. El plan se activó para ' + (resultado.usuario && resultado.usuario.nombre ? resultado.usuario.nombre : 'la cuenta') + '.' };
    pintar();
    return true;
  },
  'solicitud-rechazar'(id) {
    if (typeof Cuenta === 'undefined' || !estado.suscripcion || estado.suscripcion.estado !== 'ilimitada') return false;
    const resultado = Cuenta.resolverSolicitud(id, false);
    if (!resultado.ok) {
      estado.aviso = { tipo: 'error', texto: resultado.error || 'No se pudo rechazar la solicitud.' };
      pintar();
      return false;
    }
    estado.aviso = { tipo: 'info', texto: 'Solicitud rechazada.' };
    pintar();
    return true;
  },

  /* ------------------------------------------------ gráfico */

  'tipo-grafico'(valor) {
    if (!G.TIPOS.some((t) => t.id === valor)) return;
    estado.grafico.tipo = valor;
    guardarEstado();
    escribir('barra-grafico', Vistas.barraGrafico(estado));
    dibujarTodo();
  },
  superpuesto(id) {
    if (!G.SUPERPUESTOS.some((s) => s.id === id)) return;
    estado.grafico.superpuestos[id] = !estado.grafico.superpuestos[id];
    guardarEstado();
    escribir('barra-grafico', Vistas.barraGrafico(estado));
    dibujarTodo();
  },
  oscilador(valor) {
    if (!G.OSCILADORES.some((o) => o.id === valor)) return;
    estado.grafico.oscilador = valor;
    guardarEstado();
    escribir('barra-grafico', Vistas.barraGrafico(estado));
    escribir('panel-rsi', Vistas.rsiPanel(estado));
    dibujarTodo();
  },
  escala() {
    estado.grafico.log = !estado.grafico.log;
    guardarEstado();
    escribir('barra-grafico', Vistas.barraGrafico(estado));
    dibujarTodo();
  },
  herramienta(valor) {
    fijarHerramienta(valor);
  },
  plantilla(valor) {
    const plantilla = G.PLANTILLAS.find((p) => p.id === valor);
    if (!plantilla) return;
    estado.grafico.tipo = plantilla.tipo;
    estado.grafico.oscilador = plantilla.oscilador;
    estado.grafico.superpuestos = G.normalizarSuperpuestos(plantilla.superpuestos);
    guardarEstado();
    pintar();
  },
  'reset-vista'() {
    fijarVista(120, 0);
  },
  zoom(factor) {
    const f = Number(factor);
    if (!Number.isFinite(f) || f <= 0) return;
    const nueva = G.Geom.zoomVentana(estado.velas.length, estado.grafico.visibles, estado.grafico.desplazamiento, f, undefined, 0.5);
    fijarVista(nueva.visibles, nueva.desplazamiento);
  },
  pantalla() {
    alternarPantalla();
  },
  captura() {
    const ok = capturarGrafico();
    estado.aviso = ok
      ? { tipo: 'info', texto: 'Imagen del gráfico descargada como ' + G.nombreCaptura(estado.simbolo, estado.marco, estado.grafico.tipo, Date.now()) + '.' }
      : { tipo: 'error', texto: 'No se pudo generar la imagen en este navegador.' };
    pintar();
    return ok;
  },
  'limpiar-dibujos'() {
    borrarDibujosSimbolo();
  },
  'borrar-dibujo'() {
    return borrarSeleccion();
  },
  'favorito'(par) {
    if (!par) return;
    const favoritos = estado.grafico.favoritos || [];
    if (favoritos.includes(par)) {
      estado.grafico.favoritos = favoritos.filter((p) => p !== par);
    } else {
      estado.grafico.favoritos = favoritos.concat([par]).slice(0, 40);
    }
    guardarEstado();
    escribir('cinta', Vistas.cinta(estado));
  },
  'filtro-cinta'(valor) {
    estado.grafico.filtroCinta = valor === 'favoritos' ? 'favoritos' : 'todos';
    guardarEstado();
    escribir('cinta', Vistas.cinta(estado));
    actualizarFiltroBotones();
  },
  'agregar-par'(valor) {
    const texto = valor !== undefined ? valor : valorDeCampo('buscar-par', estado.grafico.busquedaPar);
    const normal = P.normalizarPar(texto);
    if (!normal) {
      estado.aviso = { tipo: 'error', texto: 'No reconozco ese par. Escribe SOL/USDT, SOLUSDT o KUCOIN:SOLUSDT.' };
      pintar();
      return null;
    }
    const disponibles = P.PARES.concat(estado.grafico.paresPersonalizados || []);
    const nuevo = !disponibles.includes(normal);
    if (nuevo) {
      estado.grafico.paresPersonalizados = (estado.grafico.paresPersonalizados || []).concat([normal]).slice(0, 20);
    }
    estado.grafico.busquedaPar = '';
    const campo = nodo('buscar-par');
    if (campo) campo.value = '';
    cambiarSimbolo(normal);
    if (nuevo && typeof conectarCinta === 'function') conectarCinta();
    return normal;
  },
  'crear-alerta'(datos) {
    if (!G) return null;
    const tipo = (datos && datos.tipo) || valorDeCampo('alerta-tipo', 'precio');
    const condicion = (datos && datos.condicion) || valorDeCampo('alerta-condicion', 'arriba');
    const precio = Number.isFinite(estado.precioEnVivo) ? estado.precioEnVivo
      : (estado.velas.length ? estado.velas[estado.velas.length - 1].cierre : NaN);
    const respaldo = tipo === 'rsi' ? (condicion === 'abajo' ? 30 : 70) : (Number.isFinite(precio) ? Number(precio >= 1 ? precio.toFixed(2) : precio.toFixed(6)) : '');
    const valor = Number((datos && datos.valor !== undefined) ? datos.valor : valorDeCampo('alerta-valor', respaldo));
    const nota = (datos && datos.nota) || valorDeCampo('alerta-nota', '');
    const alerta = G.Alertas.crear({
      simbolo: estado.simbolo,
      tipo,
      condicion,
      valor,
      nota
    });
    if (!alerta) {
      estado.aviso = { tipo: 'error', texto: 'La alerta necesita un valor válido: un precio mayor que cero o un RSI entre 0 y 100.' };
      pintar();
      return null;
    }
    estado.grafico.alertas = (estado.grafico.alertas || []).concat([alerta]).slice(-60);
    estado.aviso = { tipo: 'info', texto: 'Alerta creada para ' + alerta.simbolo + '; se revisará con cada precio y cada vela cerrada.' };
    guardarEstado();
    pintar();
    return alerta;
  },
  'borrar-alerta'(id) {
    if (!id) return;
    estado.grafico.alertas = (estado.grafico.alertas || []).filter((a) => a.id !== id);
    guardarEstado();
    escribir('panel-alertas', Vistas.alertas(estado));
  },

  async backtest() {
    if (estado.backtestCargando) return false;
    estado.backtestCargando = true;
    escribir('panel-backtest', Vistas.backtest(estado));
    try {
      let velas = [];
      if (estado.demo) {
        velas = P.Datos.velasDemo(estado.simbolo, estado.marco, 1000);
      } else {
        const respuesta = await P.Datos.pedirVelas(estado.simbolo, estado.marco, 1000);
        velas = respuesta.velas.length > 3 ? respuesta.velas.slice(0, -1) : [];
      }
      if (velas.length < 60) {
        estado.aviso = { tipo: 'error', texto: 'No hay velas suficientes para el backtest. Prueba con el modo demostración.' };
        estado.backtest = null;
      } else {
        const filas = Backtest.comparar(velas, estado.parametros, { tp: estado.parametros.tp, sl: estado.parametros.sl });
        estado.backtest = {
          filas,
          mejor: Backtest.mejorPorRetorno(filas),
          velas: velas.length,
          simbolo: estado.simbolo,
          marco: estado.marco,
          cuando: Date.now()
        };
      }
    } catch (e) {
      estado.aviso = { tipo: 'error', texto: 'El backtest falló: ' + ((e && e.message) || 'sin detalle') };
      estado.backtest = null;
    }
    estado.backtestCargando = false;
    pintar();
    return true;
  }
};

function alHacerClic(evento) {
  const objetivo = evento.target && evento.target.closest ? evento.target.closest('[data-accion]') : null;
  if (!objetivo) return;
  const accion = objetivo.getAttribute('data-accion');
  if (!accion) return;
  if (accion === 'espejo') return;
  if (!(accion in Acciones)) return;
  if (evento.preventDefault) evento.preventDefault();
  const datos = objetivo.dataset || {};
  if (accion === 'par') Acciones.par(datos.par);
  else if (accion === 'marco') Acciones.marco(datos.marco);
  else if (accion === 'estrategia') Acciones.estrategia(datos.estrategia);
  else if (accion === 'borrar-diario') Acciones['borrar-diario'](datos.id);
  else if (accion === 'activar-plan') Acciones['activar-plan'](datos.plan);
  else if (accion === 'solicitud-aprobar') Acciones['solicitud-aprobar'](datos.id);
  else if (accion === 'solicitud-rechazar') Acciones['solicitud-rechazar'](datos.id);
  else if (accion === 'superpuesto') Acciones.superpuesto(datos.superpuesto);
  else if (accion === 'herramienta') Acciones.herramienta(datos.herramienta);
  else if (accion === 'favorito') Acciones.favorito(datos.par);
  else if (accion === 'filtro-cinta') Acciones['filtro-cinta'](datos.filtro);
  else if (accion === 'borrar-alerta') Acciones['borrar-alerta'](datos.id);
  else if (accion === 'tipo-grafico') Acciones['tipo-grafico'](datos.tipo);
  else if (accion === 'preguntar-botsito') Acciones['preguntar-botsito'](datos.pregunta || '');
  else if (accion === 'educacion-tab') Acciones['educacion-tab'](datos.seccion);
  else Acciones[accion]();
}

/* ------------------------------------------------------------ arranque */

function sincronizarPantalla() {
  const panel = nodo('panel-grafico');
  const activa = typeof document !== 'undefined' && Boolean(document.fullscreenElement);
  estado.grafico.pantallaCompleta = activa;
  if (panel && panel.classList) panel.classList.toggle('pantalla-completa', activa);
  escribir('barra-grafico', Vistas.barraGrafico(estado));
  dibujarTodo();
}

function conectarEventos() {
  document.addEventListener('click', alHacerClic);
  document.addEventListener('change', (evento) => {
    const t = evento.target;
    if (!t || !t.getAttribute) return;
    const cambio = t.getAttribute('data-cambio');
    if (cambio === 'tipo-grafico') { Acciones['tipo-grafico'](t.value); return; }
    if (cambio === 'oscilador') { Acciones.oscilador(t.value); return; }
    if (cambio === 'plantilla') {
      Acciones.plantilla(t.value);
      if ('value' in t) t.value = '';
      return;
    }
    if (t.getAttribute('data-accion') === 'espejo' || t.id === 'espejo') Acciones.espejo();
    if (t.id === 'alerta-tipo') {
      const valor = nodo('alerta-valor');
      if (valor) {
        if (t.value === 'rsi') valor.value = '70';
        else {
          const precio = Number.isFinite(estado.precioEnVivo) ? estado.precioEnVivo
            : (estado.velas.length ? estado.velas[estado.velas.length - 1].cierre : NaN);
          valor.value = Number.isFinite(precio) ? String(precio >= 1 ? precio.toFixed(2) : precio.toFixed(6)) : '';
        }
      }
    }
  });
  document.addEventListener('input', (evento) => {
    const t = evento.target;
    if (!t || !t.getAttribute) return;
    const clave = t.getAttribute('data-param');
    if (clave) aplicarParametro(clave, t.value);
    const campo = t.getAttribute('data-campo');
    if (campo === 'buscar-par') {
      estado.grafico.busquedaPar = t.value;
      escribir('cinta', Vistas.cinta(estado));
    }
    if (campo === 'calc-capital' || campo === 'calc-riesgo' || campo === 'calc-stop') {
      const claveCalc = campo === 'calc-capital' ? 'capital' : campo === 'calc-riesgo' ? 'riesgo' : 'stop';
      estado.calculadora[claveCalc] = Number(t.value);
      escribir('calculadora-resultado', Vistas.calculadoraResultado(estado));
    }
  });
  document.addEventListener('submit', (evento) => {
    const formulario = evento.target;
    if (!formulario || formulario.id !== 'form-buscar-par') return;
    if (evento.preventDefault) evento.preventDefault();
    Acciones['agregar-par']();
  });
  document.addEventListener('keydown', (evento) => {
    if (!evento || evento.key !== 'Enter') return;
    const t = evento.target;
    if (!t || t.id !== 'botsito-pregunta') return;
    if (evento.preventDefault) evento.preventDefault();
    Acciones['preguntar-botsito']();
  });
  document.addEventListener('fullscreenchange', sincronizarPantalla);

  // Educación: recordar fichas abiertas y bloquear copia/arrastre/menú contextual/impresión.
  document.addEventListener('toggle', (evento) => {
    const t = evento.target;
    if (!t || !t.dataset || !t.dataset.educacion) return;
    if (!estado.educacion.abiertos) estado.educacion.abiertos = {};
    estado.educacion.abiertos[t.dataset.educacion] = Boolean(t.open);
  }, true);
  ['copy', 'cut', 'dragstart', 'contextmenu', 'selectstart'].forEach((tipo) => {
    document.addEventListener(tipo, (evento) => {
      const t = evento.target;
      const zona = t && t.closest ? t.closest('#panel-educacion') : null;
      if (!zona) return;
      if (evento.preventDefault) evento.preventDefault();
    });
  });

  const canvas = nodo('velas');
  conectarGrafico(canvas);

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('resize', dibujarTodo);
  }
}

function conectarMarcoAutomatico() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  const marco = document.getElementById('marco-automatico');
  if (!marco) return;
  try {
    const sesion = typeof Cuenta !== 'undefined' ? Cuenta.sesionActiva() : null;
    const idUsuario = sesion && sesion.usuario ? sesion.usuario.id : '';
    if (idUsuario && marco.getAttribute('data-usuario') !== idUsuario) {
      marco.setAttribute('data-usuario', idUsuario);
      marco.src = 'automatico.html?embebido=1&usuario=' + encodeURIComponent(idUsuario);
    }
  } catch (error) { /* el panel sigue con la configuración base */ }
  const ajustar = function () {
    try {
      const doc = marco.contentDocument;
      if (!doc) return;
      const alto = Math.max(doc.documentElement.scrollHeight, doc.body ? doc.body.scrollHeight : 0);
      if (alto > 100) marco.style.height = alto + 'px';
    } catch (error) { /* el panel sigue disponible aunque el navegador bloquee el acceso */ }
  };
  if (typeof marco.addEventListener === 'function') marco.addEventListener('load', ajustar);
  if (typeof setInterval === 'function') setInterval(ajustar, 1000);
  ajustar();
}

function iniciar() {
  cargarEstadoGuardado();
  conectarEventos();
  conectarMarcoAutomatico();

  if (typeof Cuenta !== 'undefined') {
    const sesion = Cuenta.sesionActiva();
    if (sesion) {
      estado.usuario = sesion.usuario;
      estado.suscripcion = sesion.suscripcion;
    } else if (typeof location !== 'undefined' && location && typeof location.replace === 'function') {
      location.replace('acceso.html');
      return;
    }
  }

  recalcular();
  pintar();

  if (estado.suscripcion && estado.suscripcion.estado === 'vencida') {
    estado.muro = true;
    pintar();
    return;
  }

  cargarVelas();
  conectarCinta();
  cargarCinta();
  cargarNoticias();
  programarReloj();
  programarAciertos();
  programarEscaneoBotsito();
  programarRelojTop();
  actualizarFiltroBotones();

  if (typeof window !== 'undefined' && typeof setInterval === 'function') {
    setInterval(() => {
      if (!document.hidden) cargarVelas();
    }, 60000);
  }
}

const Interfaz = {
  estado,
  estadoInicial,
  Vistas,
  Acciones,
  Educacion,
  recalcular,
  pintar,
  iniciar,
  aplicarParametro,
  agregarDiario,
  borrarDiario,
  dibujarEquidad,
  dibujarTodo,
  dibujarVelas,
  dibujarOscilador,
  conectarGrafico,
  capturarGrafico,
  alternarPantalla,
  vistaActual,
  puntoDeEvento,
  cambiarSimbolo,
  revisarAlertasPrecio,
  revisarAlertasRSI,
  insertarDibujo,
  borrarSeleccion,
  borrarDibujosSimbolo,
  dibujoEnPunto,
  fijarVista,
  actualizarLeyenda,
  guardarEstado,
  cargarEstadoGuardado,
  cargarVelas,
  cargarCinta,
  cargarNoticias,
  senalUltima,
  rangoVisible
};

if (typeof globalThis !== 'undefined') globalThis.Interfaz = Interfaz;

if (typeof document !== 'undefined' && document && document.getElementById && document.getElementById('velas')) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
}
