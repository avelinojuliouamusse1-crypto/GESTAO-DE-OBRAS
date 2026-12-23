import { diferenca } from './datas.ts';
import { atrasada, porAcabar } from './calculos.ts';
import { travadaPor } from './estado.ts';
import type { Doc, Estado, Tarefa, Trabalho } from './tipos.ts';

/** Porque é que um projecto pede atenção a quem o desenha. 3 é já, 2 é esta semana, 1 pode esperar. */
export interface Relevancia { nivel: 1 | 2 | 3; motivo: string; prazo: string }
export function relevancia(t: Trabalho, eu: string, dia: string): Relevancia {
  const minhas: Tarefa[] = t.etapas.flatMap(e => travadaPor(t, e.id) ? [] : e.tarefas).filter(x => x.resp === eu && porAcabar(x)).sort((a, b) => a.prazo < b.prazo ? -1 : 1);
  const x = minhas[0], falta = x ? diferenca(dia, x.prazo) : 999, prazo = x?.prazo ?? t.entrega, de = (nivel: 1 | 2 | 3, motivo: string) => ({ nivel, motivo, prazo });
  if (t.estado === 'suspenso') return de(1, 'Suspenso');
  if (t.docs.some(d => d.tipo === 'alteracao' && d.estado === 'pendente')) return de(3, 'Cliente pediu alteração');
  if (minhas.some(y => y.devolvida)) return de(3, 'Para corrigir');
  if (minhas.some(y => y.estado === 'bloqueada')) return de(3, 'Parado');
  if (minhas.some(y => atrasada(y, dia))) return de(3, 'Atrasado');
  if (falta <= 1) return de(3, falta === 0 ? 'Acaba hoje' : 'Acaba amanhã');
  if (t.docs.some(d => d.estado === 'curso')) return de(2, 'Em curso');
  if (t.docs.some(d => d.estado === 'pendente')) return de(2, 'À espera de aprovação');
  if (falta <= 7) return de(2, `Faltam ${falta} dias`);
  return de(1, x ? 'Em dia' : 'Nada por fazer');
}
/** Imagem que melhor representa o projecto: a apresentação, depois as referências, a visita e as fotos das tarefas. */
export function capa(s: Estado, t: Trabalho): string | null {
  for (const tipo of ['apresentacao', 'projecto', 'referencia', 'levantamento']) for (const d of t.docs.filter(y => y.tipo === tipo)) { const f = d.ficheiros.find(y => y.ext === 'jpg'); if (f) return f.id; }
  for (let i = s.registos.length - 1; i >= 0; i--) { const r = s.registos[i]; if (r.trabalhoId === t.id && r.fotos.length && !r.retirado) return r.fotos[0]; }
  return null;
}
/** Compara o que o cliente tem com a proposta aprovada ou, se não houver, com a mais recente. */
export function contas(t: Trabalho): { tem: number; proposta: Doc; diferenca: number } | null {
  const l = t.docs.filter(d => d.tipo === 'proposta' && d.valor), proposta = l.find(d => d.estado === 'aprovado') ?? l.at(-1), tem = t.ficha.tem;
  return proposta && tem ? { tem, proposta, diferenca: proposta.valor! - tem } : null;
}
export const dinheiro = (n: number) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, ' ')} MT`;
