import { randomUUID } from 'node:crypto';
import { MAX_FICHEIRO, tipoFicheiro } from '../partilhado/ficheiro.ts';
import { tipoSom } from '../partilhado/som.ts';
import { abrirAcesso, resumo, segredoFraco, telefoneLimpo } from './acesso.ts';
import { DEMO } from './demo.ts';
import type { abrirNucleo, Bd } from './nucleo.ts';
import { abrirPush } from './push.ts';

type Fluxo = ReadableStreamDefaultController<Uint8Array>;
const texto = (x: string) => new TextEncoder().encode(x);
async function corpo(req: Request, max: number): Promise<Uint8Array> {
  const p: Uint8Array[] = []; let n = 0; const l = req.body?.getReader();
  while (l) { const { done, value } = await l.read(); if (done) break; n += value.length; if (n > max) { await l.cancel(); throw new Error('grande'); } p.push(value); }
  const b = new Uint8Array(n); let i = 0; for (const x of p) { b.set(x, i); i += x.length; } return b;
}

/** Os pedidos da aplicação, iguais no computador da empresa e no Cloudflare. */
export async function abrirRotas(base: ReturnType<typeof abrirNucleo> & { db: Bd }, { real = false, endereco = () => null as string | null } = {}) {
  const acesso = abrirAcesso(base.db, base.estado);
  if (!real) { const tem = new Set(acesso.lista().filter(x => x.acesso).map(x => x.pessoa)); for (const d of DEMO) if (!tem.has(d.pessoa) && base.estado.pessoas[d.pessoa]) await acesso.guardar(d.pessoa, d.telefone, d.segredo); }
  const push = abrirPush(base), BOLACHA = real ? 'mqs_sessao' : 'mqs_exemplo';
  /** Aplicações abertas neste momento. Recebem um toque sem conteúdo e vão buscar o que lhes pertence. */
  const abertas = new Map<Fluxo, string>();
  const escrever = (x: string) => { for (const c of abertas.keys()) try { c.enqueue(texto(x)); } catch { abertas.delete(c); } };
  const tocar = () => escrever('data: novo\n\n');
  let vivo: ReturnType<typeof setInterval> | undefined;
  /** Só há relógio a trabalhar enquanto alguém tiver a aplicação aberta. */
  const vigiar = () => { if (abertas.size && !vivo) vivo = setInterval(() => { escrever(': vivo\n\n'); vigiar(); }, 25000); else if (!abertas.size && vivo) { clearInterval(vivo); vivo = undefined; } };
  /** Limite por aparelho, além do limite por pessoa. */
  const tentativas = new Map<string, { n: number; ate: number }>();
  function excedeu(ip: string) {
    const agora = Date.now(); for (const [k, x] of tentativas) if (x.ate < agora) tentativas.delete(k);
    const t = tentativas.get(ip) ?? { n: 0, ate: agora + 9e5 }; t.n++; tentativas.set(ip, t); return t.n > 40;
  }

  async function tratar(req: Request, { ip, local }: { ip: string; local: boolean }): Promise<Response> {
    const cab = new Headers({ 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' }), u = new URL(req.url);
    const responder = (c: number, h: Record<string, string>, b: Uint8Array | ReadableStream | string) => { for (const [k, x] of Object.entries(h)) cab.set(k, x); return new Response(b as BodyInit, { status: c, headers: cab }); };
    const json = (c: number, v: unknown) => responder(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }, JSON.stringify(v));
    const bolacha = (valor: string, segundos: number) => cab.set('set-cookie', `${BOLACHA}=${valor}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${segundos}${u.protocol === 'https:' ? '; Secure' : ''}`);
    try {
    const token = req.headers.get('cookie')?.split(/;\s*/).find(c => c.startsWith(BOLACHA + '='))?.slice(BOLACHA.length + 1);
    const eu = acesso.sessao(token);
    const ua = req.headers.get('user-agent') ?? '', aparelho = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Telemóvel Android' : 'Tablet Android') : /Windows/.test(ua) ? 'Computador Windows' : /Mac/.test(ua) ? 'Mac' : 'Outro aparelho';
    const ler = async () => { const v = JSON.parse(new TextDecoder().decode(await corpo(req, 1e4))); if (!v || typeof v !== 'object') throw new Error(); return v; };
    const comSessao = (x: { erro: string } | { convite: string } | { token: string; dias: number; pessoa: string }) => {
      if ('erro' in x) return json(400, x);
      if ('convite' in x) return json(200, x);
      bolacha(x.token, x.dias * 86400);
      return json(200, { eu: x.pessoa });
    };
    // Quem está no terreno não volta a escrever o código: a chave do telemóvel renova-se sempre que abre.
    if (u.pathname === '/api/sessao' && eu && base.estado.pessoas[eu].papel === 'tecnico') bolacha(token!, 365 * 86400);
    if (u.pathname === '/api/sessao') return json(200, {
      eu, exemplo: !real, endereco: endereco(), configurar: !eu && acesso.precisaConfigurar() ? (local ? 'aqui' : 'outro') : null,
      admins: !eu && local && acesso.precisaConfigurar() ? Object.values(base.estado.pessoas).filter(p => p.activa && p.papel === 'admin').map(p => ({ id: p.id, nome: p.nome })) : [],
      demo: real ? [] : DEMO.flatMap(d => { const p = base.estado.pessoas[d.pessoa]; return p?.activa ? [{ ...d, nome: p.nome, papel: p.papel, cargo: p.cargo }] : []; }),
    });
    if (req.method === 'POST' && ['/api/entrar', '/api/convite', '/api/convite/ver', '/api/segredo', '/api/configurar'].includes(u.pathname)) {
      if (excedeu(ip)) return json(429, { erro: 'Muitas tentativas. Espere 15 minutos e tente outra vez.' });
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
    if (u.pathname === '/api/sair' && req.method === 'POST') { if (token) push.esquecer(resumo(token)); acesso.sair(token); bolacha('', 0); return json(200, { ok: true }); }
    if (u.pathname.startsWith('/api/') && !eu) return json(401, { erro: 'Entre outra vez.' });
    if (u.pathname === '/api/acessos') return ['admin', 'direccao'].includes(base.estado.pessoas[eu!].papel) ? json(200, acesso.lista()) : json(403, { erro: 'Não permitido.' });
    if (u.pathname === '/api/convites/anular' && req.method === 'POST') { const x = acesso.anular(eu!, String((await ler()).pessoa)); return json('erro' in x ? 403 : 200, x); }
    if (u.pathname.startsWith('/api/acessos/') && req.method === 'POST') {
      const d = await ler(), p = String(d.pessoa), que = u.pathname.slice(13);
      const x = que === 'repor' ? await acesso.repor(eu!, p, d.telefone) : que === 'fechar' ? acesso.fechar(eu!, p) : que === 'desligar' ? acesso.desligar(eu!, p, d.id) : { erro: 'Não existe.' };
      return json('erro' in x ? 400 : 200, x);
    }
    if (u.pathname === '/api/convites' && req.method === 'POST') { const d = await ler(), x = acesso.convidar(eu!, String(d.pessoa), d.telefone); return json('erro' in x ? 400 : 200, x); }
    if (u.pathname === '/api/ao-vivo' && req.method === 'GET') {
      const minhas = [...abertas].filter(([, p]) => p === eu); if (minhas.length >= 12) { abertas.delete(minhas[0][0]); minhas[0][0].close(); }
      let meu: Fluxo;
      const fluxo = new ReadableStream<Uint8Array>({ start(c) { meu = c; c.enqueue(texto('retry: 4000\n\n')); abertas.set(c, eu!); vigiar(); }, cancel() { abertas.delete(meu); vigiar(); } });
      return responder(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }, fluxo);
    }
    if (u.pathname === '/api/leitura' && req.method === 'POST') { if (base.marcarLeitura(eu!, await ler())) tocar(); return json(200, { ok: true }); }
    if (u.pathname === '/api/push' && req.method === 'GET') return json(200, { chave: push.publica });
    if (u.pathname === '/api/push' && req.method === 'POST') return push.guardar(eu!, resumo(token!), (await ler()).endpoint) ? json(200, { ok: true }) : json(400, { erro: 'Este navegador não recebe avisos.' });
    if (u.pathname === '/api/push/novidades' && req.method === 'POST') return json(200, { lista: push.ver(eu!, (await ler()).endpoint) });
    if (u.pathname === '/api/eventos' && req.method === 'GET') return json(200, base.para(eu!, Number(u.searchParams.get('desde')) || 0, u.searchParams.get('ambito') ?? ''));
    if (u.pathname === '/api/eventos' && req.method === 'POST') {
      const lista = JSON.parse(new TextDecoder().decode(await corpo(req, 2e6)));
      if (!Array.isArray(lista) || lista.length > 200) return json(400, { erro: 'Lista inválida.' });
      const respostas = lista.map(e => e?.pessoa === eu ? base.receber(e) : { id: String(e?.id), ok: false, erro: 'Este registo é de outra pessoa.' });
      if (respostas.some(x => x.ok)) { tocar(); push.avisar().catch(() => {}); }
      return json(200, { base: base.base, respostas });
    }
    const foto = u.pathname.match(/^\/api\/fotos\/([0-9a-f-]{36})$/);
    if (foto && req.method === 'PUT') return base.guardarFoto(foto[1], await corpo(req, 6e6)) ? json(200, { ok: true }) : json(400, { erro: 'Fotografia inválida.' });
    if (foto) {
      const b = base.podeVerFoto(eu!, foto[1]) ? base.lerFoto(foto[1]) : null;
      if (!b) return json(404, { erro: 'Ainda não chegou.' });
      return responder(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' }, b);
    }
    const som = u.pathname.match(/^\/api\/sons\/([0-9a-f-]{36})$/);
    if (som && req.method === 'PUT') return base.guardarSom(som[1], await corpo(req, 6e6)) ? json(200, { ok: true }) : json(400, { erro: 'Gravação inválida.' });
    if (som) {
      const b = base.podeVerFoto(eu!, som[1]) ? base.lerSom(som[1]) : null;
      if (!b) return json(404, { erro: 'Ainda não chegou.' });
      return responder(200, { 'content-type': tipoSom(b)!, 'cache-control': 'no-store' }, b);
    }
    const doc = u.pathname.match(/^\/api\/ficheiros\/([0-9a-f-]{36})$/);
    if (doc && base.estado.pessoas[eu!].papel === 'tecnico') return json(403, { erro: 'Não permitido.' });
    if (doc && req.method === 'PUT') return base.guardarDoc(doc[1], await corpo(req, MAX_FICHEIRO)) ? json(200, { ok: true }) : json(400, { erro: 'Ficheiro inválido.' });
    if (doc) {
      const f = base.docDe(eu!, doc[1]), b = f && base.lerDoc(doc[1]);
      if (!b) return json(404, { erro: 'O ficheiro ainda não chegou.' });
      // Só o PDF abre no navegador. Os outros descarregam-se.
      const pdf = tipoFicheiro(b) === 'pdf';
      return responder(200, { 'content-type': pdf ? 'application/pdf' : 'application/octet-stream', 'content-disposition': `${pdf ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.nome).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))}`, 'cache-control': 'no-store' }, b);
    }
    if (u.pathname.startsWith('/api/')) return json(404, { erro: 'Não existe.' });
    return json(404, { erro: 'Não existe.' });
    } catch { return json(400, { erro: 'Pedido inválido.' }); }
  }
  return { tratar, push };
}
