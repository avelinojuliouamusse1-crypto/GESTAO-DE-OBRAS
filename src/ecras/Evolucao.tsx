import { curta } from '../../partilhado/datas.ts';
import { evolucaoDe } from '../../partilhado/diario.ts';
import type { Trabalho } from '../../partilhado/tipos.ts';
import { useVista } from '../dados.ts';
import { Fotos, Vazio } from '../ui.tsx';

/** A obra a avançar, em fotografias: cada etapa, do primeiro dia para o último. */
export function Evolucao({ t }: { t: Trabalho }) {
  const l = evolucaoDe(useVista().s, t);
  if (!l.length) return <Vazio>Ainda não há fotografias do trabalho feito.</Vazio>;
  return <ol class="evolucao">{l.map(e => <li key={e.id}><h3>{e.nome}</h3><div class="evolucao-dias">{e.dias.map(d => <div key={d.dia}><span class="dica">{curta(d.dia)}</span><Fotos ids={d.fotos} /></div>)}</div></li>)}</ol>;
}
