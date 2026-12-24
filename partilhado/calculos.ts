import { diferenca, fimUtil, paraDia, seguinteUtil } from './datas.ts';
import type { Estado, Modelo, ModeloEtapa, Tarefa, Trabalho } from './tipos.ts';

export const DIAS_PARADO = 3;
export const DIAS_RISCO = 2;
export type Situacao = 'bloqueado' | 'atrasado' | 'parado' | 'risco' | 'dia' | 'suspenso' | 'concluido';
export const SITUACOES: Record<Situacao, string> = {
  bloqueado: 'Bloqueado', atrasado: 'Atrasado', parado: 'Sem notícias', risco: 'Por começar', dia: 'Em dia', suspenso: 'Suspenso', concluido: 'Concluído',
};
export const tarefas = (t: Trabalho) => t.etapas.flatMap(e => e.tarefas);
export const porAcabar = (x: Tarefa) => x.estado !== 'pronta' && x.estado !== 'verificada';
export const atrasada = (x: Tarefa, dia: string) => porAcabar(x) && x.prazo < dia;
export const problemasDe = (s: Estado, id: string) => Object.values(s.problemas).filter(p => p.trabalhoId === id && !p.retirado);
export const porResolver = (e: string) => e === 'aberto' || e === 'resolucao';

/** Todas as situações que se aplicam, da mais grave para a menos grave. */
export function situacoes(s: Estado, t: Trabalho, dia: string): Situacao[] {
  if (t.estado !== 'activo') return [t.estado];
  const r: Situacao[] = [], ts = tarefas(t);
  if (problemasDe(s, t.id).some(p => p.bloqueia && porResolver(p.estado))) r.push('bloqueado');
  if (ts.some(x => atrasada(x, dia))) r.push('atrasado');
  if (t.inicio <= dia && diferenca(paraDia(new Date(t.ultimo)), dia) > DIAS_PARADO) r.push('parado');
  if (!r.includes('atrasado') && ts.some(x => x.estado === 'fazer' && diferenca(dia, x.prazo) <= DIAS_RISCO)) r.push('risco');
  return r.length ? r : ['dia'];
}
export function progresso(t: Trabalho) {
  const ts = tarefas(t), feitas = ts.filter(x => x.estado === 'verificada').length;
  return { feitas, total: ts.length, pct: ts.length ? Math.round(feitas / ts.length * 100) : 0 };
}
export const etapaActual = (t: Trabalho) => t.etapas.find(e => e.tarefas.some(x => x.estado !== 'verificada')) ?? t.etapas.at(-1)!;

/** Transforma um modelo em etapas com datas, a partir do dia de início. */
export function planear(etapas: ModeloEtapa[], inicio: string, id: () => string) {
  let d = fimUtil(inicio, 1);
  return etapas.map(e => {
    const fim = fimUtil(d, e.dias);
    const r = { id: id(), nome: e.nome, comp: e.comp, inicio: d, fim, trava: !!e.trava, tarefas: e.tarefas.map(x => ({ id: id(), nome: x.nome, foto: !!x.foto, lista: x.lista ?? [], resp: null as string | null, prazo: fim })) };
    d = seguinteUtil(fim);
    return r;
  });
}
export const LIMITE_CURSO = 3;
/** Tarefas que cada pessoa tem abertas ao mesmo tempo. Passar o limite só avisa, nunca impede. */
export const emCurso = (s: Estado, id: string) => Object.values(s.trabalhos).filter(t => t.estado === 'activo').flatMap(tarefas).filter(x => x.resp === id && x.estado === 'curso').length;
export const limiteDe = (s: Estado, id: string) => s.pessoas[id]?.limite ?? LIMITE_CURSO;
export const acimaDoLimite = (s: Estado) => Object.values(s.pessoas).filter(p => p.activa).map(p => ({ pessoa: p, n: emCurso(s, p.id), limite: limiteDe(s, p.id) })).filter(x => x.n > x.limite);
export const componentes = (m: Modelo) => [...new Set(m.etapas.map(e => e.comp))];

export function desempenho(s: Estado, dia: string) {
  return Object.values(s.pessoas).filter(p => p.activa).map(p => {
    const minhas = Object.values(s.trabalhos).filter(t => t.estado !== 'suspenso').flatMap(tarefas).filter(x => x.resp === p.id || x.feitaPor === p.id);
    const feitas = minhas.filter(x => x.feitaPor === p.id && x.prontaEm);
    return {
      pessoa: p, abertas: minhas.filter(porAcabar).length, atrasadas: minhas.filter(x => atrasada(x, dia)).length,
      feitas: feitas.length, noPrazo: feitas.filter(x => paraDia(new Date(x.prontaEm!)) <= x.prazo).length,
      devolvidas: minhas.reduce((n, x) => n + x.vezesDevolvida, 0),
    };
  }).filter(x => x.abertas || x.feitas);
}

/** Recados de voz do terreno que ninguém marcou como ouvidos. */
export const porOuvir = (s: Estado) => s.registos.filter(r => r.audio && r.tipo === 'tarefa.nota' && !r.ouvido && !r.retirado && r.tarefaId && s.trabalhos[r.trabalhoId ?? ''] && ['tecnico', 'projectista'].includes(s.pessoas[r.pessoa]?.papel));
