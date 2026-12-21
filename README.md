# Lara

Primeira versão local em português do Brasil. Use apenas dados sintéticos. A demonstração grava o estado no armazenamento local do navegador. A tela de configuração permite restaurar os exemplos. Não use como livro financeiro real.

## Executar

Com Node.js 24 ou superior e npm, rode em um clone novo:

```sh
npm ci
LARA_DEMO=true npm run dev
```

Acesse http://127.0.0.1:3000. A opção de demonstração é restrita ao endereço local e desligada por padrão. Não exponha a aplicação ou um proxy com a opção ativa.

Para repetir a verificação, com Chrome instalado, use dois terminais. No primeiro:

```sh
npm run check
npm test
npm run build
LARA_DEMO=true npm run start -- --port 3187
```

No segundo:

```sh
node tests/browser.mjs
```

O teste de navegador usa perfis temporários e grava capturas na pasta ignorada .local. A suíte unitária usa uma instância PostgreSQL em memória via PGlite, sem acessar serviços reais.

## Cobertura

- Home com saldo de exemplo, próximos pagamentos manuais, projeção por 30 dias e cenário sem entradas previstas. Datas seguem America/Sao_Paulo.
- Fluxo de uma conta por vez. O filtro de categorias possui Marcar todas e Desmarcar todas. Uma seleção vazia esconde todos os itens. Filtros não recalculam o saldo. A posição no fechamento de hoje inclui pendências previstas.
- Cadastro e edição de registros da simulação, repetição mensal com quantidade definida e fila de itens sem categoria. Para datas inexistentes a operação pede revisão.
- Custos por categoria e exemplos de cartões, assinaturas, patrimônio e investimentos. Há valores ilustrativos fixos nestas telas. A conta principal e o apelido do investimento são editáveis.
- Contas permite prévia de CSV UTF-8 separado por ponto e vírgula, com cabeçalho id;data;nome;valor, data DD/MM/AAAA e números pt-BR. O leitor OFX simples usa FITID, DTPOSTED, TRNAMT e MEMO ou NAME. Limites de 2 MB e 5.000 linhas. A simulação não grava movimentos. Detecta IDs repetidos no lote e sugere vínculos por nome, data e direção, mesmo com valor divergente.
- O assistente local responde a consultas predefinidas sobre saldos e pagamentos. Não há comunicação com um modelo de IA, banco, Gmail, planilha, MCP ou WhatsApp.

## Infraestrutura em preparação

Em ambiente privado, configure a origem da aplicação, o endereço do projeto Supabase, o host do banco e o diretório privado conforme .env.example. O backend usa o certificado oficial, a credencial restrita de login e a chave pública de acesso à função. A configuração remota fica no Vault. A função access-check limita as operações pelo perfil do banco e por um identificador descartável de 60 segundos. Os processos da VPS não têm acesso às chaves dos provedores. O caminho local de configuração com LARA_LOCAL_TICKET_HELPER é opcional, exclusivo da origem de loopback e não deve ser habilitado em produção.

O login e a leitura de documentos usam consentimentos separados. A rota /auth/google solicita identificação. A rota /connections/google solicita leitura offline do Gmail e do Drive. O servidor valida a identidade Google cadastrada, nonce e a origem de retorno, preserva o token de renovação no Vault e mantém a importação desligada. Não carregar planilhas. O modo de teste exige reautorização periódica. A área autenticada mostra apenas o estado de preparação.

O banco opcional e o worker são independentes do estado do navegador nesta etapa. Para ambiente descartável, configure POSTGRES_PASSWORD no shell e use docker compose up -d db. Exporte DATABASE_URL para o PostgreSQL de teste na porta 55434, base e usuário lara. Os scripts de banco usam as variáveis do processo. Execute npm run db:migrate e npm run worker -- --once. Para manter o ciclo a cada minuto use npm run worker. O worker grava apenas simulações na fila do titular fictício. A rotina financeira exercita o cálculo de exemplo e as demais registram dependência de adaptador. Não ocorre sincronização externa. Para pausar, interrompa o worker. Para reprocessar de forma isolada, migre uma nova base de teste. Antes de migrar uma base existente, use pg_dump em formato custom e teste pg_restore em outra base.

## Próximas entregas

Persistência por titular e trilha de revisões, carga inicial diretamente dos bancos e cadastro dos compromissos no PostgreSQL, reconciliação por evidência e testes de paridade. Depois, adaptadores externos em leitura, IA, recorrências versionadas, cartões, documentos, controles complementares, MCP com permissões e rotinas em paralelo. Validar o banco servidor, OAuth, consentimentos, canais e restauração antes de qualquer troca de processo. Não implementar movimentação financeira.

## Produção

[Ver plano e condições de ativação](docs/Fases.md). As migrações em supabase/migrations pertencem ao projeto remoto. Não use o script db:migrate de demonstração no Supabase. Os dados da aplicação serão armazenados no PostgreSQL privado, sem dependência de Google Sheets.
