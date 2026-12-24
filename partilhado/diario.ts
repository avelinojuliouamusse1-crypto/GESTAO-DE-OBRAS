import { curta, paraDia } from './datas.ts';
import { ESTADOS_TAREFA, type Estado, type EstadoTarefa, type Registo, type Trabalho } from './tipos.ts';

/** O diário e a evolução leem só o que já está registado. Não guardam nem pedem nada de novo. */
export interface Dia { dia: string; pessoas: string[]; tarefas: { id: string; nome: string; estado: EstadoTarefa; volta: boolean }[]; problemas: Registo[]; fotos: string[]; registos: Registo[] }

const diaDe = (r: Registo) => paraDia(new Date(r.hora));
const doTrabalho = (s: Estado, id: string) => s.registos.filter(r => r.trabalhoId === id && !r.retirado);
/** Fotografias do trabalho feito. As de problemas e de correcções mostram defeitos, não avanço. */
const deProgresso = (r: Registo) => r.fotos.length > 0 && (r.tipo === 'tarefa.nota' || (r.tipo === 'tarefa.estado' && !r.volta));

/** Dias com registos, do mais recente para o mais antigo. */
export const diasDe = (s: Estado, id: string) => [...new Set(doTrabalho(s, id).map(diaDe))].sort().reverse();

export function diarioDe(s: Estado, t: Trabalho, dia: string): Dia {
  const registos = doTrabalho(s, t.id).filter(r => diaDe(r) === dia).sort((a, b) => a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : 0);
  const nomes = new Map(t.etapas.flatMap(e => e.tarefas.map(x => [x.id, x.nome] as const))), tarefas = new Map<string, Dia['tarefas'][number]>();
  // De cada tarefa fica o último estado desse dia.
  for (const r of registos) if (r.para && r.tarefaId && nomes.has(r.tarefaId)) tarefas.set(r.tarefaId, { id: r.tarefaId, nome: nomes.get(r.tarefaId)!, estado: r.para, volta: !!r.volta });
  return { dia, pessoas: [...new Set(registos.map(r => r.pessoa))], tarefas: [...tarefas.values()], problemas: registos.filter(r => r.tipo.startsWith('problema.')), fotos: registos.filter(deProgresso).flatMap(r => r.fotos), registos };
}
export const estadoNoDia = (x: Dia['tarefas'][number]) => x.volta ? 'Para corrigir' : ESTADOS_TAREFA[x.estado];

export function textoDiario(s: Estado, t: Trabalho, d: Dia) {
  const linhas = [`*${t.nome}*, dia ${curta(d.dia)}`, `Equipa: ${d.pessoas.map(p => s.pessoas[p]?.nome).filter(Boolean).join(', ')}`];
  if (d.tarefas.length) linhas.push('', 'Tarefas:', ...d.tarefas.map(x => `- ${x.nome}: ${estadoNoDia(x).toLowerCase()}`));
  if (d.problemas.length) linhas.push('', 'Problemas:', ...d.problemas.map(x => `- ${x.texto}`));
  if (d.fotos.length) linhas.push('', d.fotos.length === 1 ? '1 fotografia no sistema' : `${d.fotos.length} fotografias no sistema`);
  return linhas.join('\n');
}

/** Fotografias por etapa e, dentro dela, por dia. Só aparecem etapas com fotografias. */
export function evolucaoDe(s: Estado, t: Trabalho) {
  const l = doTrabalho(s, t.id).filter(deProgresso);
  return t.etapas.map(e => {
    const minhas = new Set(e.tarefas.map(x => x.id)), dias = new Map<string, string[]>();
    for (const r of l) if (r.tarefaId && minhas.has(r.tarefaId)) dias.set(diaDe(r), [...dias.get(diaDe(r)) ?? [], ...r.fotos]);
    return { id: e.id, nome: e.nome, dias: [...dias].map(([dia, fotos]) => ({ dia, fotos })).sort((a, b) => a.dia < b.dia ? -1 : 1) };
  }).filter(e => e.dias.length);
}
