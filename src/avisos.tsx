import { useEffect, useMemo, useState } from 'preact/hooks';
import { AlertTriangle, Bell, BellOff, BellRing, CheckCheck, ClipboardCheck, FileText, FolderKanban, Clock, Hammer, MessageSquare, Mic, Wrench, X } from 'lucide-preact';
import { avisosDe, type Aviso } from '../partilhado/avisos.ts';
import { conversasDe, resumo } from '../partilhado/conversa.ts';
import { useVista, vista } from './dados.ts';
import { aVer } from './ecras/Conversa.tsx';
import { avisoDoSistema, ligarAvisos, podeAvisar } from './push.ts';
import { Avatar, nomeDe, quando, Vazio } from './ui.tsx';

const ler = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento: repete da próxima vez */ } };
const MUDO = 'mqs-sem-som';

// ---------- sons ----------
let audio: AudioContext | null = null, espera: 'nova' | 'urgente' | null = null;
const sons: Partial<Record<'nova' | 'urgente', AudioBuffer>> = {};
/** O navegador só deixa tocar depois do primeiro toque na página. Se um aviso chegar antes, toca nesse momento. */
async function abrirSom() {
  audio ??= new AudioContext();
  if (audio.state !== 'running') await audio.resume();
  await Promise.all((['nova', 'urgente'] as const).map(async n => { if (!sons[n]) { const r = await fetch(`/sons/${n}.mp3`); if (r.ok) sons[n] = await audio!.decodeAudioData(await r.arrayBuffer()); } }));
  if (espera) { const n = espera; espera = null; tocar(n); }
}
function tocar(n: 'nova' | 'urgente') {
  if (ler(MUDO)) return;
  const b = sons[n];
  if (!audio || audio.state !== 'running' || !b) { if (espera !== 'urgente') espera = n; if (audio) abrirSom().catch(() => {}); return; }
  const f = audio.createBufferSource(), g = audio.createGain(); f.buffer = b; g.gain.value = n === 'urgente' ? 1 : .6;
  f.connect(g).connect(audio.destination); f.start();
}

// ---------- o que já foi visto, neste aparelho ----------
const chave = (id: string) => `mqs-avisos-${id}`, tocados = (id: string) => `mqs-tocados-${id}`;
const ontem = () => new Date(Date.now() - 864e5).toISOString();
const visto = (id: string) => ler(chave(id)) ?? ontem();
const maior = (l: Aviso[]) => l.reduce((m, a) => a.quando > m ? a.quando : m, '');

interface Novo { titulo: string; texto: string; ligacao: string; urgente: boolean; tag: string; pessoa: string }
/** Dentro da aplicação aparece um cartão em cima; com ela por trás, o aviso do sistema. */
function mostrar(x: Novo) { dispatchEvent(new CustomEvent('novidade', { detail: x })); avisoDoSistema(x).catch(() => {}); }
export function Popup() {
  const [x, setX] = useState<Novo | null>(null);
  useEffect(() => { let t = 0; const f = (e: Event) => { setX((e as CustomEvent).detail); clearTimeout(t); t = window.setTimeout(() => setX(null), 7000); }; addEventListener('novidade', f); return () => { clearTimeout(t); removeEventListener('novidade', f); }; }, []);
  return <div role="status" class="popup-c">{x && <div class={`popup ${x.urgente ? 'grave' : ''}`}><a href={x.ligacao} onClick={() => setX(null)}><Avatar id={x.pessoa} tam={42} /><span><strong>{x.titulo}</strong><span>{x.texto}</span></span></a><button class="so-icone" aria-label="Fechar aviso" onClick={() => setX(null)}><X size={18} /></button></div>}</div>;
}
const DEPOIS = 'mqs-avisos-depois';
/** Uma linha só, até a pessoa aceitar ou fechar. */
export function PedirAvisos() {
  const [ver, setVer] = useState(() => podeAvisar() && Notification.permission === 'default' && !ler(DEPOIS)), fechar = () => { guardar(DEPOIS, '1'); setVer(false); };
  useEffect(() => { ligarAvisos().catch(() => {}); }, [vista.eu?.id]);
  return ver ? <div class="pede"><Bell size={19} /><span>Receber avisos com a aplicação fechada?</span><button class="botao" onClick={async () => { await ligarAvisos(true); setVer(false); }}>Activar</button><button class="so-icone" aria-label="Agora não" onClick={fechar}><X size={18} /></button></div> : null;
}
/** Sino com o número por ver. Toca quando chega uma notificação nova. */
export function Sino({ activo }: { activo: boolean }) {
  const v = useVista(), id = v.eu!.id, lista = useMemo(() => avisosDe(v.s, id), [v.versao, id]), novos = lista.filter(a => a.quando > visto(id)), urgente = novos.some(a => a.urgente);
  useEffect(() => { const f = () => { abrirSom().catch(() => {}); }; addEventListener('pointerdown', f); addEventListener('keydown', f); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', f); }; }, []);
  useEffect(() => {
    const ate = ler(tocados(id)) ?? visto(id), chegou = lista.filter(a => a.quando > ate);
    if (!chegou.length) return;
    guardar(tocados(id), maior(chegou)); tocar(chegou.some(a => a.urgente) ? 'urgente' : 'nova');
    const a = chegou.find(y => y.urgente) ?? chegou[0]; mostrar({ titulo: a.titulo, texto: chegou.length > 1 ? `${a.onde} · mais ${chegou.length - 1}` : a.onde, ligacao: chegou.length > 1 ? '#/avisos' : a.ligacao, urgente: a.urgente, tag: a.id, pessoa: a.pessoa });
  }, [lista]);
  // Mensagens: só as das conversas da própria pessoa.
  useEffect(() => {
    const k = `mqs-mensagens-${id}`, meus = new Set(conversasDe(v.s, id).map(c => c.t.id)), l = v.s.mensagens.filter(m => m.seq && m.pessoa !== id && !m.retirada && meus.has(m.trabalhoId)), max = l.reduce((n, m) => Math.max(n, m.seq!), 0), ja = ler(k);
    if (ja !== null && max <= Number(ja)) return;
    guardar(k, String(max)); if (ja === null) return;
    const nova = l.filter(m => m.seq! > Number(ja) && (m.trabalhoId !== aVer || document.hidden) && m.seq! > (v.lidas[m.trabalhoId] ?? 0)).at(-1); if (!nova) return;
    tocar('nova'); mostrar({ titulo: nomeDe(nova.pessoa), texto: resumo(nova), ligacao: `#/conversa/${nova.trabalhoId}`, urgente: false, tag: `c-${nova.trabalhoId}`, pessoa: nova.pessoa });
  }, [v.s.mensagens.length, v.s.mensagens.at(-1)?.seq, id]);
  const I = novos.length ? BellRing : Bell;
  return <a class={`sino ${urgente ? 'grave' : ''}`} href="#/avisos" aria-current={activo ? 'page' : undefined} aria-label={`Notificações${novos.length ? `, ${novos.length} por ver${urgente ? ', com urgentes' : ''}` : ''}`}><span class="i"><I size={19} />{novos.length > 0 && <b>{novos.length > 9 ? '9+' : novos.length}</b>}</span><span>Notificações</span></a>;
}
const ICONE = { problema: AlertTriangle, corrigir: Wrench, tarefa: Hammer, pronta: ClipboardCheck, bem: CheckCheck, voz: Mic, trabalho: FolderKanban, doc: FileText, comentario: MessageSquare, prazo: Clock };
export function Avisos() {
  const v = useVista(), id = v.eu!.id, lista = avisosDe(v.s, id), [antes] = useState(() => visto(id)), [mudo, setMudo] = useState(!!ler(MUDO)), ultimo = maior(lista);
  // Ficam realçadas enquanto a página está aberta, mas já contam como vistas.
  useEffect(() => { if (ultimo > visto(id)) { guardar(chave(id), ultimo); dispatchEvent(new Event('avisos-vistos')); } }, [ultimo]);
  const trocar = () => { const m = !mudo; try { m ? localStorage.setItem(MUDO, '1') : localStorage.removeItem(MUDO); } catch { /* fica como estava */ } setMudo(m); if (!m) tocar('nova'); };
  return <><div class="cabeca"><h1>Notificações</h1><button class="botao claro" aria-pressed={!mudo} onClick={trocar}>{mudo ? <BellOff size={16} /> : <Bell size={16} />}{mudo ? 'Sem som' : 'Com som'}</button></div>
    {lista.length ? <ul class="avisos">{lista.map(a => { const I = ICONE[a.tipo]; return <li key={a.id} class={`${a.quando > antes ? 'novo' : ''} ${a.urgente ? 'grave' : ''}`}><a href={a.ligacao}><i><I size={21} /></i><span><strong>{a.titulo}{a.urgente && <em>Urgente</em>}</strong><span>{a.onde}</span><small>{nomeDe(a.pessoa)} · {quando(a.hora)}</small></span></a></li>; })}</ul> : <Vazio>Ainda não tem notificações.</Vazio>}</>;
}
