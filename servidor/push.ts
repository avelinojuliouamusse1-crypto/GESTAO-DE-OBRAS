import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';
import type { abrirNucleo, Bd } from './nucleo.ts';

/** Só se fala com os serviços de avisos dos próprios navegadores. Outro endereço é recusado. */
const SERVICOS = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/;
const b64 = (x: string | Buffer) => Buffer.from(x).toString('base64url');
type Enviar = (url: string, o: { method: string; headers: Record<string, string>; signal?: AbortSignal; redirect?: 'error' }) => Promise<{ status: number }>;

/**
 * Avisos com a aplicação fechada. O toque que passa pelo serviço do navegador vai vazio: não leva nomes nem texto.
 * O telemóvel acorda, pergunta a este servidor o que há de novo e só então mostra.
 */
export function abrirPush(base: Pick<ReturnType<typeof abrirNucleo>, 'estado' | 'novidades'> & { db: Bd }, enviar: Enviar = fetch, contacto = process.env.MQS_CONTACTO || 'mailto:sistema@mqs.invalid') {
  const { db, estado } = base;
  db.exec('CREATE TABLE IF NOT EXISTS avisos_push (endpoint TEXT PRIMARY KEY, pessoa TEXT NOT NULL, sessao TEXT NOT NULL, enviado TEXT NOT NULL, lido TEXT NOT NULL)');
  const guardada = db.prepare("SELECT valor FROM info WHERE chave = 'vapid'").get() as any;
  let jwk = guardada && JSON.parse(guardada.valor);
  if (!jwk) { jwk = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }); db.prepare("INSERT INTO info VALUES ('vapid', ?)").run(JSON.stringify(jwk)); }
  const chave = createPrivateKey({ key: jwk, format: 'jwk' }), publica = b64(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]));
  const prova = (aud: string) => { const t = `${b64('{"typ":"JWT","alg":"ES256"}')}.${b64(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contacto }))}`; return `${t}.${b64(sign('sha256', Buffer.from(t), { key: chave, dsaEncoding: 'ieee-p1363' }))}`; };
  // Só contam os aparelhos com a sessão ainda aberta: ao sair ou perder o acesso, deixam de receber.
  const ligados = () => (db.prepare('SELECT a.* FROM avisos_push a JOIN sessoes s ON s.hash = a.sessao WHERE s.expira > ?').all(Date.now()) as any[]).filter(a => estado.pessoas[a.pessoa]?.activa);

  return {
    publica, algum: () => ligados().length > 0,
    guardar(pessoa: string, sessao: string, endpoint: unknown): boolean {
      try { const u = new URL(String(endpoint)); if (u.protocol !== 'https:' || u.port || !SERVICOS.test(u.hostname) || u.href.length > 1000) return false; } catch { return false; }
      const agora = new Date().toISOString();
      // A mesma pessoa a abrir outra vez não perde o que ainda não viu.
      db.prepare('INSERT INTO avisos_push VALUES (?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET sessao = excluded.sessao, enviado = CASE WHEN pessoa = excluded.pessoa THEN enviado ELSE excluded.enviado END, lido = CASE WHEN pessoa = excluded.pessoa THEN lido ELSE excluded.lido END, pessoa = excluded.pessoa').run(String(endpoint), pessoa, sessao, agora, agora);
      return true;
    },
    esquecer(sessao: string) { db.prepare('DELETE FROM avisos_push WHERE sessao = ?').run(sessao); },
    /** O que este aparelho ainda não mostrou. */
    ver(pessoa: string, endpoint: unknown) {
      const a = db.prepare('SELECT lido FROM avisos_push WHERE endpoint = ? AND pessoa = ?').get(String(endpoint), pessoa) as any;
      if (!a) return [];
      db.prepare('UPDATE avisos_push SET lido = ? WHERE endpoint = ?').run(new Date().toISOString(), String(endpoint));
      return base.novidades(pessoa, a.lido);
    },
    /** Acorda quem tem novidades desde o último toque. */
    async avisar(): Promise<number> {
      let n = 0;
      await Promise.all(ligados().map(async a => {
        const l = base.novidades(a.pessoa, a.enviado); if (!l.length) return;
        db.prepare('UPDATE avisos_push SET enviado = ? WHERE endpoint = ?').run(new Date().toISOString(), a.endpoint);
        try {
          const r = await enviar(a.endpoint, { method: 'POST', headers: { ttl: '86400', urgency: 'high', 'content-length': '0', authorization: `vapid t=${prova(new URL(a.endpoint).origin)}, k=${publica}` }, signal: AbortSignal.timeout(15000), redirect: 'error' });
          if (r.status === 404 || r.status === 410) db.prepare('DELETE FROM avisos_push WHERE endpoint = ?').run(a.endpoint); else if (r.status < 300) n++;
        } catch { /* sem internet: a novidade continua à espera dentro da aplicação */ }
      }));
      return n;
    },
  };
}
