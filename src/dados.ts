import { useLayoutEffect, useState } from 'preact/hooks';
import { aplicar, estadoVazio, validar } from '../partilhado/estado.ts';
import { MAX_FICHEIRO, tipoFicheiro } from '../partilhado/ficheiro.ts';
import type { Leituras } from '../partilhado/conversa.ts';
import type { Estado, Ficheiro, Evento, Papel, Pessoa } from '../partilhado/tipos.ts';

/** randomUUID só existe em ligações seguras; nos testes por Wi-Fi (http) usa-se getRandomValues. */
export function uuid(): string {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// ---------- armazenamento no telemóvel ----------
let bd: IDBDatabase;
const abrir = () => new Promise<void>((ok, falha) => {
  const p = indexedDB.open('mqs-operacoes', 1);
  p.onupgradeneeded = () => {
    p.result.createObjectStore('conf', { keyPath: 'seq' });
    p.result.createObjectStore('fila', { autoIncrement: true });
    p.result.createObjectStore('fotos', { keyPath: 'id' });
    p.result.createObjectStore('recusados', { keyPath: 'id' });
    p.result.createObjectStore('meta');
  };
  p.onsuccess = () => { bd = p.result; ok(); }; p.onerror = () => falha(p.error);
});
type Loja = 'conf' | 'fila' | 'fotos' | 'recusados' | 'meta';
const pedir = <T>(r: IDBRequest<T>) => new Promise<T>((ok, falha) => { r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); });
const tudo = <T>(l: Loja) => pedir<T[]>(bd.transaction(l).objectStore(l).getAll());
const mudar = (lojas: Loja[], fn: (l: (n: Loja) => IDBObjectStore) => void) => new Promise<void>((ok, falha) => {
  const t = bd.transaction(lojas, 'readwrite'); fn(n => t.objectStore(n));
  t.oncomplete = () => ok(); t.onerror = t.onabort = () => falha(t.error);
});

// ---------- estado em memória ----------
export interface Recusado { id: string; ev: Evento; erro: string }
export interface Vista { pronto: boolean; s: Estado; eu: Pessoa | null; online: boolean; porEnviar: number; fotosPorEnviar: number; recusados: Recusado[]; exemplo: boolean; versao: number; sessao: Sessao | null; contactos: Record<string, string>; leituras: Leituras; lidas: Record<string, number> }
export interface Sessao { eu: string | null; exemplo: boolean; endereco: string | null; configurar: 'aqui' | 'outro' | null; admins: { id: string; nome: string }[]; demo: { pessoa: string; nome: string; papel: Papel; cargo: string; telefone: string; segredo: string }[] }
let conf: Evento[] = [], fila: Evento[] = [], base = '', euId = '', ambito = '', todosRecusados: Recusado[] = [];
/** Num telemóvel partilhado, a fila pode ter registos de outra pessoa. Esses esperam que ela volte a entrar. */
const minha = () => fila.filter(e => e.pessoa === euId);
const fotosLocais = new Map<string, string>();
/** Modelos e recados trazidos antes, para abrirem sem rede. Saem quando a pessoa sai. */
const trazidos = new Map<string, string>();
export let vista: Vista = { pronto: false, s: estadoVazio(), eu: null, online: true, porEnviar: 0, fotosPorEnviar: 0, recusados: [], exemplo: false, versao: 0, sessao: null, contactos: {}, leituras: {}, lidas: {} };
/** O que se viu neste aparelho e o servidor ainda pode não saber. */
let vistos: Record<string, number> = {};
const ouvintes = new Set<() => void>();
function publicar(m: Partial<Vista> = {}) {
  vista = { ...vista, ...m, porEnviar: minha().length, recusados: todosRecusados.filter(r => r.ev.pessoa === euId), versao: vista.versao + 1 };
  vista.eu = vista.s.pessoas[euId]?.activa ? vista.s.pessoas[euId] : null;
  ouvintes.forEach(f => f());
}
function refazer() {
  const s = estadoVazio();
  for (const e of conf) aplicar(s, e);
  // O que ainda não foi enviado aparece por cima do que o servidor já confirmou.
  for (const e of minha()) if (!validar(s, e)) aplicar(s, e, true);
  return s;
}
export function useVista() {
  const [visto, set] = useState(vista.versao);
  // Os dados podem chegar antes de o ecrã começar a ouvir: por isso compara a versão ao ligar.
  useLayoutEffect(() => { const f = () => set(vista.versao); ouvintes.add(f); if (visto !== vista.versao) f(); return () => { ouvintes.delete(f); }; }, []);
  return vista;
}
// ---------- entrada e saída ----------
/** Pedido de acesso. Devolve o motivo se for recusado. */
export async function pedirAcesso(caminho: string, dados: unknown): Promise<string | null> {
  try {
    const r = await pedido(caminho, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(dados) }), d = await r.json();
    if (!r.ok) return d.erro ?? 'Não foi possível entrar.';
    if (d.convite) { location.hash = `#/convite/${d.convite}`; return null; }
    if (d.eu) await assumir(d.eu);
    return null;
  } catch { return 'Sem ligação ao sistema. Verifique a rede e tente outra vez.'; }
}
export async function ler<T>(caminho: string, dados?: unknown): Promise<T | { erro: string }> {
  try { return await (await pedido(caminho, dados ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(dados) } : {})).json(); }
  catch { return { erro: 'Sem ligação ao sistema.' }; }
}
async function assumir(id: string) {
  if (id !== euId) await limparVista();
  euId = id; await mudar(['meta'], l => { l('meta').put(id, 'eu'); });
  publicar({ s: refazer(), online: true });
  await sincronizar();
}
/** Retira do aparelho o que a pessoa podia ver. O que ainda não foi enviado fica guardado. */
async function limparVista() {
  conf = []; ambito = ''; euId = ''; vista.contactos = {}; vista.leituras = {}; vista.lidas = {}; vistos = {}; vivo?.close(); vivo = null; trazidos.forEach(u => URL.revokeObjectURL(u)); trazidos.clear();
  // Ficam só os ficheiros que ainda esperam por rede para seguir.
  const porIr = new Set((await tudo<{ id: string }>('fotos')).map(f => f.id));
  for (const [id, u] of fotosLocais) if (!porIr.has(id)) { URL.revokeObjectURL(u); fotosLocais.delete(id); }
  await mudar(['conf', 'meta'], l => { l('conf').clear(); l('meta').delete('eu'); l('meta').delete('ambito'); l('meta').delete('contactos'); l('meta').delete('leituras'); });
  if ('caches' in window) await caches.delete('mqs-fotos-2');
}
async function verSessao() {
  const s = await (await pedido('/api/sessao')).json() as Sessao;
  if (s.eu !== (euId || null)) { if (s.eu) { await limparVista(); euId = s.eu; await mudar(['meta'], l => { l('meta').put(s.eu, 'eu'); }); } else if (euId) await limparVista(); }
  await mudar(['meta'], l => { l('meta').put(s.exemplo, 'exemplo'); });
  publicar({ sessao: s, exemplo: s.exemplo, online: true, s: refazer() });
}
export async function sair(): Promise<string | null> {
  try { if (!(await pedido('/api/sair', { method: 'POST' })).ok) throw new Error(); } catch { return 'Para sair é preciso rede.'; }
  await limparVista(); await verSessao().catch(() => {}); publicar({ s: refazer() }); return null;
}

/** Regista uma acção: valida, guarda no telemóvel e só depois tenta enviar. Devolve o motivo se for recusada. */
/** Diz se a pessoa pode fazer uma acção, para só mostrar botões que funcionam. */
export const pode = (tipo: string, dados: any) => !validar(vista.s, { id: 'ver-se-pode', tipo, pessoa: euId, hora: new Date().toISOString(), dados });
export async function agir(tipo: string, dados: any, fotos: Foto[] = [], quem = euId): Promise<string | null> {
  const imagens = tipo.startsWith('doc.') ? [] : fotos.filter(f => !f.som), som = fotos.find(f => f.som);
  const ev: Evento = { id: uuid(), tipo, pessoa: quem, hora: new Date().toISOString(), dados: { ...dados, ...(imagens.length ? { fotos: imagens.map(f => f.id) } : {}), ...(som ? { audio: som.id } : {}) } };
  const erro = validar(vista.s, ev);
  if (erro) return erro;
  try {
    await mudar(['fila', 'fotos'], l => { l('fila').add(ev); fotos.forEach(f => l('fotos').put({ id: f.id, blob: f.blob, som: !!f.som, doc: !!f.doc })); });
  } catch { return 'Não foi possível guardar neste telemóvel. Liberte espaço e tente outra vez.'; }
  fotos.forEach(f => fotosLocais.set(f.id, f.url));
  fila.push(ev); aplicar(vista.s, ev, true);
  publicar({ fotosPorEnviar: vista.fotosPorEnviar + fotos.length });
  sincronizar();
  return null;
}

// ---------- conversas ----------
const visto = (t: string) => Math.max(vista.lidas[t] ?? 0, vistos[t] ?? 0);
export const porLer = (t: string) => { const n = visto(t); return vista.s.mensagens.filter(m => m.trabalhoId === t && m.pessoa !== euId && !m.retirada && (m.seq ?? 0) > n).length; };
export function verConversa(t: string) {
  const n = vista.s.mensagens.reduce((m, x) => x.trabalhoId === t && x.pessoa !== euId ? Math.max(m, x.seq ?? 0) : m, 0);
  if (n <= visto(t)) return;
  vistos = { ...vistos, [t]: n }; guardarLeituras(); publicar(); confirmar().catch(() => { /* segue quando houver rede */ });
}
const guardarLeituras = () => mudar(['meta'], l => { l('meta').put({ leituras: vista.leituras, lidas: vista.lidas, vistos }, 'leituras'); }).catch(() => {});
/** Diz ao servidor o que já chegou a este telemóvel e o que a pessoa já viu. É isso que acende os certos de quem escreveu. */
async function confirmar() {
  const recebido = vista.s.mensagens.reduce((m, x) => x.pessoa !== euId ? Math.max(m, x.seq ?? 0) : m, 0), v = Object.fromEntries(Object.entries(vistos).filter(([t, n]) => n > (vista.lidas[t] ?? 0)));
  if (recebido <= (vista.lidas[''] ?? 0) && !Object.keys(v).length) return;
  const quem = euId, r = await pedido('/api/leitura', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ recebido, vistos: v }) });
  if (r.ok && quem === euId) { vista.lidas = { ...vista.lidas, ...v, '': Math.max(recebido, vista.lidas[''] ?? 0) }; guardarLeituras(); }
}
/** Ligação aberta ao servidor: avisa no momento em que há novidades, sem esperar pela pergunta seguinte. */
let vivo: EventSource | null = null;
function ligarAoVivo() {
  if (!euId || (vivo && vivo.readyState !== EventSource.CLOSED)) return;
  vivo = new EventSource('/api/ao-vivo'); vivo.onmessage = () => { sincronizar(); };
}

// ---------- envio e recepção ----------
let aSincronizar = false, outraVez = false;
async function pedido(url: string, o: RequestInit = {}) {
  const r = await fetch(url, { ...o, signal: AbortSignal.timeout(/ficheiros/.test(url) ? 300000 : /fotos|sons/.test(url) ? 60000 : 15000) });
  return r;
}
export async function sincronizar(): Promise<void> {
  if (aSincronizar) { outraVez = true; return; }
  aSincronizar = true;
  try {
    if (!euId || !vista.sessao) { await verSessao(); if (!euId) return; }
    const quem = euId, minhas = () => euId === quem;
    let mudou = false;
    const r = await pedido(`/api/eventos?desde=${conf.at(-1)?.seq ?? 0}&ambito=${ambito}`);
    if (r.status === 401) { await verSessao(); return; }
    if (!r.ok) throw new Error();
    const d = await r.json();
    if (base && d.base !== base) {
      // O servidor passou a usar outra base de dados: o que estava por enviar não lhe pertence.
      const rec = fila.map(ev => ({ id: ev.id, ev, erro: 'O sistema passou a usar outra base de dados.' }));
      todosRecusados = [...todosRecusados, ...rec]; ambito = '';
      await mudar(['conf', 'fila', 'recusados', 'meta'], l => { l('conf').clear(); l('fila').clear(); rec.forEach(x => l('recusados').put(x)); l('meta').put(d.base, 'base'); l('meta').delete('ambito'); });
      conf = []; fila = []; base = d.base; outraVez = true;
      publicar({ s: refazer(), online: true });
      return;
    }
    if (!base) { base = d.base; await mudar(['meta'], l => { l('meta').put(base, 'base'); }); }
    if (!minhas()) return;
    mudou = await receber(d);
    if (JSON.stringify(d.contactos ?? {}) !== JSON.stringify(vista.contactos)) { vista.contactos = d.contactos ?? {}; await mudar(['meta'], l => { l('meta').put(vista.contactos, 'contactos'); }); mudou = true; }
    lerLeituras(d);
    if (minha().length) {
      const lote = minha().slice(0, 100);
      const p = await pedido('/api/eventos', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(lote) });
      if (!p.ok) throw new Error();
      const { respostas } = await p.json();
      const rec: Recusado[] = respostas.filter((x: any) => !x.ok).map((x: any) => ({ id: x.id, erro: x.erro, ev: lote.find(e => e.id === x.id)! }));
      if (rec.length) {
        await mudar(['recusados'], l => { rec.forEach(x => l('recusados').put(x)); });
        await tirarDaFila(new Set(rec.map(x => x.id)));
        todosRecusados = [...todosRecusados, ...rec]; mudou = true;
      }
      const n = await pedido(`/api/eventos?desde=${conf.at(-1)?.seq ?? 0}&ambito=${ambito}`);
      if (!n.ok || !minhas()) return;
      const dn = await n.json(); mudou = await receber(dn) || mudou; lerLeituras(dn);
      if (minha().length) outraVez = true;
    }
    const eraOffline = !vista.online;
    if (mudou || eraOffline || certosNovos) { certosNovos = false; publicar({ s: mudou ? refazer() : vista.s, online: true }); }
    ligarAoVivo(); await confirmar();
    // Primeiro o texto, que é leve. Só depois as fotografias.
    for (const f of await tudo<{ id: string; blob: Blob; som?: boolean; doc?: boolean }>('fotos')) {
      const p = await pedido(`/api/${f.doc ? 'ficheiros' : f.som ? 'sons' : 'fotos'}/${f.id}`, { method: 'PUT', body: f.blob });
      // Um ficheiro recusado por inválido não pode prender os seguintes.
      if (!p.ok && p.status !== 400) throw new Error();
      await mudar(['fotos'], l => { l('fotos').delete(f.id); });
      publicar({ fotosPorEnviar: Math.max(0, vista.fotosPorEnviar - 1) });
    }
    await trazer();
  } catch { if (vista.online) publicar({ online: false }); outraVez = false; }
  finally { aSincronizar = false; if (outraVez) { outraVez = false; sincronizar(); } }
}
/** Traz já as imagens e a voz das tarefas por fazer de quem está no terreno. */
async function trazer() {
  if (vista.eu?.papel !== 'tecnico') return;
  const quem = euId, minhasT = Object.values(vista.s.trabalhos).filter(t => t.estado === 'activo').flatMap(t => t.etapas.flatMap(e => e.tarefas)).filter(x => x.resp === euId && !['pronta', 'verificada'].includes(x.estado));
  let novo = false;
  for (const [id, som] of minhasT.flatMap(x => [...x.referencias.map(r => [r, false] as const), ...(x.audio ? [[x.audio, true] as const] : [])])) {
    if (trazidos.has(id) || fotosLocais.has(id)) continue;
    const r = await pedido(som ? urlSom(id) : urlFoto(id)); if (!r.ok) continue;
    const b = await r.blob(); if (euId !== quem) return;
    trazidos.set(id, URL.createObjectURL(b)); novo = true;
  }
  if (novo) publicar();
}
async function tirarDaFila(ids: Set<string>) {
  await new Promise<void>((ok, falha) => {
    const t = bd.transaction('fila', 'readwrite'), c = t.objectStore('fila').openCursor();
    c.onsuccess = () => { const x = c.result; if (x) { if (ids.has(x.value.id)) x.delete(); x.continue(); } };
    t.oncomplete = () => ok(); t.onerror = () => falha(t.error);
  });
  fila = fila.filter(e => !ids.has(e.id));
}
let certosNovos = false;
function lerLeituras(d: { leituras?: Leituras; lidas?: Record<string, number> }) {
  const l = d.leituras ?? {}, m = d.lidas ?? {};
  if (JSON.stringify([l, m]) === JSON.stringify([vista.leituras, vista.lidas])) return;
  vista.leituras = l; vista.lidas = m; certosNovos = true; guardarLeituras();
}
async function receber(d: { eventos: Evento[]; refazer: boolean; ambito: string }) {
  if (d.refazer) {
    // O que esta pessoa pode ver mudou: a cópia local é substituída por inteiro.
    await mudar(['conf', 'meta'], l => { l('conf').clear(); d.eventos.forEach(e => l('conf').put(e)); l('meta').put(d.ambito, 'ambito'); });
    conf = d.eventos; ambito = d.ambito;
    const ids = new Set(conf.map(e => e.id)); if (fila.some(e => ids.has(e.id))) await tirarDaFila(ids);
    return true;
  }
  let novos = d.eventos;
  const ult = conf.at(-1)?.seq ?? 0; novos = novos.filter(e => e.seq! > ult);
  if (!novos.length) return false;
  await mudar(['conf'], l => { novos.forEach(e => l('conf').put(e)); });
  conf.push(...novos);
  const ids = new Set(novos.map(e => e.id));
  if (fila.some(e => ids.has(e.id))) await tirarDaFila(ids);
  return true;
}
export async function esquecerRecusado(id: string) {
  await mudar(['recusados'], l => { l('recusados').delete(id); });
  todosRecusados = todosRecusados.filter(x => x.id !== id); publicar();
}

export async function iniciar() {
  await abrir();
  const [c, f, fotos, rec, b, eu, amb, ex, cont, lei] = await Promise.all([
    tudo<Evento>('conf'), tudo<Evento>('fila'), tudo<{ id: string; blob: Blob }>('fotos'), tudo<Recusado>('recusados'),
    pedir(bd.transaction('meta').objectStore('meta').get('base')), pedir(bd.transaction('meta').objectStore('meta').get('eu')), pedir(bd.transaction('meta').objectStore('meta').get('ambito')), pedir(bd.transaction('meta').objectStore('meta').get('exemplo')), pedir(bd.transaction('meta').objectStore('meta').get('contactos')), pedir(bd.transaction('meta').objectStore('meta').get('leituras')),
  ]);
  conf = c; fila = f; base = b ?? ''; euId = eu ?? ''; ambito = amb ?? ''; todosRecusados = rec; vista.exemplo = !!ex; vista.contactos = cont ?? {}; vista.leituras = lei?.leituras ?? {}; vista.lidas = lei?.lidas ?? {}; vistos = lei?.vistos ?? {};
  fotos.forEach(x => fotosLocais.set(x.id, URL.createObjectURL(x.blob)));
  if (conf.length && euId) publicar({ pronto: true, s: refazer(), fotosPorEnviar: fotos.length });
  await sincronizar();
  publicar({ pronto: true, s: refazer(), fotosPorEnviar: (await tudo('fotos')).length });
  navigator.storage?.persist?.();
  addEventListener('online', () => sincronizar());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
  // Com a página por trás de outra, continua a perguntar, mas menos vezes, para o aviso poder tocar.
  let volta = 0; setInterval(() => { if (!document.hidden || ++volta % 4 === 0) sincronizar(); }, 15000);
}

// ---------- fotografias ----------
/** Fotografia ou, com `som`, gravação de voz. */
export interface Foto { id: string; blob: Blob; url: string; som?: boolean; doc?: boolean }
/** Reduz a 1600 px e converte para JPEG antes de guardar. */
export async function prepararFoto(f: File, lado = 1600): Promise<Foto> {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob>((ok, falha) => c.toBlob(b => b ? ok(b) : falha(new Error()), 'image/jpeg', 0.72));
    return { id: uuid(), blob, url: URL.createObjectURL(blob) };
  } finally { URL.revokeObjectURL(url); }
}
export const urlFoto = (id: string) => trazidos.get(id) ?? (id.startsWith('ex:') ? `/exemplo/${id.slice(3)}` : fotosLocais.get(id) ?? `/api/fotos/${id}`);
export const urlSom = (id: string) => trazidos.get(id) ?? fotosLocais.get(id) ?? `/api/sons/${id}`;
export const urlFicheiro = (id: string) => id.startsWith('ex:') ? `/exemplo/${id.slice(3)}` : fotosLocais.get(id) ?? `/api/ficheiros/${id}`;
/** Prepara um ficheiro para o projecto: reduz as imagens e confirma que o resto é mesmo PDF ou CAD. */
export async function prepararFicheiro(f: File): Promise<{ foto: Foto; ficheiro: Ficheiro } | { erro: string }> {
  const nome = f.name.slice(-160) || 'ficheiro';
  if (f.type.startsWith('image/') && !/\.(dwg|dxf)$/i.test(nome)) {
    try { const foto = await prepararFoto(f); return { foto, ficheiro: { id: foto.id, nome, ext: 'jpg', tam: foto.blob.size } }; } catch { return { erro: `"${nome}" não abriu. Guarde a imagem em JPG ou PNG.` }; }
  }
  if (f.size > MAX_FICHEIRO) return { erro: `"${nome}" tem ${Math.ceil(f.size / 1048576)} MB. O máximo é 10 MB.` };
  const ext = tipoFicheiro(new Uint8Array(await f.slice(0, 4096).arrayBuffer()));
  if (!ext) return { erro: `"${nome}" não serve. Use imagem, PDF, DWG, DXF ou SKP.` };
  const id = uuid(), blob = new Blob([f], { type: ext === 'pdf' ? 'application/pdf' : 'application/octet-stream' });
  return { foto: { id, blob, url: URL.createObjectURL(blob), doc: true }, ficheiro: { id, nome, ext, tam: f.size } };
}
