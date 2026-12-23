import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { hoje } from '../partilhado/datas.ts';
import { eventosExemplo } from '../partilhado/exemplo.ts';
import { abrirAcesso, resumo, segredoFraco, telefoneLimpo } from './acesso.ts';
import { DEMO } from './demo.ts';
import { MAX_FICHEIRO, tipoFicheiro } from '../partilhado/ficheiro.ts';
import { tipoSom } from '../partilhado/som.ts';
import { abrirBase } from './base.ts';
import { abrirPush } from './push.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const rede = process.argv.includes('--rede'), real = process.argv.includes('--real');
const porta = Number(process.env.PORT) || (real ? 8751 : 8750);
const pasta = process.env.MQS_DADOS || join(raiz, 'dados', real ? 'real' : 'exemplo');
const web = join(raiz, 'dist');
const base = abrirBase(pasta, real ? [] : eventosExemplo());
const acesso = abrirAcesso(base.db, base.estado);
if (!real) { const tem = new Set(acesso.lista().filter(x => x.acesso).map(x => x.pessoa)); for (const d of DEMO) if (!tem.has(d.pessoa) && base.estado.pessoas[d.pessoa]) await acesso.guardar(d.pessoa, d.telefone, d.segredo); }
const push = abrirPush(base);
/** Aplicações abertas neste momento. Recebem um toque sem conteúdo e vão buscar o que lhes pertence. */
const abertas = new Map<ServerResponse, string>();
const tocar = () => { for (const r of abertas.keys()) r.write('data: novo\n\n'); };
setInterval(() => { for (const r of abertas.keys()) r.write(': vivo\n\n'); }, 25000).unref();
// Os avisos de prazo aparecem com a hora, sem ninguém registar nada.
setInterval(() => { push.avisar().catch(() => {}); }, 3e5).unref();
const enderecos = Object.values(networkInterfaces()).flat().filter(i => i?.family === 'IPv4' && !i.internal).map(i => `http://${i!.address}:${porta}`);
const BOLACHA = real ? 'mqs_sessao' : 'mqs_exemplo';
/** Limite por aparelho, além do limite por pessoa. */
const tentativas = new Map<string, { n: number; ate: number }>();
function excedeu(ip: string) {
  const agora = Date.now(); for (const [k, x] of tentativas) if (x.ate < agora) tentativas.delete(k);
  const t = tentativas.get(ip) ?? { n: 0, ate: agora + 9e5 }; t.n++; tentativas.set(ip, t); return t.n > 40;
}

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
    const token = q.headers.cookie?.split(/;\s*/).find(c => c.startsWith(BOLACHA + '='))?.slice(BOLACHA.length + 1);
    const eu = u.pathname.startsWith('/api/') ? acesso.sessao(token) : null;
    const ua = q.headers['user-agent'] ?? '', aparelho = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Telemóvel Android' : 'Tablet Android') : /Windows/.test(ua) ? 'Computador Windows' : /Mac/.test(ua) ? 'Mac' : 'Outro aparelho';
    const ler = async () => { const v = JSON.parse((await corpo(q, 1e4)).toString()); if (!v || typeof v !== 'object') throw new Error(); return v; };
    const comSessao = (x: { erro: string } | { convite: string } | { token: string; dias: number; pessoa: string }) => {
      if ('erro' in x) return json(400, x);
      if ('convite' in x) return json(200, x);
      r.setHeader('set-cookie', `${BOLACHA}=${x.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${x.dias * 86400}`);
      return json(200, { eu: x.pessoa });
    };
    // Quem está no terreno não volta a escrever o código: a chave do telemóvel renova-se sempre que abre.
    if (u.pathname === '/api/sessao' && eu && base.estado.pessoas[eu].papel === 'tecnico') r.setHeader('set-cookie', `${BOLACHA}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${365 * 86400}`);
    if (u.pathname === '/api/sessao') return json(200, {
      eu, exemplo: !real, endereco: rede ? enderecos[0] ?? null : null, configurar: !eu && acesso.precisaConfigurar() ? (local ? 'aqui' : 'outro') : null,
      admins: !eu && local && acesso.precisaConfigurar() ? Object.values(base.estado.pessoas).filter(p => p.activa && p.papel === 'admin').map(p => ({ id: p.id, nome: p.nome })) : [],
      demo: real ? [] : DEMO.flatMap(d => { const p = base.estado.pessoas[d.pessoa]; return p?.activa ? [{ ...d, nome: p.nome, papel: p.papel, cargo: p.cargo }] : []; }),
    });
    if (q.method === 'POST' && ['/api/entrar', '/api/convite', '/api/convite/ver', '/api/segredo', '/api/configurar'].includes(u.pathname)) {
      if (excedeu(q.socket.remoteAddress ?? '')) return json(429, { erro: 'Muitas tentativas. Espere 15 minutos e tente outra vez.' });
      const d = await ler();
      if (u.pathname === '/api/entrar') return comSessao(await acesso.entrar(d.telefone, d.segredo, aparelho));
      if (u.pathname === '/api/convite/ver') { const x = acesso.verConvite(d.codigo); return json('erro' in x ? 400 : 200, x); }
      if (u.pathname === '/api/convite') return comSessao(await acesso.aceitar(d.codigo, d.segredo, aparelho));
      if (u.pathname === '/api/segredo') return eu ? comSessao(await acesso.mudar(eu, d.actual, d.novo, aparelho)) : json(401, { erro: 'Entre outra vez.' });
      // Primeira pessoa: só no computador onde estão os dados e só enquanto não houver administração com acesso.
      if (!local || !acesso.precisaConfigurar()) return json(403, { erro: 'Faça isto no computador principal.' });
      const tel = telefoneLimpo(d.telefone), fraco = segredoFraco(d.segredo, true);
      if (!tel) return json(400, { erro: 'Escreva um número de telemóvel de Moçambique, com 9 algarismos.' });
      if (fraco) return json(400, { erro: fraco });
      const admins = Object.values(base.estado.pessoas).filter(p => p.activa && p.papel === 'admin'); let id = admins.find(p => p.id === d.pessoa)?.id;
      if (!id) {
        if (admins.length) return json(400, { erro: 'Escolha quem administra.' });
        id = randomUUID();
        const x = base.receber({ id: randomUUID(), tipo: 'pessoa.guardada', pessoa: id, hora: new Date().toISOString(), dados: { pessoa: { id, nome: String(d.nome ?? '').trim(), papel: 'admin', cargo: '', equipa: '', activa: true } } });
        if (!x.ok) return json(400, { erro: x.erro });
      }
      await acesso.guardar(id, tel, d.segredo); return comSessao(acesso.abrir(id, aparelho));
    }
    if (u.pathname === '/api/sair' && q.method === 'POST') { if (token) push.esquecer(resumo(token)); acesso.sair(token); r.setHeader('set-cookie', `${BOLACHA}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`); return json(200, { ok: true }); }
    if (u.pathname.startsWith('/api/') && !eu) return json(401, { erro: 'Entre outra vez.' });
    if (u.pathname === '/api/acessos') return ['admin', 'direccao'].includes(base.estado.pessoas[eu!].papel) ? json(200, acesso.lista()) : json(403, { erro: 'Não permitido.' });
    if (u.pathname === '/api/convites/anular' && q.method === 'POST') { const x = acesso.anular(eu!, String((await ler()).pessoa)); return json('erro' in x ? 403 : 200, x); }
    if (u.pathname.startsWith('/api/acessos/') && q.method === 'POST') {
      const d = await ler(), p = String(d.pessoa), que = u.pathname.slice(13);
      const x = que === 'repor' ? await acesso.repor(eu!, p, d.telefone) : que === 'fechar' ? acesso.fechar(eu!, p) : que === 'desligar' ? acesso.desligar(eu!, p, d.id) : { erro: 'Não existe.' };
      return json('erro' in x ? 400 : 200, x);
    }
    if (u.pathname === '/api/convites' && q.method === 'POST') { const d = await ler(), x = acesso.convidar(eu!, String(d.pessoa), d.telefone); return json('erro' in x ? 400 : 200, x); }
    if (u.pathname === '/api/ao-vivo' && q.method === 'GET') {
      const minhas = [...abertas].filter(([, p]) => p === eu); if (minhas.length >= 12) minhas[0][0].end();
      r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); r.write('retry: 4000\n\n');
      abertas.set(r, eu!); r.on('close', () => abertas.delete(r)); return;
    }
    if (u.pathname === '/api/leitura' && q.method === 'POST') { if (base.marcarLeitura(eu!, await ler())) tocar(); return json(200, { ok: true }); }
    if (u.pathname === '/api/push' && q.method === 'GET') return json(200, { chave: push.publica });
    if (u.pathname === '/api/push' && q.method === 'POST') return push.guardar(eu!, resumo(token!), (await ler()).endpoint) ? json(200, { ok: true }) : json(400, { erro: 'Este navegador não recebe avisos.' });
    if (u.pathname === '/api/push/novidades' && q.method === 'POST') return json(200, { lista: push.ver(eu!, (await ler()).endpoint) });
    if (u.pathname === '/api/eventos' && q.method === 'GET') return json(200, base.para(eu!, Number(u.searchParams.get('desde')) || 0, u.searchParams.get('ambito') ?? ''));
    if (u.pathname === '/api/eventos' && q.method === 'POST') {
      const lista = JSON.parse((await corpo(q, 2e6)).toString());
      if (!Array.isArray(lista) || lista.length > 200) return json(400, { erro: 'Lista inválida.' });
      const respostas = lista.map(e => e?.pessoa === eu ? base.receber(e) : { id: String(e?.id), ok: false, erro: 'Este registo é de outra pessoa.' });
      json(200, { base: base.base, respostas });
      if (respostas.some(x => x.ok)) { tocar(); push.avisar().catch(() => {}); }
      return;
    }
    const foto = u.pathname.match(/^\/api\/fotos\/([0-9a-f-]{36})$/);
    if (foto && q.method === 'PUT') return base.guardarFoto(foto[1], await corpo(q, 6e6)) ? json(200, { ok: true }) : json(400, { erro: 'Fotografia inválida.' });
    if (foto) {
      const b = base.podeVerFoto(eu!, foto[1]) ? base.lerFoto(foto[1]) : null;
      if (!b) return json(404, { erro: 'Ainda não chegou.' });
      r.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' }); return r.end(b);
    }
    const som = u.pathname.match(/^\/api\/sons\/([0-9a-f-]{36})$/);
    if (som && q.method === 'PUT') return base.guardarSom(som[1], await corpo(q, 6e6)) ? json(200, { ok: true }) : json(400, { erro: 'Gravação inválida.' });
    if (som) {
      const b = base.podeVerFoto(eu!, som[1]) ? base.lerSom(som[1]) : null;
      if (!b) return json(404, { erro: 'Ainda não chegou.' });
      r.writeHead(200, { 'content-type': tipoSom(b)!, 'cache-control': 'no-store' }); return r.end(b);
    }
    const doc = u.pathname.match(/^\/api\/ficheiros\/([0-9a-f-]{36})$/);
    if (doc && base.estado.pessoas[eu!].papel === 'tecnico') return json(403, { erro: 'Não permitido.' });
    if (doc && q.method === 'PUT') return base.guardarDoc(doc[1], await corpo(q, MAX_FICHEIRO)) ? json(200, { ok: true }) : json(400, { erro: 'Ficheiro inválido.' });
    if (doc) {
      const f = base.docDe(eu!, doc[1]), b = f && base.lerDoc(doc[1]);
      if (!b) return json(404, { erro: 'O ficheiro ainda não chegou.' });
      // Só o PDF abre no navegador. Os outros descarregam-se.
      const pdf = tipoFicheiro(b) === 'pdf';
      r.writeHead(200, { 'content-type': pdf ? 'application/pdf' : 'application/octet-stream', 'content-disposition': `${pdf ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.nome).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))}`, 'cache-control': 'no-store' }); return r.end(b);
    }
    if (u.pathname.startsWith('/api/')) return json(404, { erro: 'Não existe.' });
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
