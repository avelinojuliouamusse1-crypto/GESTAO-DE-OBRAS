import { useState } from 'preact/hooks';
import { AlertTriangle, Camera, Check, CheckCheck, ChevronRight, CloudOff, Ellipsis, Lock, MessageCircle, Mic, Play, X } from 'lucide-preact';
import { LerAlto } from '../som.tsx';
import type { Papel } from '../../partilhado/tipos.ts';


/** Cada passo pede um toque num botão igual ao verdadeiro. Nada fica registado. */
interface Passo { titulo: string; texto: string; feito: string; Pratica: (p: { ok: () => void; feito: boolean }) => any }
const Cartao = ({ nome, onde, extra, ok }: { nome: string; onde: string; extra?: any; ok: () => void }) => <button type="button" class="cartao-t" onClick={ok}><span><strong>{nome}</strong><span>{onde}</span>{extra}</span><ChevronRight /></button>;
const REMOVER: Passo = { titulo: 'Enganou-se? Remova', texto: 'O que se junta também se remove. Toque no X da tarefa a mais.', feito: 'Removida. Um trabalho inteiro também se remove, e pode ser reposto.',
  Pratica: ({ ok, feito }) => <ul class="lista-t"><li>Montar armários</li>{!feito && <li>Montar armários<button type="button" class="so-icone" aria-label="Remover tarefa repetida" onClick={ok}><X size={16} /></button></li>}</ul> };
const CONVERSAR: Passo = { titulo: 'Conversar', texto: 'O botão redondo abre a conversa do trabalho.', feito: 'Um certo: enviada. Dois: recebida. Dois verdes: vista.',
  Pratica: ({ ok, feito }) => feito ? <span class="visto"><CheckCheck size={22} />Vista</span> : <button type="button" class="manda" aria-label="Conversa" onClick={ok}><MessageCircle size={24} /></button> };
const TERRENO: Passo[] = [
  { titulo: 'Começar', texto: 'Chegou à obra? Toque no botão verde.', feito: 'O chefe já sabe que começou.', Pratica: ({ ok }) => <button type="button" class="b-t alto bom" onClick={ok}><Play size={34} />Começar</button> },
  { titulo: 'Mostrar', texto: 'Tire uma foto do trabalho.', feito: 'A foto foi enviada. Não precisa de escrever.', Pratica: ({ ok, feito }) => feito ? <span class="mini"><img src="/exemplo/cozinha-ilha.webp" alt="Fotografia de exemplo" /></span> : <button type="button" class="b-t escuro" onClick={ok}><Camera size={29} />Enviar foto</button> },
  { titulo: 'Falar', texto: 'Toque, fale e envie. Como um áudio de WhatsApp.', feito: 'Quando o chefe ouvir, aparece o visto.', Pratica: ({ ok, feito }) => feito ? <span class="visto"><CheckCheck size={22} />Ouvido</span> : <button type="button" class="b-t escuro" onClick={ok}><Mic size={29} />Falar</button> },
  { titulo: 'Pedir ajuda', texto: 'Falta material? Algo está mal? Toque no vermelho.', feito: 'Escolha a figura do problema. O chefe recebe logo.', Pratica: ({ ok }) => <button type="button" class="b-t mau" onClick={ok}><AlertTriangle size={27} />Tenho problema</button> },
  CONVERSAR,
  { titulo: 'Terminar', texto: 'Acabou? Toque aqui e tire a última foto.', feito: 'O chefe vê a foto e confirma.', Pratica: ({ ok }) => <button type="button" class="b-t alto bom" onClick={ok}><Check size={36} />Terminar</button> },
  { titulo: 'Sem internet', texto: 'Continue a trabalhar. Não feche a página.', feito: 'O telemóvel envia tudo quando houver rede.', Pratica: ({ ok, feito }) => feito ? <span class="visto"><CheckCheck size={22} />Enviado</span> : <button type="button" class="b-t claro" onClick={ok}><CloudOff size={26} />Sem rede. Toque aqui</button> },
];
const COORDENACAO: Passo[] = [
  { titulo: 'Crie um trabalho', texto: 'Escolha o tipo. As etapas e as datas aparecem já feitas.', feito: 'Depois só faltam o nome e o cliente.', Pratica: ({ ok }) => <div class="linha">{['Mobiliário', 'Tecto falso', 'Remodelação'].map(x => <button type="button" class="botao claro" key={x} onClick={ok}>{x}</button>)}</div> },
  { titulo: 'Escolha quem faz', texto: 'Em Atribuir, toque na pessoa e marque as tarefas.', feito: 'Pode dar várias de uma vez. Aparecem no telemóvel dessa pessoa.', Pratica: ({ ok }) => <div class="linha">{['Gil', 'Hélio'].map(x => <button type="button" class="botao claro" key={x} onClick={ok}>{x}</button>)}</div> },
  { titulo: 'Mostre como deve ficar', texto: 'Junte uma fotografia à tarefa. Vale mais do que um texto.', feito: 'Também pode escrever poucas linhas ou explicar por voz.', Pratica: ({ ok, feito }) => feito ? <span class="mini"><img src="/exemplo/cozinha-ilha.webp" alt="Fotografia de exemplo" /></span> : <button type="button" class="botao claro" onClick={ok}><Camera size={16} />Juntar fotografia</button> },
  { titulo: 'Ouça os recados', texto: 'Quem está na obra pode falar em vez de escrever.', feito: 'A pessoa vê que o recado foi ouvido.', Pratica: ({ ok }) => <button type="button" class="botao claro" onClick={ok}><Check size={16} />Já ouvi</button> },
  CONVERSAR,
  { titulo: 'Verifique o que está pronto', texto: 'Veja a fotografia e decida.', feito: 'Ao devolver, escreve o que falta corrigir. Ninguém verifica o próprio trabalho.', Pratica: ({ ok }) => <><span class="mini"><img src="/exemplo/cozinha-ilha.webp" alt="Fotografia de exemplo" /></span><div class="linha"><button type="button" class="botao" onClick={ok}><Check size={16} />Está bem feito</button><button type="button" class="botao claro" onClick={ok}>Devolver</button></div></> },
  { titulo: 'Veja tudo num quadro', texto: 'Em Trabalhos, Quadro, arraste uma tarefa ou toque nos três pontos.', feito: 'O sistema só aceita mudanças permitidas e diz porquê quando recusa.', Pratica: ({ ok, feito }) => <button type="button" class="cartao-t" onClick={ok}><span><strong>Montar armários</strong><span>{feito ? 'Em curso' : 'Por fazer'}</span></span><Ellipsis /></button> },
  { titulo: 'Trate dos problemas', texto: 'Aparecem no topo do seu ecrã. Diga que já está a tratar.', feito: 'Quando acabar, toque em Resolvido e escreva a solução.', Pratica: ({ ok }) => <div class="problema"><strong>Falta material</strong><button type="button" class="botao claro" onClick={ok}>Estou a tratar</button></div> },
  REMOVER,
];
const DIRECCAO: Passo[] = [
  { titulo: 'Veja o que precisa de si', texto: 'O painel mostra só os trabalhos parados ou atrasados. Toque num para saber porquê.', feito: 'Chega à etapa, à tarefa e à fotografia.', Pratica: ({ ok }) => <Cartao nome="Tampo de granito" onde="Peça danificada. À espera do fornecedor" extra={<span class="selo preto"><Lock size={14} />Bloqueado</span>} ok={ok} /> },
  { titulo: 'Abra o resto com a seta', texto: 'O que é secundário está guardado. Toque na seta para abrir.', feito: 'Volte a tocar para fechar.', Pratica: ({ ok, feito }) => <div class="expandir"><button type="button" class={`abre-t ${feito ? 'aberta' : ''}`} aria-expanded={feito} onClick={ok}><ChevronRight size={16} />Calendário</button>{feito && <p class="dica">Aqui aparecem as entregas e os prazos.</p>}</div> },
  { titulo: 'Dê acesso à equipa', texto: 'Em Mais, Pessoas, junte cada pessoa e crie um convite.', feito: 'A pessoa abre o convite e escolhe o seu código.', Pratica: ({ ok }) => <button type="button" class="botao claro" onClick={ok}>Criar convite</button> },
  { titulo: 'Partilhe o resumo', texto: 'O Relatório junta a semana numa página.', feito: 'Também pode imprimir ou guardar em PDF.', Pratica: ({ ok }) => <button type="button" class="botao claro" onClick={ok}><MessageCircle size={16} />Enviar por WhatsApp</button> },
  REMOVER,
];
const PROJECTO: Passo[] = [
  { titulo: 'O mais urgente vem primeiro', texto: 'Os projectos aparecem em imagens. O motivo está escrito em cada um.', feito: 'Abre a ficha do cliente, os documentos e as suas tarefas.', Pratica: ({ ok }) => <button type="button" class="proj" onClick={ok}><img src="/exemplo/movel-tv.webp" alt="" /><span class="motivo n3"><AlertTriangle size={14} />Cliente pediu alteração</span><span class="leg"><strong>Sala e hall</strong><span>Cliente exemplo</span></span></button> },
  { titulo: 'Junte só o que existe', texto: 'Visita, referências, apresentação, CAD, proposta ou alterações. Tudo é opcional.', feito: 'Aceita imagem, PDF, DWG, DXF e SKP, até 10 MB.', Pratica: ({ ok }) => <button type="button" class="botao claro" onClick={ok}>Projecto CAD</button> },
  CONVERSAR,
  { titulo: 'Peça a aprovação', texto: 'Enquanto trabalha, fica "Em curso". Quando estiver pronto, peça.', feito: 'Fica "Pendente". A coordenação aprova e recebe um aviso.', Pratica: ({ ok }) => <button type="button" class="botao" onClick={ok}>Pedir aprovação</button> },
];
export const passosDe = (p: Papel) => p === 'tecnico' ? TERRENO : p === 'projectista' ? PROJECTO : p === 'coordenador' ? COORDENACAO : DIRECCAO;

export function Tutorial({ papel, fim }: { papel: Papel; fim: () => void }) {
  const passos = passosDe(papel), [i, setI] = useState(0), [feitos, setFeitos] = useState<Set<number>>(new Set()), p = passos[i], feito = feitos.has(i), ultimo = i === passos.length - 1;
  return <section class={`tutorial ${papel === 'tecnico' ? 'simples-t' : ''}`} aria-labelledby="t-titulo">
    <div class="cabeca"><span class="sub">Passo {i + 1} de {passos.length}</span><button type="button" class="ligacao" onClick={fim}>Saltar</button></div>
    <div class="pontos" aria-hidden="true">{passos.map((_, k) => <i key={k} class={k <= i ? 'ja' : ''} />)}</div>
    <div aria-live="polite"><h1 id="t-titulo">{p.titulo}</h1><p>{p.texto}</p></div>
    {papel === 'tecnico' && <LerAlto key={i} texto={`${p.titulo}. ${p.texto}`} />}
    <div class="pratica" key={i}><p.Pratica feito={feito} ok={() => setFeitos(new Set(feitos).add(i))} /></div>
    <p class={`feito ${feito ? '' : 'nada'}`} role="status">{feito && <><Check size={16} />{p.feito}</>}</p>
    <div class="linha">{i > 0 && <button type="button" class="botao claro" onClick={() => setI(i - 1)}>Anterior</button>}<button type="button" class={`botao cheio ${feito ? '' : 'claro'}`} onClick={() => ultimo ? fim() : setI(i + 1)}>{ultimo ? 'Começar a usar' : 'Seguinte'}</button></div>
    <p class="dica">Isto é um treino. Nada fica registado.</p></section>;
}
