import { useState } from 'preact/hooks';
import { ChevronLeft, ChevronRight } from 'lucide-preact';
import { atrasada, etapaActual } from '../../partilhado/calculos.ts';
import { curta, diferenca, hoje, somar } from '../../partilhado/datas.ts';
import { etapaFeita } from '../../partilhado/estado.ts';
import { useVista } from '../dados.ts';
import { Vazio } from '../ui.tsx';

const SEMANAS = 8;
export function Planeamento() {
  const v = useVista(), h = hoje(), [salto, setSalto] = useState(0);
  const dow = (new Date(h + 'T12:00').getDay() + 6) % 7, de = somar(h, -dow - 14 + salto * 28), n = SEMANAS * 7, pos = (d: string) => diferenca(de, d) / n * 100;
  const l = Object.values(v.s.trabalhos).filter(t => t.estado !== 'concluido').sort((a, b) => a.entrega < b.entrega ? -1 : 1);
  return <><div class="cabeca"><h1>Datas</h1><div class="linha"><button class="botao claro" aria-label="Antes" onClick={() => setSalto(salto - 1)}><ChevronLeft size={18} /></button><button class="botao claro" onClick={() => setSalto(0)}>Hoje</button><button class="botao claro" aria-label="Depois" onClick={() => setSalto(salto + 1)}><ChevronRight size={18} /></button></div></div>
    <p class="legenda"><span class="feita" />Feita<span class="agora" />Agora<span class="tarde" />Atrasada<span />Por fazer</p>
    {l.length ? <div class="datas"><div class="regua" aria-hidden="true">{Array.from({ length: SEMANAS }, (_, i) => <span key={i} style={{ left: `${i / SEMANAS * 100}%` }}>{curta(somar(de, i * 7))}</span>)}</div>
      {l.map(t => { const act = etapaActual(t); return <a key={t.id} class="faixa-datas" href={`#/trabalho/${t.id}`}><span class="nome"><strong>{t.nome}</strong><small>{curta(t.entrega)}</small></span>
        <span class="pista">{h >= de && diferenca(de, h) < n && <i class="hoje" style={{ left: `${pos(h)}%` }} />}{t.etapas.map(e => { const a = Math.max(0, pos(e.inicio)), b = Math.min(100, pos(somar(e.fim, 1))); return b > a ? <i key={e.id} title={`${e.nome}: ${curta(e.inicio)} a ${curta(e.fim)}`} class={`trecho ${etapaFeita(e) ? 'feita' : e.tarefas.some(x => atrasada(x, h)) ? 'tarde' : e === act ? 'agora' : ''}`} style={{ left: `${a}%`, width: `${b - a}%` }} /> : null; })}</span></a>; })}</div> : <Vazio>Não há trabalhos para mostrar.</Vazio>}</>;
}
