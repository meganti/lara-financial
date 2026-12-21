---
name: consultar-lara
description: Use quando o titular pedir à Lara uma consulta de saldo, previsão de saldo negativo ou custos do mês.
---

Use diretamente o servidor MCP lara conectado ao plugin. Não abra o navegador, a interface web da Lara, bancos ou outras fontes para substituir uma ferramenta ausente.

Escolha a ferramenta de acordo com a pergunta e envie um objeto vazio como argumento.

- saldo retorna o último saldo disponível da conta principal e o horário da consulta, quando disponível.
- projecao informa o mínimo e o primeiro dia negativo previsto em 30 dias com os lançamentos cadastrados.
- custos informa o consumo efetivado por categoria no mês atual em reais.

Quando o cliente solicitar autorização, use a conexão OAuth do próprio plugin. Se as ferramentas não aparecerem ou a sessão expirar, indique que a conexão de leitura precisa ser ativada no ChatGPT. Não solicite senhas ou tokens. Nunca estime um resultado que não tenha recebido.

Responda em português do Brasil, preserve valores, datas e ressalvas e informe a data da última atualização quando disponível. A Lara não executa pagamentos.
