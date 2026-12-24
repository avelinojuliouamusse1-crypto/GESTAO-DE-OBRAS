import { useState } from 'preact/hooks';
import { ChevronLeft, ChevronRight } from 'lucide-preact';
import { longa } from '../../partilhado/datas.ts';
import { diarioDe, diasDe, estadoNoDia, type Dia } from '../../partilhado/diario.ts';
import type { Trabalho } from '../../partilhado/tipos.ts';
import { useVista } from '../dados.ts';
import { Expandir, Fotos, Historico, nomeDe, Vazio } from '../ui.tsx';

/** O que se passou numa obra num dia. */
export function DiaObra({ d, trabalhoId }: { d: Dia; trabalhoId: string }) {
  return <div class="dia-obra"><p><strong>Equipa:</strong> {d.pessoas.map(nomeDe).join(', ')}</p>
    {d.tarefas.length > 0 && <div><h3>Tarefas</h3><ul>{d.tarefas.map(x => <li key={x.id}><a href={`#/tarefa/${trabalhoId}/${x.id}`}>{x.nome}</a>: {estadoNoDia(x).toLowerCase()}</li>)}</ul></div>}
    {d.problemas.length > 0 && <div><h3>Problemas</h3><ul>{d.problemas.map(r => <li key={r.id}>{nomeDe(r.pessoa)}: {r.texto}{r.nota && `. ${r.nota}`}</li>)}</ul></div>}
    {d.fotos.length > 0 && <div><h3>Fotografias</h3><Fotos ids={d.fotos} /></div>}</div>;
}
export function Diario({ t }: { t: Trabalho }) {
  const { s } = useVista(), dias = diasDe(s, t.id), [escolhido, setDia] = useState(''), dia = dias.includes(escolhido) ? escolhido : dias[0];
  if (!dia) return <Vazio>Ainda não há registos.</Vazio>;
  const i = dias.indexOf(dia), d = diarioDe(s, t, dia);
  return <><div class="dia-nav"><button type="button" class="so-icone" aria-label="Dia anterior com registos" disabled={i === dias.length - 1} onClick={() => setDia(dias[i + 1])}><ChevronLeft /></button>
      <strong aria-live="polite">{longa(dia)}</strong>
      <button type="button" class="so-icone" aria-label="Dia seguinte com registos" disabled={i === 0} onClick={() => setDia(dias[i - 1])}><ChevronRight /></button></div>
    <DiaObra d={d} trabalhoId={t.id} />
    <Expandir key={dia} titulo="Todos os registos do dia" n={d.registos.length}><Historico lista={d.registos} /></Expandir></>;
}
