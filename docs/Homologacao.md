# Lara em operação autenticada

## Atualização de 21/12/2026

O titular autorizou a publicação autenticada e os alertas individuais pela Dax. Esta seção substitui os estados históricos abaixo. O domínio HTTPS usa o contêiner lara-r6 com imagem release-6. Há duas redes Docker, lara-proxy para o Caddy e lara-db6 para conexão IPv6 com o banco. Não há publicação direta de portas. Verificar a conexão do Caddy à rede lara-proxy após recriar seu contêiner. A versão anterior lara-r5 fica disponível para retorno. As configurações da rota anterior e de bloqueio estão na VPS em /opt/lara/route-5.bak e /opt/lara/route-reserved.bak. Para retornar, restaurar unicamente a rota caddy-local/lara.caddy, validar o Caddyfile completo e recarregar o Caddy.

| Área | Verificação atual | Pendente |
|---|---|---|
| Acesso | Login do titular em HTTPS verificado no Chrome. A gravação anônima recebeu 403. Valores ocultos por padrão. | Renovação de leitura fora do teste do Google e rotação da credencial da IA. |
| Livro | Teste de restauração lógica de 14 tabelas na mesma sessão PostgreSQL, com igualdade integral. Histórico inválido rejeitado pelo banco. | Testar restauração integral de backup do provedor em ambiente isolado. Migrar versões extensas para alterações incrementais. |
| Extratos | Reconsulta de até 14 dias do mês anterior respeitando a abertura. Intervalos truncados são subdivididos e lotes incompletos são recusados. Teste de virada de ano com lançamento tardio. | Comprovar saldos anteriores, conferir incidentes durante a semana e revisar lotes que excedam os limites por dia. |
| Fluxo e conciliação | Mensalidades variáveis com previsão substituída por agendamento e efetivação. As nove pendências foram resolvidas. Pagamentos divididos ou agrupados exigem conta, data, descrição, direção, categoria compatível e soma exata. | Testar ambiguidades e estornos reais, feriados e vigências. |
| Documentos | Descoberta de avisos de dois remetentes autenticados em 45 dias. Apenas data e valor únicos no texto permitem associação automática. Conferidos 13 hashes. | A leitura do texto interno de PDFs não está implementada. |
| Cartões e patrimônio | A tela separa a parcial da fatura fechada e mostra a confirmação por pagamento correspondente. A troca de identificador preserva a categoria de correspondências únicas. Compras fora da janela são mantidas. XP mostra bruto e líquido quando disponíveis. A posição manual de previdência tem data de referência. | Testes de fechamento, parcelas, IOF, liquidez, duplicidades e câmbio. |
| Alertas | Um envio individual registrado pela Dax. Simulação separada do Supabase até o n8n com resposta HTTP 200, sem segundo envio. Monitor verifica cada conta no livro. | Confirmar o recebimento no aparelho e o primeiro recibo automático de evento real. |
| ChatGPT | Plugin privado 1.1.0 em plugins/lara. O catálogo público lista saldo, projecao e custos. Cada ferramenta sem token recebeu 401. O navegador não comprova uma consulta MCP. | Consentimento do titular e primeira consulta autenticada. |
| Produção | Compilação na VPS e 41 testes locais. | Semana de operação paralela, revisão de recuperação e pendências acima. |

A função alert-claim usa autenticação própria com um código descartável válido por 90 segundos. O webhook recebe apenas o código. O servidor decide o destinatário e a mensagem, sem saldos ou documentos. O cron lara-alerts verifica a fila a cada minuto. Recibos desconhecidos não são reenviados. Consultar lara.outbox e comparar o dispatch_id com o pedido da Dax antes de intervir. Para pausar, desabilitar dax em lara.integrations e conferir eventos em curso. Para bloquear leituras do ChatGPT, desabilitar chatgpt_mcp e revogar os acessos na configuração.

## Histórico anterior à autorização


Registro de 21/12/2026. A data corresponde às consultas, sem garantia de atualização em tempo real. O sistema não paga contas, não dá ordens e não envia mensagens. A demonstração permanece isolada. Nenhum arquivo de planilha foi usado.

| Fase | Implementado e verificado | Trabalho restante antes da liberação |
|---|---|---|
| 1. Acesso | Google validado com renovação e leitura dos metadados de perfil do Gmail e Drive. Login pessoal, Vault e perfis separados. | Sair do modo de teste Google para autonomia e rotacionar a chave de IA antes de 20/01/2027. |
| 2. Base | Livro privado versionado por titular, auditoria, restauração lógica, controle de concorrência e validação da sessão. | Testar restauração de backup completo em ambiente isolado e migrar para persistência incremental antes de cargas extensas. |
| 3. Extratos | Conexões pessoais fixadas no servidor. Contas empresariais excluídas. Abertura estimada, lote repetido sem duplicação, suporte a OFX manual. | Conferir abertura com o extrato anterior, monitorar novas contas e diferenças entre moedas. Recuperar pendências tardias de competências anteriores. |
| 4. Fluxo | Previsão de 30 dias, agenda do banco, edição, pesquisa, filtros, recorrência semanal, a cada 14 dias e mensal, exceção e encerramento. | Conferir compromissos manuais, regras de feriados, vigência e exceções do titular. |
| 5. Conciliação | Movimentos sem previsão entram no extrato. Vínculos por nome normalizado, sinal e data. Diferenças ficam em revisão. Regras e classificação de termos genéricos pela IA. Evidência por ID de PDF, Docs ou trecho de Gmail com hash. | Validar o fluxo documental com anexos autorizados, automatizar descoberta e extração, testar vínculos parciais, agrupados, mudanças de ID e estornos. |
| 6. Cartões | Últimas faturas em separado, lançamentos pendentes, categoria por compra e custo em reais sem somar a fatura classificada como tal. | Conferir espelhos, cartões adicionais, pagamentos não identificados, parcelamentos, IOF e ciclo fechado. |
| 7. Patrimônio | Posições com apelidos e originais, agrupamento por moeda e classe, metas e saldos parciais. | Tratar liquidez, posição encerrada, câmbio documentado, duplicidade de ativos, tributos, seguros, cashback e reembolso completos. |
| 8. Operação | Timer privado na Hostinger. Monitor de atraso de extratos por instituição no Supabase a cada dez minutos. Fila retida com deduplicação. Ponte n8n simulada. | Ensaiar falha e recuperação da VPS, autenticar a ponte até o destinatário e validar recibos. Nenhum envio liberado. |
| 9. MCP | Rotas OAuth para cliente previamente registrado, PKCE, consentimento por escopo, consultas de leitura, expiração e revogação. Testes locais de autorização. | Registrar cliente e callback do ChatGPT, testar via HTTPS após autorização e rever compatibilidade do cliente. Duplo bloqueio ativo. |
| 10. Produção | Compilação local, testes automatizados, validação no Chrome com sessão real e domínio bloqueado. | Completar homologação financeira, uma semana em paralelo, virada de mês, backup, ensaio de retorno e autorização de publicação e canais. |

## Interpretação dos números

A abertura é estimada no primeiro lote. Uma diferença inicial igual a zero é consequência da fórmula. Nunca interpretar isso como auditoria independente. Se uma origem falhar, a última consulta permanece e a nova versão pode estar incompleta. O monitor de atraso não confere a integridade de cada conta. As tabelas privadas de preparação conservam os últimos lotes aceitos, separados do livro que alimenta a Home.

O projeto recebe sete conexões pela API, mesmo com chaves distintas. A lista permitida contém apenas as cinco pessoais. Na XP, a conta pessoal foi identificada por um saldo inequívoco e fixada pelo identificador estável. Não há comparação por saldo nas atualizações. Os dados antigos de preparação não autorizados ficam inacessíveis pela visão do aplicativo. Posições da corretora exigem confirmação individual ou evidência de movimentação. Uma posição nova não herda a autorização de outra. As cinco subcontas da Wise mantêm saldos separados. Um débito em moeda estrangeira foi conferido com o valor na moeda da conta no extrato da Wise. Outros movimentos sem essa comprovação continuam sujeitos à verificação.

## Regras e evidências

O banco privado guarda os identificadores autorizados, regras específicas do titular, links de documentos e valores de liquidação. Eles não são distribuídos com o código. Para restaurar em outro projeto, recupere o backup privado antes de ligar qualquer rotina. Aplicar apenas as migrações resulta em uma instalação sem as autorizações financeiras individuais.

As regras usam sentido, descrição normalizada, banco, data e valor exatos quando cabível. Uma evidência coletiva exige a quantidade esperada de movimentos. Permanece em revisão se houver sobra ou falta. As classificações manuais prevalecem sobre as sugestões automáticas. A categoria descreve a finalidade. A situação registra se o pagamento foi efetivado ou segue pendente.

A IA classifica termos de mercado e avalia critérios de conciliação sem receber nomes, identificadores, saldos ou valores do livro. O servidor confere a unicidade de cada par e só vincula pagamento de fatura com instituição, moeda, valor e data idênticos. As demais correspondências dependem de evidência. Pagamentos de fatura, aportes identificados e transferências internas ficam fora do consumo. Débitos em conta continuam afetando o fluxo. Em Custos, cartões pendentes têm composição e total próprios.

## Segurança e retorno

Para bloquear o acesso web, manter o 404 no Caddy e parar apenas o contêiner da Lara. Para interromper leituras, pausar o timer conforme o README. Antes de restabelecer, conferir a última versão, os lotes e os incidentes. Restaurar uma versão pelo aplicativo não revoga consentimentos ou chaves e não desfaz chamadas externas. O monitor apenas grava eventos na base. Para revogar um cliente, usar Configuração. Para desligar o MCP, manter a opção da aplicação e o provedor no banco desativados.

## Ensaio de infraestrutura

A imagem lara-private:review-2 foi compilada na VPS com o contexto restrito de ops/build.sh. O contêiner lara-web respondeu apenas em 127.0.0.1 na porta 3187. A raiz respondeu 200 e o início do login respondeu 307. A origem pública continuou em 404. O teste de autenticação completa foi feito na aplicação local. Não houve troca de rota. O contêiner de homologação é temporário e não reinicia automaticamente após reboot.

Os testes locais incluem banco PostgreSQL descartável, restrição de orçamento, recuperação de versão, repetição de lote, agenda, estorno de efeito por substituição de pendência, controle de escopo, uso único de código e revogação do MCP. A validação no Chrome incluiu o filtro vazio e a seleção de todas as categorias. O uso real do ChatGPT e o envio de WhatsApp permanecem bloqueados.
