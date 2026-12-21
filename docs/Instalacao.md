# Instalação privada da Lara

Este guia leva de um clone limpo a uma instalação individual com login Google e dados persistidos no Supabase. A primeira conta pode ser manual. Para experimentar a interface sem configurar serviços, siga a [demonstração local](../README.md#demonstração-local).

## 1. Preparar o ambiente

Use um computador com Git, Node.js 24, npm e a [CLI do Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started). Clone o repositório e execute `npm ci` como no README. Pare a demonstração. Use uma pasta separada e um projeto Supabase novo por titular.

Os exemplos de domínio terminam em `.invalid` e não apontam para um serviço real. **Não rode os scripts de implantação em `ops/` sem adaptá-los.** A configuração abaixo funciona em loopback, sem SSH, VPS ou domínio público. Não copie arquivos de credenciais nem restaure o banco de outra pessoa.

## 2. Criar o banco e a função de acesso

Crie um projeto Supabase vazio. Anote a referência do projeto. Confirme que a rede do servidor consegue alcançar `db.REFERENCIA.supabase.co` na porta 5432 pela conexão direta. O cliente em [lib/broker.ts](../lib/broker.ts) usa esse host com validação de certificado. Uma rede sem acesso ao endereço do banco precisa de conectividade compatível antes do login.

Na raiz do clone, substitua `REFERENCIA` pelo identificador do **seu** projeto. Se ainda não existir `supabase/config.toml`, execute primeiro `supabase init`. Não reinicialize uma configuração existente.

```sh
supabase login
supabase link --project-ref REFERENCIA
supabase db push --dry-run
```

Confira o projeto vinculado e a lista de migrações de [supabase/migrations](../supabase/migrations). Prossiga somente se o destino for a sua instância nova. As migrações criam o esquema `lara`, perfis restritos, segredos no Vault e tarefas programadas. Elas dependem do Vault, de funções de `pgcrypto` no esquema `extensions`, de `pg_cron` e de `pg_net`.

```sh
supabase db push
supabase functions deploy access-check --project-ref REFERENCIA
```

Mantenha a validação JWT ativa. A função usa `SUPABASE_DB_URL` no ambiente do Supabase. A aplicação web usa apenas o perfil restrito de login. Veja [migrações do Supabase](https://supabase.com/docs/guides/deployment/database-migrations) e [publicação de funções](https://supabase.com/docs/guides/functions/deploy).

No editor SQL do projeto, confira a estrutura sem imprimir credenciais.

```sql
select to_regclass('lara.book') as livro,
       to_regclass('lara.access_checks') as acessos,
       to_regclass('lara.audit_log') as auditoria;
```

As três colunas devem retornar nomes de tabelas. Se uma migração falhar, confira a primeira mensagem de erro e o histórico antes de continuar. Não use `db reset` em um projeto que contenha dados.

## 3. Restringir o login ao titular

No [Google Cloud](https://console.cloud.google.com/), configure a tela de consentimento e um cliente OAuth do tipo aplicação web. Se o projeto estiver em teste, adicione a conta do titular como usuário de teste. Para esta instalação local, cadastre o retorno exato abaixo.

```text
http://127.0.0.1:3187/auth/google/callback
```

O login solicita `openid email`. A aplicação confere o identificador estável `sub` e o e-mail verificado. Para obter o identificador, use a conta do titular no [OAuth 2.0 Playground do Google](https://developers.google.com/oauthplayground/). Solicite apenas `openid email`, autorize, troque o código pelo token e consulte `GET https://openidconnect.googleapis.com/v1/userinfo` no próprio Playground. Confira o e-mail e copie somente o campo `sub`. Preserve todos os dígitos como texto. Não envie tokens ao repositório ou a ferramentas de terceiros. Consulte a [referência do Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).

No Vault do seu projeto Supabase, cadastre estes três segredos.

| Nome | Conteúdo |
| --- | --- |
| `LARA_GOOGLE_CLIENT_ID` | ID do cliente OAuth web criado para a sua instalação |
| `LARA_GOOGLE_CLIENT_SECRET` | Segredo do mesmo cliente |
| `LARA_GOOGLE_OWNER` | Valor textual de `sub` da conta autorizada |

As migrações já geram `LARA_SESSION_SECRET`, `LARA_LOGIN_DB_PASSWORD`, `LARA_FINANCE_DB_PASSWORD` e `LARA_AI_DB_PASSWORD`. Não duplique os nomes. Confira a presença dos registros sem exibir os valores.

```sql
select name, count(*) from vault.secrets
where name in ('LARA_GOOGLE_CLIENT_ID', 'LARA_GOOGLE_CLIENT_SECRET',
               'LARA_GOOGLE_OWNER', 'LARA_SESSION_SECRET', 'LARA_LOGIN_DB_PASSWORD')
group by name;
```

Espere cinco nomes com uma ocorrência cada.

## 4. Configurar a aplicação web

Crie uma pasta privada **fora do repositório**. Restrinja o acesso à conta que executará o servidor. Em sistemas Unix, use permissões `700` na pasta e `600` nos arquivos. Guarde nela os três arquivos abaixo.

| Arquivo | Conteúdo |
| --- | --- |
| `anon` | Apenas o JWT da chave `anon` do projeto Supabase. O cliente envia um Bearer JWT. Não use `service_role` nem uma chave `sb_publishable_...` neste arquivo. |
| `ca.crt` | Certificado raiz do banco baixado das configurações de conexão do projeto, em PEM |
| `login.pgpass` | Uma linha no formato abaixo, substituindo o último campo pelo valor de `LARA_LOGIN_DB_PASSWORD` do seu Vault |

```text
db.REFERENCIA.supabase.co:5432:postgres:lara_login:SENHA_DO_PERFIL_LARA_LOGIN
```

Crie `.env.local` na raiz do clone. Substitua as duas referências e use o caminho absoluto da pasta privada. No Windows, use um caminho como `C:/lara-private`.

```dotenv
LARA_DEMO=false
APP_BASE_URL=http://127.0.0.1:3187
LARA_SUPABASE_URL=https://REFERENCIA.supabase.co
LARA_DB_HOST=db.REFERENCIA.supabase.co
LARA_PRIVATE_DIR=/caminho/absoluto/lara-private
LARA_MCP_ENABLED=false
```

Reabra o terminal se uma variável de demonstração continuar ativa. Na raiz do projeto, execute os comandos abaixo.

```sh
npm run check
npm test
npm run build
npm run start -- --port 3187
```

Entre em [http://127.0.0.1:3187](http://127.0.0.1:3187) e clique em **Entrar com Google**. Use exatamente esse endereço no navegador, no cliente OAuth e em `APP_BASE_URL`. A autorização de leitura do Gmail e Drive é opcional e separada. Não é necessária para o cadastro manual.

## Primeira conta

1. Em **Adicionar conta manual**, escolha um nome único, moeda, data e saldo de abertura. Use o saldo anterior ao primeiro lançamento que você vai cadastrar.
2. Abra **Contas** e confira a indicação **Principal**. Use **Tornar principal** para escolher a conta que alimenta a Home.
3. Em **Fluxo de caixa**, crie uma previsão pequena com data futura. Recarregue a página e confira se o lançamento persiste. Remova o exemplo antes de iniciar seu controle real.
4. Para importar um extrato, selecione a conta de destino e use **Contas → Importar OFX**. Confira a conta no botão de confirmação. O arquivo deve ter até 2 MB. Verifique as pendências em **Conciliação**.
5. Com os valores visíveis, abra **Contas → Conferir saldos** e compare com o banco. Confira datas e valores antes de corrigir a abertura. Para contas automáticas, a primeira abertura é estimada a partir do saldo e dos lançamentos consultados.
6. Siga o [roteiro de uso](../README.md#primeiro-uso). Em **Configuração**, restaurar a versão anterior afeta todo o livro pessoal. Isso não desfaz ações externas nem substitui o backup do banco e dos segredos.

## Integrações opcionais

Cada integração exige credenciais e configuração da própria pessoa. O código inclui adaptadores de exemplo. Não há configuração automática de terceiros a partir do clone.

| Recurso | Como preparar |
| --- | --- |
| Open Finance | Conecte as instituições no MCP.ai. Use os nomes do Vault `LARA_MCP_AI_ITAU`, `LARA_MCP_AI_NUBANK`, `LARA_MCP_AI_MERCADOPAGO`, `LARA_MCP_AI_WISE` e `LARA_MCP_AI_XP` apenas para provedores contratados. Cadastre em `lara.personal_connections` o nome exato de [providers.ts](../supabase/functions/access-check/providers.ts) e o UUID do item. Confira a titularidade antes de sincronizar. Para a XP, defina `allowed_account` e autorize posições individuais em `lara.verified_positions`. |
| Rotinas bancárias | Adapte projeto, caminhos, instituições e horários em [finance.sh](../ops/finance.sh) e nos arquivos de serviço e timer. O processo usa `finance.pgpass` com o perfil `lara_finance` e sua senha própria, além de `anon` e `ca.crt`. Selecione a primeira conta em **Contas** depois da coleta. Valide uma execução e as contas retornadas antes de ativar o timer. |
| IA | Guarde a chave do seu projeto em `LARA_OPENAI_API_KEY` no Vault. Revise `lara.ai_budget` antes de usar consultas pagas. Configure o limite mensal em centavos de dólar. O perfil `lara_ai` é usado no preparo das regras. |
| Comprovantes | Cadastre também o retorno `/connections/google/callback` na mesma origem. Ative as APIs do Gmail e Drive e autorize a leitura pela Lara. A descoberta vem desativada. Na sua cópia privada configure `formats` em [proofs.ts](../supabase/functions/access-check/proofs.ts) com remetente, assunto e prefixo bancário específicos para cada tipo de documento. Não publique os dados usados para a conciliação. |
| WhatsApp | Requer uma ponte própria, como n8n, a função `alert-claim`, destinatário e remetente próprios. A migração de entrega restringe o domínio do webhook. Adapte a restrição por nova migração antes de cadastrar `LARA_ALERT_HOOK` e `LARA_ALERT_TARGET` no Vault e habilitar `whatsapp`. O fluxo externo não está incluído no clone. |
| ChatGPT | Adapte a origem em [lib/mcp.ts](../lib/mcp.ts) e [mcp.json](../plugins/lara/mcp.json). Configure `LARA_MCP_CLIENT_ID`, `LARA_MCP_REDIRECT`, `LARA_MCP_ENABLED=true` e habilite `chatgpt_mcp` em `lara.integrations`. Verifique o consentimento de leitura e a recusa de consultas sem token. |

## Publicação em domínio próprio

Use uma origem HTTPS própria. Substitua a origem de produção nas listas de [lib/auth.ts](../lib/auth.ts) e [access-check/index.ts](../supabase/functions/access-check/index.ts). Atualize `APP_BASE_URL`, os retornos do Google e os testes que usam a origem anterior. Republique a função e recompile a aplicação. Trocar só o arquivo de ambiente não basta.

Para usar Docker, adapte [build.sh](../ops/build.sh), [private-web.sh](../ops/private-web.sh) e [lara.caddy](../ops/lara.caddy) **antes** de executar qualquer script. Revise destino SSH, caminhos, projeto Supabase, redes, nomes das imagens e contêineres, certificados e opções de MCP. Veja os [parâmetros exigidos](Operacao.md). Os arquivos de entrada do contêiner ficam em `/input` e o processo os copia para `/run/lara`. Mantenha a demonstração desativada. Confira em uma janela anônima se o site exige login e teste o acesso com o titular antes de inserir dados.

## Se algo falhar

| Sintoma | O que conferir |
| --- | --- |
| Redirecionamento incorreto no Google | Protocolo, host, porta e caminho exatos do callback. Confira se a conta está autorizada na tela de consentimento. |
| Login indisponível | Conexão direta ao banco, arquivo de certificado, usuário `lara_login`, JWT em `anon`, função publicada e quatro segredos de autenticação no Vault. |
| Login recusado para a conta esperada | Compare o `sub` com `LARA_GOOGLE_OWNER`. Não desative a verificação de titularidade. |
| Conflito ao salvar | Outra aba ou rotina já gravou uma versão. Anote a edição, recarregue e reaplique apenas o que ainda falta. |
| Sem contas do banco | A instalação começa vazia. Crie uma conta manual ou confira os vínculos e a rotina do provedor antes de importar. |
