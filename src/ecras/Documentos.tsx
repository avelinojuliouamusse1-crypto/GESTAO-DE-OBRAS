import { useState } from 'preact/hooks';
import { Check, CircleDot, Clock, DraftingCompass, Download, FileText, Images, Pencil, PencilLine, Plus, Presentation, Receipt, Ruler, Upload, X } from 'lucide-preact';
import { contas, dinheiro } from '../../partilhado/projecto.ts';
import { chefia, desenha, gere } from '../../partilhado/estado.ts';
import { ESTADOS_DOC, IMOVEIS, TIPOLOGIAS, TIPOS_DOC, type Doc, type EstadoDoc, type Ficha, type Ficheiro, type TipoDoc, type Trabalho } from '../../partilhado/tipos.ts';
import { agir, pode, prepararFicheiro, urlFicheiro, urlFoto, useVista, uuid, type Foto } from '../dados.ts';
import { Expandir, Janela, nomeDe, quando, Remover, useAccao } from '../ui.tsx';

export const ICONE_DOC = { levantamento: Ruler, referencia: Images, apresentacao: Presentation, projecto: DraftingCompass, proposta: Receipt, alteracao: PencilLine };
const ICONE_E = { pendente: Clock, curso: CircleDot, aprovado: Check }, COR_E = { pendente: 'ambar', curso: 'azul', aprovado: 'verde' };
export const SeloDoc = ({ e }: { e: EstadoDoc }) => { const I = ICONE_E[e]; return <span class={`selo ${COR_E[e]}`}><I size={13} />{ESTADOS_DOC[e]}</span>; };
const tamanho = (n: number) => n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
/** Aceita "450 000", "450.000" e "450000,50". */
export const lerValor = (x: string): number | null => { const n = x.replace(/mt|mzn|\s/gi, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); return n === '' ? null : Number(n); };

function CapaDoc({ d }: { d: Doc }) {
  const img = d.ficheiros.find(f => f.ext === 'jpg'), I = ICONE_DOC[d.tipo];
  return <span class="capa-doc">{img ? <img src={urlFoto(img.id)} alt="" loading="lazy" /> : d.tipo === 'proposta' && d.valor ? <b>{dinheiro(d.valor)}</b> : <I size={32} />}
    {d.ficheiros.length > 0 && !(img && d.ficheiros.length === 1) && <small>{[...new Set(d.ficheiros.map(f => f.ext === 'jpg' ? (n => n > 1 ? `${n} imagens` : 'Imagem')(d.ficheiros.filter(x => x.ext === 'jpg').length) : f.ext.toUpperCase()))].join(' · ')}</small>}</span>;
}
function Ficheiros({ l, tira }: { l: Ficheiro[]; tira?: (f: Ficheiro) => void }) {
  const [ver, setVer] = useState<string | null>(null), imgs = l.filter(f => f.ext === 'jpg'), outros = l.filter(f => f.ext !== 'jpg');
  return <>{imgs.length > 0 && <div class="fotos">{imgs.map(f => <span class="mini" key={f.id}><button type="button" class="mini" aria-label={`Ver ${f.nome}`} onClick={() => setVer(f.id)}><img src={urlFoto(f.id)} alt="" /></button>{tira && <button type="button" class="tira" aria-label={`Retirar ${f.nome}`} onClick={() => tira(f)}><X size={15} /></button>}</span>)}</div>}
    {outros.length > 0 && <ul class="ficheiros">{outros.map(f => <li key={f.id}><a href={urlFicheiro(f.id)} target="_blank" rel="noopener" {...(f.ext === 'pdf' ? {} : { download: f.nome })}>{f.ext === 'pdf' ? <FileText size={18} /> : <Download size={18} />}<span>{f.nome}</span><small>{f.ext.toUpperCase()} · {tamanho(f.tam)}</small></a>{tira && <button type="button" class="so-icone" aria-label={`Retirar ${f.nome}`} onClick={() => tira(f)}><X size={16} /></button>}</li>)}</ul>}
    {ver && <Janela titulo="Imagem" fechar={() => setVer(null)}><img class="grande" src={urlFoto(ver)} alt="" /></Janela>}</>;
}
const EXEMPLO: Record<TipoDoc, string> = { levantamento: 'Ex.: Visita à cozinha', referencia: 'Ex.: Cores de que o cliente gosta', apresentacao: 'Ex.: 3D da sala', projecto: 'Ex.: Planta e alçados', proposta: 'Ex.: Proposta inicial', alteracao: 'Ex.: Mudar a cor das portas' };
/** Quem está fora só escolhe o ficheiro: o título sai do nome dele, ou do tipo se o nome não disser nada. */
const nomear = (tipo: TipoDoc, l: Ficheiro[], nota: string) => {
  const n = (l[0]?.nome ?? '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim(), serve = n && !/^(img|image|imagem|dsc|pxl|photo|foto|whatsapp|screenshot|captura|scan|\d)/i.test(n);
  return (serve ? n : tipo === 'alteracao' && nota.trim() ? nota.trim().split('\n')[0] : TIPOS_DOC[tipo]).slice(0, 120);
};
function Editar({ t, tipo, doc, fechar }: { t: Trabalho; tipo: TipoDoc; doc?: Doc; fechar: () => void }) {
  const [titulo, setTitulo] = useState(doc?.titulo ?? ''), [nota, setNota] = useState(doc?.nota ?? ''), [valor, setValor] = useState(doc?.valor ? String(doc.valor) : ''), [l, setL] = useState<Ficheiro[]>(doc?.ficheiros ?? []), [novos, setNovos] = useState<Foto[]>([]), [msg, setMsg] = useState(''), a = useAccao(), escritorio = gere(useVista().eu!, t);
  const juntar = async (e: any) => {
    const alvo = e.currentTarget as HTMLInputElement, fs = [...(alvo.files ?? [])].slice(0, 12 - l.length); if (!fs.length) return;
    setMsg('A preparar…'); const f: Ficheiro[] = [], b: Foto[] = [], maus: string[] = [];
    for (const x of fs) { const r = await prepararFicheiro(x); if ('erro' in r) maus.push(r.erro); else { f.push(r.ficheiro); b.push(r.foto); } }
    alvo.value = ''; setL(x => [...x, ...f]); setNovos(x => [...x, ...b]); setMsg(maus.join(' '));
  };
  // Mostra já as imagens que ainda não foram guardadas.
  const locais = l.filter(f => novos.some(n => n.id === f.id)), guardados = l.filter(f => !locais.includes(f)), tira = (f: Ficheiro) => setL(l.filter(x => x !== f));
  return <Janela titulo={doc ? 'Alterar' : TIPOS_DOC[tipo]} fechar={fechar}><form onSubmit={e => { e.preventDefault(); a.fazer(() => agir('doc.guardado', { trabalhoId: t.id, docId: doc?.id ?? uuid(), tipo, titulo: titulo.trim() || nomear(tipo, l, nota), nota, valor: tipo === 'proposta' ? lerValor(valor) : null, ficheiros: l }, novos.filter(n => l.some(f => f.id === n.id))), fechar); }}>
    {doc?.estado === 'aprovado' && <p class="dica">Já foi aprovado. Ao guardar, volta a "Pendente".</p>}
    {tipo === 'proposta' && escritorio && <label>Valor em meticais<input inputMode="decimal" value={valor} placeholder="450 000" onInput={e => setValor(e.currentTarget.value)} /></label>}
    <label class="largar"><Upload size={24} /><span>Escolher ficheiro</span><input type="file" multiple onChange={juntar} /></label>{msg && <p class={msg === 'A preparar…' ? 'dica' : 'erro'} role="status">{msg}</p>}
    <Ficheiros l={guardados} tira={tira} />
    {locais.length > 0 && <ul class="ficheiros">{locais.map(f => <li key={f.id}><span class="novo-f">{f.ext === 'jpg' ? <img src={novos.find(n => n.id === f.id)!.url} alt="" /> : <FileText size={18} />}<span>{f.nome}</span><small>{f.ext === 'jpg' ? 'Imagem' : f.ext.toUpperCase()} · {tamanho(f.tam)}</small></span><button type="button" class="so-icone" aria-label={`Retirar ${f.nome}`} onClick={() => tira(f)}><X size={16} /></button></li>)}</ul>}
    {tipo === 'alteracao' && <label>O que o cliente pediu<textarea value={nota} maxLength={2000} onInput={e => setNota(e.currentTarget.value)} /></label>}
    <Expandir titulo={tipo === 'alteracao' ? 'Título' : 'Título e nota'}><label>Título<input value={titulo} maxLength={120} placeholder={EXEMPLO[tipo]} onInput={e => setTitulo(e.currentTarget.value)} /></label>{tipo !== 'alteracao' && <label>Nota<textarea value={nota} maxLength={2000} onInput={e => setNota(e.currentTarget.value)} /></label>}</Expandir>{a.erro}<button class="botao cheio" disabled={a.ocupado || msg === 'A preparar…'}>Guardar</button></form></Janela>;
}
/** O que cada estado quer dizer, dito como acção. */
const ACCAO: Record<EstadoDoc, string> = { curso: 'Pôr em curso', pendente: 'Pedir aprovação', aprovado: 'Aprovar' };
function Ver({ t, d, fechar }: { t: Trabalho; d: Doc; fechar: () => void }) {
  const a = useAccao(), escritorio = gere(useVista().eu!, t), [editar, setEditar] = useState(false), id = { trabalhoId: t.id, docId: d.id }, mudaveis = (['curso', 'pendente', 'aprovado'] as EstadoDoc[]).filter(para => pode('doc.estado', { ...id, para }) && !(d.estado === 'aprovado' && para === 'pendente'));
  if (editar) return <Editar t={t} tipo={d.tipo} doc={d} fechar={() => setEditar(false)} />;
  return <Janela titulo={d.titulo} fechar={fechar}><div class="ver-doc"><p class="linha"><SeloDoc e={d.estado} /><span class="sub">{TIPOS_DOC[d.tipo]}</span></p>
    {d.valor !== null ? <p class="valor">{dinheiro(d.valor)}</p> : d.tipo === 'proposta' && escritorio && <p class="dica">Falta o valor.</p>}{d.nota && <p class="texto-linhas">{d.nota}</p>}<Ficheiros l={d.ficheiros} />
    <p class="dica">{nomeDe(d.por)} · {quando(d.hora)}{d.decidido && `. Aprovado por ${nomeDe(d.decidido.por)}, ${quando(d.decidido.hora)}`}</p>
    {mudaveis.length > 0 && <div class="linha">{mudaveis.reverse().map(para => <button key={para} class={`botao ${para === 'aprovado' || (para === 'pendente' && mudaveis.length === 1) ? '' : 'claro'}`} disabled={a.ocupado} onClick={() => a.fazer(() => agir('doc.estado', { ...id, para }))}>{para === 'curso' && d.estado === 'aprovado' ? 'Reabrir' : ACCAO[para]}</button>)}</div>}{a.erro}
    <div class="linha">{pode('doc.guardado', { ...id, tipo: d.tipo, titulo: d.titulo, nota: 'x', ficheiros: d.ficheiros }) && <button class="botao claro" onClick={() => setEditar(true)}><Pencil size={16} />Alterar</button>}
      {pode('doc.removido', id) && <Remover oque={`"${d.titulo}"`} aviso="Deixa de aparecer no projecto. Fica escrito no histórico quem o removeu." accao={() => agir('doc.removido', id)} depois={fechar} />}</div></div></Janela>;
}
const PESO: Record<EstadoDoc, number> = { pendente: 0, curso: 1, aprovado: 2 };
/** Documentos do projecto em imagens, com o que espera decisão à frente. */
export function Documentos({ t, nu }: { t: Trabalho; nu?: boolean }) {
  const v = useVista(), [aberto, setAberto] = useState(''), [novo, setNovo] = useState<TipoDoc | 'escolher' | null>(null), [so, setSo] = useState<EstadoDoc | ''>(''), pd = desenha(v.eu!, t) && t.estado !== 'concluido';
  const l = [...t.docs].sort((a, b) => PESO[a.estado] - PESO[b.estado] || (a.hora < b.hora ? 1 : -1)), d = t.docs.find(x => x.id === aberto), vistos = so ? l.filter(x => x.estado === so) : l;
  return <section class="documentos"><div class="cabeca">{!nu && <h2>Documentos</h2>}{l.length > 6 && <div class="fichas" role="group" aria-label="Mostrar">{(['', 'pendente', 'curso', 'aprovado'] as const).map(e => { const n = e ? l.filter(x => x.estado === e).length : l.length; return (n > 0) && <button key={e} aria-pressed={so === e} onClick={() => setSo(e)}>{e ? ESTADOS_DOC[e] : 'Todos'} {n}</button>; })}</div>}</div>
    {vistos.length > 0 && <ul class="grelha-docs">{vistos.map(x => <li key={x.id}><button class="cartao-doc" onClick={() => setAberto(x.id)}><CapaDoc d={x} /><strong>{x.titulo}</strong><SeloDoc e={x.estado} /></button></li>)}</ul>}
    {pd ? <button class="botao claro inicio" onClick={() => setNovo('escolher')}><Plus size={16} />Juntar documento</button> : !l.length && <p class="vazio">Ainda não há documentos.</p>}
    {d && <Ver t={t} d={d} fechar={() => setAberto('')} />}{novo === 'escolher' && <Janela titulo="Juntar documento" fechar={() => setNovo(null)}><div class="juntar"><div>{(Object.keys(TIPOS_DOC) as TipoDoc[]).map(k => { const I = ICONE_DOC[k]; return <button key={k} onClick={() => setNovo(k)}><I size={22} /><span>{TIPOS_DOC[k]}</span></button>; })}</div></div></Janela>}
    {novo && novo !== 'escolher' && <Editar t={t} tipo={novo} fechar={() => setNovo(null)} />}</section>;
}

export type CamposFicha = Omit<Ficha, 'tem'> & { tem: string };
export const camposDe = (f?: Ficha): CamposFicha => ({ telefone: f?.telefone ?? '', email: f?.email ?? '', imovel: f?.imovel ?? '', tipologia: f?.tipologia ?? '', quer: f?.quer ?? '', precisa: f?.precisa ?? '', tem: f?.tem ? String(f.tem) : '' });
export const paraFicha = (c: CamposFicha): Ficha => ({ ...c, tem: lerValor(c.tem) });
export function CamposCliente({ c, set }: { c: CamposFicha; set: (c: CamposFicha) => void }) {
  const p = (k: keyof CamposFicha) => ({ value: c[k], onInput: (e: any) => set({ ...c, [k]: e.currentTarget.value }) }), op = (k: 'imovel' | 'tipologia', l: string[]) => <select value={c[k]} onChange={e => set({ ...c, [k]: e.currentTarget.value })}><option value="">Por saber</option>{l.map(x => <option key={x}>{x}</option>)}</select>;
  return <><div class="grelha"><label>Tipo de imóvel{op('imovel', IMOVEIS)}</label><label>Tipologia{op('tipologia', TIPOLOGIAS)}</label></div>
    <label>O que o cliente quer<textarea maxLength={2000} {...p('quer')} /></label><label>O que o cliente precisa<textarea maxLength={2000} {...p('precisa')} /></label>
    <label>Quanto o cliente tem, em meticais<input inputMode="decimal" placeholder="450 000" {...p('tem')} /></label>
    <div class="grelha"><label>Telefone<input type="tel" maxLength={120} {...p('telefone')} /></label><label>Email<input type="email" maxLength={120} {...p('email')} /></label></div></>;
}
/** Ficha do cliente: o que quer, o que precisa e quanto tem, com a proposta ao lado. */
export function Cliente({ t, nu }: { t: Trabalho; nu?: boolean }) {
  const v = useVista(), [editar, setEditar] = useState(false), [c, setC] = useState(camposDe(t.ficha)), [nome, setNome] = useState(t.cliente), [local, setLocal] = useState(t.local), a = useAccao(), f = t.ficha, k = contas(t), pd = gere(v.eu!, t) && t.estado !== 'concluido';
  const guardar = async () => {
    const nova: any = paraFicha(c), campos = Object.fromEntries(Object.entries(nova).filter(([x, y]) => y !== (f as any)[x])), dados = { ...(nome.trim() !== t.cliente ? { cliente: nome.trim() } : {}), ...(local.trim() !== t.local ? { local: local.trim() } : {}) };
    if (Object.keys(campos).length) { const e = await agir('cliente.guardado', { trabalhoId: t.id, campos }); if (e) return e; }
    return Object.keys(dados).length ? agir('trabalho.editado', { trabalhoId: t.id, campos: dados }) : null;
  };
  const vazia = !f.quer && !f.precisa && !f.tem;
  return <section class="cliente"><div class="cabeca">{!nu && <h2>Cliente</h2>}{pd && <button class="ligacao" onClick={() => { setC(camposDe(f)); setNome(t.cliente); setLocal(t.local); setEditar(true); }}>{vazia ? 'Preencher ficha' : 'Alterar'}</button>}</div>
    <div class="ficha"><p class="quem-c"><strong>{t.cliente}</strong><span>{[f.imovel, f.tipologia, t.local].filter(Boolean).join(' · ')}</span>{f.telefone && <a href={`tel:${f.telefone.replace(/[^\d+]/g, '')}`}>{f.telefone}</a>}{f.email && <a href={`mailto:${f.email}`}>{f.email}</a>}</p>
      {!vazia && <dl class="tres"><div><dt>Quer</dt><dd class="texto-linhas">{f.quer || 'Por saber'}</dd></div><div><dt>Precisa</dt><dd class="texto-linhas">{f.precisa || 'Por saber'}</dd></div><div><dt>Tem</dt><dd class="valor">{f.tem ? dinheiro(f.tem) : 'Por saber'}</dd></div></dl>}
      {k && <div class={`contas ${k.diferenca > 0 ? 'acima' : ''}`}><p><span>Proposta <strong>{dinheiro(k.proposta.valor!)}</strong></span><span>{k.diferenca > 0 ? `${dinheiro(k.diferenca)} acima do que o cliente tem` : k.diferenca < 0 ? `Sobram ${dinheiro(-k.diferenca)}` : 'Igual ao que o cliente tem'}</span></p>
        <span class="regua-c" aria-hidden="true"><i style={{ width: `${Math.min(100, k.proposta.valor! / Math.max(k.tem, k.proposta.valor!) * 100)}%` }} /><b style={{ left: `${k.tem / Math.max(k.tem, k.proposta.valor!) * 100}%` }} /></span></div>}</div>
    {editar && <Janela titulo="Ficha do cliente" fechar={() => setEditar(false)}><form onSubmit={e => { e.preventDefault(); a.fazer(guardar, () => setEditar(false)); }}><div class="grelha"><label>Nome do cliente<input value={nome} required maxLength={120} onInput={e => setNome(e.currentTarget.value)} /></label><label>Localização<input value={local} maxLength={120} placeholder="Ex.: Matola, Bairro Fomento" onInput={e => setLocal(e.currentTarget.value)} /></label></div>
      <CamposCliente c={c} set={setC} /><p class="dica">Quem está no terreno só vê o nome e o local.</p>{a.erro}<button class="botao cheio" disabled={a.ocupado}>Guardar</button></form></Janela>}</section>;
}
/** O que espera decisão da coordenação, em todos os seus trabalhos. */
export function PorAprovar({ trabalhos }: { trabalhos: Trabalho[] }) {
  const v = useVista(), [aberto, setAberto] = useState(''), l = trabalhos.filter(t => gere(v.eu!, t)).flatMap(t => t.docs.filter(d => d.estado === 'pendente').map(d => ({ t, d }))), x = l.find(y => y.d.id === aberto);
  // A janela fica aberta depois de decidir, para se ver o resultado.
  const actual = x ?? trabalhos.flatMap(t => t.docs.map(d => ({ t, d }))).find(y => y.d.id === aberto);
  if (!chefia(v.eu!) || (!l.length && !actual)) return null;
  return <section><h2>Para aprovar</h2><ul class="simples">{l.map(({ t, d }) => { const I = ICONE_DOC[d.tipo]; return <li key={d.id}><button onClick={() => setAberto(d.id)}><I size={20} /><div><strong>{d.titulo}</strong><span>{TIPOS_DOC[d.tipo]} · {t.nome}</span></div>{d.valor !== null && <span class="lado">{dinheiro(d.valor)}</span>}</button></li>; })}</ul>{actual && <Ver t={actual.t} d={actual.d} fechar={() => setAberto('')} />}</section>;
}
