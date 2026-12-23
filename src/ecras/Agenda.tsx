import { useState } from 'preact/hooks';
import { ChevronLeft, ChevronRight } from 'lucide-preact';
import { atrasada, porAcabar } from '../../partilhado/calculos.ts';
import { curta, hoje, longa, somar } from '../../partilhado/datas.ts';
import { agenda, filtrar, itensDe, porOrdem } from '../../partilhado/quadro.ts';
import { useVista } from '../dados.ts';
import { Calendario, DIAS, inicioSemana, marcosDe } from '../graficos.tsx';
import { Expandir, nomeDe, Vazio } from '../ui.tsx';
import { Filtros, LinhaTarefa, useFiltro, Vistas } from './Quadro.tsx';

type Escala = 'dia' | 'semana' | 'mes';
/** Os prazos e as etapas que já existem, por dia, semana ou mês. */
export function Agenda({ q }: { q: URLSearchParams }) {
  const v = useVista(), h = hoje(), u = useFiltro(q, 'calendario'), [escala, setEscala] = useState<Escala>('semana'), [dia, setDia] = useState(h);
  const l = filtrar(itensDe(Object.values(v.s.trabalhos).filter(t => t.estado === 'activo')), u.f, v.s, v.eu!.id, h), tarde = l.filter(i => atrasada(i.x, h)).sort(porOrdem), passo = escala === 'dia' ? 1 : 7, seg = inicioSemana(dia), d = agenda(l, dia);
  // Com filtro de tarefa, a entrega do trabalho só aparece se alguma tarefa dele passar.
  const ids = new Set(l.map(i => i.x.id)), marcos = marcosDe([...new Set(l.map(i => i.t))]).filter(m => m.entrega || ids.has(m.href.split('/').at(-1)!));
  return <><div class="cabeca"><h1>Trabalhos</h1></div><Vistas em="calendario" /><Filtros em="calendario" u={u} />
    <div class="escala"><div class="opcoes" role="group" aria-label="Mostrar">{([['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']] as [Escala, string][]).map(([k, n]) => <label key={k}><input type="radio" name="escala" checked={escala === k} onChange={() => setEscala(k)} /><span>{n}</span></label>)}</div>
      {escala !== 'mes' && <div class="anda"><button class="so-icone" aria-label="Anterior" onClick={() => setDia(somar(dia, -passo))}><ChevronLeft size={18} /></button><strong aria-live="polite">{escala === 'dia' ? (dia === h ? 'Hoje' : longa(dia)) : `${curta(seg)} a ${curta(somar(seg, 6))}`}</strong><button class="so-icone" aria-label="Seguinte" onClick={() => setDia(somar(dia, passo))}><ChevronRight size={18} /></button>{dia !== h && <button class="ligacao" onClick={() => setDia(h)}>Hoje</button>}</div>}</div>
    {tarde.length > 0 && <Expandir titulo="Atrasadas" n={tarde.length}><ul class="simples">{tarde.map(i => <LinhaTarefa key={i.x.id} i={i} />)}</ul></Expandir>}
    {escala === 'mes' && <div class="cartao"><Calendario marcos={marcos} tudo /></div>}
    {escala === 'semana' && (agendaVazia(l, seg) ? <Vazio>Sem prazos nesta semana.</Vazio> : <div class="semana">{DIAS.map((n, k) => { const x = somar(seg, k), a = agenda(l, x), vazio = !a.acabam.length && !a.entregas.length; return <section key={x} class={`dia-s ${x === h ? 'hoje-s' : ''} ${k === 6 ? 'folga' : ''} ${vazio && x !== h ? 'vazio-s' : ''}`}><h3><span>{n}</span><span>{curta(x)}</span></h3>
      <ul>{a.entregas.map(t => <li key={t.id}><a class="entrega-s" href={`#/trabalho/${t.id}`}>Entrega: {t.nome}</a></li>)}{a.acabam.map(i => <li key={i.x.id}><a href={`#/tarefa/${i.t.id}/${i.x.id}`}>{i.x.nome}</a><span>{i.t.nome}, {nomeDe(i.x.resp)}</span></li>)}</ul></section>; })}</div>)}
    {escala === 'dia' && <>{d.entregas.length > 0 && <section><h2>Entregas ao cliente</h2><ul class="simples">{d.entregas.map(t => <li key={t.id}><a href={`#/trabalho/${t.id}`}><div><strong>{t.nome}</strong><span>{t.cliente}</span></div><ChevronRight size={16} /></a></li>)}</ul></section>}
      <section><h2>Acabam neste dia</h2>{d.acabam.length ? <ul class="simples">{d.acabam.map(i => <LinhaTarefa key={i.x.id} i={i} prazo={false} />)}</ul> : <Vazio>Nenhuma tarefa acaba neste dia.</Vazio>}</section>
      {d.decorrem.length > 0 && <section><h2>Previstas para estes dias</h2><ul class="simples">{d.decorrem.map(i => <LinhaTarefa key={i.x.id} i={i} />)}</ul></section>}</>}</>;
}
const agendaVazia = (l: Parameters<typeof agenda>[0], seg: string) => { const fim = somar(seg, 6), h = hoje(); return !(h >= seg && h <= fim) && !l.some(i => (porAcabar(i.x) && i.x.prazo >= seg && i.x.prazo <= fim) || (i.t.entrega >= seg && i.t.entrega <= fim)); };
