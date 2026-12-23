import { createPublicKey, verify } from 'node:crypto';
import { certo, conversasDe } from '../partilhado/conversa.ts';
import { podeConversar } from '../partilhado/estado.ts';
import { abrirAcesso } from '../servidor/acesso.ts';
import { abrirPush } from '../servidor/push.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { acimaDoLimite, desempenho, planear, situacoes } from '../partilhado/calculos.ts';
import { fimUtil, hoje, somar } from '../partilhado/datas.ts';
import { acharTarefa, aplicar, estadoVazio, pontos, travadaPor, validar } from '../partilhado/estado.ts';
import { agenda, filtrar, itensDe, mover, porOrdem, procurar } from '../partilhado/quadro.ts';
import { avisosDe } from '../partilhado/avisos.ts';
import { readFileSync } from 'node:fs';
import { tipoFicheiro } from '../partilhado/ficheiro.ts';
import { contas, relevancia } from '../partilhado/projecto.ts';
import { eventosExemplo } from '../partilhado/exemplo.ts';
import { MODELOS } from '../partilhado/modelos.ts';
import { abrirBase } from '../servidor/base.ts';

let n = 0;
const ev = (tipo: string, pessoa: string, dados: any) => ({ id: `teste-${++n}`, tipo, pessoa, hora: new Date().toISOString(), dados });
function cenario() {
  const s = estadoVazio();
  const faz = (tipo: string, quem: string, dados: any) => { const e = ev(tipo, quem, dados), erro = validar(s, e); if (!erro) aplicar(s, e); return erro; };
  for (const [id, papel] of [['adm', 'admin'], ['dir', 'direccao'], ['co', 'coordenador'], ['co2', 'coordenador'], ['t1', 'tecnico'], ['t2', 'tecnico']])
    assert.equal(faz('pessoa.guardada', 'adm', { pessoa: { id, nome: id, papel, activa: true } }), null);
  const m = MODELOS.find(x => x.id === 'mobiliario')!;
  let k = 0; const etapas = planear(m.etapas, hoje(), () => `x${++k}`);
  etapas.forEach(e => e.tarefas.forEach(x => { x.resp = 't1'; }));
  assert.equal(faz('trabalho.criado', 'co', { trabalho: { id: 'T', nome: 'Cozinha', cliente: 'C', area: 'interiores', modelo: m.nome, coord: 'co', inicio: hoje(), entrega: etapas.at(-1)!.fim, etapas } }), null);
  const T = s.trabalhos.T, tar = (i: number) => T.etapas[i].tarefas[0];
  const estado = (i: number, quem: string, para: string, extra = {}) => faz('tarefa.estado', quem, { trabalhoId: 'T', tarefaId: tar(i).id, para, ...extra });
  const completa = (i: number) => {
    for (const x of T.etapas[i].tarefas) {
      x.lista.forEach((_, item) => assert.equal(faz('tarefa.marca', 't1', { trabalhoId: 'T', tarefaId: x.id, item, marca: 'feito' }), null));
      assert.equal(faz('tarefa.estado', 't1', { trabalhoId: 'T', tarefaId: x.id, para: 'pronta', fotos: ['foto-1'] }), null);
      assert.equal(faz('tarefa.estado', 'co', { trabalhoId: 'T', tarefaId: x.id, para: 'verificada' }), null);
    }
  };
  return { s, faz, T, tar, estado, completa };
}

test('os dados de exemplo cumprem todas as regras e mostram todas as situações', () => {
  const s = estadoVazio();
  for (const e of eventosExemplo()) { assert.equal(validar(s, e), null); aplicar(s, e); }
  const vistas = new Set(Object.values(s.trabalhos).flatMap(t => situacoes(s, t, hoje())));
  for (const x of ['bloqueado', 'atrasado', 'parado', 'dia', 'concluido']) assert.ok(vistas.has(x as any), `falta ${x} em ${[...vistas]}`);
  assert.ok(desempenho(s, hoje()).length > 5);
});
test('todos os modelos são válidos', () => {
  const { s } = cenario();
  for (const modelo of MODELOS) assert.equal(validar(s, ev('modelo.guardado', 'co', { modelo })), null, modelo.nome);
});
test('foto e lista são exigidas antes de dar por pronta', () => {
  const { estado, faz, tar } = cenario();
  assert.match(estado(0, 't1', 'pronta')!, /fotografia/);
  assert.match(estado(0, 't1', 'pronta', { fotos: ['f'] })!, /lista/);
  tar(0).lista.forEach((_, item) => faz('tarefa.marca', 't1', { trabalhoId: 'T', tarefaId: tar(0).id, item, marca: item ? 'feito' : 'falha' }));
  assert.match(estado(0, 't1', 'pronta', { fotos: ['f'] })!, /falha/);
});
test('ninguém verifica o próprio trabalho nem o de outro coordenador', () => {
  const { estado, completa, faz, tar } = cenario();
  completa(0);
  assert.equal(estado(1, 'co', 'pronta', { fotos: ['f'] }), null);
  assert.match(estado(1, 'co', 'verificada')!, /não a pode verificar/);
  assert.ok(estado(1, 'co2', 'verificada'));
  assert.ok(estado(1, 't1', 'verificada'));
  assert.equal(estado(1, 'dir', 'verificada'), null);
  assert.ok(faz('tarefa.nota', 't2', { trabalhoId: 'T', tarefaId: tar(1).id, nota: 'olá' }), 'quem não tem a tarefa não escreve nela');
});
test('sem desenho aprovado não há fabrico, salvo excepção com motivo', () => {
  const { estado, completa, faz, T } = cenario();
  completa(0); completa(1);
  assert.equal(travadaPor(T, T.etapas[5].id)?.nome, 'Aprovação do desenho');
  assert.match(estado(5, 't1', 'curso')!, /Aprovação do desenho/);
  assert.match(faz('etapa.libertada', 'co', { trabalhoId: 'T', etapaId: T.etapas[2].id })!, /motivo/);
  assert.ok(faz('etapa.libertada', 't1', { trabalhoId: 'T', etapaId: T.etapas[2].id, nota: 'x' }));
  assert.equal(faz('etapa.libertada', 'co', { trabalhoId: 'T', etapaId: T.etapas[2].id, nota: 'Cliente aprovou por telefone' }), null);
  assert.match(estado(5, 't1', 'curso')!, /adjudicação/);
});
test('problema bloqueia a tarefa e resolver devolve o estado anterior', () => {
  const { estado, faz, tar, s, T } = cenario();
  assert.equal(estado(0, 't1', 'curso'), null);
  assert.equal(faz('problema.aberto', 't1', { id: 'P1', trabalhoId: 'T', tarefaId: tar(0).id, tipo: 'Outro', bloqueia: true }), null);
  assert.equal(tar(0).estado, 'bloqueada');
  assert.equal(situacoes(s, T, hoje())[0], 'bloqueado');
  assert.match(estado(0, 't1', 'pronta')!, /problema/);
  assert.match(faz('problema.estado', 'co', { problemaId: 'P1', para: 'resolvido' })!, /resolvido/);
  assert.equal(faz('problema.estado', 'co', { problemaId: 'P1', para: 'resolvido', nota: 'Local aberto' }), null);
  assert.equal(tar(0).estado, 'curso');
});
test('devolver exige motivo e pede nova foto', () => {
  const { estado, completa, tar } = cenario();
  completa(0);
  assert.equal(estado(1, 't1', 'pronta', { fotos: ['f'] }), null);
  assert.match(estado(1, 'co', 'curso')!, /corrigir/);
  assert.equal(estado(1, 'co', 'curso', { nota: 'Falta a cota do tampo' }), null);
  assert.equal(tar(1).devolvida, 'Falta a cota do tampo');
  assert.match(estado(1, 't1', 'pronta')!, /fotografia/);
});
test('só conclui com tudo verificado e sem problemas abertos', () => {
  const { T, completa, faz } = cenario();
  assert.match(faz('trabalho.concluido', 'co', { trabalhoId: 'T' })!, /por verificar/);
  T.etapas.forEach((_, i) => completa(i));
  faz('problema.aberto', 'co', { id: 'P2', trabalhoId: 'T', tipo: 'Outro' });
  assert.match(faz('trabalho.concluido', 'co', { trabalhoId: 'T' })!, /problemas/);
  faz('problema.estado', 'co', { problemaId: 'P2', para: 'resolvido', nota: 'ok' });
  assert.equal(faz('trabalho.concluido', 'co', { trabalhoId: 'T' }), null);
  assert.equal(faz('problema.aberto', 'co', { id: 'P3', trabalhoId: 'T', tipo: 'Outro', nota: 'assistência' }), null);
});
test('mudar o fim de uma etapa empurra as seguintes', () => {
  const { T, faz } = cenario();
  const antes = T.etapas[2].fim, entrega = T.entrega;
  assert.equal(faz('etapa.prazo', 'co', { trabalhoId: 'T', etapaId: T.etapas[1].id, fim: somar(T.etapas[1].fim, 4), empurrar: true, nota: 'Cliente viajou' }), null);
  assert.equal(T.etapas[2].fim, somar(antes, 4)); assert.equal(T.entrega, somar(entrega, 4));
});
test('datas saltam o domingo', () => {
  assert.equal(fimUtil('2026-12-19', 2), '2026-12-21'); assert.equal(fimUtil('2026-12-20', 1), '2026-12-21');
});
test('servidor: reenvio não duplica, histórico não se altera e reabrir reconstrói o estado', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'mqs-'));
  let b = abrirBase(pasta, eventosExemplo());
  const total = b.desde(0).length;
  const { etapas } = b.estado.trabalhos['t-cozinha'];
  const e = ev('tarefa.nota', 'p-gil', { trabalhoId: 't-cozinha', tarefaId: etapas[6].tarefas[0].id, nota: 'teste' });
  const r1 = b.receber(e), r2 = b.receber(e);
  assert.ok(r1.ok && r2.ok); assert.equal(r1.seq, r2.seq); assert.equal(b.desde(total).length, 1);
  assert.equal(b.receber({ ...e, id: 'malformado', dados: null }).ok, false);
  const futuro = { ...e, id: 'futuro-1', hora: '2090-01-01T00:00:00Z' };
  assert.ok(b.receber(futuro).ok); assert.ok(b.desde(total + 1)[0].hora < '2080');
  assert.equal(b.guardarFoto('../../x', Buffer.from([0xff, 0xd8])), false);
  assert.equal(b.guardarFoto('00000000-0000-0000-0000-000000000000', Buffer.from('texto')), false);
  const foto = JSON.stringify(b.estado.trabalhos); b.fechar();
  const cru = new DatabaseSync(join(pasta, 'mqs.sqlite'));
  assert.throws(() => cru.exec("UPDATE eventos SET pessoa = 'x'"), /altera/); assert.throws(() => cru.exec('DELETE FROM eventos'), /apaga/); cru.close();
  b = abrirBase(pasta); assert.equal(JSON.stringify(b.estado.trabalhos), foto); b.fechar();
  rmSync(pasta, { recursive: true, force: true });
});
test('acharTarefa devolve null quando não existe', () => assert.equal(acharTarefa(undefined, 'x'), null));

test('remover trabalho tira-o das listas com os problemas, e repor devolve tudo', () => {
  const { s, faz, T, tar } = cenario(), id = { trabalhoId: 'T' };
  faz('problema.aberto', 't1', { ...id, id: 'P', tarefaId: tar(0).id, tipo: 'Outro', bloqueia: true });
  assert.ok(faz('trabalho.removido', 't1', id)); assert.ok(faz('trabalho.removido', 'co2', id));
  assert.equal(faz('trabalho.removido', 'co', id), null);
  assert.ok(!('T' in s.trabalhos) && !('P' in s.problemas));
  assert.match(faz('tarefa.nota', 't1', { ...id, tarefaId: tar(0).id, nota: 'x' })!, /removido/);
  assert.ok(faz('trabalho.reposto', 'co2', id)); assert.equal(faz('trabalho.reposto', 'co', id), null);
  assert.equal(s.trabalhos.T, T); assert.equal(s.problemas.P.tipo, 'Outro'); assert.equal(tar(0).estado, 'bloqueada');
});
test('só se remove tarefa por começar, e com motivo se a etapa trava', () => {
  const { faz, T, estado } = cenario(), i = T.etapas.findIndex(e => !e.trava && e.tarefas.length === 1), k = T.etapas.findIndex(e => e.trava), n = T.etapas.length;
  const tira = (j: number, quem: string, nota?: string) => faz('tarefa.removida', quem, { trabalhoId: 'T', tarefaId: T.etapas[j].tarefas[0].id, nota });
  assert.ok(tira(i, 't1')); assert.match(tira(k, 'co')!, /motivo/);
  assert.equal(tira(i, 'co'), null); assert.equal(T.etapas.length, n - 1);
  assert.equal(estado(0, 't1', 'curso'), null); assert.match(tira(0, 'co', 'x')!, /já começou/);
});
test('foto retirada deixa de contar como prova; depois de entregue não se retira', () => {
  const { s, faz, T } = cenario(), i = T.etapas.findIndex(e => e.tarefas[0].foto), x = T.etapas[i].tarefas[0], b = { trabalhoId: 'T', tarefaId: x.id };
  T.etapas.slice(0, i).forEach(e => { e.trava = false; }); x.lista = [];
  const envia = (f: string) => { assert.equal(faz('tarefa.nota', 't1', { ...b, fotos: [f] }), null); return s.registos.at(-1)!.id; };
  const a = envia('f1');
  assert.ok(faz('registo.retirado', 't2', { ...b, registoId: a })); assert.equal(faz('registo.retirado', 't1', { ...b, registoId: a }), null);
  assert.equal(x.temFoto, false); assert.match(faz('tarefa.estado', 't1', { ...b, para: 'pronta' })!, /fotografia/);
  const c = envia('f2'), d = envia('f3'); faz('registo.retirado', 't1', { ...b, registoId: c }); assert.equal(x.temFoto, true);
  assert.equal(faz('tarefa.estado', 't1', { ...b, para: 'pronta' }), null); assert.match(faz('registo.retirado', 't1', { ...b, registoId: d })!, /prova/);
});
test('retirar um problema comunicado por engano devolve a tarefa; em tratamento já não', () => {
  const { s, faz, T, tar } = cenario(), p = (id: string) => faz('problema.aberto', 't1', { trabalhoId: 'T', tarefaId: tar(0).id, id, tipo: 'Outro', bloqueia: true });
  p('A'); assert.ok(faz('problema.removido', 't2', { problemaId: 'A' })); assert.equal(faz('problema.removido', 't1', { problemaId: 'A' }), null);
  assert.equal(tar(0).estado, 'fazer'); assert.ok(!situacoes(s, T, hoje()).includes('bloqueado'));
  p('B'); faz('problema.estado', 'co', { problemaId: 'B', para: 'resolucao' }); assert.ok(faz('problema.removido', 't1', { problemaId: 'B' }));
});
test('modelo removido não afecta trabalhos criados', () => {
  const { s, faz, T } = cenario(); assert.ok(faz('modelo.removido', 't1', { modeloId: 'mobiliario' })); assert.equal(faz('modelo.removido', 'co', { modeloId: 'mobiliario' }), null);
  assert.equal(s.modelos.mobiliario, undefined); assert.ok(T.etapas.length);
});
test('voz, instruções e fotografia de quem devolve', () => {
  const { s, faz, tar, estado } = cenario(), x = tar(0), base = { trabalhoId: 'T', tarefaId: x.id };
  assert.ok(faz('tarefa.instrucoes', 't1', { ...base, instrucoes: 'a', manter: [] }));
  assert.equal(faz('tarefa.instrucoes', 'co', { ...base, instrucoes: 'Cor: branco', manter: [], fotos: ['ref-1', 'ref-2'], audio: 'voz-1' }), null);
  assert.ok(faz('tarefa.instrucoes', 'co', { ...base, instrucoes: '', manter: ['alheia'] }));
  assert.equal(faz('tarefa.instrucoes', 'co', { ...base, instrucoes: 'Cor: branco', manter: ['ref-2'], manterAudio: true }), null);
  assert.deepEqual([tar(0).referencias, tar(0).audio, tar(0).temFoto], [['ref-2'], 'voz-1', false]);
  assert.equal(estado(0, 't1', 'curso'), null); assert.equal(faz('tarefa.nota', 't1', { ...base, audio: 'voz-2' }), null); assert.equal(tar(0).temFoto, false);
  const r = s.registos.find(y => y.audio === 'voz-2')!;
  assert.ok(faz('registo.ouvido', 't1', { trabalhoId: 'T', registoId: r.id })); assert.equal(faz('registo.ouvido', 'co', { trabalhoId: 'T', registoId: r.id }), null); assert.ok(r.ouvido);
  tar(0).lista.forEach((_, item) => assert.equal(faz('tarefa.marca', 't1', { ...base, item, marca: 'feito' }), null));
  assert.equal(estado(0, 't1', 'pronta', { fotos: ['prova'] }), null);
  assert.ok(estado(0, 'co', 'curso')); assert.equal(estado(0, 'co', 'curso', { audio: 'voz-3', fotos: ['defeito'] }), null);
  assert.ok(tar(0).devolvida); assert.equal(tar(0).temFoto, false);
});
test('notificações: cada um recebe o que lhe toca, com a urgência certa', () => {
  const { s, faz, tar, estado } = cenario(), base = { trabalhoId: 'T', tarefaId: tar(0).id }, de = (q: string) => avisosDe(s, q)[0];
  assert.equal(de('t1').titulo, 'Tarefa nova para si'); assert.equal(avisosDe(s, 't2').length, 0); assert.equal(avisosDe(s, 'co').length, 0);
  faz('tarefa.editada', 'co', { ...base, campos: { resp: 't2' } }); assert.equal(de('t2').titulo, 'Tarefa nova para si'); faz('tarefa.editada', 'co', { ...base, campos: { resp: 't1' } });
  faz('problema.aberto', 't1', { ...base, id: 'P1', tipo: 'Outro', bloqueia: false }); assert.deepEqual([de('co').tipo, de('co').urgente, avisosDe(s, 'dir').length], ['problema', false, 0]);
  faz('problema.aberto', 't1', { ...base, id: 'P2', tipo: 'Falta material', bloqueia: true }); assert.deepEqual([de('co').urgente, de('dir').urgente, avisosDe(s, 'co2').length], [true, true, 0]);
  faz('problema.estado', 'co', { problemaId: 'P2', para: 'resolvido', nota: 'ok' }); assert.equal(de('t1').titulo, 'Problema resolvido');
  tar(0).lista.forEach((_, item) => faz('tarefa.marca', 't1', { ...base, item, marca: 'feito' }));
  estado(0, 't1', 'pronta', { fotos: ['f'] }); assert.deepEqual([de('co').tipo, de('co').urgente], ['pronta', false]);
  estado(0, 'co', 'curso', { nota: 'Corrigir' }); assert.deepEqual([de('t1').tipo, de('t1').urgente], ['corrigir', true]);
});
function projecto() {
  const c = cenario(); assert.equal(c.faz('pessoa.guardada', 'adm', { pessoa: { id: 'pj', nome: 'pj', papel: 'projectista', activa: true } }), null); assert.equal(c.faz('pessoa.guardada', 'adm', { pessoa: { id: 'pj2', nome: 'pj2', papel: 'projectista', activa: true } }), null);
  assert.equal(c.faz('tarefa.editada', 'co', { trabalhoId: 'T', tarefaId: c.tar(0).id, campos: { resp: 'pj' } }), null);
  const doc = (quem: string, tipo: string, x: any = {}) => c.faz('doc.guardado', quem, { trabalhoId: 'T', docId: `d-${tipo}`, tipo, titulo: tipo, nota: 'n', valor: null, ficheiros: [], ...x }), para = (quem: string, tipo: string, p: string) => c.faz('doc.estado', quem, { trabalhoId: 'T', docId: `d-${tipo}`, para: p });
  return { ...c, doc, para };
}
test('documentos: quem desenha junta e pede, a coordenação aprova, e mudar o aprovado volta a pedir', () => {
  const { T, doc, para, faz, s } = projecto(), estado = () => T.docs[0].estado;
  assert.match(doc('t1', 'projecto')!, /coordena ou desenha/); assert.match(doc('pj2', 'projecto')!, /coordena ou desenha/); assert.match(doc('co2', 'projecto')!, /coordena ou desenha/);
  assert.equal(doc('pj', 'projecto'), null); assert.equal(estado(), 'curso');
  assert.match(para('pj', 'projecto', 'aprovado')!, /aprova/); assert.equal(para('pj', 'projecto', 'pendente'), null); assert.equal(avisosDe(s, 'co')[0].titulo, 'Para aprovar: projecto');
  assert.equal(para('co', 'projecto', 'aprovado'), null); assert.equal(avisosDe(s, 'pj')[0].titulo, 'Aprovado: projecto');
  assert.match(doc('pj', 'projecto')!, /aprovado/); assert.match(faz('doc.removido', 'pj', { trabalhoId: 'T', docId: 'd-projecto' })!, /coordenação/);
  assert.equal(doc('co', 'projecto', { titulo: 'v2' }), null); assert.equal(estado(), 'pendente'); assert.equal(faz('doc.removido', 'pj', { trabalhoId: 'T', docId: 'd-projecto' }), null); assert.equal(T.docs.length, 0);
});
test('quem desenha não coordena, mas trata da ficha do cliente', () => {
  const { T, faz, doc } = projecto(), ed = (campos: any) => faz('trabalho.editado', 'pj', { trabalhoId: 'T', campos });
  assert.equal(ed({ local: 'Matola' }), null); assert.match(ed({ nome: 'x' })!, /coordena/); assert.match(faz('trabalho.editado', 'co', { trabalhoId: 'T', campos: { coord: 'pj' } })!, /coordena/);
  assert.match(faz('modelo.removido', 'pj', { modeloId: 'design' })!, /coordenação/); assert.match(faz('cliente.guardado', 'pj', { trabalhoId: 'T', campos: { tem: NaN } })!, /algarismos/);
  assert.equal(faz('cliente.guardado', 'pj', { trabalhoId: 'T', campos: { tem: 400, imovel: 'Moradia', tipologia: 'T3' } }), null); assert.equal(contas(T), null);
  assert.equal(doc('co', 'proposta', { valor: 500 }), null); assert.equal(contas(T)!.diferenca, 100);
});
test('relevância: o pedido do cliente vem primeiro', () => {
  const { T, doc, para, tar } = projecto(), r = () => relevancia(T, 'pj', hoje());
  tar(0).prazo = somar(hoje(), 20); assert.equal(r().nivel, 1); doc('pj', 'projecto'); assert.deepEqual([r().nivel, r().motivo], [2, 'Em curso']);
  doc('co', 'alteracao'); assert.deepEqual([r().nivel, r().motivo], [3, 'Cliente pediu alteração']); para('pj', 'alteracao', 'curso'); assert.equal(r().nivel, 2);
  tar(0).prazo = somar(hoje(), -1); assert.equal(r().motivo, 'Atrasado');
});
test('ficheiros: reconhecidos pelo conteúdo', () => {
  const b = (x: string) => tipoFicheiro(Buffer.from(x, 'latin1'));
  assert.deepEqual([b('%PDF-1.7'), b('AC1027\0'), b('  0\r\nSECTION\r\n  2\r\nHEADER'), b('\xff\xfe\xff\x0eS\0k\0e\0t\0c\0h\0U\0p\0 \0M\0o\0d\0e\0l\0')], ['pdf', 'dwg', 'dxf', 'skp']);
  assert.deepEqual([b('<html>'), b('MZ\x90'), b('')], [null, null, null]); assert.equal(tipoFicheiro(readFileSync('public/exemplo/planta-exemplo.dxf')), 'dxf');
});
test('o terreno não recebe a ficha do cliente nem os documentos; quem desenha só vê os seus projectos', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'mqs-')), b = abrirBase(pasta, eventosExemplo());
  try {
    const tipos = (q: string) => new Set(b.para(q, 0, '').eventos.map(e => e.tipo.split('.')[0]));
    assert.ok(!tipos('p-gil').has('doc') && !tipos('p-gil').has('cliente')); assert.ok(tipos('p-fatima').has('doc') && tipos('p-fatima').has('cliente'));
    const id = '00000000-0000-4000-8000-000000000001', ev2 = (pessoa: string, trabalhoId: string) => b.receber({ id: `doc-${pessoa}`, tipo: 'doc.guardado', pessoa, hora: new Date().toISOString(), dados: { trabalhoId, docId: `n-${pessoa}`, tipo: 'proposta', titulo: 'x', nota: '', valor: 5, ficheiros: [{ id, nome: 'x.pdf', ext: 'pdf', tam: 9 }] } });
    assert.equal(ev2('p-dinis', 't-granito').ok, true); assert.equal(b.guardarDoc(id, Buffer.from('%PDF-1.4')), true); assert.equal(b.guardarDoc(id, Buffer.from('<html>')), false);
    assert.equal(b.docDe('p-fatima', id), null); assert.equal(b.docDe('p-ivo', id), null); assert.ok(b.docDe('p-carla', id)); assert.equal(b.podeVerFoto('p-ivo', id), false);
  } finally { b.fechar(); rmSync(pasta, { recursive: true, force: true }); }
});

// ---------- integração do quadro, etiquetas e listas ----------
const itemDe = (s: any, T: any, i: number) => itensDe([T]).find(y => y.x.id === T.etapas[i].tarefas[0].id)!;
test('quadro: cada movimento passa pelas regras que já existiam', () => {
  const { s, T, faz, tar, estado, completa } = cenario(), m = (quem: string, i: number, para: any) => mover(s, quem, itemDe(s, T, i), para);
  assert.deepEqual(m('co', 0, 'curso'), { como: 'directo' }); assert.match((m('co2', 0, 'curso') as any).erro, /atribuída/); assert.match((m('t2', 0, 'curso') as any).erro, /atribuída/);
  assert.match((m('co', 0, 'verificada') as any).erro, /pronta/); assert.match((m('co', 0, 'pronta') as any).erro, /lista/); assert.deepEqual(m('co', 0, 'bloqueada'), { como: 'problema' });
  const presa = T.etapas.findIndex(e => travadaPor(T, e.id)); assert.ok(presa > 0); assert.match((m('co', presa, 'curso') as any).erro, /Primeiro tem de ser verificada/);
  assert.equal(estado(0, 't1', 'curso'), null); assert.match((m('co', 0, 'fazer') as any).erro, /não volta/);
  faz('problema.aberto', 't1', { trabalhoId: 'T', tarefaId: tar(0).id, id: 'B', tipo: 'Outro', bloqueia: true });
  for (const p of ['curso', 'pronta', 'verificada']) assert.match((m('co', 0, p) as any).erro, /resolva o problema/);
  faz('problema.estado', 'co', { problemaId: 'B', para: 'resolvido', nota: 'ok' }); completa(0);
  assert.deepEqual(m('co', 0, 'curso'), { como: 'devolver' });
  const ids = itensDe([T]).map(i => i.x.id); assert.equal(new Set(ids).size, ids.length); assert.equal(ids.length, T.etapas.flatMap(e => e.tarefas).length);
});
test('etiquetas e prioridade: só a administração gere, não imitam estados e não mudam a tarefa', () => {
  const { s, T, faz, tar } = cenario(), base = { trabalhoId: 'T', tarefaId: tar(0).id }, et = (quem: string, nome: string, id = nome) => faz('etiqueta.guardada', quem, { etiqueta: { id, nome, tom: 'cinza' } });
  assert.match(et('co', 'Exterior')!, /administração/); assert.equal(et('adm', 'Exterior'), null); assert.match(et('adm', 'exterior', 'outra')!, /Já há/); assert.match(et('adm', 'Bloqueada')!, /estado/); assert.match(et('adm', 'URGENTE')!, /estado/);
  assert.equal(faz('tarefa.editada', 'co', { ...base, campos: { etiquetas: ['material', 'Exterior'], prioridade: 'urgente' } }), null);
  assert.deepEqual([tar(0).estado, tar(0).prioridade, Object.keys(s.problemas).length], ['fazer', 'urgente', 0]); assert.match(s.registos.at(-1)!.texto, /Normal → Urgente.*Exterior/);
  assert.ok(faz('tarefa.editada', 't1', { ...base, campos: { prioridade: 'alta' } })); assert.ok(faz('tarefa.editada', 'co', { ...base, campos: { etiquetas: ['nada'] } })); assert.ok(faz('tarefa.editada', 'co', { ...base, campos: { prioridade: 'x' } }));
  assert.equal(faz('etiqueta.removida', 'dir', { etiquetaId: 'Exterior' }), null); assert.deepEqual(T.etapas[0].tarefas[0].etiquetas, ['material']);
});
test('listas: juntar e retirar não troca respostas, e fica escrito quem conferiu', () => {
  const { faz, tar, estado } = cenario(), base = { trabalhoId: 'T', tarefaId: tar(0).id }, n = tar(0).lista.length;
  assert.match(faz('tarefa.lista', 't1', { ...base, juntar: ['x'] })!, /coordena/); assert.equal(faz('tarefa.lista', 'co', { ...base, juntar: ['Primeira demão ', 'Limpar área'] }), null);
  assert.equal(faz('tarefa.lista', 'co', { ...base, retirar: 0 }), null); assert.ok(faz('tarefa.lista', 'co', { ...base, retirar: 0 })); assert.ok(faz('tarefa.marca', 't1', { ...base, item: 0, marca: 'feito' }));
  assert.equal(pontos(tar(0)).length, n + 1);
  for (const p of pontos(tar(0))) assert.equal(faz('tarefa.marca', 't1', { ...base, item: p.i, marca: 'feito' }), null);
  assert.deepEqual([tar(0).lista[n].texto, tar(0).lista[n].por, !!tar(0).lista[n].hora], ['Primeira demão', 't1', true]);
  assert.equal(estado(0, 't1', 'pronta', { fotos: ['f'] }), null); assert.match(faz('tarefa.lista', 'co', { ...base, retirar: n })!, /entregue/);
  assert.equal(estado(0, 'co', 'curso', { nota: 'falta' }), null); assert.ok(pontos(tar(0)).every(p => p.marca === null && !p.por));
});
test('filtros e pesquisa: cada condição conta, sem acentos nem maiúsculas', () => {
  const s = estadoVazio(); for (const e of eventosExemplo()) aplicar(s, e);
  const l = itensDe(Object.values(s.trabalhos)), f = (x: any) => filtrar(l, x, s, 'p-carla', hoje());
  assert.equal(f({}).length, l.length); assert.ok(f({ trabalho: 'meus' }).every(i => i.t.coord === 'p-carla')); assert.ok(f({ area: 'pedras' }).every(i => i.t.area === 'pedras')); assert.ok(f({ resp: 'p-gil', estado: 'verificada' }).every(i => i.x.resp === 'p-gil' && i.x.estado === 'verificada'));
  assert.ok(f({ estado: 'bloqueada' }).length > 0 && f({ estado: 'bloqueada' }).every(i => i.x.estado === 'bloqueada')); assert.ok(f({ prazo: 'atrasada' }).length > 0 && f({ prazo: 'atrasada' }).every(i => i.x.prazo < hoje() && !['pronta', 'verificada'].includes(i.x.estado)));
  const eq = s.pessoas['p-gil'].equipa; assert.ok(eq && f({ equipa: eq }).every(i => s.pessoas[i.x.resp!].equipa === eq)); assert.equal(f({ prioridade: 'urgente' }).length, 0); assert.equal(f({ etiqueta: 'material' }).length, 0);
  assert.ok(procurar(s, 'p-carla', 'MODULOS fabrica', hoje()).some(i => i.x.nome === 'Montar módulos na fábrica')); assert.equal(procurar(s, 'p-carla', 'm', hoje()).length, 0); assert.equal(procurar(s, 'p-carla', 'xyzw', hoje()).length, 0);
});
test('agenda: usa os prazos e as etapas que já existem', () => {
  const { T } = cenario(), l = itensDe([T]), [a] = l, d = agenda(l, a.x.prazo);
  assert.ok(d.acabam.includes(a)); assert.ok(!d.decorrem.includes(a)); assert.deepEqual(agenda(l, T.entrega).entregas, [T]);
  const longa = l.find(i => i.e.inicio < i.x.prazo)!; assert.ok(agenda(l, longa.e.inicio).decorrem.includes(longa)); longa.x.estado = 'pronta'; assert.ok(!agenda(l, longa.e.inicio).decorrem.includes(longa));
});
test('a pesquisa de quem está no terreno não chega a trabalhos alheios', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'mqs-'));
  try { const b = abrirBase(pasta, eventosExemplo()), s = estadoVazio(); for (const e of b.para('p-gil', 0, '').eventos) aplicar(s, e); assert.ok(procurar(s, 'p-gil', 'cozinha', hoje()).length > 0); assert.equal(procurar(s, 'p-gil', 'tecto falso', hoje()).length, 0); b.fechar(); } finally { rmSync(pasta, { recursive: true, force: true }); }
});
test('comentários: chamar, responder e avisar só quem interessa', () => {
  const { s, faz, tar } = cenario(), base = { trabalhoId: 'T', tarefaId: tar(0).id }, nota = (quem: string, x: any) => faz('tarefa.nota', quem, { ...base, nota: 'olá', ...x }), de = (q: string) => avisosDe(s, q)[0]?.titulo;
  assert.match(nota('co', { mencoes: ['t2'] })!, /Só pode chamar/); assert.match(nota('co', { resposta: 'nada' })!, /não existe/); assert.ok(nota('co2', {}));
  const antes = avisosDe(s, 'dir').length; assert.equal(nota('co', { mencoes: ['t1', 'co2'] }), null); const id = s.registos.at(-1)!.id;
  assert.deepEqual([de('t1'), de('co2'), avisosDe(s, 'dir').length], ['Comentário para si', 'Comentário para si', antes]);
  assert.equal(nota('co2', { resposta: id }), null); assert.equal(de('co'), 'Resposta ao seu comentário'); assert.equal(s.registos.at(-1)!.texto, 'Respondeu a co');
});
test('comentários internos não chegam ao terreno; os dirigidos a essa pessoa chegam', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'mqs-'));
  try {
    const b = abrirBase(pasta, eventosExemplo()), x = b.estado.trabalhos['t-cozinha'].etapas.flatMap(e => e.tarefas).find(y => y.resp === 'p-gil' && y.estado === 'curso')!, base = { trabalhoId: 't-cozinha', tarefaId: x.id };
    const manda = (quem: string, d: any) => { const e = ev('tarefa.nota', quem, { ...base, ...d }); assert.equal(b.receber(e).ok, true); return e.id; };
    manda('p-carla', { nota: 'SEGREDO da margem' }); manda('p-carla', { nota: '@Gil traga o nível', mencoes: ['p-gil'] }); const voz = manda('p-gil', { nota: 'já levo' }); manda('p-amelia', { nota: 'obrigada, Gil', resposta: voz });
    const gil = JSON.stringify(b.para('p-gil', 0, '').eventos), carla = JSON.stringify(b.para('p-carla', 0, '').eventos);
    assert.ok(!gil.includes('SEGREDO') && gil.includes('traga o nível') && gil.includes('obrigada, Gil')); assert.ok(carla.includes('SEGREDO')); b.fechar();
  } finally { rmSync(pasta, { recursive: true, force: true }); }
});
test('limite de tarefas em curso: avisa e não impede', () => {
  const { s, T, faz } = cenario(); T.etapas.forEach(e => { e.trava = false; });
  const l = T.etapas.map(e => e.tarefas[0]); for (const x of l.slice(0, 3)) assert.equal(faz('tarefa.estado', 't1', { trabalhoId: 'T', tarefaId: x.id, para: 'curso' }), null);
  assert.equal(acimaDoLimite(s).length, 0); assert.equal(faz('tarefa.estado', 't1', { trabalhoId: 'T', tarefaId: l[3].id, para: 'curso' }), null); assert.deepEqual(acimaDoLimite(s).map(x => [x.pessoa.id, x.n, x.limite]), [['t1', 4, 3]]);
  assert.equal(faz('pessoa.guardada', 'adm', { pessoa: { ...s.pessoas.t1, limite: 5 } }), null); assert.equal(acimaDoLimite(s).length, 0); assert.ok(faz('pessoa.guardada', 'adm', { pessoa: { ...s.pessoas.t1, limite: 0 } }));
});
test('avisos contextuais: já pode começar, véspera do prazo e atraso', () => {
  const { s, T, faz, completa } = cenario(), i = T.etapas.findIndex(e => e.trava), solta = T.etapas[i + 1].tarefas[0]; assert.ok(i >= 0);
  assert.equal(faz('tarefa.editada', 'co', { trabalhoId: 'T', tarefaId: solta.id, campos: { resp: 't2' } }), null);
  for (let k = 0; k <= i; k++) completa(k);
  const a = avisosDe(s, 't2').find(x => x.titulo === 'Já pode começar')!; assert.equal(a.ligacao, `#/tarefa/T/${solta.id}`);
  const as = (dia: string, h = '09:00') => new Date(`${dia}T${h}`), so = (q: string, d: Date) => avisosDe(s, q, 40, d).filter(x => x.tipo === 'prazo' && x.ligacao.endsWith(solta.id)).map(x => x.titulo);
  s.registos.length = 0; const p = solta.prazo;
  assert.deepEqual(so('t2', as(somar(p, -2))), []); assert.deepEqual(so('t2', as(somar(p, -1), '06:00')), []); assert.deepEqual(so('t2', as(somar(p, -1))), ['Acaba amanhã']); assert.deepEqual(so('t2', as(p)), ['Acaba hoje']); assert.deepEqual(so('co', as(p)), []);
  assert.deepEqual(so('co', as(somar(p, 1))), ['Tarefa atrasada']); assert.deepEqual(so('co2', as(somar(p, 1))), []); assert.deepEqual(so('co', as(somar(p, 9))), []);
  assert.equal(new Set(avisosDe(s, 't2', 40, as(p)).map(x => x.id)).size, avisosDe(s, 't2', 40, as(p)).length);
});
test('filtros de prioridade, etiqueta e prazo encontram o que devem', () => {
  const { s, T, faz, tar } = cenario(), x = tar(0), f = (q: any) => filtrar(itensDe([T]), q, s, 'co', hoje()).map(i => i.x.id);
  assert.equal(faz('tarefa.editada', 'co', { trabalhoId: 'T', tarefaId: x.id, campos: { prioridade: 'urgente', etiquetas: ['material'], prazo: hoje() } }), null);
  assert.deepEqual(f({ prioridade: 'urgente' }), [x.id]); assert.deepEqual(f({ etiqueta: 'material' }), [x.id]); assert.ok(f({ prazo: 'hoje' }).includes(x.id));
  const semana = f({ prazo: 'semana' }); assert.ok(semana.includes(x.id)); assert.deepEqual(semana, itensDe([T]).filter(i => i.x.prazo >= hoje() && i.x.prazo <= somar(hoje(), 6)).map(i => i.x.id)); assert.equal(f({ prioridade: 'urgente', etiqueta: 'cliente' }).length, 0);
  assert.equal(itensDe([T]).sort(porOrdem)[0].x.id, x.id);
});
test('dar várias tarefas de uma vez à mesma pessoa: um só aviso, tudo no histórico', () => {
  const { s, T, faz } = cenario(), ids = T.etapas.slice(0, 4).map(e => e.tarefas[0].id), da = (quem: string, x: any) => faz('tarefas.atribuidas', quem, { trabalhoId: 'T', tarefas: ids, resp: 't2', ...x });
  assert.match(da('t1', {})!, /Só quem coordena/); assert.ok(da('co2', {})); assert.ok(da('co', { resp: 'ninguem' })); assert.ok(da('co', { tarefas: [] })); assert.ok(da('co', { tarefas: [ids[0], ids[0]] })); assert.ok(da('co', { tarefas: ['nada'] }));
  const dados = () => avisosDe(s, 't2').filter(x => x.tipo === 'tarefa'), antes = dados().length; assert.equal(da('co', {}), null);
  assert.ok(T.etapas.slice(0, 4).every(e => e.tarefas[0].resp === 't2')); const a = dados(); assert.equal(a.length, antes + 1); assert.equal(a[0].titulo, '4 tarefas novas para si');
  assert.deepEqual(s.registos.at(-1)!.tarefas, ids); assert.equal(da('co', {}), null); assert.equal(dados().length, antes + 1);
});
test('conversa: só quem está na actividade, sem mexer no trabalho nem no histórico', () => {
  const { s, T, faz } = cenario(), diz = (quem: string, x: any = {}) => faz('mensagem.enviada', quem, { trabalhoId: 'T', nota: 'bom dia', ...x });
  T.etapas.forEach(e => e.tarefas.forEach(x => { if (x.resp === 't2') x.resp = 't1'; }));
  const n = s.registos.length, u = T.ultimo; assert.equal(diz('t1'), null); assert.equal(diz('co'), null); assert.ok(diz('t2')); assert.ok(diz('co2')); assert.ok(diz('co', { nota: ' ' })); assert.ok(diz('co', { tarefaId: 'x' }));
  assert.deepEqual([s.registos.length, T.ultimo, s.mensagens.length], [n, u, 2]); const m = s.mensagens[0];
  assert.ok(faz('mensagem.retirada', 'co', { trabalhoId: 'T', mensagemId: m.id })); assert.equal(faz('mensagem.retirada', 't1', { trabalhoId: 'T', mensagemId: m.id }), null); assert.equal(m.texto, '');
  assert.deepEqual(conversasDe(s, 't1').map(c => c.t.id), ['T']); assert.ok(!conversasDe(s, 't2').length && !conversasDe(s, 'dir').length);
});
test('certos: enviada, recebida e vista por todos', () => {
  const m = { id: 'm', seq: 10, trabalhoId: 'T', pessoa: 'a', pendente: false } as any, c = (l: any, x = {}) => certo({ ...m, ...x }, { T: l });
  assert.equal(c({}, { pendente: true }), 'espera'); assert.equal(c({ a: [10, 10] }), 'enviada'); assert.equal(c({ a: [10, 10], b: [9, 9] }), 'enviada');
  assert.equal(c({ b: [10, 9] }), 'recebida'); assert.equal(c({ b: [12, 12], c: [10, 0] }), 'recebida'); assert.equal(c({ b: [12, 12], c: [10, 10] }), 'vista');
});
test('servidor: mensagens só para a actividade, leituras que não andam para trás e avisos com a aplicação fechada', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'mqs-')); let b!: ReturnType<typeof abrirBase>;
  try {
    b = abrirBase(pasta, eventosExemplo()); const diz = (quem: string, nota: string) => b.receber(ev('mensagem.enviada', quem, { trabalhoId: 't-cozinha', nota })), tem = (q: string, x: string) => JSON.stringify(b.para(q, 0, '').eventos).includes(x);
    abrirAcesso(b.db, b.estado); const tok = 'h'; b.db.prepare('INSERT INTO sessoes (hash, pessoa, expira, uso) VALUES (?, ?, ?, 0)').run(tok, 'p-gil', Date.now() + 1e6);
    for (const [i, p] of ['p-gil', 'p-carla'].entries()) b.db.prepare("INSERT INTO acessos (pessoa, telefone, sal, hash, senha) VALUES (?, ?, '', '', 0)").run(p, `84000000${i}`);
    const pedidos: any[] = [], push = abrirPush(b, async (url, o) => { pedidos.push([url, o]); return { status: pedidos.length > 1 ? 410 : 201 }; });
    for (const mau of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.mau.com/x', 'https://fcm.googleapis.com:99/x', null]) assert.equal(push.guardar('p-gil', tok, mau), false);
    const ponto = 'https://fcm.googleapis.com/fcm/send/abc'; assert.equal(push.guardar('p-gil', tok, ponto), true); assert.equal(await push.avisar(), 0); await new Promise(r => setTimeout(r, 5));
    const r = diz('p-carla', 'TRAGA O NIVEL'); assert.equal(r.ok, true);
    const fora = Object.values(b.estado.pessoas).filter(p => !podeConversar(p, b.estado.trabalhos['t-cozinha'])); assert.ok(fora.length && fora.every(p => !tem(p.id, 'TRAGA O NIVEL'))); assert.ok(tem('p-gil', 'TRAGA O NIVEL'));
    assert.equal(await push.avisar(), 1); const o = pedidos[0][1]; assert.equal(o.body, undefined); assert.ok(!JSON.stringify(pedidos).includes('TRAGA'));
    const [, t, k] = o.headers.authorization.match(/^vapid t=(.+), k=(.+)$/), [h, c, s] = t.split('.'), kb = Buffer.from(k, 'base64url'), jwk = { kty: 'EC', crv: 'P-256', x: kb.subarray(1, 33).toString('base64url'), y: kb.subarray(33).toString('base64url') };
    assert.ok(verify('sha256', Buffer.from(`${h}.${c}`), { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))); assert.equal(JSON.parse(Buffer.from(c, 'base64url').toString()).aud, 'https://fcm.googleapis.com');
    assert.ok(push.ver('p-gil', ponto).some(x => x.texto === 'TRAGA O NIVEL')); assert.equal(push.ver('p-gil', ponto).length, 0); assert.deepEqual(push.ver('p-carla', ponto), []);
    const le = () => b.para('p-carla', 0, '').leituras['t-cozinha']['p-gil']; assert.deepEqual(le(), [0, 0]);
    assert.equal(b.marcarLeitura('p-gil', { recebido: r.seq }), true); assert.deepEqual(le(), [r.seq, 0]); assert.equal(b.marcarLeitura('p-gil', { vistos: { 't-cozinha': r.seq } }), true); assert.deepEqual(le(), [r.seq, r.seq]);
    assert.equal(b.marcarLeitura('p-gil', { recebido: 1, vistos: { 't-cozinha': 1 } }), false); assert.equal(b.marcarLeitura('p-gil', { recebido: 1e9 }), false); assert.equal(b.marcarLeitura(fora[0].id, { vistos: { 't-cozinha': 5 } }), false);
    await new Promise(r => setTimeout(r, 5)); diz('p-carla', 'outra'); await push.avisar(); diz('p-carla', 'mais'); await push.avisar(); assert.equal(pedidos.length, 2);
  } finally { b?.fechar(); rmSync(pasta, { recursive: true, force: true }); }
});
test('perfil: cada um muda a sua fotografia e contacto, e guardar os dados não a apaga', () => {
  const { s, faz } = cenario(), P = (quem: string, pessoaId: string, x: any) => faz('perfil.guardado', quem, { pessoaId, campos: {}, ...x });
  assert.equal(P('t1', 't1', { fotos: ['f1'], campos: { contacto: '84 111 2222' } }), null); assert.deepEqual([s.pessoas.t1.foto, s.pessoas.t1.contacto], ['f1', '84 111 2222']);
  assert.ok(P('t1', 't2', { fotos: ['f2'] })); assert.ok(P('t1', 't1', { campos: { papel: 'admin' } })); assert.ok(P('t1', 't1', {})); assert.equal(P('adm', 't2', { fotos: ['f2'] }), null);
  const { foto, ...sem } = s.pessoas.t1; assert.equal(faz('pessoa.guardada', 'adm', { pessoa: { ...sem, posicao: 'Chefe de equipa' } }), null); assert.equal(s.pessoas.t1.foto, 'f1'); assert.equal(P('t1', 't1', { campos: { foto: null } }), null); assert.equal(s.pessoas.t1.foto, null);
});
