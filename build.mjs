// Ensambla los entregables de predictor/ a partir de las piezas de predictor/src/.
//   predictor.html  ← panel (un solo archivo, sin dependencias)
//   acceso.html     ← registro, ingreso y recuperación
//   automatico.html ← panel del motor automático (habla con predictor_automatico)
//
// Ejecutar:  node predictor/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const leer = (nombre) => readFileSync(join(aqui, 'src', nombre), 'utf8');

const plantilla = leer('plantilla.html');
const accesoPlantilla = leer('acceso-plantilla.html');
const autoPlantilla = leer('automatico-plantilla.html');
const estilos = leer('estilos.css');
const autoEstilos = leer('automatico.css');
const panel = leer('panel.js');
const grafico = leer('grafico.js');
const backtest = leer('backtest.js');
const noticias = leer('noticias.js');
const cuenta = leer('cuenta.js');
const dibujo = leer('dibujo.js');
const educacion = leer('educacion.js');
const interfaz = leer('interfaz.js');
const acceso = leer('acceso.js');
const automatico = leer('automatico.js');
const logo = leer('../logo.svg').trim();

const plantillas = [
  ['plantilla.html', plantilla],
  ['acceso-plantilla.html', accesoPlantilla],
  ['automatico-plantilla.html', autoPlantilla]
];

for (const [nombre, texto] of plantillas) {
  for (const marca of ['__ESTILOS__', '__LOGICA__']) {
    if (!texto.includes(marca)) {
      console.error('La plantilla ' + nombre + ' no contiene la marca ' + marca);
      process.exit(1);
    }
  }
}
if (!accesoPlantilla.includes('__LOGO__')) {
  console.error('acceso-plantilla.html no contiene la marca __LOGO__');
  process.exit(1);
}
// El servidor del motor inyecta el token en esta marca al servir la página.
if (!automatico.includes('__TOKEN_MOTOR__')) {
  console.error('automatico.js no contiene la marca __TOKEN_MOTOR__');
  process.exit(1);
}

const cabecera = (destino) => '/* Predictor Cripto — ' + destino + ', generado por build.mjs el ' +
  new Date().toISOString() + ' */';

const logicaPanel = [cabecera('panel'), panel.trim(), grafico.trim(), backtest.trim(), noticias.trim(), cuenta.trim(), dibujo.trim(), educacion.trim(), interfaz.trim(), ''].join('\n\n');
const logicaAcceso = [cabecera('acceso'), cuenta.trim(), acceso.trim(), ''].join('\n\n');

const panelHtml = plantilla.split('__ESTILOS__').join(estilos.trim()).split('__LOGICA__').join(logicaPanel);
const accesoHtml = accesoPlantilla
  .split('__ESTILOS__').join(estilos.trim())
  .split('__LOGO__').join(logo)
  .split('__LOGICA__').join(logicaAcceso);

// El panel automático reutiliza la hoja de estilos del producto y le suma la suya.
const logicaAuto = [cabecera('automatico'), automatico.trim(), ''].join('\n\n');
const autoHtml = autoPlantilla
  .split('__ESTILOS__')
  .join(estilos.trim() + '\n\n' + autoEstilos.trim())
  .split('__LOGICA__')
  .join(logicaAuto);

function revisar(nombre, html) {
  const problemas = [];
  if ((html.match(/<script/gi) || []).length !== 1) problemas.push('debe haber un solo <script>');
  if ((html.match(/<style/gi) || []).length !== 1) problemas.push('debe haber un solo <style>');
  if (/<script[^>]+src=/i.test(html)) problemas.push('no puede cargar scripts externos');
  if (/<link[^>]+rel=["']stylesheet/i.test(html)) problemas.push('no puede cargar hojas externas');
  if (problemas.length) {
    console.error(nombre + ' inválido: ' + problemas.join('; '));
    process.exit(2);
  }
}

revisar('predictor.html', panelHtml);
revisar('acceso.html', accesoHtml);
revisar('automatico.html', autoHtml);

const salidas = [
  ['predictor.html', panelHtml],
  ['acceso.html', accesoHtml],
  ['automatico.html', autoHtml]
];
for (const [nombre, html] of salidas) {
  writeFileSync(join(aqui, nombre), html, 'utf8');
  console.log(nombre + ': ' + (html.length / 1024).toFixed(1) + ' KB, ' + html.split('\n').length + ' líneas');
}
