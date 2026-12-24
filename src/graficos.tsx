import { useState } from 'preact/hooks';
import { ChevronLeft, ChevronRight } from 'lucide-preact';
import { atrasada, porAcabar, SITUACOES, type Situacao } from '../partilhado/calculos.ts';
import { curta, diferenca, hoje, longa, somar } from '../partilhado/datas.ts';
import { AREAS, type Area, type Estado, type Etapa, type Tarefa, type Trabalho } from '../partilhado/tipos.ts';
import { useConta } from './movimento.ts';
import { IconeSit, nomeDe, Vazio } from './ui.tsx';

/** Vermelho, carvão e rosa da marca. A cor de cada área é sempre a mesma e vai sempre com o nome. */
export const COR_AREA: Record<Area, string> = { interiores: '#E31E24', pedras: '#1D1D1F', construcao: '#F2A0A2' };
/** Carvão, vermelho, cinza e rosa da MQS. O verde-petróleo é o complementar do vermelho e diz que está bem. */
const COR_SIT: Record<Situacao, string> = { bloqueado: '#1D1D1F', atrasado: '#E31E24', parado: '#8E8589', risco: '#F2A0A2', dia: '#00857C', suspenso: '#C9C2C5', concluido: '#00857C' };
export const inicioSemana = (d: string) => somar(d, -((new Date(d + 'T12:00').getDay() + 6) % 7));
export const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export function Cumprimento({ nome, children }: { nome: string; children?: any }) {
  const h = new Date().getHours();
  return <header class="cabeca"><h1>{h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}, {nome}</h1>{children}</header>;
}
/** Rosca por situação. Tocar numa fatia, ou no nome, escolhe-a; tocar outra vez volta ao total. */
export function Rosca({ contas, escolha, escolher }: { contas: [Situacao, number][]; escolha: Situacao | null; escolher: (s: Situacao | null) => void }) {
  const [sobre, setSobre] = useState<Situacao | null>(null), l = contas.filter(x => x[1]), total = l.reduce((n, x) => n + x[1], 0), R = 58, C = 2 * Math.PI * R; let p = 0;
  const vista = sobre ?? escolha, n = l.find(x => x[0] === vista)?.[1] ?? total, conta = useConta(n);
  if (!total) return <Vazio>Não há trabalhos activos.</Vazio>;
  const tocar = (s: Situacao) => { setSobre(null); escolher(escolha === s ? null : s); };
  return <div class="rosca"><svg viewBox="0 0 150 150" aria-hidden="true">{l.map(([s, q], i) => { const c = q / total * C, folga = l.length > 1 ? 3 : 0, d = <circle key={s} class={escolha && escolha !== s ? 'apagada' : ''} cx="75" cy="75" r={R} fill="none" stroke={COR_SIT[s]} stroke-width={vista === s ? 23 : 18} stroke-dasharray={`${Math.max(1, c - folga)} ${C}`} stroke-dashoffset={-p} transform="rotate(-90 75 75)" style={{ animationDelay: `${i * 110}ms` }} onClick={() => tocar(s)} onMouseEnter={() => setSobre(s)} onMouseLeave={() => setSobre(null)} />; p += c; return d; })}
    <text x="75" y="78" text-anchor="middle" class="n-rosca">{conta}</text><text x="75" y="95" text-anchor="middle" class="t-rosca">{vista ? SITUACOES[vista] : n === 1 ? 'activo' : 'activos'}</text></svg>
    <ul>{l.map(([s, q]) => <li key={s} onMouseEnter={() => setSobre(s)} onMouseLeave={() => setSobre(null)}><button type="button" aria-pressed={escolha === s} onClick={() => tocar(s)}><i style={{ background: COR_SIT[s] }} /><IconeSit s={s} size={15} />{SITUACOES[s]}<b>{q}</b></button></li>)}</ul></div>;
}
export type Marco = { dia: string; nome: string; onde: string; href: string; entrega: boolean };
export function Calendario({ marcos, tudo }: { marcos: Marco[]; tudo?: boolean }) {
  const h = hoje(), [mes, setMes] = useState(h.slice(0, 7)), [sel, setSel] = useState(h), [a, m] = mes.split('-').map(Number);
  const de = inicioSemana(`${mes}-01`), dias = Array.from({ length: 42 }, (_, i) => somar(de, i)).slice(0, somar(de, 35).startsWith(mes) ? 42 : 35);
  const mudar = (n: number) => { const d = new Date(a, m - 1 + n, 1); setMes(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  const por = new Map<string, Marco[]>(); marcos.forEach(x => por.set(x.dia, [...por.get(x.dia) ?? [], x])); const l = por.get(sel) ?? [];
  return <div class="calendario"><div class="mes"><button class="so-icone" aria-label="Mês anterior" onClick={() => mudar(-1)}><ChevronLeft size={18} /></button><strong aria-live="polite">{MESES[m - 1]} {a}</strong><button class="so-icone" aria-label="Mês seguinte" onClick={() => mudar(1)}><ChevronRight size={18} /></button></div>
    <div class="dias">{DIAS.map(d => <span key={d}>{d}</span>)}{dias.map(d => { const x = por.get(d) ?? [], e = x.some(y => y.entrega); return <button key={d} class={`${d.startsWith(mes) ? '' : 'fora'} ${d === h ? 'hoje-c' : ''}`} aria-pressed={sel === d} aria-label={`${longa(d)}${x.length ? `, ${x.length} ${x.length === 1 ? 'prazo' : 'prazos'}` : ''}`} onClick={() => setSel(d)}>{Number(d.slice(8))}{x.length > 0 && <i class={e ? 'entrega' : ''} />}</button>; })}</div>
    <p class="legenda-c"><i class="entrega" />Entrega ao cliente<i />Prazo de tarefa</p>
    <div class="do-dia"><strong>{sel === h ? 'Hoje' : curta(sel)}</strong>{l.length ? <ul>{l.slice(0, tudo ? undefined : 4).map((x, i) => <li key={i}><a href={x.href}>{x.nome}</a><span>{x.onde}</span></li>)}{!tudo && l.length > 4 && <li>e mais {l.length - 4}</li>}</ul> : <p class="dica">Sem prazos neste dia.</p>}</div></div>;
}
export function marcosDe(ts: Trabalho[]): Marco[] {
  return ts.filter(t => t.estado === 'activo').flatMap(t => [{ dia: t.entrega, nome: `Entrega: ${t.nome}`, onde: t.cliente, href: `#/trabalho/${t.id}`, entrega: true },
    ...t.etapas.flatMap(e => e.tarefas.filter(porAcabar).map(x => ({ dia: x.prazo, nome: x.nome, onde: `${t.nome} · ${nomeDe(x.resp)}`, href: `#/tarefa/${t.id}/${x.id}`, entrega: false })))]);
}
/** Quem faz o quê nas próximas semanas. Tarefas em simultâneo ficam em linhas diferentes. */
export function PorPessoa({ s, trabalhos }: { s: Estado; trabalhos: Trabalho[] }) {
  const h = hoje(), [salto, setSalto] = useState(0), de = somar(inicioSemana(h), salto * 7), N = 28, pos = (d: string) => diferenca(de, d) / N * 100;
  const itens: { t: Trabalho; e: Etapa; x: Tarefa }[] = trabalhos.filter(t => t.estado === 'activo').flatMap(t => t.etapas.flatMap(e => e.tarefas.filter(porAcabar).map(x => ({ t, e, x }))));
  const linhas = Object.values(s.pessoas).filter(p => p.activa).map(p => {
    const todas = itens.filter(i => i.x.resp === p.id), tarde = todas.filter(i => atrasada(i.x, h)).length, pistas: typeof itens[] = [];
    for (const i of todas.filter(i => i.x.prazo >= de && i.e.inicio < somar(de, N)).sort((a, b) => a.e.inicio < b.e.inicio ? -1 : 1)) { const l = pistas.find(l => l.at(-1)!.x.prazo < i.e.inicio); if (l) l.push(i); else pistas.push([i]); }
    return { p, todas, tarde, pistas };
  }).filter(l => l.todas.length);
  const areas = [...new Set(itens.map(i => i.t.area))];
  return <div class="cartao"><div class="cabeca"><p class="legenda-c">{(Object.keys(AREAS) as Area[]).filter(a => areas.includes(a)).map(a => <><i style={{ background: COR_AREA[a] }} />{AREAS[a]}</>)}</p><div class="linha"><button class="so-icone" aria-label="Semana anterior" onClick={() => setSalto(salto - 1)}><ChevronLeft size={18} /></button><button class="ligacao" onClick={() => setSalto(0)}>Esta semana</button><button class="so-icone" aria-label="Semana seguinte" onClick={() => setSalto(salto + 1)}><ChevronRight size={18} /></button></div></div>
    {linhas.length ? <div class="rola"><div class="pessoas-g"><div class="semanas"><span />{[0, 1, 2, 3].map(i => <span key={i}>{curta(somar(de, i * 7))}</span>)}</div>
      {linhas.map(({ p, tarde, pistas }) => <div class="pessoa-g" key={p.id}><div><strong>{p.nome}</strong><span>{p.equipa}</span>{tarde > 0 && <span class="tarde">{tarde} {tarde === 1 ? 'atrasada' : 'atrasadas'}</span>}</div>
        <div class="pistas">{h >= de && diferenca(de, h) < N && <i class="hoje" style={{ left: `${pos(h)}%` }} />}{(pistas.length ? pistas : [[]]).map((l, k) => <div key={k}>{l.map(({ t, e, x }) => { const a = Math.max(0, pos(e.inicio)), b = Math.min(100, pos(somar(x.prazo, 1))), w = b - a, d = `${x.nome}, ${t.nome}, ${curta(e.inicio)} a ${curta(x.prazo)}`; return <a key={x.id} href={`#/tarefa/${t.id}/${x.id}`} title={d} aria-label={d} class={t.area === 'construcao' ? 'claro' : ''} style={{ left: `${a}%`, width: `calc(${w}% - 2px)`, background: COR_AREA[t.area] }}>{w > 9 ? t.nome : ''}</a>; })}</div>)}</div></div>)}</div></div> : <Vazio>Não há tarefas atribuídas por acabar.</Vazio>}</div>;
}
