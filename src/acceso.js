/* ============================================================
   Predictor Cripto — pantalla de acceso.
   Registro, ingreso y recuperación contra el módulo Cuenta.
   ============================================================ */
'use strict';

const ACCESO = {
  destino: 'predictor.html',
  modo: 'ingresar'
};

function elemento(selector) {
  return document.querySelector(selector);
}

function mensaje(tipo, texto) {
  const caja = elemento('#mensaje');
  if (!caja) return;
  if (!texto) { caja.hidden = true; caja.textContent = ''; return; }
  caja.hidden = false;
  caja.className = 'mensaje ' + tipo;
  caja.textContent = texto;
}

function mostrar(modo) {
  ACCESO.modo = modo;
  ['ingresar', 'registrar', 'recuperar'].forEach((nombre) => {
    const form = elemento('#f-' + nombre);
    if (form) form.hidden = nombre !== modo;
  });
  document.querySelectorAll('[data-modo]').forEach((boton) => {
    const activo = boton.getAttribute('data-modo') === modo;
    boton.setAttribute('aria-pressed', activo ? 'true' : 'false');
  });
  mensaje('ok', '');
}

function ocupado(form, activo) {
  const boton = form.querySelector('button[type="submit"]');
  if (!boton) return;
  boton.disabled = activo;
  if (activo) {
    boton.dataset.texto = boton.textContent;
    boton.textContent = 'Un momento…';
  } else if (boton.dataset.texto) {
    boton.textContent = boton.dataset.texto;
  }
}

function irAlPanel() {
  window.location.href = ACCESO.destino;
}

function datosDe(form) {
  const datos = {};
  new FormData(form).forEach((valor, clave) => { datos[clave] = String(valor).trim(); });
  return datos;
}

async function alIngresar(evento) {
  evento.preventDefault();
  const form = evento.currentTarget;
  const datos = datosDe(form);
  if (!datos.correo || !datos.clave) {
    mensaje('error', 'Escribe tu correo y tu clave.');
    return;
  }
  ocupado(form, true);
  try {
    const resultado = await Cuenta.ingresar(datos.correo, datos.clave);
    if (!resultado.ok) {
      mensaje('error', resultado.error);
      ocupado(form, false);
      return;
    }
    mensaje('ok', 'Entrando…');
    irAlPanel();
  } catch (e) {
    mensaje('error', (e && e.message) || 'No se pudo entrar.');
    ocupado(form, false);
  }
}

async function alRegistrar(evento) {
  evento.preventDefault();
  const form = evento.currentTarget;
  const datos = datosDe(form);
  ocupado(form, true);
  try {
    const resultado = await Cuenta.registrar(datos);
    if (!resultado.ok) {
      mensaje('error', resultado.errores.join(' '));
      ocupado(form, false);
      return;
    }
    mensaje('ok', 'Cuenta creada. Entrando…');
    irAlPanel();
  } catch (e) {
    mensaje('error', (e && e.message) || 'No se pudo crear la cuenta.');
    ocupado(form, false);
  }
}

async function alRecuperar(evento) {
  evento.preventDefault();
  const form = evento.currentTarget;
  const datos = datosDe(form);
  ocupado(form, true);
  try {
    const resultado = await Cuenta.recuperar(datos.correo, datos.respuesta, datos.clave);
    if (!resultado.ok) {
      mensaje('error', resultado.error);
      ocupado(form, false);
      return;
    }
    mensaje('ok', 'Clave cambiada. Ya puedes entrar con la nueva.');
    form.reset();
    const pregunta = elemento('#pregunta-mostrada');
    if (pregunta) { pregunta.hidden = true; pregunta.textContent = ''; }
    mostrar('ingresar');
    const correo = elemento('#f-ingresar [name="correo"]');
    if (correo) correo.value = datos.correo;
    mensaje('ok', 'Clave cambiada. Entra con la clave nueva.');
  } catch (e) {
    mensaje('error', (e && e.message) || 'No se pudo cambiar la clave.');
  }
  ocupado(form, false);
}

function mostrarPregunta() {
  const correo = elemento('#f-recuperar [name="correo"]');
  const caja = elemento('#pregunta-mostrada');
  if (!correo || !caja) return;
  const usuario = correo.value ? Cuenta.buscar(correo.value) : null;
  if (usuario && usuario.pregunta) {
    caja.hidden = false;
    caja.textContent = 'Pregunta: ' + usuario.pregunta;
  } else {
    caja.hidden = true;
    caja.textContent = '';
  }
}

function conectar() {
  document.querySelectorAll('[data-modo]').forEach((boton) => {
    boton.addEventListener('click', () => mostrar(boton.getAttribute('data-modo')));
  });
  const ingresar = elemento('#f-ingresar');
  const registrar = elemento('#f-registrar');
  const recuperar = elemento('#f-recuperar');
  if (ingresar) ingresar.addEventListener('submit', alIngresar);
  if (registrar) registrar.addEventListener('submit', alRegistrar);
  if (recuperar) recuperar.addEventListener('submit', alRecuperar);

  const irRecuperar = elemento('#ir-recuperar');
  if (irRecuperar) {
    irRecuperar.addEventListener('click', (evento) => {
      evento.preventDefault();
      mostrar('recuperar');
    });
  }
  const correoRecuperar = elemento('#f-recuperar [name="correo"]');
  if (correoRecuperar) correoRecuperar.addEventListener('input', mostrarPregunta);

  // Si ya hay sesión, no tiene sentido pedir credenciales.
  try {
    if (Cuenta.sesionActiva()) {
      const sus = Cuenta.sesionActiva().suscripcion;
      if (sus && sus.estado !== 'vencida') { irAlPanel(); return; }
    }
  } catch (e) { /* sin sesión */ }

  const parametro = (typeof URLSearchParams !== 'undefined' && window.location)
    ? new URLSearchParams(window.location.search).get('modo')
    : null;
  // El enlace público usa «registro»; el modo interno se llama «registrar».
  const alias = { registro: 'registrar', recuperar: 'recuperar', ingresar: 'ingresar' };
  if (parametro && alias[parametro]) mostrar(alias[parametro]);
}

if (typeof document !== 'undefined' && document && document.querySelector) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar);
  else conectar();
}

const Acceso = { mostrar, mensaje, mostrarPregunta, conectar, ACCESO };
if (typeof globalThis !== 'undefined') globalThis.Acceso = Acceso;
