import { useState } from 'preact/hooks';
import { AlertTriangle, ArrowLeft, ChevronRight, FileText, Lock, Plus, UserPlus } from 'lucide-preact';
import { progresso, situacoes, SITUACOES, tarefas, type Situacao } from '../../partilhado/calculos.ts';
import { curta, hoje } from '../../partilhado/datas.ts';
import { chefia, etapaFeita, gere, travadaPor } from '../../partilhado/estado.ts';
import { procurar } from '../../partilhado/quadro.ts';
import { AREAS, type Area, type Etapa, type Trabalho } from '../../partilhado/tipos.ts';
import { agir, pode, useVista, uuid, type Foto } from '../dados.ts';
import { Barra, Estado, Expandir, Historico, Janela, nomeDe, Prio, Remover, Selo, useAccao, Vazio } from '../ui.tsx';
import { Atribuir } from './Atribuir.tsx';
import { Diario } from './Diario.tsx';
import { MateriaisTrabalho } from './Materiais.tsx';
import { Cliente, Documentos } from './Documentos.tsx';
import { Evolucao } from './Evolucao.tsx';
import { LinhaTrabalho, razao } from './Painel.tsx';
import { LinhaTarefa, Vistas } from './Quadro.tsx';
import { CampoInstrucoes, CartaoProblema, NovoProblema } from './Tarefa.tsx';

export function Trabalhos({ q }: { q: URLSearchParams }) {
  const v = useVista(), h = hoje(), inicial = v.eu!.papel === 'coordenador' ? 'meus' : 'activos', ver = q.get('ver') ?? inicial, area = (q.get('area') ?? '') as Area | '', [busca, setBusca] = useState(''), a = useAccao();
  const ir = (n: string, ar: string) => { location.hash = `#/trabalhos?ver=${n}${ar ? `&area=${ar}` : ''}`; };
  const passa = (t: Trabalho) => ver === 'todos' || (ver === 'activos' ? t.estado === 'activo' : ver === 'verificar' ? t.estado === 'activo' && tarefas(t).some(x => x.estado === 'pronta') : ver === 'meus' ? t.coord === v.eu!.id && t.estado !== 'concluido' : situacoes(v.s, t, h).includes(ver as Situacao));
  const limpo = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), acha = (t: Trabalho) => (!area || t.area === area) && limpo([t.nome, t.cliente, t.local, t.refPrimavera, t.refSite].join(' ')).includes(limpo(busca));
  // Sem filtro escolhido, a pesquisa vê tudo o que a pessoa pode ver.
  const livre = limpo(busca).trim().length > 1 && !q.get('ver'), achadas = ver === 'removidos' ? [] : procurar(v.s, v.eu!.id, busca, h).filter(i => !area || i.t.area === area);
  const l = Object.values(v.s.trabalhos).filter(t => acha(t) && (livre || passa(t))).sort((x, y) => x.entrega < y.entrega ? -1 : 1), fora = Object.values(v.s.removidos).filter(x => acha(x.trabalho) && pode('trabalho.reposto', { trabalhoId: x.trabalho.id }));
  const opc: [string, string][] = [['activos', 'Activos'], ['meus', 'Os meus'], ['verificar', 'Por verificar'], ...(['bloqueado', 'atrasado', 'parado', 'risco', 'suspenso', 'concluido'] as Situacao[]).map(x => [x, SITUACOES[x]] as [string, string]), ['todos', 'Todos'], ['removidos', 'Removidos']];
  const filtro = [ver !== inicial && opc.find(o => o[0] === ver)?.[1], area && AREAS[area]].filter(Boolean).join(', ');
  return <><div class="cabeca"><h1>Trabalhos</h1><a class="botao" href="#/novo"><Plus size={16} />Novo</a></div>
    <Vistas em="trabalhos" />
    <label><span class="oculto">Procurar</span><input type="search" placeholder="Procurar" value={busca} onInput={e => setBusca(e.currentTarget.value)} /></label>
    <div class="filtro-linha"><Expandir titulo={filtro ? `Filtro: ${filtro}` : 'Filtrar'}><div class="grelha"><label>Situação<select value={ver} onChange={e => ir(e.currentTarget.value, area)}>{opc.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <label>Área<select value={area} onChange={e => ir(ver, e.currentTarget.value)}><option value="">Todas</option>{Object.entries(AREAS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label></div></Expandir>{filtro && <a class="ligacao" href="#/trabalhos">Limpar</a>}</div>
    {a.erro}
    {ver === 'removidos' ? fora.length ? <ul class="simples">{fora.map(x => <li key={x.trabalho.id} class="com-x"><div><strong>{x.trabalho.nome}</strong><span>{x.trabalho.cliente} · removido por {nomeDe(x.por)}</span></div><button class="botao claro" onClick={() => a.fazer(() => agir('trabalho.reposto', { trabalhoId: x.trabalho.id }))}>Repor</button></li>)}</ul> : <Vazio>Não há trabalhos removidos.</Vazio>
      : l.length ? <ul class="trabalhos">{l.map(t => <LinhaTrabalho key={t.id} t={t} s={v.s} />)}</ul> : !achadas.length && <Vazio>Nada encontrado.</Vazio>}
    {achadas.length > 0 && <section><h2>Tarefas</h2><ul class="simples">{achadas.slice(0, 20).map(i => <LinhaTarefa key={i.x.id} i={i} />)}</ul>{achadas.length > 20 && <p class="dica">Mostra 20 de {achadas.length}. Escreva mais para afinar.</p>}</section>}</>;
}

function EtapaBloco({ t, e, g }: { t: Trabalho; e: Etapa; g: boolean }) {
  const feita = etapaFeita(e), trava = travadaPor(t, e.id), actual = !feita && t.etapas.find(x => !etapaFeita(x)) === e;
  const [aberta, setAberta] = useState(actual), [janela, setJanela] = useState(''), [nota, setNota] = useState(''), [fim, setFim] = useState(e.fim), [empurrar, setEmpurrar] = useState(true), [nome, setNome] = useState(''), [resp, setResp] = useState(''), [pedeFoto, setPedeFoto] = useState(true), [lista, setLista] = useState<string[]>([]), [texto, setTexto] = useState(''), [fotos, setFotos] = useState<Foto[]>([]), [som, setSom] = useState<Foto | null>(null), a = useAccao(), v = useVista();
  const base = { trabalhoId: t.id, etapaId: e.id }, fechar = () => { setJanela(''); setNota(''); setNome(''); setResp(''); setTexto(''); setFotos([]); setSom(null); setLista([]); setPedeFoto(true); };
  const doModelo = Object.values(v.s.modelos).filter(m => m.activo && m.area === t.area).flatMap(m => m.etapas.flatMap(x => x.tarefas.map(y => ({ m: m.nome, y }))));
  const feitas = e.tarefas.filter(x => x.estado === 'verificada').length;
  return <li class={`etapa ${feita ? 'feita' : actual ? 'actual' : ''}`}>
    <button class="abre" aria-expanded={aberta} onClick={() => setAberta(!aberta)}><ChevronRight size={16} /><span><strong>{e.nome}</strong><small>Até {curta(e.fim)}</small></span>
      {e.trava && actual && !e.libertada && <span class="selo cinza"><Lock size={14} /><span class="oculto">Trava as seguintes</span></span>}<span class="n">{feitas} de {e.tarefas.length}</span></button>
    {aberta && <div class="dentro">
      {trava && !feita && <p class="dica">À espera da etapa "{trava.nome}".</p>}
      {e.libertada && <p class="dica">Libertada por {nomeDe(e.libertada.por)}: {e.libertada.motivo}</p>}
      <ul class="simples">{e.tarefas.map(x => <li key={x.id} class={`com-x ${x.estado === 'verificada' ? 'concluida' : ''}`}><a href={`#/tarefa/${t.id}/${x.id}`}><div><strong>{x.nome}</strong><span>{nomeDe(x.resp)}</span></div><Prio x={x} /><Estado e={x.estado} /></a>{g && pode('tarefa.removida', { trabalhoId: t.id, tarefaId: x.id, nota: 'motivo' }) && <Remover icone motivo={e.trava} oque={`"${x.nome}"`} accao={nota => agir('tarefa.removida', { trabalhoId: t.id, tarefaId: x.id, nota })} />}</li>)}</ul>
      {g && t.estado === 'activo' && !feita && <div class="linha pequenos"><button class="ligacao" onClick={() => setJanela('tarefa')}>Juntar tarefa</button><button class="ligacao" onClick={() => { setFim(e.fim); setJanela('prazo'); }}>Mudar data</button>{e.trava && actual && !e.libertada && <button class="ligacao" onClick={() => setJanela('libertar')}>Avançar sem verificar</button>}</div>}
    </div>}
    {janela === 'tarefa' && <Janela titulo={`Nova tarefa em ${e.nome}`} fechar={fechar}><form onSubmit={ev => { ev.preventDefault(); a.fazer(() => agir('tarefa.criada', { ...base, tarefa: { id: uuid(), nome, resp: resp || null, prazo: fim, foto: pedeFoto, lista, instrucoes: texto.trim() } }, som ? [...fotos, som] : fotos), fechar); }}>
      <label>O que é preciso fazer<input value={nome} onInput={x => setNome(x.currentTarget.value)} required maxLength={200} /></label>
      <label>Responsável<select value={resp} onChange={x => setResp(x.currentTarget.value)}><option value="">Sem responsável</option>{Object.values(v.s.pessoas).filter(p => p.activa).map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
      <label>Prazo<input type="date" value={fim} onInput={x => setFim(x.currentTarget.value)} required /></label>
      {lista.length > 0 && <p class="dica">Com {lista.length === 1 ? 'um ponto' : `${lista.length} pontos`} a conferir: {lista.join(', ')}.</p>}
      <Expandir titulo="Mais opções"><label>Copiar de um modelo<select onChange={x => { const y = doModelo[Number(x.currentTarget.value)]?.y; if (!x.currentTarget.value || !y) return setLista([]); setNome(y.nome); setPedeFoto(!!y.foto); setLista(y.lista ?? []); }}><option value="">Não, escrever à mão</option>{[...new Set(doModelo.map(x => x.m))].map(m => <optgroup key={m} label={m}>{doModelo.map((x, i) => x.m === m && <option key={i} value={i}>{x.y.nome}</option>)}</optgroup>)}</select></label><label class="caixa"><input type="checkbox" checked={pedeFoto} onChange={x => setPedeFoto(x.currentTarget.checked)} />Pedir fotografia no fim</label><CampoInstrucoes {...{ texto, setTexto, fotos, setFotos, som, setSom }} /></Expandir>{a.erro}<button class="botao cheio">Juntar</button></form></Janela>}
    {janela === 'prazo' && <Janela titulo={`Mudar data de ${e.nome}`} fechar={fechar}><form onSubmit={ev => { ev.preventDefault(); a.fazer(() => agir('etapa.prazo', { ...base, fim, empurrar, nota }), fechar); }}>
      <label>Novo fim<input type="date" value={fim} min={e.inicio} onInput={x => setFim(x.currentTarget.value)} required /></label>
      <label class="caixa"><input type="checkbox" checked={empurrar} onChange={x => setEmpurrar(x.currentTarget.checked)} />Mudar também as etapas seguintes</label>
      <label>Motivo<textarea value={nota} onInput={x => setNota(x.currentTarget.value)} required /></label>{a.erro}<button class="botao cheio">Mudar data</button></form></Janela>}
    {janela === 'libertar' && <Janela titulo="Avançar sem verificar" fechar={fechar}><form onSubmit={ev => { ev.preventDefault(); a.fazer(() => agir('etapa.libertada', { ...base, nota }), fechar); }}>
      <p>As etapas seguintes ficam abertas mesmo sem "{e.nome}" verificada. O motivo fica no histórico.</p><label>Motivo<textarea value={nota} onInput={x => setNota(x.currentTarget.value)} required /></label>{a.erro}<button class="botao cheio">Avançar</button></form></Janela>}
  </li>;
}
export function TrabalhoPagina({ id }: { id: string }) {
  const v = useVista(), t = v.s.trabalhos[id], [janela, setJanela] = useState(''), [nota, setNota] = useState(''), [c, setC] = useState<Record<string, string>>({}), a = useAccao();
  if (!t) return <Vazio>{v.s.removidos[id] ? 'Este trabalho foi removido.' : 'Este trabalho não existe.'}</Vazio>;
  const g = gere(v.eu!, t), sit = situacoes(v.s, t, hoje()), p = progresso(t), primeira = t.etapas.find(e => !etapaFeita(e)), agora = t.etapas.filter(e => !etapaFeita(e) && (e === primeira || e.tarefas.some(x => x.estado !== 'fazer'))), depois = t.etapas.filter(e => !etapaFeita(e) && !agora.includes(e)), porDecidir = t.docs.some(d => d.estado === 'pendente'), probs = Object.values(v.s.problemas).filter(x => x.trabalhoId === id && !x.retirado), abertos = probs.filter(x => x.estado !== 'fechado'), feitas = t.etapas.filter(etapaFeita);
  const fechar = () => { setJanela(''); setNota(''); };
  const editar = () => { setC({ nome: t.nome, cliente: t.cliente, local: t.local, coord: t.coord, refPrimavera: t.refPrimavera, refSite: t.refSite }); setJanela('editar'); };
  const campo = (k: string, n: string, req = false) => <label>{n}<input value={c[k]} onInput={e => setC({ ...c, [k]: e.currentTarget.value })} required={req} maxLength={120} /></label>;
  const bloco = (e: Etapa) => <EtapaBloco key={e.id} t={t} e={e} g={g} />;
  return <><a class="voltar" href="#/trabalhos"><ArrowLeft size={16} />Trabalhos</a>
    <div class="cabeca"><div><h1>{t.nome}</h1><p class="sub">{t.cliente}{t.local && ` · ${t.local}`}</p></div>
      {g && t.estado === 'activo' && p.feitas === p.total && <button class="botao" onClick={() => a.fazer(() => agir('trabalho.concluido', { trabalhoId: id }))}>Concluir trabalho</button>}
      {g && t.estado === 'suspenso' && <button class="botao" onClick={() => a.fazer(() => agir('trabalho.retomado', { trabalhoId: id }))}>Retomar</button>}</div>
    <div class="resumo"><div><span class="selos"><Selo s={sit[0]} /></span>{sit[0] !== 'dia' && sit[0] !== 'concluido' && <p>{razao(v.s, t, sit[0])}</p>}</div>
      <div><Barra pct={p.pct} nome={`${p.pct}%`} /><p>{p.feitas} de {p.total} · Entrega {curta(t.entrega)}</p></div></div>
    {!janela && a.erro}
    {abertos.length > 0 && <section><h2>Problemas</h2>{abertos.map(x => <CartaoProblema key={x.id} p={x} podeGerir={g} />)}</section>}
    <section><div class="cabeca"><h2>Etapas</h2>{g && t.estado === 'activo' && feitas.length < t.etapas.length && <button class="botao claro" onClick={() => setJanela('atribuir')}><UserPlus size={16} />Atribuir</button>}</div>{feitas.length > 0 && <Expandir titulo="Etapas feitas" n={feitas.length}><ol class="etapas">{feitas.map(bloco)}</ol></Expandir>}
      {agora.length > 0 && <ol class="etapas">{agora.map(bloco)}</ol>}{depois.length > 0 && <Expandir titulo="A seguir" n={depois.length}><ol class="etapas">{depois.map(bloco)}</ol></Expandir>}</section>
    <div class="expandidos">
      <Expandir titulo="Documentos" n={t.docs.length || undefined} aberto={porDecidir}><Documentos t={t} nu /></Expandir>
      <Expandir titulo="Cliente"><Cliente t={t} nu /></Expandir>
      <MateriaisTrabalho t={t} />
      <Expandir titulo="Registos"><Expandir titulo="Diário da obra"><Diario t={t} /></Expandir><Expandir titulo="Fotografias"><Evolucao t={t} /></Expandir><Expandir titulo="Histórico"><Historico lista={v.s.registos.filter(r => r.trabalhoId === id)} /></Expandir></Expandir>
      {abertos.length < probs.length && <Expandir titulo="Problemas fechados" n={probs.length - abertos.length}>{probs.filter(x => x.estado === 'fechado').map(x => <CartaoProblema key={x.id} p={x} podeGerir={g} />)}</Expandir>}
      <Expandir titulo="Mais opções"><Expandir titulo="Dados do trabalho"><dl><dt>Coordena</dt><dd>{nomeDe(t.coord)}</dd><dt>Tipo</dt><dd>{t.modelo}</dd>{t.refPrimavera && <><dt>Primavera</dt><dd>{t.refPrimavera}</dd></>}{t.refSite && <><dt>Pedido do site</dt><dd>{t.refSite}</dd></>}</dl>{g && <button class="botao claro inicio" onClick={editar}>Alterar</button>}</Expandir><div class="linha"><a class="botao claro" href={`#/relatorio/${id}`}><FileText size={16} />Relatório</a>
        {g && <><button class="botao claro" onClick={() => setJanela('problema')}><AlertTriangle size={16} />{t.estado === 'concluido' ? 'Pedido de assistência' : 'Comunicar problema'}</button>
          {t.estado === 'activo' && <button class="botao claro" onClick={() => setJanela('suspender')}>Suspender</button>}
          <Remover oque={`"${t.nome}"`} aviso="Sai das listas de toda a gente. Pode repor em Trabalhos, no filtro Removidos." accao={() => agir('trabalho.removido', { trabalhoId: id })} depois={() => { location.hash = '#/trabalhos'; }} /></>}</div></Expandir></div>
    {janela === 'atribuir' && <Atribuir trabalhoId={id} fechar={fechar} />}
    {janela === 'problema' && <NovoProblema trabalhoId={id} fechar={fechar} />}
    {janela === 'suspender' && <Janela titulo="Suspender trabalho" fechar={fechar}><form onSubmit={e => { e.preventDefault(); a.fazer(() => agir('trabalho.suspenso', { trabalhoId: id, nota }), fechar); }}><label>Porque fica suspenso?<textarea value={nota} onInput={e => setNota(e.currentTarget.value)} required /></label>{a.erro}<button class="botao cheio">Suspender</button></form></Janela>}
    {janela === 'editar' && <Janela titulo="Alterar trabalho" fechar={fechar}><form onSubmit={e => { e.preventDefault(); const campos = Object.fromEntries(Object.entries(c).filter(([k, x]) => x !== (t as any)[k])); if (!Object.keys(campos).length) return fechar(); a.fazer(() => agir('trabalho.editado', { trabalhoId: id, campos }), fechar); }}>
      {campo('nome', 'Nome do trabalho', true)}{campo('cliente', 'Cliente', true)}{campo('local', 'Local')}
      <label>Quem coordena<select value={c.coord} onChange={e => setC({ ...c, coord: e.currentTarget.value })}>{Object.values(v.s.pessoas).filter(x => x.activa && chefia(x)).map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
      {campo('refPrimavera', 'Número no Primavera')}{campo('refSite', 'Referência do pedido no site')}{a.erro}<button class="botao cheio">Guardar</button></form></Janela>}</>;
}
