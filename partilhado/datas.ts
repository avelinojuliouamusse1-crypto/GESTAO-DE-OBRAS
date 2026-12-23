/** Datas de calendário no formato AAAA-MM-DD, sem horas nem fusos. */
const pad = (n: number) => String(n).padStart(2, '0');
let desvio = 0;
/** Num servidor com o relógio em UTC, minutos a somar para o dia mudar à hora de Moçambique. */
export const usarFuso = (minutos: number) => { desvio = minutos; };
export const paraDia = (x: Date) => { const d = desvio ? new Date(x.getTime() + desvio * 6e4) : x; return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const hoje = () => paraDia(new Date());
const dia = (s: string) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d, 12); };
export const somar = (s: string, n: number) => { const d = dia(s); d.setDate(d.getDate() + n); return paraDia(d); };
export const diferenca = (a: string, b: string) => Math.round((dia(b).getTime() - dia(a).getTime()) / 864e5);
const domingo = (s: string) => dia(s).getDay() === 0;
/** Último dia de um período de n dias de trabalho (segunda a sábado) que começa em s. */
export function fimUtil(s: string, n: number) {
  let d = domingo(s) ? somar(s, 1) : s;
  for (let i = 1; i < n; i++) { d = somar(d, 1); if (domingo(d)) d = somar(d, 1); }
  return d;
}
export const seguinteUtil = (s: string) => { const d = somar(s, 1); return domingo(d) ? somar(d, 1) : d; };
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
export const curta = (s: string) => `${dia(s).getDate()} ${MESES[dia(s).getMonth()]}`;
export const longa = (s: string) => dia(s).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
