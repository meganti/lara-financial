# Homologação privada da Lara

Registro de 21/12/2026. A data corresponde às consultas, sem garantia de atualização em tempo real. O sistema não paga contas, não dá ordens e não envia mensagens. A demonstração permanece isolada. Nenhum arquivo de planilha foi usado.

| Fase | Implementado e verificado | Trabalho restante antes da liberação |
|---|---|---|
| 1. Acesso | Google validado com renovação e leitura dos metadados de perfil do Gmail e Drive. Login pessoal, Vault e perfis separados. | Sair do modo de teste Google para autonomia e rotacionar a chave de IA antes de 20/01/2027. |
| 2. Base | Livro privado versionado por titular, auditoria, restauração lógica, controle de concorrência e validação da sessão. | Testar restauração de backup completo em ambiente isolado e migrar para persistência incremental antes de cargas extensas. |
| 3. Extratos | Conexões pessoais fixadas no servidor. Contas empresariais excluídas. Abertura estimada, lote repetido sem duplicação, suporte a OFX manual. | Conferir abertura independente, resolver conta duplicada e moeda conflitante. Recuperar pendências tardias de competências anteriores. |
| 4. Fluxo | Previsão de 30 dias, agenda do banco, edição, pesquisa, filtros, recorrência semanal, a cada 14 dias e mensal, exceção e encerramento. | Conferir compromissos manuais, regras de feriados, vigência e exceções do titular. |
| 5. Conciliação | Movimentos sem previsão entram no extrato. Vínculos por nome normalizado, sinal e data. Diferenças ficam em revisão. Regras e classificação de termos genéricos pela IA. Evidência por ID de PDF, Docs ou trecho de Gmail com hash. | Validar o fluxo documental com anexos autorizados, automatizar descoberta e extração, testar vínculos parciais, agrupados, mudanças de ID e estornos. |
| 6. Cartões | Últimas faturas em separado, lançamentos pendentes, categoria por compra e custo em reais sem somar a fatura classificada como tal. | Conferir espelhos, cartões adicionais, pagamentos não identificados, parcelamentos, IOF e ciclo fechado. |
| 7. Patrimônio | Posições com apelidos e originais, agrupamento por moeda e classe, metas e saldos parciais. | Tratar liquidez, posição encerrada, câmbio documentado, duplicidade de ativos, tributos, seguros, cashback e reembolso completos. |
| 8. Operação | Timer privado na Hostinger. Monitor de atraso de extratos por instituição no Supabase a cada dez minutos. Fila retida com deduplicação. Ponte n8n simulada. | Ensaiar falha e recuperação da VPS, autenticar a ponte até o destinatário e validar recibos. Nenhum envio liberado. |
| 9. MCP | Rotas OAuth para cliente previamente registrado, PKCE, consentimento por escopo, consultas de leitura, expiração e revogação. Testes locais de autorização. | Registrar cliente e callback do ChatGPT, testar via HTTPS após autorização e rever compatibilidade do cliente. Duplo bloqueio ativo. |
| 10. Produção | Compilação local, testes automatizados, validação no Chrome com sessão real e domínio bloqueado. | Completar homologação financeira, uma semana em paralelo, virada de mês, backup, ensaio de retorno e autorização de publicação e canais. |

## Interpretação dos números

A abertura é estimada no primeiro lote. Uma diferença inicial igual a zero é consequência da fórmula. Nunca interpretar isso como auditoria independente. Se uma origem falhar, a última consulta permanece e a nova versão pode estar incompleta. O monitor de atraso não confere a integridade de cada conta. As tabelas privadas de preparação conservam os últimos lotes aceitos, separados do livro que alimenta a Home.

O projeto recebe sete conexões pela API, mesmo com chaves distintas. A lista permitida contém apenas as cinco pessoais. As duas contas correntes XP com mesma numeração aguardam validação e não compõem a soma automática. Na Wise, uma conta em reais trouxe movimento em CLP sem valor na moeda da conta. O extrato em conflito foi retido. Estão disponíveis quatro outras moedas da Wise. Nunca somar moedas sem conversão verificada.

## Segurança e retorno

Para bloquear o acesso web, manter o 404 no Caddy e parar apenas o contêiner da Lara. Para interromper leituras, pausar o timer conforme o README. Antes de restabelecer, conferir a última versão, os lotes e os incidentes. Restaurar uma versão pelo aplicativo não revoga consentimentos ou chaves e não desfaz chamadas externas. O monitor apenas grava eventos na base. Para revogar um cliente, usar Configuração. Para desligar o MCP, manter a opção da aplicação e o provedor no banco desativados.

## Ensaio de infraestrutura

A imagem lara-private:review-1 foi compilada na VPS com o contexto restrito de ops/build.sh. O contêiner lara-web respondeu apenas em 127.0.0.1 na porta 3187. A raiz respondeu 200 e o início do login respondeu 307. A origem pública continuou em 404. O teste de autenticação completa foi feito na aplicação local. Não houve troca de rota. O contêiner de homologação é temporário e não reinicia automaticamente após reboot.

Os testes locais incluem banco PostgreSQL descartável, restrição de orçamento, recuperação de versão, repetição de lote, agenda, estorno de efeito por substituição de pendência, controle de escopo, uso único de código e revogação do MCP. A validação no Chrome incluiu o filtro vazio e a seleção de todas as categorias. O uso real do ChatGPT e o envio de WhatsApp permanecem bloqueados.
