import { atrasada, porAcabar } from './calculos.ts';
import { diferenca } from './datas.ts';
import { travadaPor, validar } from './estado.ts';
import type { Estado, EstadoTarefa, Etapa, Prioridade, Tarefa, Trabalho } from './tipos.ts';

/** Uma tarefa que já existe, com o sítio onde está. O quadro, o calendário e a pesquisa só mostram isto. */
export interface Item { t: Trabalho; e: Etapa; x: Tarefa; presa: boolean }
export const COLUNAS: EstadoTarefa[] = ['fazer', 'curso', 'pronta', 'bloqueada', 'verificada'];
export const itensDe = (ts: Trabalho[]): Item[] => ts.flatMap(t => t.etapas.flatMap(e => { const presa = !!travadaPor(t, e.id); return e.tarefas.map(x => ({ t, e, x, presa })); }));
const PESO: Record<Prioridade, number> = { urgente: 2, alta: 1, normal: 0 };
export const porOrdem = (a: Item, b: Item) => PESO[b.x.prioridade] - PESO[a.x.prioridade] || (a.x.prazo < b.x.prazo ? -1 : a.x.prazo > b.x.prazo ? 1 : 0);

export interface Filtro { texto?: string; trabalho?: string; area?: string; resp?: string; equipa?: string; estado?: string; prioridade?: string; prazo?: string; etiqueta?: string }
export const PRAZOS: Record<string, string> = { atrasada: 'Atrasadas', hoje: 'Acabam hoje', semana: 'Próximos 7 dias' };
export const semAcentos = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
/** Todas as condições escolhidas têm de bater certo. `trabalho: 'meus'` são os que a pessoa coordena. */
export function filtrar(l: Item[], f: Filtro, s: Estado, eu: string, dia: string): Item[] {
  const palavras = semAcentos(f.texto ?? '').split(/\s+/).filter(Boolean);
  return l.filter(({ t, x }) =>
    (!f.trabalho || (f.trabalho === 'meus' ? t.coord === eu : t.id === f.trabalho)) && (!f.area || t.area === f.area)
    && (!f.resp || (f.resp === 'ninguem' ? !x.resp : x.resp === f.resp)) && (!f.equipa || s.pessoas[x.resp ?? '']?.equipa === f.equipa)
    && (!f.estado || x.estado === f.estado) && (!f.prioridade || (f.prioridade === 'alta' ? x.prioridade !== 'normal' : x.prioridade === f.prioridade)) && (!f.etiqueta || x.etiquetas.includes(f.etiqueta))
    && (!f.prazo || (f.prazo === 'atrasada' ? atrasada(x, dia) : porAcabar(x) && (f.prazo === 'hoje' ? x.prazo === dia : x.prazo >= dia && diferenca(dia, x.prazo) < 7)))
    && (!palavras.length || (h => palavras.every(p => h.includes(p)))(semAcentos([x.nome, t.nome, t.cliente, t.local, s.pessoas[x.resp ?? '']?.nome].join(' ')))));
}

/** O que falta para o movimento: nada, ou a mesma janela que a página da tarefa abre. */
export type Movimento = { como: 'directo' | 'entregar' | 'devolver' | 'problema' } | { erro: string };
/** Traduz um movimento no quadro para a acção que já existe. As regras são as de `validar`, sem excepções. */
export function mover(s: Estado, eu: string, { t, x }: Item, para: EstadoTarefa): Movimento {
  const base = { trabalhoId: t.id, tarefaId: x.id }, ver = (tipo: string, dados: object) => validar(s, { id: 'ver-se-pode', tipo, pessoa: eu, hora: new Date().toISOString(), dados: { ...base, ...dados } });
  if (para === x.estado) return { erro: 'A tarefa já está aí.' };
  if (para === 'fazer') return { erro: 'Uma tarefa que já começou não volta a "Por fazer".' };
  const responde = (erro: string | null, como: 'directo' | 'entregar' | 'devolver' | 'problema'): Movimento => erro ? { erro } : { como };
  if (para === 'bloqueada') return responde(ver('problema.aberto', { id: 'ver-se-pode', tipo: 'Outro', bloqueia: true }), 'problema');
  if (para === 'curso' && ['pronta', 'verificada'].includes(x.estado) && x.feitaPor !== eu) return responde(ver('tarefa.estado', { para, nota: 'motivo' }), 'devolver');
  if (para === 'pronta') return responde(ver('tarefa.estado', { para, fotos: ['foto'] }), 'entregar');
  return responde(ver('tarefa.estado', { para }), 'directo');
}

/** Pesquisa de tarefas em tudo o que a pessoa recebe do servidor, ou seja, só no que pode ver. */
export const procurar = (s: Estado, eu: string, texto: string, dia: string): Item[] =>
  semAcentos(texto).length < 2 ? [] : filtrar(itensDe(Object.values(s.trabalhos)), { texto }, s, eu, dia).sort((a, b) => Number(!porAcabar(a.x)) - Number(!porAcabar(b.x)) || porOrdem(a, b));

/** O que há num dia, a partir das datas que as tarefas e as etapas já têm. */
export function agenda(l: Item[], dia: string) {
  const abertas = l.filter(i => porAcabar(i.x));
  return {
    acabam: abertas.filter(i => i.x.prazo === dia).sort(porOrdem),
    decorrem: abertas.filter(i => i.e.inicio <= dia && i.x.prazo > dia).sort(porOrdem),
    entregas: [...new Set(l.map(i => i.t))].filter(t => t.entrega === dia),
  };
}
