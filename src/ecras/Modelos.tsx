import { useState } from 'preact/hooks';
import { ArrowDown, ArrowUp, ChevronRight, Plus, X } from 'lucide-preact';
import { AREAS, TONS, type Area, type Etiqueta, type Modelo, type Tom } from '../../partilhado/tipos.ts';
import { agir, useVista, uuid } from '../dados.ts';
import { Expandir, Janela, Remover, useAccao, Vazio } from '../ui.tsx';

export function Modelos() {
  const v = useVista();
  return <><div class="cabeca"><h1>Modelos</h1><a class="botao" href="#/modelos/novo"><Plus size={16} />Novo modelo</a></div>
    {(Object.keys(AREAS) as Area[]).map(a => <section key={a}><h2>{AREAS[a]}</h2><ul class="simples">{Object.values(v.s.modelos).filter(m => m.area === a).map(m => <li key={m.id}><a href={`#/modelos/${m.id}`}><div><strong>{m.nome}</strong><span>{m.etapas.length} etapas</span></div>{!m.activo && <span class="selo cinza">Fora de uso</span>}<ChevronRight size={16} /></a></li>)}</ul></section>)}
    <Etiquetas /></>;
}
function Etiquetas() {
  const v = useVista(), [x, setX] = useState<Etiqueta | null>(null), a = useAccao(), l = Object.values(v.s.etiquetas);
  if (!['admin', 'direccao'].includes(v.eu!.papel)) return null;
  return <div class="expandidos"><Expandir titulo="Etiquetas das tarefas" n={l.length}><ul class="simples">{l.map(e => <li key={e.id} class="com-x"><button onClick={() => { setX({ ...e }); }}><div><span class={`etq ${e.tom}`}><i />{e.nome}</span></div></button><Remover icone oque={`a etiqueta "${e.nome}"`} aviso="Sai de todas as tarefas. As tarefas ficam." accao={() => agir('etiqueta.removida', { etiquetaId: e.id })} /></li>)}</ul>
    {l.length < 12 && <button class="botao claro" onClick={() => setX({ id: uuid(), nome: '', tom: 'cinza' })}><Plus size={16} />Nova etiqueta</button>}</Expandir>
    {x && <Janela titulo={v.s.etiquetas[x.id] ? 'Alterar etiqueta' : 'Nova etiqueta'} fechar={() => setX(null)}><form onSubmit={e => { e.preventDefault(); a.fazer(() => agir('etiqueta.guardada', { etiqueta: x }), () => setX(null)); }}><label>Nome<input value={x.nome} maxLength={24} required onInput={e => setX({ ...x, nome: e.currentTarget.value })} /></label>
      <fieldset><legend>Cor</legend><div class="opcoes">{(Object.keys(TONS) as Tom[]).map(k => <label key={k}><input type="radio" name="tom" checked={x.tom === k} onChange={() => setX({ ...x, tom: k })} /><span>{TONS[k]}</span></label>)}</div></fieldset>{a.erro}<button class="botao cheio">Guardar</button></form></Janela>}</div>;
}
export function ModeloPagina({ id }: { id: string }) {
  const v = useVista(), de = v.s.modelos[id], a = useAccao();
  const [m, setM] = useState<Modelo>(() => de ? structuredClone(de) : { id: uuid(), nome: '', area: 'interiores', activo: true, etapas: [{ nome: '', comp: 'Execução', dias: 1, tarefas: [{ nome: '' }] }] });
  if (id !== 'novo' && !de) return <Vazio>Este modelo não existe.</Vazio>;
  const muda = (f: (x: Modelo) => void) => { const n = structuredClone(m); f(n); setM(n); };
  const comps = [...new Set(Object.values(v.s.modelos).flatMap(x => x.etapas.map(e => e.comp)))];
  const limpo = () => { const n = structuredClone(m); n.nome = n.nome.trim(); n.etapas.forEach(e => { e.comp = e.comp.trim() || 'Execução'; e.tarefas = e.tarefas.filter(t => t.nome.trim()); e.tarefas.forEach(t => { t.lista = t.lista?.map(x => x.trim()).filter(Boolean); }); }); return n; };
  return <><p class="migalhas"><a href="#/modelos">Modelos</a></p><h1>{de ? de.nome : 'Novo modelo'}</h1>
    <form class="modelo" onSubmit={e => { e.preventDefault(); a.fazer(() => agir('modelo.guardado', { modelo: limpo() }), () => { location.hash = '#/modelos'; }); }}>
      <div class="grelha"><label>Nome<input value={m.nome} required maxLength={80} onInput={e => muda(x => { x.nome = e.currentTarget.value; })} /></label><label>Área<select value={m.area} onChange={e => muda(x => { x.area = e.currentTarget.value as Area; })}>{Object.entries(AREAS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label></div>
      <datalist id="comps">{comps.map(c => <option key={c} value={c} />)}</datalist>
      <ol class="editor">{m.etapas.map((e, i) => <li key={i} class="cartao"><div class="linha-etapa">
        <label class="largo">Etapa {i + 1}<input value={e.nome} required maxLength={120} onInput={ev => muda(x => { x.etapas[i].nome = ev.currentTarget.value; })} /></label>
        <label >Dias<input type="number" min={1} max={365} required value={e.dias} onInput={ev => muda(x => { x.etapas[i].dias = ev.currentTarget.valueAsNumber || 1; })} /></label>
        <button type="button" class="so-icone" aria-label="Remover etapa" title="Remover etapa" disabled={m.etapas.length === 1} onClick={() => muda(x => { x.etapas.splice(i, 1); })}><X size={16} /></button></div>
        {e.tarefas.map((t, j) => <div class="linha-tarefa" key={j}><label><span class="oculto">Tarefa {j + 1}</span><input value={t.nome} maxLength={200} placeholder="Tarefa" onInput={ev => muda(x => { x.etapas[i].tarefas[j].nome = ev.currentTarget.value; })} /></label>
          <button type="button" class="so-icone" aria-label="Remover tarefa" title="Remover tarefa" disabled={e.tarefas.length === 1} onClick={() => muda(x => { x.etapas[i].tarefas.splice(j, 1); })}><X size={16} /></button></div>)}
        <button type="button" class="ligacao" onClick={() => muda(x => { x.etapas[i].tarefas.push({ nome: '' }); })}>Juntar tarefa</button>
        <Expandir titulo="Mais opções desta etapa"><div class="linha"><button type="button" class="botao claro" disabled={!i} onClick={() => muda(x => { x.etapas.splice(i - 1, 0, x.etapas.splice(i, 1)[0]); })}><ArrowUp size={16} />Subir</button><button type="button" class="botao claro" disabled={i === m.etapas.length - 1} onClick={() => muda(x => { x.etapas.splice(i + 1, 0, x.etapas.splice(i, 1)[0]); })}><ArrowDown size={16} />Descer</button></div>
          <label>Parte do trabalho<input list="comps" value={e.comp} maxLength={40} onInput={ev => muda(x => { x.etapas[i].comp = ev.currentTarget.value; })} /></label>
          <label class="caixa"><input type="checkbox" checked={!!e.trava} onChange={ev => muda(x => { x.etapas[i].trava = ev.currentTarget.checked; })} />Tem de estar verificada para avançar</label>
          {e.tarefas.map((t, j) => <fieldset key={j}><legend>{t.nome || `Tarefa ${j + 1}`}</legend><label class="caixa"><input type="checkbox" checked={!!t.foto} onChange={ev => muda(x => { x.etapas[i].tarefas[j].foto = ev.currentTarget.checked; })} />Pede fotografia</label>
            <label>Pontos a conferir, um por linha<textarea rows={Math.max(1, t.lista?.length ?? 1)} value={t.lista?.join('\n') ?? ''} onInput={ev => muda(x => { x.etapas[i].tarefas[j].lista = ev.currentTarget.value.split('\n'); })} /></label></fieldset>)}</Expandir></li>)}</ol>
      <button type="button" class="botao claro" onClick={() => muda(x => { x.etapas.push({ nome: '', comp: x.etapas.at(-1)!.comp, dias: 1, tarefas: [{ nome: '' }] }); })}><Plus size={16} />Juntar etapa</button>
      <label class="caixa"><input type="checkbox" checked={m.activo} onChange={e => muda(x => { x.activo = e.currentTarget.checked; })} />Pode ser escolhido em trabalhos novos</label>
      {a.erro}<div class="linha"><button class="botao" disabled={a.ocupado}>Guardar modelo</button>{de && <Remover oque={`o modelo "${de.nome}"`} aviso="Os trabalhos já criados não mudam." accao={() => agir('modelo.removido', { modeloId: de.id })} depois={() => { location.hash = '#/modelos'; }} />}</div></form></>;
}
