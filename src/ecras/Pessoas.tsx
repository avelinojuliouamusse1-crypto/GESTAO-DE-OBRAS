import { useEffect, useState } from 'preact/hooks';
import { ChevronRight, Copy, KeyRound, MessageCircle, Plus } from 'lucide-preact';
import { LIMITE_CURSO, porAcabar, tarefas } from '../../partilhado/calculos.ts';
import { PAPEIS, type Papel, type Pessoa } from '../../partilhado/tipos.ts';
import { agir, ler, useVista, uuid } from '../dados.ts';
import { Perfil } from './Entrada.tsx';
import { Avatar, Expandir, Janela, partilhar, quando, Remover, useAccao } from '../ui.tsx';

interface Acesso { pessoa: string; telefone: string; acesso: boolean; convite: boolean; uso: number | null; provisorio: boolean; aparelhos: { id: string; nome: string; uso: number }[] }
const FAZ: Record<Papel, string> = { admin: 'Gere pessoas e modelos e vê tudo.', direccao: 'Vê tudo e decide em qualquer trabalho.', coordenador: 'Distribui e verifica nos trabalhos que coordena.', projectista: 'Designers e arquitectos. Tratam da ficha do cliente e dos documentos dos seus projectos.', tecnico: 'Vê e regista só as suas tarefas.' };
const copiar = async (x: string) => { try { await navigator.clipboard.writeText(x); return true; } catch { document.querySelector<HTMLInputElement>('.convite input')?.select(); return false; } };
/** Dar, trocar e retirar o acesso de uma pessoa, e ver em que telemóvel está. */
function Acessos({ p, a: ac, mudou }: { p: Pessoa; a?: Acesso; mudou: () => void }) {
  const v = useVista(), [tel, setTel] = useState(ac?.telefone ?? ''), [link, setLink] = useState(''), [cod, setCod] = useState(''), [copiado, setCopiado] = useState(false), a = useAccao();
  const noPc = ['localhost', '127.0.0.1'].includes(location.hostname), origem = noPc ? v.sessao?.endereco ?? location.origin : location.origin;
  const limpar = () => { setLink(''); setCod(''); setCopiado(false); mudou(); }, mandar = async (c: string, d: object) => { const r = await ler<{ ok: true }>(c, { pessoa: p.id, ...d }); return 'erro' in r ? r.erro : null; };
  const soAqui = origem.includes('localhost') && <p class="erro">Este endereço só abre neste computador. Para os telemóveis, abra o sistema com a opção de Wi-Fi.</p>;
  const Copia = ({ x }: { x: string }) => <button type="button" class="botao claro" onClick={async () => setCopiado(await copiar(x))}><Copy size={16} />{copiado ? 'Copiado' : 'Copiar'}</button>;
  if (cod) return <div class="convite"><p>Código novo de {p.nome}. O antigo já não serve.</p><output class="codigo-novo">{cod}</output><p class="dica">Aparece só agora e serve 3 dias. Ao entrar com ele, {p.nome} escolhe o seu próprio código.</p>{soAqui}
    <div class="linha"><button type="button" class="botao" onClick={() => partilhar(`Olá ${p.nome}. Abra ${origem} e entre com o número ${tel} e o código ${cod}. Depois escolha o seu.`)}><MessageCircle size={16} />Enviar por WhatsApp</button><Copia x={cod} /><button type="button" class="botao claro" onClick={limpar}>Feito</button></div></div>;
  if (link) return <div class="convite"><p>Convite de {p.nome}. Serve uma vez, durante 7 dias. Abra-o no telemóvel dessa pessoa para o ligar.</p><input readOnly value={link} aria-label="Endereço do convite" onFocus={e => e.currentTarget.select()} />{soAqui}
    <div class="linha"><button type="button" class="botao" onClick={() => partilhar(`Olá ${p.nome}, este é o seu acesso ao MQS Operações. Abra e crie o seu código: ${link}`)}><MessageCircle size={16} />Enviar por WhatsApp</button><Copia x={link} />
      <button type="button" class="botao claro" disabled={a.ocupado} onClick={() => a.fazer(() => mandar('/api/convites/anular', {}), limpar)}>Remover convite</button></div>{a.erro}</div>;
  const convidar = () => a.fazer(async () => { const r = await ler<{ codigo: string }>('/api/convites', { pessoa: p.id, telefone: tel }); if ('erro' in r) return r.erro; setLink(`${origem}/#/convite/${r.codigo}`); mudou(); return null; });
  const repor = () => a.fazer(async () => { const r = await ler<{ codigo: string }>('/api/acessos/repor', { pessoa: p.id, telefone: tel }); if ('erro' in r) return r.erro; setCod(r.codigo); mudou(); return null; });
  const eu = p.id === v.eu!.id;
  return <form class="convite" onSubmit={e => { e.preventDefault(); convidar(); }}>
    <p class="dica">{ac?.provisorio ? 'Tem um código novo por usar.' : ac?.convite ? 'Tem um convite por abrir.' : ac?.acesso ? 'Já entra no sistema.' : 'Ainda não tem acesso.'}</p>
    <label>Número de telemóvel<input type="tel" value={tel} required onInput={e => setTel(e.currentTarget.value)} placeholder="84 000 0000" /></label>{a.erro}
    <div class="linha">{!eu && <button class={`botao ${ac?.acesso ? '' : 'claro'}`} type="button" disabled={a.ocupado} onClick={repor}><KeyRound size={16} />Dar código novo</button>}{(!ac?.acesso || eu) && <button class={`botao ${eu ? 'claro' : ''}`} disabled={a.ocupado}>{ac?.convite ? 'Criar outro convite' : 'Criar convite'}</button>}{ac?.convite && <button type="button" class="botao claro" onClick={() => a.fazer(() => mandar('/api/convites/anular', {}), limpar)}>Remover convite</button>}</div>
    {!!ac?.aparelhos.length && <div class="campo"><strong>{p.papel === 'tecnico' ? 'Telemóvel ligado' : 'Aparelhos ligados'}</strong><ul class="simples">{ac.aparelhos.map(x => <li key={x.id} class="com-x"><div><strong>{x.nome || 'Aparelho'}</strong><span>Usado {quando(new Date(x.uso).toISOString())}</span></div><button type="button" class="botao claro" onClick={() => a.fazer(() => mandar('/api/acessos/desligar', { id: x.id }), mudou)}>Desligar</button></li>)}</ul></div>}
    {ac?.acesso && !eu && <Remover oque={`a senha de ${p.nome}`} verbo="Remover senha" titulo={`Remover a senha de ${p.nome}?`} aviso="Sai já do telemóvel e não volta a entrar até receber um código novo." accao={() => mandar('/api/acessos/fechar', {})} depois={limpar} />}</form>;
}
export function Pessoas() {
  const v = useVista(), [p, setP] = useState<Pessoa | null>(null), [ac, setAc] = useState<Acesso[]>([]), a = useAccao();
  const carregar = () => { ler<Acesso[]>('/api/acessos').then(r => { if (Array.isArray(r)) setAc(r); }); };
  useEffect(carregar, []);
  const de = (id: string) => ac.find(x => x.pessoa === id), ordem = Object.values(v.s.pessoas).sort((x, y) => x.nome.localeCompare(y.nome, 'pt')), fora = ordem.filter(x => !x.activa);
  const falta = (id: string) => { const x = de(id); return !x ? '' : x.provisorio ? 'código novo por usar' : x.acesso ? '' : x.convite ? 'convite por abrir' : 'sem acesso'; };
  const existe = p && v.s.pessoas[p.id], abertas = p ? Object.values(v.s.trabalhos).flatMap(tarefas).filter(x => x.resp === p.id && porAcabar(x)).length : 0;
  return <><div class="cabeca"><h1>Pessoas</h1><button class="botao" onClick={() => setP({ id: uuid(), nome: '', papel: 'tecnico', cargo: '', equipa: '', activa: true })}><Plus size={16} />Nova pessoa</button></div>{!p && a.erro}
    <ul class="simples">{ordem.filter(x => x.activa).map(x => <li key={x.id}><button onClick={() => setP({ ...x })}><Avatar id={x.id} /><div><strong>{x.nome}</strong><span>{[x.cargo || PAPEIS[x.papel], x.posicao, falta(x.id)].filter(Boolean).join(' · ')}</span></div><ChevronRight size={16} /></button></li>)}</ul>
    {fora.length > 0 && <div class="expandidos"><Expandir titulo="Removidas" n={fora.length}><ul class="simples">{fora.map(x => <li key={x.id} class="com-x"><div><strong>{x.nome}</strong></div><button class="botao claro" onClick={() => a.fazer(() => agir('pessoa.guardada', { pessoa: { ...x, activa: true } }))}>Repor</button></li>)}</ul></Expandir></div>}
    {p && <Janela titulo={existe ? p.nome || existe.nome : 'Nova pessoa'} fechar={() => setP(null)}>{existe && <Perfil key={p.id} id={p.id} />}<form onSubmit={e => { e.preventDefault(); const nova = !existe; a.fazer(() => agir('pessoa.guardada', { pessoa: { ...p, nome: p.nome.trim(), contacto: existe ? existe.contacto : p.contacto } }), () => { if (!nova) setP(null); }); }}>
      <label>Nome<input value={p.nome} required maxLength={80} onInput={e => setP({ ...p, nome: e.currentTarget.value })} /></label>
      <label>O que pode fazer<select value={p.papel} onChange={e => setP({ ...p, papel: e.currentTarget.value as Papel })}>{Object.entries(PAPEIS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><small>{FAZ[p.papel]}</small></label>
      <Expandir titulo="Função e posição (opcional)"><label>Função<input value={p.cargo} maxLength={80} placeholder="Ex.: Marceneiro, Designer" onInput={e => setP({ ...p, cargo: e.currentTarget.value })} /></label>
        <label>Posição<input value={p.posicao ?? ''} maxLength={80} placeholder="Ex.: Chefe de equipa, Ajudante" onInput={e => setP({ ...p, posicao: e.currentTarget.value })} /></label>
        <label>Equipa<input value={p.equipa} maxLength={80} onInput={e => setP({ ...p, equipa: e.currentTarget.value })} /></label>
        <label>Tarefas em curso ao mesmo tempo<input type="number" min={1} max={20} value={p.limite ?? LIMITE_CURSO} onInput={e => setP({ ...p, limite: e.currentTarget.valueAsNumber || undefined })} /></label></Expandir>{a.erro}<button class="botao cheio">Guardar</button></form>
      {existe && <><Expandir key={p.id + 'a'} titulo="Acesso e telemóvel" aberto={!de(p.id)?.acesso}><Acessos p={existe} a={de(p.id)} mudou={carregar} /></Expandir>
        {p.id !== v.eu!.id && <Remover oque={existe.nome} verbo="Remover pessoa" titulo={`Remover ${existe.nome}?`} aviso={`Perde logo o acesso. O histórico fica.${abertas ? ` Tem ${abertas === 1 ? '1 tarefa' : `${abertas} tarefas`} por acabar: passe-as a outra pessoa.` : ''}`} accao={() => agir('pessoa.guardada', { pessoa: { ...existe, activa: false } })} depois={() => setP(null)} />}</>}</Janela>}</>;
}
