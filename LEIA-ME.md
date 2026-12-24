# MQS Operações

Acompanha os trabalhos da Matola Quick Service do levantamento à entrega, em três áreas: interiores e mobiliário; pedras, tectos e iluminação; construção civil.

## Abrir

Precisa do Node.js 26 ou mais recente. Depois, dois cliques num destes ficheiros:

| Ficheiro | Para quê |
| --- | --- |
| `1 - Testar neste computador.bat` | Dados inventados, só neste computador |
| `2 - Testar com telemoveis no Wi-Fi.bat` | O mesmo, aberto aos telemóveis da mesma rede. O endereço aparece na janela preta |
| `3 - Comecar com dados da MQS.bat` | Base vazia e separada, para dados verdadeiros |
| `4 - Recuperar acesso da administracao.bat` | Convite novo para a administração, se esquecer a palavra-passe. Só nos dados da MQS |

## Entrar

- Cada pessoa entra com o número de telemóvel. Terreno, projecto e coordenação usam um PIN de 6 algarismos; direcção e administração, uma palavra-passe.
- **Primeira vez, com dados da MQS:** abra o ficheiro 3 neste computador e registe quem administra. Depois, em Pessoas, crie um convite para cada um. Serve uma vez, durante 7 dias.
- **Telemóvel ligado:** no terreno, o código escreve-se uma vez. Depois o telemóvel abre sempre no trabalho. A senha não fica guardada no telemóvel: fica uma chave que só serve nesse aparelho e que a administração pode desligar. Cada pessoa do terreno tem um telemóvel de cada vez; entrar noutro desliga o anterior.
- **Perdeu o código:** em Pessoas, abra a pessoa, "Acesso e telemóvel", "Dar código novo". O antigo deixa logo de servir. O novo vale 3 dias e, ao entrar, a pessoa escolhe o seu.
- **Perdeu o telemóvel:** no mesmo sítio, "Desligar" ou "Remover senha".
- **Saiu da empresa:** abra a pessoa em Pessoas e toque em Remover. O acesso fecha logo e o histórico fica.
- Cinco códigos errados fecham a entrada dessa pessoa durante 15 minutos.
- Dados de exemplo: o ecrã de entrada mostra as pessoas inventadas e preenche o acesso.

## Testar na internet (Cloudflare)

O repositório está pronto para o Cloudflare Workers. O GitHub guarda o código; o Cloudflare corre o sistema, com https.

1. No Cloudflare: Workers & Pages, Create application, Import a repository, e escolha `GESTAO-DE-OBRAS`. Tem de ser um **Worker**; um projecto do tipo Pages só mostra os ecrãs, sem login.
2. O nome do projecto tem de ser igual ao `name` em `wrangler.jsonc` (`gestao-de-obras`).
3. Deixe o comando de publicação `npx wrangler deploy` e não preencha a pasta de saída. Cada envio para o GitHub publica sozinho.

Esta versão usa **sempre dados inventados**, e quem tiver o endereço pode entrar com as pessoas de exemplo. Não ponha lá dados verdadeiros. Os registos e as fotografias ficam guardados no Cloudflare entre publicações. Para experimentar no computador: `npm run nuvem`.

## Os três ambientes

É o mesmo sistema e a mesma base de dados. O que muda é o ecrã, conforme "O que pode fazer" em Pessoas.

- **Terreno:** abre logo no trabalho do momento, com a fotografia de como deve ficar e botões grandes: Começar, Enviar foto, Falar, Tenho problema, Terminar e Ligar a quem coordena. Não é preciso escrever.
- **Gestão** (coordenação, direcção e administração): planeamento, verificação, relatórios. Em cada tarefa, "Juntar instruções ou fotografia" mostra ao terreno o que se quer, em texto curto, imagem ou voz. Os recados de voz aparecem em "Hoje" até alguém tocar em "Já ouvi".
- **Projecto** (designers e arquitectos): em Pessoas, escolha "Projecto". Abre com os projectos em imagens, por ordem de relevância: "Primeiro" (o cliente pediu alteração, para corrigir, parado, atrasado, ou acaba hoje ou amanhã), "Esta semana" e "Sem pressa". Cada pessoa vê só os projectos onde tem tarefas.
- **Ficha do cliente:** nome, localização, tipo de imóvel, tipologia, contactos, o que quer, o que precisa e quanto tem. Compara com a proposta orçamental. Tudo opcional, excepto o nome. No ecrã, preenche a coordenação, a direcção ou a administração; quem desenha só lê.
- **Pouco para preencher:** quem está fora do escritório toca, fotografa ou fala. Num documento, basta o ficheiro e o título sai do nome dele; o valor da proposta fica para o escritório. Escrever está sempre atrás de uma seta.
- **Documentos:** levantamento ou visita, referências, apresentação, projecto CAD, proposta orçamental e alterações do cliente. Todos opcionais. Imagem, PDF, DWG, DXF ou SKP, até 10 MB cada. "Juntar documento" pergunta o tipo e abre o ficheiro. Estados: Em curso, Pendente (espera aprovação) e Aprovado. Só a coordenação do trabalho, a direcção ou a administração aprova; mudar um documento aprovado põe-no outra vez em Pendente.
- O terreno não recebe a ficha do cliente nem os documentos, só o nome e o local.
- **Quadro e Calendário:** em Trabalhos, ao lado da Lista. Mostram as mesmas tarefas. Arrastar um cartão, ou usar os três pontos, passa pelas mesmas regras: não salta etapas, aprovações nem problemas por resolver.
- **Prioritária e etiquetas:** uma tarefa prioritária fica a vermelho e a piscar até ser entregue; a verificada fica a verde. Cada estado tem cor e sinal: amarelo por fazer, azul em curso, verde com certo quando pronta, preto parada. Quem pediu ao aparelho menos movimento vê o vermelho parado. A administração e a direcção gerem as etiquetas em Mais, Modelos (até 12).
- **Pontos a conferir:** a coordenação junta e retira pontos na tarefa ou usa a lista de um modelo. Fica escrito quem conferiu e quando.
- **Atribuir várias tarefas:** no início ou no trabalho, Atribuir. Escolhe-se a pessoa, marcam-se as tarefas e dão-se todas de uma vez. A pessoa recebe um só aviso.
- **Painel com movimento:** tocar numa fatia da rosca, ou no nome da situação, mostra esses trabalhos na lista ao lado; tocar outra vez volta ao que precisa de atenção. Atrás de uma seta está o gráfico das tarefas entregues por semana, no prazo e depois do prazo. Os gráficos usam as cores da MQS e o verde-petróleo, complementar do vermelho. Quem pediu ao aparelho menos movimento vê tudo parado.
- **Dentro de um trabalho:** à vista, a situação, os problemas e as etapas em curso. Atrás de setas, as etapas a seguir, os documentos, o cliente, os materiais e os registos.
- **Diário e evolução:** dentro de cada trabalho, em Registos. O diário mostra, dia a dia, a equipa, as tarefas, os problemas e as fotografias. A evolução mostra as fotografias do trabalho feito, por etapa e data. Juntam o que já foi registado; ninguém escreve nada a mais.
- **Disponibilidade:** no terreno, em baixo, "Como está hoje?": Disponível, Ocupado ou Não posso ir, com data e motivo opcionais. Sem data, vale só nesse dia. Quem não responde aparece "Sem indicação", nunca ausente. A coordenação vê quem está fora em Hoje e pode registar por outra pessoa; fica escrito quem registou. O motivo só o vêem a própria pessoa, a coordenação, a direcção e a administração.
- **Materiais e ferramentas:** no terreno, "Tenho problema", "Falta material" cria o pedido, com fotografia, voz ou texto. Aprova quem coordena o trabalho, a direcção ou a administração; o que eles próprios pedem fica logo aprovado. Mostra o que é preciso, o que já há e o que falta, regista entregas aos poucos e devoluções, e avisa quando o prazo da tarefa está em risco. Não tem preços nem controla armazém.
- **Relatório do dia:** no relatório de um trabalho, em Mostrar, escolha o dia. Sai para PDF ou WhatsApp.
- **Conversa:** o botão redondo abre a conversa de cada trabalho, com texto, fotografia ou voz. Entram quem coordena, quem lá tem tarefas e quem já escreveu; a direcção pode ler, mas não recebe avisos. Relógio: por enviar. Um certo: enviada. Dois: recebida por todos. Dois verdes: vista por todos. Tocar na hora da própria mensagem mostra quem a viu e deixa apagar. Os comentários antigos continuam no histórico da tarefa.
- **Imagem da entrada:** está em `public/entrada.webp`. Para a trocar, substitua o ficheiro e volte a construir.
- **Perfil:** fotografia, contacto, função e posição, tudo opcional. Cada pessoa muda a sua fotografia e o seu contacto em A minha conta; o resto muda-se em Mais, Pessoas. A equipa vê o contacto.
- **Limite de tarefas em curso:** 3 por pessoa, alterável em Pessoas, Função e equipa. O quadro avisa; não impede nada.
- **Falar:** com https, ou neste computador, grava dentro da página. No teste por Wi-Fi, o botão abre o gravador do telemóvel, se houver.
- **Ouvir:** lê a tarefa em voz alta quando o telemóvel tem voz em português. Se a coordenação gravou a explicação, toca essa gravação.

## Usar

- **Tutorial:** está em "Como usar" (no telemóvel, o ponto de interrogação), com os passos do trabalho de cada um.
- **Notificações:** o sino mostra o que chegou de novo. Som leve para uma notificação normal; sino para o urgente: trabalho parado, trabalho suspenso ou tarefa para corrigir. O som desliga-se na página das notificações. Só toca com o sistema aberto e depois do primeiro toque na página. Os ficheiros estão em `public/sons`.
- **Avisos com a aplicação fechada:** a pessoa toca em Activar uma vez. Só funciona em endereço seguro (https) ou neste computador; no teste por Wi-Fi, só toca com a página aberta. No iPhone é preciso juntar primeiro a aplicação ao ecrã principal. O toque segue pelo serviço do navegador (Google, Apple, Mozilla ou Microsoft) e vai vazio: nomes e texto só saem do servidor da MQS para o telemóvel. O som desse aviso é o do telemóvel. Para o serviço poder contactar a MQS, defina `MQS_CONTACTO` com um endereço da empresa ao publicar.
- **Setas:** o que é menos usado está fechado atrás de uma seta. No menu, está em "Mais".
- **Remover:** trabalhos, tarefas por começar, notas, fotografias, problemas ainda abertos, modelos, pessoas e convites têm botão de remover. Trabalhos e pessoas podem ser repostos. Fica sempre registado quem removeu.
- Uma tarefa já começada não se remove, para não perder o que foi feito.

## Limites desta versão

- No teste por Wi-Fi não há https: os códigos passam pela rede sem cifra. Use só uma rede de confiança.
- Ainda não há segundo factor para a direcção. Entra quando o sistema for publicado com https.
- Abrir sem rede e instalar no telemóvel exigem um endereço seguro (https). No teste por Wi-Fi, a página já aberta continua a registar sem rede, mas não a feche nem recarregue até a rede voltar.
- Não há ligação automática ao Primavera. Guarda-se só o número, escrito à mão.

## Onde está cada coisa

- `partilhado/`: regras, modelos e cálculos. São os mesmos no telemóvel e no servidor. Etapas de partida em `modelos.ts`.
- `servidor/`: recebe e guarda as acções. `src/`: os ecrãs. `testes/`: as regras testadas.
- `dados/exemplo` e `dados/real`: base de dados, fotografias, gravações, documentos e uma cópia da base por dia (as últimas 14). As cópias não incluem as fotografias e ficam no mesmo disco: copie a pasta `dados/real` para outro sítio.
- Repor o exemplo: feche o sistema e apague `dados/exemplo`.

## Alterar

`npm run testar`, `npm run construir`, `npm run iniciar`.
