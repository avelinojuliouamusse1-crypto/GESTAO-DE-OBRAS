import { useState } from 'preact/hooks';
import { AlertTriangle, ArrowLeft, Camera, Check, MapPin, Play, Plus, X } from 'lucide-preact';
import { emCurso, limiteDe, porOuvir, porResolver } from '../../partilhado/calculos.ts';
import { curta } from '../../partilhado/datas.ts';
import { acharTarefa, chefia, gere, pontos, travadaPor } from '../../partilhado/estado.ts';
import { ESPERAS, ESTADOS_PROBLEMA, TIPOS_PROBLEMA, type Estado as EstadoGeral, type Marca, type Problema, type Registo, type Tarefa as TarefaT, type Trabalho } from '../../partilhado/tipos.ts';
import { agir, pode, urlFoto, useVista, uuid, type Foto } from '../dados.ts';
import { EscolherSom, Som } from '../som.tsx';
import { Barra, EscolherFotos, Estado, Expandir, Cronologia, Fotos, Janela, nomeDe, NotaOpcional, Prio, quando, Remover, useAccao, Vazio } from '../ui.tsx';

export function CartaoProblema({ p, podeGerir, comTrabalho }: { p: Problema; podeGerir: boolean; comTrabalho?: boolean }) {
  const v = useVista(), [nota, setNota] = useState(''), [aberto, setAberto] = useState(false), a = useAccao(), t = v.s.trabalhos[p.trabalhoId];
  const tar = p.tarefaId ? acharTarefa(t, p.tarefaId)?.tarefa : null;
  const mudar = (para: string, extra = {}) => a.fazer(() => agir('problema.estado', { problemaId: p.id, para, ...extra }), () => { setAberto(false); setNota(''); });
  return <article class={`problema ${porResolver(p.estado) ? '' : 'calmo'}`}>
    <p><strong>{p.tipo}</strong> <span class={`selo ${p.estado === 'aberto' ? 'laranja' : p.estado === 'resolucao' ? 'azul' : 'verde'}`}>{ESTADOS_PROBLEMA[p.estado]}</span>{p.bloqueia && porResolver(p.estado) && <span class="selo preto">Trabalho parado</span>}</p>
    {comTrabalho && <p class="onde"><a href={tar ? `#/tarefa/${t.id}/${tar.id}` : `#/trabalho/${t.id}`}>{t.nome}{tar && ` · ${tar.nome}`}</a></p>}
    {p.texto && <p>{p.texto}</p>}{p.audio && <Som id={p.audio} nome="Ouvir recado" />}<Fotos ids={p.fotos} />
    {p.solucao && <p class="nota">Solução: {p.solucao}</p>}
    <p class="hora">{nomeDe(p.por)} · {quando(p.hora)}{porResolver(p.estado) && ` · à espera de: ${p.espera}`}</p>
    {!aberto && ((podeGerir && p.estado !== 'fechado') || pode('problema.removido', { problemaId: p.id })) && <div class="linha">
      {podeGerir && p.estado === 'aberto' && <button class="botao claro" onClick={() => mudar('resolucao')}>Estou a tratar</button>}
      {podeGerir && porResolver(p.estado) && <button class="botao claro" onClick={() => setAberto(true)}>Resolvido</button>}
      {podeGerir && p.estado === 'resolvido' && <><button class="botao claro" onClick={() => mudar('fechado')}>Fechar</button><button class="botao claro" onClick={() => mudar('aberto')}>Ainda não está</button></>}
      {pode('problema.removido', { problemaId: p.id }) && <Remover oque="este problema" aviso="Use só se foi comunicado por engano." accao={() => agir('problema.removido', { problemaId: p.id })} />}</div>}
    {aberto && <form onSubmit={e => { e.preventDefault(); mudar('resolvido', { nota }); }}><label>Como ficou resolvido?<textarea value={nota} onInput={e => setNota(e.currentTarget.value)} required maxLength={2000} /></label><div class="linha"><button class="botao">Guardar</button><button type="button" class="botao claro" onClick={() => setAberto(false)}>Cancelar</button></div></form>}
    {a.erro}
  </article>;
}
/** Recados de voz do terreno que a coordenação ainda não ouviu. */
export function Recados({ lista, comTarefa }: { lista: Registo[]; comTarefa?: boolean }) {
  const v = useVista(), a = useAccao();
  return <section><h2>Recados de voz</h2><ul class="simples">{lista.map(r => { const t = v.s.trabalhos[r.trabalhoId!], x = acharTarefa(t, r.tarefaId!)?.tarefa;
    return <li key={r.id} class="com-x recado"><div><strong>{nomeDe(r.pessoa)}</strong><span>{comTarefa && <a href={`#/tarefa/${r.trabalhoId}/${r.tarefaId}`}>{t.nome}, {x?.nome}</a>} {quando(r.hora)}</span></div><Som id={r.audio!} /><button class="botao claro" onClick={() => a.fazer(() => agir('registo.ouvido', { trabalhoId: r.trabalhoId, registoId: r.id }))}><Check size={16} />Já ouvi</button></li>; })}</ul>{a.erro}</section>;
}
export function NovoProblema({ trabalhoId, tarefaId, fechar, jaParado }: { trabalhoId: string; tarefaId?: string; fechar: () => void; jaParado?: boolean }) {
  const [tipo, setTipo] = useState(''), [parado, setParado] = useState<boolean | null>(jaParado ? true : tarefaId ? null : false), [espera, setEspera] = useState('MQS'), [nota, setNota] = useState(''), [fotos, setFotos] = useState<Foto[]>([]), [som, setSom] = useState<Foto | null>(null), a = useAccao(), escritorio = chefia(useVista().eu!);
  return <Janela titulo={jaParado ? 'Porque está parado?' : 'Comunicar problema'} fechar={fechar}><form onSubmit={e => { e.preventDefault(); a.fazer(() => agir('problema.aberto', { id: uuid(), trabalhoId, tarefaId, tipo, nota, espera, bloqueia: !!parado }, som ? [...fotos, som] : fotos), fechar); }}>
    <fieldset><legend>O que aconteceu?</legend><div class="opcoes">{TIPOS_PROBLEMA.map(x => <label key={x}><input type="radio" name="tipo" required checked={tipo === x} onChange={() => setTipo(x)} /><span>{x}</span></label>)}</div></fieldset>
    {tarefaId && !jaParado && <fieldset><legend>Consegue continuar?</legend><div class="opcoes"><label><input type="radio" name="parado" required checked={parado === false} onChange={() => setParado(false)} /><span>Sim, continuo</span></label><label><input type="radio" name="parado" checked={parado === true} onChange={() => setParado(true)} /><span>Não, está parado</span></label></div></fieldset>}
    {parado && escritorio && <fieldset><legend>À espera de quem?</legend><div class="opcoes">{ESPERAS.map(x => <label key={x}><input type="radio" name="espera" checked={espera === x} onChange={() => setEspera(x)} /><span>{x}</span></label>)}</div></fieldset>}
    <EscolherFotos fotos={fotos} set={setFotos} /><EscolherSom som={som} set={setSom} nome="Explicar por voz" /><NotaOpcional nota={nota} set={setNota} />
    {a.erro}<button class="botao cheio" disabled={a.ocupado}>Enviar</button></form></Janela>;
}
/** Texto, fotografias e voz que explicam o que se quer. */
export function CampoInstrucoes({ texto, setTexto, fotos, setFotos, som, setSom }: { texto: string; setTexto: (x: string) => void; fotos: Foto[]; setFotos: (f: Foto[]) => void; som: Foto | null; setSom: (s: Foto | null) => void }) {
  return <><label>Instruções, uma por linha<textarea value={texto} onInput={e => setTexto(e.currentTarget.value)} maxLength={1000} placeholder={'Cor: branco\nDuas demãos'} /></label><div class="campo"><strong>Fotografia de como deve ficar</strong><EscolherFotos fotos={fotos} set={setFotos} /></div><EscolherSom som={som} set={setSom} nome="Explicar por voz" /></>;
}
function Instrucoes({ trabalhoId, x, fechar }: { trabalhoId: string; x: TarefaT; fechar: () => void }) {
  const [texto, setTexto] = useState(x.instrucoes), [manter, setManter] = useState(x.referencias), [antiga, setAntiga] = useState(!!x.audio), [fotos, setFotos] = useState<Foto[]>([]), [som, setSom] = useState<Foto | null>(null), a = useAccao();
  return <Janela titulo="Instruções" fechar={fechar}><form onSubmit={e => { e.preventDefault(); a.fazer(() => agir('tarefa.instrucoes', { trabalhoId, tarefaId: x.id, instrucoes: texto, manter, manterAudio: antiga }, som ? [...fotos, som] : fotos), fechar); }}>
    {(manter.length > 0 || antiga) && <div class="fotos">{manter.map(i => <span class="mini" key={i}><img src={urlFoto(i)} alt="Fotografia de referência" /><button type="button" class="tira" aria-label="Retirar fotografia" onClick={() => setManter(manter.filter(y => y !== i))}><X size={15} /></button></span>)}
      {antiga && !som && <span class="linha"><Som id={x.audio!} nome="Voz actual" /><button type="button" class="so-icone" aria-label="Retirar voz" onClick={() => setAntiga(false)}><X size={16} /></button></span>}</div>}
    <CampoInstrucoes {...{ texto, setTexto, fotos, setFotos, som, setSom }} />{a.erro}<button class="botao cheio" disabled={a.ocupado}>Guardar</button></form></Janela>;
}
/** Prioridade e etiquetas de uma tarefa. O estado tem um selo próprio. */
export function Sinais({ x }: { x: TarefaT }) {
  const v = useVista(), l = x.etiquetas.map(i => v.s.etiquetas[i]).filter(Boolean);
  return <><Prio x={x} />{l.map(e => <span key={e.id} class={`etq ${e.tom}`}><i />{e.nome}</span>)}</>;
}
type Accao = { t: Trabalho; x: TarefaT; fechar: () => void };
const activas = (s: EstadoGeral) => Object.values(s.pessoas).filter(p => p.activa);
/** Dar uma tarefa por pronta. */
export function Entregar({ t, x, fechar }: Accao) {
  const v = useVista(), [fotos, setFotos] = useState<Foto[]>([]), [nota, setNota] = useState(''), [quem, setQuem] = useState(''), a = useAccao(), porOutro = gere(v.eu!, t) && x.resp !== v.eu!.id;
  const falta = pontos(x).filter(l => l.marca === null).length, falha = pontos(x).some(l => l.marca === 'falha'), pede = x.foto && !x.temFoto;
  return <Janela titulo="Está pronto" fechar={fechar}><form onSubmit={e => { e.preventDefault(); const ex = porOutro ? quem || x.resp : null; a.fazer(() => agir('tarefa.estado', { trabalhoId: t.id, tarefaId: x.id, de: x.estado, para: 'pronta', nota, ...(ex ? { executante: ex } : {}) }, fotos), fechar); }}>
    {falta > 0 && <p class="erro">Falta responder a {falta === 1 ? 'um ponto' : `${falta} pontos`} da lista. <button type="button" class="ligacao" onClick={fechar}>Ir para a lista</button></p>}
    {falha && <p class="erro">Há um ponto com falha. Corrija-o ou comunique um problema.</p>}
    {pede && <EscolherFotos fotos={fotos} set={setFotos} obrigatoria />}
    {porOutro && <label>Quem fez<select value={quem || (x.resp ?? '')} onChange={e => setQuem(e.currentTarget.value)} required><option value="">Escolher</option>{activas(v.s).map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>}
    {pede ? <NotaOpcional nota={nota} set={setNota} /> : <Expandir titulo="Juntar fotografia ou nota"><EscolherFotos fotos={fotos} set={setFotos} /><label>Nota<textarea value={nota} onInput={e => setNota(e.currentTarget.value)} maxLength={2000} /></label></Expandir>}
    {a.erro}<button class="botao cheio" disabled={a.ocupado || falta > 0 || falha || (pede && !fotos.length)}>Entregar</button></form></Janela>;
}
export function Devolver({ t, x, fechar }: Accao) {
  const [fotos, setFotos] = useState<Foto[]>([]), [nota, setNota] = useState(''), [som, setSom] = useState<Foto | null>(null), a = useAccao();
  return <Janela titulo="Devolver para corrigir" fechar={fechar}><form onSubmit={e => { e.preventDefault(); a.fazer(() => agir('tarefa.estado', { trabalhoId: t.id, tarefaId: x.id, de: x.estado, para: 'curso', nota }, som ? [...fotos, som] : fotos), fechar); }}>
    <label>O que falta corrigir?<textarea value={nota} onInput={e => setNota(e.currentTarget.value)} required={!som} maxLength={2000} /></label><EscolherSom som={som} set={setSom} nome="Explicar por voz" /><EscolherFotos fotos={fotos} set={setFotos} />{a.erro}<button class="botao cheio" disabled={a.ocupado}>Devolver</button></form></Janela>;
}
export function FotoOuNota({ t, x, fechar }: Accao) {
  const [fotos, setFotos] = useState<Foto[]>([]), [nota, setNota] = useState(''), [som, setSom] = useState<Foto | null>(null), a = useAccao();
  return <Janela titulo="Foto ou voz" fechar={fechar}><form onSubmit={e => { e.preventDefault(); a.fazer(() => agir('tarefa.nota', { trabalhoId: t.id, tarefaId: x.id, nota }, som ? [...fotos, som] : fotos), fechar); }}>
    <EscolherFotos fotos={fotos} set={setFotos} /><EscolherSom som={som} set={setSom} /><NotaOpcional nota={nota} set={setNota} />{a.erro}<button class="botao cheio" disabled={a.ocupado || (!nota.trim() && !fotos.length && !som)}>Enviar</button></form></Janela>;
}
/** Pessoa, prazo e prioridade. Cada mudança fica logo guardada. */
export function Planear({ t, x }: { t: Trabalho; x: TarefaT }) {
  const v = useVista(), a = useAccao(), muda = (campos: object) => a.fazer(() => agir('tarefa.editada', { trabalhoId: t.id, tarefaId: x.id, campos })), n = x.resp && x.estado === 'fazer' ? emCurso(v.s, x.resp) : 0;
  return <div class="planear"><div class="campos">
    <label>Responsável<select value={x.resp ?? ''} onChange={e => muda({ resp: e.currentTarget.value || null })}><option value="">Sem responsável</option>{activas(v.s).map(p => <option key={p.id} value={p.id}>{p.nome}{p.cargo && ` (${p.cargo})`}</option>)}</select>{x.resp && n >= limiteDe(v.s, x.resp) && <small>Já tem {n} em curso.</small>}</label>
    <label>Prazo<input type="date" value={x.prazo} onChange={e => { if (e.currentTarget.value) muda({ prazo: e.currentTarget.value }); }} /></label></div>
    <label class="caixa"><input type="checkbox" checked={x.prioridade !== 'normal'} onChange={e => muda({ prioridade: e.currentTarget.checked ? 'alta' : 'normal' })} />Prioritária</label>
    {Object.keys(v.s.etiquetas).length > 0 && <Expandir titulo="Etiquetas" n={x.etiquetas.length || undefined}><div class="opcoes finas">{Object.values(v.s.etiquetas).map(e => <label key={e.id}><input type="checkbox" checked={x.etiquetas.includes(e.id)} onChange={ev => muda({ etiquetas: ev.currentTarget.checked ? [...x.etiquetas, e.id] : x.etiquetas.filter(i => i !== e.id) })} /><span>{e.nome}</span></label>)}</div></Expandir>}{a.erro}</div>;
}
/** Pontos a conferir: ver, responder, juntar e retirar. */
export function Pontos({ t, x, responde }: { t: Trabalho; x: TarefaT; responde: boolean }) {
  const v = useVista(), l = pontos(x), base = { trabalhoId: t.id, tarefaId: x.id }, [novo, setNovo] = useState(''), a = useAccao(), feitos = l.filter(p => p.marca && p.marca !== 'falha').length;
  const muda = pode('tarefa.lista', { ...base, juntar: ['x'] }), modelos = muda ? Object.values(v.s.modelos).flatMap(m => m.etapas.flatMap(e => e.tarefas.filter(y => y.lista?.length).map(y => ({ nome: `${m.nome}: ${y.nome}`, lista: y.lista! })))) : [];
  if (!l.length && !muda) return null;
  const marcar = (i: number, m: Marca) => a.fazer(() => agir('tarefa.marca', { ...base, item: i, marca: x.lista[i].marca === m ? null : m })), juntar = (juntar: string[]) => a.fazer(() => agir('tarefa.lista', { ...base, juntar }), () => setNovo(''));
  const editor = muda && <div class="junta-ponto"><form class="linha" onSubmit={e => { e.preventDefault(); juntar([novo]); }}><input value={novo} onInput={e => setNovo(e.currentTarget.value)} placeholder="Ponto novo" aria-label="Ponto novo" maxLength={200} required /><button class="botao claro" disabled={a.ocupado}><Plus size={16} />Juntar</button></form>
    {modelos.length > 0 && <label>Usar a lista de um modelo<select value="" onChange={e => { const k = e.currentTarget.value; e.currentTarget.value = ''; if (!k) return; const novos = modelos[Number(k)].lista.filter(y => !l.some(p => p.texto === y)); if (novos.length) juntar(novos); }}><option value="">Escolher</option>{modelos.map((m, i) => <option key={i} value={i}>{m.nome}</option>)}</select></label>}</div>;
  if (!l.length) return <Expandir titulo="Juntar pontos a conferir">{editor}{a.erro}</Expandir>;
  return <section class="cartao"><div class="cabeca"><h2>Pontos a conferir</h2><span class="n">{feitos} de {l.length}</span></div><Barra pct={Math.round(feitos / l.length * 100)} nome={`${feitos} de ${l.length} pontos conferidos`} />
    <ul class="conferir">{l.map(p => <li key={p.i}><span>{p.texto}{p.marca && p.por && <small>{nomeDe(p.por)}, {quando(p.hora!)}</small>}</span><div role="group" aria-label={p.texto}>
      {([['feito', 'Feito'], ['falha', 'Falha'], ['na', 'Não se aplica']] as [Marca, string][]).map(([m, n]) => <button key={n} class={`marca ${m}`} aria-pressed={p.marca === m} disabled={!responde} onClick={() => marcar(p.i, m)}>{n}</button>)}
      {muda && <button class="so-icone tirar-x" aria-label={`Retirar ${p.texto}`} title="Retirar" onClick={() => a.fazer(() => agir('tarefa.lista', { ...base, retirar: p.i }))}><X size={16} /></button>}</div></li>)}</ul>
    {a.erro}{muda && <Expandir titulo="Juntar pontos">{editor}</Expandir>}</section>;
}
export function Tarefa({ trabalhoId, tarefaId }: { trabalhoId: string; tarefaId: string }) {
  const v = useVista(), eu = v.eu!, t = v.s.trabalhos[trabalhoId], alvo = acharTarefa(t, tarefaId);
  const [janela, setJanela] = useState(''), a = useAccao();
  if (!alvo) return <Vazio>Esta tarefa já não existe. <a href="#/inicio">Voltar ao início</a></Vazio>;
  const { etapa, tarefa: x } = alvo, g = gere(eu, t), meu = x.resp === eu.id;
  const trava = travadaPor(t, etapa.id), base = { trabalhoId, tarefaId }, activo = t.estado === 'activo';
  const fechar = () => setJanela('');
  const estado = (para: string) => a.fazer(() => agir('tarefa.estado', { ...base, de: x.estado, para }), fechar);
  const problemas = Object.values(v.s.problemas).filter(p => p.tarefaId === x.id && !p.retirado);
  const podeRegistar = activo && (meu || g) && !trava;
  const recados = g ? porOuvir(v.s).filter(r => r.tarefaId === x.id) : [];
  return <div class="pagina-tarefa">
    <a class="voltar" href={`#/trabalho/${t.id}`}><ArrowLeft size={16} />{t.nome}</a>
    <h1>{x.nome}</h1>
    <p class="local"><MapPin size={15} />{[t.cliente, t.local].filter(Boolean).join(', ')}</p>
    <p class="linha-selos"><Estado e={x.estado} /><Sinais x={x} /><span>Até {curta(x.prazo)}</span>{!meu && <span>{nomeDe(x.resp)}</span>}</p>
    {x.devolvida && <div class="aviso"><strong>Para corrigir</strong><p>{x.devolvida}</p></div>}
    {activo && trava && x.estado !== 'verificada' && <div class="aviso neutro"><strong>Ainda não pode começar</strong><p>Falta verificar a etapa "{trava.nome}".</p></div>}
    {!activo && <div class="aviso neutro"><strong>Trabalho {t.estado === 'suspenso' ? 'suspenso' : 'concluído'}</strong>{t.motivo && <p>{t.motivo}</p>}</div>}
    {!janela && a.erro}
    {(x.instrucoes || x.referencias.length > 0 || x.audio) && <section class="cartao"><h2>Instruções</h2>{x.instrucoes && <p class="texto-linhas">{x.instrucoes}</p>}{x.audio && <Som id={x.audio} nome="Ouvir instruções" />}<Fotos ids={x.referencias} /></section>}
    {recados.length > 0 && <Recados lista={recados} />}
    {podeRegistar && (x.estado === 'fazer' || x.estado === 'curso') && <div class="accoes">
      {x.estado === 'fazer' ? <button class="botao grande" onClick={() => estado('curso')} disabled={a.ocupado}><Play size={19} />Começar</button>
        : <button class="botao grande" onClick={() => setJanela('pronta')}><Check size={21} />Está pronto</button>}
      <div class="linha"><button class="botao claro cheio" onClick={() => setJanela('nota')}><Camera size={18} />Foto ou voz</button><button class="botao claro cheio" onClick={() => setJanela('problema')}><AlertTriangle size={18} />Problema</button></div>
    </div>}
    {g && activo && x.estado === 'pronta' && <div class="accoes">{x.feitaPor === eu.id ? <div class="aviso neutro"><strong>Falta outra pessoa verificar</strong></div>
      : <div class="linha"><button class="botao cheio" onClick={() => estado('verificada')} disabled={a.ocupado}><Check size={18} />Está bem feito</button><button class="botao claro cheio" onClick={() => setJanela('devolver')}>Devolver</button></div>}</div>}
    {meu && activo && x.estado === 'pronta' && x.feitaPor === eu.id && <button class="ligacao" onClick={() => estado('curso')}>Ainda não está pronto</button>}

    {problemas.filter(p => p.estado !== 'fechado').map(p => <CartaoProblema key={p.id} p={p} podeGerir={g || meu} />)}
    {pontos(x).length > 0 && <Pontos t={t} x={x} responde={podeRegistar && ['fazer', 'curso'].includes(x.estado)} />}
    {g && activo && x.estado !== 'verificada' && <Expandir titulo="Editar tarefa" aberto={!x.resp}><Planear t={t} x={x} />{!pontos(x).length && <Pontos t={t} x={x} responde={false} />}
      <div class="linha"><button class="botao claro" onClick={() => setJanela('instrucoes')}>Instruções</button>      {pode('tarefa.removida', { ...base, nota: 'motivo' }) && <Remover oque={`"${x.nome}"`} verbo="Remover" motivo={etapa.trava} accao={n => agir('tarefa.removida', { ...base, nota: n })} depois={() => { location.hash = `#/trabalho/${t.id}`; }} />}</div></Expandir>}
    <Expandir titulo="Histórico"><Cronologia trabalhoId={t.id} tarefaId={x.id} /></Expandir>

    {janela === 'pronta' && <Entregar t={t} x={x} fechar={fechar} />}
    {janela === 'nota' && <FotoOuNota t={t} x={x} fechar={fechar} />}
    {janela === 'devolver' && <Devolver t={t} x={x} fechar={fechar} />}
    {janela === 'instrucoes' && <Instrucoes trabalhoId={t.id} x={x} fechar={fechar} />}
    {janela === 'problema' && <NovoProblema trabalhoId={t.id} tarefaId={x.id} fechar={fechar} />}
  </div>;
}
