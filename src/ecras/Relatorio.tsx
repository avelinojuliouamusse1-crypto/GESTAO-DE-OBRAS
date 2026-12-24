import { useState } from 'preact/hooks';
import { MessageCircle, Printer } from 'lucide-preact';
import { etapaActual, porResolver, progresso, situacoes, SITUACOES } from '../../partilhado/calculos.ts';
import { curta, hoje, longa, paraDia, somar } from '../../partilhado/datas.ts';
import { diarioDe, diasDe, textoDiario } from '../../partilhado/diario.ts';
import { etapaFeita } from '../../partilhado/estado.ts';
import { AREAS, ESTADOS_PROBLEMA, type Area } from '../../partilhado/tipos.ts';
import { useVista } from '../dados.ts';
import { Expandir, Fotos, nomeDe, partilhar, Vazio } from '../ui.tsx';
import { DiaObra } from './Diario.tsx';
import { Equipa, razao } from './Painel.tsx';

const Botoes = ({ texto }: { texto: string }) => <div class="linha nao-imprime"><button class="botao claro" onClick={() => print()}><Printer size={16} />Imprimir ou PDF</button><button class="botao claro" onClick={() => partilhar(texto)}><MessageCircle size={16} />Enviar por WhatsApp</button></div>;

export function Relatorio({ id }: { id?: string }) {
  const v = useVista(), h = hoje(), [dias, setDias] = useState(7), [so, setSo] = useState(''), de = somar(h, -dias + 1), dentro = (iso: string) => paraDia(new Date(iso)) >= de;
  if (id) {
    const t = v.s.trabalhos[id]; if (!t) return <Vazio>Este trabalho não existe.</Vazio>;
    const p = progresso(t), sit = situacoes(v.s, t, h)[0], prob = Object.values(v.s.problemas).filter(x => x.trabalhoId === id && !x.retirado), fotos = v.s.registos.filter(r => r.trabalhoId === id).flatMap(r => r.fotos).slice(-8).reverse();
    const texto = `*${t.nome}* (${t.cliente})\nSituação: ${SITUACOES[sit]}\n${razao(v.s, t, sit)}\n${p.feitas} de ${p.total} tarefas verificadas\nEtapa actual: ${etapaActual(t).nome}\nEntrega prevista: ${longa(t.entrega)}`;
    const comRegisto = diasDe(v.s, id), umDia = comRegisto.includes(so) ? diarioDe(v.s, t, so) : null;
    const escolha = comRegisto.length > 0 && <label class="periodo nao-imprime">Mostrar<select value={umDia ? so : ''} onChange={e => setSo(e.currentTarget.value)}><option value="">Trabalho todo</option>{comRegisto.map(x => <option key={x} value={x}>{x === h ? 'Hoje' : `${curta(x)} ${x.slice(0, 4)}`}</option>)}</select></label>;
    if (umDia) return <article class="relatorio"><p class="migalhas nao-imprime"><a href={`#/trabalho/${id}`}>{t.nome}</a></p><div class="cabeca"><div><h1>{t.nome}</h1><p class="sub">Dia {longa(so)}</p></div><Botoes texto={textoDiario(v.s, t, umDia)} /></div>{escolha}<DiaObra d={umDia} trabalhoId={id} /></article>;
    return <article class="relatorio"><p class="migalhas nao-imprime"><a href={`#/trabalho/${id}`}>{t.nome}</a></p><div class="cabeca"><div><h1>{t.nome}</h1><p class="sub">{t.cliente}{t.local && ` · ${t.local}`} · {longa(h)}</p></div><Botoes texto={texto} /></div>{escolha}
      <p class="destaque">{SITUACOES[sit]}. {razao(v.s, t, sit)}. {p.feitas} de {p.total} tarefas verificadas. Entrega prevista a {longa(t.entrega)}.</p>
      <h2>Etapas</h2><div class="rola"><table><thead><tr><th>Etapa</th><th>Datas</th><th>Responsável</th><th>Estado</th></tr></thead><tbody>{t.etapas.map(e => <tr key={e.id}><td>{e.nome}</td><td>{curta(e.inicio)} a {curta(e.fim)}</td><td>{[...new Set(e.tarefas.map(x => nomeDe(x.resp)))].join(', ')}</td><td>{etapaFeita(e) ? 'Verificada' : e.tarefas.some(x => x.estado !== 'fazer') ? 'Em curso' : 'Por fazer'}</td></tr>)}</tbody></table></div>
      {prob.length > 0 && <><h2>Problemas</h2><ul>{prob.map(x => <li key={x.id}><strong>{x.tipo}</strong> ({ESTADOS_PROBLEMA[x.estado]}). {x.texto} {x.solucao && `Solução: ${x.solucao}`}</li>)}</ul></>}
      {fotos.length > 0 && <><h2>Fotografias recentes</h2><Fotos ids={fotos} /></>}</article>;
  }
  const ts = Object.values(v.s.trabalhos), activos = ts.filter(t => t.estado === 'activo');
  const mal = activos.map(t => ({ t, sit: situacoes(v.s, t, h)[0] })).filter(x => ['bloqueado', 'atrasado', 'parado'].includes(x.sit));
  const feitas = v.s.registos.filter(r => dentro(r.hora) && r.para === 'verificada' && v.s.trabalhos[r.trabalhoId!]).length, concluidos = ts.filter(t => t.concluidoEm && dentro(t.concluidoEm));
  const novos = Object.values(v.s.problemas).filter(p => !p.retirado && dentro(p.hora)), abertos = Object.values(v.s.problemas).filter(p => porResolver(p.estado));
  const texto = `*MQS, resumo de ${curta(de)} a ${curta(h)}*\n${activos.length} trabalhos activos, ${concluidos.length} concluídos\n${feitas} tarefas verificadas\n${abertos.length} problemas por resolver\n${mal.length ? '\nPrecisam de atenção:\n' + mal.map(x => `- ${x.t.nome}: ${SITUACOES[x.sit]}. ${razao(v.s, x.t, x.sit)}`).join('\n') : '\nTudo em dia.'}`;
  return <article class="relatorio"><div class="cabeca"><div><h1>Relatório</h1><p class="sub">{longa(de)} a {longa(h)}</p></div><Botoes texto={texto} /></div>
    <label class="periodo nao-imprime">Período<select value={dias} onChange={e => setDias(Number(e.currentTarget.value))}><option value={1}>Hoje</option><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option></select></label>
    <p class="destaque">{activos.length} trabalhos activos e {concluidos.length} concluídos no período. {feitas} tarefas verificadas. {novos.length === 1 ? '1 problema novo' : `${novos.length} problemas novos`}, {abertos.length} por resolver.</p>
    <h2>Precisam de atenção</h2>{mal.length ? <ul>{mal.map(({ t, sit }) => <li key={t.id}><a href={`#/trabalho/${t.id}`}>{t.nome}</a>: {SITUACOES[sit].toLowerCase()}. {razao(v.s, t, sit)}.</li>)}</ul> : <p>Nenhum.</p>}
    {(Object.keys(AREAS) as Area[]).map(a => { const l = activos.filter(t => t.area === a); return l.length ? <section key={a}><h2>{AREAS[a]}</h2><div class="rola"><table><thead><tr><th>Trabalho</th><th>Etapa actual</th><th>Verificadas</th><th>Entrega</th></tr></thead><tbody>{l.map(t => { const p = progresso(t); return <tr key={t.id}><td><a href={`#/relatorio/${t.id}`}>{t.nome}</a></td><td>{etapaActual(t).nome}</td><td>{p.feitas} de {p.total}</td><td>{curta(t.entrega)}</td></tr>; })}</tbody></table></div></section> : null; })}
    <Expandir titulo="Números da equipa, desde o início"><Equipa /></Expandir></article>;
}
