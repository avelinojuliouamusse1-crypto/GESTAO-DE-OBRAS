import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { eventosExemplo } from '../partilhado/exemplo.ts';
import { abrirAcesso, segredoFraco, telefoneLimpo } from '../servidor/acesso.ts';
import { abrirBase } from '../servidor/base.ts';

function cenario() {
  const pasta = mkdtempSync(join(tmpdir(), 'mqs-a-')); let agora = 1e12;
  const b = abrirBase(pasta, eventosExemplo()), a = abrirAcesso(b.db, b.estado, () => agora);
  const guarda = (quem: string, p: any) => b.receber({ id: `ev-${Math.random().toString(36).slice(2)}`, tipo: 'pessoa.guardada', pessoa: quem, hora: new Date().toISOString(), dados: { pessoa: p } });
  return { a, b, guarda, avancar: (ms: number) => { agora += ms; }, fim: () => { b.fechar(); rmSync(pasta, { recursive: true, force: true }); } };
}
const cod = (x: any) => { assert.ok(!x.erro, x.erro); return x; };

test('telefones e códigos', () => {
  for (const x of ['84 123 4567', '+258 841234567', '00258841234567']) assert.equal(telefoneLimpo(x), '841234567');
  assert.equal(telefoneLimpo('12345'), null);
  for (const x of ['123456', '000000', '987654', '112211', '12345']) assert.ok(segredoFraco(x, false), x);
  assert.equal(segredoFraco('730918', false), null); assert.ok(segredoFraco('curta', true));
});
test('convite: só da direcção, uma vez, com prazo; um novo código fecha as sessões', async () => {
  const { a, avancar, fim } = cenario();
  assert.ok('erro' in a.convidar('p-carla', 'p-gil', '841234567'));
  const c = cod(a.convidar('p-amelia', 'p-gil', '841234567')).codigo;
  assert.ok('erro' in await a.aceitar(c, '123456'));
  const s = cod(await a.aceitar(c, '730918')); assert.equal(a.sessao(s.token), 'p-gil');
  assert.ok('erro' in await a.aceitar(c, '730918')); assert.ok('erro' in a.convidar('p-amelia', 'p-ivo', '841234567'));
  const c2 = cod(a.convidar('p-amelia', 'p-gil', '841234567')).codigo; avancar(8 * 864e5); assert.ok('erro' in a.verConvite(c2));
  const c3 = cod(a.convidar('p-amelia', 'p-gil', '841234567')).codigo; assert.ok('erro' in a.anular('p-carla', 'p-gil')); cod(a.anular('p-amelia', 'p-gil')); assert.ok('erro' in a.verConvite(c3));
  cod(await a.mudar('p-gil', '730918', '402817')); assert.equal(a.sessao(s.token), null);
  fim();
});
test('cinco falhas fecham durante 15 minutos, mesmo com o código certo', async () => {
  const { a, avancar, fim } = cenario(); await a.guardar('p-gil', '841234567', '730918');
  for (let i = 0; i < 5; i++) assert.match((await a.entrar('841234567', '111222') as any).erro, /não está certo/);
  assert.match((await a.entrar('841234567', '730918') as any).erro, /Muitas/);
  avancar(16 * 6e4); cod(await a.entrar('841234567', '730918')); fim();
});
test('tentativas em paralelo não passam o limite', async () => {
  const { a, fim } = cenario(); await a.guardar('p-gil', '841234567', '730918');
  const r = await Promise.all(Array.from({ length: 12 }, () => a.entrar('841234567', '111222')));
  assert.equal(r.filter((x: any) => /não está certo/.test(x.erro)).length, 5); fim();
});
test('desactivar ou promover fecha a sessão', async () => {
  const { a, b, guarda, fim } = cenario(); await a.guardar('p-gil', '841234567', '730918'); await a.guardar('p-ivo', '841234568', '730918');
  const g = cod(await a.entrar('841234567', '730918')), i = cod(await a.entrar('841234568', '730918'));
  guarda('p-bento', { ...b.estado.pessoas['p-gil'], activa: false }); guarda('p-bento', { ...b.estado.pessoas['p-ivo'], papel: 'direccao' });
  assert.equal(a.sessao(g.token), null); assert.equal(a.sessao(i.token), null); assert.ok('erro' in await a.entrar('841234568', '730918')); fim();
});
test('o terreno só recebe os seus trabalhos e fotografias', () => {
  const { b, fim } = cenario(), tudo = b.para('p-amelia', 0, ''), gil = b.para('p-gil', 0, '');
  assert.ok(gil.refazer && gil.eventos.length < tudo.eventos.length);
  assert.ok(!JSON.stringify(gil.eventos).includes('t-granito')); assert.ok(JSON.stringify(gil.eventos).includes('t-cozinha'));
  assert.equal(b.para('p-gil', 9999, gil.ambito).eventos.length, 0);
  const t = b.estado.trabalhos['t-granito'].etapas[5].tarefas[0].id;
  assert.ok(b.receber({ id: 'atribui-1', tipo: 'tarefa.editada', pessoa: 'p-dinis', hora: new Date().toISOString(), dados: { trabalhoId: 't-granito', tarefaId: t, campos: { resp: 'p-gil' } } }).ok);
  const novo = b.para('p-gil', 9999, gil.ambito); assert.ok(novo.refazer && JSON.stringify(novo.eventos).includes('t-granito'));
  assert.equal(b.podeVerFoto('p-mauro', 'ex:roupeiro.webp'), false); assert.equal(b.podeVerFoto('p-gil', 'ex:roupeiro.webp'), true); fim();
});
test('primeira configuração só enquanto não há administração com acesso', async () => {
  const { a, fim } = cenario(); assert.equal(a.precisaConfigurar(), true); await a.guardar('p-bento', '841234567', 'palavra-longa-1'); assert.equal(a.precisaConfigurar(), false); fim();
});
test('código novo: troca na hora, desliga o telemóvel e só serve para criar o seu', async () => {
  const { a, avancar, fim } = cenario(); await a.guardar('p-gil', '841234567', '730918'); await a.guardar('p-bento', '841234569', 'palavra-longa-1');
  const s = cod(await a.entrar('841234567', '730918', 'Telemóvel Android'));
  assert.equal(a.lista().find(x => x.pessoa === 'p-gil')!.aparelhos[0].nome, 'Telemóvel Android');
  assert.ok('erro' in await a.repor('p-carla', 'p-gil', '841234567')); assert.ok('erro' in await a.repor('p-amelia', 'p-bento', '841234569')); assert.ok('erro' in a.convidar('p-amelia', 'p-bento', '841234569'));
  const { codigo } = cod(await a.repor('p-bento', 'p-gil', '841234567')); assert.match(codigo, /^\d{6}$/);
  assert.equal(a.sessao(s.token), null); assert.ok('erro' in await a.entrar('841234567', '730918'));
  const r = cod(await a.entrar('841234567', codigo)); assert.ok(r.convite && !r.token);
  const n = cod(await a.aceitar(r.convite, '402817')); assert.equal(a.sessao(n.token), 'p-gil'); assert.ok('erro' in await a.entrar('841234567', codigo));
  const c2 = cod(await a.repor('p-bento', 'p-gil', '841234567')).codigo; avancar(4 * 864e5); assert.match((await a.entrar('841234567', c2) as any).erro, /prazo/); fim();
});
test('telemóvel do terreno: um só, renova-se com o uso e desliga-se à distância', async () => {
  const { a, avancar, fim } = cenario(); await a.guardar('p-gil', '841234567', '730918'); await a.guardar('p-carla', '841234568', '730918');
  const s1 = cod(await a.entrar('841234567', '730918')), s2 = cod(await a.entrar('841234567', '730918')); assert.equal(a.sessao(s1.token), null);
  const c = cod(await a.entrar('841234568', '730918'));
  for (let i = 0; i < 5; i++) { avancar(200 * 864e5); assert.equal(a.sessao(s2.token), 'p-gil'); } assert.equal(a.sessao(c.token), null);
  const id = a.lista().find(x => x.pessoa === 'p-gil')!.aparelhos[0].id; assert.ok('erro' in a.desligar('p-carla', 'p-gil', id)); cod(a.desligar('p-amelia', 'p-gil', id)); assert.equal(a.sessao(s2.token), null);
  cod(await a.entrar('841234567', '730918')); cod(a.fechar('p-amelia', 'p-gil')); assert.ok('erro' in await a.entrar('841234567', '730918')); fim();
});
test('o terreno recebe o número só de quem coordena os seus trabalhos', async () => {
  const { a, b, fim } = cenario(); await a.guardar('p-carla', '841234568', '730918'); await a.guardar('p-dinis', '841234560', '730918');
  assert.deepEqual(b.para('p-gil', 0, '').contactos, { 'p-carla': '841234568' }); assert.deepEqual(b.para('p-carla', 0, '').contactos, {}); fim();
});
