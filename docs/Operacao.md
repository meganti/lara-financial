# Operação de uma instalação privada

Comece pelo [guia de instalação](Instalacao.md). Os scripts em `ops/` são modelos. Revise as permissões, os arquivos privados e os destinos antes de usá-los. Mantenha os parâmetros reais em arquivos externos ao repositório.

| Componente | Configuração necessária |
| --- | --- |
| `ops/build.sh` | Defina `LARA_SSH_TARGET` como um alias SSH autorizado. O destino deve ter Docker e um diretório de trabalho gravável. A chave do servidor precisa ser conhecida. O script envia apenas os arquivos da aplicação e compila a imagem `lara-private:local`. |
| `ops/private-web.sh` | Forneça a imagem como primeiro argumento. Defina `APP_BASE_URL`, `LARA_PROJECT_REF`, `LARA_WEB_NETWORK` e `LARA_DB_NETWORK`. Prepare redes privadas, certificados e os arquivos de login do guia. O MCP começa desativado. |
| `ops/lara.caddy` | Configure seu domínio, a rede do proxy e o destino interno. Verifique o retorno do login e a política de origem antes de abrir acesso externo. |
| `ops/lara-finance.service` | Configure `LARA_PROJECT_REF` e `LARA_SYNC_ACTIONS` em `/etc/lara/finance.env`. Para cada adaptador autorizado, use uma ação de extrato com prefixo `stage` e, se aplicável, uma de cartões ou investimentos com prefixo `products`. Separe as ações por espaço, por exemplo `LARA_SYNC_ACTIONS="stageITAU productsITAU"`. |
| `ops/lara-finance.timer` | Ajuste o horário e o fuso. Alinhe os limites de atraso de `lara.monitor()` à agenda por uma migração própria antes de habilitar alertas. |

## Dados e recuperação

A aplicação salva cada versão em `lara.book`. Uma edição baseada em versão antiga deve ser revista antes de nova tentativa. O banco limita cada versão a 4 MB e a API limita gravações a 3,5 MB. Monitore o crescimento do histórico.

O script `ops/restore-check.sql` testa uma cópia lógica em tabelas temporárias dentro de uma transação. Teste também a restauração integral de backups em um projeto isolado com tarefas externas desativadas. Preserve os segredos, certificados e vínculos do titular separadamente e fora do controle de versão.

## Antes de publicar código

Confira o diff preparado e os nomes dos arquivos. Não inclua arquivos locais, comprovantes, extratos, destinos de implantação ou credenciais. Confira a identidade de autoria do Git. Use uma cópia do código sem histórico para distribuir uma versão específica. Um ZIP produzido por `git archive` inclui todos os arquivos rastreados do commit selecionado, inclusive arquivos que tenham sido ignorados posteriormente.
