import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Evento } from '../partilhado/tipos.ts';
import { abrirNucleo } from './nucleo.ts';

/** Os dados numa pasta deste computador: um ficheiro SQLite e as fotografias ao lado. */
export function abrirBase(pasta: string, exemplo: Evento[] = []) {
  mkdirSync(join(pasta, 'fotos'), { recursive: true });
  const db = new DatabaseSync(join(pasta, 'mqs.sqlite')), onde = (n: string) => join(pasta, 'fotos', n);
  db.exec('PRAGMA journal_mode = WAL');
  const nucleo = abrirNucleo(db, {
    ler: n => existsSync(onde(n)) ? readFileSync(onde(n)) : null,
    guardar: (n, b) => { if (!existsSync(onde(n))) { const tmp = `${onde(n)}.${randomUUID()}`; writeFileSync(tmp, b); renameSync(tmp, onde(n)); } },
  }, exemplo);
  return { ...nucleo, db, fechar: () => db.close(), copiar: (destino: string) => { db.prepare('VACUUM INTO ?').run(destino); } };
}
