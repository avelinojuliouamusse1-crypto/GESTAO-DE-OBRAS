import { useEffect, useState } from 'preact/hooks';
import { Camera, Eye, EyeOff, LogOut, Smartphone } from 'lucide-preact';
import { PAPEIS, type Papel } from '../../partilhado/tipos.ts';
import { agir, esquecerRecusado, ler, pedirAcesso, prepararFoto, sair, sincronizar, useVista, vista, type Sessao } from '../dados.ts';
import { Avatar, Expandir, Fotos, Historico, Logo, quando, useAccao, Vazio } from '../ui.tsx';

function Codigo({ nome, valor, set, pin, novo }: { nome: string; valor: string; set: (v: string) => void; pin?: boolean; novo?: boolean }) {
  const [ver, setVer] = useState(false);
  return <label>{nome}<span class="codigo"><input type={(ver ? 'text' : 'password') as 'text'} inputMode={pin ? 'numeric' : undefined} autoComplete={novo ? 'new-password' : 'current-password'} value={valor} onInput={e => set(e.currentTarget.value)} required maxLength={pin ? 6 : 200} />
    <button type="button" class="so-icone" aria-label={ver ? 'Esconder' : 'Mostrar'} aria-pressed={ver} onClick={() => setVer(!ver)}>{ver ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>;
}
const Telefone = ({ valor, set }: { valor: string; set: (v: string) => void }) => <label>Número de telemóvel<input type="tel" autoComplete="username" value={valor} onInput={e => set(e.currentTarget.value)} required placeholder="84 000 0000" /></label>;
/** Pede o código duas vezes, para evitar enganos. */
function NovoCodigo({ senha, enviar, botao, children }: { senha: boolean; enviar: (s: string) => Promise<string | null>; botao: string; children?: any }) {
  const [x, setX] = useState(''), [y, setY] = useState(''), a = useAccao(), n = senha ? 'palavra-passe' : 'PIN';
  return <form onSubmit={e => { e.preventDefault(); a.fazer(async () => x !== y ? (senha ? 'As duas palavras-passe não são iguais.' : 'Os dois PIN não são iguais.') : enviar(x)); }}>{children}
    <Codigo nome={senha ? 'Crie uma palavra-passe' : 'Crie um PIN de 6 algarismos'} valor={x} set={setX} pin={!senha} novo /><Codigo nome={`Repita ${senha ? 'a' : 'o'} ${n}`} valor={y} set={setY} pin={!senha} novo />
    <p class="dica">{senha ? 'Pelo menos 10 caracteres. Uma frase curta serve bem.' : 'Evite datas de nascimento e sequências.'}</p>{a.erro}<button class="botao cheio" disabled={a.ocupado}>{botao}</button></form>;
}
/** Guarda no telemóvel só o nome e o número, para da próxima vez pedir apenas o código. A senha nunca fica guardada. */
const QUEM = 'mqs-quem';
const lembrado = (): { nome: string; tel: string } | null => { try { return JSON.parse(localStorage.getItem(QUEM) ?? 'null'); } catch { return null; } };
function lembrar(tel: string) { const p = vista.eu; try { if (p && (['tecnico', 'coordenador', 'projectista'].includes(p.papel))) localStorage.setItem(QUEM, JSON.stringify({ nome: p.nome, tel })); else if (p) localStorage.removeItem(QUEM); } catch { /* sem armazenamento */ } }
const inicio = () => { location.hash = '#/inicio'; };

export function Entrada({ codigo }: { codigo?: string }) {
  const v = useVista(), s = v.sessao, a = useAccao(), [tel, setTel] = useState(''), [seg, setSeg] = useState(''), [nome, setNome] = useState(''), [admin, setAdmin] = useState(''), [quem, setQuem] = useState(lembrado);
  const [conv, setConv] = useState<{ nome: string; senha: boolean; telefone: string } | { erro: string } | null>(null);
  useEffect(() => { if (codigo) ler<{ nome: string; senha: boolean; telefone: string }>('/api/convite/ver', { codigo }).then(setConv); }, [codigo]);
  const principais = (['direccao', 'coordenador', 'projectista', 'tecnico'] as Papel[]).flatMap(p => s?.demo.find(d => d.papel === p && (p !== 'tecnico' || d.pessoa === 'p-gil')) ?? []);
  const botao = (d: Sessao['demo'][0]) => <button type="button" key={d.pessoa} aria-pressed={tel === d.telefone} onClick={() => { setQuem(null); setTel(d.telefone); setSeg(d.segredo); }}>{d.nome}<small>{principais.includes(d) ? PAPEIS[d.papel] : d.cargo}</small></button>;
  let dentro;
  if (codigo) dentro = !conv ? <p>A abrir o convite…</p> : 'erro' in conv ? <><h1>Convite sem efeito</h1><p>{conv.erro}</p><a class="botao claro" href="#/inicio">Ir para a entrada</a></>
    : <><h1>Olá, {conv.nome}</h1><p class="dica">Este {conv.senha ? 'é o seu acesso' : 'PIN é só seu'}. O que registar fica com o seu nome.</p><NovoCodigo senha={conv.senha} botao="Entrar" enviar={async x => { const e = await pedirAcesso('/api/convite', { codigo, segredo: x }); if (!e) { lembrar(conv.telefone); inicio(); } return e; }} /></>;
  else if (!s) dentro = <><h1>Sem ligação ao sistema</h1><p>Para entrar é preciso rede. Verifique a ligação e tente outra vez.</p><button class="botao" onClick={() => sincronizar()}>Tentar outra vez</button></>;
  else if (s.configurar === 'outro') dentro = <><h1>Falta preparar o sistema</h1><p>A primeira pessoa regista-se no computador onde o sistema está instalado. Depois, cada um recebe um convite.</p></>;
  else if (s.configurar === 'aqui') dentro = <><h1>Preparar o sistema</h1><p class="dica">Primeiro regista-se quem administra. Depois convida as outras pessoas.</p>
    <NovoCodigo senha botao="Começar" enviar={async x => { const e = await pedirAcesso('/api/configurar', { nome, telefone: tel, segredo: x, pessoa: admin || s.admins[0]?.id }); if (!e) location.hash = '#/pessoas'; return e; }}>
      {s.admins.length ? <label>Quem administra<select value={admin} onChange={e => setAdmin(e.currentTarget.value)}>{s.admins.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label> : <label>O seu nome<input value={nome} onInput={e => setNome(e.currentTarget.value)} required maxLength={80} autoComplete="name" /></label>}
      <Telefone valor={tel} set={setTel} /></NovoCodigo></>;
  else dentro = <><h1>{quem ? `Olá, ${quem.nome}` : 'Entrar'}</h1><form onSubmit={e => { e.preventDefault(); const n = quem?.tel ?? tel; a.fazer(() => pedirAcesso('/api/entrar', { telefone: n, segredo: seg }), () => { if (!location.hash.startsWith('#/convite')) { lembrar(n); inicio(); } }); }}>
      {quem ? <button type="button" class="ligacao" onClick={() => { setQuem(null); try { localStorage.removeItem(QUEM); } catch { /* nada a apagar */ } }}>Não sou {quem.nome}</button> : <Telefone valor={tel} set={setTel} />}<Codigo nome="PIN ou palavra-passe" valor={seg} set={setSeg} />{a.erro}<button class="botao cheio" disabled={a.ocupado}>{a.ocupado ? 'A entrar…' : 'Entrar'}</button></form>
      <p class="dica">Esqueceu-se do código? A administração dá-lhe outro na hora.</p>
      {s.demo.length > 0 && <section class="demo"><h2>Experimentar como</h2><div class="opcoes">{principais.map(botao)}</div><Expandir titulo="Outras pessoas de exemplo"><div class="opcoes">{s.demo.filter(d => !principais.includes(d)).map(botao)}</div></Expandir></section>}</>;
  return <main class="entrada"><div class="foto-entrada"><p>Cada trabalho, do levantamento à entrega.</p></div><div class="caixa-entrada"><Logo />{dentro}</div></main>;
}
/** Fotografia e contacto. Só a pessoa ou a administração os muda. */
export function Perfil({ id }: { id: string }) {
  const v = useVista(), p = v.s.pessoas[id], a = useAccao(), [tel, setTel] = useState(p.contacto ?? ''), guardar = (campos: object, f: any[] = []) => a.fazer(() => agir('perfil.guardado', { pessoaId: id, campos }, f));
  return <div class="perfil"><label class="foto-p" aria-label="Escolher fotografia"><Avatar id={id} tam={84} /><i><Camera size={16} /></i><input type="file" accept="image/*" onChange={async e => { const alvo = e.currentTarget, f = alvo.files?.[0]; if (!f) return; try { const x = await prepararFoto(f, 480); guardar({}, [x]); } catch { a.fazer(async () => 'A fotografia não abriu. Escolha outra.'); } alvo.value = ''; }} /></label>
    <div>{p.foto && <button type="button" class="ligacao" onClick={() => guardar({ foto: null })}>Retirar fotografia</button>}
      <label>Contacto (opcional)<input type="tel" value={tel} maxLength={40} placeholder="A equipa vê este número" onInput={e => setTel(e.currentTarget.value)} onBlur={() => { if (tel.trim() !== (p.contacto ?? '')) guardar({ contacto: tel.trim() }); }} /></label></div>{a.erro}</div>;
}
export function Conta() {
  const v = useVista(), a = useAccao(), [actual, setActual] = useState(''), [feito, setFeito] = useState(false), eu = v.eu!, senha = eu.papel === 'admin' || eu.papel === 'direccao';
  if (eu.papel === 'tecnico') return <><h1>{eu.nome}</h1><Perfil id={eu.id} /><p class="visto"><Smartphone size={18} />Telemóvel ligado</p>
    {a.erro}<Expandir titulo="Sair deste telemóvel">{v.porEnviar > 0 && <p class="erro">Tem {v.porEnviar} por enviar.</p>}<p>Para voltar a entrar, vai precisar do seu código.</p><button class="botao claro inicio" disabled={a.ocupado} onClick={() => a.fazer(sair, inicio)}><LogOut size={16} />Sair</button></Expandir></>;
  return <><h1>A minha conta</h1><section class="cartao estreito"><div><h2>{eu.nome}</h2><p class="sub">{[eu.cargo || PAPEIS[eu.papel], eu.posicao].filter(Boolean).join(' · ')}</p></div><Perfil id={eu.id} />
      {v.porEnviar > 0 && <p class="erro">Tem {v.porEnviar} por enviar. Se sair agora, fica guardado neste aparelho até voltar a entrar.</p>}
      {a.erro}<button class="botao claro" disabled={a.ocupado} onClick={() => a.fazer(sair, inicio)}><LogOut size={16} />Sair deste aparelho</button></section>
    <div class="expandidos estreito"><Expandir titulo={`Mudar ${senha ? 'a palavra-passe' : 'o PIN'}`}>{feito ? <p role="status">Mudado. Os outros aparelhos têm de entrar outra vez.</p>
      : <NovoCodigo senha={senha} botao="Mudar" enviar={async novo => { const e = await pedirAcesso('/api/segredo', { actual, novo }); if (!e) setFeito(true); return e; }}><Codigo nome={senha ? 'Palavra-passe actual' : 'PIN actual'} valor={actual} set={setActual} pin={!senha} /></NovoCodigo>}</Expandir></div></>;
}
export function Envios() {
  const v = useVista(), meus = v.s.registos.filter(r => r.pessoa === v.eu!.id && (v.eu!.papel !== 'tecnico' || !['tarefa.marca', 'registo.retirado'].includes(r.tipo)));
  return <><h1>O que enviei</h1>
    {v.recusados.length > 0 && <section class="cartao"><h2>Não foram aceites</h2><p class="dica">Nada se perdeu. Leia o motivo e, se for preciso, registe outra vez.</p>
      <ul class="lista">{v.recusados.map(r => <li key={r.id} class="recusado"><p><strong>{r.erro}</strong></p>{r.ev.dados.nota && <p class="nota">{r.ev.dados.nota}</p>}<Fotos ids={r.ev.dados.fotos ?? []} /><p class="hora">{quando(r.ev.hora)}</p><button class="ligacao" onClick={() => esquecerRecusado(r.id)}>Já vi, retirar da lista</button></li>)}</ul></section>}
    {meus.length ? <section class="cartao"><Historico lista={meus} comTrabalho max={30} /></section> : <Vazio>Ainda não enviou nada.</Vazio>}</>;
}
