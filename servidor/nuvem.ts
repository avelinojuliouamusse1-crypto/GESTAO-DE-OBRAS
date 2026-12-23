// O mesmo sistema no Cloudflare: um só servidor, com a base de dados e as fotografias dentro dele.
// Usa sempre dados inventados. Não ponha aqui dados verdadeiros da empresa.
import { DurableObject } from 'cloudflare:workers';
import { usarFuso } from '../partilhado/datas.ts';
import { eventosExemplo } from '../partilhado/exemplo.ts';
import { abrirNucleo, type Armazem, type Bd } from './nucleo.ts';
import { abrirRotas } from './rotas.ts';

usarFuso(120); // Moçambique, UTC+2 todo o ano
const PARTE = 1_500_000, PRAZOS = 3e5;

export class Sistema extends DurableObject {
  rotas!: Awaited<ReturnType<typeof abrirRotas>>;
  constructor(ctx: any, env: any) {
    super(ctx, env);
    const sql = ctx.storage.sql, todos = (c: string, a: any[]): any[] => sql.exec(c, ...a).toArray();
    const db: Bd = {
      exec: c => { sql.exec(c); }, transacao: f => { ctx.storage.transactionSync(f); },
      prepare: c => ({ get: (...a) => todos(c, a)[0], all: (...a) => todos(c, a), run: (...a) => { todos(c, a); const x = todos('SELECT changes() c, last_insert_rowid() r', [])[0]; return { changes: x.c, lastInsertRowid: x.r }; } }),
    };
    // Um registo tem limite de tamanho: os ficheiros guardam-se em partes.
    sql.exec('CREATE TABLE IF NOT EXISTS ficheiros (nome TEXT NOT NULL, parte INTEGER NOT NULL, dados BLOB NOT NULL, PRIMARY KEY (nome, parte))');
    const armazem: Armazem = {
      ler(nome) { const l = todos('SELECT dados FROM ficheiros WHERE nome = ? ORDER BY parte', [nome]).map(x => new Uint8Array(x.dados)); if (!l.length) return null; const b = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { b.set(x, i); i += x.length; } return b; },
      guardar(nome, b) { if (todos('SELECT 1 x FROM ficheiros WHERE nome = ? LIMIT 1', [nome]).length) return; ctx.storage.transactionSync(() => { for (let i = 0; i * PARTE < b.length; i++) todos('INSERT INTO ficheiros VALUES (?, ?, ?)', [nome, i, b.slice(i * PARTE, (i + 1) * PARTE)]); }); },
    };
    ctx.blockConcurrencyWhile(async () => { this.rotas = await abrirRotas({ ...abrirNucleo(db, armazem, eventosExemplo()), db }); });
  }
  async fetch(req: Request): Promise<Response> {
    const r = await this.rotas.tratar(req, { ip: req.headers.get('cf-connecting-ip') ?? '', local: false });
    if (new URL(req.url).pathname === '/api/push' && req.method === 'POST') await this.marcar();
    return r;
  }
  /** Os avisos de prazo aparecem com a hora. O relógio só anda se houver telemóveis à espera de avisos. */
  async marcar() { const g = (this as any).ctx.storage; if (this.rotas.push.algum() && await g.getAlarm() === null) await g.setAlarm(Date.now() + PRAZOS); }
  async alarm() { await this.rotas.push.avisar(); await this.marcar(); }
}

export default {
  async fetch(req: Request, env: any): Promise<Response> {
    const origem = req.headers.get('origin'), u = new URL(req.url);
    if (origem && origem !== u.origin) return Response.json({ erro: 'Origem não permitida.' }, { status: 403 });
    if (!u.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    return env.SISTEMA.get(env.SISTEMA.idFromName('mqs'), { locationHint: 'afr' }).fetch(req);
  },
};
