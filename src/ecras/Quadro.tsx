import { useState } from 'preact/hooks';
import { CalendarDays, ChevronRight, Columns3, Ellipsis, List, Lock } from 'lucide-preact';
import { acimaDoLimite, atrasada } from '../../partilhado/calculos.ts';
import { curta, hoje } from '../../partilhado/datas.ts';
import { gere, pontos, prioritaria } from '../../partilhado/estado.ts';
import { COLUNAS, filtrar, itensDe, mover, porOrdem, PRAZOS, type Filtro, type Item, type Movimento } from '../../partilhado/quadro.ts';
import { AREAS, ESTADOS_TAREFA, type EstadoTarefa } from '../../partilhado/tipos.ts';
import { agir, useVista } from '../dados.ts';
import { Avatar, Estado, Expandir, Janela, nomeDe, Prio, useAccao, Vazio } from '../ui.tsx';
import { Devolver, Entregar, NovoProblema, Planear, Sinais } from './Tarefa.tsx';

/** Três maneiras de ver o mesmo trabalho. */
export function Vistas({ em }: { em: 'trabalhos' | 'quadro' | 'calendario' }) {
  return <nav class="vistas" aria-label="Ver como">{([['trabalhos', 'Lista', List], ['quadro', 'Quadro', Columns3], ['calendario', 'Calendário', CalendarDays]] as const).map(([k, n, I]) => <a key={k} href={`#/${k}`} aria-current={em === k ? 'page' : undefined}><I size={16} />{n}</a>)}</nav>;
}
export function LinhaTarefa({ i, prazo = true }: { i: Item; prazo?: boolean }) {
  const tarde = atrasada(i.x, hoje());
  return <li class={i.x.estado === 'verificada' ? 'concluida' : ''}><a href={`#/tarefa/${i.t.id}/${i.x.id}`}><div><strong>{i.x.nome}</strong><span>{i.t.nome} · {nomeDe(i.x.resp)}{prazo && ` · ${curta(i.x.prazo)}`}</span>{(prioritaria(i.x) || tarde) && <span class="sinais">{tarde && <b class="tarde">Atrasada</b>}<Prio x={i.x} /></span>}</div><Estado e={i.x.estado} /></a></li>;
}
const CHAVES = ['trabalho', 'area', 'resp', 'equipa', 'estado', 'prioridade', 'prazo', 'etiqueta'] as const;
/** Os filtros vivem no endereço: voltar atrás mantém o que se escolheu. */
export function useFiltro(q: URLSearchParams, em: string) {
  const v = useVista(), [texto, setTexto] = useState(''), padrao = v.eu!.papel === 'coordenador' ? 'meus' : '';
  const f: Filtro = Object.fromEntries(CHAVES.map(k => [k, q.get(k) ?? (k === 'trabalho' ? padrao : '')])); f.texto = texto;
  const muda = (k: string, x: string) => { const n = new URLSearchParams(q); if (x || (k === 'trabalho' && padrao)) n.set(k, x); else n.delete(k); location.hash = `#/${em}${n.size ? `?${n}` : ''}`; };
  return { f, muda, texto, setTexto, padrao };
}
export function Filtros({ em, u, semEstado }: { em: string; u: ReturnType<typeof useFiltro>; semEstado?: boolean }) {
  const v = useVista(), { f, muda, texto, setTexto, padrao } = u, ts = Object.values(v.s.trabalhos).filter(t => t.estado === 'activo').sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), ps = Object.values(v.s.pessoas).filter(p => p.activa).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  const equipas = [...new Set(ps.map(p => p.equipa).filter(Boolean))].sort(), Campo = (k: keyof Filtro, nome: string, opc: [string, string][], todos = 'Todos') => <label>{nome}<select value={f[k]} onChange={e => muda(k, e.currentTarget.value)}><option value="">{todos}</option>{opc.map(([a, n]) => <option key={a} value={a}>{n}</option>)}</select></label>;
  const nomes = [f.trabalho !== padrao && (f.trabalho === 'meus' ? 'Os que coordeno' : f.trabalho ? v.s.trabalhos[f.trabalho]?.nome : 'Todos os trabalhos'), f.area && AREAS[f.area as 'pedras'], f.resp && (f.resp === 'ninguem' ? 'Sem responsável' : nomeDe(f.resp)), f.equipa, f.estado && ESTADOS_TAREFA[f.estado as 'curso'], f.prioridade && 'Prioritárias', f.prazo && PRAZOS[f.prazo], f.etiqueta && v.s.etiquetas[f.etiqueta]?.nome].filter(Boolean);
  return <><label><span class="oculto">Procurar tarefa</span><input type="search" placeholder="Procurar tarefa, trabalho ou pessoa" value={texto} onInput={e => setTexto(e.currentTarget.value)} /></label>
    <div class="filtro-linha"><Expandir titulo={nomes.length ? `Filtro: ${nomes.join(', ')}` : 'Filtrar'}><div class="grelha filtros">
      {Campo('trabalho', 'Trabalho', [...(padrao || ts.some(t => t.coord === v.eu!.id) ? [['meus', 'Os que coordeno'] as [string, string]] : []), ...ts.map(t => [t.id, t.nome] as [string, string])])}
      {Campo('resp', 'Responsável', [['ninguem', 'Sem responsável'], ...ps.map(p => [p.id, p.nome] as [string, string])])}
      {Campo('prazo', 'Prazo', Object.entries(PRAZOS), 'Qualquer')}{Campo('prioridade', 'Prioridade', [['alta', 'Prioritárias']], 'Todas')}
      {Campo('area', 'Área', Object.entries(AREAS), 'Todas')}{equipas.length > 1 && Campo('equipa', 'Equipa', equipas.map(x => [x, x]), 'Todas')}
      {!semEstado && Campo('estado', 'Estado', COLUNAS.map(x => [x, ESTADOS_TAREFA[x]]))}{Campo('etiqueta', 'Etiqueta', Object.values(v.s.etiquetas).map(x => [x.id, x.nome]), 'Todas')}</div></Expandir>
      {nomes.length > 0 && <a class="ligacao" href={`#/${em}`}>Limpar</a>}</div></>;
}

type Janelas = { i: Item; ver: 'accoes' | 'entregar' | 'devolver' | 'problema' };
/** As acções que se fazem sem abrir a tarefa. */
function AccoesRapidas({ i, fechar, executar, erro }: { i: Item; fechar: () => void; executar: (p: EstadoTarefa) => void; erro: any }) {
  const v = useVista(), { t, x } = i, g = gere(v.eu!, t), m = COLUNAS.map(c => [c, mover(v.s, v.eu!.id, i, c)] as [EstadoTarefa, Movimento]), vai = m.filter(([, r]) => 'como' in r), seguinte = m.find(([c]) => c === ({ fazer: 'curso', curso: 'pronta', bloqueada: 'curso', pronta: 'verificada', verificada: 'curso' } as const)[x.estado])![1];
  return <Janela titulo={x.nome} fechar={fechar}><p class="sub">{t.nome}</p>
    <div class="campo"><strong>{ESTADOS_TAREFA[x.estado]}. Passar para</strong><div class="linha">{vai.map(([c]) => <button key={c} class="botao claro" onClick={() => executar(c)}>{ESTADOS_TAREFA[c]}</button>)}</div>{'erro' in seguinte && <p class="dica">{seguinte.erro}</p>}{erro}</div>
    {g && x.estado !== 'verificada' && <Planear t={t} x={x} />}
  </Janela>;
}
const MAX = 8;
export function Quadro({ q }: { q: URLSearchParams }) {
  const v = useVista(), h = hoje(), u = useFiltro(q, 'quadro'), [jan, setJan] = useState<Janelas | null>(null), [arrasta, setArrasta] = useState<Item | null>(null), [sobre, setSobre] = useState(''), [col, setCol] = useState<EstadoTarefa>('curso'), [mais, setMais] = useState<string[]>([]), [recusa, setRecusa] = useState(''), a = useAccao();
  const todos = itensDe(Object.values(v.s.trabalhos).filter(t => t.estado === 'activo')), l = filtrar(todos, u.f, v.s, v.eu!.id, h).sort(porOrdem), actual = jan && todos.find(i => i.x.id === jan.i.x.id);
  const cheios = acimaDoLimite(v.s).filter(c => l.some(i => i.x.resp === c.pessoa.id && i.x.estado === 'curso'));
  const executar = (i: Item, para: EstadoTarefa) => {
    setArrasta(null); setSobre(''); setRecusa('');
    if (i.x.estado === para) return;
    const r = mover(v.s, v.eu!.id, i, para);
    if ('erro' in r) return setRecusa(`"${i.x.nome}" não mudou. ${r.erro}`);
    if (r.como === 'directo') a.fazer(() => agir('tarefa.estado', { trabalhoId: i.t.id, tarefaId: i.x.id, de: i.x.estado, para }), () => setJan(null));
    else setJan({ i, ver: r.como });
  };
  const cartao = (i: Item) => { const p = pontos(i.x), meu = gere(v.eu!, i.t) || i.x.resp === v.eu!.id, tarde = atrasada(i.x, h); return <li key={i.x.id} class={`carta ${i.x.estado === 'verificada' ? 'concluida' : prioritaria(i.x) ? 'prioritaria' : ''} ${arrasta?.x.id === i.x.id ? 'leva' : ''}`} draggable={meu} onDragStart={e => { e.dataTransfer?.setData('text/plain', i.x.id); setRecusa(''); setArrasta(i); }} onDragEnd={() => { setArrasta(null); setSobre(''); }}>
    <a href={`#/tarefa/${i.t.id}/${i.x.id}`} draggable={false}><strong>{i.x.nome}</strong><span>{i.t.nome}</span></a>{meu && <button class="so-icone" aria-label={`Acções de ${i.x.nome}`} onClick={() => { setRecusa(''); setJan({ i, ver: 'accoes' }); }}><Ellipsis size={18} /></button>}
    {(prioritaria(i.x) || i.x.etiquetas.length > 0) && <p class="sinais"><Sinais x={i.x} /></p>}
    <p class="pe-carta"><Avatar id={i.x.resp} tam={22} /><span>{nomeDe(i.x.resp)}</span>{p.length > 0 && i.x.estado !== 'verificada' && <span>{p.filter(y => y.marca && y.marca !== 'falha').length}/{p.length} pontos</span>}<span class={tarde ? 'tarde' : ''}>{tarde ? 'Atrasada, ' : ''}{curta(i.x.prazo)}</span></p></li>; };
  return <><div class="cabeca"><h1>Trabalhos</h1></div><Vistas em="quadro" /><Filtros em="quadro" u={u} semEstado />
    {recusa && <p class="erro" role="alert">{recusa}</p>}{!jan && a.erro}
    {cheios.length > 0 && <p class="aviso neutro cheios">Com tarefas a mais em curso: {cheios.map((c, k) => <>{k > 0 && ', '}<a href={`#/quadro?trabalho=&resp=${c.pessoa.id}`}>{c.pessoa.nome}</a> ({c.n}, limite {c.limite})</>)}</p>}
    <div class="abas" role="group" aria-label="Coluna">{COLUNAS.map(c => <button key={c} aria-pressed={col === c} onClick={() => setCol(c)}>{ESTADOS_TAREFA[c]}<b>{l.filter(i => i.x.estado === c).length}</b></button>)}</div>
    {!todos.length ? <Vazio>Ainda não há tarefas.</Vazio> : <div class="quadro">{COLUNAS.map(c => {
      const d = l.filter(i => i.x.estado === c), ja = c === 'verificada' ? d.sort((x, y) => (x.x.prontaEm ?? '') < (y.x.prontaEm ?? '') ? 1 : -1) : d.filter(i => c !== 'fazer' || !i.presa), presas = c === 'fazer' ? d.filter(i => i.presa) : [], tudo = mais.includes(c), vai = arrasta && arrasta.x.estado !== c ? 'como' in mover(v.s, v.eu!.id, arrasta, c) : null;
      return <section key={c} class={`coluna ${col === c ? 'vista' : ''} ${vai === true ? 'aceita' : vai === false ? 'recusa' : ''} ${sobre === c ? 'sobre' : ''}`} onDragOver={e => { e.preventDefault(); if (sobre !== c) setSobre(c); }} onDrop={e => { e.preventDefault(); if (arrasta) executar(arrasta, c); }}>
        <h2>{ESTADOS_TAREFA[c]}<span class="n">{d.length}</span></h2>
        {ja.length > 0 ? <ul>{ja.slice(0, tudo ? undefined : MAX).map(cartao)}</ul> : <p class="dica">Nada aqui.</p>}{!tudo && ja.length > MAX && <button class="ligacao" onClick={() => setMais([...mais, c])}>Ver mais {ja.length - MAX}</button>}
        {presas.length > 0 && <details class="presas"><summary><ChevronRight size={15} /><Lock size={14} />À espera de outra etapa<span class="n">{presas.length}</span></summary><ul>{presas.slice(0, tudo ? undefined : MAX).map(cartao)}</ul>{!tudo && presas.length > MAX && <button class="ligacao" onClick={() => setMais([...mais, c])}>Ver mais {presas.length - MAX}</button>}</details>}</section>; })}</div>}
    {jan && actual && (jan.ver === 'accoes' ? <AccoesRapidas i={actual} fechar={() => setJan(null)} executar={p => executar(actual, p)} erro={a.erro} />
      : jan.ver === 'entregar' ? <Entregar t={actual.t} x={actual.x} fechar={() => setJan(null)} /> : jan.ver === 'devolver' ? <Devolver t={actual.t} x={actual.x} fechar={() => setJan(null)} />
      : <NovoProblema trabalhoId={actual.t.id} tarefaId={actual.x.id} jaParado fechar={() => setJan(null)} />)}</>;
}
