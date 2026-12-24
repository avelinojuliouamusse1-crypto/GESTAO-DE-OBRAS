import { useState } from 'preact/hooks';
import { Check } from 'lucide-preact';
import { gere } from '../../partilhado/estado.ts';
import { itensDe, type Item } from '../../partilhado/quadro.ts';
import { curta, hoje } from '../../partilhado/datas.ts';
import { comunicada, estaFora, situacaoDe } from '../../partilhado/disponibilidade.ts';
import { agir, useVista } from '../dados.ts';
import { Avatar, Expandir, Janela, nomeDe, Prio, useAccao, Vazio } from '../ui.tsx';

const ORDEM = { tecnico: 0, projectista: 1, coordenador: 2, direccao: 3, admin: 4 };
/** Escolher a pessoa, marcar as tarefas, dar todas de uma vez. */
export function Atribuir({ trabalhoId, fechar }: { trabalhoId?: string; fechar: () => void }) {
  const v = useVista(), [quem, setQuem] = useState(''), [sel, setSel] = useState<string[]>([]), [feito, setFeito] = useState(''), a = useAccao(), h = hoje();
  const todos = itensDe(Object.values(v.s.trabalhos).filter(t => t.estado === 'activo' && (trabalhoId ? t.id === trabalhoId : t.coord === v.eu!.id) && gere(v.eu!, t))).filter(i => !['pronta', 'verificada'].includes(i.x.estado));
  const livres = todos.filter(i => !i.x.resp), dadas = todos.filter(i => i.x.resp && i.x.resp !== quem), certas = todos.filter(i => sel.includes(i.x.id) && i.x.resp !== quem);
  const troca = (ids: string[]) => { setFeito(''); setSel(ids.every(i => sel.includes(i)) ? sel.filter(i => !ids.includes(i)) : [...new Set([...sel, ...ids])]); };
  const grupos = (l: Item[]) => { const m = new Map<string, Item[]>(); l.forEach(i => { const k = trabalhoId ? i.e.id : i.t.id; m.set(k, [...(m.get(k) ?? []), i]); });
    return [...m].map(([k, g]) => <fieldset key={k} class="dar"><label class="caixa grupo-d"><input type="checkbox" checked={g.every(i => sel.includes(i.x.id))} onChange={() => troca(g.map(i => i.x.id))} />{trabalhoId ? g[0].e.nome : g[0].t.nome}</label>
      {g.map(i => <label key={i.x.id} class="caixa"><input type="checkbox" checked={sel.includes(i.x.id)} onChange={() => troca([i.x.id])} /><span>{i.x.nome}<Prio x={i.x} /></span><small>{i.x.resp ? nomeDe(i.x.resp) : curta(i.x.prazo)}</small></label>)}</fieldset>); };
  const dar = () => a.fazer(async () => { for (const t of new Set(certas.map(i => i.t.id))) { const e = await agir('tarefas.atribuidas', { trabalhoId: t, tarefas: certas.filter(i => i.t.id === t).map(i => i.x.id), resp: quem }); if (e) return e; } return null; }, () => { setFeito(`${certas.length === 1 ? '1 tarefa' : `${certas.length} tarefas`} para ${nomeDe(quem)}.`); setSel([]); });
  return <Janela titulo="Atribuir tarefas" fechar={fechar}><div class="gente" role="radiogroup" aria-label="Pessoa">{Object.values(v.s.pessoas).filter(p => p.activa).sort((x, y) => ORDEM[x.papel] - ORDEM[y.papel] || x.nome.localeCompare(y.nome, 'pt')).map(p => <button key={p.id} role="radio" aria-checked={quem === p.id} onClick={() => { setQuem(p.id); setFeito(''); }}><Avatar id={p.id} tam={48} />{p.nome}{['fora', 'ocupado'].includes(comunicada(v.s, p.id, h)?.estado ?? '') ? <small class="tarde">{estaFora(v.s, p.id, h) ? 'Fora' : 'Ocupado'}</small> : p.cargo && <small>{p.cargo}</small>}</button>)}</div>
    {quem && estaFora(v.s, quem, h) && <p class="dica" role="status">{nomeDe(quem)}: {situacaoDe(v.s, quem, h).texto.toLowerCase()}. Pode dar a tarefa na mesma.</p>}
    {livres.length > 0 ? grupos(livres) : !dadas.length && <Vazio>Não há tarefas por dar.</Vazio>}
    {dadas.length > 0 && <Expandir titulo="Já atribuídas" n={dadas.length} aberto={!livres.length}>{grupos(dadas)}</Expandir>}{a.erro}
    <div class="pe-dar">{feito && <p class="bem" role="status"><Check size={18} />{feito}</p>}<button class="botao cheio" disabled={!quem || !certas.length || a.ocupado} onClick={dar}>{!quem ? 'Escolha a pessoa' : !certas.length ? 'Escolha as tarefas' : `Dar ${certas.length === 1 ? '1 tarefa' : `${certas.length} tarefas`} a ${nomeDe(quem)}`}</button></div></Janela>;
}
