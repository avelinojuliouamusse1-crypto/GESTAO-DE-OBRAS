import { useState } from 'preact/hooks';
import { AlertTriangle, ArrowLeft, Camera, Check, CheckCheck, CheckCircle2, ListChecks, Circle, CircleHelp, Clock, Construction, Lock, MapPin, MessageSquare, Mic, Package, PackageX, Phone, Play, Ruler, ThumbsUp, UserX, X } from 'lucide-preact';
import { porResolver } from '../../partilhado/calculos.ts';
import { curta, diferenca, hoje } from '../../partilhado/datas.ts';
import { acharTarefa, pontos, travadaPor } from '../../partilhado/estado.ts';
import { POR_DIZER } from '../../partilhado/materiais.ts';
import { TIPOS_PROBLEMA, type Tarefa, type Trabalho } from '../../partilhado/tipos.ts';
import { agir, pode, prepararFoto, useVista, uuid, vista, type Foto } from '../dados.ts';
import { Gravar, LerAlto, Som } from '../som.tsx';
import { MateriaisTerreno } from './Materiais.tsx';
import { Expandir, Fotos, nomeDe, Prio, useAccao, Vazio } from '../ui.tsx';

export function prazoCurto(x: Tarefa) {
  const d = diferenca(hoje(), x.prazo);
  return d < 0 ? 'Atrasado' : d === 0 ? 'Hoje' : d === 1 ? 'Amanhã' : d < 7 ? new Date(`${x.prazo}T12:00`).toLocaleDateString('pt-PT', { weekday: 'long' }) : curta(x.prazo);
}
/** Sinal grande de que ficou feito. Só diz que foi enviado depois de o servidor confirmar. */
export async function avisar(texto: string) {
  const diz = (detail: string) => dispatchEvent(new CustomEvent('feito', { detail }));
  diz('Guardado');
  for (let i = 0; i < 12 && vista.porEnviar; i++) await new Promise(r => setTimeout(r, 100));
  diz(vista.porEnviar ? 'Guardado. Segue quando houver rede.' : texto);
}

function TirarFoto({ classe, pronto, children }: { classe: string; pronto: (f: Foto) => void; children: any }) {
  const [erro, setErro] = useState('');
  return <><label class={classe}>{children}<input type="file" accept="image/*" capture="environment" onChange={async e => { const alvo = e.currentTarget, f = alvo.files?.[0]; if (!f) return; setErro(''); try { pronto(await prepararFoto(f)); } catch { setErro('A fotografia não abriu. Tire outra.'); } alvo.value = ''; }} /></label>{erro && <p class="erro larga" role="alert">{erro}</p>}</>;
}
export function Passo({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: any }) {
  return <div class="passo" role="dialog" aria-label={titulo}><header><button type="button" class="b-volta" onClick={fechar} aria-label="Voltar"><ArrowLeft size={26} /></button><LerAlto texto={titulo} icone /></header><h1>{titulo}</h1>{children}</div>;
}
const FIGURAS = [Package, Ruler, PackageX, Construction, UserX, CircleHelp], CURTOS = ['Falta material', 'Medida errada', 'Peça partida', 'Local não está pronto', 'Cliente', 'Outro'];
function Problema({ t, x, fechar }: { t: Trabalho; x: Tarefa; fechar: () => void }) {
  const [tipo, setTipo] = useState(-1), [parado, setParado] = useState<boolean | null>(null), [foto, setFoto] = useState<Foto | null>(null), [som, setSom] = useState<Foto | null>(null), [falta, setFalta] = useState(''), a = useAccao(), material = tipo === 0;
  if (tipo < 0) return <Passo titulo="O que aconteceu?" fechar={fechar}><div class="figuras">{CURTOS.map((n, i) => { const I = FIGURAS[i]; return <button type="button" key={n} onClick={() => setTipo(i)}><I size={38} strokeWidth={1.7} />{n}</button>; })}</div></Passo>;
  if (parado === null) return <Passo titulo="Pode continuar a trabalhar?" fechar={() => setTipo(-1)}><button type="button" class="b-t alto bom" onClick={() => setParado(false)}><ThumbsUp size={34} />Sim</button><button type="button" class="b-t alto mau" onClick={() => setParado(true)}><X size={38} />Não, parei</button></Passo>;
  const juntos = [foto, som].filter(f => !!f), pedido = { id: uuid(), trabalhoId: t.id, tarefaId: x.id, tipo: 'material', nome: falta.trim() || POR_DIZER, precisa: null, unidade: 'unidades' };
  const problema = () => agir('problema.aberto', { id: uuid(), trabalhoId: t.id, tarefaId: x.id, tipo: TIPOS_PROBLEMA[tipo], nota: falta.trim(), espera: 'MQS', bloqueia: parado }, juntos);
  // Falta material: fica um pedido. Só se parou é que há também um problema, com a mesma fotografia e voz.
  const enviar = () => a.fazer(async () => !material ? problema() : !parado ? agir('material.pedido', pedido, juntos) : await problema() ?? agir('material.pedido', { ...pedido, comProblema: true, ...(foto ? { fotos: [foto.id] } : {}), ...(som ? { audio: som.id } : {}) }), () => { fechar(); avisar(material ? 'Pedido enviado.' : 'Problema enviado.'); });
  return <Passo titulo={material ? 'O que falta?' : 'Quer mostrar ou explicar?'} fechar={() => setParado(null)}><div class="dois">
      {foto ? <span class="b-t escuro com-foto"><img src={foto.url} alt="Fotografia por enviar" /><button type="button" class="tira" aria-label="Retirar fotografia" onClick={() => setFoto(null)}><X size={18} /></button></span> : <TirarFoto classe="b-t escuro" pronto={setFoto}><Camera size={29} />Foto</TirarFoto>}
      {som ? <button type="button" class="b-t escuro" onClick={() => setSom(null)}><Check size={29} />Gravado<small>Tocar para apagar</small></button> : <Gravar classe="b-t escuro" pronto={setSom}><Mic size={29} />Falar</Gravar>}</div>
    {material && <input class="escreve-t" aria-label="Ou escreva o que falta" placeholder="Ou escreva" maxLength={120} value={falta} onInput={e => setFalta(e.currentTarget.value)} />}
    {a.erro}<button type="button" class="b-t alto bom" disabled={a.ocupado} onClick={enviar}><Check size={34} />Enviar</button></Passo>;
}
function Terminar({ t, x, fechar, problema }: { t: Trabalho; x: Tarefa; fechar: () => void; problema: () => void }) {
  const [foto, setFoto] = useState<Foto | null>(null), [mau, setMau] = useState(false), a = useAccao(), base = { trabalhoId: t.id, tarefaId: x.id };
  const i = pontos(x).find(l => l.marca === null || l.marca === 'falha')?.i ?? -1;
  if (mau) return <Passo titulo="Corrija primeiro" fechar={fechar}><button type="button" class="b-t alto bom" onClick={fechar}><Check size={34} />Vou corrigir</button><button type="button" class="b-t alto mau" onClick={problema}><AlertTriangle size={34} />Tenho problema</button></Passo>;
  if (i >= 0) {
    const marca = (m: string, depois?: () => void) => a.fazer(() => x.lista[i].marca === m ? Promise.resolve(null) : agir('tarefa.marca', { ...base, item: i, marca: m }), depois);
    return <Passo titulo={`${x.lista[i].texto}?`} fechar={fechar}>{a.erro}<button type="button" class="b-t alto bom" disabled={a.ocupado} onClick={() => marca('feito')}><Check size={38} />Sim</button><button type="button" class="b-t alto mau" disabled={a.ocupado} onClick={() => marca('falha', () => setMau(true))}><X size={38} />Não</button><button type="button" class="ligacao" onClick={() => marca('na')}>Não se aplica</button></Passo>;
  }
  const enviar = () => a.fazer(() => agir('tarefa.estado', { ...base, de: x.estado, para: 'pronta' }, foto ? [foto] : []), () => { fechar(); avisar('Terminado. Bom trabalho!'); });
  const sem = !x.foto || x.temFoto;
  return <Passo titulo={foto ? 'Enviar esta foto?' : 'Tire uma foto do trabalho feito'} fechar={fechar}>
    {foto ? <><img class="prova" src={foto.url} alt="Fotografia por enviar" />{a.erro}<button type="button" class="b-t alto bom" disabled={a.ocupado} onClick={enviar}><CheckCheck size={34} />Terminar</button><button type="button" class="b-t claro" onClick={() => setFoto(null)}><X size={24} />Tirar outra</button></>
      : <><TirarFoto classe="b-t alto escuro" pronto={setFoto}><Camera size={42} />Tirar foto</TirarFoto>{a.erro}{sem && <button type="button" class="b-t claro" disabled={a.ocupado} onClick={enviar}><Check size={24} />{x.temFoto ? 'Já enviei foto. Terminar' : 'Terminar sem foto'}</button>}</>}</Passo>;
}
/** A lista inteira, com um toque por ponto. Em "Terminar" só se pergunta o que ficar por tocar. */
function ListaTerreno({ t, x, fechar }: { t: Trabalho; x: Tarefa; fechar: () => void }) {
  const a = useAccao();
  return <Passo titulo="Já está feito?" fechar={fechar}><ul class="lista-obra">{pontos(x).map(p => { const sim = p.marca === 'feito', I = sim ? CheckCircle2 : Circle; return <li key={p.i}><button type="button" aria-pressed={sim} onClick={() => a.fazer(() => agir('tarefa.marca', { trabalhoId: t.id, tarefaId: x.id, item: p.i, marca: sim ? null : 'feito' }))}><I size={32} />{p.texto}</button></li>; })}</ul>{a.erro}<button type="button" class="b-t claro" onClick={fechar}><ArrowLeft size={24} />Voltar</button></Passo>;
}
/** A tarefa como a vê quem está no terreno: poucas palavras, imagens e botões grandes. */
export function TarefaTerreno({ trabalhoId, tarefaId, voltar }: { trabalhoId: string; tarefaId: string; voltar?: boolean }) {
  const v = useVista(), eu = v.eu!, t = v.s.trabalhos[trabalhoId], alvo = acharTarefa(t, tarefaId), [ver, setVer] = useState(''), a = useAccao();
  const volta = voltar && <a class="b-volta" href="#/inicio" aria-label="Voltar"><ArrowLeft size={26} /></a>;
  if (!alvo || alvo.tarefa.resp !== eu.id) return <>{volta}<Vazio>Esta tarefa já não é sua.</Vazio></>;
  const { tarefa: x, etapa } = alvo, base = { trabalhoId, tarefaId }, trava = travadaPor(t, etapa.id), activo = t.estado === 'activo', pode1 = activo && !trava && (x.estado === 'fazer' || x.estado === 'curso');
  const estado = (para: string, msg = '') => a.fazer(() => agir('tarefa.estado', { ...base, de: x.estado, para }), () => { if (msg) avisar(msg); });
  // Só o que lhe foi dirigido e ainda não teve resposta. Falar ou enviar foto já conta como resposta.
  const paraMim = v.s.registos.filter(r => r.tarefaId === x.id && r.tipo === 'tarefa.nota' && !r.retirado && r.pessoa !== eu.id && r.nota && (r.mencoes?.includes(eu.id) || r.respondeA === eu.id)).at(-1), recado = paraMim && !v.s.registos.some(r => r.resposta === paraMim.id && r.pessoa === eu.id && !r.retirado) ? paraMim : null;
  const enviar = (f: Foto, msg: string) => a.fazer(() => agir('tarefa.nota', { ...base, ...(recado ? { resposta: recado.id } : {}) }, [f]), () => avisar(msg));
  const dev = x.devolvida ? v.s.registos.filter(r => r.tarefaId === x.id && r.volta && r.pessoa !== eu.id).at(-1) : null;
  const meus = v.s.registos.filter(r => r.tarefaId === x.id && r.pessoa === eu.id && r.tipo === 'tarefa.nota' && !r.retirado && (r.audio || r.fotos.length));
  const probs = Object.values(v.s.problemas).filter(p => p.tarefaId === x.id && !p.retirado && porResolver(p.estado)), tel = v.contactos[t.coord], chefe = nomeDe(t.coord), p = prazoCurto(x), acaba = !['pronta', 'verificada'].includes(x.estado);
  const lista = pontos(x), linhas = x.instrucoes.split('\n').map(l => l.trim()).filter(Boolean);
  const texto = [t.nome, x.nome, ...linhas, acaba ? (p === 'Atrasado' ? 'Está atrasado' : `Para ${p}`) : '', x.devolvida ? `Para corrigir: ${x.devolvida}` : ''].filter(Boolean).join('. ');
  const Ligar = tel && <a class="b-t claro" href={`tel:+258${tel}`}><Phone size={24} />Ligar: {chefe}</a>;
  return <article class="obra">{volta}
    <header><p class="local"><MapPin size={16} />{t.nome}{t.local && <span> · {t.local}</span>}</p><h1>{x.nome}</h1><Prio x={x} />
      {acaba && <p class={`quando ${p === 'Atrasado' ? 'tarde' : ''}`}><Clock size={18} />{p}</p>}</header>
    {x.devolvida && <div class="corrigir"><strong><AlertTriangle size={22} />Corrigir</strong><p>{x.devolvida}</p>{dev?.audio && <Som id={dev.audio} grande />}<Fotos ids={dev?.fotos ?? []} /></div>}
    {recado && <div class="recado-t"><strong><MessageSquare size={22} />{nomeDe(recado.pessoa)}</strong><p>{recado.nota.replace(new RegExp(`@${eu.nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'gi'), '')}</p><LerAlto texto={recado.nota} /></div>}
    {x.referencias.length > 0 && <div class={`modelo-foto ${x.referencias.length > 1 ? 'varias' : ''}`}><Fotos ids={x.referencias} /></div>}
    {linhas.length > 0 && <ul class="instrucoes">{linhas.map(l => <li key={l}>{l}</li>)}</ul>}
    {x.audio ? <Som id={x.audio} nome={`Ouvir ${chefe}`} grande /> : <LerAlto texto={texto} />}
    {pode1 && x.estado === 'curso' && lista.length > 0 && <button type="button" class="b-t claro" onClick={() => setVer('lista')}><ListChecks size={26} />Lista: {lista.filter(p => p.marca && p.marca !== 'falha').length} de {lista.length}</button>}
    {a.erro}
    {!activo && <div class="sinal"><Lock size={34} /><strong>Trabalho parado</strong></div>}
    {activo && trava && acaba && <div class="sinal"><Lock size={34} /><strong>Ainda não</strong><p>Espere pela etapa "{trava.nome}".</p></div>}
    {x.estado === 'bloqueada' && <div class="sinal"><AlertTriangle size={34} /><strong>Parado</strong><p>{probs[0]?.estado === 'resolucao' ? `${chefe} está a tratar.` : `O aviso foi para ${chefe}.`}</p></div>}
    {x.estado === 'pronta' && <div class="sinal bom"><CheckCheck size={38} /><strong>Terminado</strong><p>{chefe} vai ver.</p></div>}
    {x.estado === 'verificada' && <div class="sinal bom"><ThumbsUp size={38} /><strong>Está bem feito</strong></div>}
    {x.estado === 'bloqueada' && activo && probs[0] && <button type="button" class="b-t alto bom" disabled={a.ocupado} onClick={() => a.fazer(async () => { for (const q of probs.filter(y => y.bloqueia)) { const e = await agir('problema.estado', { problemaId: q.id, para: 'resolvido', nota: 'Já posso continuar.' }); if (e) return e; } return null; })}><Play size={31} />Já posso continuar</button>}
    {acaba && <MateriaisTerreno t={t} x={x} />}
    {pode1 && <div class="botoes">
      {x.estado === 'fazer' && <button type="button" class="b-t alto bom" disabled={a.ocupado} onClick={() => estado('curso', 'Começou.')}><Play size={34} />Começar</button>}
      <div class="dois"><TirarFoto classe="b-t escuro" pronto={f => enviar(f, 'Foto enviada.')}><Camera size={29} />Enviar foto</TirarFoto><Gravar classe="b-t escuro" pronto={f => enviar(f, 'Recado enviado.')}><Mic size={29} />Falar</Gravar></div>
      <button type="button" class="b-t mau" onClick={() => setVer('problema')}><AlertTriangle size={27} />Tenho problema</button>
      {x.estado === 'curso' && <button type="button" class="b-t alto bom" onClick={() => setVer('fim')}><Check size={36} />Terminar</button>}</div>}
    {Ligar}
    {x.estado === 'pronta' && x.feitaPor === eu.id && activo && <button type="button" class="ligacao" onClick={() => estado('curso')}>Ainda não acabei</button>}
    {meus.length > 0 && <section class="enviados"><Expandir titulo="O que enviou" n={meus.length}><ul>{meus.map(r => <li key={r.id}>{r.audio && <><Som id={r.audio} nome="Recado" />{r.ouvido && <span class="visto"><CheckCheck size={16} />Ouvido</span>}</>}<Fotos ids={r.fotos} />
      {pode('registo.retirado', { ...base, registoId: r.id }) && <button type="button" class="so-icone" aria-label="Apagar" onClick={() => { if (confirm('Apagar?')) a.fazer(() => agir('registo.retirado', { ...base, registoId: r.id })); }}><X size={21} /></button>}</li>)}</ul></Expandir></section>}
    {ver === 'lista' && <ListaTerreno t={t} x={x} fechar={() => setVer('')} />}{ver === 'problema' && <Problema t={t} x={x} fechar={() => setVer('')} />}{ver === 'fim' && <Terminar t={t} x={x} fechar={() => setVer('')} problema={() => setVer('problema')} />}
  </article>;
}
