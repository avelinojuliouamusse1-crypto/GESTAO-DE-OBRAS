import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { avisosDe } from '../partilhado/avisos.ts';
import { mensagensDe, resumo, type Leituras } from '../partilhado/conversa.ts';
import { aplicar, estadoVazio, membros, podeConversar, validar } from '../partilhado/estado.ts';
import { tipoFicheiro } from '../partilhado/ficheiro.ts';
import { tipoSom } from '../partilhado/som.ts';
import type { Estado, Evento } from '../partilhado/tipos.ts';

/** Trabalho a que uma acção pertence, ou null se for geral. */
const trabalhoDe = (s: Estado, e: Evento): string | null => e.dados?.trabalho?.id ?? e.dados?.trabalhoId ?? s.problemas[e.dados?.problemaId]?.trabalhoId ?? Object.values(s.removidos).flatMap(r => r.problemas).find(p => p.id === e.dados?.problemaId)?.trabalhoId ?? null;

export type Resposta = { id: string; ok: boolean; seq?: number; erro?: string };

/** Guarda as acções por ordem. O gatilho impede alterar ou apagar o que já foi registado. */
export function abrirBase(pasta: string, exemplo: Evento[] = []) {
  mkdirSync(join(pasta, 'fotos'), { recursive: true });
  const db = new DatabaseSync(join(pasta, 'mqs.sqlite'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS info (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS eventos (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, empresa TEXT NOT NULL, tipo TEXT NOT NULL,
      pessoa TEXT NOT NULL, hora TEXT NOT NULL, recebido TEXT NOT NULL, dados TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS leituras (pessoa TEXT NOT NULL, trabalho TEXT NOT NULL, seq INTEGER NOT NULL, PRIMARY KEY (pessoa, trabalho));
    CREATE TRIGGER IF NOT EXISTS sem_alterar BEFORE UPDATE ON eventos BEGIN SELECT RAISE(ABORT, 'O historico nao se altera'); END;
    CREATE TRIGGER IF NOT EXISTS sem_apagar BEFORE DELETE ON eventos BEGIN SELECT RAISE(ABORT, 'O historico nao se apaga'); END;
  `);
  db.prepare('INSERT OR IGNORE INTO info VALUES (?, ?)').run('base', randomUUID());
  const base = (db.prepare('SELECT valor FROM info WHERE chave = ?').get('base') as any).valor as string;
  const inserir = db.prepare('INSERT INTO eventos (id, empresa, tipo, pessoa, hora, recebido, dados) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const porId = db.prepare('SELECT seq FROM eventos WHERE id = ?');
  const ler = (l: any): Evento => ({ seq: l.seq, id: l.id, tipo: l.tipo, pessoa: l.pessoa, hora: l.hora, recebido: l.recebido, dados: JSON.parse(l.dados) });
  const estado = estadoVazio();
  const desde = (n: number) => (db.prepare('SELECT * FROM eventos WHERE seq > ? ORDER BY seq').all(n) as any[]).map(ler);

  function receber(ev: Evento, recebido = new Date().toISOString()): Resposta {
    if (!ev || typeof ev.id !== 'string' || !/^[\w-]{4,80}$/.test(ev.id) || typeof ev.tipo !== 'string' || typeof ev.pessoa !== 'string') return { id: String(ev?.id), ok: false, erro: 'Registo mal formado.' };
    const ja = porId.get(ev.id) as any;
    if (ja) return { id: ev.id, ok: true, seq: ja.seq };
    let erro: string | null;
    try { erro = validar(estado, ev); } catch { erro = 'Registo mal formado.'; }
    if (erro) return { id: ev.id, ok: false, erro };
    // Um relógio de telemóvel adiantado não pode pôr uma acção no futuro.
    const hora = Date.parse(ev.hora) > Date.parse(recebido) + 3e5 ? recebido : new Date(ev.hora).toISOString();
    const seq = Number(inserir.run(ev.id, 'mqs', ev.tipo, ev.pessoa, hora, recebido, JSON.stringify(ev.dados)).lastInsertRowid);
    aplicar(estado, { ...ev, hora, recebido, seq });
    return { id: ev.id, ok: true, seq };
  }

  const antigos = desde(0);
  if (antigos.length) for (const e of antigos) aplicar(estado, e);
  else {
    db.exec('BEGIN');
    for (const e of exemplo) { const r = receber(e, e.hora); if (!r.ok) throw new Error(r.erro); }
    db.exec('COMMIT');
  }

  const veTudo = (id: string) => !['tecnico', 'projectista'].includes(estado.pessoas[id].papel);
  /** Quem está no terreno ou desenha só recebe os trabalhos em que participa ou participou. */
  function visiveis(pessoa: string): Set<string> | null {
    if (veTudo(pessoa)) return null;
    const v = new Set(estado.registos.filter(r => r.pessoa === pessoa && r.trabalhoId).map(r => r.trabalhoId!));
    for (const t of Object.values(estado.trabalhos)) if (t.etapas.some(e => e.tarefas.some(x => x.resp === pessoa || x.feitaPor === pessoa))) v.add(t.id);
    return v;
  }
  const telefone = (id: string): string | null => { try { return (db.prepare('SELECT telefone FROM acessos WHERE pessoa = ?').get(id) as any)?.telefone ?? null; } catch { return null; } };
  /** Trabalhos cuja conversa a pessoa pode ler: os que coordena e aqueles em que trabalha agora. */
  const conversas = (pessoa: string) => new Set(Object.values(estado.trabalhos).filter(t => podeConversar(estado.pessoas[pessoa], t)).map(t => t.id));
  const temAcesso = (id: string) => { try { return !!db.prepare('SELECT 1 FROM acessos WHERE pessoa = ?').get(id); } catch { return true; } };
  /** `trabalho` vazio guarda até onde o telemóvel já recebeu. */
  const lidasDe = (pessoa: string) => Object.fromEntries((db.prepare('SELECT trabalho, seq FROM leituras WHERE pessoa = ?').all(pessoa) as any[]).map(l => [l.trabalho, l.seq])) as Record<string, number>;
  function leiturasDe(pessoa: string): Leituras {
    const saida: Leituras = {}, lidas: Record<string, Record<string, number>> = {}, pode = conversas(pessoa);
    for (const id of new Set(estado.mensagens.map(m => m.trabalhoId))) if (pode.has(id)) saida[id] = Object.fromEntries(membros(estado, estado.trabalhos[id]).filter(temAcesso).map(p => { const l = lidas[p] ??= lidasDe(p), v = l[id] ?? 0; return [p, [Math.max(l[''] ?? 0, v), v]]; }));
    return saida;
  }
  /** Regista o que chegou e o que foi visto. Nunca anda para trás. Diz se mudou alguma coisa. */
  function marcarLeitura(pessoa: string, d: any): boolean {
    const max = (db.prepare('SELECT max(seq) n FROM eventos').get() as any).n ?? 0, pode = conversas(pessoa), ok = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= max;
    const poe = db.prepare('INSERT INTO leituras VALUES (?, ?, ?) ON CONFLICT(pessoa, trabalho) DO UPDATE SET seq = excluded.seq WHERE excluded.seq > seq');
    let n = ok(d.recebido) ? Number(poe.run(pessoa, '', d.recebido).changes) : 0;
    for (const [t, seq] of Object.entries(d.vistos ?? {}).slice(0, 500)) if (pode.has(t) && ok(seq)) n += Number(poe.run(pessoa, t, seq as number).changes);
    return n > 0;
  }
  /** O que há de novo para uma pessoa desde uma hora: mensagens por ver e notificações. */
  function novidades(pessoa: string, desdeHora: string) {
    const lidas = lidasDe(pessoa), meus = Object.values(estado.trabalhos).filter(t => t.estado !== 'concluido' && membros(estado, t).includes(pessoa) && podeConversar(estado.pessoas[pessoa], t));
    const ms = meus.flatMap(t => { const l = mensagensDe(estado, t.id).filter(m => m.pessoa !== pessoa && !m.retirada && (m.recebido ?? m.hora) > desdeHora && m.seq! > (lidas[t.id] ?? 0)), u = l.at(-1);
      return u ? [{ titulo: `${estado.pessoas[u.pessoa]?.nome ?? 'Mensagem'} · ${t.nome}`, texto: l.length > 1 ? `${resumo(u)} (${l.length} mensagens)` : resumo(u), ligacao: `#/conversa/${t.id}`, urgente: false, tag: `c-${t.id}` }] : []; });
    return [...avisosDe(estado, pessoa).filter(a => a.quando > desdeHora).reverse().map(a => ({ titulo: a.titulo, texto: a.onde, ligacao: a.ligacao, urgente: a.urgente, tag: a.id })), ...ms];
  }
  /** Acções novas para uma pessoa. Se o que ela pode ver mudou, manda tudo de novo. */
  function para(pessoa: string, depois: number, ambito: string) {
    const c = conversas(pessoa), v = visiveis(pessoa), terreno = estado.pessoas[pessoa].papel === 'tecnico', actual = createHash('sha256').update(pessoa + estado.pessoas[pessoa].papel + (v ? [...v].sort().join() : '*') + '|' + [...c].sort().join()).digest('hex').slice(0, 16), refazer = actual !== ambito;
    const eventos = desde(refazer ? 0 : depois).filter(e => !(terreno && /^(cliente|doc)\./.test(e.tipo))) // contactos, orçamento e documentos não vão para o terreno
      .filter(e => !e.tipo.startsWith('mensagem.') || c.has(e.dados.trabalhoId))
      .filter(e => !v || (e.tipo === 'pessoa.guardada' || e.tipo === 'perfil.guardado' || e.tipo.startsWith('etiqueta.') || v.has(trabalhoDe(estado, e) ?? '')));
    // Os comentários entre a coordenação não vão para o terreno, salvo os que lhe são dirigidos.
    const interno = (e: Evento) => terreno && e.tipo === 'tarefa.nota' && e.pessoa !== pessoa && !e.dados.mencoes?.includes(pessoa) && estado.registos.find(r => r.id === e.dados.resposta)?.pessoa !== pessoa;
    for (const e of eventos) if (interno(e)) e.dados = { ...e.dados, nota: '' };
    // O terreno recebe o número de quem coordena os seus trabalhos, para poder ligar.
    const contactos = v ? Object.fromEntries([...v].flatMap(x => estado.trabalhos[x] ?? []).map(t => [t.coord, telefone(t.coord)]).filter(x => x[1])) : {};
    return { base, ambito: actual, refazer, eventos, contactos, leituras: leiturasDe(pessoa), lidas: lidasDe(pessoa) };
  }
  function podeVerFoto(pessoa: string, id: string) {
    if (Object.values(estado.pessoas).some(p => p.foto === id)) return true;
    const m = estado.mensagens.find(x => x.fotos.includes(id) || x.audio === id); if (m) return conversas(pessoa).has(m.trabalhoId);
    const v = visiveis(pessoa);
    return !v || !!docDe(pessoa, id) || estado.registos.some(r => (r.fotos.includes(id) || r.audio === id) && v.has(r.trabalhoId ?? ''));
  }

  /** Documentos do projecto: quem coordena vê todos; quem desenha, os dos seus projectos; o terreno, nenhum. */
  function docDe(pessoa: string, id: string) {
    if (estado.pessoas[pessoa].papel === 'tecnico') return null;
    const v = visiveis(pessoa);
    for (const t of Object.values(estado.trabalhos)) if (!v || v.has(t.id)) for (const d of t.docs) { const f = d.ficheiros.find(x => x.id === id); if (f) return f; }
    return null;
  }
  const ficheiro = (id: string, som = false) => join(pasta, 'fotos', id + (som ? '.som' : '.jpg'));
  return {
    base, db, estado, desde, para, podeVerFoto, docDe, receber, marcarLeitura, novidades, fechar: () => db.close(),
    copiar: (destino: string) => { db.prepare('VACUUM INTO ?').run(destino); },
    guardarFoto(id: string, bytes: Buffer) {
      if (!/^[0-9a-f-]{36}$/.test(id) || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
      if (!existsSync(ficheiro(id))) { const tmp = ficheiro(id) + '.' + randomUUID(); writeFileSync(tmp, bytes); renameSync(tmp, ficheiro(id)); }
      return true;
    },
    guardarSom(id: string, bytes: Buffer) {
      if (!/^[0-9a-f-]{36}$/.test(id) || !tipoSom(bytes)) return false;
      const f = ficheiro(id, true);
      if (!existsSync(f)) { const tmp = f + '.' + randomUUID(); writeFileSync(tmp, bytes); renameSync(tmp, f); }
      return true;
    },
    guardarDoc(id: string, bytes: Buffer) {
      if (!/^[0-9a-f-]{36}$/.test(id) || !tipoFicheiro(bytes)) return false;
      const f = join(pasta, 'fotos', id + '.doc');
      if (!existsSync(f)) { const tmp = f + '.' + randomUUID(); writeFileSync(tmp, bytes); renameSync(tmp, f); }
      return true;
    },
    lerDoc: (id: string) => { const f = join(pasta, 'fotos', id + '.doc'); return /^[0-9a-f-]{36}$/.test(id) && existsSync(f) ? readFileSync(f) : null; },
    lerSom: (id: string) => /^[0-9a-f-]{36}$/.test(id) && existsSync(ficheiro(id, true)) ? readFileSync(ficheiro(id, true)) : null,
    lerFoto: (id: string) => /^[0-9a-f-]{36}$/.test(id) && existsSync(ficheiro(id)) ? readFileSync(ficheiro(id)) : null,
  };
}
