import { createServer, type IncomingMessage } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { hoje } from '../partilhado/datas.ts';
import { eventosExemplo } from '../partilhado/exemplo.ts';
import { MAX_FICHEIRO } from '../partilhado/ficheiro.ts';
import { abrirBase } from './base.ts';
import { abrirRotas } from './rotas.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const rede = process.argv.includes('--rede'), real = process.argv.includes('--real');
const porta = Number(process.env.PORT) || (real ? 8751 : 8750);
const pasta = process.env.MQS_DADOS || join(raiz, 'dados', real ? 'real' : 'exemplo');
const web = join(raiz, 'dist');
const base = abrirBase(pasta, real ? [] : eventosExemplo());
const enderecos = Object.values(networkInterfaces()).flat().filter(i => i?.family === 'IPv4' && !i.internal).map(i => `http://${i!.address}:${porta}`);
const rotas = await abrirRotas(base, { real, endereco: () => rede ? enderecos[0] ?? null : null });
// Os avisos de prazo aparecem com a hora, sem ninguém registar nada.
setInterval(() => { rotas.push.avisar().catch(() => {}); }, 3e5).unref();

/** Uma cópia por dia, com as últimas 14 guardadas. */
function copiaDiaria() {
  const p = join(pasta, 'copias'), f = join(p, `mqs-${hoje()}.sqlite`);
  mkdirSync(p, { recursive: true });
  if (!existsSync(f)) base.copiar(f);
  for (const v of readdirSync(p).filter(x => /^mqs-\d{4}-\d\d-\d\d\.sqlite$/.test(x)).sort().slice(0, -14)) rmSync(join(p, v));
}
copiaDiaria(); setInterval(copiaDiaria, 36e5).unref();

const TIPOS: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.png': 'image/png', '.pdf': 'application/pdf', '.dxf': 'application/octet-stream', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

const corpo = (q: IncomingMessage, max: number) => new Promise<Buffer>((ok, falha) => {
  const p: Buffer[] = []; let n = 0;
  q.on('data', (c: Buffer) => { n += c.length; if (n > max) { falha(new Error('grande')); q.destroy(); } else p.push(c); });
  q.on('end', () => ok(Buffer.concat(p))); q.on('error', falha);
});

createServer(async (q, r) => {
  const enviar = (c: number, h: Record<string, string>, b: Buffer) => {
    const zip = b.length > 1000 && /text|json|svg/.test(h['content-type']) && String(q.headers['accept-encoding']).includes('gzip');
    r.writeHead(c, zip ? { ...h, 'content-encoding': 'gzip', vary: 'accept-encoding' } : h); r.end(zip ? gzipSync(b) : b);
  };
  const json = (c: number, v: unknown) => enviar(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }, Buffer.from(JSON.stringify(v)));
  r.setHeader('x-content-type-options', 'nosniff');
  r.setHeader('referrer-policy', 'same-origin');
  try {
    // Só responde por endereço numérico ou localhost, e só a páginas servidas por si.
    const host = q.headers.host ?? '';
    if (!/^(localhost|\d+\.\d+\.\d+\.\d+)(:\d+)?$/.test(host)) return json(403, { erro: 'Endereço não permitido.' });
    if (q.headers.origin && new URL(q.headers.origin).host !== host && !(q.headers.origin === 'http://localhost:5173')) return json(403, { erro: 'Origem não permitida.' });
    const u = new URL(q.url ?? '/', 'http://x');
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(q.socket.remoteAddress ?? '');
    if (u.pathname.startsWith('/api/')) {
      const cab = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (v !== undefined) cab.set(k, String(v));
      const com = q.method !== 'GET' && q.method !== 'HEAD', x = await rotas.tratar(new Request(`http://${host}${q.url}`, { method: q.method, headers: cab, ...(com ? { body: await corpo(q, MAX_FICHEIRO) } : {}) } as RequestInit), { ip: q.socket.remoteAddress ?? '', local });
      const h = Object.fromEntries(x.headers); if (h['content-type'] !== 'text/event-stream') return enviar(x.status, h, Buffer.from(await x.arrayBuffer()));
      r.writeHead(x.status, h); const l = x.body!.getReader(); r.on('close', () => { l.cancel().catch(() => {}); });
      for (;;) { const { done, value } = await l.read(); if (done) break; r.write(value); } return r.end();
    }
    let f = normalize(join(web, decodeURIComponent(u.pathname)));
    if (f !== web + sep && !f.startsWith(web + sep)) return json(403, { erro: 'Não permitido.' });
    if (!extname(f)) f = join(web, 'index.html');
    if (!existsSync(f)) return json(404, { erro: 'Não existe. Corra primeiro: npm run construir' });
    enviar(200, { 'content-type': TIPOS[extname(f)] ?? 'application/octet-stream', 'cache-control': u.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' }, readFileSync(f));
  } catch (e) { if (!r.headersSent) json(400, { erro: 'Pedido inválido.' }); }
}).on('error', (e: NodeJS.ErrnoException) => {
  console.error(e.code === 'EADDRINUSE' ? `\n  O sistema já está aberto neste computador: http://localhost:${porta}\n  Para o abrir de outra forma, feche primeiro a outra janela.\n` : e);
  process.exit(1);
}).listen(porta, rede ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`\n  MQS Operações (${real ? 'dados da empresa' : 'dados de exemplo'})\n\n  Neste computador:  http://localhost:${porta}`);
  if (rede) {
    for (const e of enderecos) console.log(`  Nos telemóveis:    ${e}`);
    console.log('\n  Use só uma rede Wi-Fi de confiança: sem https, os códigos passam por ela sem cifra.');
  }
  console.log('\n  Para parar: Ctrl+C\n');
});
