/* Predictor Automático — interfaz del motor.
   Sin dependencias: un solo archivo, sin frameworks ni recursos externos.
   Habla con el servidor local del motor (predictor_automatico.servidor) o con
   la API en la nube de GitHub Actions cuando se sirve desde Predictor. */
(function () {
  'use strict';

  /* ------------------------------------------------------------ configuración */
  const TOKEN = "__TOKEN_MOTOR__";
  const SERVIDO = /^https?:$/.test(window.location.protocol);
  const BASE = SERVIDO ? '' : 'http://127.0.0.1:8790';
  const CLAVE_BOT = 'predictor.auto.bot';
  const CLAVE_TEMA = 'predictor.tema';
  const CLAVE_TOKEN_GH = 'predictor.auto.github.token';
  const GH_REPO = 'AlejandroCarnevali/Predictor';
  const GH_RAMA_PARES = 'automatico-config';
  const GH_ARCHIVO_PARES = 'pares.json';

  /* El dashboard principal incrusta este panel con ?embebido=1. */
  if (typeof document !== 'undefined' && document.documentElement) {
    try {
      if (/[?&]embebido=1(?:&|$)/.test(window.location.search || '')) document.documentElement.classList.add('embebido');
    } catch (error) { /* sin URL legible se queda como panel independiente */ }
  }

  const VISTAS = [
    { id: 'resumen', numero: '1', nombre: 'Resumen' },
    { id: 'botsito', numero: '2', nombre: 'Botsito' },
    { id: 'bots', numero: '3', nombre: 'Elegir bot' },
    { id: 'operar', numero: '4', nombre: 'Encender' },
    { id: 'seguridad', numero: '5', nombre: 'Seguridad' }
  ];

  const E = {
    bot: '',
    vista: 'resumen',
    bots: [],
    resumen: null,
    backtest: null,
    cuenta: null,
    diario: null,
    botsito: null,
    botsitoRespuesta: null,
    ocupado: false,
    error: '',
    conectado: false,
    nube: false,
    configPares: null,
    configParesError: '',
    configParesMensaje: '',
    cargando: true
  };

  /* Enlace directo a una sección: automatico.html?vista=operar */
  (function vistaInicial() {
    try {
      const pedida = new URLSearchParams(window.location.search).get('vista');
      if (pedida && VISTAS.some(function (v) { return v.id === pedida; })) {
        E.vista = pedida;
      }
    } catch (error) {
      /* sin URLSearchParams se queda en la vista por defecto */
    }
  })();

  /* -------------------------------------------------------------- utilidades */
  const $ = function (sel) { return document.querySelector(sel); };

  function esc(texto) {
    return String(texto === null || texto === undefined ? '' : texto)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function num(valor, decimales) {
    const n = Number(valor);
    if (!isFinite(n)) return '—';
    return n.toLocaleString('es-VE', {
      minimumFractionDigits: 0,
      maximumFractionDigits: decimales === undefined ? 4 : decimales
    });
  }

  function fecha(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('es-VE', {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
    });
  }

  function hora(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
  }

  function clases() { return Array.prototype.slice.call(arguments).filter(Boolean).join(' '); }

  /* -------------------------------------------------------------------- API */
  async function api(ruta, cuerpo) {
    const opciones = {
      headers: { 'X-Predictor-Token': TOKEN },
      cache: 'no-store'
    };
    if (cuerpo !== undefined && cuerpo !== null) {
      opciones.method = 'POST';
      opciones.headers['Content-Type'] = 'application/json';
      opciones.body = JSON.stringify(cuerpo);
    }
    const respuesta = await fetch(BASE + ruta, opciones);
    let datos = null;
    try { datos = await respuesta.json(); } catch (e) { datos = null; }
    if (!respuesta.ok || !datos || datos.ok === false) {
      const mensaje = (datos && datos.error) ? datos.error : ('Error ' + respuesta.status);
      throw new Error(mensaje);
    }
    return datos;
  }

  function tokenGithubGuardado() {
    try {
      return (window.localStorage && window.localStorage.getItem(CLAVE_TOKEN_GH)) || '';
    } catch (error) {
      return '';
    }
  }

  function base64Utf8(texto) {
    const bytes = new TextEncoder().encode(texto);
    let binario = '';
    for (let i = 0; i < bytes.length; i += 1) binario += String.fromCharCode(bytes[i]);
    return btoa(binario);
  }

  async function cargarConfigPares() {
    if (!E.nube) return;
    try {
      const datos = await api('/api/config');
      E.configPares = datos;
      E.configParesError = '';
    } catch (error) {
      E.configParesError = 'No se pudo leer la selección de pares: ' + (error.message || String(error));
    }
  }

  async function guardarParesNube() {
    if (!E.nube) throw new Error('La selección de pares solo se edita en la nube.');
    if (!E.configPares) throw new Error('Todavía no se cargó la selección de pares.');
    const disponibles = (E.configPares.disponibles || []).map(String);
    const campos = Array.prototype.slice.call(document.querySelectorAll('select[data-pares-bot]'));
    if (!campos.length) throw new Error('No hay bots disponibles para seleccionar.');
    const seleccion = {};
    campos.forEach(function (campo) {
      const bot = campo.getAttribute('data-pares-bot');
      const par = String(campo.value || '');
      if (!bot) return;
      if (disponibles.indexOf(par) < 0) throw new Error('El par ' + par + ' no está entre los 20 disponibles.');
      seleccion[bot] = par;
    });

    const campoToken = document.querySelector('#auto-github-token');
    const token = (campoToken && campoToken.value ? campoToken.value.trim() : '') || tokenGithubGuardado();
    if (!token) throw new Error('Pega un token de GitHub para guardar. Se necesita permiso Contents: Read and write.');

    const cabeceras = {
      'Authorization': 'Bearer ' + token,
      'Accept': 'application/vnd.github+json'
    };
    const urlArchivo = 'https://api.github.com/repos/' + GH_REPO + '/contents/' + GH_ARCHIVO_PARES;
    const actualRespuesta = await fetch(urlArchivo + '?ref=' + encodeURIComponent(GH_RAMA_PARES), {
      headers: cabeceras, cache: 'no-store'
    });
    let actual = null;
    try { actual = await actualRespuesta.json(); } catch (error) { actual = null; }
    if (!actualRespuesta.ok) {
      throw new Error('GitHub no dejó leer la configuración: ' +
        ((actual && actual.message) || ('HTTP ' + actualRespuesta.status)));
    }

    const nuevo = { version: 1, disponibles: disponibles, seleccion: seleccion };
    const guardarRespuesta = await fetch(urlArchivo, {
      method: 'PUT',
      headers: Object.assign({ 'Content-Type': 'application/json' }, cabeceras),
      body: JSON.stringify({
        message: 'chore: actualizar pares del bot automatico',
        content: base64Utf8(JSON.stringify(nuevo, null, 2) + '\n'),
        sha: actual.sha,
        branch: GH_RAMA_PARES
      })
    });
    let guardado = null;
    try { guardado = await guardarRespuesta.json(); } catch (error) { guardado = null; }
    if (!guardarRespuesta.ok) {
      throw new Error('GitHub rechazó el guardado: ' +
        ((guardado && guardado.message) || ('HTTP ' + guardarRespuesta.status)));
    }

    try {
      if (window.localStorage) window.localStorage.setItem(CLAVE_TOKEN_GH, token);
    } catch (error) { /* el guardado de la selección ya se hizo */ }
    E.configPares = Object.assign({}, E.configPares, { seleccion: seleccion });
    E.configParesMensaje = 'Pares guardados. Se aplicarán en la próxima corrida de la nube.';
    E.configParesError = '';
  }

  function olvidarTokenGithub() {
    try {
      if (window.localStorage) window.localStorage.removeItem(CLAVE_TOKEN_GH);
    } catch (error) { /* sin almacenamiento local */ }
  }

  /* ---------------------------------------------------------------- mensajes */
  function avisar(tipo, titulo, texto) {
    const caja = $('#auto-aviso');
    if (!caja) return;
    caja.innerHTML = '<div class="auto-aviso ' + tipo + '"><b>' + esc(titulo) + '</b>' +
      (texto ? '<p>' + esc(texto) + '</p>' : '') + '</div>';
  }

  function limpiarAviso() {
    const caja = $('#auto-aviso');
    if (caja) caja.innerHTML = '';
  }

  /* -------------------------------------------------------------- conexión */
  function pintarConexion() {
    const caja = $('#auto-conexion');
    if (!caja) return;
    if (E.cargando && !E.resumen) {
      caja.innerHTML = '<span class="auto-punto espera"></span> conectando…';
      return;
    }
    if (E.conectado) {
      const activo = E.resumen && E.resumen.motor && E.resumen.motor.activo;
      caja.innerHTML = '<span class="auto-punto ok"></span> ' +
        (E.nube ? 'nube · simulación' : (activo ? 'motor en marcha' : 'motor conectado'));
    } else {
      caja.innerHTML = '<span class="auto-punto mal"></span> motor no disponible';
    }
  }

  /* ------------------------------------------------------------------ curva */
  function curvaSvg(puntos, inicial) {
    if (!puntos || puntos.length < 2) {
      return '<p class="auto-sub">Sin datos suficientes para dibujar la curva.</p>';
    }
    const ancho = 640;
    const alto = 150;
    const margen = 8;
    const valores = puntos.map(function (p) { return p.v; });
    let minimo = Math.min.apply(null, valores);
    let maximo = Math.max.apply(null, valores);
    const base = Number(inicial);
    if (isFinite(base)) {
      minimo = Math.min(minimo, base);
      maximo = Math.max(maximo, base);
    }
    if (minimo === maximo) { minimo -= 1; maximo += 1; }
    const relleno = (maximo - minimo) * 0.08;
    minimo -= relleno;
    maximo += relleno;

    function x(i) { return margen + (ancho - 2 * margen) * i / (puntos.length - 1); }
    function y(v) { return alto - margen - (alto - 2 * margen) * (v - minimo) / (maximo - minimo); }

    const trazo = puntos.map(function (p, i) {
      return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1);
    }).join(' ');
    const area = trazo + ' L' + x(puntos.length - 1).toFixed(1) + ' ' + (alto - margen) +
      ' L' + x(0).toFixed(1) + ' ' + (alto - margen) + ' Z';

    let lineaBase = '';
    if (isFinite(base)) {
      const yb = y(base).toFixed(1);
      lineaBase = '<line x1="' + margen + '" y1="' + yb + '" x2="' + (ancho - margen) +
        '" y2="' + yb + '" stroke="currentColor" stroke-opacity="0.35" stroke-dasharray="4 4" stroke-width="1"/>';
    }

    return '<svg class="auto-curva" viewBox="0 0 ' + ancho + ' ' + alto + '" ' +
      'preserveAspectRatio="none" role="img" aria-label="Curva del capital simulado" ' +
      'style="color:var(--acento)">' +
      '<path d="' + area + '" fill="currentColor" fill-opacity="0.12" stroke="none"/>' +
      lineaBase +
      '<path d="' + trazo + '" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linejoin="round" stroke-linecap="round"/>' +
      '</svg>';
  }

  /* ------------------------------------------------------------- tarjeta KPI */
  function kpi(valor, etiqueta, tendencia) {
    return '<div class="auto-kpi' + (tendencia ? ' ' + tendencia : '') + '">' +
      '<b>' + esc(valor) + '</b><span>' + esc(etiqueta) + '</span></div>';
  }

  /* ------------------------------------------------------------------ vistas */
  function vistaConectar() {
    if (E.conectado) {
      return '<div class="auto-conectar">' +
        '<h2>El motor está encendido</h2>' +
        '<p>Esta página la abriste como archivo, así que no tiene la llave que el motor' +
        ' entrega al servirla. Abre el panel conectado y podrás operar desde ahí.</p>' +
        '<div class="auto-acciones" style="justify-content:center">' +
        '<a class="boton-primario" href="' + BASE + '/">Abrir el panel conectado</a>' +
        '<a class="boton" href="predictor.html">Volver al panel</a>' +
        '</div>' +
        '<p class="auto-pie-nota">El motor escucha solo en este equipo (127.0.0.1) y exige un' +
        ' token que viaja dentro de la página servida.</p>' +
        '</div>';
    }
    return '<div class="auto-conectar">' +
      '<h2>El motor no está encendido</h2>' +
      '<p>Esta página puede abrirse de dos formas: desde el motor (con todo listo)' +
      ' o directamente desde la carpeta (solo aviso). Para operar, arranca el motor:</p>' +
      '<pre>cd C:\\Users\\aleja\\Desktop\\REA\\predictor-automatico\n' +
      'abrir-automatico.cmd</pre>' +
      '<p>El lanzador abre el panel en el navegador con la conexión ya establecida.' +
      ' Si ya lo arrancaste, pulsa el botón.</p>' +
      '<div class="auto-acciones" style="justify-content:center">' +
      '<button type="button" class="boton-primario" data-accion="reconectar">Comprobar conexión</button>' +
      '<a class="boton" href="predictor.html">Volver al panel</a>' +
      '</div>' +
      '<p class="auto-pie-nota">El motor escucha solo en este equipo (127.0.0.1) y exige un' +
      ' token que viaja dentro de la página servida. Por eso, abierta como archivo,' +
      ' esta página no puede dar órdenes.</p>' +
      '</div>';
  }

  function vistaResumen() {
    const r = E.resumen;
    if (!r) return '<p class="auto-cargando"><span class="auto-giro"></span> Cargando el estado…</p>';

    const motor = r.motor || {};
    const mercado = r.mercado || {};
    const cartera = r.cartera || {};
    const activo = !!motor.activo;
    const bot = r.bot || {};

    let acciones = '';
    if (E.nube) {
      acciones = '<span class="chip">Nube · simulación</span>' +
        '<button type="button" class="boton" data-accion="refrescar">Actualizar</button>';
    } else if (activo) {
      acciones = '<button type="button" class="boton-peligro" data-accion="detener">Detener el bot</button>' +
        '<button type="button" class="boton" data-accion="cerrar">Cerrar la posición</button>';
    } else {
      acciones = '<button type="button" class="boton-primario" data-accion="ir-operar">Encender el bot</button>' +
        '<button type="button" class="boton" data-accion="refrescar">Actualizar</button>';
    }

    const estado = '<div class="auto-bloque"><div class="auto-estado">' +
      '<div class="auto-estado-icono">' + (activo ? '▶' : '⏸') + '</div>' +
      '<div class="auto-estado-texto">' +
      '<h2>' + (activo ? 'El bot está trabajando' : 'El bot está detenido') + '</h2>' +
      '<p>' + esc(bot.nombre || 'Sin bot') + ' · ' + esc(bot.simbolo || '—') +
      ' cada ' + esc(bot.intervalo || '—') + ' · ' +
      (activo ? ('desde ' + esc(fecha(motor.desde))) : 'listo para encenderse') + '</p>' +
      '</div><div class="auto-estado-acciones">' + acciones + '</div></div></div>';

    const senal = mercado.ok
      ? (mercado.senal === 'larga' ? 'Compra' : mercado.senal === 'corta' ? 'Venta' : 'Sin señal')
      : 'Sin datos';
    const tendencia = mercado.ok && mercado.cambio_pct > 0 ? 'sube'
      : mercado.ok && mercado.cambio_pct < 0 ? 'baja' : '';

    const kpis = '<div class="auto-kpis">' +
      kpi(mercado.ok ? num(mercado.precio) : '—', 'Precio ' + esc(bot.simbolo || ''), tendencia) +
      kpi(cartera.libre !== null && cartera.libre !== undefined ? num(cartera.libre) : '—',
        'Saldo libre (' + esc(cartera.moneda || '') + ')') +
      kpi(num(cartera.cantidad), 'Cantidad en ' + esc(cartera.activo || '')) +
      kpi(num(cartera.resultado), 'Resultado acumulado') +
      '</div>';

    const senalBloque = '<div class="auto-bloque"><h2>Qué dice la estrategia ahora</h2>' +
      '<p class="auto-sub">' + esc(bot.etiqueta || '') + '</p>' +
      '<div class="auto-kpis">' +
      kpi(senal, 'Señal en la última vela cerrada') +
      kpi(mercado.vela ? fecha(mercado.vela) : '—', 'Vela analizada') +
      kpi(mercado.ok && mercado.cambio_pct !== null ? (mercado.cambio_pct > 0 ? '+' : '') + num(mercado.cambio_pct, 2) + ' %' : '—', 'Variación de la vela') +
      '</div>' +
      (mercado.motivo ? '<p class="auto-sub" style="margin:0">Motivo: ' + esc(mercado.motivo) + '</p>' : '') +
      (mercado.error ? '<div class="auto-aviso ojo"><b>No se pudo leer el mercado</b><p>' + esc(mercado.error) + '</p></div>' : '') +
      '</div>';

    return estado + kpis + senalBloque + bloqueEventos(r.diario);
  }

  function bloqueEventos(diario) {
    const eventos = (diario && diario.eventos) || [];
    let contenido;
    if (!eventos.length) {
      contenido = '<p class="auto-sub">Todavía no hay actividad. Cuando el bot trabaje, aquí verás cada decisión.</p>';
    } else {
      contenido = '<ul class="auto-eventos">' + eventos.slice().reverse().map(function (e) {
        return '<li><time>' + esc(hora(e.hora)) + '</time><div><b>' + esc(e.titulo) + '</b>' +
          (e.detalle ? '<small>' + esc(e.detalle) + '</small>' : '') + '</div></li>';
      }).join('') + '</ul>';
    }
    return '<div class="auto-bloque"><h2>Últimos movimientos</h2>' +
      '<p class="auto-sub">Cada señal, orden y bloqueo queda registrado.</p>' + contenido + '</div>';
  }

  function bloqueParesNube() {
    if (!E.nube) return '';
    let contenido = '';
    if (!E.configPares) {
      contenido = E.configParesError
        ? '<div class="auto-aviso ojo"><b>No se pudo leer la selección</b><p>' + esc(E.configParesError) + '</p></div>'
        : '<p class="auto-cargando"><span class="auto-giro"></span> Cargando pares de los bots…</p>';
    } else {
      const disponibles = (E.configPares.disponibles || []).map(String);
      const seleccion = E.configPares.seleccion || {};
      const filas = E.bots.map(function (b) {
        let actual = seleccion[b.nombre];
        if (!actual && b.simbolo) {
          actual = String(b.simbolo).indexOf('/') >= 0
            ? String(b.simbolo)
            : String(b.simbolo).replace('USDT', '/USDT');
        }
        const opciones = disponibles.map(function (par) {
          return '<option value="' + esc(par) + '"' + (par === actual ? ' selected' : '') + '>' + esc(par) + '</option>';
        }).join('');
        return '<label class="auto-par-fila"><span>' + esc(b.nombre) + '</span>' +
          '<select class="campo" data-pares-bot="' + esc(b.nombre) + '">' + opciones + '</select></label>';
      }).join('');
      const tokenGuardado = !!tokenGithubGuardado();
      const token = tokenGuardado
        ? '<p class="auto-sub">GitHub conectado en este navegador. ' +
          '<button type="button" class="boton-mini" data-accion="olvidar-token">Olvidar token</button></p>'
        : '<label class="auto-par-fila"><span>Token de GitHub del dueño</span>' +
          '<input id="auto-github-token" class="campo" type="password" autocomplete="off" ' +
          'placeholder="Token con permiso Contents"></label>' +
          '<p class="auto-sub">Solo el dueño del repositorio puede guardar. Crea un token de alcance fino para ' +
          '<b>Predictor</b> con <b>Contents: Read and write</b> en ' +
          '<code>github.com/settings/personal-access-tokens/new</code>. ' +
          'El token se queda solo en este navegador.</p>';
      const mensaje = E.configParesMensaje ? '<p class="auto-sub">' + esc(E.configParesMensaje) + '</p>' : '';
      contenido = '<div class="auto-pares">' + filas + token +
        '<div class="auto-pares-acciones"><button type="button" class="boton-mini" data-accion="guardar-pares"' +
        (E.ocupado ? ' disabled' : '') + '>Guardar pares</button></div>' + mensaje + '</div>';
    }
    return '<div class="auto-bloque"><h2>Pares de los bots</h2>' +
      '<p class="auto-sub">Elige un par de los 20 para cada bot. Se aplicará en la próxima corrida de la nube; ' +
      'mientras tanto las tarjetas muestran el par que está ejecutando el motor.</p>' + contenido + '</div>';
  }

  function vistaBots() {
    if (!E.bots.length) {
      return '<p class="auto-cargando"><span class="auto-giro"></span> Cargando bots…</p>';
    }
    const tarjetas = E.bots.map(function (b) {
      const elegido = b.nombre === E.bot;
      const riesgo = b.riesgo || {};
      return '<article class="auto-bot' + (elegido ? ' elegido' : '') + '">' +
        '<h3>' + esc(b.nombre) + (elegido ? ' <span class="chip">elegido</span>' : '') + '</h3>' +
        '<p>' + esc(b.descripcion || b.etiqueta || '') + '</p>' +
        '<div class="auto-bot-datos">' +
        '<span class="chip">' + esc(b.simbolo) + '</span>' +
        '<span class="chip">' + esc(b.intervalo) + '</span>' +
        '<span class="chip">' + esc(b.etiqueta) + '</span>' +
        '</div>' +
        '<div class="auto-bot-datos">' +
        '<span class="chip">máx. ' + esc(num(riesgo.por_orden, 2)) + ' por orden</span>' +
        '<span class="chip">pérdida diaria ' + esc(num(riesgo.perdida_dia, 2)) + '</span>' +
        '</div>' +
        '<div class="auto-bot-acciones">' +
        '<button type="button" class="boton-mini" data-accion="elegir" data-valor="' + esc(b.nombre) + '">Elegir</button>' +
        '<button type="button" class="boton-mini" data-accion="probar" data-valor="' + esc(b.nombre) + '"' +
        (E.ocupado ? ' disabled' : '') + '>Probar en el pasado</button>' +
        '</div></article>';
    }).join('');

    return (E.nube ? bloqueParesNube() : '') +
      '<div class="auto-bloque"><h2>Elige el bot</h2>' +
      '<p class="auto-sub">Cada bot es una estrategia con su propio símbolo, marco temporal y límites de riesgo.' +
      ' Todos vienen en simulación.</p>' +
      '<div class="auto-tarjetas">' + tarjetas + '</div></div>' +
      bloqueBacktest();
  }

  function bloqueBacktest() {
    const r = E.backtest;
    if (!r) return '';
    const m = r.metricas || {};
    const positivo = (m.resultado || 0) >= 0;

    const operaciones = (r.operaciones || []).length
      ? '<table class="auto-tabla"><thead><tr><th>Entrada</th><th>Salida</th>' +
        '<th class="num">Compra</th><th class="num">Venta</th><th class="num">Resultado</th><th>Motivo</th></tr></thead><tbody>' +
        r.operaciones.map(function (o) {
          return '<tr><td>' + esc(fecha(o.entrada)) + '</td><td>' + esc(fecha(o.salida)) + '</td>' +
            '<td class="num">' + esc(num(o.precio_entrada)) + '</td>' +
            '<td class="num">' + esc(num(o.precio_salida)) + '</td>' +
            '<td class="num ' + (o.gana ? 'auto-sube' : 'auto-baja') + '">' + esc(num(o.resultado)) + '</td>' +
            '<td>' + esc(o.motivo) + '</td></tr>';
        }).join('') + '</tbody></table>'
      : '<p class="auto-sub">No hubo ninguna operación en este periodo. La estrategia no encontró su condición.</p>';

    return '<div class="auto-bloque"><h2>Qué habría pasado</h2>' +
      '<p class="auto-sub">' + esc(r.bot) + ' · ' + esc(r.simbolo) + ' · ' + esc(r.intervalo) +
      ' · ' + esc(num(r.velas, 0)) + ' velas, de ' + esc(fecha(r.desde)) + ' a ' + esc(fecha(r.hasta)) + '</p>' +
      curvaSvg(r.curva, r.inicial) +
      '<div class="auto-leyenda"><span><i style="background:var(--acento)"></i>Capital simulado</span>' +
      '<span><i style="background:var(--tenue)"></i>Capital inicial</span></div>' +
      '<div class="auto-kpis">' +
      kpi(num(r.final, 2), 'Capital final', positivo ? 'sube' : 'baja') +
      kpi((m.rentabilidad > 0 ? '+' : '') + num(m.rentabilidad, 2) + ' %', 'Rentabilidad', m.rentabilidad >= 0 ? 'sube' : 'baja') +
      kpi(num(m.caida, 2) + ' %', 'Peor caída') +
      kpi(num(m.operaciones, 0), 'Operaciones') +
      kpi(num(m.aciertos, 1) + ' %', 'Aciertos') +
      kpi(num(m.comisiones, 2), 'Comisiones') +
      '</div>' +
      '<p class="auto-sub">Comprar y mantener el mismo periodo: ' +
      esc((m.mantener > 0 ? '+' : '') + num(m.mantener, 2)) + ' %.</p>' +
      operaciones +
      '<div class="auto-aviso ojo" style="margin-top:14px"><b>Esto es el pasado, no el futuro</b>' +
      '<p>Una simulación con ' + esc(num(m.operaciones, 0)) + ' operaciones no garantiza nada.' +
      ' Sirve para descartar ideas, no para elegir la que va a ganar.</p></div>' +
      '</div>';
  }

  function vistaOperar() {
    const r = E.resumen;
    if (!r) return '<p class="auto-cargando"><span class="auto-giro"></span> Cargando…</p>';
    const bot = r.bot || {};
    const motor = r.motor || {};
    const activo = !!motor.activo;
    const entorno = r.entorno || {};
    const riesgo = bot.riesgo || {};
    const ejecucion = bot.ejecucion || {};
    const puedeReal = entorno.credenciales && bot.modo === 'live';

    const pasos = '<div class="auto-pasos">' +
      '<div class="auto-paso' + (E.bot ? ' hecho' : '') + '"><b>1 · Elige el bot</b>' +
      (E.bot ? esc(E.bot) : 'Ve a «Elegir bot»') + '</div>' +
      '<div class="auto-paso' + (entorno.credenciales ? ' hecho' : '') + '"><b>2 · Comprueba la cuenta</b>' +
      (entorno.credenciales ? 'Credenciales cargadas' : 'Sin credenciales: solo simulación') + '</div>' +
      '<div class="auto-paso' + (activo ? ' hecho' : '') + '"><b>3 · Enciende</b>' +
      (activo ? 'En marcha' : 'Parado') + '</div>' +
      '</div>';

    let controles;
    if (E.nube) {
      controles = '<div class="auto-aviso bien"><b>Simulación en la nube</b><p>El motor corre automáticamente en GitHub Actions en modo papel. No se enciende ni se apaga desde aquí.</p></div>';
    } else if (activo) {
      controles = '<button type="button" class="boton-peligro" data-accion="detener">Detener</button>' +
        '<button type="button" class="boton" data-accion="detener-cerrar">Detener y cerrar la posición</button>';
    } else {
      controles = '<button type="button" class="boton-primario" data-accion="iniciar"' +
        (E.ocupado ? ' disabled' : '') + '>Encender en simulación</button>';
      if (puedeReal) {
        controles += '<button type="button" class="boton-peligro" data-accion="iniciar-real"' +
          (E.ocupado ? ' disabled' : '') + '>Encender en real…</button>';
      } else {
        controles += '<button type="button" class="boton" disabled title="Requiere claves y mode=live">Real bloqueado</button>';
      }
    }

    const resumenBot = '<div class="auto-bloque"><h2>' + esc(bot.nombre || 'Elige un bot') + '</h2>' +
      '<p class="auto-sub">' + esc(bot.etiqueta || '') + ' · ' + esc(bot.simbolo || '') +
      ' · ' + esc(bot.intervalo || '') + '</p>' +
      '<table class="auto-tabla"><tbody>' +
      '<tr><td>Máximo por operación</td><td class="num">' + esc(num(riesgo.por_orden, 2)) + ' ' + esc((r.cartera || {}).moneda || '') + '</td></tr>' +
      '<tr><td>Pérdida máxima del día</td><td class="num">' + esc(num(riesgo.perdida_dia, 2)) + '</td></tr>' +
      '<tr><td>Parte del capital por entrada</td><td class="num">' + esc(num(riesgo.asignacion, 1)) + ' %</td></tr>' +
      '<tr><td>Objetivo de ganancia</td><td class="num">' + esc(num(ejecucion.objetivo, 2)) + ' %</td></tr>' +
      '<tr><td>Límite de pérdida por operación</td><td class="num">' + esc(num(ejecucion.limite, 2)) + ' %</td></tr>' +
      '<tr><td>Freno de emergencia</td><td>' + ((r.interruptor || {}).active ? 'ACTIVO' : 'libre') + '</td></tr>' +
      '</tbody></table>' +
      '<div class="auto-acciones" style="margin-top:14px">' + controles + '</div></div>';

    const seguro = E.nube ? '<div class="auto-bloque"><h2>Modo nube</h2>' +
      '<p class="auto-sub">La simulación corre automáticamente en GitHub Actions cada pocos minutos.</p>' +
      '<div class="auto-aviso ojo"><b>Órdenes reales desactivadas</b><p>Esta fase no envía órdenes. Para operar en real hará falta un servidor siempre encendido y credenciales guardadas como secretos.</p></div></div>' :
      '<div class="auto-bloque"><h2>Antes de encender en real</h2>' +
      '<p class="auto-sub">El modo real tiene tres cerraduras. Las tres tienen que estar abiertas, y el panel no las abre por ti.</p>' +
      '<table class="auto-tabla"><thead><tr><th>Cerraduda</th><th>Estado</th></tr></thead><tbody>' +
      '<tr><td>El bot declara <b>modo real</b> en su archivo</td><td>' + (bot.modo === 'live' ? 'sí' : 'no') + '</td></tr>' +
      '<tr><td>Hay <b>credenciales</b> cargadas</td><td>' + (entorno.credenciales ? 'sí' : 'no') + '</td></tr>' +
      '<tr><td>La variable <b>PREDICTOR_LIVE=1</b> está en el entorno</td><td>la comprueba el motor al arrancar</td></tr>' +
      '</tbody></table>' +
      '<div class="auto-aviso ojo" style="margin-top:14px"><b>Empieza siempre en simulación</b>' +
      '<p>Déjala una semana. Si los números te convencen, entonces sí: pasa a real con un importe que puedas perder.</p></div>' +
      '<div class="auto-acciones"><button type="button" class="boton" data-accion="reiniciar">Reiniciar la cartera simulada</button>' +
      '<button type="button" class="boton" data-accion="ir-seguridad">Ir a Seguridad</button></div>' +
      '</div>';

    return pasos + resumenBot + seguro;
  }

  function vistaSeguridad() {
    const r = E.resumen;
    if (!r) return '<p class="auto-cargando"><span class="auto-giro"></span> Cargando…</p>';
    const interruptor = r.interruptor || {};
    const entorno = r.entorno || {};
    const activo = !!(r.motor && r.motor.activo);
    const diario = E.diario || r.diario || {};

    const freno = E.nube ? '<div class="auto-bloque"><h2>Gestión en la nube</h2>' +
      '<p class="auto-sub">La simulación corre automáticamente en GitHub Actions. El freno de emergencia y los controles manuales se habilitarán en la fase de servidor dedicado.</p></div>' :
      '<div class="auto-bloque"><h2>Freno de emergencia</h2>' +
      '<p class="auto-sub">Detiene el bot al instante y le impide volver a operar hasta que lo liberes.' +
      ' Funciona aunque cierres el navegador: se guarda en el disco.</p>' +
      (interruptor.active
        ? '<div class="auto-aviso mal"><b>Freno activo</b><p>' + esc(interruptor.reason || '') + '</p></div>' +
          '<div class="auto-acciones"><button type="button" class="boton-primario" data-accion="unkill">Liberar el freno</button></div>'
        : '<div class="auto-aviso bien"><b>Freno libre</b><p>El bot puede operar.</p></div>' +
          '<div class="auto-acciones"><button type="button" class="boton-peligro" data-accion="kill">Activar el freno</button></div>') +
      '</div>';

    const cierre = E.nube ? '' : '<div class="auto-bloque"><h2>Cerrar todo</h2>' +
      '<p class="auto-sub">Vende la posición abierta y cancela las órdenes de este bot.' +
      ' No toca las órdenes que hayas puesto tú a mano.</p>' +
      '<div class="auto-acciones"><button type="button" class="boton-peligro" data-accion="cerrar"' +
      (E.ocupado ? ' disabled' : '') + '>Cerrar posición y órdenes</button></div></div>';

    const diarioBloque = '<div class="auto-bloque"><h2>Historial inalterable</h2>' +
      '<p class="auto-sub">Cada decisión queda encadenada con un hash. Si alguien edita el historial,' +
      ' la comprobación lo detecta y el bot se niega a arrancar.</p>' +
      '<div class="auto-kpis">' +
      kpi(diario.registros === undefined ? '—' : num(diario.registros, 0), 'Registros') +
      kpi(diario.ok === false ? 'ROTA' : 'Íntegra', 'Cadena', diario.ok === false ? 'baja' : 'sube') +
      kpi(activo ? 'En marcha' : 'Parado', 'Motor') +
      '</div>' +
      '<div class="auto-acciones"><button type="button" class="boton" data-accion="verificar">Verificar y ver los últimos 40</button></div>' +
      '</div>';

    const cuenta = E.nube ? '' : E.cuenta
      ? (E.cuenta.ok
        ? '<div class="auto-bloque"><h2>Tu cuenta de Binance</h2>' +
          '<p class="auto-sub">' + esc(E.cuenta.tipo || '') + ' · firma ' + esc(E.cuenta.firma || '') + '</p>' +
          '<div class="auto-kpis">' +
          kpi(E.cuenta.puede_operar ? 'Sí' : 'No', 'Puede operar', E.cuenta.puede_operar ? 'sube' : 'baja') +
          kpi(E.cuenta.puede_retirar ? 'SÍ' : 'No', 'Puede retirar', E.cuenta.puede_retirar ? 'baja' : 'sube') +
          '</div>' +
          (E.cuenta.avisos && E.cuenta.avisos.length
            ? '<div class="auto-aviso mal"><b>Atención</b><p>' + esc(E.cuenta.avisos.join(' ')) + '</p></div>'
            : '<div class="auto-aviso bien"><b>Permisos correctos</b><p>Puede operar y no puede retirar. Así debe ser.</p></div>') +
          (E.cuenta.saldos && E.cuenta.saldos.length
            ? '<table class="auto-tabla"><thead><tr><th>Activo</th><th class="num">Libre</th><th class="num">Bloqueado</th></tr></thead><tbody>' +
              E.cuenta.saldos.map(function (s) {
                return '<tr><td>' + esc(s.activo) + '</td><td class="num">' + esc(num(s.libre, 8)) +
                  '</td><td class="num">' + esc(num(s.bloqueado, 8)) + '</td></tr>';
              }).join('') + '</tbody></table>'
            : '') +
          '</div>'
        : '<div class="auto-bloque"><h2>Tu cuenta de Binance</h2>' +
          '<div class="auto-aviso info"><b>No se pudo consultar</b><p>' + esc(E.cuenta.motivo || '') + '</p></div></div>')
      : '';

    const credenciales = E.nube ? '' : '<div class="auto-bloque"><h2>Credenciales</h2>' +
      '<p class="auto-sub">Las claves se leen del archivo .env o del entorno del sistema.' +
      ' Nunca se guardan en el historial, en la configuración de los bots ni en esta página.</p>' +
      '<div class="auto-kpis">' +
      kpi(entorno.credenciales ? 'Cargadas' : 'Sin cargar', 'Claves') +
      kpi(entorno.testnet ? 'Pruebas' : 'Producción', 'Entorno') +
      kpi(entorno.python || '—', 'Python') +
      kpi(entorno.version || '—', 'Versión') +
      '</div>' +
      '<div class="auto-acciones"><button type="button" class="boton" data-accion="cuenta"' +
      (E.ocupado ? ' disabled' : '') + '>Consultar la cuenta' +
      (entorno.credenciales ? '' : ' (falta .env)') + '</button></div></div>';

    return freno + cierre + diarioBloque + cuenta + credenciales + bloqueEventos(diario);
  }

  /* -------------------------------------------------------------- Botsito */
  function listaBotsito(titulo, items, clase) {
    if (!items || !items.length) return '';
    return '<div class="auto-lista ' + clase + '"><b>' + esc(titulo) + '</b><ul>' +
      items.map(function (texto) { return '<li>' + esc(texto) + '</li>'; }).join('') +
      '</ul></div>';
  }

  function vistaBotsito() {
    if (!E.botsito) {
      if (E.ocupado) {
        return '<p class="auto-cargando"><span class="auto-giro"></span> Botsito está leyendo el mercado…</p>';
      }
      return '<div class="auto-bloque"><h2>Botsito</h2>' +
        '<p class="auto-sub">El asistente que lee el mercado en varios marcos temporales y te dice qué ve.</p>' +
        '<div class="auto-acciones"><button type="button" class="boton-primario" data-accion="cargar-botsito">Pedir lectura</button></div>' +
        '<p class="auto-pie-nota">No es asesoría financiera. Lee velas públicas de Binance y no toca tu cuenta.</p>' +
        '</div>';
    }

    const lectura = E.botsito;
    const ind = lectura.indicacion || {};
    const accion = lectura.accion || 'esperar';
    const voz = lectura.voz || {};
    const tamano = ind.tamano || {};
    const avisos = lectura.avisos || [];

    const cabecera = '<div class="auto-bloque auto-botsito">' +
      '<div class="auto-botsito-cabeza">' +
      '<div class="auto-botsito-avatar" aria-hidden="true">B</div>' +
      '<div><h2>Botsito</h2><p class="auto-sub" style="margin:0">' +
      esc(lectura.simbolo) + ' · ' + esc(lectura.intervalo) + ' · ' +
      esc(lectura.modelo || '') + '</p></div>' +
      '<span class="auto-insignia ' + esc(accion) + '">' + esc(lectura.etiqueta || '') + '</span>' +
      '</div>' +
      '<div class="auto-fuerza"><div class="auto-fuerza-barra"><span style="width:' +
      Math.max(0, Math.min(100, Number(lectura.fuerza) || 0)) + '%"></span></div>' +
      '<small>Fuerza ' + esc(num(lectura.fuerza, 0)) + '/100 · confianza ' +
      esc(lectura.confianza || '') + '</small></div>' +
      '<p class="auto-botsito-voz">' + esc(voz.texto || lectura.resumen || '') + '</p>' +
      '<p class="auto-sub" style="margin:8px 0 0">Voz: ' +
      (voz.fuente === 'ia_externa'
        ? 'modelo ' + esc(voz.modelo || 'externo')
        : 'local (sin modelo externo configurado)') +
      (voz.error ? ' · la voz externa falló: ' + esc(voz.error) : '') + '</p>' +
      '</div>';

    const indicadores = '<div class="auto-kpis">' +
      kpi(num(lectura.precio, 4), 'Precio') +
      kpi((lectura.lectura || {}).tendencia || '—', 'Tendencia') +
      kpi((lectura.lectura || {}).momento || '—', 'Momento') +
      kpi((lectura.lectura || {}).volatilidad || '—', 'Volatilidad') +
      '</div>';

    const niveles = '<div class="auto-bloque"><h2>' +
      (accion === 'esperar' ? 'Si el precio confirma' : 'Niveles de la indicación') + '</h2>' +
      '<p class="auto-sub">Calculados con el ATR del marco y los límites de tu bot. ' +
      'Referencia: ' + esc(lectura.precio) + ' ' + esc((tamano.moneda) || '') + '.</p>' +
      '<table class="auto-tabla"><tbody>' +
      '<tr><td>Entrada</td><td class="num">' + esc((ind.entrada || {}).zona ? ind.entrada.zona[0] : '—') +
      ' – ' + esc((ind.entrada || {}).zona ? ind.entrada.zona[1] : '—') + '</td></tr>' +
      '<tr><td>Stop</td><td class="num">' + esc((ind.stop || {}).precio) + ' (' +
      esc(num((ind.stop || {}).pct, 2)) + ' %)</td></tr>' +
      '<tr><td>Objetivo</td><td class="num">' + esc((ind.objetivo || {}).precio) + ' (' +
      esc(num((ind.objetivo || {}).pct, 2)) + ' %)</td></tr>' +
      '<tr><td>Riesgo / beneficio</td><td class="num">' + esc(num(ind.riesgo_beneficio, 2)) + '</td></tr>' +
      '<tr><td>Tamaño sugerido</td><td class="num">' + esc(num(tamano.importe, 2)) + ' ' +
      esc(tamano.moneda || '') + ' (' + esc(tamano.cantidad) + ' ' + esc(tamano.activo || '') + ')</td></tr>' +
      '<tr><td>Pérdida si toca el stop</td><td class="num">' +
      esc(num(tamano.perdida_estimada, 2)) + ' ' + esc(tamano.moneda || '') + '</td></tr>' +
      '<tr><td>Válida hasta</td><td>' + esc(fecha(ind.validez)) + '</td></tr>' +
      '</tbody></table>' +
      (lectura.base_calculo
        ? '<p class="auto-sub" style="margin:8px 0 0">Tamaño calculado sobre ' +
          esc(lectura.base_calculo.capital) + ' ' + esc(lectura.base_calculo.moneda) +
          ' (' + esc(lectura.base_calculo.origen) + ').</p>'
        : '') +
      '</div>';

    const razones = '<div class="auto-listas">' +
      listaBotsito('A favor', lectura.a_favor, 'a-favor') +
      listaBotsito('En contra', lectura.en_contra, 'en-contra') +
      '</div>';

    const cautelas = (lectura.cautelas || []).length
      ? '<div class="auto-aviso ojo"><b>Ten en cuenta</b><p>' +
        esc(lectura.cautelas.join(' ')) + '</p></div>'
      : '';

    const marcos = '<div class="auto-bloque"><h2>Cómo lo ve en cada marco</h2>' +
      '<p class="auto-sub">Los marcos superiores pesan más que el del bot.</p>' +
      '<table class="auto-tabla"><thead><tr><th>Marco</th><th>Tendencia</th>' +
      '<th class="num">Puntuación</th></tr></thead><tbody>' +
      (lectura.marcos || []).map(function (m) {
        if (!m.disponible) {
          return '<tr><td>' + esc(m.intervalo) + '</td><td colspan="2">' +
            esc(m.motivo || 'sin datos') + '</td></tr>';
        }
        return '<tr><td>' + esc(m.intervalo) + '</td><td>' + esc(m.tendencia) +
          '</td><td class="num">' + esc(num(m.puntuacion, 0)) + '</td></tr>';
      }).join('') +
      '</tbody></table></div>';

    const respuesta = E.botsitoRespuesta
      ? '<div class="auto-respuesta"><b>Botsito responde</b>' +
        esc(E.botsitoRespuesta.texto || '') + '</div>'
      : '';

    const preguntar = E.nube ? '' : '<div class="auto-bloque"><h2>Pregúntale a Botsito</h2>' +
      '<p class="auto-sub">Responde con esta misma lectura. Sin modelo externo, usa la voz local.</p>' +
      '<div class="auto-pregunta">' +
      '<input class="campo" id="botsito-pregunta" type="text" maxlength="500" autocomplete="off" ' +
      'placeholder="¿Debería comprar ahora?" aria-label="Pregunta para Botsito">' +
      '<button type="button" class="boton-primario" data-accion="preguntar"' +
      (E.ocupado ? ' disabled' : '') + '>Preguntar</button>' +
      '</div>' + respuesta + '</div>';

    return cabecera + indicadores + niveles + razones + cautelas + marcos + preguntar +
      '<div class="auto-acciones"><button type="button" class="boton" data-accion="cargar-botsito"' +
      (E.ocupado ? ' disabled' : '') + '>Actualizar lectura</button>' +
      '<button type="button" class="boton" data-accion="ir-operar">Usar este bot</button></div>' +
      '<p class="auto-pie-nota">' + esc(avisos.join(' ')) + '</p>';
  }

  /* --------------------------------------------------------------- pintado */
  function pintarNav() {
    const nav = $('#auto-nav');
    if (!nav) return;
    if (!SERVIDO) { nav.innerHTML = ''; return; }
    nav.innerHTML = VISTAS.map(function (v) {
      return '<button type="button" class="auto-tab" role="tab" data-accion="vista" data-valor="' + v.id + '"' +
        ' aria-selected="' + (E.vista === v.id ? 'true' : 'false') + '">' +
        '<span class="auto-tab-num">' + v.numero + '</span>' + esc(v.nombre) + '</button>';
    }).join('');
  }

  function pintar() {
    pintarNav();
    pintarConexion();
    const vista = $('#vista');
    if (!vista) return;
    if (!SERVIDO) {
      // Abierta como archivo: siempre la pantalla de conexión, con o sin motor.
      vista.innerHTML = vistaConectar();
      return;
    }
    if (E.cargando && !E.resumen && E.vista !== 'bots') {
      vista.innerHTML = '<p class="auto-cargando"><span class="auto-giro"></span> Conectando con el motor…</p>';
      return;
    }
    let html = '';
    if (E.vista === 'resumen') html = vistaResumen();
    else if (E.vista === 'botsito') html = vistaBotsito();
    else if (E.vista === 'bots') html = vistaBots();
    else if (E.vista === 'operar') html = vistaOperar();
    else html = vistaSeguridad();
    vista.innerHTML = html;
  }

  /* -------------------------------------------------------------- carga de datos */
  async function cargarBots() {
    const datos = await api('/api/bots');
    E.bots = datos.bots || [];
    E.nube = !!datos.nube;
    if (E.nube) await cargarConfigPares();
    if (!E.bot) {
      const guardado = window.localStorage ? window.localStorage.getItem(CLAVE_BOT) : null;
      const existe = guardado && E.bots.some(function (b) { return b.nombre === guardado; });
      E.bot = existe ? guardado : (E.bots.length ? E.bots[0].nombre : '');
      if (E.bot && window.localStorage) window.localStorage.setItem(CLAVE_BOT, E.bot);
    }
  }

  async function cargarResumen(conMercado) {
    if (!E.bot) return;
    const datos = await api('/api/resumen?bot=' + encodeURIComponent(E.bot) +
      '&mercado=' + (conMercado === false ? '0' : '1'));
    E.resumen = datos;
    E.conectado = true;
  }

  /* ------------------------------------------------------------------ acciones */
  async function conTrabajo(fn) {
    if (E.ocupado) return;
    E.ocupado = true;
    try {
      await fn();
    } catch (error) {
      avisar('mal', 'No se pudo completar', error.message || String(error));
    } finally {
      E.ocupado = false;
      pintar();
    }
  }

  async function accion(nombre, valor) {
    const mutantes = ['iniciar', 'iniciar-real', 'detener', 'detener-cerrar', 'cerrar', 'kill', 'unkill', 'reiniciar', 'preguntar'];
    if (E.nube && mutantes.indexOf(nombre) >= 0) {
      avisar('info', 'Bot en la nube', 'La simulación corre en GitHub Actions; no se enciende ni se apaga desde este panel.');
      return;
    }

    if (nombre === 'guardar-pares') {
      await conTrabajo(async function () {
        await guardarParesNube();
        avisar('bien', 'Pares guardados', E.configParesMensaje);
      });
      return;
    }

    if (nombre === 'olvidar-token') {
      olvidarTokenGithub();
      limpiarAviso();
      avisar('info', 'Token olvidado', 'El token de GitHub se borró de este navegador.');
      pintar();
      return;
    }

    if (nombre === 'vista') {
      E.vista = valor;
      limpiarAviso();
      if (valor === 'seguridad' && !E.diario) {
        await conTrabajo(async function () { await cargarDiario(false); });
        return;
      }
      if (valor === 'botsito' && !E.botsito) {
        await conTrabajo(async function () { await cargarBotsito(); });
        return;
      }
      pintar();
      if (valor === 'resumen' || valor === 'operar') refrescar(true);
      return;
    }

    if (nombre === 'cargar-botsito') {
      await conTrabajo(async function () {
        await cargarBotsito();
        limpiarAviso();
      });
      return;
    }

    if (nombre === 'preguntar') {
      const campo = document.querySelector('#botsito-pregunta');
      const pregunta = (campo && campo.value ? String(campo.value) : '').trim();
      if (!pregunta) {
        avisar('info', 'Escribe una pregunta', 'Por ejemplo: «¿debería comprar ahora?».');
        return;
      }
      await conTrabajo(async function () {
        const datos = await api('/api/botsito', { bot: E.bot, pregunta: pregunta });
        E.botsito = datos.lectura;
        E.botsitoRespuesta = datos.respuesta;
        limpiarAviso();
      });
      return;
    }

    if (nombre === 'tema') { cambiarTema(); return; }

    if (nombre === 'reconectar') {
      const listo = await comprobarConexion(true);
      if (listo) {
        window.location.href = BASE + '/';
      } else {
        avisar('mal', 'El motor no responde',
          'Arranca «abrir-automatico.cmd» y vuelve a intentarlo. Escucha en ' + BASE);
      }
      return;
    }

    if (nombre === 'refrescar') {
      await conTrabajo(async function () {
        await cargarResumen(true);
        avisar('bien', 'Actualizado', 'Datos leídos de nuevo.');
      });
      return;
    }

    if (nombre === 'ir-operar') { E.vista = 'operar'; pintar(); return; }
    if (nombre === 'ir-seguridad') { E.vista = 'seguridad'; pintar(); return; }

    if (nombre === 'elegir') {
      E.bot = valor;
      if (window.localStorage) window.localStorage.setItem(CLAVE_BOT, E.bot);
      E.backtest = null;
      E.botsito = null;
      E.botsitoRespuesta = null;
      await conTrabajo(async function () { await cargarResumen(true); });
      avisar('bien', 'Bot elegido', valor + ' queda seleccionado.');
      return;
    }

    if (nombre === 'probar') {
      await conTrabajo(async function () {
        avisar('info', 'Simulando…', 'Descargando velas y calculando el resultado de ' + valor + '.');
        const datos = await api('/api/backtest', { bot: valor, limite: 1000, inicial: 1000 });
        if (E.bot !== valor) { E.bot = valor; }
        E.backtest = datos.resultado;
        E.vista = 'bots';
        limpiarAviso();
      });
      return;
    }

    if (nombre === 'iniciar') {
      await conTrabajo(async function () {
        await api('/api/motor/iniciar', { bot: E.bot, modo: 'paper' });
        await cargarResumen(true);
        avisar('bien', 'Motor encendido', 'Trabajando en simulación con ' + E.bot + '.');
      });
      return;
    }

    if (nombre === 'iniciar-real') {
      const respuesta = window.prompt(
        'Vas a operar con DINERO REAL.\n\n' +
        'Escribe REAL (en mayúsculas) para confirmar que quieres usar tu cuenta de Binance:',
        ''
      );
      if (respuesta !== 'REAL') {
        avisar('ojo', 'Cancelado', 'No se encendió el modo real.');
        return;
      }
      await conTrabajo(async function () {
        await api('/api/motor/iniciar', { bot: E.bot, modo: 'live', confirmar: true });
        await cargarResumen(true);
        avisar('ojo', 'Motor en real', 'El bot está operando con tu cuenta. Vigílalo.');
      });
      return;
    }

    if (nombre === 'detener' || nombre === 'detener-cerrar') {
      await conTrabajo(async function () {
        await api('/api/motor/detener', { bot: E.bot, cerrar: nombre === 'detener-cerrar' });
        await cargarResumen(true);
        avisar('bien', 'Motor detenido', nombre === 'detener-cerrar'
          ? 'Se detuvo y se cerró la posición.'
          : 'Se detuvo el bot. La posición, si existía, sigue protegida por su stop.');
      });
      return;
    }

    if (nombre === 'kill') {
      if (!window.confirm('¿Activar el freno de emergencia? El bot dejará de operar hasta que lo liberes.')) return;
      await conTrabajo(async function () {
        await api('/api/interruptor', { bot: E.bot, activar: true, motivo: 'detención manual desde el panel' });
        await cargarResumen(true);
        avisar('mal', 'Freno activado', 'El bot no volverá a operar hasta que lo liberes.');
      });
      return;
    }

    if (nombre === 'unkill') {
      await conTrabajo(async function () {
        await api('/api/interruptor', { bot: E.bot, activar: false });
        await cargarResumen(true);
        avisar('bien', 'Freno liberado', 'El bot puede volver a operar.');
      });
      return;
    }

    if (nombre === 'cerrar') {
      if (!window.confirm('Se venderá la posición abierta y se cancelarán las órdenes de este bot. ¿Continuar?')) return;
      await conTrabajo(async function () {
        const datos = await api('/api/cerrar', { bot: E.bot });
        await cargarResumen(true);
        const cuantas = (datos.acciones || []).length;
        avisar('bien', 'Todo cerrado', cuantas + ' acción(es) realizadas.');
      });
      return;
    }

    if (nombre === 'reiniciar') {
      const valorInicial = window.prompt('Capital inicial para la simulación:', '1000');
      if (valorInicial === null) return;
      const inicial = Number(valorInicial);
      if (!isFinite(inicial) || inicial <= 0) {
        avisar('mal', 'Importe no válido', 'Escribe un número mayor que cero.');
        return;
      }
      await conTrabajo(async function () {
        await api('/api/cartera/reiniciar', { bot: E.bot, inicial: inicial });
        await cargarResumen(true);
        avisar('bien', 'Cartera reiniciada', 'Empieza otra vez con ' + num(inicial, 2) + '.');
      });
      return;
    }

    if (nombre === 'cuenta') {
      await conTrabajo(async function () {
        const datos = await api('/api/cuenta?bot=' + encodeURIComponent(E.bot));
        E.cuenta = datos.cuenta;
        if (!datos.cuenta.ok) {
          avisar('ojo', 'No se pudo consultar la cuenta', datos.cuenta.motivo || '');
        }
      });
      return;
    }

    if (nombre === 'verificar') {
      await conTrabajo(async function () { await cargarDiario(true); });
      return;
    }
  }

  async function cargarDiario(completo) {
    const datos = await api('/api/diario?bot=' + encodeURIComponent(E.bot) + '&limite=40');
    E.diario = datos.diario;
    if (!E.diario.ok) {
      avisar('mal', 'El historial no verifica', 'No se debe operar con un historial alterado. Revisa docs/RUNBOOK.md.');
    } else if (completo) {
      avisar('bien', 'Historial íntegro', E.diario.registros + ' registros verificados.');
    }
  }

  async function cargarBotsito() {
    const datos = await api('/api/botsito?bot=' + encodeURIComponent(E.bot));
    E.botsito = datos.lectura;
    E.botsitoRespuesta = null;
  }

  /* ------------------------------------------------------------------- sondeo */
  let temporizador = null;

  async function refrescar(silencioso) {
    if (!E.bot || !E.conectado) return;
    if (E.vista === 'botsito') return; // la lectura se pide a mano: es más cara
    try {
      await cargarResumen(true);
      if (E.vista === 'resumen' || E.vista === 'operar' || E.vista === 'seguridad') pintar();
    } catch (error) {
      E.conectado = false;
      pintarConexion();
      if (!silencioso) {
        avisar('mal', 'Sin conexión con el motor', error.message || String(error));
      }
    }
  }

  function programarSondeo() {
    if (temporizador) clearInterval(temporizador);
    temporizador = setInterval(function () {
      if (document.hidden) return;
      if (E.ocupado) return;
      if (E.vista === 'botsito') return;
      refrescar(true);
    }, E.nube ? 30000 : 6000);
  }

  /* -------------------------------------------------------------------- tema */
  function cambiarTema() {
    const raiz = document.documentElement;
    const oscuro = raiz.classList.contains('oscuro');
    raiz.classList.toggle('oscuro', !oscuro);
    raiz.classList.toggle('claro', oscuro);
    if (window.localStorage) {
      window.localStorage.setItem(CLAVE_TEMA, oscuro ? 'claro' : 'oscuro');
    }
  }

  function aplicarTema() {
    if (!window.localStorage) return;
    const guardado = window.localStorage.getItem(CLAVE_TEMA);
    if (guardado === 'claro') {
      document.documentElement.classList.remove('oscuro');
      document.documentElement.classList.add('claro');
    }
  }

  /* ------------------------------------------------------------------ arranque */
  async function comprobarConexion(forzar) {
    try {
      const respuesta = await fetch(BASE + '/api/salud', { cache: 'no-store' });
      const datos = await respuesta.json();
      E.conectado = !!(respuesta.ok && datos.ok);
    } catch (error) {
      E.conectado = false;
    }
    if (!E.conectado && forzar) E.cargando = false;
    return E.conectado;
  }

  async function iniciar() {
    aplicarTema();

    document.addEventListener('click', function (evento) {
      const boton = evento.target.closest('[data-accion]');
      if (!boton) return;
      evento.preventDefault();
      accion(boton.getAttribute('data-accion'), boton.getAttribute('data-valor') || '');
    });

    document.addEventListener('keydown', function (evento) {
      if (evento.key === 'Enter' && evento.target && evento.target.id === 'botsito-pregunta') {
        evento.preventDefault();
        accion('preguntar', '');
      }
    });

    pintar();

    if (!SERVIDO) {
      await comprobarConexion(false);
      E.cargando = false;
      pintar();
      return;
    }

    try {
      await cargarBots();
      await cargarResumen(true);
      E.cargando = false;
      E.conectado = true;
      pintar();
      programarSondeo();
    } catch (error) {
      E.cargando = false;
      E.conectado = false;
      pintar();
      avisar('mal', 'No se pudo conectar con el motor', error.message || String(error));
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
