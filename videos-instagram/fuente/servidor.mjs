// Servidor local para previsualizar/grabar los reels de Predictor Cripto.
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
};

function servirArchivo(req, res, raiz, url, salida) {
  let camino = decodeURIComponent(url.pathname);
  if (camino === '/') camino = '/reels.html';
  let base = raiz;
  if (camino.startsWith('/videos/')) {
    base = salida;
    camino = camino.slice('/videos'.length);
  }
  const ruta = resolve(base, '.' + camino);
  if (!ruta.startsWith(base + '\\') && ruta !== base) { res.writeHead(403); res.end('Prohibido'); return; }
  if (!existsSync(ruta) || !statSync(ruta).isFile()) { res.writeHead(404); res.end('No encontrado'); return; }
  const ext = extname(ruta).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  createReadStream(ruta).pipe(res);
}

function recibirVideo(req, url, salida, res) {
  const nombre = String(url.searchParams.get('name') || '').replace(/[^a-zA-Z0-9._-]/g, '');
  if (!/^reel-\d{2}-[a-z0-9-]+\.mp4$/.test(nombre)) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Nombre de video inválido' }));
    return;
  }
  const partes = [];
  let bytes = 0;
  req.on('data', (c) => {
    bytes += c.length;
    if (bytes > 250 * 1024 * 1024) {
      req.destroy();
      if (!res.writableEnded) {
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Video demasiado grande' }));
      }
      return;
    }
    partes.push(c);
  });
  req.on('end', () => {
    try {
      mkdirSync(salida, { recursive: true });
      const ruta = join(salida, nombre);
      writeFileSync(ruta, Buffer.concat(partes));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, archivo: ruta, bytes: bytes }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  });
  req.on('error', (e) => {
    if (!res.writableEnded) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  });
}

export function crearServidor(opciones = {}) {
  const raiz = resolve(opciones.raiz || AQUI);
  const salida = resolve(opciones.salida || join(AQUI, '..'));
  const puerto = Number(opciones.puerto || 4190);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1:' + puerto);
    if (req.method === 'POST' && url.pathname === '/guardar') {
      recibirVideo(req, url, salida, res);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405); res.end('Método no permitido'); return;
    }
    servirArchivo(req, res, raiz, url, salida);
  });
  return { server, puerto, raiz, salida };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { server, puerto } = crearServidor();
  server.listen(puerto, '127.0.0.1', () => {
    console.log('Reels Predictor Cripto: http://127.0.0.1:' + puerto + '/reels.html');
  });
  process.on('SIGINT', () => server.close(() => process.exit(0)));
}
