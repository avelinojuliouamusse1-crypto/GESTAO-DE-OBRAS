# Integração de funcionalidades inspiradas no Trello

23 de Dezembro de 2026

## Diagnóstico

O sistema já tinha uma base adequada. Cada acção é um registo que nunca se altera nem apaga (tabela `eventos`), e o estado das tarefas calcula-se a partir desses registos. As regras de permissão e de dependência estão num só sítio (`partilhado/estado.ts`) e correm no telemóvel e no servidor.

Por isso não houve tabelas novas, migrações, dependências novas nem mudança de identificadores.

## Mapa de integração

| Funcionalidade | Já existia | O que mudou | Quem vê |
| --- | --- | --- | --- |
| Quadro Kanban | Os cinco estados | Vista nova das mesmas tarefas | Coordenação, direcção, administração |
| Etiquetas e prioridade | Não | Dois campos na tarefa e uma lista de etiquetas | Gestão e projecto |
| Checklists | Pontos a conferir | Juntar e retirar pontos, progresso, quem e quando | Todos; no terreno só quando a tarefa tem lista |
| Modelos | 10 modelos | Modelo de pintura; usar uma tarefa de modelo | Gestão |
| Calendário | Mês | Dia e semana, com filtros | Gestão |
| Filtros e pesquisa | Só de trabalhos | Oito filtros de tarefas; a pesquisa encontra tarefas | Gestão |
| Comentários | Notas | Respostas e menções nas mesmas notas | Gestão e projecto; no terreno só os dirigidos à pessoa |
| Linha cronológica | Histórico | Apresentação com ícones | Gestão e projecto |
| Limite de tarefas em curso | Não | Alerta, sem bloquear | Gestão |
| Avisos | Notificações | "Já pode começar", "Acaba amanhã", "Tarefa atrasada" | Cada pessoa, só os seus |

As colunas usam os nomes que o sistema já tinha: Por fazer (por iniciar), Em curso (em execução), Pronta (em revisão), Bloqueada e Verificada (concluído).

## Dados novos

| Campo | Porque é preciso |
| --- | --- |
| `prioridade` e `etiquetas` na tarefa | Não havia onde guardar a classificação |
| `por`, `hora` e `retirado` em cada ponto | Para saber quem conferiu. O ponto retirado mantém o lugar, para respostas dadas sem rede não caírem noutro |
| `mencoes` e `resposta` na nota | Para avisar só quem interessa |
| `limite` na pessoa | O limite normal é 3; algumas funções podem precisar de outro |
| Acções `etiqueta.guardada`, `etiqueta.removida` e `tarefa.lista` | Ficam no mesmo histórico |

Para voltar atrás há uma cópia completa em `copias/2026-12-23-antes-do-quadro`, com instruções. Leva uma linha de protecção: sem ela, a versão anterior parava ao ler respostas a pontos juntados depois. Com ela, testada numa cópia da base, lê tudo e as tarefas ficam iguais.

## O que não foi feito, e porquê

- **Etiqueta "Revisão":** confunde-se com o estado Pronta. O sistema recusa etiquetas com nome de estado ou prioridade.
- **Etiquetas "Urgente" e "Prioritário":** são a prioridade da tarefa, para não haver duas formas de dizer o mesmo.
- **Editor de regras de automação:** traz configuração a mais para o que resolve. Ficaram três avisos automáticos.
- **Limite por equipa:** o limite por pessoa já mostra a sobrecarga. Pode juntar-se depois, se fizer falta.
- **Quadro para designers e arquitectos:** já têm o seu ecrã por relevância.

## Modo Terreno

O ecrã e o menu ficaram iguais. Só aparecem três coisas, e apenas quando existem: o botão "Lista", um comentário dirigido à pessoa e os avisos novos.

| Operação | Objectivo | Toques contados no sistema |
| --- | --- | --- |
| Ver o trabalho atribuído | 1 | 0, abre logo nele |
| Começar | 1 | 1 |
| Enviar fotografia | Até 3 | 1, mais os da câmara |
| Comunicar problema | 1 acção inicial | 1 para abrir; 4 até enviar sem foto |
| Concluir, com fotografia já enviada | 1 a 2 | 2 |
| Concluir com fotografia nova | 1 a 2 | 3, mais os da câmara |

Se a tarefa tiver pontos por conferir, junta-se um toque por cada ponto.

## Ficheiros

- **Novos:** `partilhado/quadro.ts`, `src/ecras/Quadro.tsx`, `src/ecras/Agenda.tsx`
- **Regras:** `partilhado/tipos.ts`, `estado.ts`, `calculos.ts`, `avisos.ts`, `modelos.ts`
- **Servidor:** `servidor/base.ts`
- **Ecrãs:** `Tarefa`, `TarefaTerreno`, `Trabalhos`, `Modelos`, `Pessoas`, `Tutorial`, `main.tsx`, `ui.tsx`, `avisos.tsx`, `graficos.tsx`, `estilo.css`
- **Outros:** `public/sw.js`, `testes/regras.test.ts`, `LEIA-ME.md`

## Testes

45 testes automáticos passam: os 34 anteriores, sem alteração, e 11 novos.

| Verificação pedida | Resultado |
| --- | --- |
| 1. Funcionalidades antigas | Os 34 testes anteriores passam |
| 2. Tarefas duplicadas | Nenhuma |
| 3. Quadro actualiza os dados | Confirmado a arrastar no navegador |
| 4. Permissões | Confirmado com coordenação, direcção, projecto e terreno |
| 5. Dependências | O quadro recusa e diz porquê |
| 6. Histórico | Cada mudança aparece na linha cronológica |
| 7. Filtros | Testados um a um |
| 8. Telemóvel | Sem sobras a 375 px de largura |
| 9. Modo Terreno | Mesmo menu e mesmos botões |
| 10. Regressões | A base de exemplo dá o mesmo resultado na versão antiga e na nova |

Os testes de ecrã foram feitos no navegador do computador, em tamanho de telemóvel. Falta um Android de gama baixa verdadeiro.

## Falta fazer: teste com trabalhadores

Só pessoas da obra podem validar a simplicidade. Sugestão: um marceneiro, um pedreiro, um pintor e um instalador, cada um com o seu telemóvel e sem ajuda.

| Tarefa | Conseguiu sozinho? | Toques | Tempo | Onde hesitou |
| --- | --- | --- | --- | --- |
| Abrir a aplicação | | | | |
| Dizer qual é o seu trabalho | | | | |
| Ver as instruções | | | | |
| Começar | | | | |
| Enviar uma fotografia | | | | |
| Comunicar um problema | | | | |
| Terminar | | | | |

No fim, pergunte: o que não percebeu? Prefere falar, fotografar ou tocar?
