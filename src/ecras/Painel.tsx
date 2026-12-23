import { ChevronRight, Plus } from 'lucide-preact';
import { Calendario, Cumprimento, marcosDe, PorPessoa, Rosca } from '../graficos.tsx';
import { atrasada, desempenho, etapaActual, porResolver, problemasDe, progresso, situacoes, tarefas, type Situacao } from '../../partilhado/calculos.ts';
import { curta, diferenca, hoje, paraDia } from '../../partilhado/datas.ts';
import { AREAS, type Area, type Estado, type Trabalho } from '../../partilhado/tipos.ts';
import { useVista } from '../dados.ts';
import { Barra, Expandir, nomeDe, Selo, Vazio } from '../ui.tsx';

const dias = (n: number) => n === 1 ? '1 dia' : `${n} dias`;
/** Uma frase que diz porque é que o trabalho precisa de atenção. */
export function razao(s: Estado, t: Trabalho, sit: Situacao) {
  const h = hoje();
  if (sit === 'bloqueado') { const p = problemasDe(s, t.id).find(x => x.bloqueia && porResolver(x.estado))!; return `${p.tipo}. À espera de: ${p.espera}`; }
  if (sit === 'atrasado') { const l = tarefas(t).filter(x => atrasada(x, h)).sort((a, b) => a.prazo < b.prazo ? -1 : 1); return `"${l[0].nome}" com ${dias(diferenca(l[0].prazo, h))} de atraso${l.length > 1 ? `, e mais ${l.length - 1}` : ''}`; }
  if (sit === 'parado') return `Sem registos há ${dias(diferenca(paraDia(new Date(t.ultimo)), h))}`;
  if (sit === 'suspenso') return t.motivo;
  if (sit === 'risco') { const x = tarefas(t).filter(x => x.estado === 'fazer').sort((a, b) => a.prazo < b.prazo ? -1 : 1)[0]; return `"${x.nome}" acaba a ${curta(x.prazo)} e ainda não começou`; }
  return `Etapa: ${etapaActual(t).nome}`;
}
export function LinhaTrabalho({ t, s }: { t: Trabalho; s: Estado }) {
  const sit = situacoes(s, t, hoje()), p = progresso(t);
  return <li><a class="trabalho" href={`#/trabalho/${t.id}`}>
    <div class="quem"><strong>{t.nome}</strong><span>{t.cliente}</span></div>
    <div class="porque"><span class="selos"><Selo s={sit[0]} /></span>{sit[0] !== 'dia' && sit[0] !== 'concluido' && <span>{razao(s, t, sit[0])}</span>}</div>
    <div class="conta"><Barra pct={p.pct} nome={`${p.feitas} de ${p.total} tarefas verificadas`} /></div><ChevronRight size={18} />
  </a></li>;
}
export const GRAVES: Situacao[] = ['bloqueado', 'atrasado', 'parado'];
export function Painel() {
  const v = useVista(), h = hoje(), todos = Object.values(v.s.trabalhos), activos = todos.filter(t => t.estado === 'activo');
  const sit = new Map(activos.map(t => [t.id, situacoes(v.s, t, h)[0]])), ordem: Situacao[] = ['bloqueado', 'atrasado', 'parado', 'risco', 'dia'];
  const atencao = activos.filter(t => GRAVES.includes(sit.get(t.id)!)).sort((a, b) => GRAVES.indexOf(sit.get(a.id)!) - GRAVES.indexOf(sit.get(b.id)!));
  return <><Cumprimento nome={v.eu!.nome}><a class="botao" href="#/novo"><Plus size={16} />Novo trabalho</a></Cumprimento>
    {!activos.length ? <Vazio>Ainda não há trabalhos activos.</Vazio> : <>
      <div class="painel"><section><h2>Precisa de atenção</h2>{atencao.length ? <ul class="trabalhos">{atencao.map(t => <LinhaTrabalho key={t.id} t={t} s={v.s} />)}</ul> : <Vazio>Está tudo em dia.</Vazio>}</section>
        <section><h2>Todos os trabalhos</h2><div class="cartao"><Rosca contas={ordem.map(o => [o, activos.filter(t => sit.get(t.id) === o).length])} /></div></section></div>
      <div class="expandidos"><Expandir titulo="Calendário"><Calendario marcos={marcosDe(activos)} /></Expandir><Expandir titulo="Quem faz o quê"><PorPessoa s={v.s} trabalhos={activos} /></Expandir></div></>}</>;
}
export function Equipa() {
  const v = useVista(), l = desempenho(v.s, hoje()).sort((a, b) => b.atrasadas - a.atrasadas || b.abertas - a.abertas);
  return <div class="cartao rola"><table><thead><tr><th>Pessoa</th><th>Abertas</th><th>Atrasadas</th><th>No prazo</th><th>Devolvidas</th></tr></thead><tbody>{l.map(x => <tr key={x.pessoa.id}><td>{x.pessoa.nome}<small>{x.pessoa.equipa}</small></td><td>{x.abertas}</td><td class={x.atrasadas ? 'tarde' : ''}>{x.atrasadas}</td><td>{x.feitas ? `${x.noPrazo} de ${x.feitas}` : 'Sem dados'}</td><td>{x.devolvidas}</td></tr>)}</tbody></table></div>;
}
