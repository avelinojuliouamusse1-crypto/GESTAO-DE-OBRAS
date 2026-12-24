import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { AlertTriangle, Camera, Check, CheckCheck, ChevronRight, Circle, CircleDot, Clock, ListChecks, Lock, MessageSquare, Mic, MoonStar, Pause, Pencil, Plus, Trash2, Undo2, UserRound, X } from 'lucide-preact';
import { SITUACOES, type Situacao } from '../partilhado/calculos.ts';
import { curta, paraDia } from '../partilhado/datas.ts';
import { prioritaria } from '../partilhado/estado.ts';
import { ESTADOS_TAREFA, type EstadoTarefa, type Registo, type Tarefa } from '../partilhado/tipos.ts';
import { agir, pode, prepararFoto, urlFoto, vista, type Foto } from './dados.ts';
import { ligarOnda } from './movimento.ts';
import { Som } from './som.tsx';

ligarOnda();

export const nomeDe = (id: string | null | undefined) => (id && vista.s.pessoas[id]?.nome) || 'Sem responsável';
/** Fotografia da pessoa ou, sem ela, um boneco. */
export function Avatar({ id, tam = 40 }: { id: string | null | undefined; tam?: number }) {
  const foto = id ? vista.s.pessoas[id]?.foto : null, [mau, setMau] = useState('');
  return <span class="avatar" style={{ width: `${tam}px`, height: `${tam}px` }} aria-hidden="true">{foto && mau !== foto ? <img src={urlFoto(foto)} alt="" onError={() => setMau(foto)} /> : <UserRound size={Math.round(tam * .55)} />}</span>;
}
/** Vermelho a piscar enquanto a tarefa prioritária não for entregue. */
export const Prio = ({ x }: { x: Tarefa }) => prioritaria(x) ? <span class="prio">Prioritária</span> : null;
export function quando(iso: string) {
  const d = new Date(iso), min = Math.round((Date.now() - d.getTime()) / 6e4);
  const h = d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (d.toDateString() === new Date().toDateString()) return `hoje, ${h}`;
  if (d.toDateString() === new Date(Date.now() - 864e5).toDateString()) return `ontem, ${h}`;
  return `${curta(paraDia(d))}, ${h}`;
}
const ICONE_T = { fazer: Circle, curso: CircleDot, bloqueada: Lock, pronta: Check, verificada: CheckCheck };
/** Certo nas terminadas; cor própria em curso, por fazer e bloqueada. */
export const Estado = ({ e }: { e: EstadoTarefa }) => { const I = ICONE_T[e]; return <span class={`selo est ${e}`}><i><I size={13} strokeWidth={3} /></i>{ESTADOS_TAREFA[e]}</span>; };
const ICONE_S = { bloqueado: Lock, atrasado: AlertTriangle, parado: MoonStar, risco: Clock, dia: Check, suspenso: Pause, concluido: CheckCheck };
export const COR_S: Record<Situacao, string> = { bloqueado: 'preto', atrasado: 'laranja', parado: 'cinza', risco: 'ambar', dia: 'verde', suspenso: 'cinza', concluido: 'verde' };
export const Selo = ({ s }: { s: Situacao }) => { const I = ICONE_S[s]; return <span class={`selo ${COR_S[s]}`}><I size={14} />{SITUACOES[s]}</span>; };
export const IconeSit = ({ s, size = 16 }: { s: Situacao; size?: number }) => { const I = ICONE_S[s]; return <I size={size} />; };

export const Barra = ({ pct, nome }: { pct: number; nome: string }) => <span class="barra" role="img" aria-label={nome}><i style={{ width: `${pct}%` }} /></span>;
export const Vazio = ({ children }: { children: ComponentChildren }) => <p class="vazio">{children}</p>;

export function Miniatura({ id, onClick }: { id: string; onClick?: () => void }) {
  const [falta, setFalta] = useState(false), vezes = useRef(0);
  // A fotografia segue depois do texto: volta a tentar enquanto não chega.
  useEffect(() => { if (!falta || ++vezes.current > 20) return; const t = setTimeout(() => setFalta(false), 4000); return () => clearTimeout(t); }, [falta]);
  if (falta) return <span class="mini falta">Foto por chegar</span>;
  return <button class="mini" onClick={onClick} aria-label="Ver fotografia"><img src={urlFoto(id)} alt="" loading="lazy" onError={() => setFalta(true)} /></button>;
}
export function Fotos({ ids }: { ids: string[] }) {
  const [ver, setVer] = useState<string | null>(null);
  if (!ids.length) return null;
  return <div class="fotos">{ids.map(i => <Miniatura key={i} id={i} onClick={() => setVer(i)} />)}
    {ver && <Janela titulo="Fotografia" fechar={() => setVer(null)}><img class="grande" src={urlFoto(ver)} alt="Fotografia enviada" /></Janela>}
  </div>;
}
export function Janela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: ComponentChildren }) {
  const r = useRef<HTMLDialogElement>(null);
  useEffect(() => { r.current!.showModal(); }, []);
  return <dialog ref={r} aria-label={titulo} onCancel={e => { e.preventDefault(); fechar(); }} onClick={e => { if (e.target === r.current) fechar(); }}>
    <div class="janela"><header><h2>{titulo}</h2><button class="so-icone" onClick={fechar} aria-label="Fechar"><X /></button></header>{children}</div>
  </dialog>;
}
export function EscolherFotos({ fotos, set, obrigatoria }: { fotos: Foto[]; set: (f: Foto[]) => void; obrigatoria?: boolean }) {
  const [msg, setMsg] = useState('');
  const juntar = async (e: any) => {
    const alvo = e.currentTarget as HTMLInputElement, fs = [...(alvo.files ?? [])].slice(0, 6 - fotos.length);
    if (!fs.length) return;
    setMsg('A preparar…');
    const boas: Foto[] = []; let mas = 0;
    for (const f of fs) try { boas.push(await prepararFoto(f)); } catch { mas++; }
    alvo.value = ''; set([...fotos, ...boas]);
    setMsg(mas ? 'Uma imagem não abriu. Tire a fotografia outra vez.' : '');
  };
  return <div class="tirar">
    <div class="fotos">{fotos.map(f => <span class="mini" key={f.id}><img src={f.url} alt="Fotografia por enviar" /><button class="tira" type="button" aria-label="Retirar fotografia" onClick={() => set(fotos.filter(x => x !== f))}><X size={15} /></button></span>)}</div>
    {fotos.length < 6 && <div class="linha"><label class="botao claro cheio"><Camera size={18} />{fotos.length ? 'Tirar outra' : 'Tirar fotografia'}<input type="file" accept="image/*" capture="environment" onChange={juntar} /></label>
      <label class="botao claro">Galeria<input type="file" accept="image/*" multiple onChange={juntar} /></label></div>}
    {(msg || (obrigatoria && !fotos.length)) && <p class="dica" role="status">{msg || 'Falta a fotografia.'}</p>}
  </div>;
}
const PASSO: [RegExp, any][] = [[/^problema/, AlertTriangle], [/criad/, Plus], [/instrucoes|editada|lista|prazo/, Pencil], [/marca/, ListChecks]];
const iconePasso = (r: Registo) => r.volta ? Undo2 : r.para ? ICONE_T[r.para] : r.tipo === 'tarefa.nota' ? r.audio ? Mic : r.fotos.length ? Camera : MessageSquare : PASSO.find(([x]) => x.test(r.tipo))?.[1] ?? Circle;
/** O percurso de uma tarefa, feito com os registos que já existem. */
export function Cronologia({ trabalhoId, tarefaId }: { trabalhoId: string; tarefaId: string }) {
  const l = vista.s.registos.filter(r => r.tarefaId === tarefaId || r.tarefas?.includes(tarefaId)), nasceu = l.some(r => r.tipo === 'tarefa.criada') ? null : vista.s.registos.find(r => r.tipo === 'trabalho.criado' && r.trabalhoId === trabalhoId);
  return <Historico linha lista={nasceu ? [{ ...nasceu, texto: 'Criou a tarefa, com o trabalho' }, ...l] : l} />;
}
export function Historico({ lista, comTrabalho, max = 6, linha }: { lista: Registo[]; comTrabalho?: boolean; max?: number; linha?: boolean }) {
  // Na lista do que eu próprio enviei, o meu nome não se repete e mostra-se menos.
  const soEu = !!comTrabalho && lista.every(r => r.pessoa === vista.eu?.id), [n, setN] = useState(soEu ? 6 : max);
  const o = [...lista].sort((a, b) => a.hora < b.hora ? 1 : a.hora > b.hora ? -1 : 0);
  if (!o.length) return <Vazio>Ainda não há registos.</Vazio>;
  return <><ol class={`historico ${linha ? 'cronologia' : ''}`}>{o.slice(0, n).map(r => {
    const t = r.trabalhoId ? vista.s.trabalhos[r.trabalhoId] : null;
    const tarde = r.recebido && Date.parse(r.recebido) - Date.parse(r.hora) > 6e5;
    const tar = r.tarefaId ? t?.etapas.flatMap(e => e.tarefas).find(x => x.id === r.tarefaId) : null;
    const I = linha ? iconePasso(r) : null;
    return <li key={r.id}>{I && <i aria-hidden="true"><I size={15} /></i>}
      <p>{!soEu && <strong>{nomeDe(r.pessoa)}</strong>} <span class="texto">{r.texto}</span></p>
      {!linha && (tar || (comTrabalho && t)) && <p class="onde">{comTrabalho && t && <a href={`#/trabalho/${t.id}`}>{t.nome}</a>}{comTrabalho && t && tar && ' · '}{tar?.nome}</p>}
      {r.nota && <p class="nota">{r.nota}</p>}
      {r.audio && <Som id={r.audio} nome="Ouvir recado" />}<Fotos ids={r.fotos} />
      <p class="hora">{quando(r.hora)}{r.pendente ? ' · por enviar' : tarde ? ` · chegou ${quando(r.recebido!)}` : ''}{r.ouvido && ' · ouvido'}{r.retirado && ' · retirado'}{r.cruzado && ' · outra pessoa tinha alterado esta tarefa entretanto'}</p>
      {r.tipo === 'tarefa.nota' && !r.retirado && r.pessoa === vista.eu?.id && pode('registo.retirado', { trabalhoId: r.trabalhoId, tarefaId: r.tarefaId, registoId: r.id }) && <Remover icone oque="este registo" aviso="A nota, a voz e as fotografias deixam de aparecer. Fica escrito que o retirou." accao={() => agir('registo.retirado', { trabalhoId: r.trabalhoId, tarefaId: r.tarefaId, registoId: r.id })} />}
    </li>;
  })}</ol>{o.length > n && <button class="ligacao" onClick={() => setN(n + 20)}>Ver mais antigos</button>}</>;
}
/** Botão que executa uma acção e mostra o motivo se for recusada. */
export function useAccao() {
  const [erro, setErro] = useState(''); const [ocupado, setOcupado] = useState(false);
  const fazer = async (f: () => Promise<string | null>, depois?: () => void) => {
    if (ocupado) return; setOcupado(true); setErro('');
    const e = await f(); setOcupado(false);
    if (e) setErro(e); else depois?.();
  };
  return { erro: erro ? <p class="erro" role="alert">{erro}</p> : null, ocupado, fazer };
}
export const partilhar = (texto: string) => window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
export const Logo = () => <span class="logo-mqs"><b>MQS</b><small>Matola Quick Service</small></span>;
/** Guarda o que é secundário atrás de uma seta. */
export function Expandir({ titulo, n, aberto, children }: { titulo: string; n?: number; aberto?: boolean; children: ComponentChildren }) {
  const [a, setA] = useState(!!aberto);
  return <details class="expandir" open={a} onToggle={e => setA(e.currentTarget.open)}><summary><ChevronRight size={16} />{titulo}{n !== undefined && <span class="n">{n}</span>}</summary>{a && <div class="aberto">{children}</div>}</details>;
}
/** Escrever é sempre opcional: o campo fica atrás de uma seta. */
export function NotaOpcional({ nota, set, titulo = 'Escrever uma nota' }: { nota: string; set: (x: string) => void; titulo?: string }) {
  return <Expandir titulo={titulo}><label><span class="oculto">Nota</span><textarea value={nota} onInput={e => set(e.currentTarget.value)} maxLength={2000} /></label></Expandir>;
}
/** Botão de remover com confirmação. Com `motivo`, pede a razão. */
export function Remover({ oque, aviso, accao, depois, motivo, icone, titulo, verbo = 'Remover' }: { titulo?: string; oque: string; aviso?: string; accao: (nota?: string) => Promise<string | null>; depois?: () => void; motivo?: boolean; icone?: boolean; verbo?: string }) {
  const [ver, setVer] = useState(false), [nota, setNota] = useState(''), a = useAccao(), fechar = () => { setVer(false); setNota(''); };
  return <>{icone ? <button type="button" class="so-icone tirar-x" aria-label={`${verbo} ${oque}`} title={verbo} onClick={() => setVer(true)}><X size={16} /></button> : <button type="button" class="botao claro" onClick={() => setVer(true)}><Trash2 size={16} />{verbo}</button>}
    {ver && <Janela titulo={titulo ?? `${verbo} ${oque}?`} fechar={fechar}><form onSubmit={e => { e.preventDefault(); e.stopPropagation(); a.fazer(() => accao(nota || undefined), () => { fechar(); depois?.(); }); }}>
      {aviso && <p>{aviso}</p>}{motivo && <label>Motivo<textarea value={nota} onInput={e => setNota(e.currentTarget.value)} required maxLength={2000} /></label>}{a.erro}
      <div class="linha"><button class="botao cheio" disabled={a.ocupado}>{verbo}</button><button type="button" class="botao claro cheio" onClick={fechar}>Cancelar</button></div></form></Janela>}</>;
}
