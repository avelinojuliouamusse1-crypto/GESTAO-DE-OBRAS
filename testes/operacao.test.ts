import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { avisosDe } from '../partilhado/avisos.ts';
import { hoje, somar } from '../partilhado/datas.ts';
import { comunicada, estaFora, situacaoDe } from '../partilhado/disponibilidade.ts';
import { aplicar, estadoVazio, validar } from '../partilhado/estado.ts';
import { ameacaPrazo, emFalta, POR_DIZER, porDevolver, situacaoMaterial } from '../partilhado/materiais.ts';
import { abrirBase } from '../servidor/base.ts';

let n = 0;
const ev = (tipo: string, pessoa: string, dados: any, hora = new Date().toISOString()) => ({ id: `op-${++n}`, tipo, pessoa, hora, dados });
const PESSOAS = [['adm', 'admin'], ['dir', 'direccao'], ['co', 'coordenador'], ['co2', 'coordenador'], ['des', 'projectista'], ['t1', 'tecnico'], ['t2', 'tecnico']];
const inicio = () => [...PESSOAS.map(([id, papel]) => ev('pessoa.guardada', 'adm', { pessoa: { id, nome: id, papel, activa: true } })),
  ev('trabalho.criado', 'co', { trabalho: { id: 'T', nome: 'Cozinha', cliente: 'C', area: 'interiores', modelo: 'M', coord: 'co', inicio: hoje(), entrega: hoje(), etapas: [{ id: 'e1', nome: 'Corte', comp: 'Fabrico', inicio: hoje(), fim: somar(hoje(), 1), tarefas: [{ id: 'x1', nome: 'Cortar', resp: 't1', prazo: somar(hoje(), 1) }] }] } })];
function cenario() {
  const s = estadoVazio(), faz = (tipo: string, quem: string, dados: any, hora?: string) => { const e = ev(tipo, quem, dados, hora), erro = validar(s, e); if (!erro) aplicar(s, e); return erro; };
  for (const e of inicio()) { assert.equal(validar(s, e), null); aplicar(s, e); }
  return { s, faz };
}
const mdf = { trabalhoId: 'T', id: 'm1', tarefaId: 'x1', tipo: 'material', nome: 'MDF', precisa: 8, ha: 6, unidade: 'chapas' };

test('disponibilidade: cada um comunica a sua, a coordenação regista por outros', () => {
  const { s, faz } = cenario();
  assert.equal(faz('disponibilidade.comunicada', 't1', { pessoaId: 't1', estado: 'fora', ate: somar(hoje(), 2), motivo: 'Doença' }), null);
  assert.ok(estaFora(s, 't1', somar(hoje(), 2))); assert.ok(!estaFora(s, 't1', somar(hoje(), 3)));
  assert.match(faz('disponibilidade.comunicada', 't2', { pessoaId: 't1', estado: 'disponivel' })!, /sua/);
  assert.match(faz('disponibilidade.comunicada', 'des', { pessoaId: 't1', estado: 'disponivel' })!, /sua/);
  assert.equal(faz('disponibilidade.comunicada', 'co', { pessoaId: 't2', estado: 'ocupado' }), null);
  assert.equal(s.disponibilidades.t2.por, 'co');
  assert.ok(faz('disponibilidade.comunicada', 't1', { pessoaId: 't1', estado: 'toString' }));
  assert.ok(faz('disponibilidade.comunicada', 't1', { pessoaId: 't1', estado: 'fora', ate: somar(hoje(), -1) }));
  assert.ok(faz('disponibilidade.comunicada', 't1', { pessoaId: 't1', estado: 'fora', ate: '2026-13-45' }));
  assert.ok(faz('disponibilidade.comunicada', 't1', { pessoaId: 't1', estado: 'fora', motivo: 'Diagnóstico em texto livre' }));
});
test('disponibilidade: sem resposta não supõe ausência, e sem data vale só um dia', () => {
  const { s, faz } = cenario();
  assert.equal(situacaoDe(s, 't1', hoje()).texto, 'Sem indicação');
  faz('disponibilidade.comunicada', 't1', { pessoaId: 't1', estado: 'fora' });
  assert.equal(situacaoDe(s, 't1', hoje()).texto, 'Fora hoje'); assert.equal(comunicada(s, 't1', somar(hoje(), 1)), null);
  // Uma resposta antiga, guardada sem rede, não apaga a mais recente.
  faz('disponibilidade.comunicada', 't1', { pessoaId: 't1', estado: 'disponivel' }, new Date(Date.now() - 6e4).toISOString());
  assert.ok(estaFora(s, 't1', hoje()));
  faz('disponibilidade.comunicada', 't1', { pessoaId: 't1', estado: 'disponivel' });
  assert.equal(situacaoDe(s, 't1', hoje()).texto, 'Disponível');
  faz('tarefa.estado', 't1', { trabalhoId: 'T', tarefaId: 'x1', para: 'curso' });
  assert.equal(situacaoDe(s, 't1', hoje()).texto, 'Em actividade');
  faz('trabalho.suspenso', 'co', { trabalhoId: 'T', nota: 'x' });
  assert.equal(situacaoDe(s, 't1', somar(hoje(), 1)).texto, 'Actividade suspensa');
});
test('disponibilidade: o aviso vai só a quem coordena, sem o motivo', () => {
  const { s, faz } = cenario();
  faz('disponibilidade.comunicada', 't1', { pessoaId: 't1', estado: 'fora', motivo: 'Doença' });
  const a = avisosDe(s, 'co'); assert.equal(a.filter(x => x.titulo === 't1 não pode ir').length, 1);
  assert.ok(!JSON.stringify(a).includes('Doença')); assert.ok(!JSON.stringify(s.registos).includes('Doença'));
  for (const p of ['co2', 't2', 'des', 't1', 'dir']) assert.ok(!avisosDe(s, p).some(x => x.titulo.includes('não pode ir')), p);
  faz('disponibilidade.comunicada', 't1', { pessoaId: 't1', estado: 'disponivel' });
  assert.ok(!avisosDe(s, 'co').some(x => x.titulo.includes('não pode ir')));
});
test('servidor: o motivo só chega à própria pessoa e a quem coordena', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'mqs-op-')), base = abrirBase(pasta, inicio());
  try {
    assert.ok(base.receber(ev('disponibilidade.comunicada', 't1', { pessoaId: 't1', estado: 'fora', motivo: 'Doença' })).ok);
    const ve = (p: string) => JSON.stringify(base.para(p, 0, '').eventos).includes('Doença');
    for (const p of ['t1', 'co', 'co2', 'dir', 'adm']) assert.ok(ve(p), `${p} devia ver`);
    for (const p of ['t2', 'des']) assert.ok(!ve(p), `${p} não devia ver`);
    assert.ok(base.receber(ev('material.pedido', 't1', mdf)).ok);
    assert.ok(JSON.stringify(base.para('t1', 0, '').eventos).includes('MDF')); assert.ok(!JSON.stringify(base.para('t2', 0, '').eventos).includes('MDF'));
  } finally { base.db.close?.(); rmSync(pasta, { recursive: true, force: true }); }
});
test('materiais: pedir, aprovar, entregar aos poucos e devolver', () => {
  const { s, faz } = cenario(), m = () => s.materiais.m1, id = { trabalhoId: 'T', materialId: 'm1' };
  assert.equal(faz('material.pedido', 't1', mdf), null);
  assert.equal(situacaoMaterial(m()), 'pedido'); assert.equal(emFalta(m()), 2); assert.ok(ameacaPrazo(s.trabalhos.T, m(), hoje()));
  assert.ok(faz('material.pedido', 't1', mdf), 'não repete');
  assert.match(faz('material.entregue', 'co', { ...id, qtd: 1 })!, /aprovado/);
  assert.equal(faz('material.decidido', 'co', { ...id, para: 'aprovado', nome: 'MDF branco', precisa: 8, ha: 6, unidade: 'chapas' }), null);
  assert.equal(situacaoMaterial(m()), 'falta');
  assert.match(faz('material.entregue', 't1', { ...id, qtd: 3 })!, /Só faltam 2/);
  assert.equal(faz('material.entregue', 'co', { ...id, qtd: 0.7 }), null); assert.equal(emFalta(m()), 1.3);
  assert.equal(faz('material.entregue', 't1', { ...id, qtd: 1.3 }), null); assert.equal(situacaoMaterial(m()), 'completo'); assert.ok(!ameacaPrazo(s.trabalhos.T, m(), hoje()));
  assert.match(faz('material.devolvido', 't1', { ...id, qtd: 3 })!, /Só há 2/);
  assert.equal(faz('material.devolvido', 't1', { ...id, qtd: 2 }), null); assert.equal(porDevolver(m()), 0); assert.equal(situacaoMaterial(m()), 'devolvido');
  assert.ok(faz('material.removido', 'co', id), 'o que foi aprovado fica');
});
test('materiais: quem pode pedir, aprovar e retirar', () => {
  const { s, faz } = cenario(), id = { trabalhoId: 'T', materialId: 'm1' }, sim = { ...id, para: 'aprovado', nome: 'MDF', precisa: 8, unidade: 'chapas' };
  for (const p of ['t2', 'des', 'co2']) assert.ok(faz('material.pedido', p, mdf), p);
  assert.equal(faz('material.pedido', 't1', { ...mdf, nome: POR_DIZER, precisa: null, fotos: ['f'] }), null);
  for (const p of ['t1', 't2', 'des', 'co2']) assert.ok(faz('material.decidido', p, sim), p);
  assert.match(faz('material.decidido', 'co', { ...sim, nome: POR_DIZER })!, /qual/); assert.match(faz('material.decidido', 'co', { ...sim, precisa: null })!, /quantidade/);
  assert.match(faz('material.decidido', 'co', { ...id, para: 'recusado' })!, /porque/);
  assert.ok(faz('material.removido', 't2', id)); assert.equal(faz('material.decidido', 'dir', { ...id, para: 'recusado', nota: 'Já há na fábrica' }), null);
  assert.equal(faz('material.removido', 't1', id), null); assert.equal(s.materiais.m1, undefined);
  assert.equal(faz('material.pedido', 'co', mdf), null); assert.equal(situacaoMaterial(s.materiais.m1), 'falta', 'quem aprova não espera por si');
  for (const q of [0, -1, NaN, Infinity, '2']) assert.ok(faz('material.entregue', 'co', { ...id, qtd: q }));
  assert.ok(faz('material.entregue', 'co', { trabalhoId: 'T', materialId: 'constructor', qtd: 1 }));
});
test('materiais: avisos a quem decide e a quem pediu, sem repetir o do problema', () => {
  const { s, faz } = cenario(), t = (p: string) => avisosDe(s, p).map(a => a.titulo);
  faz('material.pedido', 't1', { ...mdf, id: 'm2', comProblema: true }); assert.ok(!t('co').includes('Pedido: MDF'));
  faz('material.pedido', 't1', mdf); assert.equal(t('co').filter(x => x === 'Pedido: MDF').length, 1); assert.ok(!t('dir').includes('Pedido: MDF'));
  faz('material.decidido', 'co', { trabalhoId: 'T', materialId: 'm1', para: 'aprovado', nome: 'MDF', precisa: 2, unidade: 'chapas' });
  assert.ok(!t('co').includes('Pedido: MDF')); assert.ok(t('t1').includes('Aprovado: MDF'));
  faz('material.entregue', 'co', { trabalhoId: 'T', materialId: 'm1', qtd: 2 }); assert.ok(t('t1').includes('Entregue: MDF'));
});
