import { AlertTriangle, CheckCheck, ChevronRight, Hammer, Lock } from 'lucide-preact';
import { hoje } from '../../partilhado/datas.ts';
import { prioritaria, travadaPor } from '../../partilhado/estado.ts';
import type { Etapa, Tarefa, Trabalho } from '../../partilhado/tipos.ts';
import { urlFoto, useVista } from '../dados.ts';
import { Expandir, Prio } from '../ui.tsx';
import { MinhaDisponibilidade } from './Disponibilidade.tsx';
import { prazoCurto, TarefaTerreno } from './TarefaTerreno.tsx';

type Item = { t: Trabalho; e: Etapa; x: Tarefa; presa: boolean };
const Lista = ({ lista }: { lista: Item[] }) => <ul class="obras">{lista.map(({ t, x, presa }) => {
  const I = x.estado === 'pronta' ? CheckCheck : x.estado === 'bloqueada' || x.devolvida ? AlertTriangle : presa ? Lock : Hammer, p = prazoCurto(x);
  return <li key={x.id} class={x.estado === 'pronta' ? 'concluida' : ''}><a href={`#/tarefa/${t.id}/${x.id}`}><span class="figura">{x.referencias[0] ? <img src={urlFoto(x.referencias[0])} alt="" /> : <I size={26} />}</span>
    <span><strong>{x.nome}</strong><span>{t.nome}</span><Prio x={x} /><b class={`sit ${presa ? 'espera' : x.estado} ${p === 'Atrasado' || x.devolvida ? 'tarde' : ''}`}>{x.devolvida ? 'Corrigir' : x.estado === 'pronta' ? 'Terminado' : x.estado === 'bloqueada' ? 'Parado' : presa ? 'Ainda não' : p}</b></span><ChevronRight size={24} /></a></li>;
})}</ul>;

/** Abre logo no trabalho do momento. Os outros ficam por baixo. */
export function Terreno() {
  const v = useVista(), h = hoje();
  const todas: Item[] = Object.values(v.s.trabalhos).filter(t => t.estado === 'activo').flatMap(t => t.etapas.flatMap(e => e.tarefas.filter(x => x.resp === v.eu!.id && x.estado !== 'verificada').map(x => ({ t, e, x, presa: !!travadaPor(t, e.id) }))))
    .sort((a, b) => Number(prioritaria(b.x)) - Number(prioritaria(a.x)) || (a.x.prazo < b.x.prazo ? -1 : 1));
  const curso = todas.filter(i => i.x.estado === 'curso').sort((a, b) => Number(!!b.x.devolvida) - Number(!!a.x.devolvida)), ja = todas.filter(i => i.x.estado === 'fazer' && !i.presa && (i.x.devolvida || i.e.inicio <= h || i.x.prazo <= h));
  const [agora, ...outros] = [...curso, ...ja, ...todas.filter(i => i.x.estado === 'bloqueada')];
  const entregues = todas.filter(i => i.x.estado === 'pronta'), depois = todas.filter(i => i !== agora && !outros.includes(i) && !entregues.includes(i));
  return <>{agora ? <TarefaTerreno key={agora.x.id} trabalhoId={agora.t.id} tarefaId={agora.x.id} /> : <div class="sinal bom"><CheckCheck size={42} /><strong>Olá, {v.eu!.nome}</strong><p>Agora não tem trabalho para fazer.</p></div>}
    {outros.length > 0 && <section><h2>Outros trabalhos</h2><Lista lista={outros} /></section>}
    {depois.length > 0 && <Expandir titulo="A seguir" n={depois.length}><Lista lista={depois} /></Expandir>}
    {entregues.length > 0 && <Expandir titulo="Terminados" n={entregues.length}><Lista lista={entregues} /></Expandir>}
    <MinhaDisponibilidade /></>;
}
