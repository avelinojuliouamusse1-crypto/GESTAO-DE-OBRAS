import { useState } from 'preact/hooks';
import { componentes, planear } from '../../partilhado/calculos.ts';
import { curta, hoje, longa } from '../../partilhado/datas.ts';
import { chefia as podeCoordenar } from '../../partilhado/estado.ts';
import { AREAS, type Area } from '../../partilhado/tipos.ts';
import { agir, useVista, uuid } from '../dados.ts';
import { Expandir, useAccao } from '../ui.tsx';
import { CamposCliente, camposDe, paraFicha } from './Documentos.tsx';

export function NovoTrabalho() {
  const v = useVista(), a = useAccao(), chefia = Object.values(v.s.pessoas).filter(p => p.activa && podeCoordenar(p));
  const [f, setF] = useState({ nome: '', cliente: '', local: '', inicio: hoje(), coord: v.eu!.papel === 'coordenador' ? v.eu!.id : '', refPrimavera: '', refSite: '' });
  const [mid, setMid] = useState(''), [fora, setFora] = useState<Set<number>>(new Set()), [resp, setResp] = useState<Record<string, string>>({}), [todos, setTodos] = useState('');
  const [cli, setCli] = useState(camposDe());
  const m = v.s.modelos[mid], comps = m ? componentes(m) : [];
  const usadas = m?.etapas.filter((_, i) => !fora.has(i)) ?? [];
  const plano = usadas.length && f.inicio ? planear(usadas, f.inicio, uuid) : [];
  const campo = (k: keyof typeof f, n: string, p: any = {}) => <label>{n}<input value={f[k]} onInput={e => setF({ ...f, [k]: e.currentTarget.value })} maxLength={120} {...p} /></label>;
  const gente = Object.values(v.s.pessoas).filter(p => p.activa).map(p => <option key={p.id} value={p.id}>{p.nome}{p.cargo && ` (${p.cargo})`}</option>);
  const alternar = (idx: number[], ligar: boolean) => { const n = new Set(fora); idx.forEach(i => ligar ? n.delete(i) : n.add(i)); setFora(n); };
  const criar = (e: Event) => {
    e.preventDefault(); const id = uuid();
    plano.forEach(x => x.tarefas.forEach(t => { t.resp = resp[x.comp] || todos || null; }));
    a.fazer(async () => { const e = await agir('trabalho.criado', { trabalho: { ...f, id, nome: f.nome.trim(), cliente: f.cliente.trim(), area: m.area, modelo: m.nome, entrega: plano.at(-1)!.fim, etapas: plano } }); if (e) return e;
      const campos = Object.fromEntries(Object.entries(paraFicha(cli)).filter(([, x]) => x)); return Object.keys(campos).length ? agir('cliente.guardado', { trabalhoId: id, campos }) : null; }, () => { location.hash = `#/trabalho/${id}`; });
  };
  return <><h1>Novo trabalho</h1><form class="novo" onSubmit={criar}>
    <fieldset><legend>1. Tipo de trabalho</legend>{(Object.keys(AREAS) as Area[]).map(ar => <div key={ar} class="grupo-modelos"><h3>{AREAS[ar]}</h3><div class="opcoes">{Object.values(v.s.modelos).filter(x => x.activo && x.area === ar).map(x => <label key={x.id}><input type="radio" name="modelo" required checked={mid === x.id} onChange={() => { setMid(x.id); setFora(new Set()); setResp({}); setTodos(''); }} /><span>{x.nome}</span></label>)}</div></div>)}</fieldset>
    {m && <>
      <fieldset class="grelha"><legend>2. Dados</legend>{campo('nome', 'Nome do trabalho', { required: true, placeholder: 'Ex.: Cozinha em L' })}{campo('cliente', 'Cliente', { required: true })}{campo('local', 'Local')}{campo('inicio', 'Início', { type: 'date', required: true })}
        <label>Quem coordena<select value={f.coord} required onChange={e => setF({ ...f, coord: e.currentTarget.value })}><option value="">Escolher</option>{chefia.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
        <div class="toda"><Expandir titulo="Mais dados (opcional)"><CamposCliente c={cli} set={setCli} /><div class="grelha">{campo('refPrimavera', 'Número no Primavera')}{campo('refSite', 'Pedido no site')}</div></Expandir></div></fieldset>
      <fieldset><legend>3. Quem faz</legend><label class="um-so"><span class="oculto">Quem faz</span><select value={todos} onChange={e => setTodos(e.currentTarget.value)}><option value="">Atribuir depois</option>{gente}</select></label>
        <Expandir titulo="Escolher por partes"><ul class="partes">{comps.map(c => { const idx = m.etapas.flatMap((e, i) => e.comp === c ? [i] : []), on = idx.some(i => !fora.has(i));
        return <li key={c}><label class="caixa"><input type="checkbox" checked={on} onChange={e => alternar(idx, e.currentTarget.checked)} /><strong>{c}</strong></label>
          {on && <label><span class="oculto">Quem faz {c}</span><select value={resp[c] ?? ''} onChange={e => setResp({ ...resp, [c]: e.currentTarget.value })}><option value="">{todos ? v.s.pessoas[todos].nome : 'Atribuir depois'}</option>{gente}</select></label>}</li>; })}</ul>
        <Expandir titulo="Etapa a etapa"><ul class="escolha">{m.etapas.map((e, i) => { const x = plano[usadas.indexOf(e)]; return <li key={i}><label class="caixa"><input type="checkbox" checked={!fora.has(i)} onChange={ev => alternar([i], ev.currentTarget.checked)} />{e.nome}<small>{x ? `${curta(x.inicio)} a ${curta(x.fim)}` : 'Não incluída'}</small></label></li>; })}</ul></Expandir></Expandir></fieldset>
      {plano.length > 0 && <p class="previsao">Entrega prevista: <strong>{longa(plano.at(-1)!.fim)}</strong></p>}
      {a.erro}<button class="botao" disabled={a.ocupado || !plano.length}>Criar trabalho</button></>}
  </form></>;
}
