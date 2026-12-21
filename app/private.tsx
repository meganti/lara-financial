"use client";
import { useState } from "react";
import {
  cents,
  billLabel,
  connect,
  money,
  series,
  type State,
  type Stage,
} from "../lib/domain";
export type Change = (patch: Partial<State>, event: string) => void;
type Props = { s: State; change: Change; today: string; hidden: boolean };
export function Setup({
  s,
  change,
  today,
  hidden,
  staged,
}: { staged: Stage[] } & Props) {
  const [error, set] = useState("");
  return (
    <>
      <h2>Conexões pessoais</h2>
      <p>
        O saldo de abertura é estimado a partir do primeiro extrato do mês.
        Confira com o extrato anterior antes de confiar na projeção.
      </p>
      <p>
        A Wise mantém uma subconta por moeda. Na XP, apenas a conta pessoal
        identificada entra no fluxo.
      </p>
      {staged.map((b) => (
        <div key={b.account} className="listline">
          <strong>
            {b.bank} · {b.snapshot.currency} {b.account.slice(-4)}
          </strong>
          <span>
            {new Date(b.checked_at).toLocaleString("pt-BR", {
              timeZone: "America/Sao_Paulo",
            })}
          </span>
          <span>{b.snapshot.items.length} movimentos</span>
          <button
            onClick={() => {
              try {
                if (
                  b.bank === "XP Banking" &&
                  s.accounts.some(
                    (a) =>
                      a.external !== b.account &&
                      staged.some(
                        (x) => x.account === a.external && x.bank === b.bank,
                      ),
                  )
                )
                  throw Error();
                const next = connect(s, b, today);
                change(next, "Extrato • " + b.bank);
              } catch {
                set("Confira duplicidades, moeda e período.");
              }
            }}
          >
            {s.accounts.some((a) => a.external === b.account)
              ? "Atualizar"
              : "Incluir conta"}
          </button>
        </div>
      ))}
      <details open={!staged.length}>
        <summary>Adicionar conta manual</summary>
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              name = String(f.get("name")).trim();
            try {
              if (!name || s.accounts.some((a) => a.name === name))
                throw Error();
              const opening = cents(String(f.get("opening")));
              change(
                {
                  accounts: [
                    ...s.accounts,
                    {
                      name,
                      opening,
                      balance: opening,
                      currency: String(f.get("currency")),
                      since: String(f.get("since")),
                    },
                  ],
                  primary: s.primary || name,
                },
                "Abertura • " + name,
              );
              e.currentTarget.reset();
              set("");
            } catch {
              set("Confira o saldo e use um nome único.");
            }
          }}
        >
          <input
            name="name"
            placeholder="Nome da conta"
            required
            maxLength={80}
          />
          <select name="currency">
            {["BRL", "USD", "EUR", "GBP", "CAD"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <input
            name="since"
            type="date"
            required
            defaultValue={today.slice(0, 7) + "-01"}
            max={today}
          />
          <input name="opening" placeholder="Saldo inicial" required />
          <button className="primary">Adicionar</button>
        </form>
      </details>
      {!hidden &&
        s.accounts.map((a) => (
          <details key={a.name}>
            <summary>Conferir saldos · {a.name}</summary>
            <form
              className="filters"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                try {
                  change(
                    {
                      accounts: s.accounts.map((x) =>
                        x !== a
                          ? x
                          : {
                              ...a,
                              opening: cents(String(f.get("initial"))),
                              balance: a.external
                                ? a.balance
                                : cents(String(f.get("balance"))),
                            },
                      ),
                    },
                    "Conferência • " + a.name,
                  );
                } catch {
                  set("Confira os valores");
                }
              }}
            >
              <label>
                Abertura
                <input
                  required
                  name="initial"
                  defaultValue={(a.opening / 100).toFixed(2).replace(".", ",")}
                />
              </label>
              <label>
                Atual
                <input
                  required
                  name="balance"
                  disabled={!!a.external}
                  defaultValue={(a.balance / 100).toFixed(2).replace(".", ",")}
                />
              </label>
              <button>Conferir</button>
            </form>
          </details>
        ))}
      <p role="alert">{error}</p>
    </>
  );
}
export function Portfolio({ s, change, hidden, today }: Props) {
  const [error, set] = useState("");
  const fmt = (n: number, c: string) => (hidden ? "••••" : money(n, c));
  const assets = s.assets || [];
  return (
    <>
      <h2>Patrimônio por moeda</h2>
      <p>Posições da XP sem titularidade confirmada ficam fora do total.</p>
      <p>
        Contas + investimentos − dívidas cadastradas. Confira se um investimento
        já está incluído no saldo da conta.
      </p>
      {[...new Set([...s.accounts, ...assets].map((x) => x.currency))].map(
        (c) => (
          <section key={c}>
            <h2 className="amount">
              {fmt(
                s.accounts
                  .filter((a) => a.currency === c)
                  .reduce((n, a) => n + a.balance, 0) +
                  assets
                    .filter((a) => a.currency === c && a.group !== "Meta")
                    .reduce((n, a) => n + a.value, 0),
                c,
              )}
            </h2>
            {s.accounts
              .filter((a) => a.currency === c)
              .map((a) => (
                <div className="listline" key={a.name}>
                  {a.name}
                  <b>{fmt(a.balance, c)}</b>
                  {series(s, a.name, today, today).difference !== 0 &&
                    "Revisar"}
                </div>
              ))}
            {[
              ...new Set(
                assets.filter((a) => a.currency === c).map((a) => a.group),
              ),
            ].map((g) => (
              <details key={g} open>
                <summary>
                  {g} ·{" "}
                  {fmt(
                    assets
                      .filter((a) => a.currency === c && a.group === g)
                      .reduce((sum, a) => sum + a.value, 0),
                    c,
                  )}
                </summary>
                {assets
                  .filter((a) => a.currency === c && a.group === g)
                  .map((a) => (
                    <form
                      className="filters"
                      key={a.id}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const fd = new FormData(e.currentTarget);
                        try {
                          change(
                            {
                              assets: assets.map((x) =>
                                x !== a
                                  ? x
                                  : {
                                      ...a,
                                      alias: String(fd.get("alias")),
                                      date: today,
                                      value: cents(String(fd.get("value"))),
                                    },
                              ),
                            },
                            "Posição • " + a.name,
                          );
                        } catch {
                          set("Confira o valor");
                        }
                      }}
                    >
                      <span>
                        {a.name} · {a.date.split("-").reverse().join("/")}
                        {a.netValue != null && (
                          <small>
                            {" "}
                            · Bruto {fmt(a.value, c)} · Líquido{" "}
                            {fmt(a.netValue, c)}
                          </small>
                        )}
                      </span>
                      <input name="alias" required defaultValue={a.alias} />
                      {!hidden && (
                        <>
                          <input
                            required
                            name="value"
                            defaultValue={(a.value / 100)
                              .toFixed(2)
                              .replace(".", ",")}
                          />
                          <button>Atualizar</button>
                        </>
                      )}
                    </form>
                  ))}
              </details>
            ))}
          </section>
        ),
      )}
      <h2>Cartões · última fatura informada</h2>
      <p>
        Valores de referência. A fatura pode já ter sido paga e não reduz o
        patrimônio automaticamente.
      </p>
      {Object.entries(s.cards || {}).map(([key, c]) => (
        <div key={key} className="listline">
          <span>
            <strong>{c.card}</strong>
            <br />
            <small>{billLabel(s, key, c)}</small>
          </span>
          <span>{c.due?.split("-").reverse().join("/")}</span>
          {c.open && (
            <small>
              Em formação{c.open.estimated ? " · estimativa" : ""} ·{" "}
              {fmt(c.open.amount, "BRL")}
              {c.open.due
                ? " · " + c.open.due.split("-").reverse().join("/")
                : ""}
            </small>
          )}
          <b>{c.amount != null ? fmt(c.amount, "BRL") : "Indisponível"}</b>
        </div>
      ))}
      <h2>Investimentos, metas e cartões</h2>
      <p>
        Use valor negativo para a última fatura em aberto. Atualize após o
        pagamento.
      </p>
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            v = (x: string) => String(f.get(x)).trim();
          try {
            const value = cents(v("value"));
            if (v("group") === "Cartão" && value > 0) throw Error();
            change(
              {
                assets: [
                  ...assets,
                  {
                    id: crypto.randomUUID(),
                    name: v("name"),
                    alias: v("alias") || v("name"),
                    group: v("group"),
                    currency: v("currency"),
                    date: today,
                    value,
                  },
                ],
              },
              "Posição • " + v("name"),
            );
            e.currentTarget.reset();
            set("");
          } catch {
            set("Confira o valor e o sinal.");
          }
        }}
      >
        <input name="name" placeholder="Nome original" required />
        <input name="alias" placeholder="Apelido" />
        <select name="group">
          {[
            "Previdência",
            "Renda fixa",
            "Renda variável",
            "Fundo",
            "Cartão",
            "Meta",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select name="currency">
          {["BRL", "USD", "EUR", "GBP", "CAD"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input name="value" required placeholder="Valor" />
        <button>Adicionar</button>
      </form>
      <p role="alert">{error}</p>
    </>
  );
}
