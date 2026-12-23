/* ============================================================
   Predictor Cripto — cuentas, sesión y suscripción.
   Vive en el navegador: las claves se guardan con PBKDF2-SHA256
   (120 000 iteraciones y sal propia). No hay servidor, así que la
   cuenta es de este navegador; el cobro de los planes es simulado.
   ============================================================ */
'use strict';

const PLANES = [
  {
    id: 'prueba',
    nombre: 'Prueba',
    precio: 0,
    dias: 14,
    lema: 'Para probar el panel completo',
    rasgos: [
      'Las cuatro estrategias',
      'Gráfico profesional con dibujos y alertas',
      'Backtest de 500 velas',
      'Diario de operaciones'
    ]
  },
  {
    id: 'basico',
    nombre: 'Básico',
    precio: 19,
    dias: 30,
    lema: 'Para operar todos los días',
    rasgos: [
      'Todo lo de la prueba',
      'Backtest de 1000 velas',
      'Comparación de estrategias',
      'Historial de señales completo'
    ]
  },
  {
    id: 'pro',
    nombre: 'Pro',
    precio: 49,
    dias: 30,
    lema: 'Para seguir varios mercados',
    rasgos: [
      'Todo lo del Básico',
      'Los 20 pares, 12 marcos y el gráfico completo',
      'Dibujos, Fibonacci y alertas de precio o RSI',
      'Exportación del diario y soporte'
    ]
  }
];

// La cuenta del autor es el perfil master: acceso ilimitado, sin vencimiento.
// Se identifica por correo para que funcione también con cuentas ya creadas.
const CUENTAS_AUTOR = ['racarnevalig@gmail.com'];
const PLAN_AUTOR = { id: 'autor', nombre: 'Autor', precio: 0, dias: 0, lema: 'Cuenta del autor', rasgos: [] };

function esCuentaAutor(correo) {
  return CUENTAS_AUTOR.indexOf(String(correo || '').trim().toLowerCase()) >= 0;
}

const CLAVE_CUENTAS = 'predictor.cuentas.v1';
const CLAVE_SESION = 'predictor.sesion.v1';
const ITERACIONES = 120000;
const DURACION_SESION_MS = 12 * 60 * 60 * 1000;
const LARGO_MINIMO_CLAVE = 8;

/* ------------------------------------------------------------ utilidades */

function hex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function salAleatoria() {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return hex(bytes);
}

async function derivarClave(clave, sal) {
  if (!(typeof crypto !== 'undefined' && crypto.subtle)) {
    throw new Error('Este navegador no expone WebCrypto; no se puede cifrar la clave.');
  }
  const codificador = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', codificador.encode(clave), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: codificador.encode(sal), iterations: ITERACIONES, hash: 'SHA-256' },
    base,
    256
  );
  return hex(new Uint8Array(bits));
}

function formatearFecha(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const dos = (x) => String(x).padStart(2, '0');
  return dos(d.getDate()) + '/' + dos(d.getMonth() + 1) + '/' + d.getFullYear();
}

function sumarDias(desde, dias) {
  const d = new Date(desde);
  d.setDate(d.getDate() + dias);
  return d;
}

function diasRestantes(iso, ahora) {
  const fin = new Date(iso).getTime();
  const hoy = (ahora || Date.now());
  return Math.ceil((fin - hoy) / 86400000);
}

function correoValido(correo) {
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(correo || '').trim());
}

/* ------------------------------------------------------------ almacén */

const Cuenta = {
  PLANES,
  CLAVE_CUENTAS,
  CLAVE_SESION,

  memoria: { cuentas: null, sesion: null },

  leer() {
    try {
      const crudo = (typeof localStorage !== 'undefined' && localStorage)
        ? localStorage.getItem(CLAVE_CUENTAS)
        : null;
      if (!crudo) return { version: 1, usuarios: [] };
      const datos = JSON.parse(crudo);
      if (!datos || !Array.isArray(datos.usuarios)) return { version: 1, usuarios: [], solicitudes: [] };
      if (!Array.isArray(datos.solicitudes)) datos.solicitudes = [];
      return datos;
    } catch (e) {
      return { version: 1, usuarios: [] };
    }
  },

  guardar(datos) {
    this.memoria.cuentas = datos;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        localStorage.setItem(CLAVE_CUENTAS, JSON.stringify(datos));
        return true;
      }
    } catch (e) {
      return false;
    }
    return false;
  },

  buscar(correo) {
    const objetivo = String(correo || '').trim().toLowerCase();
    return this.leer().usuarios.find((u) => u.correo === objetivo) || null;
  },

  porId(id) {
    return this.leer().usuarios.find((u) => u.id === id) || null;
  },

  /* ---------------------------------------------------------- validación */

  validarRegistro(datos) {
    const errores = [];
    const nombre = String(datos.nombre || '').trim();
    const correo = String(datos.correo || '').trim().toLowerCase();
    const clave = String(datos.clave || '');
    const pregunta = String(datos.pregunta || '').trim();
    const respuesta = String(datos.respuesta || '').trim();

    if (nombre.length < 2) errores.push('El nombre debe tener al menos 2 caracteres.');
    if (!correoValido(correo)) errores.push('El correo no tiene un formato válido.');
    if (this.buscar(correo)) errores.push('Ya existe una cuenta con ese correo.');
    if (clave.length < LARGO_MINIMO_CLAVE) errores.push('La clave debe tener al menos 8 caracteres.');
    if (clave && !/[a-zA-Z]/.test(clave)) errores.push('La clave debe incluir al menos una letra.');
    if (clave && !/[0-9]/.test(clave)) errores.push('La clave debe incluir al menos un número.');
    if (datos.clave !== undefined && datos.clave !== datos.repetida) errores.push('Las dos claves no coinciden.');
    if (pregunta.length < 5) errores.push('Elige una pregunta de recuperación.');
    if (respuesta.length < 2) errores.push('La respuesta de recuperación es demasiado corta.');
    return errores;
  },

  /* ---------------------------------------------------------- alta y acceso */

  async registrar(datos) {
    const errores = this.validarRegistro(datos);
    if (errores.length) return { ok: false, errores };

    const correo = String(datos.correo).trim().toLowerCase();
    const autor = esCuentaAutor(correo);
    const sal = salAleatoria();
    const salRespuesta = salAleatoria();
    const ahora = new Date();
    const usuario = {
      id: 'u-' + ahora.getTime().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36),
      nombre: String(datos.nombre).trim(),
      correo,
      sal,
      hash: await derivarClave(String(datos.clave), sal),
      pregunta: String(datos.pregunta).trim(),
      salRespuesta,
      respuestaHash: await derivarClave(String(datos.respuesta).trim().toLowerCase(), salRespuesta),
      creado: ahora.toISOString(),
      plan: autor ? 'autor' : 'prueba',
      vence: autor ? null : sumarDias(ahora, 14).toISOString(),
      master: autor,
      activaciones: []
    };

    const datosCuenta = this.leer();
    datosCuenta.usuarios.push(usuario);
    this.guardar(datosCuenta);
    this.abrirSesion(usuario.id);
    return { ok: true, usuario };
  },

  async ingresar(correo, clave) {
    const usuario = this.buscar(correo);
    if (!usuario) return { ok: false, error: 'No hay ninguna cuenta con ese correo.' };
    const hash = await derivarClave(String(clave || ''), usuario.sal);
    if (hash !== usuario.hash) return { ok: false, error: 'La clave no es correcta.' };
    this.abrirSesion(usuario.id);
    return { ok: true, usuario };
  },

  async recuperar(correo, respuesta, nuevaClave) {
    const usuario = this.buscar(correo);
    if (!usuario) return { ok: false, error: 'No hay ninguna cuenta con ese correo.' };
    if (!usuario.pregunta) return { ok: false, error: 'Esta cuenta no tiene pregunta de recuperación.' };
    if (String(nuevaClave || '').length < LARGO_MINIMO_CLAVE) {
      return { ok: false, error: 'La clave nueva debe tener al menos 8 caracteres.' };
    }
    const hashRespuesta = await derivarClave(String(respuesta || '').trim().toLowerCase(), usuario.salRespuesta);
    if (hashRespuesta !== usuario.respuestaHash) return { ok: false, error: 'La respuesta no coincide.' };

    const datos = this.leer();
    const objetivo = datos.usuarios.find((u) => u.id === usuario.id);
    objetivo.sal = salAleatoria();
    objetivo.hash = await derivarClave(String(nuevaClave), objetivo.sal);
    this.guardar(datos);
    return { ok: true, usuario: objetivo };
  },

  /* ---------------------------------------------------------- sesión */

  abrirSesion(usuarioId) {
    const sesion = { usuarioId, expira: Date.now() + DURACION_SESION_MS };
    this.memoria.sesion = sesion;
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        sessionStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
      }
    } catch (e) { /* sin sesión persistente */ }
    return sesion;
  },

  leerSesion() {
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        const crudo = sessionStorage.getItem(CLAVE_SESION);
        if (crudo) return JSON.parse(crudo);
      }
    } catch (e) { /* sin sesión persistente */ }
    return this.memoria.sesion;
  },

  sesionActiva(ahora) {
    const sesion = this.leerSesion();
    if (!sesion || !sesion.usuarioId) return null;
    if (Number(sesion.expira) <= (ahora || Date.now())) {
      this.cerrarSesion();
      return null;
    }
    const usuario = this.porId(sesion.usuarioId);
    if (!usuario) {
      this.cerrarSesion();
      return null;
    }
    return { usuario, suscripcion: this.estado(usuario, ahora) };
  },

  cerrarSesion() {
    this.memoria.sesion = null;
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) sessionStorage.removeItem(CLAVE_SESION);
    } catch (e) { /* nada que borrar */ }
  },

  /* ---------------------------------------------------------- suscripción */

  estado(usuario, ahora) {
    if (!usuario) return { estado: 'sin-cuenta', dias: 0, plan: null, vence: null };
    if (esCuentaAutor(usuario.correo)) {
      return { estado: 'ilimitada', dias: null, plan: 'autor', vence: null, autor: true };
    }
    const dias = diasRestantes(usuario.vence, ahora);
    if (dias <= 0) return { estado: 'vencida', dias: 0, plan: usuario.plan, vence: usuario.vence };
    return {
      estado: usuario.plan === 'prueba' ? 'prueba' : 'activa',
      dias,
      plan: usuario.plan,
      vence: usuario.vence
    };
  },

  planPorId(id) {
    if (id === 'autor') return PLAN_AUTOR;
    return PLANES.find((p) => p.id === id) || null;
  },

  // Activación simulada: no hay pasarela de pago conectada.
  activarPlan(usuarioId, planId, ahora) {
    const plan = this.planPorId(planId);
    if (!plan || plan.id === 'prueba') return { ok: false, error: 'Plan no válido.' };
    const datos = this.leer();
    const usuario = datos.usuarios.find((u) => u.id === usuarioId);
    if (!usuario) return { ok: false, error: 'La cuenta no existe.' };
    if (esCuentaAutor(usuario.correo)) {
      return { ok: false, error: 'La cuenta del autor tiene acceso ilimitado; no necesita activar un plan.' };
    }

    const hoy = ahora ? new Date(ahora) : new Date();
    const base = new Date(usuario.vence).getTime() > hoy.getTime() ? new Date(usuario.vence) : hoy;
    usuario.plan = plan.id;
    usuario.vence = sumarDias(base, plan.dias).toISOString();
    usuario.activaciones = usuario.activaciones || [];
    usuario.activaciones.push({ plan: plan.id, fecha: hoy.toISOString(), dias: plan.dias, simulado: true });
    this.guardar(datos);
    return { ok: true, usuario, suscripcion: this.estado(usuario, ahora) };
  },

  /* ---------------------------------------------------------- aprobación de planes */

  solicitarPlan(usuarioId, planId, ahora) {
    const plan = this.planPorId(planId);
    if (!plan || plan.id === 'prueba' || plan.id === 'autor') {
      return { ok: false, error: 'Plan no válido.' };
    }
    const datos = this.leer();
    const usuario = datos.usuarios.find((u) => u.id === usuarioId);
    if (!usuario) return { ok: false, error: 'La cuenta no existe.' };
    if (esCuentaAutor(usuario.correo)) {
      return { ok: false, error: 'La cuenta del autor ya tiene acceso ilimitado.' };
    }
    if (datos.solicitudes.some((s) => s.usuarioId === usuarioId && s.estado === 'pendiente')) {
      return { ok: false, error: 'Ya tienes una solicitud pendiente de aprobación.' };
    }
    const fecha = ahora ? new Date(ahora) : new Date();
    const solicitud = {
      id: 'sol-' + fecha.getTime().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36),
      usuarioId,
      planId: plan.id,
      creado: fecha.toISOString(),
      estado: 'pendiente'
    };
    datos.solicitudes.push(solicitud);
    this.guardar(datos);
    return { ok: true, solicitud };
  },

  solicitudPendiente(usuarioId) {
    const datos = this.leer();
    const solicitud = datos.solicitudes.find((s) => s.usuarioId === usuarioId && s.estado === 'pendiente');
    if (!solicitud) return null;
    const plan = this.planPorId(solicitud.planId);
    return { ...solicitud, plan };
  },

  listarSolicitudes() {
    const datos = this.leer();
    return datos.solicitudes
      .filter((s) => s.estado === 'pendiente')
      .map((solicitud) => {
        const usuario = datos.usuarios.find((u) => u.id === solicitud.usuarioId);
        return {
          ...solicitud,
          plan: this.planPorId(solicitud.planId),
          usuario: usuario ? { id: usuario.id, nombre: usuario.nombre, correo: usuario.correo } : null
        };
      });
  },

  resolverSolicitud(solicitudId, aprobar, ahora) {
    const datos = this.leer();
    const solicitud = datos.solicitudes.find((s) => s.id === solicitudId);
    if (!solicitud) return { ok: false, error: 'Solicitud no encontrada.' };
    if (solicitud.estado !== 'pendiente') {
      return { ok: false, error: 'Esa solicitud ya fue resuelta.' };
    }
    const usuario = datos.usuarios.find((u) => u.id === solicitud.usuarioId);
    if (!usuario) return { ok: false, error: 'La cuenta de la solicitud ya no existe.' };
    const fecha = ahora ? new Date(ahora) : new Date();

    if (!aprobar) {
      solicitud.estado = 'rechazada';
      solicitud.resuelto = fecha.toISOString();
      this.guardar(datos);
      return { ok: true, solicitud, usuario };
    }

    const plan = this.planPorId(solicitud.planId);
    if (!plan || plan.id === 'prueba' || plan.id === 'autor') {
      return { ok: false, error: 'Plan no válido.' };
    }
    if (esCuentaAutor(usuario.correo)) {
      return { ok: false, error: 'La cuenta del autor no necesita planes.' };
    }
    const base = new Date(usuario.vence).getTime() > fecha.getTime() ? new Date(usuario.vence) : fecha;
    usuario.plan = plan.id;
    usuario.vence = sumarDias(base, plan.dias).toISOString();
    usuario.activaciones = usuario.activaciones || [];
    usuario.activaciones.push({ plan: plan.id, fecha: fecha.toISOString(), dias: plan.dias, simulado: true, aprobada: true });
    solicitud.estado = 'aprobada';
    solicitud.resuelto = fecha.toISOString();
    this.guardar(datos);
    return { ok: true, solicitud, usuario, suscripcion: this.estado(usuario, ahora) };
  },

  baja(usuarioId) {
    const datos = this.leer();
    const victima = datos.usuarios.find((u) => u.id === usuarioId);
    if (!victima) return { ok: false, error: 'La cuenta no existe.' };
    if (esCuentaAutor(victima.correo)) {
      return { ok: false, error: 'La cuenta del autor no se puede eliminar.' };
    }
    const antes = datos.usuarios.length;
    datos.usuarios = datos.usuarios.filter((u) => u.id !== usuarioId);
    if (datos.usuarios.length === antes) return { ok: false, error: 'La cuenta no existe.' };
    datos.solicitudes = datos.solicitudes.filter((s) => s.usuarioId !== usuarioId);
    this.guardar(datos);
    this.cerrarSesion();
    return { ok: true };
  },

  /* ---------------------------------------------------------- utilidades */

  derivar: derivarClave,
  formatearFecha,
  diasRestantes,
  correoValido,
  esCuentaAutor,
  CUENTAS_AUTOR
};

if (typeof globalThis !== 'undefined') {
  globalThis.Cuenta = Cuenta;
  globalThis.PLANES = PLANES;
}
