import { useEffect, useRef, useState } from 'preact/hooks';
import { Check, Loader, Mic, Pause, Play, Volume2, X } from 'lucide-preact';
import { tipoSom } from '../partilhado/som.ts';
import { urlSom, uuid, type Foto } from './dados.ts';

const MAX = 120, relogio = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/** O navegador só abre o microfone em endereço seguro (https). Sem ele, usa-se o gravador do telemóvel. */
export const gravaAqui = () => isSecureContext && !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window;

let aTocar: (() => void) | null = null;
/** Botão que toca uma gravação. Só uma toca de cada vez. */
export function Som({ id, nome = 'Ouvir', grande }: { id: string; nome?: string; grande?: boolean }) {
  const [e, setE] = useState<'parado' | 'abre' | 'toca' | 'falta'>('parado'), a = useRef<HTMLAudioElement | null>(null);
  const parar = () => { a.current?.pause(); setE('parado'); };
  useEffect(() => () => { a.current?.pause(); }, []);
  const tocar = async () => {
    if (e === 'toca') return parar();
    aTocar?.(); window.speechSynthesis?.cancel(); setE('abre');
    try {
      if (!a.current) {
        let u = urlSom(id);
        if (!u.startsWith('blob:')) { const r = await fetch(u); if (!r.ok) throw new Error(); u = URL.createObjectURL(await r.blob()); }
        a.current = new Audio(u); a.current.onended = () => setE('parado');
      }
      a.current.currentTime = 0; await a.current.play(); aTocar = parar; setE('toca');
    } catch { a.current = null; setE('falta'); }
  };
  const I = e === 'toca' ? Pause : e === 'abre' ? Loader : Play;
  return <button type="button" class={grande ? 'botao claro ouvir' : 'som'} onClick={tocar} aria-label={e === 'toca' ? 'Parar' : nome}><I size={grande ? 26 : 20} />{e === 'falta' ? 'Não abriu. Tocar outra vez' : e === 'toca' ? 'Parar' : nome}</button>;
}

function vozes() { try { return speechSynthesis.getVoices().filter(v => /^pt/i.test(v.lang)); } catch { return []; } }
/** Lê o ecrã em voz alta com a voz do próprio telemóvel. Não aparece se ele não tiver voz em português. */
export function LerAlto({ texto, icone }: { texto: string; icone?: boolean }) {
  const [tem, setTem] = useState(vozes().length > 0), [fala, setFala] = useState(false);
  useEffect(() => { if (!('speechSynthesis' in window)) return; const f = () => setTem(vozes().length > 0); speechSynthesis.addEventListener?.('voiceschanged', f); return () => { speechSynthesis.removeEventListener?.('voiceschanged', f); speechSynthesis.cancel(); }; }, []);
  useEffect(() => { if (tem) { speechSynthesis.cancel(); setFala(false); } }, [texto]);
  if (!tem) return null;
  const ler = () => {
    speechSynthesis.cancel(); if (fala) return setFala(false);
    aTocar?.(); const l = vozes(), u = new SpeechSynthesisUtterance(texto);
    u.voice = l.find(v => v.lang.replace('_', '-') === 'pt-PT') ?? l[0]; u.lang = u.voice.lang; u.rate = .9; u.onend = u.onerror = () => setFala(false);
    speechSynthesis.speak(u); setFala(true);
  };
  return <button type="button" class={icone ? 'so-icone voz' : 'botao claro ouvir'} aria-label={fala ? 'Parar de ler' : 'Ouvir'} onClick={ler}>{fala ? <Pause size={22} /> : <Volume2 size={22} />}{!icone && (fala ? 'Parar' : 'Ouvir')}</button>;
}

async function deFicheiro(f: File): Promise<Foto | string> {
  if (f.size > 6e6) return 'A gravação é muito grande. Grave uma mais curta.';
  const tipo = tipoSom(new Uint8Array(await f.slice(0, 16).arrayBuffer()));
  const mau = 'Esta gravação não abre aqui. Tente outra vez ou ligue.';
  if (!tipo) return mau;
  const blob = new Blob([f], { type: tipo }), url = URL.createObjectURL(blob);
  const abre = await new Promise<boolean>(ok => { const x = new Audio(); x.onloadedmetadata = () => ok(true); x.onerror = () => ok(false); setTimeout(() => ok(false), 5000); x.src = url; });
  return abre ? { id: uuid(), blob, url, som: true } : mau;
}
/** Botão de gravar. Começa logo; ao confirmar, entrega a gravação. */
export function Gravar({ pronto, classe, children }: { pronto: (s: Foto) => void; classe: string; children: any }) {
  const [seg, setSeg] = useState<number | null>(null), [erro, setErro] = useState(''), r = useRef<{ m: MediaRecorder; fim: (ok: boolean) => void } | null>(null);
  useEffect(() => () => r.current?.fim(false), []);
  useEffect(() => { if (seg === null) return; if (seg >= MAX) return r.current?.fim(true); const t = setTimeout(() => setSeg(seg + 1), 1000); return () => clearTimeout(t); }, [seg]);
  const comecar = async () => {
    setErro(''); aTocar?.(); window.speechSynthesis?.cancel();
    let s: MediaStream;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return setErro('O microfone está fechado. Autorize-o no telemóvel e tente outra vez.'); }
    const tipo = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4'].find(x => MediaRecorder.isTypeSupported(x)), m = new MediaRecorder(s, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 32000 }), p: Blob[] = [];
    let quer = false;
    m.ondataavailable = e => { if (e.data.size) p.push(e.data); };
    m.onstop = () => { s.getTracks().forEach(t => t.stop()); if (!quer || !p.length) return; const blob = new Blob(p, { type: m.mimeType.split(';')[0] }); pronto({ id: uuid(), blob, url: URL.createObjectURL(blob), som: true }); };
    r.current = { m, fim: ok => { quer = ok; r.current = null; setSeg(null); if (m.state !== 'inactive') m.stop(); } };
    m.start(); setSeg(0);
  };
  return <>{gravaAqui() ? <button type="button" class={classe} onClick={comecar}>{children}</button>
    : <label class={classe}>{children}<input type="file" accept="audio/*" capture="user" onChange={async e => { const alvo = e.currentTarget, f = alvo.files?.[0]; if (!f) return; const x = await deFicheiro(f); alvo.value = ''; if (typeof x === 'string') setErro(x); else { setErro(''); pronto(x); } }} /></label>}
    {erro && <p class="erro larga" role="alert">{erro}</p>}
    {seg !== null && <div class="ecra-voz" role="dialog" aria-label="A gravar"><span class="onda"><Mic size={56} /></span><strong role="timer">{relogio(seg)}</strong><p>Fale agora</p>
      <div><button type="button" class="b-t mau" onClick={() => r.current?.fim(false)}><X size={29} />Apagar</button><button type="button" class="b-t bom" onClick={() => r.current?.fim(true)}><Check size={29} />Enviar</button></div></div>}</>;
}
/** Voz dentro de um formulário: grava, ouve e retira antes de enviar. */
export function EscolherSom({ som, set, nome = 'Gravar voz' }: { som: Foto | null; set: (s: Foto | null) => void; nome?: string }) {
  return som ? <div class="linha som-pronto"><audio controls src={som.url} /><button type="button" class="so-icone" aria-label="Retirar gravação" onClick={() => set(null)}><X size={16} /></button></div>
    : <Gravar classe="botao claro inicio" pronto={set}><Mic size={18} />{nome}</Gravar>;
}
