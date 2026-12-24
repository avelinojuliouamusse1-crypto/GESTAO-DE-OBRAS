import { curta, diferenca, somar } from './datas.ts';
import { aplicarDisponibilidade, validarDisponibilidade } from './disponibilidade.ts';
import { aplicarMaterial, validarMaterial } from './materiais.ts';
import { MODELOS } from './modelos.ts';
import { ESTADOS_DOC, ESTADOS_PROBLEMA, ESTADOS_TAREFA, IMOVEIS, PRIORIDADES, TONS, TIPOLOGIAS, TIPOS_DOC, type Doc, type Estado, type Etiqueta, type Etapa, type Evento, type Ficha, type Pessoa, type Papel, type Registo, type Tarefa, type Trabalho } from './tipos.ts';

export const ETIQUETAS: Etiqueta[] = [
  { id: 'material', nome: 'Material em falta', tom: 'carvao' }, { id: 'aprovacao', nome: 'Aguarda aprovação', tom: 'rosa' }, { id: 'cliente', nome: 'Cliente', tom: 'rosa' },
  { id: 'instalacao', nome: 'Instalação', tom: 'cinza' }, { id: 'acabamento', nome: 'Acabamento', tom: 'cinza' },
];
const simples = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
/** Nomes que já são estados ou prioridades. Uma etiqueta igual confundia. */
const RESERVADOS = [...Object.values(ESTADOS_TAREFA), ...Object.values(PRIORIDADES), 'Bloqueado', 'Concluída', 'Concluído', 'Em revisão', 'Em execução', 'Por iniciar', 'Atrasada'].map(simples);
/** Pontos a conferir que contam, com a posição original. */
export const pontos = (x: Tarefa) => x.lista.map((p, i) => ({ ...p, i })).filter(p => !p.retirado);

export const estadoVazio = (): Estado => ({
  pessoas: {}, modelos: Object.fromEntries(MODELOS.map(m => [m.id, m])), etiquetas: Object.fromEntries(ETIQUETAS.map(x => [x.id, x])), trabalhos: {}, problemas: {}, removidos: {}, registos: [], mensagens: [], materiais: {}, disponibilidades: {},
});

export function acharTarefa(t: Trabalho | undefined, id: string): { etapa: Etapa; tarefa: Tarefa } | null {
  for (const etapa of t?.etapas ?? []) for (const tarefa of etapa.tarefas) if (tarefa.id === id) return { etapa, tarefa };
  return null;
}
export const etapaFeita = (e: Etapa) => e.tarefas.every(x => x.estado === 'verificada');
/** Etapa anterior que ainda trava esta, se houver. */
export function travadaPor(t: Trabalho, etapaId: string): Etapa | null {
  for (const e of t.etapas) {
    if (e.id === etapaId) return null;
    if (e.trava && !e.libertada && !etapaFeita(e)) return e;
  }
  return null;
}
export const gere = (p: Pessoa | undefined, t: Trabalho) =>
  !!p && (p.papel === 'admin' || p.papel === 'direccao' || (p.papel === 'coordenador' && t.coord === p.id));
/** Quem pode coordenar trabalhos: direcção, administração e coordenação. */
export const chefia = (p: { papel: Papel }) => ['admin', 'direccao', 'coordenador'].includes(p.papel);
export const participaEm = (t: Trabalho, id: string) => t.etapas.some(e => e.tarefas.some(x => x.resp === id || x.feitaPor === id));
/** Quem mexe na ficha do cliente e nos documentos: quem coordena e quem desenha o projecto. */
export const desenha = (p: Pessoa | undefined, t: Trabalho) => gere(p, t) || (p?.papel === 'projectista' && participaEm(t, p.id));
/** Quem pode ser chamado num comentário: quem coordena ou trabalha no projecto. */
export const podeSerChamada = (s: Estado, t: Trabalho, id: string) => { const p = s.pessoas[id]; return !!p?.activa && (chefia(p) || participaEm(t, id)); };
/** Quem conversa sobre um trabalho: quem o coordena, quem lá trabalha e quem já escreveu. */
export const membros = (s: Estado, t: Trabalho) => [...new Set([t.coord, ...t.etapas.flatMap(e => e.tarefas.flatMap(x => [x.resp, x.feitaPor])), ...s.mensagens.filter(m => m.trabalhoId === t.id).map(m => m.pessoa)])].filter((id): id is string => !!id && !!s.pessoas[id]?.activa);
export const podeConversar = (p: Pessoa | undefined, t: Trabalho) => !!p?.activa && (gere(p, t) || participaEm(t, p.id));
/** Por acabar e marcada como prioritária. Depois de entregue, deixa de chamar a atenção. */
export const prioritaria = (x: Tarefa) => x.prioridade !== 'normal' && x.estado !== 'pronta' && x.estado !== 'verificada';
const curto = (v: unknown, max = 80) => v === undefined || (typeof v === 'string' && v.length <= max);
export const fichaVazia = (): Ficha => ({ telefone: '', email: '', imovel: '', tipologia: '', quer: '', precisa: '', tem: null });
const valorOk = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e11);
const ficheiroOk = (f: any) => f && typeof f.id === 'string' && /^[\w.:-]{1,80}$/.test(f.id) && txt(f.nome, 160) && ['jpg', 'pdf', 'dwg', 'dxf', 'skp'].includes(f.ext) && Number.isFinite(f.tam) && f.tam >= 0;
const txt = (v: unknown, max = 2000) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const diaOk = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const fotosOk = (v: unknown) => v === undefined || (Array.isArray(v) && v.length <= 12 && v.every(x => typeof x === 'string' && /^[\w.:-]{1,80}$/.test(x)));

/** Devolve o motivo da recusa, ou null se a acção é permitida. Corre no telemóvel e outra vez no servidor. */
export function validar(s: Estado, ev: Evento): string | null {
  const d = ev.dados;
  if (!d || typeof d !== 'object') return 'Registo sem dados.';
  if (!txt(ev.hora, 40) || Number.isNaN(Date.parse(ev.hora))) return 'Registo sem hora válida.';
  if (!fotosOk(d.fotos)) return 'Fotografias inválidas.';
  if (d.audio !== undefined && (typeof d.audio !== 'string' || !/^[\w.:-]{1,80}$/.test(d.audio))) return 'Gravação inválida.';
  if (d.nota !== undefined && (typeof d.nota !== 'string' || d.nota.length > 2000)) return 'Texto demasiado longo.';

  if (ev.tipo === 'pessoa.guardada') {
    const n = d.pessoa;
    if (!n || !txt(n.id, 80) || !txt(n.nome, 80) || !['admin', 'direccao', 'coordenador', 'projectista', 'tecnico'].includes(n.papel) || typeof n.activa !== 'boolean') return 'Faltam dados da pessoa.';
    if (n.limite !== undefined && (!Number.isInteger(n.limite) || n.limite < 1 || n.limite > 20)) return 'O limite de tarefas em curso vai de 1 a 20.';
    if (!curto(n.contacto, 40) || !curto(n.posicao)) return 'O contacto ou a posição têm texto a mais.';
    const existentes = Object.values(s.pessoas);
    if (!existentes.length) return n.papel === 'admin' && n.activa ? null : 'A primeira pessoa tem de ser da administração.';
    const quem = s.pessoas[ev.pessoa];
    if (!quem?.activa || !['admin', 'direccao'].includes(quem.papel)) return 'Só a direcção ou a administração gere pessoas.';
    const restam = existentes.some(x => x.id !== n.id && x.activa && x.papel === 'admin') || (n.activa && n.papel === 'admin');
    return restam ? null : 'Tem de ficar pelo menos uma pessoa na administração.';
  }

  const p = s.pessoas[ev.pessoa];
  if (!p || !p.activa) return 'Esta pessoa não está activa.';

  if (ev.tipo === 'disponibilidade.comunicada') return validarDisponibilidade(s, ev, p);
  if (ev.tipo === 'perfil.guardado') {
    const c = d.campos ?? {};
    if (!s.pessoas[d.pessoaId]) return 'Esta pessoa não existe.';
    if (d.pessoaId !== p.id && !['admin', 'direccao'].includes(p.papel)) return 'Só pode mudar o seu próprio perfil.';
    if (Object.keys(c).some(k => !['foto', 'contacto'].includes(k)) || !curto(c.contacto, 40) || ('foto' in c && c.foto !== null) || (d.fotos?.length ?? 0) > 1) return 'Alteração inválida.';
    return Object.keys(c).length || d.fotos?.length ? null : 'Não há nada para guardar.';
  }
  if (ev.tipo === 'etiqueta.guardada' || ev.tipo === 'etiqueta.removida') {
    if (!['admin', 'direccao'].includes(p.papel)) return 'Só a direcção ou a administração gere etiquetas.';
    if (ev.tipo === 'etiqueta.removida') return s.etiquetas[d.etiquetaId] ? null : 'Esta etiqueta não existe.';
    const e = d.etiqueta;
    if (!e || !txt(e.id, 80) || !txt(e.nome, 24) || !(e.tom in TONS)) return 'A etiqueta precisa de um nome curto.';
    if (RESERVADOS.includes(simples(e.nome))) return 'Esse nome já é um estado ou uma prioridade. Escolha outro.';
    if (Object.values(s.etiquetas).some(x => x.id !== e.id && simples(x.nome) === simples(e.nome))) return 'Já há uma etiqueta com esse nome.';
    return !s.etiquetas[e.id] && Object.keys(s.etiquetas).length >= 12 ? 'Já há 12 etiquetas. Remova uma antes de juntar outra.' : null;
  }

  if (ev.tipo === 'modelo.guardado') {
    const m = d.modelo;
    if (!chefia(p)) return 'Só a coordenação ou a direcção altera modelos.';
    if (!m || !txt(m.id, 80) || !txt(m.nome, 80) || !['interiores', 'pedras', 'construcao'].includes(m.area)) return 'O modelo precisa de nome e área.';
    if (!Array.isArray(m.etapas) || !m.etapas.length) return 'O modelo precisa de pelo menos uma etapa.';
    for (const e of m.etapas) {
      if (!txt(e?.nome, 120)) return 'Há uma etapa sem nome.';
      if (!Number.isInteger(e.dias) || e.dias < 1 || e.dias > 365) return `A etapa "${e.nome}" precisa de uma duração entre 1 e 365 dias.`;
      if (!Array.isArray(e.tarefas) || !e.tarefas.length || e.tarefas.some((t: any) => !txt(t?.nome, 200))) return `A etapa "${e.nome}" precisa de pelo menos uma tarefa com nome.`;
    }
    return null;
  }

  if (ev.tipo === 'modelo.removido') {
    if (!chefia(p)) return 'Só a coordenação ou a direcção altera modelos.';
    if (!s.modelos[d.modeloId]) return 'Este modelo não existe.';
    return Object.keys(s.modelos).length > 1 ? null : 'Tem de ficar pelo menos um modelo.';
  }

  if (ev.tipo === 'trabalho.reposto') {
    const x = s.removidos[d.trabalhoId];
    return !x ? 'Este trabalho não está removido.' : gere(p, x.trabalho) ? null : 'Só quem coordena este trabalho faz esta alteração.';
  }

  if (ev.tipo === 'trabalho.criado') {
    const t = d.trabalho;
    if (!chefia(p)) return 'Só a coordenação ou a direcção cria trabalhos.';
    if (!t || !txt(t.id, 80) || !txt(t.nome, 120) || !txt(t.cliente, 120)) return 'Escreva o nome do trabalho e o cliente.';
    if (s.trabalhos[t.id] || s.removidos[t.id]) return 'Este trabalho já existe.';
    if (!['interiores', 'pedras', 'construcao'].includes(t.area) || !diaOk(t.inicio) || !diaOk(t.entrega)) return 'Escolha a área e a data de início.';
    if (!s.pessoas[t.coord] || !chefia(s.pessoas[t.coord])) return 'Escolha quem coordena.';
    if (!Array.isArray(t.etapas) || !t.etapas.length || t.etapas.some((e: any) => !txt(e?.id, 80) || !txt(e.nome, 120) || !diaOk(e.inicio) || !diaOk(e.fim) || !Array.isArray(e.tarefas) || !e.tarefas.length)) return 'O trabalho precisa de pelo menos uma etapa com tarefas.';
    return null;
  }

  if (ev.tipo === 'problema.estado') {
    const pr = s.problemas[d.problemaId];
    if (!pr) return 'Este problema não existe.';
    const t = s.trabalhos[pr.trabalhoId];
    const tarefa = pr.tarefaId ? acharTarefa(t, pr.tarefaId)?.tarefa : null;
    if (!gere(p, t) && !(d.para === 'resolvido' && tarefa?.resp === p.id)) return 'Só quem coordena este trabalho trata do problema.';
    if (pr.estado === 'fechado') return 'Este problema já está fechado.';
    if (!['resolucao', 'resolvido', 'fechado', 'aberto'].includes(d.para)) return 'Estado inválido.';
    if (d.para === 'resolvido' && !txt(d.nota)) return 'Escreva como ficou resolvido.';
    if (d.para === 'fechado' && pr.estado !== 'resolvido') return 'Primeiro marque como resolvido.';
    if (d.para === 'fechado' && pr.resolvidoPor === p.id && p.papel === 'tecnico') return 'Quem resolve não fecha o próprio problema.';
    return null;
  }

  if (ev.tipo === 'problema.removido') {
    const pr = s.problemas[d.problemaId];
    if (!pr || pr.retirado) return 'Este problema não existe.';
    if (pr.estado !== 'aberto') return 'Este problema já está a ser tratado. Fica no histórico.';
    return pr.por === p.id || gere(p, s.trabalhos[pr.trabalhoId]) ? null : 'Só quem comunicou ou quem coordena retira este problema.';
  }

  const t = s.trabalhos[d.trabalhoId];
  if (!t) return s.removidos[d.trabalhoId] ? 'Este trabalho foi removido.' : 'Este trabalho não existe.';
  const g = gere(p, t);
  if (ev.tipo.startsWith('material.')) return validarMaterial(s, ev, p, t, g);

  if (ev.tipo === 'mensagem.enviada') {
    if (!podeConversar(p, t)) return 'Só conversa aqui quem trabalha nesta actividade ou a coordena.';
    if (d.tarefaId && !acharTarefa(t, d.tarefaId)) return 'Esta tarefa não existe.';
    return txt(d.nota) || d.fotos?.length || d.audio ? null : 'Escreva uma mensagem.';
  }
  if (ev.tipo === 'mensagem.retirada') {
    const m = s.mensagens.find(x => x.id === d.mensagemId && x.trabalhoId === t.id);
    return !m || m.retirada ? 'Esta mensagem já não existe.' : m.pessoa === p.id ? null : 'Só quem escreveu apaga a mensagem.';
  }

  if (ev.tipo === 'problema.aberto') {
    if (!txt(d.id, 80) || s.problemas[d.id]) return 'Problema repetido.';
    if (!txt(d.tipo, 80)) return 'Escolha o tipo de problema.';
    if (d.tarefaId && !acharTarefa(t, d.tarefaId)) return 'Esta tarefa não existe.';
    if (d.bloqueia && !d.tarefaId) return 'Escolha a tarefa que está parada.';
    if (d.bloqueia && acharTarefa(t, d.tarefaId)!.tarefa.estado === 'verificada') return 'Esta tarefa já foi verificada.';
    const participa = t.etapas.some(e => e.tarefas.some(x => x.resp === p.id));
    return g || participa ? null : 'Só quem está neste trabalho comunica problemas.';
  }
  if (ev.tipo === 'cliente.guardado' || ev.tipo.startsWith('doc.')) {
    if (!desenha(p, t)) return 'Só quem coordena ou desenha este projecto altera estes dados.';
    if (ev.tipo === 'cliente.guardado') {
      const c = d.campos ?? {};
      for (const [k, v] of Object.entries(c)) {
        if (k === 'tem') { if (!valorOk(v)) return 'Escreva o valor só com algarismos.'; }
        else if (!['telefone', 'email', 'imovel', 'tipologia', 'quer', 'precisa'].includes(k) || typeof v !== 'string' || v.length > (['quer', 'precisa'].includes(k) ? 2000 : 120)) return 'Alteração inválida.';
      }
      if (c.imovel && !IMOVEIS.includes(c.imovel)) return 'Escolha o tipo de imóvel.';
      return c.tipologia && !TIPOLOGIAS.includes(c.tipologia) ? 'Escolha a tipologia.' : null;
    }
    const doc = t.docs.find(x => x.id === d.docId);
    if (ev.tipo === 'doc.guardado') {
      if (!txt(d.docId, 80) || !(d.tipo in TIPOS_DOC) || !txt(d.titulo, 120)) return 'Escreva um título.';
      if (doc && doc.tipo !== d.tipo) return 'O tipo de documento não muda.';
      if (!Array.isArray(d.ficheiros) || d.ficheiros.length > 12 || !d.ficheiros.every(ficheiroOk)) return 'Junte no máximo 12 ficheiros.';
      if (!valorOk(d.valor ?? null)) return 'Escreva o valor só com algarismos.';
      if (!d.ficheiros.length && !txt(d.nota) && !d.valor) return 'Junte um ficheiro ou escreva uma nota.';
      return doc?.estado === 'aprovado' && !g ? 'Este documento já foi aprovado. Peça à coordenação para o reabrir.' : null;
    }
    if (!doc) return 'Este documento não existe.';
    if (ev.tipo === 'doc.estado') {
      if (!(d.para in ESTADOS_DOC) || d.para === doc.estado) return 'O documento já está nesse estado.';
      if (d.para === 'aprovado' && !g) return 'Só a coordenação ou a direcção aprova.';
      return doc.estado === 'aprovado' && !g ? 'Só a coordenação ou a direcção reabre o que foi aprovado.' : null;
    }
    if (ev.tipo === 'doc.removido') return g || (doc.por === p.id && doc.estado !== 'aprovado') ? null : 'Só quem juntou o documento ou a coordenação o remove.';
    return 'Acção desconhecida.';
  }
  if (ev.tipo.startsWith('trabalho.')) {
    // Quem desenha pode corrigir o nome do cliente e o local, mais nada.
    const sociais = ev.tipo === 'trabalho.editado' && desenha(p, t) && Object.keys(d.campos ?? {}).every(k => ['cliente', 'local'].includes(k));
    if (!g && !sociais) return 'Só quem coordena este trabalho faz esta alteração.';
    if (ev.tipo === 'trabalho.editado') {
      const c = d.campos ?? {};
      if (Object.keys(c).some(k => !['nome', 'cliente', 'local', 'coord', 'refPrimavera', 'refSite'].includes(k) || typeof c[k] !== 'string' || c[k].length > 200)) return 'Alteração inválida.';
      if ('nome' in c && !txt(c.nome)) return 'O trabalho precisa de nome.';
      if ('cliente' in c && !txt(c.cliente)) return 'O trabalho precisa de cliente.';
      if ('coord' in c && (!s.pessoas[c.coord] || !chefia(s.pessoas[c.coord]))) return 'Escolha quem coordena.';
      return null;
    }
    if (ev.tipo === 'trabalho.removido') return null;
    if (ev.tipo === 'trabalho.suspenso') return t.estado !== 'activo' ? 'Este trabalho não está activo.' : txt(d.nota) ? null : 'Escreva porque fica suspenso.';
    if (ev.tipo === 'trabalho.retomado') return t.estado === 'suspenso' ? null : 'Este trabalho não está suspenso.';
    if (ev.tipo === 'trabalho.concluido') {
      if (t.estado !== 'activo') return 'Este trabalho não está activo.';
      if (!t.etapas.every(etapaFeita)) return 'Ainda há tarefas por verificar.';
      return Object.values(s.problemas).some(x => x.trabalhoId === t.id && ['aberto', 'resolucao'].includes(x.estado)) ? 'Ainda há problemas por resolver.' : null;
    }
    return 'Acção desconhecida.';
  }

  if (ev.tipo === 'registo.ouvido') {
    const x = s.registos.find(r => r.id === d.registoId);
    if (!g) return 'Só quem coordena este trabalho marca o recado como ouvido.';
    return x?.audio && !x.ouvido && x.trabalhoId === t.id ? null : 'Este recado já foi ouvido ou retirado.';
  }
  if (t.estado === 'suspenso') return 'Este trabalho está suspenso.';
  if (t.estado === 'concluido') return 'Este trabalho já está concluído.';

  if (ev.tipo === 'etapa.prazo' || ev.tipo === 'etapa.libertada') {
    if (!g) return 'Só quem coordena este trabalho faz esta alteração.';
    const e = t.etapas.find(x => x.id === d.etapaId);
    if (!e) return 'Esta etapa não existe.';
    if (!txt(d.nota)) return 'Escreva o motivo.';
    if (ev.tipo === 'etapa.libertada') return e.trava && !e.libertada ? null : 'Esta etapa não está a travar.';
    return diaOk(d.fim) && d.fim >= e.inicio ? null : 'A data tem de ser igual ou posterior ao início da etapa.';
  }
  if (ev.tipo === 'tarefas.atribuidas') {
    if (!g) return 'Só quem coordena este trabalho distribui tarefas.';
    if (!s.pessoas[d.resp]?.activa) return 'Escolha a pessoa.';
    if (!Array.isArray(d.tarefas) || !d.tarefas.length || d.tarefas.length > 200 || new Set(d.tarefas).size !== d.tarefas.length) return 'Escolha pelo menos uma tarefa.';
    const l = d.tarefas.map((x: string) => acharTarefa(t, x)?.tarefa);
    return l.some((x: any) => !x) ? 'Uma das tarefas já não existe.' : l.some((x: any) => ['pronta', 'verificada'].includes(x.estado)) ? 'Uma das tarefas já foi entregue.' : null;
  }
  if (ev.tipo === 'tarefa.criada') {
    if (!g) return 'Só quem coordena este trabalho cria tarefas.';
    if (!t.etapas.some(e => e.id === d.etapaId)) return 'Esta etapa não existe.';
    if (!txt(d.tarefa?.id, 80) || !txt(d.tarefa.nome, 200) || !diaOk(d.tarefa.prazo)) return 'Escreva a tarefa e o prazo.';
    if (d.tarefa.instrucoes !== undefined && (typeof d.tarefa.instrucoes !== 'string' || d.tarefa.instrucoes.length > 1000)) return 'Instruções demasiado longas.';
    if (d.tarefa.lista !== undefined && (!Array.isArray(d.tarefa.lista) || d.tarefa.lista.length > 30 || !d.tarefa.lista.every((x: any) => txt(x, 200)))) return 'Lista inválida.';
    return acharTarefa(t, d.tarefa.id) ? 'Esta tarefa já existe.' : null;
  }

  const alvo = acharTarefa(t, d.tarefaId);
  if (!alvo) return 'Esta tarefa não existe.';
  const { tarefa, etapa } = alvo;
  if (ev.tipo === 'tarefa.removida') {
    if (!g) return 'Só quem coordena este trabalho remove tarefas.';
    if (tarefa.estado !== 'fazer' || tarefa.vezesDevolvida || tarefa.temFoto) return 'Esta tarefa já começou. Fica no histórico.';
    if (Object.values(s.problemas).some(x => x.tarefaId === tarefa.id && !x.retirado && ['aberto', 'resolucao'].includes(x.estado))) return 'Primeiro resolva o problema desta tarefa.';
    if (etapa.tarefas.length === 1 && t.etapas.length === 1) return 'O trabalho precisa de pelo menos uma tarefa.';
    return etapa.trava && !txt(d.nota) ? 'Esta etapa protege as seguintes. Escreva o motivo.' : null;
  }
  if (ev.tipo === 'registo.retirado') {
    const x = s.registos.find(r => r.id === d.registoId);
    if (!x || x.retirado || x.tipo !== 'tarefa.nota' || x.tarefaId !== tarefa.id) return 'Este registo não se retira.';
    if (!g && x.pessoa !== p.id) return 'Só quem enviou ou quem coordena retira este registo.';
    return ['pronta', 'verificada'].includes(tarefa.estado) ? 'A tarefa já foi entregue. O registo fica como prova.' : null;
  }
  if (ev.tipo === 'tarefa.instrucoes') {
    if (!g) return 'Só quem coordena este trabalho dá instruções.';
    if (typeof d.instrucoes !== 'string' || d.instrucoes.length > 1000) return 'Instruções demasiado longas.';
    if (!Array.isArray(d.manter) || d.manter.some((x: any) => !tarefa.referencias.includes(x))) return 'Fotografias inválidas.';
    return d.manter.length + (d.fotos?.length ?? 0) > 6 ? 'Junte no máximo 6 fotografias.' : null;
  }
  if (ev.tipo === 'tarefa.editada') {
    if (!g) return 'Só quem coordena este trabalho altera tarefas.';
    const c = d.campos ?? {};
    if (Object.keys(c).some(k => !['resp', 'prazo', 'nome', 'prioridade', 'etiquetas'].includes(k))) return 'Alteração inválida.';
    if ('prioridade' in c && !(c.prioridade in PRIORIDADES)) return 'Prioridade inválida.';
    if ('etiquetas' in c && (!Array.isArray(c.etiquetas) || c.etiquetas.length > 4 || c.etiquetas.some((x: any) => !s.etiquetas[x]))) return 'Escolha até 4 etiquetas da lista.';
    if (c.resp && !s.pessoas[c.resp]?.activa) return 'Esta pessoa não está activa.';
    if ('prazo' in c && !diaOk(c.prazo)) return 'Data inválida.';
    return 'nome' in c && !txt(c.nome, 200) ? 'A tarefa precisa de nome.' : null;
  }
  if (ev.tipo === 'tarefa.lista') {
    if (!g) return 'Só quem coordena este trabalho altera a lista.';
    if (['pronta', 'verificada'].includes(tarefa.estado)) return 'A tarefa já foi entregue. A lista não muda.';
    if (d.retirar !== undefined) return tarefa.lista[d.retirar] && !tarefa.lista[d.retirar].retirado ? null : 'Este ponto já não existe.';
    if (!Array.isArray(d.juntar) || !d.juntar.length || !d.juntar.every((x: any) => txt(x, 200))) return 'Escreva o que é preciso conferir.';
    return pontos(tarefa).length + d.juntar.length > 30 ? 'A lista fica com pontos a mais. O máximo é 30.' : null;
  }
  const meu = tarefa.resp === p.id, participa = t.etapas.some(e => e.tarefas.some(x => x.resp === p.id || x.feitaPor === p.id));
  // Uma foto tirada sem rede continua a valer, mesmo que a tarefa tenha entretanto mudado de mãos.
  if (ev.tipo === 'tarefa.nota') {
    if (d.mencoes !== undefined && (!Array.isArray(d.mencoes) || d.mencoes.length > 5 || !d.mencoes.every((x: any) => podeSerChamada(s, t, x)))) return 'Só pode chamar quem está neste trabalho ou o coordena.';
    if (d.resposta !== undefined && !s.registos.some(r => r.id === d.resposta && r.tarefaId === tarefa.id && r.tipo === 'tarefa.nota')) return 'O comentário a que responde não existe.';
  }
  // Quem foi chamado para um comentário pode responder, mesmo que não coordene o trabalho.
  const chamado = s.registos.some(r => r.tarefaId === tarefa.id && r.mencoes?.includes(p.id));
  if (ev.tipo === 'tarefa.nota' && (g || participa || chamado)) return txt(d.nota) || d.fotos?.length || d.audio ? null : 'Escreva uma nota ou junte uma fotografia.';
  if (!g && !meu) return 'Esta tarefa não lhe está atribuída.';
  if (ev.tipo === 'tarefa.marca') {
    if (tarefa.estado === 'verificada') return 'Esta tarefa já foi verificada.';
    return tarefa.lista[d.item] && !tarefa.lista[d.item].retirado && ['feito', 'falha', 'na', null].includes(d.marca) ? null : 'Ponto inválido.';
  }
  if (ev.tipo === 'tarefa.estado') {
    const para = d.para;
    if (d.executante && (!g || !s.pessoas[d.executante])) return 'Só quem coordena regista em nome de outra pessoa.';
    if (tarefa.estado === 'bloqueada') return 'Primeiro resolva o problema que bloqueia esta tarefa.';
    if (para === 'verificada') {
      if (!g) return 'Só quem coordena este trabalho verifica.';
      if (tarefa.estado !== 'pronta') return 'Só se verifica uma tarefa pronta.';
      return tarefa.feitaPor === p.id ? 'Quem fez a tarefa não a pode verificar. Peça a outra pessoa da coordenação ou direcção.' : null;
    }
    if (tarefa.estado === 'verificada' && !g) return 'Esta tarefa já foi verificada.';
    if (para === 'curso') {
      if (tarefa.estado === 'curso') return 'Esta tarefa já está em curso.';
      if (['pronta', 'verificada'].includes(tarefa.estado) && tarefa.feitaPor !== p.id && !txt(d.nota) && !d.audio) return 'Escreva o que falta corrigir.';
    } else if (para === 'pronta') {
      if (['pronta', 'verificada'].includes(tarefa.estado)) return 'Esta tarefa já está pronta.';
      if (tarefa.foto && !tarefa.temFoto && !d.fotos?.length) return 'Esta tarefa precisa de uma fotografia.';
      if (pontos(tarefa).some(x => x.marca === null)) return 'Falta responder a pontos da lista.';
      if (pontos(tarefa).some(x => x.marca === 'falha')) return 'Há um ponto com falha. Corrija-o ou comunique um problema.';
    } else return 'Estado inválido.';
    const trava = travadaPor(t, etapa.id);
    return trava ? `Primeiro tem de ser verificada a etapa "${trava.nome}".` : null;
  }
  return 'Acção desconhecida.';
}

/** Aplica uma acção já validada. Altera e devolve o próprio estado. */
export function aplicar(s: Estado, ev: Evento, pendente = false): Estado {
  const d = ev.dados;
  if (ev.tipo === 'mensagem.enviada') { s.mensagens.push({ id: ev.id, seq: ev.seq, trabalhoId: d.trabalhoId, tarefaId: d.tarefaId ?? null, pessoa: ev.pessoa, hora: ev.hora, recebido: ev.recebido, texto: (d.nota ?? '').trim(), fotos: d.fotos ?? [], ...(d.audio ? { audio: d.audio } : {}), pendente }); return s; }
  if (ev.tipo === 'mensagem.retirada') { const m = s.mensagens.find(x => x.id === d.mensagemId); if (m) Object.assign(m, { retirada: true, texto: '', fotos: [], audio: undefined }); return s; }
  const r: Registo = {
    id: ev.id, pessoa: ev.pessoa, hora: ev.hora, recebido: ev.recebido, texto: '', nota: d.nota ?? '', fotos: d.fotos ?? [],
    trabalhoId: d.trabalhoId ?? null, tarefaId: d.tarefaId ?? null, tipo: ev.tipo, ...(d.audio ? { audio: d.audio } : {}), pendente, cruzado: false,
  };
  const nome = (id: string | null) => (id && s.pessoas[id]?.nome) || 'ninguém';
  const t = s.trabalhos[d.trabalhoId];
  const tarefa = d.tarefaId ? acharTarefa(t, d.tarefaId)?.tarefa : undefined;

  const presasAntes = t && ['tarefa.estado', 'etapa.libertada'].includes(ev.tipo) ? presas(t) : null;

  switch (ev.tipo) {
    case 'pessoa.guardada':
      r.texto = `${s.pessoas[d.pessoa.id] ? 'Alterou os dados de' : 'Adicionou'} ${d.pessoa.nome}`;
      // A fotografia muda só no perfil: guardar os outros dados não a apaga.
      s.pessoas[d.pessoa.id] = { cargo: '', equipa: '', ...d.pessoa, foto: s.pessoas[d.pessoa.id]?.foto ?? null }; break;
    case 'perfil.guardado': Object.assign(s.pessoas[d.pessoaId], d.campos, d.fotos?.length ? { foto: d.fotos[0] } : {}); r.texto = d.pessoaId === ev.pessoa ? 'Actualizou o seu perfil' : `Actualizou o perfil de ${nome(d.pessoaId)}`; r.fotos = []; break;
    case 'modelo.guardado':
      r.texto = `${s.modelos[d.modelo.id] ? 'Alterou' : 'Criou'} o modelo ${d.modelo.nome}`;
      s.modelos[d.modelo.id] = structuredClone(d.modelo); break;
    case 'etiqueta.guardada': r.texto = `${s.etiquetas[d.etiqueta.id] ? 'Alterou' : 'Criou'} a etiqueta ${d.etiqueta.nome.trim()}`; s.etiquetas[d.etiqueta.id] = { id: d.etiqueta.id, nome: d.etiqueta.nome.trim(), tom: d.etiqueta.tom }; break;
    case 'etiqueta.removida':
      r.texto = `Removeu a etiqueta ${s.etiquetas[d.etiquetaId].nome}`; delete s.etiquetas[d.etiquetaId];
      for (const x of [...Object.values(s.trabalhos), ...Object.values(s.removidos).map(y => y.trabalho)].flatMap(y => y.etapas.flatMap(e => e.tarefas))) x.etiquetas = x.etiquetas.filter(y => y !== d.etiquetaId);
      break;
    case 'modelo.removido': r.texto = `Removeu o modelo ${s.modelos[d.modeloId].nome}`; delete s.modelos[d.modeloId]; break;
    case 'trabalho.removido': {
      const problemas = Object.values(s.problemas).filter(x => x.trabalhoId === t.id);
      problemas.forEach(x => { delete s.problemas[x.id]; });
      s.removidos[t.id] = { trabalho: t, problemas, por: ev.pessoa, hora: ev.hora };
      delete s.trabalhos[t.id]; r.texto = `Removeu o trabalho "${t.nome}"`; break;
    }
    case 'trabalho.reposto': {
      const x = s.removidos[d.trabalhoId]; s.trabalhos[d.trabalhoId] = x.trabalho; x.problemas.forEach(y => { s.problemas[y.id] = y; });
      delete s.removidos[d.trabalhoId]; r.texto = 'Repôs o trabalho'; break;
    }
    case 'tarefa.removida': {
      const { etapa } = acharTarefa(t, d.tarefaId)!;
      etapa.tarefas = etapa.tarefas.filter(x => x.id !== d.tarefaId);
      if (!etapa.tarefas.length) { t.etapas = t.etapas.filter(x => x !== etapa); t.entrega = t.etapas.reduce((m, x) => x.fim > m ? x.fim : m, ''); }
      r.texto = `Removeu a tarefa "${tarefa!.nome}"`; break;
    }
    case 'registo.retirado': {
      const x = s.registos.find(y => y.id === d.registoId)!;
      Object.assign(x, { retirado: true, nota: '', fotos: [], audio: undefined });
      // A fotografia retirada deixa de contar como prova.
      tarefa!.temFoto = s.registos.reduce((tem, y) => y.tarefaId !== d.tarefaId || !['tarefa.nota', 'tarefa.estado'].includes(y.tipo) ? tem : y.volta ? false : tem || y.fotos.length > 0, false);
      r.texto = 'Retirou um registo enviado por engano'; break;
    }
    // Só acende o visto junto do recado: não conta como notícia do trabalho.
    case 'registo.ouvido': s.registos.find(y => y.id === d.registoId)!.ouvido = true; return s;
    case 'trabalho.criado': {
      const n: Trabalho = { local: '', refPrimavera: '', refSite: '', ...structuredClone(d.trabalho), estado: 'activo', motivo: '', ultimo: ev.hora, concluidoEm: null, ficha: fichaVazia(), docs: [] };
      for (const e of n.etapas) { e.trava = !!e.trava; e.libertada = null; e.tarefas = e.tarefas.map(novaTarefa); }
      s.trabalhos[n.id] = n; r.trabalhoId = n.id; r.texto = 'Criou o trabalho';
      r.alvos = [...new Set([n.coord, ...n.etapas.flatMap(e => e.tarefas.flatMap(x => x.resp ?? []))])]; break;
    }
    case 'trabalho.editado': {
      const rot: Record<string, string> = { nome: 'nome', cliente: 'cliente', local: 'local', coord: 'coordenação', refPrimavera: 'n.º do Primavera', refSite: 'referência do site' };
      const v = (k: string, x: string) => k === 'coord' ? nome(x) : x || 'vazio';
      r.texto = 'Alterou ' + Object.keys(d.campos).map(k => `${rot[k]}: ${v(k, (t as any)[k])} → ${v(k, d.campos[k])}`).join('; ');
      if (d.campos.coord && d.campos.coord !== t.coord) r.alvos = [d.campos.coord];
      Object.assign(t, d.campos); break;
    }
    case 'cliente.guardado': Object.assign(t.ficha, d.campos); r.texto = 'Actualizou a ficha do cliente'; break;
    case 'doc.guardado': {
      const velho = t.docs.find(x => x.id === d.docId), campos = { titulo: d.titulo.trim(), nota: (d.nota ?? '').trim(), valor: d.tipo === 'proposta' ? d.valor ?? null : null, ficheiros: structuredClone(d.ficheiros) };
      r.doc = d.tipo; r.assunto = campos.titulo; r.texto = `${velho ? 'Alterou' : 'Juntou'} "${campos.titulo}" em ${TIPOS_DOC[d.tipo as 'projecto']}`;
      if (!velho) { const novo: Doc = { id: d.docId, tipo: d.tipo, ...campos, estado: d.tipo === 'alteracao' ? 'pendente' : 'curso', por: ev.pessoa, hora: ev.hora, decidido: null }; t.docs.push(novo); r.decisao = novo.estado; }
      // O que foi aprovado era outra versão: volta a precisar de aprovação.
      else { if (velho.estado === 'aprovado') { velho.estado = 'pendente'; velho.decidido = null; r.decisao = 'pendente'; r.texto += '. Volta a precisar de aprovação'; } Object.assign(velho, campos, { hora: ev.hora }); }
      break;
    }
    case 'doc.estado': {
      const x = t.docs.find(y => y.id === d.docId)!;
      r.doc = x.tipo; r.assunto = x.titulo; r.decisao = d.para; r.alvos = undefined; r.texto = `"${x.titulo}": ${ESTADOS_DOC[x.estado]} → ${ESTADOS_DOC[d.para as 'curso']}`;
      x.estado = d.para; x.decidido = d.para === 'aprovado' ? { por: ev.pessoa, hora: ev.hora } : null; break;
    }
    case 'doc.removido': { const x = t.docs.find(y => y.id === d.docId)!; t.docs = t.docs.filter(y => y !== x); r.texto = `Removeu "${x.titulo}" de ${TIPOS_DOC[x.tipo]}`; break; }
    case 'trabalho.suspenso': t.estado = 'suspenso'; t.motivo = d.nota; r.texto = 'Suspendeu o trabalho'; break;
    case 'trabalho.retomado': t.estado = 'activo'; t.motivo = ''; r.texto = 'Retomou o trabalho'; break;
    case 'trabalho.concluido': t.estado = 'concluido'; t.concluidoEm = ev.hora; r.texto = 'Concluiu o trabalho'; break;
    case 'etapa.libertada': {
      const e = t.etapas.find(x => x.id === d.etapaId)!;
      e.libertada = { por: ev.pessoa, motivo: d.nota, hora: ev.hora };
      r.texto = `Libertou a etapa "${e.nome}" sem estar verificada`; break;
    }
    case 'etapa.prazo': {
      const i = t.etapas.findIndex(x => x.id === d.etapaId), e = t.etapas[i], delta = diferenca(e.fim, d.fim);
      r.texto = `Mudou o fim da etapa "${e.nome}": ${curta(e.fim)} → ${curta(d.fim)}`;
      const mover = (x: Tarefa) => { if (x.estado !== 'verificada' && x.estado !== 'pronta') x.prazo = somar(x.prazo, delta); };
      e.fim = d.fim; e.tarefas.forEach(mover);
      if (d.empurrar) {
        for (const x of t.etapas.slice(i + 1)) { x.inicio = somar(x.inicio, delta); x.fim = somar(x.fim, delta); x.tarefas.forEach(mover); }
        r.texto += ', com as seguintes';
      }
      t.entrega = t.etapas.reduce((m, x) => x.fim > m ? x.fim : m, ''); break;
    }
    case 'tarefas.atribuidas': {
      const l = d.tarefas.map((x: string) => acharTarefa(t, x)!.tarefa) as Tarefa[], novas = l.filter(x => x.resp !== d.resp);
      l.forEach(x => { x.resp = d.resp; }); r.tarefas = l.map(x => x.id); if (l.length === 1) r.tarefaId = l[0].id;
      if (novas.length) r.alvos = [d.resp]; r.texto = `Deu a ${nome(d.resp)}: ${l.map(x => x.nome).join(', ')}`; break;
    }
    case 'tarefa.criada':
      t.etapas.find(x => x.id === d.etapaId)!.tarefas.push(novaTarefa({ ...d.tarefa, referencias: d.fotos, audio: d.audio }));
      r.tarefaId = d.tarefa.id; r.texto = `Criou a tarefa "${d.tarefa.nome}"`; if (d.tarefa.resp) r.alvos = [d.tarefa.resp]; break;
    case 'tarefa.instrucoes':
      tarefa!.audio = d.audio ?? (d.manterAudio ? tarefa!.audio : null);
      tarefa!.instrucoes = d.instrucoes.trim(); tarefa!.referencias = [...d.manter, ...(d.fotos ?? [])]; r.nota = tarefa!.instrucoes; r.texto = 'Mudou as instruções'; break;
    case 'tarefa.editada': {
      const c = d.campos, partes: string[] = [];
      if ('resp' in c) partes.push(`responsável: ${nome(tarefa!.resp)} → ${nome(c.resp)}`);
      if ('prazo' in c) partes.push(`prazo: ${curta(tarefa!.prazo)} → ${curta(c.prazo)}`);
      if ('nome' in c) partes.push(`nome: ${tarefa!.nome} → ${c.nome}`);
      if ('prioridade' in c) partes.push(`prioridade: ${PRIORIDADES[tarefa!.prioridade]} → ${PRIORIDADES[c.prioridade as 'alta']}`);
      if ('etiquetas' in c) partes.push(`etiquetas: ${c.etiquetas.map((x: string) => s.etiquetas[x]?.nome).filter(Boolean).join(', ') || 'nenhuma'}`);
      if (c.resp && c.resp !== tarefa!.resp) r.alvos = [c.resp];
      Object.assign(tarefa!, c); r.texto = 'Alterou ' + partes.join('; '); break;
    }
    case 'tarefa.nota': if (d.fotos?.length) tarefa!.temFoto = true; 
      if (d.mencoes?.length) r.mencoes = d.mencoes;
      if (d.resposta) { r.resposta = d.resposta; r.respondeA = s.registos.find(y => y.id === d.resposta)?.pessoa; }
      r.texto = r.respondeA ? `Respondeu a ${nome(r.respondeA)}` : r.mencoes ? `Escreveu a ${r.mencoes.map(nome).join(', ')}` : d.audio ? 'Enviou um recado de voz' : d.fotos?.length ? 'Enviou fotografia' : 'Escreveu uma nota'; break;
    case 'tarefa.lista':
      if (d.retirar !== undefined) { tarefa!.lista[d.retirar].retirado = true; r.texto = `Retirou da lista: ${tarefa!.lista[d.retirar].texto}`; }
      else { tarefa!.lista.push(...d.juntar.map((x: string) => ({ texto: x.trim(), marca: null }))); r.texto = `Juntou à lista: ${d.juntar.map((x: string) => x.trim()).join(', ')}`; }
      break;
    case 'tarefa.marca': {
      const x = tarefa!.lista[d.item]; x.marca = d.marca; x.por = d.marca ? ev.pessoa : undefined; x.hora = d.marca ? ev.hora : undefined;
      r.texto = `${x.texto}: ${d.marca === 'feito' ? 'feito' : d.marca === 'falha' ? 'falha' : d.marca === 'na' ? 'não se aplica' : 'sem resposta'}`; break;
    }
    case 'tarefa.estado': {
      const x = tarefa!, de = x.estado;
      r.para = d.para;
      if (d.de && d.de !== de) r.cruzado = true;
      const volta = d.para === 'curso' && (de === 'pronta' || de === 'verificada');
      r.volta = volta;
      if (volta && x.feitaPor !== ev.pessoa) { x.devolvida = d.nota?.trim() || 'Ouça o recado da coordenação.'; x.vezesDevolvida++; }
      if (d.para === 'pronta') { x.feitaPor = d.executante || ev.pessoa; x.prontaEm = ev.hora; x.devolvida = null; }
      if (volta) x.lista.forEach(l => { l.marca = null; l.por = l.hora = undefined; });
      if (d.fotos?.length) x.temFoto = true;
      // A fotografia de quem devolve mostra o defeito. Não serve de prova do trabalho feito.
      if (volta) x.temFoto = false;
      x.estado = d.para;
      r.texto = volta ? (x.devolvida ? 'Devolveu para corrigir' : 'Reabriu a tarefa') : `${ESTADOS_TAREFA[de]} → ${ESTADOS_TAREFA[d.para as 'curso']}`;
      if (d.executante && d.executante !== ev.pessoa) r.texto += ` (feito por ${nome(d.executante)})`;
      break;
    }
    case 'disponibilidade.comunicada': aplicarDisponibilidade(s, ev, r); break;
    case 'material.pedido': case 'material.decidido': case 'material.entregue': case 'material.devolvido': case 'material.removido': aplicarMaterial(s, ev, r, gere(s.pessoas[ev.pessoa], t)); break;
    case 'problema.aberto':
      s.problemas[d.id] = {
        id: d.id, trabalhoId: t.id, tarefaId: d.tarefaId ?? null, tipo: d.tipo, texto: d.nota ?? '', espera: d.espera || 'MQS', bloqueia: !!d.bloqueia,
        estado: 'aberto', por: ev.pessoa, hora: ev.hora, fotos: d.fotos ?? [], ...(d.audio ? { audio: d.audio } : {}), solucao: '', resolvidoPor: null,
      };
      if (d.bloqueia && tarefa) { if (tarefa.estado !== 'bloqueada') tarefa.antesDeBloquear = tarefa.estado; tarefa.estado = 'bloqueada'; }
      r.grave = !!d.bloqueia; r.assunto = d.tipo;
      r.texto = `Comunicou um problema: ${d.tipo}${d.bloqueia ? ' (trabalho parado)' : ''}`; break;
    case 'problema.removido':
    case 'problema.estado': {
      const pr = s.problemas[d.problemaId], tr = s.trabalhos[pr.trabalhoId], sai = ev.tipo === 'problema.removido';
      r.trabalhoId = tr.id; r.tarefaId = pr.tarefaId;
      r.texto = sai ? `Retirou o problema "${pr.tipo}", comunicado por engano` : `Problema "${pr.tipo}": ${ESTADOS_PROBLEMA[pr.estado]} → ${ESTADOS_PROBLEMA[d.para as 'aberto']}`;
      if (!sai) r.assunto = d.para === 'resolucao' ? 'O problema está a ser tratado' : d.para === 'aberto' ? 'O problema continua aberto' : 'Problema resolvido';
      pr.estado = sai ? 'fechado' : d.para; if (sai) pr.retirado = true;
      if (d.para === 'resolvido') { pr.solucao = d.nota; pr.resolvidoPor = ev.pessoa; }
      const x = pr.tarefaId ? acharTarefa(tr, pr.tarefaId)?.tarefa : undefined;
      if (x && pr.bloqueia) {
        const parada = Object.values(s.problemas).some(o => o.tarefaId === x.id && o.bloqueia && ['aberto', 'resolucao'].includes(o.estado));
        if (parada && x.estado !== 'bloqueada' && x.estado !== 'verificada') { x.antesDeBloquear = x.estado; x.estado = 'bloqueada'; }
        if (!parada && x.estado === 'bloqueada') x.estado = x.antesDeBloquear;
      }
      break;
    }
  }
  if (presasAntes?.length) { const ainda = new Set(presas(t).map(x => x.id)), livres = presasAntes.filter(x => !ainda.has(x.id) && x.resp); if (livres.length) r.libertou = livres.map(x => ({ resp: x.resp!, tarefa: x.id })); }
  const tr = r.trabalhoId ? s.trabalhos[r.trabalhoId] : null;
  if (tr && ev.hora > tr.ultimo) tr.ultimo = ev.hora;
  s.registos.push(r);
  return s;
}

/** Tarefas por começar que esperam pela verificação de outra etapa. */
const presas = (t: Trabalho) => t.etapas.filter(e => travadaPor(t, e.id)).flatMap(e => e.tarefas.filter(x => x.estado === 'fazer'));

function novaTarefa(x: any): Tarefa {
  return {
    id: x.id, nome: x.nome, resp: x.resp ?? null, prazo: x.prazo, foto: !!x.foto,
    lista: (x.lista ?? []).map((l: any) => ({ texto: typeof l === 'string' ? l : l.texto, marca: null })),
    prioridade: x.prioridade in PRIORIDADES ? x.prioridade : 'normal', etiquetas: [], estado: 'fazer', antesDeBloquear: 'fazer', feitaPor: null, prontaEm: null, devolvida: null, vezesDevolvida: 0, temFoto: false, instrucoes: x.instrucoes ?? '', referencias: x.referencias ?? [], audio: x.audio ?? null,
  };
}
