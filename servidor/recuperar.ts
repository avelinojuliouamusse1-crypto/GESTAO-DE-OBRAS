// Cria um convite para a administração, só a partir do computador onde estão os dados.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirAcesso } from './acesso.ts';
import { abrirBase } from './base.ts';
const b = abrirBase(join(dirname(fileURLToPath(import.meta.url)), '..', 'dados', 'real')), a = abrirAcesso(b.db, b.estado);
const admin = Object.values(b.estado.pessoas).find(p => p.activa && p.papel === 'admin'), tel = admin && a.lista().find(x => x.pessoa === admin.id)?.telefone;
const r = admin && tel ? a.convidar(admin.id, admin.id, tel) : { erro: 'Ainda não há administração registada. Abra o sistema neste computador para a criar.' };
console.log('erro' in r ? r.erro : `Convite para ${admin!.nome}. Com o sistema aberto, use este endereço neste computador:\n\n  http://localhost:8751/#/convite/${r.codigo}\n`);
b.fechar();
