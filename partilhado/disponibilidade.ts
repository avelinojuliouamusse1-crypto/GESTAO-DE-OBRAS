import { tarefas } from './calculos.ts';
import { curta, diferenca, paraDia, somar } from './datas.ts';
import { chefia } from './estado.ts';
import { DISPONIBILIDADES, type Disponibilidade, type Estado, type Evento, type Pessoa, type Registo } from './tipos.ts';

export const MOTIVOS = ['Doença', 'Assunto pessoal', 'Impedimento', 'Outro motivo'];

/** Cada um comunica a sua. Quem coordena pode registar por outra pessoa, e fica escrito quem registou. */
export function validarDisponibilidade(s: Estado, ev: Evento, p: Pessoa): string | null {
  const d = ev.dados, dia = paraDia(new Date(ev.hora));
  if (!s.pessoas[d.pessoaId]?.activa) return 'Esta pessoa não está activa.';
  if (d.pessoaId !== p.id && !chefia(p)) return 'Só pode comunicar a sua disponibilidade.';
  if (typeof d.estado !== 'string' || !Object.hasOwn(DISPONIBILIDADES, d.estado)) return 'Escolha como está.';
  if (d.ate !== undefined) {
    if (d.estado === 'disponivel') return 'Quem está disponível não precisa de data.';
    if (typeof d.ate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.ate) || somar(d.ate, 0) !== d.ate) return 'Data inválida.';
    if (d.ate < dia) return 'A data já passou.';
    if (diferenca(dia, d.ate) > 366) return 'Escolha uma data dentro de um ano.';
  }
  if (d.motivo !== undefined && (d.estado !== 'fora' || !MOTIVOS.includes(d.motivo))) return 'Motivo inválido.';
  return null;
}
export function aplicarDisponibilidade(s: Estado, ev: Evento, r: Registo) {
  const d = ev.dados, velha = s.disponibilidades[d.pessoaId], ate = d.ate ?? paraDia(new Date(ev.hora));
  // O que foi comunicado sem rede e chega tarde não apaga uma resposta mais recente.
  if (!velha || velha.hora <= ev.hora) s.disponibilidades[d.pessoaId] = { estado: d.estado, ate, motivo: d.motivo ?? '', por: ev.pessoa, hora: ev.hora };
  // O motivo nunca entra no histórico.
  r.texto = `${d.pessoaId === ev.pessoa ? 'Comunicou' : `Registou por ${s.pessoas[d.pessoaId]?.nome}`}: ${DISPONIBILIDADES[d.estado as 'fora'].toLowerCase()}${d.ate ? ` até ${curta(d.ate)}` : ''}`;
  if (d.estado === 'fora') r.ausente = d.pessoaId;
}
/** O que a pessoa comunicou e ainda vale. Sem data, vale só nesse dia. */
export const comunicada = (s: Estado, id: string, dia: string): Disponibilidade | null => { const x = s.disponibilidades[id]; return x && x.ate >= dia ? x : null; };
export const estaFora = (s: Estado, id: string, dia: string) => comunicada(s, id, dia)?.estado === 'fora';
export const ateQuando = (x: Disponibilidade, dia: string) => x.ate === dia ? 'hoje' : x.ate === somar(dia, 1) ? 'até amanhã' : `até ${curta(x.ate)}`;

export type Tom = 'fora' | 'ocupado' | 'bom' | 'neutro';
/** Junta o que a pessoa disse com o que as tarefas mostram. Sem uma coisa nem outra, não supõe nada. */
export function situacaoDe(s: Estado, id: string, dia: string): { texto: string; tom: Tom } {
  const x = comunicada(s, id, dia);
  if (x?.estado === 'fora') return { texto: `Fora ${ateQuando(x, dia)}`, tom: 'fora' };
  if (x?.estado === 'ocupado') return { texto: `Ocupado ${ateQuando(x, dia)}`, tom: 'ocupado' };
  const ts = Object.values(s.trabalhos).filter(t => t.estado !== 'concluido').flatMap(t => tarefas(t).filter(y => y.resp === id && ['fazer', 'curso', 'bloqueada'].includes(y.estado)).map(y => ({ t, y }))), vivas = ts.filter(i => i.t.estado === 'activo');
  if (vivas.some(i => i.y.estado === 'curso')) return { texto: 'Em actividade', tom: 'bom' };
  if (vivas.some(i => i.y.estado === 'bloqueada')) return { texto: 'A aguardar', tom: 'neutro' };
  if (x) return { texto: 'Disponível', tom: 'bom' };
  return ts.length && !vivas.length ? { texto: 'Actividade suspensa', tom: 'neutro' } : { texto: 'Sem indicação', tom: 'neutro' };
}
