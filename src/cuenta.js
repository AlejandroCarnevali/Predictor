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
      if (!datos || !Array.isArray(datos.usuarios)) return { version: 1, usuarios: [] };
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
      plan: 'prueba',
      vence: sumarDias(ahora, 14).toISOString(),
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
    return PLANES.find((p) => p.id === id) || null;
  },

  // Activación simulada: no hay pasarela de pago conectada.
  activarPlan(usuarioId, planId, ahora) {
    const plan = this.planPorId(planId);
    if (!plan || plan.id === 'prueba') return { ok: false, error: 'Plan no válido.' };
    const datos = this.leer();
    const usuario = datos.usuarios.find((u) => u.id === usuarioId);
    if (!usuario) return { ok: false, error: 'La cuenta no existe.' };

    const hoy = ahora ? new Date(ahora) : new Date();
    const base = new Date(usuario.vence).getTime() > hoy.getTime() ? new Date(usuario.vence) : hoy;
    usuario.plan = plan.id;
    usuario.vence = sumarDias(base, plan.dias).toISOString();
    usuario.activaciones = usuario.activaciones || [];
    usuario.activaciones.push({ plan: plan.id, fecha: hoy.toISOString(), dias: plan.dias, simulado: true });
    this.guardar(datos);
    return { ok: true, usuario, suscripcion: this.estado(usuario, ahora) };
  },

  baja(usuarioId) {
    const datos = this.leer();
    const antes = datos.usuarios.length;
    datos.usuarios = datos.usuarios.filter((u) => u.id !== usuarioId);
    if (datos.usuarios.length === antes) return { ok: false, error: 'La cuenta no existe.' };
    this.guardar(datos);
    this.cerrarSesion();
    return { ok: true };
  },

  /* ---------------------------------------------------------- utilidades */

  derivar: derivarClave,
  formatearFecha,
  diasRestantes,
  correoValido
};

if (typeof globalThis !== 'undefined') {
  globalThis.Cuenta = Cuenta;
  globalThis.PLANES = PLANES;
}
