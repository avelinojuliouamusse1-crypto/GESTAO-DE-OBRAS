import { planear } from './calculos.ts';
import { fimUtil, hoje, somar } from './datas.ts';
import { aplicar, estadoVazio, validar } from './estado.ts';
import { MODELOS } from './modelos.ts';
import type { Evento, Papel } from './tipos.ts';

/** Dados inventados para experimentar o sistema. Nenhum cliente, pessoa ou trabalho é real. */
export function eventosExemplo(agora = new Date()): Evento[] {
  const s = estadoVazio(), lista: Evento[] = [], H = hoje();
  let n = 0;
  const id = () => `ex-${++n}`;
  const ev = (tipo: string, pessoa: string, dia: string, hora: string, dados: any) => {
    let h = new Date(`${dia}T${hora}:00`);
    if (h > agora) h = new Date(agora.getTime() - 6e4);
    const e: Evento = { id: id(), tipo, pessoa, hora: h.toISOString(), dados };
    const erro = validar(s, e);
    if (erro) throw new Error(`Exemplo inválido (${tipo}): ${erro}`);
    aplicar(s, e); lista.push(e);
  };
  const D = (x: number) => somar(H, x);
  const pessoas: [string, string, Papel, string, string][] = [
    ['p-bento', 'Bento', 'admin', 'Administração do sistema', 'Escritório'],
    ['p-amelia', 'Amélia', 'direccao', 'Direcção', 'Escritório'],
    ['p-carla', 'Carla', 'coordenador', 'Coordena interiores', 'Escritório'],
    ['p-dinis', 'Dinis', 'coordenador', 'Coordena pedras e tectos', 'Escritório'],
    ['p-edson', 'Edson', 'coordenador', 'Coordena construção', 'Escritório'],
    ['p-fatima', 'Fátima', 'projectista', 'Designer', 'Design'],
    ['p-gil', 'Gil', 'tecnico', 'Marceneiro', 'Fábrica'],
    ['p-helio', 'Hélio', 'tecnico', 'Montador', 'Montagem'],
    ['p-ivo', 'Ivo', 'tecnico', 'Marmorista', 'Pedras'],
    ['p-jorge', 'Jorge', 'tecnico', 'Tectos e luzes', 'Tectos'],
    ['p-lina', 'Lina', 'tecnico', 'Encarregada de obra', 'Obra'],
    ['p-mauro', 'Mauro', 'tecnico', 'Pintor', 'Obra'],
  ];
  for (const [pid, nome, papel, cargo, equipa] of pessoas) ev('pessoa.guardada', 'p-bento', D(-60), '08:00', { pessoa: { id: pid, nome, papel, cargo, equipa, activa: true } });

  /** Cria um trabalho e leva-o até à etapa indicada, com cada tarefa feita e verificada. */
  const trabalho = (o: { id: string; modelo: string; nome: string; cliente: string; local: string; coord: string; inicio: number; feitas: number; resp: (comp: string, etapa: string) => string; foto?: string; site?: string; prim?: string; atraso?: number; comps?: string[] }) => {
    const m = MODELOS.find(x => x.id === o.modelo)!;
    const inicio = fimUtil(D(o.inicio), 1);
    const etapas = planear(m.etapas.filter(e => !o.comps || o.comps.includes(e.comp)), inicio, id);
    for (const e of etapas) for (const x of e.tarefas) x.resp = o.resp(e.comp, e.nome);
    ev('trabalho.criado', o.coord, inicio < H ? inicio : D(-1), '08:15', { trabalho: { id: o.id, nome: o.nome, cliente: o.cliente, local: o.local, area: m.area, modelo: m.nome, coord: o.coord, refPrimavera: o.prim ?? '', refSite: o.site ?? '', inicio, entrega: etapas.at(-1)!.fim, etapas } });
    for (const e of etapas.slice(0, o.feitas)) for (const x of e.tarefas) {
      const dia = somar(e.fim, o.atraso ?? 0), quem = x.resp!;
      ev('tarefa.estado', quem, dia, '08:30', { trabalhoId: o.id, tarefaId: x.id, para: 'curso' });
      x.lista.forEach((_, i) => ev('tarefa.marca', quem, dia, '14:00', { trabalhoId: o.id, tarefaId: x.id, item: i, marca: 'feito' }));
      ev('tarefa.estado', quem, dia, '15:30', { trabalhoId: o.id, tarefaId: x.id, para: 'pronta', fotos: x.foto ? [`ex:${o.foto ?? 'cozinha-ilha'}.webp`] : [] });
      ev('tarefa.estado', quem === o.coord ? 'p-amelia' : o.coord, dia, '16:30', { trabalhoId: o.id, tarefaId: x.id, para: 'verificada' });
    }
    return etapas.map(e => ({ ...e, t: e.tarefas[0] }));
  };
  const marcar = (tid: string, x: any, quem: string, dia: string) => x.lista.forEach((_: any, i: number) => ev('tarefa.marca', quem, dia, '10:00', { trabalhoId: tid, tarefaId: x.id, item: i, marca: 'feito' }));
  const interiores = (coord: string) => (c: string, e: string) => e.startsWith('Orçamento') ? coord : c === 'Design' ? 'p-fatima' : c === 'Fabrico' ? 'p-gil' : 'p-helio';

  let e = trabalho({ id: 't-cozinha', modelo: 'mobiliario', nome: 'Cozinha com ilha', cliente: 'Cliente exemplo A', local: 'Matola, Bairro Fomento', coord: 'p-carla', inicio: -22, feitas: 6, resp: interiores('p-carla'), foto: 'cozinha-vitrina', site: 'MQS-INT-2026-0101', prim: 'ORC exemplo 101' });
  ev('tarefa.estado', 'p-gil', D(-1), '08:10', { trabalhoId: 't-cozinha', tarefaId: e[6].t.id, para: 'curso' });
  ev('tarefa.instrucoes', 'p-carla', D(-1), '08:00', { trabalhoId: 't-cozinha', tarefaId: e[6].t.id, instrucoes: 'Montar primeiro os móveis de baixo.\nDepois os de cima.\nIgual à fotografia.', manter: [], fotos: ['ex:cozinha-vitrina.webp'] });
  ev('tarefa.nota', 'p-gil', D(0), '09:20', { trabalhoId: 't-cozinha', tarefaId: e[6].t.id, nota: 'Módulos inferiores montados. Faltam os superiores.', fotos: ['ex:cozinha-vitrina.webp'] });

  e = trabalho({ id: 't-roupeiro', modelo: 'mobiliario', nome: 'Roupeiro do quarto principal', cliente: 'Cliente exemplo B', local: 'Maputo, Sommerschield', coord: 'p-carla', inicio: -30, feitas: 8, resp: interiores('p-carla'), foto: 'roupeiro', prim: 'ORC exemplo 97' });
  marcar('t-roupeiro', e[8].t, 'p-gil', D(0));
  ev('tarefa.estado', 'p-gil', D(0), '10:40', { trabalhoId: 't-roupeiro', tarefaId: e[8].t.id, para: 'pronta', nota: 'Pronto para sair da fábrica.', fotos: ['ex:roupeiro.webp'] });

  e = trabalho({ id: 't-sala', modelo: 'design', nome: 'Projecto da sala e hall', cliente: 'Cliente exemplo C', local: 'Matola, Bairro da Liberdade', coord: 'p-carla', inicio: -12, feitas: 3, resp: interiores('p-carla'), foto: 'sala-tv' });
  ev('tarefa.estado', 'p-fatima', D(-6), '09:00', { trabalhoId: 't-sala', tarefaId: e[3].t.id, para: 'curso' });

  e = trabalho({ id: 't-wcsus', modelo: 'design', nome: 'Casa de banho com móvel suspenso', cliente: 'Cliente exemplo I', local: 'Maputo, Triunfo', coord: 'p-carla', inicio: -4, feitas: 2, resp: interiores('p-carla'), foto: 'wc-suspenso' });
  ev('tarefa.estado', 'p-fatima', D(0), '08:30', { trabalhoId: 't-wcsus', tarefaId: e[2].t.id, para: 'curso' });
  trabalho({ id: 't-escritorio', modelo: 'design', nome: 'Escritório em casa', cliente: 'Cliente exemplo J', local: 'Maputo, Central', coord: 'p-carla', inicio: -18, feitas: 4, resp: interiores('p-carla'), foto: 'escritorio-geral' });

  const pedras = (coord: string) => (_: string, et: string) => et.startsWith('Orçamento') ? coord : 'p-ivo';
  e = trabalho({ id: 't-granito', modelo: 'granito', nome: 'Tampo de granito da cozinha', cliente: 'Cliente exemplo A', local: 'Matola, Bairro Fomento', coord: 'p-dinis', inicio: -10, feitas: 4, resp: pedras('p-dinis'), foto: 'cozinha-preta', prim: 'ORC exemplo 102' });
  ev('tarefa.estado', 'p-ivo', D(-1), '08:40', { trabalhoId: 't-granito', tarefaId: e[4].t.id, para: 'curso' });
  ev('problema.aberto', 'p-ivo', D(0), '08:50', { id: 'pr-chapa', trabalhoId: 't-granito', tarefaId: e[4].t.id, tipo: 'Peça danificada', nota: 'A chapa chegou com uma fissura num canto. Não dá para o tampo grande.', espera: 'Fornecedor', bloqueia: true, fotos: [] });

  const tectos = (coord: string) => (_: string, et: string) => et.startsWith('Orçamento') ? coord : et.startsWith('Pintura') ? 'p-mauro' : 'p-jorge';
  e = trabalho({ id: 't-tecto', modelo: 'tecto', nome: 'Tecto falso da loja', cliente: 'Cliente exemplo D', local: 'Maputo, Baixa', coord: 'p-dinis', inicio: -13, feitas: 4, resp: tectos('p-dinis'), foto: 'tecto-falso', prim: 'ORC exemplo 95' });
  marcar('t-tecto', e[4].t, 'p-jorge', D(-1));
  ev('tarefa.estado', 'p-jorge', D(-1), '16:10', { trabalhoId: 't-tecto', tarefaId: e[4].t.id, para: 'pronta', fotos: ['ex:tecto-falso.webp'] });

  trabalho({ id: 't-luz', modelo: 'iluminacao', nome: 'Luzes do escritório', cliente: 'Cliente exemplo E', local: 'Matola, Cidade', coord: 'p-dinis', inicio: -2, feitas: 1, resp: tectos('p-dinis'), foto: 'sala-tecto' });

  const obra = (coord: string) => (_: string, et: string) => et.startsWith('Orçamento') || et.startsWith('Avaliação') ? coord : et === 'Pintura' ? 'p-mauro' : 'p-lina';
  e = trabalho({ id: 't-wc', modelo: 'remodelacao', nome: 'Remodelação de duas casas de banho', cliente: 'Cliente exemplo F', local: 'Maputo, Polana', coord: 'p-edson', inicio: -30, feitas: 4, resp: obra('p-edson'), foto: 'wc', prim: 'ORC exemplo 90' });
  ev('tarefa.estado', 'p-lina', D(-5), '08:20', { trabalhoId: 't-wc', tarefaId: e[4].t.id, para: 'curso' });
  ev('tarefa.nota', 'p-lina', D(-4), '15:00', { trabalhoId: 't-wc', tarefaId: e[4].t.id, nota: 'Paredes levantadas. Falta abrir os roços da segunda casa de banho.' });

  trabalho({ id: 't-muro', modelo: 'construcao', nome: 'Anexo com garagem', cliente: 'Cliente exemplo G', local: 'Marracuene', coord: 'p-edson', inicio: 4, feitas: 0, resp: obra('p-edson') });

  trabalho({ id: 't-closet', modelo: 'mobiliario', nome: 'Closet branco', cliente: 'Cliente exemplo H', local: 'Matola, Bairro Fomento', coord: 'p-carla', inicio: -48, feitas: 12, resp: interiores('p-carla'), foto: 'closet', prim: 'ORC exemplo 80' });
  ev('trabalho.concluido', 'p-carla', D(-10), '17:00', { trabalhoId: 't-closet' });

  for (const [tipo, quem, dia, dados] of projectoExemplo()) ev(tipo, quem, D(dia), '11:00', dados);

  return lista.sort((a, b) => a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : 0);
}

/** Fichas de cliente e documentos inventados, para mostrar o ambiente de projecto. */
export function projectoExemplo(): [string, string, number, any][] {
  const img = (n: string) => ({ id: `ex:${n}.webp`, nome: `${n}.jpg`, ext: 'jpg', tam: 180000 });
  const doc = (quem: string, dia: number, trabalhoId: string, docId: string, tipo: string, titulo: string, ficheiros: any[], x: any = {}): [string, string, number, any] => ['doc.guardado', quem, dia, { trabalhoId, docId, tipo, titulo, ficheiros, nota: '', valor: null, ...x }];
  const est = (quem: string, dia: number, trabalhoId: string, docId: string, para: string): [string, string, number, any] => ['doc.estado', quem, dia, { trabalhoId, docId, para }];
  const F = 'p-fatima', C = 'p-carla', S = 't-sala', K = 't-cozinha', R = 't-roupeiro', W = 't-wcsus', O = 't-escritorio';
  return [
    ['cliente.guardado', C, -9, { trabalhoId: S, campos: { imovel: 'Moradia', tipologia: 'T3', quer: 'Sala clara, com móvel de TV suspenso e luz indirecta.', precisa: 'Arrumação fechada junto à entrada e espaço para seis pessoas.', tem: 450000 } }],
    doc(F, -8, S, 'd-s1', 'levantamento', 'Visita à sala', [img('sala-tecto')], { nota: 'Pé-direito de 2,80 m. Duas janelas a norte.' }), est(C, -7, S, 'd-s1', 'aprovado'),
    doc(F, -7, S, 'd-s2', 'referencia', 'Ideias do cliente', [img('sala-tv'), img('closet')]),
    doc(F, -4, S, 'd-s3', 'projecto', 'Planta da sala', [{ id: 'ex:planta-exemplo.pdf', nome: 'planta-exemplo.pdf', ext: 'pdf', tam: 2000 }, { id: 'ex:planta-exemplo.dxf', nome: 'planta-exemplo.dxf', ext: 'dxf', tam: 16000 }]), est(F, -3, S, 'd-s3', 'pendente'),
    doc(C, -2, S, 'd-s4', 'proposta', 'Proposta inicial', [], { valor: 520000, nota: 'Inclui móvel de TV, tecto falso e iluminação.' }), est(C, -2, S, 'd-s4', 'pendente'),
    doc(C, -1, S, 'd-s5', 'alteracao', 'Trocar a madeira por branco mate', [], { nota: 'Pedido por telefone.' }),
    ['cliente.guardado', C, -9, { trabalhoId: K, campos: { imovel: 'Moradia', tipologia: 'T4', quer: 'Ilha grande com bancos.', precisa: 'Mais bancada junto ao fogão.', tem: 900000 } }],
    doc(F, -8, K, 'd-k1', 'apresentacao', 'Cozinha final', [img('cozinha-vitrina')]), est(C, -7, K, 'd-k1', 'aprovado'),
    doc(F, -8, R, 'd-r1', 'apresentacao', 'Quarto com roupeiro espelhado', [img('quarto-roupeiro')]), est(C, -7, R, 'd-r1', 'aprovado'),
    ['cliente.guardado', C, -2, { trabalhoId: W, campos: { imovel: 'Apartamento', tipologia: 'T3', quer: 'Madeira com preto e espelho redondo com luz.', precisa: 'Arrumação alta e um nicho para produtos.' } }],
    doc(F, -1, W, 'd-w1', 'referencia', 'Ideia para a casa de banho', [img('wc-suspenso')]),
    ['cliente.guardado', C, -9, { trabalhoId: O, campos: { imovel: 'Apartamento', tipologia: 'T2', quer: 'Madeira, painel preto e canto do café.', precisa: 'Três lugares de trabalho e estante para livros.' } }],
    doc(F, -2, O, 'd-o1', 'apresentacao', 'Escritório em 3D', [img('escritorio-estante'), img('escritorio-mesa'), img('escritorio-geral')]), est(F, -1, O, 'd-o1', 'pendente'),
  ];
}
