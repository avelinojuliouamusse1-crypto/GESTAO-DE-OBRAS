# MQS Operações

Gestão de trabalhos e obras da Matola Quick Service: quem faz o quê, até quando e com que prova, do levantamento à entrega.

- **Terreno:** botões grandes, fotografia e voz
- **Projecto:** ficha do cliente, documentos e aprovações
- **Gestão:** quadro, calendário, verificação e relatórios
- **Disponibilidade e materiais:** quem pode ir, o que falta e o que já chegou
- **Conversa** em cada trabalho, com avisos de enviada, recebida e vista

Apresentação em 3 páginas: [documentos/MQS-Operacoes-apresentacao.pdf](documentos/MQS-Operacoes-apresentacao.pdf)

## Começar

Precisa do [Node.js](https://nodejs.org) 26 ou mais recente.

```
npm install
npm run construir
npm run iniciar
```

Abra `http://localhost:8750`. Começa com dados inventados. Para correr os testes: `npm run testar`.

Para testar na internet, com Cloudflare Workers, veja "Testar na internet" no manual. Só os ecrãs, sem o servidor, não chegam para entrar.

O manual completo está em [LEIA-ME.md](LEIA-ME.md). Os dados da empresa ficam na pasta `dados`, só no computador onde o sistema corre, e não fazem parte deste repositório.
