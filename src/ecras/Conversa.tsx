import { useEffect, useRef, useState } from 'preact/hooks';
import { ArrowLeft, Camera, Check, CheckCheck, ChevronRight, Clock, MessageCircle, Mic, Phone, SendHorizontal, X } from 'lucide-preact';
import { certo, conversasDe, mensagensDe, resumo, type Certo } from '../../partilhado/conversa.ts';
import { acharTarefa, membros } from '../../partilhado/estado.ts';
import type { Mensagem } from '../../partilhado/tipos.ts';
import { agir, pode, porLer, prepararFoto, useVista, verConversa, type Foto } from '../dados.ts';
import { Gravar, Som } from '../som.tsx';
import { Avatar, Fotos, nomeDe, quando, useAccao } from '../ui.tsx';

const NOMES: Record<Certo, string> = { espera: 'Por enviar', enviada: 'Enviada', recebida: 'Recebida', vista: 'Vista' };
/** Um certo: enviada. Dois: recebida. Dois verdes: vista. */
export function Certos({ e }: { e: Certo }) { const I = e === 'espera' ? Clock : e === 'enviada' ? Check : CheckCheck; return <span class={`certos ${e}`} role="img" aria-label={NOMES[e]} title={NOMES[e]}><I size={16} /></span>; }

/** Conversa que está no ecrã, para não tocar por mensagens que a pessoa já está a ler. */
export let aVer = '';

function Mensagens({ id, tarefaId }: { id: string; tarefaId?: string }) {
  const v = useVista(), eu = v.eu!.id, t = v.s.trabalhos[id], l = mensagensDe(v.s, id), fim = useRef<HTMLDivElement>(null), [texto, setTexto] = useState(''), [foto, setFoto] = useState<Foto | null>(null), [tocada, setTocada] = useState(''), [n, setN] = useState(40), a = useAccao();
  useEffect(() => { const ver = () => { if (!document.hidden) verConversa(id); }; ver(); document.addEventListener('visibilitychange', ver); return () => document.removeEventListener('visibilitychange', ver); }, [id, l.length, l.at(-1)?.seq]);
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }); }, [l.length, id]);
  useEffect(() => { aVer = id; return () => { aVer = ''; }; }, [id]);
  const base = { trabalhoId: id, ...(tarefaId ? { tarefaId } : {}) }, mandar = (f: Foto[], nota = '') => a.fazer(() => agir('mensagem.enviada', { ...base, nota }, f), () => { setTexto(''); setFoto(null); });
  const estado = (m: Mensagem) => { const x = Object.entries(v.leituras[id] ?? {}).filter(([p]) => p !== eu), viu = x.filter(([, y]) => y[1] >= m.seq!), rec = x.filter(([, y]) => y[1] < m.seq! && y[0] >= m.seq!), nomes = (z: typeof x) => z.map(([p]) => nomeDe(p)).join(', '); return m.pendente ? 'Segue quando houver rede.' : [viu.length && `Vista por ${nomes(viu)}.`, rec.length && `Recebida por ${nomes(rec)}.`].filter(Boolean).join(' ') || 'Enviada.'; };
  const escreve = pode('mensagem.enviada', { ...base, nota: 'x' });
  return <><div class="falas">{l.length > n && <button class="ligacao" onClick={() => setN(n + 40)}>Ver anteriores</button>}{!l.length && <p class="dica">Escreva a primeira mensagem.</p>}
      {l.slice(-n).map((m, i, k) => { const minha = m.pessoa === eu, novo = k[i - 1]?.pessoa !== m.pessoa, x = m.tarefaId ? acharTarefa(t, m.tarefaId)?.tarefa.nome : ''; return <div key={m.id} class={`balao ${minha ? 'meu' : ''}`}>
        {!minha && novo && <strong>{nomeDe(m.pessoa)}</strong>}{x && x !== (k[i - 1]?.tarefaId && acharTarefa(t, k[i - 1].tarefaId!)?.tarefa.nome) && <small>{x}</small>}
        {m.retirada ? <p class="apagada">{resumo(m)}</p> : <>{m.texto && <p>{m.texto}</p>}{m.audio && <Som id={m.audio} nome="Ouvir" />}<Fotos ids={m.fotos} /></>}
        {minha && !m.retirada ? <button class="pe-b" aria-expanded={tocada === m.id} onClick={() => setTocada(tocada === m.id ? '' : m.id)}>{quando(m.hora)}<Certos e={certo(m, v.leituras)} /></button> : <span class="pe-b">{quando(m.hora)}</span>}
        {tocada === m.id && <span class="pe-b detalhe">{estado(m)} {!m.pendente && <button class="ligacao" onClick={() => a.fazer(() => agir('mensagem.retirada', { trabalhoId: id, mensagemId: m.id }), () => setTocada(''))}>Apagar</button>}</span>}</div>; })}<div ref={fim} /></div>
    {a.erro}{escreve && <form class="escreve" onSubmit={e => { e.preventDefault(); if (texto.trim() || foto) mandar(foto ? [foto] : [], texto.trim()); }}>
      {foto && <span class="mini"><img src={foto.url} alt="Fotografia por enviar" /><button type="button" class="tira" aria-label="Retirar fotografia" onClick={() => setFoto(null)}><X size={15} /></button></span>}
      <label class="so-icone" aria-label="Juntar fotografia"><Camera size={22} /><input type="file" accept="image/*" onChange={async e => { const alvo = e.currentTarget, f = alvo.files?.[0]; if (f) try { setFoto(await prepararFoto(f)); } catch { /* ficheiro que não é imagem */ } alvo.value = ''; }} /></label>
      <textarea rows={1} value={texto} maxLength={2000} placeholder="Mensagem" aria-label="Mensagem" onInput={e => setTexto(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer: fine)').matches) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} />
      {texto.trim() || foto ? <button class="manda" aria-label="Enviar" disabled={a.ocupado}><SendHorizontal size={21} /></button> : <Gravar classe="manda" pronto={s => mandar([s])}><Mic size={22} /><span class="oculto">Gravar voz</span></Gravar>}</form>}</>;
}
/** Botão flutuante e conversa de cada actividade, entre quem lá trabalha e quem a coordena. */
export function Conversas({ p }: { p: string[] }) {
  const v = useVista(), eu = v.eu!, [aberta, setAberta] = useState(false), [id, setId] = useState('');
  const l = conversasDe(v.s, eu.id), aqui = ['trabalho', 'tarefa'].includes(p[0]) && p[1] && pode('mensagem.enviada', { trabalhoId: p[1], nota: 'x' }) ? p[1] : '', novas = l.reduce((n, c) => n + porLer(c.t.id), 0);
  useEffect(() => { if (p[0] === 'conversa' && p[1]) { setId(p[1]); setAberta(true); } }, [p.join('/')]);
  useEffect(() => { if (!aberta) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setAberta(false); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [aberta]);
  const t = v.s.trabalhos[id];
  if (!l.length && !aqui) return null;
  if (!aberta) return <button class="flutua" aria-label={`Conversa${novas ? `, ${novas} por ler` : ''}`} onClick={() => { const n = l.filter(c => porLer(c.t.id)); dispatchEvent(new CustomEvent('novidade', { detail: null })); setId(aqui || (n.length === 1 ? n[0].t.id : l.length === 1 ? l[0].t.id : '')); setAberta(true); }}><MessageCircle size={27} />{novas > 0 && <b>{novas > 9 ? '9+' : novas}</b>}</button>;
  const gente = t ? membros(v.s, t).filter(x => x !== eu.id) : [], tel = gente.length === 1 ? v.s.pessoas[gente[0]].contacto || v.contactos[gente[0]] : t && v.contactos[t.coord];
  return <section class="conversa-j" role="dialog" aria-label={t ? `Conversa: ${t.nome}` : 'Conversas'}><header>{t && l.length > 1 && <button class="so-icone" aria-label="Todas as conversas" onClick={() => setId('')}><ArrowLeft size={21} /></button>}
      <div><h2>{t ? t.nome : 'Conversas'}</h2>{t && <span>{gente.map(nomeDe).join(', ')}</span>}</div>{tel && <a class="so-icone" href={`tel:${tel}`} aria-label="Ligar"><Phone size={19} /></a>}<button class="so-icone" aria-label="Fechar" onClick={() => setAberta(false)}><X size={22} /></button></header>
    {t ? <Mensagens key={id} id={id} tarefaId={p[0] === 'tarefa' && p[1] === id ? p[2] : undefined} />
      : <ul class="conversas">{l.map(c => { const n = porLer(c.t.id), u = c.ultima; return <li key={c.t.id}><button onClick={() => setId(c.t.id)}><Avatar id={u?.pessoa ?? c.t.coord} /><span><strong>{c.t.nome}</strong><span>{u ? `${u.pessoa === eu.id ? 'Eu' : nomeDe(u.pessoa)}: ${resumo(u)}` : 'Sem mensagens'}</span></span>{n > 0 ? <b>{n}</b> : u?.pessoa === eu.id && !u.retirada ? <Certos e={certo(u, v.leituras)} /> : <ChevronRight size={16} />}</button></li>; })}</ul>}</section>;
}
