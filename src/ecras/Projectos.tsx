import { AlertTriangle, ArrowLeft, ChevronRight, Clock, Images, Leaf } from 'lucide-preact';
import { porAcabar, tarefas } from '../../partilhado/calculos.ts';
import { curta, hoje } from '../../partilhado/datas.ts';
import { travadaPor } from '../../partilhado/estado.ts';
import { capa, relevancia, type Relevancia } from '../../partilhado/projecto.ts';
import type { Trabalho } from '../../partilhado/tipos.ts';
import { urlFoto, useVista } from '../dados.ts';
import { Cumprimento } from '../graficos.tsx';
import { Estado, Expandir, Historico, Prio, Vazio } from '../ui.tsx';
import { Cliente, Documentos } from './Documentos.tsx';
import { CartaoProblema } from './Tarefa.tsx';

const NIVEL = { 3: { nome: 'Primeiro', I: AlertTriangle }, 2: { nome: 'Esta semana', I: Clock }, 1: { nome: 'Sem pressa', I: Leaf } };
const Motivo = ({ r }: { r: Relevancia }) => { const { I } = NIVEL[r.nivel]; return <span class={`motivo n${r.nivel}`}><I size={14} />{r.motivo}</span>; };
function Capa({ t }: { t: Trabalho }) { const v = useVista(), c = capa(v.s, t); return c ? <img src={urlFoto(c)} alt="" /> : <span class="sem-capa"><Images size={34} /></span>; }

/** Projectos em imagens, por ordem do que pede atenção primeiro. */
export function Projectos() {
  const v = useVista(), h = hoje(), todos = Object.values(v.s.trabalhos), l = todos.filter(t => t.estado !== 'concluido').map(t => ({ t, r: relevancia(t, v.eu!.id, h) })).sort((a, b) => b.r.nivel - a.r.nivel || (a.r.prazo < b.r.prazo ? -1 : 1)), feitos = todos.filter(t => t.estado === 'concluido');
  const cartao = (t: Trabalho, r?: Relevancia) => <li key={t.id}><a class="proj" href={`#/trabalho/${t.id}`}><Capa t={t} />{r && <Motivo r={r} />}<span class="leg"><strong>{t.nome}</strong><span>{[t.cliente, t.ficha.tipologia].filter(Boolean).join(' · ')}</span></span></a></li>;
  return <><Cumprimento nome={v.eu!.nome} />{!todos.length && <Vazio>Ainda não tem projectos. Aparecem aqui quando a coordenação lhe der uma tarefa.</Vazio>}
    {([3, 2, 1] as const).map(n => { const g = l.filter(x => x.r.nivel === n); return g.length > 0 && <section key={n}><h2>{NIVEL[n].nome}</h2><ul class={`projs n${n}`}>{g.map(x => cartao(x.t, x.r))}</ul></section>; })}
    {feitos.length > 0 && <div class="expandidos"><Expandir titulo="Concluídos" n={feitos.length}><ul class="projs n1">{feitos.map(t => cartao(t))}</ul></Expandir></div>}</>;
}
const Linhas = ({ l, onde }: { l: ReturnType<typeof minhas>; onde?: boolean }) => <ul class="simples">{l.map(({ t, x }) => <li key={x.id}><a href={`#/tarefa/${t.id}/${x.id}`}><div><strong>{x.nome}</strong><span>{[onde && t.nome, `até ${curta(x.prazo)}`].filter(Boolean).join(' · ')}</span></div><Prio x={x} /><Estado e={x.estado} /><ChevronRight size={16} /></a></li>)}</ul>;
const minhas = (ts: Trabalho[], eu: string) => ts.flatMap(t => t.etapas.flatMap(e => e.tarefas.filter(x => x.resp === eu && x.estado !== 'verificada').map(x => ({ t, x, presa: !!travadaPor(t, e.id) })))).sort((a, b) => a.x.prazo < b.x.prazo ? -1 : 1);
export function MinhasTarefas() {
  const v = useVista(), l = minhas(Object.values(v.s.trabalhos).filter(t => t.estado === 'activo'), v.eu!.id), agora = l.filter(i => !i.presa && porAcabar(i.x)), depois = l.filter(i => i.presa && porAcabar(i.x)), entregues = l.filter(i => i.x.estado === 'pronta');
  return <><h1>Tarefas</h1>{agora.length ? <Linhas l={agora} onde /> : <Vazio>Não tem tarefas por fazer.</Vazio>}
    {depois.length + entregues.length > 0 && <div class="expandidos">{depois.length > 0 && <Expandir titulo="À espera de outra etapa" n={depois.length}><Linhas l={depois} onde /></Expandir>}{entregues.length > 0 && <Expandir titulo="Entregues, por verificar" n={entregues.length}><Linhas l={entregues} onde /></Expandir>}</div>}</>;
}
export function ProjectoPagina({ id }: { id: string }) {
  const v = useVista(), t = v.s.trabalhos[id]; if (!t) return <Vazio>Este projecto não existe ou foi removido.</Vazio>;
  const l = minhas([t], v.eu!.id), probs = Object.values(v.s.problemas).filter(p => p.trabalhoId === id && !p.retirado && p.estado !== 'fechado'), feitas = tarefas(t).filter(x => x.resp === v.eu!.id && x.estado === 'verificada').length;
  return <><a class="voltar" href="#/inicio"><ArrowLeft size={16} />Projectos</a>
    <header class="heroi"><Capa t={t} />{t.estado !== 'concluido' && <Motivo r={relevancia(t, v.eu!.id, hoje())} />}<div><h1>{t.nome}</h1><p>{[t.local, t.modelo].filter(Boolean).join(' · ')}</p></div></header>
    {probs.map(p => <CartaoProblema key={p.id} p={p} podeGerir={false} />)}
    {l.some(i => !i.presa) && <section><h2>As minhas tarefas</h2><Linhas l={l.filter(i => !i.presa)} /></section>}
    <Cliente t={t} /><Documentos t={t} />
    <div class="expandidos">{l.some(i => i.presa) && <Expandir titulo="Tarefas seguintes" n={l.filter(i => i.presa).length}><Linhas l={l.filter(i => i.presa)} /></Expandir>}<Expandir titulo="Histórico"><Historico lista={v.s.registos.filter(r => r.trabalhoId === id)} /></Expandir></div>
    {!l.length && feitas > 0 && <p class="dica">As suas tarefas neste projecto estão feitas.</p>}</>;
}
