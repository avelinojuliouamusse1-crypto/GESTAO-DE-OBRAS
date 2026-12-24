import { DIAS_RISCO } from './calculos.ts';
import { diferenca } from './datas.ts';
import { acharTarefa } from './estado.ts';
import type { Estado, Evento, Material, Pessoa, Registo, Trabalho } from './tipos.ts';

export const UNIDADES = ['unidades', 'chapas', 'metros', 'm²', 'caixas', 'sacos', 'latas', 'kg', 'litros'];
/** Nome de um pedido feito só com fotografia ou voz, até a coordenação o identificar. */
export const POR_DIZER = 'Material por identificar';
const certo = (n: number) => Math.round(n * 1000) / 1000;
const texto = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const quantos = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && certo(v) > 0 && v <= 1e6;
const jaHa = (v: unknown) => v === undefined || v === 0 || quantos(v);

export const numero = (n: number) => certo(n).toLocaleString('pt-PT');
/** O que ainda tem de chegar: o necessário, menos o que já havia, menos o que foi entregue. */
export const emFalta = (m: Material) => m.precisa === null ? null : Math.max(0, certo(m.precisa - m.ha - m.entregue));
export const porDevolver = (m: Material) => certo(m.entregue - m.devolvido);
export type SituacaoMaterial = 'pedido' | 'recusado' | 'falta' | 'completo' | 'devolvido';
export const situacaoMaterial = (m: Material): SituacaoMaterial => m.estado !== 'aprovado' ? m.estado : emFalta(m)! > 0 ? 'falta' : m.entregue > 0 && !porDevolver(m) ? 'devolvido' : 'completo';
export const materiaisDe = (s: Estado, trabalhoId: string) => Object.values(s.materiais).filter(m => m.trabalhoId === trabalhoId);
/** Pedido por decidir ou material por chegar. */
export const porTratar = (m: Material) => ['pedido', 'falta'].includes(situacaoMaterial(m));
/** Falta material numa tarefa por acabar cujo prazo está perto ou já passou. */
export function ameacaPrazo(t: Trabalho, m: Material, dia: string) {
  const x = m.tarefaId ? acharTarefa(t, m.tarefaId)?.tarefa : null;
  return t.estado === 'activo' && !!x && !['pronta', 'verificada'].includes(x.estado) && porTratar(m) && diferenca(dia, x.prazo) <= DIAS_RISCO;
}

/** Pede quem trabalha na obra. Aprova quem a coordena, a direcção ou a administração. */
export function validarMaterial(s: Estado, ev: Evento, p: Pessoa, t: Trabalho, g: boolean): string | null {
  const d = ev.dados, participa = g || t.etapas.some(e => e.tarefas.some(x => x.resp === p.id));
  if (!participa) return 'Só quem está neste trabalho mexe nos materiais.';
  if (ev.tipo === 'material.pedido') {
    if (t.estado !== 'activo') return 'Este trabalho não está activo.';
    if (!texto(d.id, 80) || Object.hasOwn(s.materiais, d.id)) return 'Pedido repetido.';
    if (!['material', 'ferramenta'].includes(d.tipo) || !texto(d.nome, 120)) return 'Escreva o que é preciso.';
    if (d.precisa !== null && !quantos(d.precisa)) return 'Escreva a quantidade.';
    if (!UNIDADES.includes(d.unidade) || !jaHa(d.ha)) return 'Quantidade inválida.';
    return d.tarefaId && !acharTarefa(t, d.tarefaId) ? 'Esta tarefa não existe.' : null;
  }
  const m = Object.hasOwn(s.materiais, d.materialId) ? s.materiais[d.materialId] : null;
  if (!m || m.trabalhoId !== t.id) return 'Este pedido não existe.';
  if (ev.tipo === 'material.decidido') {
    if (!g) return 'Só quem coordena este trabalho aprova materiais.';
    if (t.estado !== 'activo') return 'Este trabalho não está activo.';
    if (d.para === 'recusado') return m.estado !== 'pedido' ? 'Este pedido já foi decidido.' : texto(d.nota, 2000) ? null : 'Escreva porque recusa.';
    if (d.para !== 'aprovado') return 'Decisão inválida.';
    if (m.estado === 'aprovado') return 'Este pedido já foi aprovado.';
    if (!texto(d.nome, 120) || d.nome.trim() === POR_DIZER) return 'Escreva qual é o material.';
    return !quantos(d.precisa) ? 'Escreva a quantidade.' : !UNIDADES.includes(d.unidade) || !jaHa(d.ha) ? 'Quantidade inválida.' : null;
  }
  if (ev.tipo === 'material.entregue') {
    if (m.estado !== 'aprovado') return 'Este pedido ainda não foi aprovado.';
    if (!quantos(d.qtd)) return 'Escreva a quantidade.';
    return certo(d.qtd) > emFalta(m)! ? emFalta(m) ? `Só faltam ${numero(emFalta(m)!)}.` : 'Já foi tudo entregue.' : null;
  }
  if (ev.tipo === 'material.devolvido') {
    if (!quantos(d.qtd)) return 'Escreva a quantidade.';
    return certo(d.qtd) > porDevolver(m) ? porDevolver(m) ? `Só há ${numero(porDevolver(m))} por devolver.` : 'Não há nada por devolver.' : null;
  }
  if (ev.tipo === 'material.removido') {
    if (m.estado === 'aprovado') return 'Este pedido já foi aprovado. Fica no histórico.';
    return g || m.por === p.id ? null : 'Só quem pediu ou quem coordena retira este pedido.';
  }
  return 'Acção desconhecida.';
}
export function aplicarMaterial(s: Estado, ev: Evento, r: Registo, gere: boolean) {
  const d = ev.dados, com = (n: number, m: Material) => `${numero(n)} ${m.unidade}, ${m.nome}`;
  if (ev.tipo === 'material.pedido') {
    const m: Material = { id: d.id, trabalhoId: d.trabalhoId, tarefaId: d.tarefaId ?? null, tipo: d.tipo, nome: d.nome.trim(), unidade: d.unidade, precisa: d.precisa === null ? null : certo(d.precisa), ha: certo(d.ha ?? 0), entregue: 0, devolvido: 0,
      // Quem pode aprovar não precisa de aprovar o seu próprio pedido.
      estado: gere && d.precisa !== null && d.nome.trim() !== POR_DIZER ? 'aprovado' : 'pedido', por: ev.pessoa, hora: ev.hora, nota: d.nota ?? '', fotos: d.fotos ?? [], ...(d.audio ? { audio: d.audio } : {}), decidido: null, resposta: '' };
    if (m.estado === 'aprovado') m.decidido = { por: ev.pessoa, hora: ev.hora };
    s.materiais[m.id] = m; r.material = m.id; r.assunto = m.nome; r.texto = `Pediu ${m.precisa === null ? m.nome : com(m.precisa, m)}`; r.comProblema = !!d.comProblema; return;
  }
  const m = s.materiais[d.materialId]; r.material = m.id; r.tarefaId = m.tarefaId;
  if (ev.tipo === 'material.decidido') {
    if (d.para === 'aprovado') { Object.assign(m, { nome: d.nome.trim(), unidade: d.unidade, precisa: certo(d.precisa), ha: certo(d.ha ?? 0), resposta: '' }); r.texto = `Aprovou ${com(m.precisa!, m)}`; }
    else { m.resposta = d.nota.trim(); r.texto = `Recusou o pedido: ${m.nome}`; }
    m.estado = d.para; m.decidido = { por: ev.pessoa, hora: ev.hora };
  } else if (ev.tipo === 'material.entregue') { m.entregue = certo(m.entregue + d.qtd); r.texto = `Entregue: ${com(d.qtd, m)}`; }
  else if (ev.tipo === 'material.devolvido') { m.devolvido = certo(m.devolvido + d.qtd); r.texto = `Devolvido: ${com(d.qtd, m)}`; }
  else { delete s.materiais[m.id]; r.texto = `Retirou o pedido: ${m.nome}`; }
  r.assunto = m.nome;
}
