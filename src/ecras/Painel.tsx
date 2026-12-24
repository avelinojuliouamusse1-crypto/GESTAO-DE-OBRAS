import { useRef, useState } from 'preact/hooks';
import { ChevronRight, Plus } from 'lucide-preact';
import { Calendario, Cumprimento, marcosDe, PorPessoa, Rosca } from '../graficos.tsx';
import { atrasada, desempenho, etapaActual, porResolver, problemasDe, progresso, SITUACOES, situacoes, tarefas, type Situacao } from '../../partilhado/calculos.ts';
import { curta, diferenca, hoje, paraDia } from '../../partilhado/datas.ts';
import { AREAS, type Area, type Estado, type Trabalho } from '../../partilhado/tipos.ts';
import { useVista } from '../dados.ts';
import { calmo } from '../movimento.ts';
import { Semanas } from '../Semanas.tsx';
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
/** O mesmo motivo, em duas palavras, ao lado do selo. */
function curto(s: Estado, t: Trabalho, sit: Situacao) {
  const h = hoje();
  if (sit === 'bloqueado') return problemasDe(s, t.id).find(x => x.bloqueia && porResolver(x.estado))!.tipo;
  if (sit === 'atrasado') return dias(Math.max(...tarefas(t).filter(x => atrasada(x, h)).map(x => diferenca(x.prazo, h))));
  return sit === 'parado' ? dias(diferenca(paraDia(new Date(t.ultimo)), h)) : '';
}
export function LinhaTrabalho({ t, s }: { t: Trabalho; s: Estado }) {
  const sit = situacoes(s, t, hoje()), p = progresso(t), porque = curto(s, t, sit[0]);
  return <li><a class="trabalho" href={`#/trabalho/${t.id}`}>
    <div class="quem"><strong>{t.nome}</strong><span>{t.cliente}</span></div>
    <div class="porque"><span class="selos"><Selo s={sit[0]} /></span>{porque && <span>{porque}</span>}</div>
    <div class="conta"><Barra pct={p.pct} nome={`${p.feitas} de ${p.total} tarefas verificadas`} /></div><ChevronRight size={18} />
  </a></li>;
}
export const GRAVES: Situacao[] = ['bloqueado', 'atrasado', 'parado'];
export function Painel() {
  const v = useVista(), h = hoje(), todos = Object.values(v.s.trabalhos), activos = todos.filter(t => t.estado === 'activo');
  const sit = new Map(activos.map(t => [t.id, situacoes(v.s, t, h)[0]])), ordem: Situacao[] = ['bloqueado', 'atrasado', 'parado', 'risco', 'dia'];
  const atencao = activos.filter(t => GRAVES.includes(sit.get(t.id)!)).sort((a, b) => GRAVES.indexOf(sit.get(a.id)!) - GRAVES.indexOf(sit.get(b.id)!));
  const [quer, setQuer] = useState<Situacao | null>(null), lista = useRef<HTMLElement>(null);
  // Se a situação escolhida deixar de ter trabalhos, a lista volta ao que precisa de atenção.
  const escolha = quer && activos.some(t => sit.get(t.id) === quer) ? quer : null, mostra = escolha ? activos.filter(t => sit.get(t.id) === escolha) : atencao;
  const escolher = (s: Situacao | null) => { setQuer(s); if (s && lista.current && lista.current.getBoundingClientRect().top < 0) lista.current.scrollIntoView({ behavior: calmo() ? 'auto' : 'smooth' }); };
  return <><Cumprimento nome={v.eu!.nome}><a class="botao" href="#/novo"><Plus size={16} />Novo</a></Cumprimento>
    {!activos.length ? <Vazio>Ainda não há trabalhos activos.</Vazio> : <>
      <div class="painel"><section ref={lista}><div class="cabeca"><h2 aria-live="polite">{escolha ? SITUACOES[escolha] : 'Precisa de atenção'}</h2>{escolha && <a class="ligacao" href={`#/trabalhos?ver=${escolha}`}>Ver todos</a>}</div>{mostra.length ? <ul key={escolha ?? ''} class="trabalhos entram">{mostra.map(t => <LinhaTrabalho key={t.id} t={t} s={v.s} />)}</ul> : <Vazio>Está tudo em dia.</Vazio>}</section>
        <section><h2>Trabalhos</h2><div class="cartao"><Rosca contas={ordem.map(o => [o, activos.filter(t => sit.get(t.id) === o).length])} escolha={escolha} escolher={escolher} /></div></section></div>
      <div class="expandidos"><Expandir titulo="Entregas por semana"><Semanas trabalhos={todos} /></Expandir><Expandir titulo="Calendário"><Calendario marcos={marcosDe(activos)} /></Expandir><Expandir titulo="Quem faz o quê"><PorPessoa s={v.s} trabalhos={activos} /></Expandir></div></>}</>;
}
export function Equipa() {
  const v = useVista(), l = desempenho(v.s, hoje()).sort((a, b) => b.atrasadas - a.atrasadas || b.abertas - a.abertas);
  return <div class="cartao rola"><table><thead><tr><th>Pessoa</th><th>Abertas</th><th>Atrasadas</th><th>No prazo</th><th>Devolvidas</th></tr></thead><tbody>{l.map(x => <tr key={x.pessoa.id}><td>{x.pessoa.nome}<small>{x.pessoa.equipa}</small></td><td>{x.abertas}</td><td class={x.atrasadas ? 'tarde' : ''}>{x.atrasadas}</td><td>{x.feitas ? `${x.noPrazo} de ${x.feitas}` : 'Sem dados'}</td><td>{x.devolvidas}</td></tr>)}</tbody></table></div>;
}
