# Lara

Aplicação pessoal em português do Brasil. A versão privada usa PostgreSQL e Vault no Supabase, autenticação Google e consultas bancárias em leitura. O domínio https://lara.meganti.com.br oferece acesso autenticado com Google para um único titular. Não há integração com planilhas ou execução de pagamentos.

## Ambiente local

Use Node.js 24 ou superior. Em clone novo, execute os comandos abaixo.

```sh
npm ci
npm run check
npm test
npm run build
```

Para demonstração isolada com dados fictícios, use LARA_DEMO=true npm run dev. A demonstração usa localStorage e somente em loopback. Nunca habilite esse modo para acesso externo ou use dados reais nele. Os scripts db:migrate, worker e compose.yaml servem apenas para simulação em banco descartável. O teste tests/browser.mjs requer demonstração na porta 3187 em um perfil vazio.

Para a aplicação privada, use LARA_DEMO=false e as variáveis do .env.example. A opção LARA_LOCAL_TICKET_HELPER existe apenas para 127.0.0.1 na porta 3187. Ela executa o auxiliar local cadastrado, com um digest de uso único, para autenticar cada chamada. O serviço da VPS usa certificado e credencial restrita do perfil de login. O cookie HttpOnly é verificado no Supabase para cada operação. Tokens dos provedores não entram no navegador. A autorização Google para leitura é independente do login.

## Operação privada

- As migrações remotas ficam em supabase/migrations. Identificadores pessoais de conexão são cadastrados diretamente no banco. A função access-check é publicada com JWT obrigatório e todos os arquivos da pasta homônima.
- O banco mantém versões por titular em lara.book. A edição envia a versão conhecida e rejeita colisões. Restaurar cria outra versão. O histórico consome espaço proporcional ao volume do livro. O limite por versão é 4 MB e a interface limita as gravações a 3,5 MB. Antes de carga histórica extensa, migrar a gravação para registros incrementais.
- O extrato usa a data da fonte e centavos. A primeira abertura usa saldo consultado menos lançamentos efetivados do mês. É uma estimativa até confronto independente. Contas e patrimônio permanecem separados por moeda. Não converter valores com câmbio presumido.
- A classificação inicial usa regras e um mapa de termos genéricos gerado pela OpenAI. O botão de IA manda somente a pergunta para interpretar a intenção. As consultas e contas são calculadas no servidor. Cada requisição reserva cinco centavos de dólar no mês UTC, inclusive falhas. O sistema não reutiliza a diferença entre reserva e gasto real.
- O timer lara-finance.timer invoca ops/finance.sh às 08h, 09h e 20h em Porto Alegre. Verifique systemctl list-timers lara-finance.timer e journalctl -u lara-finance.service. A execução parcial precisa ser investigada mesmo se outras contas estiverem atualizadas. O cron lara-watchdog no Supabase verifica atraso por instituição e registra falhas e recuperações. A fila de notificações é entregue pela ponte do n8n conforme a configuração privada do provedor dax.
- Para pausar, use systemctl disable --now lara-finance.timer e aguarde o término do ciclo em andamento. Para suspender o monitor, use cron.unschedule com o nome lara-watchdog. Preserve versões, incidentes e recibos. Suspenda o contêiner com docker stop lara-web. Não altere outros serviços nem o Caddy.
- A leitura do ChatGPT depende de duas configurações independentes, LARA_MCP_ENABLED e lara.integrations.enabled. O cliente oficial tem identificador fixado em LARA_MCP_CLIENT_ID, retorno exato em LARA_MCP_REDIRECT e consentimento do titular por escopo. O código dura um minuto e o token dura 15 minutos. O titular pode revogar todas as sessões na configuração. Não há ferramenta de escrita.

Consulte o [plano de fases](docs/Fases.md) e o [relatório de homologação](docs/Homologacao.md).
