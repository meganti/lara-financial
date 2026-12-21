# Checklist de homologação

Execute em ambiente isolado, com dados fictícios. Use um registro privado para resultados, capturas de tela e identificadores.

- [ ] Rodar `npm ci`, `npm run check`, `npm test` e `npm run build`.
- [ ] Conferir a [navegação em telas largas e estreitas](../README.md#desenvolvimento-e-testes).
- [ ] Conferir a recusa de uma requisição anônima ao livro e de uma consulta MCP sem autorização.
- [ ] Testar edição simultânea, recuperação da versão anterior e importação duplicada de um extrato.
- [ ] Conferir os cenários com saldo negativo, sem receitas e com os valores ocultos.
- [ ] Confirmar o isolamento de contas, moedas e posições de investimento.
- [ ] Testar a rotina e a identificação de atraso sem enviar alertas a terceiros.
- [ ] Validar a restauração de uma cópia do banco em ambiente isolado e o retorno à versão anterior da aplicação.

Voltar ao [guia de operação](Operacao.md).
