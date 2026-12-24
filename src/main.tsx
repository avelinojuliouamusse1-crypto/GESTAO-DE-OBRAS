import '@fontsource-variable/plus-jakarta-sans/wght.css';
import '@fontsource-variable/nunito-sans/wght.css';
import './estilo.css';
import { render } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { CalendarRange, Check, ChevronRight, CircleHelp, ClipboardCheck, CloudOff, CloudUpload, FileText, FolderKanban, Hammer, History, Images, Layers, LayoutDashboard, Users } from 'lucide-preact';
import { PAPEIS } from '../partilhado/tipos.ts';
import { iniciar, sincronizar, useVista, type Vista } from './dados.ts';
import { Conta, Entrada, Envios } from './ecras/Entrada.tsx';
import { Avatar, Logo } from './ui.tsx';
import { Terreno } from './ecras/Terreno.tsx';
import { TarefaTerreno } from './ecras/TarefaTerreno.tsx';
import { Tarefa } from './ecras/Tarefa.tsx';
import { Painel } from './ecras/Painel.tsx';
import { Coordenacao } from './ecras/Coordenacao.tsx';
import { Trabalhos, TrabalhoPagina } from './ecras/Trabalhos.tsx';
import { NovoTrabalho } from './ecras/Novo.tsx';
import { Planeamento } from './ecras/Planeamento.tsx';
import { Relatorio } from './ecras/Relatorio.tsx';
import { ModeloPagina, Modelos } from './ecras/Modelos.tsx';
import { Pessoas } from './ecras/Pessoas.tsx';
import { MinhasTarefas, ProjectoPagina, Projectos } from './ecras/Projectos.tsx';
import { Quadro } from './ecras/Quadro.tsx';
import { Agenda } from './ecras/Agenda.tsx';
import { Avisos, PedirAvisos, Popup, Sino } from './avisos.tsx';
import { Conversas } from './ecras/Conversa.tsx';
import { Tutorial } from './ecras/Tutorial.tsx';

type Rota = { p: string[]; q: URLSearchParams };
const ler = (): Rota => { const [c, q] = location.hash.replace(/^#\/?/, '').split('?'); return { p: c.split('/').filter(Boolean).map(decodeURIComponent), q: new URLSearchParams(q) }; };

type Item = [string, string, any];
/** O que se usa todos os dias fica à vista; o resto, em Mais. */
function menu(v: Vista): { dia: Item[]; mais: Item[] } {
  if (v.eu!.papel === 'tecnico') return { dia: [['inicio', 'Trabalho', Hammer], ['envios', 'O que enviei', History]], mais: [] };
  if (v.eu!.papel === 'projectista') return { dia: [['inicio', 'Projectos', Images], ['tarefas', 'Tarefas', ClipboardCheck], ['planeamento', 'Datas', CalendarRange]], mais: [] };
  const datas: Item = ['planeamento', 'Datas', CalendarRange], relatorio: Item = ['relatorio', 'Relatório', FileText], modelos: Item = ['modelos', 'Modelos', Layers], trabalhos: Item = ['trabalhos', 'Trabalhos', FolderKanban];
  return v.eu!.papel === 'coordenador' ? { dia: [['inicio', 'Hoje', ClipboardCheck], trabalhos], mais: [datas, relatorio, modelos] }
    : { dia: [['inicio', 'Painel', LayoutDashboard], trabalhos, relatorio], mais: [['pessoas', 'Pessoas', Users], datas, modelos] };
}
function Menu({ v, marcado }: { v: Vista; marcado: string }) {
  const { dia, mais } = menu(v), dentro = mais.some(m => m[0] === marcado), largo = () => matchMedia('(min-width: 801px)').matches, [aberto, setAberto] = useState(dentro && largo());
  useEffect(() => { setAberto(dentro && largo()); }, [marcado]);
  const ligar = ([h, t, I]: Item) => <a key={h} href={`#/${h}`} aria-current={marcado === h ? 'page' : undefined} onClick={() => { if (!largo()) setAberto(false); }}><I size={18} /><span>{t}</span></a>;
  return <nav aria-label="Principal" style={{ '--n': dia.length + (mais.length ? 1 : 0) }}>{dia.map(ligar)}
    {mais.length > 0 && <button class={`mais ${dentro ? 'dentro-m' : ''}`} aria-expanded={aberto} onClick={() => setAberto(!aberto)}><ChevronRight size={18} /><span>Mais</span></button>}
    {aberto && <div class="extra">{mais.map(ligar)}</div>}</nav>;
}
function Ligacao({ v }: { v: Vista }) {
  const n = v.porEnviar + v.fotosPorEnviar;
  if (v.online && !n) return null;
  const oq = `${n} por enviar`;
  return <button class={`rede ${v.online ? '' : 'fora'}`} onClick={() => sincronizar()} title="Actualizar agora" aria-live="polite">
    {!v.online ? <><CloudOff size={15} />Sem rede{n > 0 && ` · ${oq}`}</> : <><CloudUpload size={15} />{oq}</>}
  </button>;
}
/** Confirmação grande, à vista de quem não lê mensagens pequenas. */
function Feito() {
  const [x, setX] = useState('');
  useEffect(() => { let t = 0; const f = (e: Event) => { setX((e as CustomEvent).detail); clearTimeout(t); t = window.setTimeout(() => setX(''), 1900); }; addEventListener('feito', f); return () => removeEventListener('feito', f); }, []);
  return <div role="status">{x && <div class="ecra-feito" onClick={() => setX('')}><Check size={84} strokeWidth={3} /><strong>{x}</strong></div>}</div>;
}
function Pagina({ v, r }: { v: Vista; r: Rota }) {
  const [a = 'inicio', b, c] = r.p, chefia = v.eu!.papel !== 'tecnico';
  if (a === 'tarefa' && b && c) return !chefia ? <TarefaTerreno key={c} trabalhoId={b} tarefaId={c} voltar /> : <Tarefa key={c} trabalhoId={b} tarefaId={c} />;
  if (a === 'avisos') return <Avisos />;
  if (a === 'envios') return <Envios />;
  if (a === 'conta') return <Conta />;
  if (!chefia) return <Terreno />;
  if (v.eu!.papel === 'projectista') return a === 'trabalho' && b ? <ProjectoPagina key={b} id={b} /> : a === 'tarefas' ? <MinhasTarefas /> : a === 'planeamento' ? <Planeamento /> : <Projectos />;
  if (a === 'trabalhos') return <Trabalhos key={r.q.get('q') ?? ''} q={r.q} />;
  if (a === 'quadro') return <Quadro q={r.q} />;
  if (a === 'calendario') return <Agenda q={r.q} />;
  if (a === 'trabalho' && b) return <TrabalhoPagina key={b} id={b} />;
  if (a === 'novo') return <NovoTrabalho />;
  if (a === 'planeamento') return <Planeamento />;
  if (a === 'relatorio') return <Relatorio id={b} />;
  if (a === 'modelos') return b ? <ModeloPagina key={b} id={b} /> : <Modelos />;
  if (a === 'pessoas' && v.eu!.papel !== 'coordenador') return <Pessoas />;
  return v.eu!.papel === 'coordenador' ? <Coordenacao /> : <Painel />;
}
function App() {
  const v = useVista(), [r, setR] = useState(ler);
  useEffect(() => { const f = () => setR(ler()); addEventListener('hashchange', f); addEventListener('avisos-vistos', f); return () => { removeEventListener('hashchange', f); removeEventListener('avisos-vistos', f); }; }, []);
  useLayoutEffect(() => { scrollTo(0, 0); }, [r]);
  if (!v.pronto) return <main class="espera"><p>A abrir…</p></main>;
  if (!v.eu || r.p[0] === 'convite') return <Entrada codigo={r.p[0] === 'convite' ? r.p[1] : undefined} />;
  const activo = r.p[0] ?? 'inicio';
  const marcado = v.eu.papel === 'projectista' && ['trabalho', 'tarefa'].includes(activo) ? activo === 'tarefa' ? 'tarefas' : 'inicio' : ['trabalho', 'novo', 'quadro', 'calendario'].includes(activo) || (activo === 'tarefa' && v.eu.papel !== 'tecnico') ? 'trabalhos' : activo === 'tarefa' ? 'inicio' : activo;
  return <div class={`casca ${v.eu.papel === 'tecnico' ? 'terreno' : v.eu.papel === 'projectista' ? 'projecto' : ''}`}>
    <header class="topo">
      <a class="logo" href="#/inicio" aria-label="MQS Operações, início"><Logo /></a>
      <Menu v={v} marcado={marcado} />
      <div class="pe"><Ligacao v={v} /><Sino key={v.eu.id} activo={activo === 'avisos'} /><a class="ajuda" href="#/tutorial"><CircleHelp size={18} /><span>Como usar</span></a><a class="eu" href="#/conta"><Avatar id={v.eu.id} tam={38} /><strong>{v.eu.nome}</strong><span>{PAPEIS[v.eu.papel]}</span></a></div>
    </header>
    <main>
      <PedirAvisos />{v.exemplo && activo === 'conta' && <p class="faixa">Dados de exemplo</p>}
      {v.recusados.length > 0 && activo !== 'envios' && <a class="faixa alerta" href="#/envios">{v.recusados.length === 1 ? 'Um registo não foi aceite.' : `${v.recusados.length} registos não foram aceites.`} Ver porquê</a>}
      {activo === 'tutorial' ? <Tutorial key={v.eu.id} papel={v.eu.papel} fim={() => { location.hash = '#/inicio'; }} /> : <Pagina v={v} r={r} />}
    </main><Conversas key={`c-${v.eu.id}`} p={r.p} /><Popup />{v.eu.papel === 'tecnico' && <Feito />}
  </div>;
}
render(<App />, document.getElementById('app')!);
iniciar().catch(() => { document.getElementById('app')!.textContent = 'Não foi possível abrir o armazenamento deste navegador. Saia do modo privado e tente outra vez.'; });

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js');
  navigator.serviceWorker.ready.then(r => r.active?.postMessage(performance.getEntriesByType('resource').map(x => x.name).filter(x => x.startsWith(location.origin + '/assets/'))));
}
