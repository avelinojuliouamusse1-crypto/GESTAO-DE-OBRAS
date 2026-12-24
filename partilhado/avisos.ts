import { atrasada, porAcabar } from './calculos.ts';
import { curta, diferenca, paraDia, somar } from './datas.ts';
import { participaEm, travadaPor } from './estado.ts';
import { comunicada } from './disponibilidade.ts';
import type { Estado, Registo } from './tipos.ts';

/** `urgente`: há trabalho parado, suspenso ou para corrigir. Toca o sino. As outras tocam o som leve. */
export interface Aviso { id: string; quando: string; hora: string; titulo: string; onde: string; pessoa: string; urgente: boolean; ligacao: string; tipo: 'problema' | 'corrigir' | 'tarefa' | 'pronta' | 'bem' | 'voz' | 'trabalho' | 'doc' | 'comentario' | 'prazo' }

/** Notificações de uma pessoa, das mais novas para as mais antigas. Nunca inclui o que ela própria fez. */
export function avisosDe(s: Estado, eu: string, max = 40, agora = new Date()): Aviso[] {
  const p = s.pessoas[eu], saida: Aviso[] = [];
  if (!p) return saida;
  const terreno = p.papel === 'tecnico', chefia = p.papel === 'direccao' || p.papel === 'admin';
  for (let i = s.registos.length - 1; i >= 0 && saida.length < max; i--) {
    const r = s.registos[i], t = s.trabalhos[r.trabalhoId ?? ''];
    if (r.ausente) { const a = ausencia(s, r, eu, paraDia(agora)); if (a) saida.push(a); continue; }
    if (!t || r.pessoa === eu || r.retirado || r.pendente) continue;
    const livre = r.libertou?.find(y => y.resp === eu), solta = livre && t.etapas.flatMap(e => e.tarefas).find(y => y.id === livre.tarefa && y.resp === eu && y.estado === 'fazer');
    if (solta) { saida.push({ id: r.id, quando: r.recebido ?? r.hora, hora: r.hora, titulo: 'Já pode começar', tipo: 'tarefa', onde: `${t.nome} · ${solta.nome}`, pessoa: r.pessoa, urgente: false, ligacao: `#/tarefa/${t.id}/${solta.id}` }); continue; }
    const x = r.tarefaId ? t.etapas.flatMap(e => e.tarefas).find(y => y.id === r.tarefaId) : undefined;
    const a = escolher(s, r, { eu, terreno, chefia, coordena: t.coord === eu, minha: !!x && x.resp === eu, feita: !!x && x.feitaPor === eu, porVer: x?.estado === 'pronta', desenha: p.papel === 'projectista' && participaEm(t, eu) });
    if (a) saida.push({ id: r.id, quando: r.recebido ?? r.hora, hora: r.hora, onde: [t.nome, x?.nome].filter(Boolean).join(' · '), pessoa: r.pessoa, urgente: false, ligacao: x && (!terreno || x.resp === eu) ? `#/tarefa/${t.id}/${x.id}` : terreno ? '#/inicio' : `#/trabalho/${t.id}`, ...a });
  }
  return [...saida, ...prazos(s, eu, agora).filter(a => !saida.some(b => b.ligacao === a.ligacao && b.quando >= a.quando))].sort((a, b) => a.quando < b.quando ? 1 : a.quando > b.quando ? -1 : 0).slice(0, max);
}
/** Prazos que pedem atenção, às 7 da manhã. Um por tarefa: a véspera para quem faz, o dia seguinte para quem coordena. */
function prazos(s: Estado, eu: string, agora: Date): Aviso[] {
  const l: Aviso[] = [], dia = paraDia(agora);
  for (const t of Object.values(s.trabalhos)) if (t.estado === 'activo') for (const e of t.etapas) for (const x of e.tarefas) {
    if (!porAcabar(x)) continue;
    const falta = diferenca(dia, x.prazo), junta = (titulo: string, quando: string) => { const hora = new Date(`${quando}T07:00`).toISOString(); if (hora <= agora.toISOString()) l.push({ id: `prazo-${titulo[0]}-${x.id}-${x.prazo}`, quando: hora, hora, titulo, onde: `${t.nome} · ${x.nome}`, pessoa: x.resp ?? '', urgente: false, ligacao: `#/tarefa/${t.id}/${x.id}`, tipo: 'prazo' }); };
    if (x.resp === eu && (falta === 0 || falta === 1) && x.estado !== 'bloqueada' && !travadaPor(t, e.id)) junta(falta ? 'Acaba amanhã' : 'Acaba hoje', somar(x.prazo, -1));
    else if (t.coord === eu && atrasada(x, dia) && falta >= -7) junta('Tarefa atrasada', somar(x.prazo, 1));
  }
  return l;
}
/** Quem coordena sabe logo que alguém com tarefas suas não pode ir. O motivo não segue no aviso. */
function ausencia(s: Estado, r: Registo, eu: string, dia: string): Aviso | null {
  const id = r.ausente!, x = comunicada(s, id, dia);
  if (r.pessoa === eu || id === eu || r.pendente || x?.estado !== 'fora' || x.hora !== r.hora) return null;
  if (!Object.values(s.trabalhos).some(t => t.estado === 'activo' && t.coord === eu && t.etapas.some(e => e.tarefas.some(y => y.resp === id && porAcabar(y))))) return null;
  return { id: r.id, quando: r.recebido ?? r.hora, hora: r.hora, titulo: `${s.pessoas[id].nome} não pode ir`, onde: x.ate === dia ? 'Hoje' : `Até ${curta(x.ate)}`, pessoa: id, urgente: false, ligacao: '#/inicio', tipo: 'problema' };
}
type Parte = Pick<Aviso, 'titulo' | 'tipo'> & { urgente?: boolean };
function escolher(s: Estado, r: Registo, q: { eu: string; terreno: boolean; chefia: boolean; coordena: boolean; minha: boolean; feita: boolean; porVer: boolean; desenha: boolean }): Parte | null {
  if (r.tipo === 'problema.aberto') return q.coordena || (q.chefia && r.grave) ? { titulo: `${r.grave ? 'Trabalho parado' : 'Problema'}: ${r.assunto}`, tipo: 'problema', urgente: !!r.grave } : null;
  if (r.tipo === 'trabalho.suspenso') return q.coordena || q.chefia || participa(s, r, q.eu) ? { titulo: 'Trabalho suspenso', tipo: 'problema', urgente: true } : null;
  if (r.material) {
    const m = s.materiais[r.material]; if (!m) return null;
    if (r.tipo === 'material.pedido') return q.coordena && m.estado === 'pedido' && !r.comProblema ? { titulo: `Pedido: ${m.nome}`, tipo: 'tarefa' } : null;
    if (m.por !== q.eu) return null;
    if (r.tipo === 'material.entregue') return { titulo: `Entregue: ${m.nome}`, tipo: 'bem' };
    return r.tipo !== 'material.decidido' ? null : m.estado === 'recusado' ? { titulo: `Pedido recusado: ${m.nome}`, tipo: 'problema' } : { titulo: `Aprovado: ${m.nome}`, tipo: 'bem' };
  }
  if (r.alvos?.includes(q.eu)) return r.tipo === 'trabalho.criado' && !q.terreno ? { titulo: 'Trabalho novo para coordenar', tipo: 'trabalho' } : { titulo: (r.tarefas?.length ?? 1) > 1 ? `${r.tarefas!.length} tarefas novas para si` : 'Tarefa nova para si', tipo: 'tarefa' };
  if (r.mencoes?.includes(q.eu)) return { titulo: 'Comentário para si', tipo: 'comentario' };
  if (r.respondeA === q.eu) return { titulo: 'Resposta ao seu comentário', tipo: 'comentario' };
  if (r.volta && q.feita) return { titulo: 'Para corrigir', tipo: 'corrigir', urgente: true };
  if (r.para === 'verificada' && q.feita) return { titulo: 'Está bem feito', tipo: 'bem' };
  if (r.tipo === 'tarefa.instrucoes' && q.minha) return { titulo: 'Instruções novas', tipo: 'tarefa' };
  if (r.tipo === 'problema.estado' && q.minha) return { titulo: r.assunto!, tipo: 'tarefa' };
  if (r.tipo === 'trabalho.concluido' && q.chefia) return { titulo: 'Trabalho concluído', tipo: 'bem' };
  if (r.doc && (q.coordena || q.desenha)) {
    if (r.doc === 'alteracao' && r.tipo === 'doc.guardado') return { titulo: `Cliente pediu alteração: ${r.assunto}`, tipo: 'doc' };
    if (r.decisao === 'aprovado') return { titulo: `Aprovado: ${r.assunto}`, tipo: 'bem' };
    if (r.decisao === 'pendente' && q.coordena) return { titulo: `Para aprovar: ${r.assunto}`, tipo: 'doc' };
    if (r.tipo === 'doc.estado' && r.decisao === 'curso' && q.desenha) return { titulo: `Voltou a trabalho: ${r.assunto}`, tipo: 'doc' };
  }
  if (!q.coordena) return null;
  // Depois de verificada ou devolvida, já não há nada a fazer: sai da lista.
  if (r.para === 'pronta') return !q.porVer ? null : { titulo: 'Tarefa para verificar', tipo: 'pronta' };
  if (r.tipo === 'tarefa.nota' && r.audio) return { titulo: 'Recado de voz', tipo: 'voz' };
  return null;
}
const participa = (s: Estado, r: Registo, eu: string) => s.trabalhos[r.trabalhoId!].etapas.some(e => e.tarefas.some(x => x.resp === eu && x.estado !== 'verificada'));
