import { useState } from 'preact/hooks';
import { porAcabar, tarefas } from '../partilhado/calculos.ts';
import { curta, hoje, paraDia, somar } from '../partilhado/datas.ts';
import type { Trabalho } from '../partilhado/tipos.ts';
import { inicioSemana } from './graficos.tsx';
import { Vazio } from './ui.tsx';

const N = 6, ALTO = 120;
/** Tarefas entregues em cada uma das últimas semanas, no prazo e depois do prazo. */
function entregues(ts: Trabalho[], h: string) {
  const l = Array.from({ length: N }, (_, i) => ({ de: somar(inicioSemana(h), (i - N + 1) * 7), certas: 0, tarde: 0 }));
  for (const x of ts.flatMap(tarefas)) {
    if (!x.prontaEm || porAcabar(x)) continue;
    const dia = paraDia(new Date(x.prontaEm)), s = l.find(s => s.de === inicioSemana(dia));
    if (s) dia <= x.prazo ? s.certas++ : s.tarde++;
  }
  return l;
}
export function Semanas({ trabalhos }: { trabalhos: Trabalho[] }) {
  const l = entregues(trabalhos, hoje()), [sel, setSel] = useState(N - 1), maior = Math.max(...l.map(s => s.certas + s.tarde)), s = l[sel], total = s.certas + s.tarde;
  if (!maior) return <Vazio>Ainda não há tarefas entregues nas últimas semanas.</Vazio>;
  const alto = (n: number) => ({ height: `${n / maior * ALTO}px` });
  return <div class="semanas-g"><p class="legenda-c"><i class="certas" />No prazo<i class="fora-p" />Depois do prazo</p>
    <div class="colunas-g">{l.map((s, i) => <button key={s.de} type="button" aria-pressed={sel === i} aria-label={`Semana de ${curta(s.de)}: ${s.certas} no prazo, ${s.tarde} depois do prazo`} onClick={() => setSel(i)}>
      <b>{s.certas + s.tarde}</b><span class="pilha" style={{ animationDelay: `${i * 70}ms` }}>{s.tarde > 0 && <i class="fora-p" style={alto(s.tarde)} />}{s.certas > 0 && <i class="certas" style={alto(s.certas)} />}</span><span>{curta(s.de)}</span></button>)}</div>
    <p aria-live="polite">{sel === N - 1 ? 'Esta semana' : `Semana de ${curta(s.de)}`}: {total === 0 ? 'nenhuma tarefa entregue.' : `${total} ${total === 1 ? 'entregue' : 'entregues'}, ${s.certas} no prazo.`}</p></div>;
}
