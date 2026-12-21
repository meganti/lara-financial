# Lara · Finanças pessoais

A Lara mostra quando uma conta pode ficar negativa, organiza pagamentos recorrentes e reúne extratos, compras de cartão e investimentos. A interface é em português do Brasil. A Lara não movimenta dinheiro nem precisa de planilhas.

| Quero… | Por onde começar |
| --- | --- |
| Experimentar a interface | [Demonstração local](#demonstração-local) com dados fictícios, sem credenciais |
| Organizar minhas finanças | [Instalação privada](docs/Instalacao.md) com Google, Supabase e contas manuais ou OFX |
| Conectar provedores e publicar em outro domínio | [Integrações e hospedagem](docs/Instalacao.md#integrações-opcionais) |
| Operar minha instalação | [Operação](docs/Operacao.md) e [homologação](docs/Homologacao.md) |

Cada instalação privada atende **um único titular**. O acesso ao repositório permite copiar o código. Cada pessoa deve usar seu próprio banco de dados e suas próprias credenciais. Os scripts em `ops/` são modelos de implantação e exigem configuração própria. Para compartilhar apenas o código atual sem o histórico, use **Code → Download ZIP** no GitHub.

## Demonstração local

Instale [Git](https://git-scm.com/downloads) e [Node.js](https://nodejs.org/) com npm. Recomenda-se Node.js 24. Em **Code → HTTPS**, copie a URL do repositório e substitua `URL_DO_REPOSITORIO` no comando abaixo.

```sh
git clone URL_DO_REPOSITORIO lara-financial
cd lara-financial
npm ci
```

Se baixou o ZIP, extraia o arquivo, abra o terminal na pasta que contém `package.json` e execute apenas `npm ci`.

**macOS ou Linux**

```sh
LARA_DEMO=true npm run dev
```

**Windows PowerShell**

```powershell
$env:LARA_DEMO = "true"
npm run dev
```

Abra [http://127.0.0.1:3000](http://127.0.0.1:3000). A Home deve mostrar **Simulação** e contas de exemplo. Se a porta estiver ocupada, acrescente `-- --port 3297` ao comando de inicialização e use o novo número no endereço.

A demonstração salva as alterações no navegador, por endereço e porta. Use apenas dados fictícios. Em **Configuração → Restaurar demonstração**, você pode descartar as alterações locais. Para parar, pressione Ctrl+C. No PowerShell, execute `Remove-Item Env:LARA_DEMO` antes de iniciar uma instância privada na mesma janela.

## Primeiro uso

1. **Home** — Confira a conta principal e a previsão de 30 dias. A linha vermelha indica saldo negativo. O alerta informa o primeiro dia negativo e o menor saldo do período. Use **Simular sem receitas** para testar atrasos nos recebimentos. A simulação não altera lançamentos.
2. **Fluxo de caixa → Lançamento** — Experimente cadastrar “Internet”, valor `-120,00`, data futura, categoria **Casa**, situação **Manual**, frequência **Mensal** e 3 ocorrências. Salve. Para uma entrada, use um valor positivo.
3. **Recorrências** — Confira os três vencimentos. Uma série tem quantidade definida. A opção **A cada 14 dias** conta intervalos de duas semanas. Para vencimentos fixos nos dias 5 e 20, crie duas séries mensais.
4. **Fluxo de caixa** — Escolha uma conta, avance os meses pelas setas e filtre por categoria, nome ou valor. Clique no lançamento para editar. **Marcar todas** e **Desmarcar todas** ajustam o filtro de categorias.
5. **Conciliação** — Confira movimentos em revisão antes de confirmar. Se importar o extrato de uma despesa já prevista, confira a correspondência para evitar uma segunda baixa.
6. **Custos e Patrimônio** — Revise gastos por categoria e compare saldos por moeda. Na instalação privada, confira compras, faturas e posições de investimento. O pagamento de uma fatura não deve repetir o consumo já registrado nas compras.

| Situação | Quando usar |
| --- | --- |
| Manual | Você precisa fazer o pagamento. Ele aparece nos lembretes da Home. |
| Automático | A cobrança ocorre por débito automático. |
| Agendado | O pagamento já foi programado no banco. |
| Previsto | Existe uma estimativa, como uma receita futura. |
| Efetivado | O dinheiro já entrou ou saiu da conta. |

A demonstração não conecta bancos, Google, WhatsApp ou OpenAI. A instalação privada começa vazia. Veja como [criar a primeira conta e conferir o saldo](docs/Instalacao.md#primeira-conta).

## Desenvolvimento e testes

Na raiz do projeto, execute cada comando e confira o resultado antes de prosseguir.

```sh
npm run check
npm test
npm run build
```

O teste visual opcional requer Google Chrome e uma demonstração isolada na porta 3187. Inicie com `LARA_DEMO=true npm run dev -- --port 3187` ou defina a variável conforme o exemplo do PowerShell. Em outro terminal, na mesma pasta, execute os comandos abaixo.

```sh
node -e "require('node:fs').mkdirSync('.local',{recursive:true})"
node tests/browser.mjs
```

O teste usa exemplos fictícios e grava capturas em `.local/`. Confira se aparecem `1400 ok` e `390 ok`. Nunca aponte esse teste para uma sessão com dados reais.

**Problemas comuns**

- **GitHub retorna 404** — Confira a conta autenticada, o convite e a URL do repositório.
- **Apareceu o login Google em vez da demonstração** — Pare o servidor, confira `LARA_DEMO=true` e use o endereço local indicado no terminal.
- **Os exemplos voltaram ao início** — Confira se o navegador, o perfil, o host e a porta são os mesmos. Limpar os dados do site apaga a simulação.
- **Falha na instalação** — Confira `node --version` e `npm --version`. Execute `npm ci` na pasta do arquivo `package-lock.json`.

O banco descartável de `compose.yaml`, `npm run db:migrate` e `npm run worker` serve a uma simulação separada. A instalação privada usa exclusivamente as migrações de [supabase/migrations](supabase/migrations).
