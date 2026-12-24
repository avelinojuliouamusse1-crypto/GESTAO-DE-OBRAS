import { useState } from 'preact/hooks';
import { ChevronRight, Plus, UserPlus } from 'lucide-preact';
import { Calendario, Cumprimento, marcosDe, PorPessoa } from '../graficos.tsx';
import { atrasada, DIAS_RISCO, etapaActual, porAcabar, porOuvir } from '../../partilhado/calculos.ts';
import { curta, diferenca, hoje } from '../../partilhado/datas.ts';
import { travadaPor } from '../../partilhado/estado.ts';
import { useVista } from '../dados.ts';
import { Expandir, nomeDe, Prio, Vazio } from '../ui.tsx';
import { Atribuir } from './Atribuir.tsx';
import { EquipaHoje } from './Disponibilidade.tsx';
import { PorAprovar } from './Documentos.tsx';
import { MateriaisHoje, materiaisPorTratar } from './Materiais.tsx';
import { CartaoProblema, Recados } from './Tarefa.tsx';

export function Coordenacao() {
  const [dar, setDar] = useState(false), v = useVista(), h = hoje(), meus = Object.values(v.s.trabalhos).filter(t => t.coord === v.eu!.id && t.estado === 'activo');
  const abertos = Object.values(v.s.trabalhos).filter(t => t.coord === v.eu!.id && t.estado !== 'concluido'), aprovar = abertos.some(t => t.docs.some(d => d.estado === 'pendente'));
  const itens = meus.flatMap(t => t.etapas.flatMap(e => e.tarefas.map(x => ({ t, e, x }))));
  const verificar = itens.filter(i => i.x.estado === 'pronta');
  const semResp = itens.filter(i => !i.x.resp && i.x.estado === 'fazer' && !travadaPor(i.t, i.e.id) && etapaActual(i.t) === i.e);
  const porDar = itens.filter(i => !i.x.resp && porAcabar(i.x)).length;
  const perto = itens.filter(i => porAcabar(i.x) && i.x.estado !== 'bloqueada' && !semResp.includes(i) && diferenca(h, i.x.prazo) <= DIAS_RISCO).sort((a, b) => a.x.prazo < b.x.prazo ? -1 : 1);
  const problemas = Object.values(v.s.problemas).filter(p => !p.retirado && p.estado !== 'fechado' && v.s.trabalhos[p.trabalhoId]?.coord === v.eu!.id);
  const recados = porOuvir(v.s).filter(r => v.s.trabalhos[r.trabalhoId!].coord === v.eu!.id);
  const lista = (l: typeof itens, dir: (i: typeof itens[0]) => any) => <ul class="simples">{l.map(i => <li key={i.x.id}><a href={`#/tarefa/${i.t.id}/${i.x.id}`}><div><strong>{i.x.nome}</strong><span>{i.t.nome}</span></div><Prio x={i.x} />{dir(i)}<ChevronRight size={16} /></a></li>)}</ul>;
  const prazo = (i: typeof itens[0]) => <span class={`lado ${atrasada(i.x, h) ? 'tarde' : ''}`}>{curta(i.x.prazo)}<small>{nomeDe(i.x.resp)}</small></span>;
  return <><Cumprimento nome={v.eu!.nome}><a class="botao" href="#/novo"><Plus size={16} />Novo trabalho</a></Cumprimento>
    {!aprovar && !recados.length && !verificar.length && !problemas.length && !perto.length && !porDar && !materiaisPorTratar(v.s, meus).length && <Vazio>Não há nada à sua espera.</Vazio>}
    {problemas.length > 0 && <section><h2>Problemas</h2>{problemas.map(p => <CartaoProblema key={p.id} p={p} podeGerir comTrabalho />)}</section>}
    {recados.length > 0 && <Recados lista={recados} comTarefa />}
    <EquipaHoje trabalhos={meus} so="fora" />
    <MateriaisHoje trabalhos={meus} />
    <PorAprovar trabalhos={abertos} />
    {verificar.length > 0 && <section><h2>Para verificar</h2>{lista(verificar, i => <span class="lado">{nomeDe(i.x.feitaPor)}</span>)}</section>}
    {porDar > 0 && <section><div class="cabeca"><h2>Sem responsável <span class="n">{porDar}</span></h2><button class="botao claro" onClick={() => setDar(true)}><UserPlus size={16} />Atribuir</button></div>{semResp.length > 0 && lista(semResp, () => null)}</section>}
    {perto.length > 0 && <section><h2>Prazos</h2>{lista(perto.slice(0, 3), prazo)}{perto.length > 3 && <Expandir titulo="Mais prazos" n={perto.length - 3}>{lista(perto.slice(3), prazo)}</Expandir>}</section>}
    {meus.length > 0 && <div class="expandidos"><EquipaHoje trabalhos={meus} so="resto" /><Expandir titulo="Calendário"><Calendario marcos={marcosDe(meus)} /></Expandir><Expandir titulo="Quem faz o quê"><PorPessoa s={v.s} trabalhos={meus} /></Expandir></div>}{dar && <Atribuir fechar={() => setDar(false)} />}</>;
}
