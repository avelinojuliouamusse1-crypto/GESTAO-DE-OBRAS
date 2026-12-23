import { ler, pedirAcesso } from './dados.ts';

/** O navegador só deixa avisar com a aplicação fechada em endereço seguro (https) ou neste computador. */
export const podeAvisar = () => isSecureContext && 'Notification' in window && 'serviceWorker' in navigator;
export let ligado = false;
const chave = (x: string) => Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
/** Liga este aparelho aos avisos. Sem `pedir`, só renova o que a pessoa já autorizou. */
export async function ligarAvisos(pedir = false): Promise<boolean> {
  if (!podeAvisar()) return false;
  if ((pedir ? await Notification.requestPermission() : Notification.permission) !== 'granted') return false;
  try {
    const r = await navigator.serviceWorker.ready; if (!r.pushManager) return true;
    const d = await ler<{ chave: string }>('/api/push'); if ('erro' in d) return true;
    const s = await r.pushManager.getSubscription() ?? await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave(d.chave) });
    ligado = !await pedirAcesso('/api/push', { endpoint: s.endpoint });
  } catch { ligado = false; }
  return true;
}
/** Aplicação aberta mas por trás de outra: mostra o aviso do sistema, se o servidor não o fizer já. */
export async function avisoDoSistema(x: { titulo: string; texto: string; ligacao: string; urgente: boolean; tag: string }) {
  if (!document.hidden || ligado || !podeAvisar() || Notification.permission !== 'granted') return;
  const r = await navigator.serviceWorker.getRegistration(); r?.showNotification(x.titulo, { body: x.texto, icon: '/icone-192.png', tag: x.tag, data: x.ligacao, requireInteraction: x.urgente });
}
