import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Estado, Papel } from '../partilhado/tipos.ts';

const DIA = 864e5, TENTATIVAS = 5, ESPERA = 15 * 6e4;
export const resumo = (x: string) => createHash('sha256').update(x).digest('hex');
const derivar = (segredo: string, sal: string) => new Promise<Buffer>((ok, falha) => scrypt(segredo, sal, 32, { N: 32768, r: 8, maxmem: 128 * 1024 * 1024 }, (e, k) => e ? falha(e) : ok(k)));
/** Quem vê tudo entra com palavra-passe; quem trabalha no terreno e na coordenação, com PIN. */
export const pedeSenha = (p: Papel) => p === 'admin' || p === 'direccao';
export function telefoneLimpo(x: unknown): string | null {
  const n = String(x ?? '').replace(/\D/g, '').replace(/^(00)?258(?=\d{9}$)/, '');
  return /^8\d{8}$/.test(n) ? n : null;
}
export function segredoFraco(x: unknown, senha: boolean): string | null {
  if (typeof x !== 'string' || x.length > 200) return 'Escreva o código.';
  if (senha) return x.length < 10 ? 'A palavra-passe precisa de pelo menos 10 caracteres.' : new Set(x).size < 5 ? 'Escolha uma palavra-passe menos repetida.' : null;
  if (!/^\d{6}$/.test(x)) return 'O PIN tem 6 algarismos.';
  const passos = [...x].slice(1).map((c, i) => Number(c) - Number(x[i]));
  return passos.every(p => p === passos[0]) || new Set(x).size < 3 ? 'Este PIN é fácil de adivinhar. Escolha outro.' : null;
}
type R<T> = { erro: string } | T;

export function abrirAcesso(db: DatabaseSync, estado: Estado, relogio: () => number = Date.now) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS acessos (pessoa TEXT PRIMARY KEY, telefone TEXT NOT NULL UNIQUE, sal TEXT NOT NULL, hash TEXT NOT NULL, senha INTEGER NOT NULL, falhas INTEGER NOT NULL DEFAULT 0, espera INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS convites (hash TEXT PRIMARY KEY, pessoa TEXT NOT NULL UNIQUE, telefone TEXT NOT NULL, expira INTEGER NOT NULL, por TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessoes (hash TEXT PRIMARY KEY, pessoa TEXT NOT NULL, expira INTEGER NOT NULL, uso INTEGER NOT NULL);
  `);
  const tem = (t: string, c: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as any[]).some(x => x.name === c);
  if (!tem('acessos', 'provisorio')) db.exec('ALTER TABLE acessos ADD COLUMN provisorio INTEGER NOT NULL DEFAULT 0');
  if (!tem('sessoes', 'aparelho')) db.exec("ALTER TABLE sessoes ADD COLUMN aparelho TEXT NOT NULL DEFAULT ''");
  const q = (s: string) => { const p = db.prepare(s); return { um: (...a: any[]) => p.get(...a) as any, todos: (...a: any[]) => p.all(...a) as any[], faz: (...a: any[]) => p.run(...a) }; };
  const porTel = q('SELECT * FROM acessos WHERE telefone = ?'), porPessoa = q('SELECT * FROM acessos WHERE pessoa = ?');
  const pessoaActiva = (id: string) => { const p = estado.pessoas[id]; return p?.activa ? p : null; };
  const adminComAcesso = () => q('SELECT pessoa FROM acessos WHERE senha = 1').todos().some(a => pessoaActiva(a.pessoa)?.papel === 'admin');
  const salFalso = randomBytes(16).toString('hex');

  /** Com `provisorio`, o código só serve até essa hora e apenas para a pessoa criar o seu. */
  async function guardar(pessoa: string, telefone: string, segredo: string, provisorio = 0) {
    const sal = randomBytes(16).toString('hex'), hash = (await derivar(segredo, sal)).toString('hex');
    db.exec('BEGIN');
    try {
      q('DELETE FROM acessos WHERE pessoa = ?').faz(pessoa); q('DELETE FROM sessoes WHERE pessoa = ?').faz(pessoa); q('DELETE FROM convites WHERE pessoa = ?').faz(pessoa);
      q('INSERT INTO acessos (pessoa, telefone, sal, hash, senha, provisorio) VALUES (?, ?, ?, ?, ?, ?)').faz(pessoa, telefone, sal, hash, pedeSenha(estado.pessoas[pessoa].papel) ? 1 : 0, provisorio);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  /** O telemóvel do terreno fica ligado: a sessão renova-se com o uso, até a administração a desligar. */
  const diasDe = (id: string) => { const p = estado.pessoas[id].papel; return p === 'tecnico' ? 365 : pedeSenha(p) ? 7 : 30; };
  function abrir(pessoa: string, aparelho = '') {
    const token = randomBytes(32).toString('base64url'), dias = diasDe(pessoa);
    // No terreno, cada pessoa tem um só telemóvel ligado. Entrar noutro desliga o anterior.
    if (estado.pessoas[pessoa].papel === 'tecnico') q('DELETE FROM sessoes WHERE pessoa = ?').faz(pessoa);
    q('DELETE FROM sessoes WHERE expira < ?').faz(relogio());
    q('INSERT INTO sessoes (hash, pessoa, expira, uso, aparelho) VALUES (?, ?, ?, ?, ?)').faz(resumo(token), pessoa, relogio() + dias * DIA, relogio(), aparelho);
    return { token, dias, pessoa };
  }
  const convite = (codigo: unknown) => {
    const c = typeof codigo === 'string' ? q('SELECT * FROM convites WHERE hash = ?').um(resumo(codigo)) : null;
    return c && c.expira > relogio() && pessoaActiva(c.pessoa) ? c : null;
  };
  function novoConvite(pessoa: string, tel: string, por: string) {
    const codigo = randomBytes(24).toString('base64url');
    q('DELETE FROM convites WHERE pessoa = ?').faz(pessoa);
    q('INSERT INTO convites VALUES (?, ?, ?, ?, ?)').faz(resumo(codigo), pessoa, tel, relogio() + 7 * DIA, por);
    return codigo;
  }
  const daAcesso = (id: string) => { const p = pessoaActiva(id); return !!p && pedeSenha(p.papel); };
  /** A direcção não mexe na senha da administração: seria uma forma de tomar o lugar dela. */
  const podeMexer = (por: string, pessoa: string) => daAcesso(por) && (estado.pessoas[pessoa]?.papel !== 'admin' || estado.pessoas[por].papel === 'admin');
  const MAU = 'Este convite já foi usado ou passou do prazo. Peça outro.';

  return {
    guardar, abrir,
    precisaConfigurar: () => !adminComAcesso(),
    /** Pessoa da sessão, ou null se terminou, foi desactivada ou mudou para um papel que exige palavra-passe. */
    sessao(token: string | undefined): string | null {
      if (!token) return null;
      const h = resumo(token), s = q('SELECT * FROM sessoes WHERE hash = ?').um(h), p = s && pessoaActiva(s.pessoa);
      if (!p || s.expira < relogio() || (pedeSenha(p.papel) && !porPessoa.um(p.id)?.senha)) return null;
      if (relogio() - s.uso > 36e5) q('UPDATE sessoes SET uso = ?, expira = ? WHERE hash = ?').faz(relogio(), p.papel === 'tecnico' ? relogio() + 365 * DIA : Math.min(s.expira, relogio() + diasDe(p.id) * DIA), h);
      return p.id;
    },
    sair(token: string | undefined) { if (token) q('DELETE FROM sessoes WHERE hash = ?').faz(resumo(token)); },
    async entrar(tel: unknown, segredo: unknown, aparelho = ''): Promise<R<ReturnType<typeof abrir> | { convite: string }>> {
      const errado = { erro: 'O número ou o código não está certo.' }, t = telefoneLimpo(tel);
      const s = typeof segredo === 'string' && segredo.length <= 200 ? segredo : '', a = t ? porTel.um(t) : null;
      if (a && a.espera > relogio()) return { erro: `Muitas tentativas. Espere ${Math.ceil((a.espera - relogio()) / 6e4)} minutos e tente outra vez.` };
      // Conta a tentativa antes de calcular, para que pedidos em paralelo não escapem ao limite.
      if (a) q('UPDATE acessos SET falhas = falhas + 1, espera = CASE WHEN falhas + 1 >= ? THEN ? ELSE 0 END WHERE pessoa = ?').faz(TENTATIVAS, relogio() + ESPERA, a.pessoa);
      const k = await derivar(s, a?.sal ?? salFalso);
      if (!a || !timingSafeEqual(k, Buffer.from(a.hash, 'hex'))) { if (a && a.falhas + 1 >= TENTATIVAS) q('UPDATE acessos SET falhas = 0 WHERE pessoa = ?').faz(a.pessoa); return errado; }
      q('UPDATE acessos SET falhas = 0, espera = 0 WHERE pessoa = ?').faz(a.pessoa);
      const p = pessoaActiva(a.pessoa);
      if (!p) return { erro: 'Este acesso foi fechado. Fale com a administração.' };
      if (pedeSenha(p.papel) && !a.senha) return { erro: 'As suas funções mudaram. Peça um convite novo para criar uma palavra-passe.' };
      if (a.provisorio) return a.provisorio > relogio() ? { convite: novoConvite(p.id, a.telefone, p.id) } : { erro: 'Este código já passou do prazo. Peça outro à administração.' };
      return abrir(p.id, aparelho);
    },
    convidar(por: string, pessoa: string, tel: unknown): R<{ codigo: string }> {
      const quem = pessoaActiva(por), p = pessoaActiva(pessoa), t = telefoneLimpo(tel);
      if (!quem || !pedeSenha(quem.papel)) return { erro: 'Só a direcção ou a administração dá acesso.' };
      if (!podeMexer(por, pessoa)) return { erro: 'Só a administração dá acesso à administração.' };
      if (!p) return { erro: 'Esta pessoa não está activa.' };
      if (!t) return { erro: 'Escreva um número de telemóvel de Moçambique, com 9 algarismos.' };
      const dono = porTel.um(t);
      if (dono && dono.pessoa !== pessoa) return { erro: 'Este número já é usado por outra pessoa.' };
      return { codigo: novoConvite(pessoa, t, por) };
    },
    /** Troca já o código de quem o perdeu. O código dado serve 3 dias e só para a pessoa criar o seu. */
    async repor(por: string, pessoa: string, tel: unknown): Promise<R<{ codigo: string }>> {
      const p = pessoaActiva(pessoa), t = telefoneLimpo(tel);
      if (!podeMexer(por, pessoa)) return { erro: 'Só a administração troca este código.' };
      if (!p) return { erro: 'Esta pessoa não está activa.' };
      if (por === pessoa) return { erro: 'O seu próprio código muda-se em A minha conta.' };
      if (!t) return { erro: 'Escreva um número de telemóvel de Moçambique, com 9 algarismos.' };
      const dono = porTel.um(t); if (dono && dono.pessoa !== pessoa) return { erro: 'Este número já é usado por outra pessoa.' };
      let codigo = ''; const senha = pedeSenha(p.papel);
      do codigo = senha ? randomBytes(9).toString('base64url') : String(randomInt(1e6)).padStart(6, '0'); while (segredoFraco(codigo, senha));
      await guardar(pessoa, t, codigo, relogio() + 3 * DIA); return { codigo };
    },
    /** Fecha o acesso de imediato: código, convite e telemóveis ligados. */
    fechar(por: string, pessoa: string): R<{ ok: true }> {
      if (!podeMexer(por, pessoa)) return { erro: 'Só a administração retira este acesso.' };
      if (por === pessoa) return { erro: 'Não pode retirar o seu próprio acesso.' };
      for (const t of ['acessos', 'sessoes', 'convites']) q(`DELETE FROM ${t} WHERE pessoa = ?`).faz(pessoa);
      return { ok: true };
    },
    desligar(por: string, pessoa: string, id: unknown): R<{ ok: true }> {
      if (!podeMexer(por, pessoa)) return { erro: 'Só a administração desliga este telemóvel.' };
      q('DELETE FROM sessoes WHERE pessoa = ? AND substr(hash, 1, 16) = ?').faz(pessoa, String(id)); return { ok: true };
    },
    anular(por: string, pessoa: string): R<{ ok: true }> {
      const quem = pessoaActiva(por);
      if (!quem || !pedeSenha(quem.papel)) return { erro: 'Só a direcção ou a administração retira convites.' };
      q('DELETE FROM convites WHERE pessoa = ?').faz(pessoa); return { ok: true };
    },
    verConvite(codigo: unknown): R<{ nome: string; senha: boolean; telefone: string }> {
      const c = convite(codigo); if (!c) return { erro: MAU };
      const p = estado.pessoas[c.pessoa]; return { nome: p.nome, senha: pedeSenha(p.papel), telefone: c.telefone };
    },
    async aceitar(codigo: unknown, segredo: string, aparelho = ''): Promise<R<ReturnType<typeof abrir>>> {
      const c = convite(codigo); if (!c) return { erro: MAU };
      const fraco = segredoFraco(segredo, pedeSenha(estado.pessoas[c.pessoa].papel)); if (fraco) return { erro: fraco };
      const dono = porTel.um(c.telefone); if (dono && dono.pessoa !== c.pessoa) return { erro: 'Este número já é usado por outra pessoa.' };
      if (!q('DELETE FROM convites WHERE hash = ?').faz(c.hash).changes) return { erro: MAU };
      await guardar(c.pessoa, c.telefone, segredo); return abrir(c.pessoa, aparelho);
    },
    async mudar(pessoa: string, actual: unknown, novo: string, aparelho = ''): Promise<R<ReturnType<typeof abrir>>> {
      const a = porPessoa.um(pessoa), r = await this.entrar(a?.telefone, actual); if ('erro' in r) return { erro: r.erro.startsWith('Muitas') ? r.erro : 'O código actual não está certo.' };
      const fraco = segredoFraco(novo, pedeSenha(estado.pessoas[pessoa].papel)); if (fraco) return { erro: fraco };
      await guardar(pessoa, a.telefone, novo); return abrir(pessoa, aparelho);
    },
    lista: () => Object.keys(estado.pessoas).map(id => ({
      pessoa: id, telefone: porPessoa.um(id)?.telefone ?? q('SELECT telefone FROM convites WHERE pessoa = ?').um(id)?.telefone ?? '', acesso: !!porPessoa.um(id), provisorio: !!porPessoa.um(id)?.provisorio,
      aparelhos: q('SELECT substr(hash, 1, 16) id, aparelho nome, uso FROM sessoes WHERE pessoa = ? AND expira > ? ORDER BY uso DESC').todos(id, relogio()).map(x => ({ ...x })),
      convite: (q('SELECT expira FROM convites WHERE pessoa = ?').um(id)?.expira ?? 0) > relogio(), uso: q('SELECT max(uso) u FROM sessoes WHERE pessoa = ?').um(id)?.u ?? null,
    })),
  };
}
