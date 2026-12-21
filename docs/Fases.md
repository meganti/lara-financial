# Lara • Plano até a entrada em operação

Decisão de 21/12/2026. Este plano substitui o roteiro inicial. O PostgreSQL do Supabase guarda todos os registros, inclusive configurações, regras, histórico, correções, documentos e auditoria. O Vault guarda as chaves. A Lara não usa planilhas, nem na migração, nem como espelho ou contingência. Nenhuma rotina antiga deve ser desligada durante a preparação. O modo local usa apenas exemplos descartáveis.

## Acessos e estado inicial

| Frente | Configurado | Falta validar |
| --- | --- | --- |
| Supabase | Micro em São Paulo, esquema privado, sete tabelas com RLS, Vault, perfis sem login para separar privilégios | Perfis criados. Completar políticas por titular, testar restauração e negação por recurso |
| Hostinger e Cloudflare | VPS validada por SSH. Registro proxied e TLS verificados com resposta 404 na origem e no domínio | Preservar bloqueio até aprovação explícita da publicação |
| Google | Cliente de teste e usuário único. Login isolado da autorização de leitura | Testar login, verificar identidade, autorizar Gmail/Drive/Docs em leitura e renovação sem sessão. Rejeitar arquivos de planilha. O login funciona independentemente do consentimento financeiro |
| Open Finance | Credenciais REST no Vault. Lista de conexões validada nas cinco instituições pessoais | Testar saldos e cobertura, renovação, paginação e titularidade. Restringir operação e conta no servidor |
| OpenAI | Limite rígido de US$ 100/mês no projeto Financeiro e na chave restrita. Listagem de modelos verificada | Renovar antes de 20/01/2027 e ativar reserva de custo antes de cada chamada. Manter IA sem chamadas pagas até verificar todos os controles |
| n8n | Simulação interna de incidente aprovada nos testes do n8n, envio bloqueado | Ponte autenticada independente das credenciais de saída da Dax. Confirmar deduplicação, recibos, falha e retomada. Nunca enviar teste real |
| ChatGPT | Cliente alvo definido | Implementar MCP em HTTPS com OAuth, consentimento por escopo e revogação. Cadastrar no ChatGPT depois da publicação autorizada |

## Fases e condições de aceite

1. **Acessos e isolamento.** Terminar as verificações acima. Separar web, worker e monitoramento. Manter na Hostinger somente o acesso inicial restrito ao banco e as configurações não secretas. Rodar sem permissões administrativas. Testar recusa de identidade alheia, chave revogada e indisponibilidade de cada fonte. Nunca expor o Vault ao navegador.
2. **Persistência real.** Completar migrações, autorização por proprietário, edição com controle de versão, auditoria, reversão e documentos privados com hash. Remover a dependência de dados simulados na interface autenticada. Aceitar após recarregar em outro navegador e recuperar os mesmos registros, sem dados no armazenamento local.
3. **Itaú PF e abertura.** Obter saldo com horário, extrato paginado e agenda suportada, reconsultar pendências e fixar fronteira de abertura por conta e moeda. Se faltar histórico, indicar período incompleto. Arquivos bancários OFX servem de contingência. Conferir saldo no mesmo instante, sem ajuste fictício. Repetir lote e trocar ID pendente sem duplicação.
4. **Fluxo e recorrências.** Cadastrar regras diretamente na base a partir de instruções confirmadas, contratos e documentos. Tratar as referências antigas como casos de teste. Gerar ciclos semanais, quinzenais e mensais com vigência, antecipação, pausas e exceções. Testar calendário, edição na linha, filtros, marcação em massa, atraso e menor saldo de 30 dias. Cada total abre sua composição.
5. **Conciliação e documentos.** Processar mensagens e anexos autorizados em leitura. Preservar origem, versões, ordem e evidência. Usar IA para propor classificação, respeitando o limite mensal, e regras determinísticas para efetivação. Conferir divergência, estorno, par indistinguível, parcial e agrupamento. Movimento efetivo sem previsão entra uma vez. Pendências ambíguas aparecem no contador. O assistente explica e simula sem movimentar dinheiro.
6. **Cartões e custos.** Separar competência de consumo e liquidação em conta. Identificar cartão adicional pelo final da compra. Conciliar fatura, parcelas, reembolso, IOF e estornos. Implementar regras de duplicidade, cancelamentos e EO. Relatórios por categoria, período, favorecido e moeda. Testar fechamento e dupla cobrança.
7. **Controles e patrimônio.** Conferir abertura das outras contas, excluir contas empresariais e possíveis espelhos, manter moeda e cotação documentadas. Implementar apelidos, liquidez, metas, tributos, seguros, cashback e reembolsos. Verificar responsabilidade e vencimento antes de prever débitos. Não exibir conteúdo clínico.
8. **Rotinas e WhatsApp.** Executar às 08h e 20h em Porto Alegre, tributos às 09h e seguros às segundas. Tratar agenda excepcional, feriados e virada do mês. Separar incidentes técnicos de lembretes pessoais. Monitor independente da VPS detecta indisponibilidade. Alertar falha e recuperação pelo WhatsApp individual sem saldos, anexos ou segredos. Em timeout verificar o pedido e o recibo. Não repetir envio incerto.
9. **MCP da Lara.** Oferecer ao ChatGPT consultas de saldo, projeções e custos. Começar desativado. Autorizar cada cliente, registrar consultas minimizadas e negar acesso a chaves, documentos brutos, escrita ou movimentação. Testar expiração e revogação.
10. **Homologação e produção.** Conferir os cenários privados de referência com casos sintéticos, comparar com extratos reais e evidências autorizadas. Exigir divergências explicadas, uma semana em paralelo, virada de mês simulada, restauração verificada, orçamento testado, revisão de permissões e plano de retorno. Apresentar relatório por módulo. Somente após autorização liberar domínio e um emissor por canal. Em falha, bloquear efeitos, preservar recibos, retornar à versão anterior e retomar do cursor confirmado.

## Continuidade

Cada etapa termina com testes, registro das lacunas e procedimento de retorno. Uma fonte pendente bloqueia apenas seu uso real. Cronogramas e integrações seguem com dados sintéticos sem confundir simulação com homologação. Não executar pagamentos, aplicar recursos ou alterar ordens bancárias.


## Verificação de infraestrutura em 21/12/2026

O domínio responde com 404 e o cabeçalho X-Lara-Stage igual a reserved. O Caddy continua servindo os demais sistemas. A função de diagnóstico exige JWT e solicitação descartável gerada por perfil. O login pode iniciar o OAuth e validar uma sessão, o serviço bancário verifica as conexões pessoais e o de IA lista modelos. A função não devolve segredos dos provedores. Para uma nova verificação operacional na VPS, executar bash /opt/lara/check-access.sh. O relatório inclui apenas disponibilidade e códigos HTTP.

O perfil financeiro e o de IA não recebem acesso ao banco de credenciais. Para suspender uma integração, desabilitar seu perfil de conexão, remover solicitações ainda válidas e revogar a chave no provedor. Atualizar o segredo de mesmo nome no Vault durante a rotação. Validar a chave nova antes de revogar a antiga, salvo em caso de exposição. A primeira rotação da chave de IA precisa ocorrer antes de 20/01/2027. Acesso ao Google em modo de teste para leitura offline expira em sete dias. Homologar renovação antes de operar sem intervenção.

## Estado da execução

Consulte o [relatório de homologação por fase](Homologacao.md) para o estado posterior à configuração inicial e os testes ainda necessários.
