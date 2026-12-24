import { useState } from 'preact/hooks';
import { Check, PackageCheck, Plus } from 'lucide-preact';
import { curta, hoje } from '../../partilhado/datas.ts';
import { acharTarefa, gere } from '../../partilhado/estado.ts';
import { ameacaPrazo, emFalta, materiaisDe, numero, porDevolver, porTratar, POR_DIZER, situacaoMaterial, UNIDADES } from '../../partilhado/materiais.ts';
import type { Material, Tarefa, Trabalho } from '../../partilhado/tipos.ts';
import { agir, pode, useVista, uuid } from '../dados.ts';
import { Som } from '../som.tsx';
import { Barra, Expandir, Fotos, Janela, nomeDe, quando, Remover, useAccao, Vazio } from '../ui.tsx';

const NOMES = { pedido: ['Por aprovar', 'ambar'], recusado: ['Recusado', 'cinza'], falta: ['Em falta', 'laranja'], completo: ['Completo', 'verde'], devolvido: ['Devolvido', 'cinza'] };
const medida = (m: Material, n: number) => `${numero(n)} ${n === 1 ? ({ unidades: 'unidade', chapas: 'chapa', metros: 'metro', caixas: 'caixa', sacos: 'saco', latas: 'lata', litros: 'litro' } as Record<string, string>)[m.unidade] ?? m.unidade : m.unidade}`;
const faltam = (m: Material) => `${emFalta(m) === 1 ? 'Falta' : 'Faltam'} ${medida(m, emFalta(m)!)}`;

type Campos = { tipo: Material['tipo']; nome: string; precisa: number | null; ha: number; unidade: string };
function CamposMaterial({ c, set }: { c: Campos; set: (c: Campos) => void }) {
  const n = (e: { currentTarget: HTMLInputElement }) => Number.isNaN(e.currentTarget.valueAsNumber) ? null : e.currentTarget.valueAsNumber;
  return <><label>O que é preciso<input value={c.nome} required maxLength={120} placeholder={c.tipo === 'ferramenta' ? 'Ex.: Berbequim' : 'Ex.: MDF branco 18 mm'} onInput={e => set({ ...c, nome: e.currentTarget.value })} /></label>
    <div class="dupla"><label>Quantidade<input type="number" required min="0.001" step="any" inputMode="decimal" value={c.precisa ?? ''} onInput={e => set({ ...c, precisa: n(e) })} /></label>
      <label>Medida<select value={c.unidade} onChange={e => set({ ...c, unidade: e.currentTarget.value })}>{UNIDADES.map(u => <option key={u}>{u}</option>)}</select></label></div>
    <label>Quanto já há (opcional)<input type="number" min="0" step="any" inputMode="decimal" value={c.ha || ''} onInput={e => set({ ...c, ha: n(e) ?? 0 })} /></label></>;
}
function Pedir({ t, fechar }: { t: Trabalho; fechar: () => void }) {
  const [c, setC] = useState<Campos>({ tipo: 'material', nome: '', precisa: null, ha: 0, unidade: 'unidades' }), [tarefa, setTarefa] = useState(''), [nota, setNota] = useState(''), a = useAccao();
  return <Janela titulo="Pedir material" fechar={fechar}><form onSubmit={e => { e.preventDefault(); a.fazer(() => agir('material.pedido', { id: uuid(), trabalhoId: t.id, ...(tarefa ? { tarefaId: tarefa } : {}), ...c, nota }), fechar); }}>
    <div class="opcoes" role="group" aria-label="Tipo">{([['material', 'Material'], ['ferramenta', 'Ferramenta ou equipamento']] as const).map(([k, x]) => <label key={k}><input type="radio" name="tipo" checked={c.tipo === k} onChange={() => setC({ ...c, tipo: k })} /><span>{x}</span></label>)}</div>
    <CamposMaterial c={c} set={setC} />
    <label>Para que tarefa (opcional)<select value={tarefa} onChange={e => setTarefa(e.currentTarget.value)}><option value="">Todo o trabalho</option>{t.etapas.flatMap(e => e.tarefas.filter(x => x.estado !== 'verificada').map(x => <option key={x.id} value={x.id}>{e.nome}: {x.nome}</option>))}</select></label>
    <Expandir titulo="Juntar uma nota"><label>Nota<textarea value={nota} maxLength={2000} onInput={e => setNota(e.currentTarget.value)} /></label></Expandir>
    {a.erro}<button class="botao cheio" disabled={a.ocupado}>Pedir</button></form></Janela>;
}
function Decidir({ m, fechar }: { m: Material; fechar: () => void }) {
  const [c, setC] = useState<Campos>({ tipo: m.tipo, nome: m.nome === POR_DIZER ? '' : m.nome, precisa: m.precisa, ha: m.ha, unidade: m.unidade }), a = useAccao();
  return <Janela titulo="Aprovar pedido" fechar={fechar}><form onSubmit={e => { e.preventDefault(); a.fazer(() => agir('material.decidido', { trabalhoId: m.trabalhoId, materialId: m.id, para: 'aprovado', nome: c.nome, precisa: c.precisa, ha: c.ha, unidade: c.unidade }), fechar); }}>
    <CamposMaterial c={c} set={setC} />{a.erro}<button class="botao cheio" disabled={a.ocupado}>Aprovar</button></form></Janela>;
}
function Quantidade({ m, tipo, fechar }: { m: Material; tipo: 'entregue' | 'devolvido'; fechar: () => void }) {
  const max = tipo === 'entregue' ? emFalta(m)! : porDevolver(m), [n, setN] = useState(max), a = useAccao();
  return <Janela titulo={tipo === 'entregue' ? 'Registar entrega' : 'Registar devolução'} fechar={fechar}><form onSubmit={e => { e.preventDefault(); a.fazer(() => agir(`material.${tipo}`, { trabalhoId: m.trabalhoId, materialId: m.id, qtd: n }), fechar); }}>
    <label>{m.nome}, {m.unidade}<input type="number" required min="0.001" max={max} step="any" inputMode="decimal" value={Number.isNaN(n) ? '' : n} onInput={e => setN(e.currentTarget.valueAsNumber)} /><small>{tipo === 'entregue' ? 'Em falta' : 'Por devolver'}: {medida(m, max)}</small></label>{a.erro}<button class="botao cheio" disabled={a.ocupado}>Guardar</button></form></Janela>;
}
function Cartao({ m, t, comTrabalho }: { m: Material; t: Trabalho; comTrabalho?: boolean }) {
  const v = useVista(), [janela, setJanela] = useState(''), a = useAccao(), g = gere(v.eu!, t), sit = situacaoMaterial(m), x = m.tarefaId ? acharTarefa(t, m.tarefaId)?.tarefa : null, id = { trabalhoId: t.id, materialId: m.id }, falta = emFalta(m);
  const pronto = m.nome !== POR_DIZER && m.precisa !== null, tem = m.ha + m.entregue, risco = ameacaPrazo(t, m, hoje());
  const entrega = sit === 'falta' && pode('material.entregue', { ...id, qtd: falta }), devolve = m.estado === 'aprovado' && porDevolver(m) > 0 && pode('material.devolvido', { ...id, qtd: porDevolver(m) });
  return <li class="material"><p class="topo-m"><strong>{m.nome}</strong><span class={`selo ${NOMES[sit][1]}`}>{sit === 'falta' ? faltam(m) : NOMES[sit][0]}</span></p>
    {(comTrabalho || x) && <p class="onde"><a href={x ? `#/tarefa/${t.id}/${x.id}` : `#/trabalho/${t.id}`}>{[comTrabalho && t.nome, x?.nome].filter(Boolean).join(' · ')}</a>{x && <span class={risco ? 'tarde' : ''}> {risco ? x.prazo < hoje() ? `Prazo passou a ${curta(x.prazo)}` : `Pode atrasar: acaba a ${curta(x.prazo)}` : `até ${curta(x.prazo)}`}</span>}</p>}
    {m.precisa !== null && sit !== 'recusado' && <><Barra pct={Math.min(100, tem / m.precisa * 100)} nome={`Há ${numero(tem)} de ${medida(m, m.precisa)}`} /><p class="dica">Há {numero(tem)} de {medida(m, m.precisa)}{m.devolvido > 0 && `. ${medida(m, m.devolvido)} de volta`}</p></>}
    {m.nota && <p>{m.nota}</p>}{m.audio && <Som id={m.audio} nome="Ouvir recado" />}<Fotos ids={m.fotos} />{m.resposta && <p class="nota">Recusado: {m.resposta}</p>}
    <p class="hora">{nomeDe(m.por)} · {quando(m.hora)}</p>{a.erro}
    <div class="linha">{sit === 'pedido' && g && t.estado === 'activo' && <><button class="botao" disabled={a.ocupado} onClick={() => pronto ? a.fazer(() => agir('material.decidido', { ...id, para: 'aprovado', nome: m.nome, precisa: m.precisa, ha: m.ha, unidade: m.unidade })) : setJanela('decidir')}><Check size={16} />Aprovar</button>{pronto && <button class="botao claro" onClick={() => setJanela('decidir')}>Alterar</button>}
        <Remover oque={m.nome} verbo="Recusar" motivo accao={nota => agir('material.decidido', { ...id, para: 'recusado', nota })} /></>}
      {entrega && <button class="botao claro" onClick={() => setJanela('entregue')}><PackageCheck size={16} />Chegou</button>}{devolve && <button class="ligacao" onClick={() => setJanela('devolvido')}>Devolver</button>}
      {!g && pode('material.removido', id) && <Remover oque="este pedido" accao={() => agir('material.removido', id)} />}</div>
    {janela === 'decidir' && <Decidir m={m} fechar={() => setJanela('')} />}{(janela === 'entregue' || janela === 'devolvido') && <Quantidade m={m} tipo={janela} fechar={() => setJanela('')} />}</li>;
}
const ORDEM = { pedido: 0, falta: 1, completo: 2, devolvido: 3, recusado: 4 };
/** Dentro do trabalho, atrás da seta. Abre sozinho quando há algo por tratar. */
export function MateriaisTrabalho({ t }: { t: Trabalho }) {
  const v = useVista(), [pedir, setPedir] = useState(false), l = materiaisDe(v.s, t.id).sort((a, b) => ORDEM[situacaoMaterial(a)] - ORDEM[situacaoMaterial(b)] || (a.hora < b.hora ? 1 : -1)), falta = l.filter(porTratar).length;
  const podePedir = t.estado === 'activo' && gere(v.eu!, t);
  return <Expandir titulo="Materiais e ferramentas" n={l.length || undefined} aberto={falta > 0}>{l.length ? <ul class="materiais">{l.map(m => <Cartao key={m.id} m={m} t={t} />)}</ul> : <Vazio>Ainda não há pedidos.</Vazio>}
    {podePedir && <button class="botao claro inicio" onClick={() => setPedir(true)}><Plus size={16} />Pedir material</button>}{pedir && <Pedir t={t} fechar={() => setPedir(false)} />}</Expandir>;
}
export const materiaisPorTratar = (s: Parameters<typeof materiaisDe>[0], ts: Trabalho[]) => ts.flatMap(t => materiaisDe(s, t.id).filter(porTratar).map(m => ({ m, t })));
/** Em Hoje: primeiro o que pode atrasar, depois o que espera decisão. */
export function MateriaisHoje({ trabalhos }: { trabalhos: Trabalho[] }) {
  const v = useVista(), h = hoje(), peso = (i: { m: Material; t: Trabalho }) => (ameacaPrazo(i.t, i.m, h) ? 0 : 2) + ORDEM[situacaoMaterial(i.m)], l = materiaisPorTratar(v.s, trabalhos).sort((a, b) => peso(a) - peso(b) || (a.m.hora < b.m.hora ? -1 : 1));
  const lista = (x: typeof l) => <ul class="materiais">{x.map(({ m, t }) => <Cartao key={m.id} m={m} t={t} comTrabalho />)}</ul>;
  return l.length ? <section><h2>Materiais</h2>{lista(l.slice(0, 3))}{l.length > 3 && <Expandir titulo="Mais materiais" n={l.length - 3}>{lista(l.slice(3))}</Expandir>}</section> : null;
}
/** No terreno: o que foi pedido para esta tarefa e um só botão quando chega. */
export function MateriaisTerreno({ t, x }: { t: Trabalho; x: Tarefa }) {
  const v = useVista(), a = useAccao(), l = materiaisDe(v.s, t.id).filter(m => m.tarefaId === x.id && ['pedido', 'falta', 'recusado'].includes(situacaoMaterial(m)));
  if (!l.length) return null;
  return <ul class="material-t">{l.map(m => { const sit = situacaoMaterial(m); return <li key={m.id}><span><strong>{m.nome}</strong><span>{sit === 'pedido' ? `Pedido. ${nomeDe(t.coord)} vai ver.` : sit === 'recusado' ? `Não foi aprovado: ${m.resposta}` : faltam(m)}</span></span>
    {sit === 'falta' && <button type="button" class="b-t bom" disabled={a.ocupado} onClick={() => a.fazer(() => agir('material.entregue', { trabalhoId: t.id, materialId: m.id, qtd: emFalta(m) }))}><Check size={26} />Chegou</button>}</li>; })}{a.erro}</ul>;
}
