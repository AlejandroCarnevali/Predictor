/* ============================================================
   Predictor Cripto — dibujo del gráfico e interacción.
   Canvas propio: tipos de gráfico, indicadores superpuestos,
   osciladores, dibujos a mano, medición, cruz, zoom y paneo.
   ============================================================ */
'use strict';

const PD = (typeof globalThis !== 'undefined' && globalThis.Panel) ? globalThis.Panel : null;
const GD = (typeof globalThis !== 'undefined' && globalThis.Grafico) ? globalThis.Grafico : null;

const AREA_PRECIO = { izq: 6, der: 66, arr: 10, aba: 22 };
const AREA_OSCILADOR = { izq: 6, der: 66, arr: 12, aba: 18 };

/* ------------------------------------------------------------ base */

function prepararLienzo(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  const ancho = canvas.clientWidth || 0;
  const alto = canvas.clientHeight || 0;
  if (!ancho || !alto) return null;
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  const anchoReal = Math.round(ancho * dpr);
  const altoReal = Math.round(alto * dpr);
  if (canvas.width !== anchoReal || canvas.height !== altoReal) {
    canvas.width = anchoReal;
    canvas.height = altoReal;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, ancho, alto);
  return { ctx, ancho, alto };
}

function velasParaDibujo() {
  const s = estado.series;
  if (estado.grafico.tipo === 'heikin' && s && Array.isArray(s.heikin) && s.heikin.length === estado.velas.length) {
    return s.heikin;
  }
  return estado.velas;
}

function vistaActual() {
  if (!GD) return { inicio: 0, fin: 0, n: 0 };
  return GD.Geom.ventana(estado.velas.length, estado.grafico.visibles, estado.grafico.desplazamiento);
}

function rangoVisible() {
  const v = vistaActual();
  return estado.velas.slice(v.inicio, v.fin);
}

function dibujosVisibles(inicio, fin) {
  return dibujosDe(estado, estado.simbolo).filter((d) => {
    if (d.tipo === 'horizontal') return true;
    const i1 = GD.Dibujos.tiempoAIndice(estado.velas, d.t1);
    const i2 = GD.Dibujos.tiempoAIndice(estado.velas, d.t2);
    return Math.max(i1, i2) >= inicio - 2 && Math.min(i1, i2) <= fin + 2;
  });
}

function contextoVista(ancho, alto) {
  const layout = AREA_PRECIO;
  const vista = vistaActual();
  if (!vista.n) {
    return { layout, vista, anchoUtil: 0, altoUtil: 0, minimo: 0, maximo: 1, ancho, alto };
  }
  const serie = velasParaDibujo();
  const rango = GD.Geom.rangoPrecios(serie, estado.series, {
    inicio: vista.inicio,
    fin: vista.fin,
    superpuestos: estado.grafico.superpuestos || {},
    dibujos: dibujosVisibles(vista.inicio, vista.fin),
    log: Boolean(estado.grafico.log)
  });
  return {
    layout,
    vista,
    ancho,
    alto,
    anchoUtil: ancho - layout.izq - layout.der,
    altoUtil: alto - layout.arr - layout.aba,
    minimo: rango.minimo,
    maximo: rango.maximo
  };
}

function xEn(c, indice) {
  return GD.Geom.xDeIndice(indice - c.vista.inicio, c.layout.izq, c.anchoUtil, c.vista.n);
}

function yEn(c, precio) {
  return GD.Geom.yDePrecio(precio, c.layout.arr, c.altoUtil, c.maximo, c.minimo, Boolean(estado.grafico.log));
}

function precioEnY(c, y) {
  return GD.Geom.precioDeY(y, c.layout.arr, c.altoUtil, c.maximo, c.minimo, Boolean(estado.grafico.log));
}

function horaEje(hora, marco, conFecha) {
  const def = PD.MARCOS.find((m) => m.id === marco);
  const d = new Date(hora);
  const dos = (n) => String(n).padStart(2, '0');
  const fecha = dos(d.getDate()) + '/' + dos(d.getMonth() + 1);
  if (def && def.segundos >= 86400) return fecha;
  if (conFecha) return fecha + ' ' + dos(d.getHours()) + ':' + dos(d.getMinutes());
  return dos(d.getHours()) + ':' + dos(d.getMinutes());
}

function duracion(ms) {
  const total = Math.max(0, Math.abs(Math.round(ms / 1000)));
  const dias = Math.floor(total / 86400);
  const horas = Math.floor((total % 86400) / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  if (dias > 0) return dias + ' d ' + horas + ' h';
  if (horas > 0) return horas + ' h ' + minutos + ' min';
  return minutos + ' min';
}

/* ------------------------------------------------------------ precio */

function dibujarVelas() {
  const preparado = prepararLienzo(nodo('velas'));
  if (!preparado) return;
  const { ctx, ancho, alto } = preparado;
  const tinta = color('--tenue', '#8fa3c0');
  const rejilla = color('--rejilla', 'rgba(143,163,192,0.12)');
  const sube = color('--sube', '#10b981');
  const baja = color('--baja', '#f43f5e');
  const panel = color('--panel', '#0d1524');
  const texto = color('--texto', '#e6edf7');

  if (!estado.velas.length) {
    ctx.fillStyle = tinta;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Sin velas todavía', ancho / 2, alto / 2);
    return;
  }

  const c = contextoVista(ancho, alto);
  if (!c.vista.n) return;
  const { layout, vista } = c;
  const serie = velasParaDibujo();
  const n = vista.n;
  const inicio = vista.inicio;
  const tipo = estado.grafico.tipo;

  // rejilla horizontal y etiquetas de precio
  ctx.font = '10px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let k = 0; k <= 4; k += 1) {
    const fraccion = k / 4;
    const valor = estado.grafico.log && c.minimo > 0
      ? Math.exp(Math.log(c.maximo) + (Math.log(c.minimo) - Math.log(c.maximo)) * fraccion)
      : c.maximo + (c.minimo - c.maximo) * fraccion;
    const py = yEn(c, valor);
    ctx.strokeStyle = rejilla;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(layout.izq, py); ctx.lineTo(ancho - layout.der, py); ctx.stroke();
    ctx.fillStyle = tinta;
    ctx.fillText(PD.Formato.precio(valor), ancho - layout.der + 6, py);
  }

  // rejilla vertical y horas
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const paso = Math.max(1, Math.floor(n / 6));
  const conFecha = serie[vista.fin - 1].hora - serie[inicio].hora >= 86400000;
  const indiceCruz = estado.raton && estado.raton.dentro
    ? Math.max(inicio, Math.min(vista.fin - 1, Math.round(estado.raton.i)))
    : null;
  const pxCruz = indiceCruz === null ? null : xEn(c, indiceCruz);
  for (let j = 0; j < n; j += paso) {
    const px = xEn(c, inicio + j);
    ctx.strokeStyle = rejilla;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, layout.arr); ctx.lineTo(px, layout.arr + c.altoUtil); ctx.stroke();
    if (pxCruz !== null && Math.abs(px - pxCruz) < 88) continue;
    ctx.fillStyle = tinta;
    const etiqueta = Math.max(layout.izq + 22, Math.min(ancho - layout.der - 22, px));
    ctx.fillText(horaEje(serie[inicio + j].hora, estado.marco, conFecha), etiqueta, layout.arr + c.altoUtil + 6);
  }

  // bandas de Bollinger
  const s = estado.series || {};
  if (estado.grafico.superpuestos && estado.grafico.superpuestos.bb && s.bb) {
    const superior = s.bb.superior;
    const inferior = s.bb.inferior;
    let primero = -1;
    let ultimo = -1;
    for (let j = 0; j < n; j += 1) {
      const i = inicio + j;
      if (Number.isFinite(superior[i]) && Number.isFinite(inferior[i])) {
        if (primero < 0) primero = j;
        ultimo = j;
      }
    }
    if (primero >= 0 && ultimo > primero) {
      ctx.save();
      ctx.beginPath();
      let abierto = false;
      for (let j = primero; j <= ultimo; j += 1) {
        const i = inicio + j;
        if (!Number.isFinite(superior[i])) continue;
        const px = xEn(c, i);
        const py = yEn(c, superior[i]);
        if (!abierto) { ctx.moveTo(px, py); abierto = true; } else ctx.lineTo(px, py);
      }
      for (let j = ultimo; j >= primero; j -= 1) {
        const i = inicio + j;
        if (!Number.isFinite(inferior[i])) continue;
        ctx.lineTo(xEn(c, i), yEn(c, inferior[i]));
      }
      ctx.closePath();
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = '#3b82f6';
      ctx.fill();
      ctx.restore();
    }
  }

  // líneas superpuestas
  const lineas = [];
  if (estado.grafico.superpuestos) {
    if (estado.grafico.superpuestos.sma20) lineas.push({ datos: s.sma20, color: '#22d3ee' });
    if (estado.grafico.superpuestos.ema50) lineas.push({ datos: s.ema50, color: '#e3b95a' });
    if (estado.grafico.superpuestos.ema200) lineas.push({ datos: s.ema200, color: '#a78bfa' });
    if (estado.grafico.superpuestos.bb && s.bb) {
      lineas.push({ datos: s.bb.inferior, color: '#3b82f6' });
      lineas.push({ datos: s.bb.media, color: '#94a3b8' });
      lineas.push({ datos: s.bb.superior, color: '#3b82f6' });
    }
    if (estado.grafico.superpuestos.vwap) lineas.push({ datos: s.vwap, color: '#10b981' });
  }
  for (const linea of lineas) {
    if (!Array.isArray(linea.datos)) continue;
    ctx.strokeStyle = linea.color;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    let activo = false;
    for (let j = 0; j < n; j += 1) {
      const i = inicio + j;
      const v = linea.datos[i];
      if (!Number.isFinite(v)) { activo = false; continue; }
      const px = xEn(c, i);
      const py = yEn(c, v);
      if (!activo) { ctx.moveTo(px, py); activo = true; } else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  const pasoVela = c.anchoUtil / n;
  const cuerpo = Math.max(1, Math.min(12, pasoVela * 0.62));

  if (tipo === 'linea' || tipo === 'area') {
    ctx.save();
    ctx.beginPath();
    let abierto = false;
    for (let j = 0; j < n; j += 1) {
      const i = inicio + j;
      const v = serie[i];
      if (!v || !Number.isFinite(v.cierre)) continue;
      const px = xEn(c, i);
      const py = yEn(c, v.cierre);
      if (!abierto) { ctx.moveTo(px, py); abierto = true; } else ctx.lineTo(px, py);
    }
    if (tipo === 'area' && abierto) {
      ctx.lineTo(xEn(c, inicio + n - 1), yEn(c, c.minimo));
      ctx.lineTo(xEn(c, inicio), yEn(c, c.minimo));
      ctx.closePath();
      let relleno = null;
      try {
        if (typeof ctx.createLinearGradient === 'function') {
          relleno = ctx.createLinearGradient(0, layout.arr, 0, layout.arr + c.altoUtil);
          if (relleno && typeof relleno.addColorStop === 'function') {
            relleno.addColorStop(0, 'rgba(34, 211, 238, 0.30)');
            relleno.addColorStop(1, 'rgba(34, 211, 238, 0.01)');
          }
        }
      } catch (e) { relleno = null; }
      ctx.fillStyle = relleno || 'rgba(34, 211, 238, 0.12)';
      ctx.fill();
      ctx.beginPath();
      abierto = false;
      for (let j = 0; j < n; j += 1) {
        const i = inicio + j;
        const v = serie[i];
        if (!v || !Number.isFinite(v.cierre)) continue;
        const px = xEn(c, i);
        const py = yEn(c, v.cierre);
        if (!abierto) { ctx.moveTo(px, py); abierto = true; } else ctx.lineTo(px, py);
      }
    }
    ctx.strokeStyle = color('--acento', '#22d3ee');
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  } else {
    for (let j = 0; j < n; j += 1) {
      const i = inicio + j;
      const v = serie[i];
      if (!v) continue;
      const alcista = v.cierre >= v.abrir;
      const px = xEn(c, i);
      const yA = yEn(c, v.abrir);
      const yC = yEn(c, v.cierre);
      const yH = yEn(c, v.alto);
      const yL = yEn(c, v.bajo);
      ctx.strokeStyle = alcista ? sube : baja;
      ctx.fillStyle = alcista ? sube : baja;
      ctx.lineWidth = 1;
      if (tipo === 'barras') {
        ctx.beginPath();
        ctx.moveTo(px, yH);
        ctx.lineTo(px, yL);
        ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px - cuerpo * 0.45, yA); ctx.lineTo(px, yA); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px, yC); ctx.lineTo(px + cuerpo * 0.45, yC); ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(px, yH);
        ctx.lineTo(px, yL);
        ctx.stroke();
        const arriba = Math.min(yA, yC);
        const altura = Math.max(1, Math.abs(yC - yA));
        ctx.fillRect(px - cuerpo / 2, arriba, cuerpo, altura);
      }
    }
  }

  // soporte y resistencia de la ventana visible
  const { soporte, resistencia } = PD.soporteResistencia(estado.velas, 50);
  const niveles = [
    { valor: soporte, color: '#3b82f6', nombre: 'soporte' },
    { valor: resistencia, color: '#8b5cf6', nombre: 'resistencia' }
  ];
  const ultimaSenal = estado.senalesRecientes && estado.senalesRecientes.length ? estado.senalesRecientes[0] : null;
  if (ultimaSenal && ultimaSenal.indice >= inicio && ultimaSenal.indice < vista.fin) {
    niveles.push({ valor: ultimaSenal.tp, color: sube, nombre: 'TP' });
    niveles.push({ valor: ultimaSenal.sl, color: baja, nombre: 'SL' });
  }
  for (const nivel of niveles) {
    if (!Number.isFinite(nivel.valor)) continue;
    const py = yEn(c, nivel.valor);
    if (py < layout.arr - 2 || py > layout.arr + c.altoUtil + 2) continue;
    ctx.save();
    ctx.strokeStyle = nivel.color;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 4]);
    ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.moveTo(layout.izq, py); ctx.lineTo(ancho - layout.der, py); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = nivel.color;
    ctx.font = '9px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(nivel.nombre.toUpperCase(), ancho - layout.der - 3, py - 2);
  }

  // dibujos del usuario
  dibujarDibujos(ctx, c, sube, baja);
  dibujarPendiente(ctx, c);
  dibujarMedicion(ctx, c, sube, baja);

  // último precio
  const precio = Number.isFinite(estado.precioEnVivo) ? estado.precioEnVivo : serie[serie.length - 1].cierre;
  const py = yEn(c, precio);
  if (py >= layout.arr && py <= layout.arr + c.altoUtil) {
    ctx.save();
    ctx.strokeStyle = tinta;
    ctx.globalAlpha = 0.45;
    ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(layout.izq, py); ctx.lineTo(ancho - layout.der, py); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = color('--acento', '#22d3ee');
    ctx.fillRect(ancho - layout.der + 1, py - 8, layout.der - 2, 16);
    ctx.fillStyle = panel;
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(PD.Formato.precio(precio), ancho - layout.der + 5, py);
  }

  // cruz y etiquetas de los ejes
  if (estado.raton && estado.raton.dentro) {
    const indice = Math.max(inicio, Math.min(vista.fin - 1, Math.round(estado.raton.i)));
    const px = xEn(c, indice);
    ctx.save();
    ctx.strokeStyle = tinta;
    ctx.globalAlpha = 0.45;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(px, layout.arr); ctx.lineTo(px, layout.arr + c.altoUtil); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(layout.izq, estado.raton.y); ctx.lineTo(ancho - layout.der, estado.raton.y); ctx.stroke();
    ctx.restore();

    const precioCruz = precioEnY(c, estado.raton.y);
    if (Number.isFinite(precioCruz)) {
      ctx.fillStyle = color('--panel-2', '#111c30');
      ctx.fillRect(ancho - layout.der + 1, estado.raton.y - 8, layout.der - 2, 16);
      ctx.fillStyle = texto;
      ctx.font = '10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(PD.Formato.precio(precioCruz), ancho - layout.der + 5, estado.raton.y);
    }
    const etiquetaHora = horaEje(serie[indice].hora, estado.marco, conFecha);
    ctx.font = '10px ui-monospace, monospace';
    const anchoEtiqueta = conFecha ? 76 : 54;
    ctx.fillStyle = color('--panel-2', '#111c30');
    ctx.fillRect(Math.max(layout.izq, Math.min(ancho - layout.der - anchoEtiqueta, px - anchoEtiqueta / 2)),
      layout.arr + c.altoUtil + 2, anchoEtiqueta, 15);
    ctx.fillStyle = texto;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(etiquetaHora, Math.max(layout.izq + anchoEtiqueta / 2, Math.min(ancho - layout.der - anchoEtiqueta / 2, px)),
      layout.arr + c.altoUtil + 4);
  }
}

/* ------------------------------------------------------------ dibujos */

function pintaEtiqueta(ctx, texto, x, y, fondo, tinta) {
  ctx.font = '9px system-ui, sans-serif';
  const ancho = Math.max(28, texto.length * 5.3 + 8);
  ctx.fillStyle = fondo;
  ctx.fillRect(x, y - 7, ancho, 14);
  ctx.fillStyle = tinta;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(texto, x + 4, y);
}

function dibujarDibujos(ctx, c) {
  const dibujos = dibujosDe(estado, estado.simbolo);
  if (!dibujos.length) return;
  const layout = c.layout;
  const panel = color('--panel', '#0d1524');
  for (const d of dibujos) {
    const seleccionado = estado.grafico.seleccion === d.id;
    const trazo = seleccionado ? GD.COLOR_SELECCION : d.color;
    const i1 = GD.Dibujos.tiempoAIndice(estado.velas, d.t1);
    const i2 = GD.Dibujos.tiempoAIndice(estado.velas, d.t2);
    const x1 = xEn(c, i1);
    const x2 = xEn(c, i2);
    const y1 = yEn(c, d.p1);
    const y2 = yEn(c, d.p2);
    ctx.save();
    ctx.strokeStyle = trazo;
    ctx.fillStyle = trazo;
    ctx.lineWidth = seleccionado ? 2 : 1.4;
    if (d.tipo === 'horizontal') {
      const py = y1;
      if (py >= layout.arr && py <= layout.arr + c.altoUtil) {
        ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo(layout.izq, py); ctx.lineTo(c.ancho - layout.der, py); ctx.stroke();
        ctx.setLineDash([]);
        pintaEtiqueta(ctx, PD.Formato.precio(d.p1), layout.izq + 2, py - 8, panel, trazo);
      }
    } else if (d.tipo === 'tendencia') {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      if (seleccionado) {
        ctx.beginPath(); ctx.arc(x1, y1, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x2, y2, 3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (d.tipo === 'rectangulo') {
      const x = Math.min(x1, x2);
      const y = Math.min(y1, y2);
      const anchoRect = Math.abs(x2 - x1);
      const altoRect = Math.abs(y2 - y1);
      ctx.globalAlpha = 0.10;
      ctx.fillRect(x, y, anchoRect, altoRect);
      ctx.globalAlpha = 1;
      ctx.strokeRect(x, y, anchoRect, altoRect);
    } else if (d.tipo === 'fib') {
      const desdeX = Math.min(x1, x2);
      const hastaX = Math.max(x1, x2);
      const niveles = GD.Dibujos.fib(d.p1, d.p2);
      const tonos = ['#94a3b8', '#22d3ee', '#a78bfa', '#e3b95a', '#f59e0b', '#f43f5e', '#94a3b8'];
      niveles.forEach((nivel, k) => {
        const py = yEn(c, nivel.precio);
        if (py < layout.arr - 2 || py > layout.arr + c.altoUtil + 2) return;
        ctx.strokeStyle = tonos[k % tonos.length];
        ctx.globalAlpha = nivel.nivel === 0 || nivel.nivel === 1 ? 0.9 : 0.65;
        ctx.setLineDash(nivel.nivel === 0 || nivel.nivel === 1 ? [] : [4, 4]);
        ctx.beginPath(); ctx.moveTo(desdeX, py); ctx.lineTo(hastaX, py); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        pintaEtiqueta(ctx, (nivel.nivel * 100).toFixed(1) + ' %  ' + PD.Formato.precio(nivel.precio),
          Math.min(c.ancho - layout.der + 1, hastaX + 4), py, panel, tonos[k % tonos.length]);
      });
    }
    ctx.restore();
  }
}

function dibujarPendiente(ctx, c) {
  const pendiente = estado.grafico.pendiente;
  const hasta = estado.grafico.pendienteHasta;
  if (!pendiente || !hasta) return;
  const herramienta = estado.grafico.herramienta;
  const x1 = xEn(c, GD.Dibujos.tiempoAIndice(estado.velas, pendiente.t));
  const y1 = yEn(c, pendiente.p);
  const x2 = xEn(c, GD.Dibujos.tiempoAIndice(estado.velas, hasta.t));
  const y2 = yEn(c, hasta.p);
  ctx.save();
  ctx.strokeStyle = GD.COLOR_SELECCION;
  ctx.fillStyle = GD.COLOR_SELECCION;
  ctx.globalAlpha = 0.7;
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.3;
  if (herramienta === 'tendencia') {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  } else if (herramienta === 'rectangulo') {
    ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    ctx.globalAlpha = 0.08;
    ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  } else if (herramienta === 'fib') {
    for (const nivel of GD.Dibujos.fib(pendiente.p, hasta.p)) {
      const py = yEn(c, nivel.precio);
      ctx.beginPath(); ctx.moveTo(Math.min(x1, x2), py); ctx.lineTo(Math.max(x1, x2), py); ctx.stroke();
    }
  } else if (herramienta === 'horizontal') {
    ctx.beginPath(); ctx.moveTo(c.layout.izq, y1); ctx.lineTo(c.ancho - c.layout.der, y1); ctx.stroke();
  }
  ctx.restore();
}

function dibujarMedicion(ctx, c, sube, baja) {
  const m = estado.grafico.medicion;
  if (!m || !m.desde || !m.hasta) return;
  const x1 = xEn(c, m.desde.i);
  const y1 = yEn(c, m.desde.p);
  const x2 = xEn(c, m.hasta.i);
  const y2 = yEn(c, m.hasta.p);
  const alza = m.hasta.p >= m.desde.p;
  const tono = alza ? sube : baja;
  ctx.save();
  ctx.fillStyle = tono;
  ctx.globalAlpha = 0.10;
  ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = tono;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  ctx.setLineDash([]);
  const cambio = m.desde.p ? ((m.hasta.p - m.desde.p) / m.desde.p) * 100 : 0;
  const barras = Math.round(m.hasta.i - m.desde.i);
  const tiempo = duracion(m.hasta.t - m.desde.t);
  const texto = PD.Formato.porcentaje(cambio) + ' · ' + Math.abs(barras) + ' velas · ' + tiempo;
  const cx = Math.min(c.ancho - c.layout.der - 150, Math.max(c.layout.izq + 4, Math.min(x1, x2)));
  const cy = Math.max(c.layout.arr + 14, Math.min(c.layout.arr + c.altoUtil - 8, (y1 + y2) / 2));
  ctx.font = '10px ui-monospace, monospace';
  const anchoTexto = texto.length * 5.8 + 12;
  ctx.fillStyle = color('--panel', '#0d1524');
  ctx.fillRect(cx, cy - 9, anchoTexto, 18);
  ctx.strokeStyle = tono;
  ctx.strokeRect(cx, cy - 9, anchoTexto, 18);
  ctx.fillStyle = tono;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(texto, cx + 6, cy);
  ctx.restore();
}

/* ------------------------------------------------------------ oscilador */

function dibujarOscilador() {
  const preparado = prepararLienzo(nodo('oscilador'));
  if (!preparado) return;
  const { ctx, ancho, alto } = preparado;
  const tinta = color('--tenue', '#8fa3c0');
  const rejilla = color('--rejilla', 'rgba(143,163,192,0.12)');
  const sube = color('--sube', '#10b981');
  const baja = color('--baja', '#f43f5e');
  const c = contextoVista(ancho, alto);
  if (!c.vista.n) return;
  const layout = AREA_OSCILADOR;
  const vista = c.vista;
  const n = vista.n;
  const inicio = vista.inicio;
  const anchoUtil = ancho - layout.izq - layout.der;
  const altoUtil = alto - layout.arr - layout.aba;
  if (anchoUtil <= 0 || altoUtil <= 0) return;
  const x = (i) => GD.Geom.xDeIndice(i - inicio, layout.izq, anchoUtil, n);
  const tipo = estado.grafico.oscilador;
  const s = estado.series || {};
  const acento = color('--acento', '#22d3ee');
  const oro = color('--oro', '#e3b95a');

  const marco = (minimo, maximo, etiquetas) => {
    ctx.font = '9px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const etiqueta of etiquetas) {
      const py = layout.arr + ((maximo - etiqueta) / ((maximo - minimo) || 1)) * altoUtil;
      ctx.strokeStyle = rejilla;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(layout.izq, py); ctx.lineTo(ancho - layout.der, py); ctx.stroke();
      ctx.fillStyle = tinta;
      ctx.fillText(PD.Formato.numero(etiqueta, 0), ancho - layout.der + 5, py);
    }
  };

  if (tipo === 'volumen') {
    let maximo = 0;
    for (let j = 0; j < n; j += 1) {
      const i = inicio + j;
      const v = estado.velas[i] ? estado.velas[i].volumen : 0;
      if (Number.isFinite(v) && v > maximo) maximo = v;
    }
    const media = s.volumenMedia || [];
    for (let j = 0; j < n; j += 1) {
      const v = media[inicio + j];
      if (Number.isFinite(v) && v > maximo) maximo = v;
    }
    maximo = maximo || 1;
    const base = layout.arr + altoUtil;
    const paso = anchoUtil / n;
    for (let j = 0; j < n; j += 1) {
      const i = inicio + j;
      const v = estado.velas[i];
      if (!v) continue;
      const altura = Math.max(0, (v.volumen / maximo) * altoUtil);
      ctx.fillStyle = v.cierre >= v.abrir ? sube : baja;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(x(i) - Math.max(1, paso * 0.32), base - altura, Math.max(1, paso * 0.64), altura);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = oro;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    let activo = false;
    for (let j = 0; j < n; j += 1) {
      const i = inicio + j;
      const v = media[i];
      if (!Number.isFinite(v)) { activo = false; continue; }
      const py = base - (v / maximo) * altoUtil;
      if (!activo) { ctx.moveTo(x(i), py); activo = true; } else ctx.lineTo(x(i), py);
    }
    ctx.stroke();
    ctx.fillStyle = tinta;
    ctx.font = '9px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(PD.Formato.numero(maximo, 0), ancho - layout.der + 5, layout.arr);
  } else if (tipo === 'rsi') {
    const datos = s.rsi || [];
    marco(0, 100, [0, 30, 50, 70, 100]);
    ctx.save();
    ctx.fillStyle = baja; ctx.globalAlpha = 0.05;
    ctx.fillRect(layout.izq, layout.arr + ((100 - 70) / 100) * altoUtil, anchoUtil, (30 / 100) * altoUtil);
    ctx.restore();
    ctx.strokeStyle = acento;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    let activo = false;
    for (let j = 0; j < n; j += 1) {
      const i = inicio + j;
      const v = datos[i];
      if (!Number.isFinite(v)) { activo = false; continue; }
      const py = layout.arr + ((100 - v) / 100) * altoUtil;
      if (!activo) { ctx.moveTo(x(i), py); activo = true; } else ctx.lineTo(x(i), py);
    }
    ctx.stroke();
    const ultimo = datos[estado.velas.length - 1];
    if (Number.isFinite(ultimo)) {
      ctx.fillStyle = acento;
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(ultimo.toFixed(1), layout.izq + 4, layout.arr + 2);
    }
  } else if (tipo === 'macd') {
    const m = s.macd || { linea: [], senal: [], histograma: [] };
    let minimo = 0;
    let maximo = 0;
    for (let j = 0; j < n; j += 1) {
      const i = inicio + j;
      for (const serie of [m.linea, m.senal, m.histograma]) {
        const v = serie[i];
        if (!Number.isFinite(v)) continue;
        if (v < minimo) minimo = v;
        if (v > maximo) maximo = v;
      }
    }
    if (minimo === maximo) { minimo -= 1; maximo += 1; }
    const margen = (maximo - minimo) * 0.08 || 1;
    minimo -= margen;
    maximo += margen;
    const y = (v) => layout.arr + ((maximo - v) / (maximo - minimo)) * altoUtil;
    ctx.strokeStyle = rejilla;
    ctx.beginPath(); ctx.moveTo(layout.izq, y(0)); ctx.lineTo(ancho - layout.der, y(0)); ctx.stroke();
    const cero = y(0);
    const paso = anchoUtil / n;
    for (let j = 0; j < n; j += 1) {
      const i = inicio + j;
      const v = m.histograma[i];
      if (!Number.isFinite(v)) continue;
      ctx.fillStyle = v >= 0 ? sube : baja;
      ctx.globalAlpha = 0.55;
      const py = y(v);
      ctx.fillRect(x(i) - Math.max(1, paso * 0.32), Math.min(py, cero), Math.max(1, paso * 0.64), Math.abs(cero - py));
      ctx.globalAlpha = 1;
    }
    const lineas = [{ datos: m.linea, color: acento }, { datos: m.senal, color: oro }];
    for (const linea of lineas) {
      ctx.strokeStyle = linea.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let activo = false;
      for (let j = 0; j < n; j += 1) {
        const i = inicio + j;
        const v = linea.datos[i];
        if (!Number.isFinite(v)) { activo = false; continue; }
        if (!activo) { ctx.moveTo(x(i), y(v)); activo = true; } else ctx.lineTo(x(i), y(v));
      }
      ctx.stroke();
    }
    const ultimo = m.linea[estado.velas.length - 1];
    if (Number.isFinite(ultimo)) {
      ctx.fillStyle = acento;
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(ultimo.toFixed(2), layout.izq + 4, layout.arr + 2);
    }
  } else if (tipo === 'estocastico') {
    const est = s.estocastico || { k: [], d: [] };
    marco(0, 100, [20, 50, 80]);
    for (const linea of [{ datos: est.k, color: acento }, { datos: est.d, color: oro }]) {
      ctx.strokeStyle = linea.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let activo = false;
      for (let j = 0; j < n; j += 1) {
        const i = inicio + j;
        const v = linea.datos[i];
        if (!Number.isFinite(v)) { activo = false; continue; }
        const py = layout.arr + ((100 - v) / 100) * altoUtil;
        if (!activo) { ctx.moveTo(x(i), py); activo = true; } else ctx.lineTo(x(i), py);
      }
      ctx.stroke();
    }
    const ultimo = est.k[estado.velas.length - 1];
    if (Number.isFinite(ultimo)) {
      ctx.fillStyle = acento;
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(ultimo.toFixed(1), layout.izq + 4, layout.arr + 2);
    }
  } else {
    const datos = s.atr || [];
    let maximo = 0;
    for (let j = 0; j < n; j += 1) {
      const v = datos[inicio + j];
      if (Number.isFinite(v) && v > maximo) maximo = v;
    }
    maximo = maximo || 1;
    const y = (v) => layout.arr + ((maximo - v) / maximo) * altoUtil;
    ctx.strokeStyle = rejilla;
    ctx.beginPath(); ctx.moveTo(layout.izq, layout.arr + altoUtil); ctx.lineTo(ancho - layout.der, layout.arr + altoUtil); ctx.stroke();
    ctx.strokeStyle = color('--aviso', '#f59e0b');
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    let activo = false;
    for (let j = 0; j < n; j += 1) {
      const i = inicio + j;
      const v = datos[i];
      if (!Number.isFinite(v)) { activo = false; continue; }
      if (!activo) { ctx.moveTo(x(i), y(v)); activo = true; } else ctx.lineTo(x(i), y(v));
    }
    ctx.stroke();
    const ultimo = datos[estado.velas.length - 1];
    if (Number.isFinite(ultimo)) {
      ctx.fillStyle = color('--aviso', '#f59e0b');
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(PD.Formato.precio(ultimo), layout.izq + 4, layout.arr + 2);
    }
  }

  if (estado.raton && estado.raton.dentro) {
    const indice = Math.max(inicio, Math.min(vista.fin - 1, Math.round(estado.raton.i)));
    const px = x(indice);
    ctx.save();
    ctx.strokeStyle = tinta;
    ctx.globalAlpha = 0.4;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(px, layout.arr); ctx.lineTo(px, layout.arr + altoUtil); ctx.stroke();
    ctx.restore();
  }
}

/* ------------------------------------------------------------ leyenda, globo y reloj */

function actualizarLeyenda(indice) {
  const total = estado.velas.length;
  if (!total) {
    escribir('leyenda-grafico', Vistas.leyenda(estado));
    return;
  }
  let i = Number.isFinite(indice) ? Math.round(indice) : total - 1;
  i = Math.max(0, Math.min(total - 1, i));
  estado.leyendaIndice = i;
  escribir('leyenda-grafico', Vistas.leyenda(estado));
}

function actualizarGlobo(punto, indice) {
  const globo = nodo('globo');
  if (!globo) return;
  const v = estado.velas[indice];
  if (!v) { globo.hidden = true; return; }
  globo.hidden = false;
  const ancho = (nodo('velas') && nodo('velas').clientWidth) || 900;
  const alto = (nodo('velas') && nodo('velas').clientHeight) || 400;
  globo.style.left = Math.min(ancho - 200, Math.max(0, punto.x)) + 'px';
  globo.style.top = Math.min(alto - 130, Math.max(0, punto.y)) + 'px';
  globo.innerHTML = '<div class="globo-hora">' + escapar(PD.Formato.fechaLarga(v.hora)) + '</div>' +
    '<div class="globo-fila"><span class="globo-clave">Apertura</span><span>' + PD.Formato.precio(v.abrir) + '</span></div>' +
    '<div class="globo-fila"><span class="globo-clave">Máximo</span><span style="color:var(--sube)">' + PD.Formato.precio(v.alto) + '</span></div>' +
    '<div class="globo-fila"><span class="globo-clave">Mínimo</span><span style="color:var(--baja)">' + PD.Formato.precio(v.bajo) + '</span></div>' +
    '<div class="globo-fila"><span class="globo-clave">Cierre</span><span>' + PD.Formato.precio(v.cierre) + '</span></div>' +
    '<div class="globo-fila"><span class="globo-clave">Volumen</span><span>' + PD.Formato.numero(v.volumen, 0) + '</span></div>';
}

function ocultarGlobo() {
  const globo = nodo('globo');
  if (globo) globo.hidden = true;
}

function actualizarReloj() {
  const el = nodo('cierre-vela');
  if (!el) return;
  const def = PD.MARCOS.find((m) => m.id === estado.marco);
  if (def && def.segundos >= 604800) {
    el.textContent = 'Vela ' + estado.marco + ' · en curso';
    return;
  }
  const segundos = GD.segundosParaCierreActual(estado.marco, Date.now());
  if (!Number.isFinite(segundos)) { el.textContent = '—'; return; }
  el.textContent = 'Vela ' + estado.marco + ' · cierra en ' + GD.formatearCuenta(segundos);
}

function programarReloj() {
  if (typeof setInterval !== 'function') return;
  setInterval(() => {
    if (typeof document !== 'undefined' && document.hidden) return;
    actualizarReloj();
  }, 1000);
}

/* ------------------------------------------------------------ dibujo general */

function dibujarTodo() {
  dibujarVelas();
  dibujarOscilador();
  dibujarEquidad();
  actualizarLeyenda(estado.leyendaIndice);
  actualizarReloj();
}

/* ------------------------------------------------------------ puntero */

let arrastre = null;
let guardadoProgramado = null;

function programarGuardado() {
  if (guardadoProgramado || typeof setTimeout !== 'function') return;
  guardadoProgramado = setTimeout(() => {
    guardadoProgramado = null;
    guardarEstado();
  }, 450);
}

function puntoDeEvento(evento) {
  const canvas = nodo('velas');
  if (!canvas || typeof canvas.getBoundingClientRect !== 'function') return null;
  const caja = canvas.getBoundingClientRect();
  if (!caja.width || !caja.height) return null;
  const x = Number(evento.clientX) - caja.left;
  const y = Number(evento.clientY) - caja.top;
  if (x < 0 || y < 0 || x > caja.width || y > caja.height) return null;
  const c = contextoVista(caja.width, caja.height);
  if (!c.vista.n) return null;
  const i = c.vista.inicio + GD.Geom.indiceDeX(x, c.layout.izq, c.anchoUtil, c.vista.n);
  const p = precioEnY(c, Math.max(c.layout.arr, Math.min(c.layout.arr + c.altoUtil, y)));
  const t = GD.Dibujos.indiceATiempo(estado.velas, i);
  return { x, y, i, p, t };
}

function fijarHerramienta(valor) {
  if (!GD.HERRAMIENTAS.some((h) => h.id === valor)) return;
  estado.grafico.herramienta = valor;
  estado.grafico.pendiente = null;
  estado.grafico.pendienteHasta = null;
  estado.grafico.seleccion = null;
  escribir('barra-grafico', Vistas.barraGrafico(estado));
  actualizarCursor();
  dibujarTodo();
}

function actualizarCursor() {
  const canvas = nodo('velas');
  if (!canvas || !canvas.style) return;
  const herramienta = estado.grafico.herramienta || 'ninguna';
  canvas.style.cursor = herramienta === 'ninguna' ? 'crosshair'
    : herramienta === 'borrar' ? 'not-allowed'
      : herramienta === 'medir' ? 'cell' : 'crosshair';
}

function actualizarFiltroBotones() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  const activo = estado.grafico.filtroCinta || 'todos';
  const botones = document.querySelectorAll('[data-filtro]');
  if (!botones || typeof botones.forEach !== 'function') return;
  botones.forEach((boton) => {
    if (boton && typeof boton.setAttribute === 'function') {
      boton.setAttribute('aria-pressed', String(boton.getAttribute('data-filtro') === activo));
    }
  });
}

function insertarDibujo(tipo, a, b) {
  if (!a || !b) return null;
  const dibujo = GD.Dibujos.crear(tipo, { t: a.t, p: a.p }, { t: b.t, p: b.p }, { ahora: Date.now() });
  if (!dibujo) return null;
  const lista = dibujosDe(estado, estado.simbolo).slice();
  lista.push(dibujo);
  estado.grafico.dibujos[estado.simbolo] = GD.Dibujos.sanitizar(lista);
  estado.grafico.seleccion = dibujo.id;
  estado.grafico.pendiente = null;
  estado.grafico.pendienteHasta = null;
  estado.grafico.herramienta = 'ninguna';
  guardarEstado();
  pintar();
  return dibujo;
}

function borrarSeleccion() {
  const id = estado.grafico.seleccion;
  if (!id) return false;
  const lista = dibujosDe(estado, estado.simbolo).filter((d) => d.id !== id);
  estado.grafico.dibujos[estado.simbolo] = lista;
  estado.grafico.seleccion = null;
  guardarEstado();
  pintar();
  return true;
}

function borrarDibujosSimbolo() {
  estado.grafico.dibujos[estado.simbolo] = [];
  estado.grafico.seleccion = null;
  estado.grafico.pendiente = null;
  estado.grafico.pendienteHasta = null;
  guardarEstado();
  pintar();
}

function dibujoEnPunto(punto) {
  if (!punto) return null;
  const dibujos = dibujosDe(estado, estado.simbolo);
  const c = contextoVista(900, 400);
  const rango = (c.maximo - c.minimo) || 1;
  for (let k = dibujos.length - 1; k >= 0; k -= 1) {
    const d = dibujos[k];
    if (GD.Dibujos.impacto(d, { i: punto.i, p: punto.p }, estado.velas, { rango })) return d;
  }
  return null;
}

function alBajarPuntero(evento) {
  if (evento && evento.button !== undefined && evento.button !== 0) return;
  const punto = puntoDeEvento(evento);
  if (!punto) return;
  if (evento.preventDefault) evento.preventDefault();
  const canvas = nodo('velas');
  if (canvas && typeof canvas.setPointerCapture === 'function' && evento.pointerId !== undefined) {
    try { canvas.setPointerCapture(evento.pointerId); } catch (e) { /* sin captura */ }
  }
  const herramienta = estado.grafico.herramienta || 'ninguna';
  if (herramienta === 'ninguna') {
    arrastre = { tipo: 'pan', x: punto.x, atras: estado.grafico.desplazamiento, movido: false };
    return;
  }
  if (herramienta === 'medir') {
    arrastre = { tipo: 'medicion' };
    estado.grafico.medicion = {
      desde: { i: punto.i, t: punto.t, p: punto.p },
      hasta: { i: punto.i, t: punto.t, p: punto.p }
    };
    dibujarTodo();
    return;
  }
  if (herramienta === 'borrar') {
    const dibujo = dibujoEnPunto(punto);
    if (dibujo) {
      estado.grafico.dibujos[estado.simbolo] = dibujosDe(estado, estado.simbolo).filter((d) => d.id !== dibujo.id);
      estado.grafico.seleccion = null;
      guardarEstado();
      pintar();
    }
    return;
  }
  if (herramienta === 'horizontal') {
    insertarDibujo('horizontal', punto, punto);
    return;
  }
  const pendiente = estado.grafico.pendiente;
  if (!pendiente) {
    estado.grafico.pendiente = { t: punto.t, p: punto.p };
    estado.grafico.pendienteHasta = { t: punto.t, p: punto.p };
    dibujarTodo();
    return;
  }
  insertarDibujo(herramienta, pendiente, punto);
}

function alMoverPuntero(evento) {
  const punto = puntoDeEvento(evento);
  if (!punto) { alSalirPuntero(); return; }
  estado.raton = { x: punto.x, y: punto.y, i: punto.i, dentro: true };
  const canvas = nodo('velas');
  if (arrastre && arrastre.tipo === 'pan' && canvas) {
    const caja = canvas.getBoundingClientRect();
    const c = contextoVista(caja.width, caja.height);
    const paso = c.anchoUtil / (c.vista.n || 1);
    const delta = (punto.x - arrastre.x) / (paso || 1);
    if (Math.abs(punto.x - arrastre.x) > 2) arrastre.movido = true;
    const nueva = GD.Geom.moverVentana(estado.velas.length, c.vista.n, arrastre.atras, delta);
    estado.grafico.visibles = nueva.visibles;
    estado.grafico.desplazamiento = nueva.desplazamiento;
  } else if (arrastre && arrastre.tipo === 'medicion' && estado.grafico.medicion) {
    estado.grafico.medicion.hasta = { i: punto.i, t: punto.t, p: punto.p };
  } else if (estado.grafico.pendiente) {
    estado.grafico.pendienteHasta = { t: punto.t, p: punto.p };
  }
  const indice = Math.max(0, Math.min(estado.velas.length - 1, Math.round(punto.i)));
  actualizarGlobo(punto, indice);
  actualizarLeyenda(indice);
  dibujarVelas();
  dibujarOscilador();
}

function alSubirPuntero(evento) {
  if (!arrastre) return;
  const tipo = arrastre.tipo;
  const movido = Boolean(arrastre.movido);
  arrastre = null;
  if (tipo === 'pan') {
    if (!movido) {
      const punto = puntoDeEvento(evento);
      const dibujo = punto ? dibujoEnPunto(punto) : null;
      estado.grafico.seleccion = dibujo ? dibujo.id : null;
      escribir('barra-grafico', Vistas.barraGrafico(estado));
      dibujarTodo();
    }
    programarGuardado();
    return;
  }
  if (tipo === 'medicion') {
    dibujarTodo();
    return;
  }
}

function alSalirPuntero() {
  if (arrastre) return;
  estado.raton = null;
  ocultarGlobo();
  actualizarLeyenda(null);
  dibujarVelas();
  dibujarOscilador();
}

function alRodar(evento) {
  if (!estado.velas.length) return;
  if (evento.preventDefault) evento.preventDefault();
  const canvas = nodo('velas');
  if (!canvas || typeof canvas.getBoundingClientRect !== 'function') return;
  const caja = canvas.getBoundingClientRect();
  const c = contextoVista(caja.width, caja.height);
  if (!c.vista.n) return;
  const x = Number(evento.clientX) - caja.left;
  const y = Number(evento.clientY) - caja.top;
  const ratio = Math.max(0, Math.min(1, (x - c.layout.izq) / (c.anchoUtil || 1)));
  const indice = c.vista.inicio + ratio * c.vista.n;
  const factor = evento.deltaY > 0 ? 1.18 : 0.85;
  const nueva = GD.Geom.zoomVentana(estado.velas.length, c.vista.n, estado.grafico.desplazamiento, factor, indice, ratio);
  estado.grafico.visibles = nueva.visibles;
  estado.grafico.desplazamiento = nueva.desplazamiento;
  if (estado.raton) { estado.raton.x = x; estado.raton.y = y; estado.raton.i = indice; }
  dibujarVelas();
  dibujarOscilador();
  programarGuardado();
}

function alDobleClic(evento) {
  if (evento && evento.preventDefault) evento.preventDefault();
  estado.grafico.visibles = 120;
  estado.grafico.desplazamiento = 0;
  dibujarTodo();
  programarGuardado();
}

function fijarVista(visibles, desplazamiento) {
  estado.grafico.visibles = GD.acotar(Math.round(Number(visibles) || 120), 20, 500);
  estado.grafico.desplazamiento = Math.max(0, Math.round(Number(desplazamiento) || 0));
  dibujarTodo();
  programarGuardado();
}

/* ------------------------------------------------------------ teclado */

function alPulsarTecla(evento) {
  const objetivo = evento && evento.target;
  const etiqueta = objetivo && objetivo.tagName ? String(objetivo.tagName).toUpperCase() : '';
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(etiqueta)) return;
  if (evento.metaKey || evento.ctrlKey || evento.altKey) return;
  const tecla = String(evento.key || '').toLowerCase();
  const herramientas = { v: 'ninguna', h: 'horizontal', t: 'tendencia', r: 'rectangulo', f: 'fib', m: 'medir', e: 'borrar' };
  if (tecla in herramientas) {
    if (evento.preventDefault) evento.preventDefault();
    fijarHerramienta(herramientas[tecla]);
    return;
  }
  if (tecla === 'escape') {
    estado.grafico.pendiente = null;
    estado.grafico.pendienteHasta = null;
    estado.grafico.medicion = null;
    estado.grafico.seleccion = null;
    fijarHerramienta('ninguna');
    return;
  }
  if (tecla === 'delete' || tecla === 'backspace') {
    if (estado.grafico.seleccion) {
      if (evento.preventDefault) evento.preventDefault();
      borrarSeleccion();
    }
    return;
  }
  if (tecla === 'l' || tecla === 'log') {
    estado.grafico.log = !estado.grafico.log;
    escribir('barra-grafico', Vistas.barraGrafico(estado));
    dibujarTodo();
    programarGuardado();
    return;
  }
  if (tecla === '0') {
    if (evento.preventDefault) evento.preventDefault();
    fijarVista(120, 0);
    return;
  }
  if (tecla === '+' || tecla === '=' || tecla === '-') {
    if (evento.preventDefault) evento.preventDefault();
    const factor = tecla === '-' ? 1.18 : 0.85;
    const nueva = GD.Geom.zoomVentana(estado.velas.length, estado.grafico.visibles, estado.grafico.desplazamiento, factor, undefined, 0.5);
    fijarVista(nueva.visibles, nueva.desplazamiento);
    return;
  }
  if (tecla === 'arrowleft' || tecla === 'arrowright') {
    if (evento.preventDefault) evento.preventDefault();
    const delta = tecla === 'arrowleft' ? 5 : -5;
    const nueva = GD.Geom.moverVentana(estado.velas.length, estado.grafico.visibles, estado.grafico.desplazamiento, delta);
    fijarVista(nueva.visibles, nueva.desplazamiento);
  }
}

/* ------------------------------------------------------------ pantalla y captura */

function alternarPantalla() {
  const panel = nodo('panel-grafico');
  estado.grafico.pantallaCompleta = !estado.grafico.pantallaCompleta;
  if (panel && panel.classList) panel.classList.toggle('pantalla-completa', estado.grafico.pantallaCompleta);
  try {
    if (estado.grafico.pantallaCompleta) {
      if (panel && typeof panel.requestFullscreen === 'function') {
        const resultado = panel.requestFullscreen();
        if (resultado && typeof resultado.catch === 'function') resultado.catch(() => {});
      }
    } else if (typeof document !== 'undefined' && typeof document.exitFullscreen === 'function' && document.fullscreenElement) {
      const resultado = document.exitFullscreen();
      if (resultado && typeof resultado.catch === 'function') resultado.catch(() => {});
    }
  } catch (e) { /* el navegador puede rechazar pantalla completa */ }
  escribir('barra-grafico', Vistas.barraGrafico(estado));
  dibujarTodo();
}

function capturarGrafico() {
  const principal = nodo('velas');
  if (!principal || typeof principal.toDataURL !== 'function') return false;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return false;
  try {
    const oscilador = nodo('oscilador');
    const ancho = principal.width || principal.clientWidth || 0;
    const alto = principal.height || principal.clientHeight || 0;
    const altoOsc = oscilador && oscilador.height ? oscilador.height : 0;
    if (!ancho || !alto) return false;
    const lienzo = document.createElement('canvas');
    if (!lienzo || typeof lienzo.getContext !== 'function') return false;
    lienzo.width = ancho;
    lienzo.height = alto + altoOsc;
    const ctx = lienzo.getContext('2d');
    if (!ctx) return false;
    ctx.fillStyle = color('--panel', '#0d1524');
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(principal, 0, 0);
    if (oscilador && altoOsc) ctx.drawImage(oscilador, 0, alto);
    const enlace = document.createElement('a');
    if (!enlace) return false;
    enlace.download = GD.nombreCaptura(estado.simbolo, estado.marco, estado.grafico.tipo, Date.now());
    enlace.href = lienzo.toDataURL('image/png');
    if (typeof enlace.click === 'function') enlace.click();
    return true;
  } catch (e) {
    return false;
  }
}

/* ------------------------------------------------------------ conexión */

function conectarGrafico(canvas) {
  if (!canvas || typeof canvas.addEventListener !== 'function') return;
  canvas.addEventListener('pointerdown', alBajarPuntero);
  canvas.addEventListener('pointermove', alMoverPuntero);
  canvas.addEventListener('pointerup', alSubirPuntero);
  canvas.addEventListener('pointercancel', alSubirPuntero);
  canvas.addEventListener('pointerleave', alSalirPuntero);
  if (typeof canvas.addEventListener === 'function') {
    canvas.addEventListener('wheel', alRodar, { passive: false });
    canvas.addEventListener('dblclick', alDobleClic);
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', alPulsarTecla);
  }
}
