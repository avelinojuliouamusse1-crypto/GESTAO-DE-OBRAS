export type Area = 'interiores' | 'pedras' | 'construcao';
export type Papel = 'admin' | 'direccao' | 'coordenador' | 'projectista' | 'tecnico';
export type EstadoTarefa = 'fazer' | 'curso' | 'bloqueada' | 'pronta' | 'verificada';
export type EstadoProblema = 'aberto' | 'resolucao' | 'resolvido' | 'fechado';
export type Marca = 'feito' | 'falha' | 'na' | null;
export type Prioridade = 'normal' | 'alta' | 'urgente';
export const PRIORIDADES: Record<Prioridade, string> = { normal: 'Normal', alta: 'Prioritária', urgente: 'Urgente' };
/** Classificação visual, gerida pela administração. Não muda o estado nem substitui um problema comunicado. */
export type Tom = 'carvao' | 'rosa' | 'cinza';
export const TONS: Record<Tom, string> = { carvao: 'Carvão', rosa: 'Rosa', cinza: 'Cinza' };
export interface Etiqueta { id: string; nome: string; tom: Tom }

export const AREAS: Record<Area, string> = {
  interiores: 'Interiores e mobiliário',
  pedras: 'Pedras, tectos e iluminação',
  construcao: 'Construção civil',
};
export const PAPEIS: Record<Papel, string> = {
  admin: 'Administração do sistema',
  direccao: 'Direcção',
  coordenador: 'Coordenação',
  projectista: 'Projecto',
  tecnico: 'Terreno',
};
export const ESTADOS_TAREFA: Record<EstadoTarefa, string> = {
  fazer: 'Por fazer', curso: 'Em curso', bloqueada: 'Bloqueada', pronta: 'Pronta', verificada: 'Verificada',
};
export const ESTADOS_PROBLEMA: Record<EstadoProblema, string> = {
  aberto: 'Aberto', resolucao: 'Em resolução', resolvido: 'Resolvido', fechado: 'Fechado',
};
export const TIPOS_PROBLEMA = ['Falta material', 'Medida ou desenho errado', 'Peça danificada', 'Local não está pronto', 'Cliente ausente ou por decidir', 'Outro'];
export const ESPERAS = ['MQS', 'Cliente', 'Fornecedor', 'Outra equipa'];

export type TipoDoc = 'levantamento' | 'referencia' | 'apresentacao' | 'projecto' | 'proposta' | 'alteracao';
export type EstadoDoc = 'pendente' | 'curso' | 'aprovado';
export type Extensao = 'jpg' | 'pdf' | 'dwg' | 'dxf' | 'skp';
export const TIPOS_DOC: Record<TipoDoc, string> = {
  levantamento: 'Levantamento ou visita', referencia: 'Referências', apresentacao: 'Apresentação', projecto: 'Projecto CAD', proposta: 'Proposta orçamental', alteracao: 'Alterações do cliente',
};
export const ESTADOS_DOC: Record<EstadoDoc, string> = { curso: 'Em curso', pendente: 'Pendente', aprovado: 'Aprovado' };
export const IMOVEIS = ['Moradia', 'Apartamento', 'Loja', 'Escritório', 'Restaurante ou hotel', 'Outro'];
export const TIPOLOGIAS = ['T0', 'T1', 'T2', 'T3', 'T4', 'T5 ou mais'];
export interface Ficheiro { id: string; nome: string; ext: Extensao; tam: number }
export interface Doc {
  id: string; tipo: TipoDoc; titulo: string; nota: string; valor: number | null; estado: EstadoDoc; ficheiros: Ficheiro[];
  por: string; hora: string; decidido: { por: string; hora: string } | null;
}
/** Quem é o cliente, o que quer, o que precisa e quanto tem. Tudo opcional. O terreno não recebe estes dados. */
export interface Ficha { telefone: string; email: string; imovel: string; tipologia: string; quer: string; precisa: string; tem: number | null }

export interface Pessoa { id: string; nome: string; papel: Papel; cargo: string; equipa: string; activa: boolean; limite?: number;
  /** Perfil, tudo opcional. Sem fotografia, aparece um boneco. */
  foto?: string | null; contacto?: string; posicao?: string }
/** Mensagem da conversa de um trabalho. Não entra no histórico nem conta como avanço do trabalho. */
export interface Mensagem { id: string; seq?: number; trabalhoId: string; tarefaId: string | null; pessoa: string; hora: string; recebido?: string; texto: string; fotos: string[]; audio?: string; retirada?: boolean; pendente: boolean }

export interface ModeloTarefa { nome: string; foto?: boolean; lista?: string[] }
export interface ModeloEtapa { nome: string; comp: string; dias: number; trava?: boolean; tarefas: ModeloTarefa[] }
export interface Modelo { id: string; nome: string; area: Area; etapas: ModeloEtapa[]; activo: boolean }

/** Um ponto retirado fica no seu lugar, para as respostas dadas sem rede não caírem noutro ponto. */
export interface Ponto { texto: string; marca: Marca; por?: string; hora?: string; retirado?: boolean }
export interface Tarefa {
  id: string; nome: string; resp: string | null; prazo: string; foto: boolean;
  lista: Ponto[]; prioridade: Prioridade; etiquetas: string[];
  estado: EstadoTarefa; antesDeBloquear: EstadoTarefa; feitaPor: string | null; prontaEm: string | null;
  devolvida: string | null; vezesDevolvida: number; temFoto: boolean;
  /** O que a coordenação quer, em texto, fotografias e voz. */
  instrucoes: string; referencias: string[]; audio: string | null;
}
export interface Etapa {
  id: string; nome: string; comp: string; inicio: string; fim: string; trava: boolean;
  libertada: { por: string; motivo: string; hora: string } | null; tarefas: Tarefa[];
}
export interface Trabalho {
  id: string; nome: string; cliente: string; local: string; area: Area; modelo: string; coord: string;
  refPrimavera: string; refSite: string; inicio: string; entrega: string;
  estado: 'activo' | 'suspenso' | 'concluido'; motivo: string; etapas: Etapa[]; ultimo: string; concluidoEm: string | null;
  ficha: Ficha; docs: Doc[];
}
export interface Problema {
  id: string; trabalhoId: string; tarefaId: string | null; tipo: string; texto: string; espera: string;
  bloqueia: boolean; estado: EstadoProblema; por: string; hora: string; fotos: string[]; audio?: string; solucao: string; resolvidoPor: string | null; retirado?: boolean;
}
/** Material ou ferramenta pedida para um trabalho. Sem preços nem armazém. */
export interface Material {
  id: string; trabalhoId: string; tarefaId: string | null; tipo: 'material' | 'ferramenta'; nome: string; unidade: string;
  /** `precisa` fica vazio quando o pedido vem do terreno só com fotografia ou voz. `ha` é o que já existia. */
  precisa: number | null; ha: number; entregue: number; devolvido: number; estado: 'pedido' | 'aprovado' | 'recusado';
  por: string; hora: string; nota: string; fotos: string[]; audio?: string; decidido: { por: string; hora: string } | null; resposta: string;
}
export const DISPONIBILIDADES = { disponivel: 'Disponível', ocupado: 'Ocupado', fora: 'Não posso ir' } as const;
/** O que a pessoa comunicou. O motivo é opcional e só o vê a própria e quem coordena. */
export interface Disponibilidade { estado: keyof typeof DISPONIBILIDADES; ate: string; motivo: string; por: string; hora: string }
/** Trabalho retirado das listas. Pode ser reposto. */
export interface Removido { trabalho: Trabalho; problemas: Problema[]; por: string; hora: string }

/** Uma acção de uma pessoa. Nunca é alterada nem apagada: só se acrescentam novas. */
export interface Evento {
  id: string; tipo: string; pessoa: string; hora: string; dados: any;
  seq?: number; recebido?: string;
}
/** Linha do histórico, pronta a mostrar. */
export interface Registo {
  id: string; pessoa: string; hora: string; recebido?: string; texto: string; nota: string; fotos: string[];
  trabalhoId: string | null; tarefaId: string | null; para?: EstadoTarefa; tipo: string; volta?: boolean; retirado?: boolean; audio?: string; ouvido?: boolean;
  /** Pessoas chamadas num comentário, a nota a que responde e quem a escreveu. */
  mencoes?: string[]; resposta?: string; respondeA?: string;
  /** Tarefas que esta acção deixou começar. */
  libertou?: { resp: string; tarefa: string }[];
  /** Tarefas dadas de uma só vez à mesma pessoa. */
  tarefas?: string[];
  /** Para as notificações: a quem foi dado trabalho, se o trabalho parou e o assunto. */
  alvos?: string[]; grave?: boolean; assunto?: string; doc?: TipoDoc; decisao?: EstadoDoc;
  /** Pedido de material a que se refere, e quem comunicou que não pode ir. */
  material?: string; comProblema?: boolean; ausente?: string; pendente: boolean; cruzado: boolean;
}
export interface Estado {
  pessoas: Record<string, Pessoa>; modelos: Record<string, Modelo>; etiquetas: Record<string, Etiqueta>;
  trabalhos: Record<string, Trabalho>; problemas: Record<string, Problema>; removidos: Record<string, Removido>; registos: Registo[]; mensagens: Mensagem[];
  materiais: Record<string, Material>; disponibilidades: Record<string, Disponibilidade>;
}
