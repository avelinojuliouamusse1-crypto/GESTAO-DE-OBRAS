import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diarioDe, diasDe, evolucaoDe, textoDiario } from '../partilhado/diario.ts';
import { aplicar, estadoVazio } from '../partilhado/estado.ts';
import type { Evento } from '../partilhado/tipos.ts';

function obra() {
  const s = estadoVazio(); let n = 0;
  const ev = (tipo: string, pessoa: string, hora: string, dados: any) => { const id = `e-${++n}`; aplicar(s, { id, tipo, pessoa, hora: new Date(hora).toISOString(), dados } as Evento); return id; };
  for (const [id, nome, papel] of [['c', 'Carla', 'coordenador'], ['g', 'Gil', 'tecnico']]) ev('pessoa.guardada', 'c', '2026-05-01T08:00', { pessoa: { id, nome, papel, cargo: '', equipa: '', activa: true } });
  const tar = (id: string) => ({ id, nome: `Tarefa ${id}`, resp: 'g', prazo: '2026-05-20', foto: false, lista: [] });
  for (const id of ['t', 'outro']) ev('trabalho.criado', 'c', '2026-05-01T09:00', { trabalho: { id, nome: 'Cozinha', cliente: 'X', local: '', area: 'interiores', modelo: '', coord: 'c', inicio: '2026-05-01', entrega: '2026-05-20',
    etapas: ['1', '2'].map(k => ({ id: `${id}-e${k}`, nome: `Etapa ${k}`, comp: '', inicio: '2026-05-01', fim: '2026-05-20', trava: false, tarefas: [tar(`${id}-${k}`)] })) } });
  return { s, ev, t: s.trabalhos.t };
}
const b = { trabalhoId: 't', tarefaId: 't-1' };

test('o diário junta por dia e só o que é daquela obra', () => {
  const { s, ev, t } = obra();
  ev('tarefa.estado', 'g', '2026-05-04T08:00', { ...b, para: 'curso' }); ev('tarefa.estado', 'g', '2026-05-04T23:30', { ...b, para: 'pronta', fotos: ['f1'] });
  ev('tarefa.nota', 'g', '2026-05-05T00:30', { ...b, fotos: ['f2'] }); ev('tarefa.nota', 'g', '2026-05-04T10:00', { trabalhoId: 'outro', tarefaId: 'outro-1', fotos: ['x'] });
  assert.deepEqual(diasDe(s, 't'), ['2026-05-05', '2026-05-04', '2026-05-01']);
  const d = diarioDe(s, t, '2026-05-04');
  assert.deepEqual([d.pessoas, d.fotos, d.registos.length], [['g'], ['f1'], 2]);
  assert.deepEqual(d.tarefas.map(x => x.estado), ['pronta'], 'fica o último estado do dia');
  assert.match(textoDiario(s, t, d), /Equipa: Gil[\s\S]*Tarefa t-1: pronta[\s\S]*1 fotografia/);
});
test('a evolução mostra por etapa o trabalho feito, sem defeitos nem fotografias retiradas', () => {
  const { s, ev, t } = obra();
  ev('tarefa.nota', 'g', '2026-05-06T09:00', { ...b, fotos: ['depois'] }); ev('tarefa.nota', 'g', '2026-05-04T09:00', { ...b, fotos: ['antes'] });
  const mau = ev('tarefa.nota', 'g', '2026-05-04T10:00', { ...b, fotos: ['engano'] }); ev('registo.retirado', 'g', '2026-05-04T10:05', { ...b, registoId: mau });
  ev('problema.aberto', 'g', '2026-05-05T09:00', { ...b, id: 'p', tipo: 'Peça danificada', nota: '', fotos: ['partida'] });
  ev('tarefa.estado', 'g', '2026-05-06T10:00', { ...b, para: 'pronta' }); ev('tarefa.estado', 'c', '2026-05-06T11:00', { ...b, para: 'curso', nota: 'Corrigir', fotos: ['defeito'] });
  assert.deepEqual(evolucaoDe(s, t), [{ id: 't-e1', nome: 'Etapa 1', dias: [{ dia: '2026-05-04', fotos: ['antes'] }, { dia: '2026-05-06', fotos: ['depois'] }] }]);
  assert.equal(diarioDe(s, t, '2026-05-06').tarefas[0].volta, true); assert.equal(diarioDe(s, t, '2026-05-05').problemas.length, 1);
});
