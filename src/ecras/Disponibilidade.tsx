import { useState } from 'preact/hooks';
import { CalendarDays, Check, ChevronRight, Clock, UserX } from 'lucide-preact';
import { porAcabar, tarefas } from '../../partilhado/calculos.ts';
import { curta, hoje, somar } from '../../partilhado/datas.ts';
import { ateQuando, comunicada, estaFora, MOTIVOS, situacaoDe } from '../../partilhado/disponibilidade.ts';
import { DISPONIBILIDADES, type Trabalho } from '../../partilhado/tipos.ts';
import { agir, useVista } from '../dados.ts';
import { Avatar, Expandir, Janela, nomeDe, quando, useAccao } from '../ui.tsx';
import { avisar, Passo } from './TarefaTerreno.tsx';

type Chave = keyof typeof DISPONIBILIDADES;
const ICONE = { disponivel: Check, ocupado: Clock, fora: UserX }, CHAVES = Object.keys(DISPONIBILIDADES) as Chave[];

/** No terreno: um botão que diz como a pessoa está e abre a escolha. */
export function MinhaDisponibilidade() {
  const v = useVista(), eu = v.eu!.id, h = hoje(), x = comunicada(v.s, eu, h), [ver, setVer] = useState(false), [estado, setEstado] = useState<Chave | ''>(''), [ate, setAte] = useState(''), [outro, setOutro] = useState(''), a = useAccao();
  const fechar = () => { setVer(false); setEstado(''); setAte(''); setOutro(''); }, I = x ? ICONE[x.estado] : CalendarDays;
  const enviar = (e: Chave, dia?: string, motivo?: string) => a.fazer(() => agir('disponibilidade.comunicada', { pessoaId: eu, estado: e, ...(dia ? { ate: dia } : {}), ...(motivo ? { motivo } : {}) }), () => { fechar(); avisar('A coordenação já sabe.'); });
  const escolher = (dia: string) => estado === 'fora' ? setAte(dia) : enviar('ocupado', dia);
  return <><button type="button" class="b-t claro" onClick={() => setVer(true)}><I size={24} />{!x ? 'Como está hoje?' : x.estado === 'disponivel' ? 'Disponível' : `${DISPONIBILIDADES[x.estado]} ${ateQuando(x, h)}`}</button>
    {ver && !estado && <Passo titulo="Como está hoje?" fechar={fechar}>{CHAVES.map(k => { const K = ICONE[k]; return <button type="button" key={k} class={`b-t alto ${k === 'disponivel' ? 'bom' : k === 'fora' ? 'mau' : 'escuro'}`} aria-pressed={x?.estado === k} disabled={a.ocupado} onClick={() => k === 'disponivel' ? enviar(k) : setEstado(k)}><K size={34} />{DISPONIBILIDADES[k]}</button>; })}{a.erro}</Passo>}
    {ver && estado && !ate && <Passo titulo="Até quando?" fechar={() => setEstado('')}><button type="button" class="b-t alto escuro" disabled={a.ocupado} onClick={() => escolher(h)}>Só hoje</button><button type="button" class="b-t alto escuro" disabled={a.ocupado} onClick={() => escolher(somar(h, 1))}>Até amanhã</button>
      <label class="b-t claro outro-dia"><CalendarDays size={24} />{outro ? `Até ${curta(outro)}` : 'Outro dia'}<input type="date" min={h} max={somar(h, 366)} value={outro} onInput={e => setOutro(e.currentTarget.value)} /></label>{outro >= h && <button type="button" class="b-t alto bom" disabled={a.ocupado} onClick={() => escolher(outro)}><Check size={34} />Está certo</button>}{a.erro}</Passo>}
    {ver && ate && <Passo titulo="Quer dizer porquê?" fechar={() => setAte('')}><button type="button" class="b-t alto bom" disabled={a.ocupado} onClick={() => enviar('fora', ate)}><Check size={34} />Enviar sem dizer</button><div class="motivos">{MOTIVOS.map(m => <button type="button" key={m} class="b-t claro" disabled={a.ocupado} onClick={() => enviar('fora', ate, m)}>{m}</button>)}</div>{a.erro}<p class="dica">Só a coordenação, a direcção e a administração vêem o motivo.</p></Passo>}</>;
}
function Registar({ id, fechar }: { id: string; fechar: () => void }) {
  const v = useVista(), h = hoje(), x = comunicada(v.s, id, h), [estado, setEstado] = useState<Chave>(x?.estado ?? 'disponivel'), [ate, setAte] = useState(x && x.estado !== 'disponivel' ? x.ate : h), [motivo, setMotivo] = useState(x?.motivo ?? ''), a = useAccao();
  return <Janela titulo={nomeDe(id)} fechar={fechar}><form onSubmit={e => { e.preventDefault(); a.fazer(() => agir('disponibilidade.comunicada', { pessoaId: id, estado, ...(estado !== 'disponivel' ? { ate } : {}), ...(estado === 'fora' && motivo ? { motivo } : {}) }), fechar); }}>
    {x && <p class="dica">{situacaoDe(v.s, id, h).texto}{x.motivo && `. ${x.motivo}`}. Registado por {nomeDe(x.por)}, {quando(x.hora)}.</p>}
    <fieldset><legend>Como está?</legend><div class="opcoes">{CHAVES.map(k => <label key={k}><input type="radio" name="estado" checked={estado === k} onChange={() => setEstado(k)} /><span>{k === 'fora' ? 'Não pode ir' : DISPONIBILIDADES[k]}</span></label>)}</div></fieldset>
    {estado !== 'disponivel' && <label>Até quando<input type="date" required min={h} max={somar(h, 366)} value={ate} onInput={e => setAte(e.currentTarget.value)} /></label>}
    {estado === 'fora' && <label>Motivo (opcional)<select value={motivo} onChange={e => setMotivo(e.currentTarget.value)}><option value="">Não indicado</option>{MOTIVOS.map(m => <option key={m}>{m}</option>)}</select></label>}
    {a.erro}<button class="botao cheio" disabled={a.ocupado}>Guardar</button></form></Janela>;
}
/** Quem está fora fica à vista, em cima. O resto da equipa, em baixo, atrás da seta. */
export function EquipaHoje({ trabalhos, so }: { trabalhos: Trabalho[]; so: 'fora' | 'resto' }) {
  const v = useVista(), h = hoje(), [quem, setQuem] = useState(''), abertas = trabalhos.flatMap(tarefas).filter(porAcabar);
  const gente = Object.values(v.s.pessoas).filter(p => p.activa && abertas.some(x => x.resp === p.id)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map(p => ({ p, n: abertas.filter(x => x.resp === p.id).length, sit: situacaoDe(v.s, p.id, h) }));
  const fora = gente.filter(g => estaFora(v.s, g.p.id, h)), resto = gente.filter(g => !fora.includes(g));
  const lista = (l: typeof gente) => <ul class="simples">{l.map(({ p, n, sit }) => <li key={p.id}><button type="button" onClick={() => setQuem(p.id)}><Avatar id={p.id} /><div><strong>{p.nome}</strong><span>{n === 1 ? '1 tarefa por acabar' : `${n} tarefas por acabar`}</span></div><span class={`disp ${sit.tom}`}>{sit.texto}</span><ChevronRight size={16} /></button></li>)}</ul>;
  if (!gente.length) return null;
  return <>{so === 'fora' && fora.length > 0 && <section><h2>Fora hoje</h2>{lista(fora)}</section>}
    {so === 'resto' && resto.length > 0 && <Expandir titulo="Equipa hoje" n={resto.length}>{lista(resto)}</Expandir>}{quem && <Registar id={quem} fechar={() => setQuem('')} />}</>;
}
