import { membros } from './estado.ts';
import type { Estado, Mensagem, Trabalho } from './tipos.ts';

/** Até que mensagem cada pessoa recebeu e viu, por trabalho. */
export type Leituras = Record<string, Record<string, [number, number]>>;
export type Certo = 'espera' | 'enviada' | 'recebida' | 'vista';

export const mensagensDe = (s: Estado, trabalhoId: string) => s.mensagens.filter(m => m.trabalhoId === trabalhoId);
/** Conversas de uma pessoa: trabalhos abertos em que coordena, trabalha ou já escreveu. As mais recentes primeiro. */
export function conversasDe(s: Estado, eu: string): { t: Trabalho; ultima: Mensagem | undefined }[] {
  return Object.values(s.trabalhos).filter(t => t.estado !== 'concluido' && membros(s, t).includes(eu)).map(t => ({ t, ultima: mensagensDe(s, t.id).at(-1) }))
    .sort((a, b) => (b.ultima?.hora ?? '').localeCompare(a.ultima?.hora ?? '') || a.t.nome.localeCompare(b.t.nome, 'pt'));
}
/** Como no WhatsApp: com várias pessoas, só passa a recebida ou vista quando o foi por todas. */
export function certo(m: Mensagem, l: Leituras): Certo {
  if (m.pendente || !m.seq) return 'espera';
  const outros = Object.entries(l[m.trabalhoId] ?? {}).filter(([p]) => p !== m.pessoa).map(([, x]) => x), seq = m.seq;
  return !outros.length ? 'enviada' : outros.every(([, v]) => v >= seq) ? 'vista' : outros.every(([r]) => r >= seq) ? 'recebida' : 'enviada';
}
export const resumo = (m: Mensagem) => m.retirada ? 'Mensagem apagada' : m.texto || (m.audio ? 'Mensagem de voz' : 'Fotografia');
