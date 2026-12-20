"use client";
import { useState, useEffect, useRef, Fragment, type FormEvent } from "react";
import {
  House,
  ArrowRightLeft,
  CheckCheck,
  ChartColumn,
  TrendingUp,
  Wallet,
  SlidersHorizontal,
  Sparkles,
  X,
  Menu,
  Eye,
  EyeOff,
  Plus,
} from "lucide-react";
import {
  type State,
  type Entry,
  add,
  short,
  money,
  series,
  demo,
  shift,
  matches,
  monthly,
  cents,
  statuses,
  preview,
} from "../lib/domain";
import { readStatement } from "../lib/import";
import { Categories, Month } from "./filters";
import Chart from "./chart";
const names = [
  "Home",
  "Fluxo de caixa",
  "Conciliação",
  "Custos",
  "Categorias",
  "Recorrências",
  "Assinaturas",
  "Patrimônio",
  "Contas",
  "Configuração",
];
const icons = [
  House,
  ArrowRightLeft,
  CheckCheck,
  ChartColumn,
  null,
  null,
  null,
  TrendingUp,
  Wallet,
  SlidersHorizontal,
];
const cards = [
  ["Alimentação", 45000],
  ["Casa", 78000],
  ["Saúde", 52000],
  ["Transporte", 39000],
  ["Lazer", 26000],
] as const;
const key = "lara.local.demo.v2";
export default function Lara({ today }: { today: string }) {
  const [state, save] = useState(() => demo(today)),
    [ready, setReady] = useState(false),
    [page, setPage] = useState(0),
    [account, setAccount] = useState(state.primary),
    [month, setMonth] = useState(today.slice(0, 7)),
    [cats, setCats] = useState(state.categories),
    [query, search] = useState(""),
    [hidden, hide] = useState(false),
    [nav, showNav] = useState(false),
    [safe, simulate] = useState(false),
    [popup, show] = useState(""),
    [error, fail] = useState(""),
    [edit, setEdit] = useState<Entry>(),
    [answer, reply] = useState(""),
    [batch, report] = useState<ReturnType<typeof preview>>([]),
    [alert, warn] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    try {
      const data = localStorage.getItem(key);
      if (data) {
        const s: State = JSON.parse(data);
        save(s);
        setCats(s.categories);
        setAccount(s.primary);
      }
    } catch {
      warn("Armazenamento local indisponível.");
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(key, JSON.stringify(state));
      } catch {
        warn("As alterações só duram nesta janela.");
      }
  }, [state, ready]);
  useEffect(() => {
    if (popup) dialog.current?.showModal();
    else dialog.current?.close();
    fail("");
  }, [popup]);
  const change = (patch: Partial<State>, event: string) =>
    save({ ...state, ...patch, log: [event, ...state.log].slice(0, 100) });
  function go(i: number) {
    setPage(i);
    showNav(false);
    show("");
    setEdit(undefined);
    if (i === 1) {
      setMonth(today.slice(0, 7));
      setAccount(state.primary);
      setCats(state.categories);
      search("");
    }
    window.scrollTo(0, 0);
    document.querySelector("main")?.scrollTo(0, 0);
  }
  if (!ready) return <main aria-busy="true">Carregando Lara…</main>;
  const current = state.accounts.find(
    (a) => a.name === (page === 1 ? account : state.primary),
  )!;
  const fmt = (v: number, ccy = current.currency) =>
    hidden ? "••••" : money(v, ccy);
  const br = (v: number) => fmt(v, "BRL");
  const { actual, balance, points, difference, entries } = series(
    state,
    current.name,
    today,
    add(today, 30),
    page === 0 && safe,
  );
  const min = points.reduce((a, b) => (a.value <= b.value ? a : b));
  const first = points.find((p) => p.value < 0);
  const recovery =
    first && points.find((p) => p.date > first.date && p.value >= 0);
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const manual = state.entries
    .filter((e) => e.status === "Manual")
    .sort((a, b) => a.date.localeCompare(b.date));
  const review = state.entries.filter((e) => e.review);
  const rows = sorted.filter(
    (e) => e.date.startsWith(month) && matches(e, cats, query),
  );
  const end = add(shift(month, 1) + "-01", -1);
  const costs = state.categories
    .map((category) => {
      const bank = state.entries
        .filter(
          (e) =>
            e.date.startsWith(month) &&
            e.status === "Efetivado" &&
            e.category === category &&
            e.category !== "Fatura" &&
            e.value < 0 &&
            state.accounts.find((a) => a.name === e.account)?.currency ===
              "BRL",
        )
        .reduce((s, e) => s - e.value, 0);
      const card =
        month === today.slice(0, 7)
          ? cards.find((c) => c[0] === category)?.[1] || 0
          : 0;
      return { category, bank, card, total: bank + card };
    })
    .filter((c) => c.total)
    .sort((a, b) => b.total - a.total);
  const total = costs.reduce((s, c) => s + c.total, 0);
  function start(e?: Entry) {
    setEdit(e);
    show(e ? "Editar lançamento" : "Novo lançamento");
  }
  function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget),
      val = (s: string) => String(fd.get(s) || "").trim();
    try {
      const value = cents(val("value")),
        date = val("date"),
        status = val("status") as Entry["status"];
      if (!val("name") || !value)
        throw Error("Informe nome e valor diferente de zero.");
      if (status === "Efetivado" && date > today)
        throw Error("Movimentos futuros devem ficar previstos.");
      if (date < state.accounts.find((a) => a.name === val("account"))!.since)
        throw Error("Data anterior à abertura da conta de exemplo.");
      const count = Number(val("months") || 1);
      if (count > 1 && status === "Efetivado")
        throw Error("Não é possível repetir uma baixa.");
      const id = edit?.id || crypto.randomUUID();
      const e: Entry = {
        ...edit,
        id,
        name: val("name"),
        date,
        category: val("category"),
        account: val("account"),
        value,
        status,
        rule: count > 1 ? id : edit?.rule,
        review: val("category") === "A identificar",
      };
      const next = monthly(e, count);
      const all = state.entries.filter((a) => a.id !== id);
      change(
        { entries: [...all, ...next] },
        (edit ? "Editado" : "Criado") + " • " + e.name,
      );
      setMonth(date.slice(0, 7));
      setAccount(e.account);
      show("");
      setEdit(undefined);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const accounts = state.accounts.map((a) => (
    <option key={a.name}>{a.name}</option>
  ));
  const form = (
    <form onSubmit={submit} className="form" key={edit?.id || "new"}>
      <label>
        Lançamento
        <input required maxLength={100} name="name" defaultValue={edit?.name} />
      </label>
      <label>
        Valor (saídas com −)
        <input
          required
          name="value"
          placeholder="-300,00"
          defaultValue={
            edit ? (edit.value / 100).toFixed(2).replace(".", ",") : ""
          }
        />
      </label>
      <label>
        Data
        <input
          type="date"
          name="date"
          required
          defaultValue={edit?.date || today}
        />
      </label>
      <label>
        Conta
        <select name="account" defaultValue={edit?.account || current.name}>
          {accounts}
        </select>
      </label>
      <label>
        Categoria
        <select
          name="category"
          defaultValue={edit?.category || "A identificar"}
        >
          {state.categories.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Situação
        <select name="status" defaultValue={edit?.status || "Manual"}>
          {statuses.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {!edit && (
        <label>
          Ocorrências mensais
          <input
            name="months"
            type="number"
            min="1"
            max="36"
            defaultValue="1"
          />
        </label>
      )}
      {edit?.source && <p>Original do extrato • {edit.source}</p>}
      <button className="primary">
        Salvar {edit?.rule ? "esta ocorrência" : ""}
      </button>
    </form>
  );
  function ledger(e: Entry) {
    const a = state.accounts.find((v) => v.name === e.account)!;
    return (
      <button className="listline" key={e.id} onClick={() => start(e)}>
        <span>{short(e.date)}</span>
        <strong>{e.name}</strong>
        <span>{a.name}</span>
        <b>{fmt(e.value, a.currency)}</b>
      </button>
    );
  }
  const primary = state.accounts.find((a) => a.name === state.primary)!;
  return (
    <>
      <button className="hamb" aria-label="Menu" onClick={() => showNav(true)}>
        <Menu />
      </button>
      <aside className={nav ? "visible" : ""}>
        <div className="logo">
          lara<span>.</span>
        </div>
        <button className="closeNav" onClick={() => showNav(false)}>
          <X />
        </button>
        <nav>
          {names.map((name, i) => {
            const Icon = icons[i];
            return (
              <button
                key={name}
                aria-current={page === i ? "page" : undefined}
                className={Icon ? "" : "sub"}
                onClick={() => go(i)}
              >
                {Icon && <Icon size={19} />} {name}
                {i === 2 && review.length > 0 && (
                  <b className="badge">{review.length}</b>
                )}
              </button>
            );
          })}
        </nav>
        <footer>
          <strong>Marco</strong>
          <p>Demonstração • Dados fictícios</p>
        </footer>
      </aside>
      <main>
        <header>
          <h1>{names[page]}</h1>
          <div className="row">
            <button
              className="link"
              aria-label={hidden ? "Mostrar valores" : "Ocultar valores"}
              onClick={() => {
                hide(!hidden);
                reply("");
              }}
            >
              {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
              <span className="wide">
                {hidden ? "Mostrar" : "Ocultar"} valores
              </span>
            </button>
            {[1, 5].includes(page) && (
              <button className="primary" onClick={() => start()}>
                <Plus size={18} /> Lançamento
              </button>
            )}
          </div>
        </header>
        {alert && <p role="alert">{alert}</p>}
        {page === 0 && (
          <>
            <p>
              {primary.name} • Principal · {short(today)} · Simulação
            </p>
            <h2 className="amount">{fmt(primary.balance)}</h2>
            {difference !== 0 && (
              <p className="red">
                Saldo em revisão • Diferença de {fmt(difference)}. Projeção pela
                movimentação registrada.
              </p>
            )}
            <div className="row">
              <h2>Saldo nos próximos 30 dias</h2>
              <button aria-pressed={safe} onClick={() => simulate(!safe)}>
                {safe ? "Incluir receitas previstas" : "Simular sem receitas"}
              </button>
            </div>
            <Chart points={points} currency={primary.currency} hide={hidden} />
            <div className="row risk">
              <strong className={first ? "red" : "green"}>
                {first
                  ? "Negativo em " +
                    short(first.date) +
                    (recovery
                      ? " · Recuperação em " + short(recovery.date)
                      : " · Sem recuperação no período")
                  : "Sem saldo negativo previsto"}
              </strong>
              <span>
                Menor saldo em {short(min.date)} · <b>{fmt(min.value)}</b>
              </span>
            </div>
            <h2>Próximos pagamentos manuais</h2>
            {manual.length === 0 && <p>Nenhum pagamento manual pendente.</p>}
            {manual.map((e) => {
              const days = (Date.parse(e.date) - Date.parse(today)) / 86400000;
              return (
                <button
                  key={e.id}
                  className="listline"
                  onClick={() => start(e)}
                >
                  <span className={days <= 0 ? "tag warn" : "tag"}>
                    {days < 0
                      ? "Vencido"
                      : days === 0
                        ? "Hoje"
                        : days === 1
                          ? "Amanhã"
                          : "Em " + days + " dias"}
                  </span>
                  <span>{short(e.date)}</span>
                  <strong>{e.name}</strong>
                  <b>
                    {fmt(
                      -e.value,
                      state.accounts.find((a) => a.name === e.account)!
                        .currency,
                    )}
                  </b>
                </button>
              );
            })}
          </>
        )}
        {page === 1 && (
          <>
            <section className="filters">
              <select
                aria-label="Conta"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
              >
                {accounts}
              </select>
              <Categories
                all={state.categories}
                selected={cats}
                set={setCats}
              />
              <Month month={month} set={setMonth} today={today} />
              <input
                aria-label="Pesquisar"
                placeholder="Buscar por nome ou valor"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </section>
            <p className={difference ? "red" : "green"}>
              {difference
                ? "Diferença de " + fmt(difference)
                : "Saldo confere com a conta de exemplo"}{" "}
              · {fmt(actual)} · {rows.length} lançamentos
            </p>
            {month + "-01" < current.since && (
              <p>Histórico parcial a partir de {short(current.since)}.</p>
            )}
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Data",
                      "Lançamento",
                      "Valor",
                      "Situação",
                      "Categoria",
                      "Saldo final",
                    ].map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e, i) => (
                    <Fragment key={e.id}>
                      {e.date >= today && (!i || rows[i - 1].date < today) && (
                        <tr className="break">
                          <td colSpan={6}>
                            Projeção · saldos previstos no fim de cada dia
                          </td>
                        </tr>
                      )}
                      <tr onClick={() => start(e)} className="click">
                        <td>{short(e.date)}</td>
                        <td>
                          <button className="plain">{e.name}</button>
                        </td>
                        <td>{fmt(e.value)}</td>
                        <td>
                          <span
                            className={
                              "tag " +
                              (e.status === "Manual"
                                ? "warn"
                                : e.status === "Efetivado"
                                  ? "ok"
                                  : "")
                            }
                          >
                            {e.status}
                          </span>
                        </td>
                        <td>{e.category}</td>
                        <td className={balance(e.date) < 0 ? "red" : ""}>
                          {rows[i + 1]?.date !== e.date && fmt(balance(e.date))}
                        </td>
                      </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            {!rows.length && (
              <p>
                {!cats.length
                  ? "Nenhuma categoria selecionada."
                  : "Nenhum lançamento encontrado."}
              </p>
            )}
            {end >= current.since && (
              <div className="row risk">
                <strong>
                  Saldo {end >= today ? "previsto " : ""}em {short(end)} · conta
                  inteira
                </strong>
                <strong>{fmt(balance(end))}</strong>
              </div>
            )}
          </>
        )}
        {page === 2 && (
          <>
            <h2>{review.length} pendências</h2>
            <p>
              Movimentos sem finalidade confirmada. Selecione uma categoria para
              resolver.
            </p>
            {review.map(ledger)}
            <h2>Histórico local</h2>
            {state.log.map((v, i) => (
              <p key={i}>{v}</p>
            ))}
            {!state.log.length && <p>Sem alterações nesta demonstração.</p>}
          </>
        )}
        {page === 3 && (
          <>
            <Month month={month} set={setMonth} today={today} />
            <h2 className="amount">{br(total)}</h2>
            <p>Consumo em reais · contas e cartões · sem duplicar faturas</p>
            {costs.map((c) => (
              <div key={c.category} className="cost">
                <strong>{c.category}</strong>
                <progress value={c.total} max={total} />
                <span>Conta {br(c.bank)}</span>
                <span>Cartões {br(c.card)}</span>
                <b>{br(c.total)}</b>
              </div>
            ))}
          </>
        )}
        {page === 4 && (
          <>
            <form
              className="filters"
              onSubmit={(e) => {
                e.preventDefault();
                const v = String(
                  new FormData(e.currentTarget).get("new"),
                ).trim();
                if (
                  !v ||
                  state.categories.some(
                    (s) => s.toLowerCase() === v.toLowerCase(),
                  )
                )
                  return;
                change(
                  { categories: [...state.categories, v] },
                  "Nova categoria • " + v,
                );
                setCats([...cats, v]);
                e.currentTarget.reset();
              }}
            >
              <input
                name="new"
                required
                maxLength={50}
                placeholder="Nova categoria"
              />
              <button className="primary">Adicionar</button>
            </form>
            {state.categories.map((v) => (
              <button
                key={v}
                className="listline"
                onClick={() => {
                  go(1);
                  setCats([v]);
                }}
              >
                {v}
              </button>
            ))}
          </>
        )}
        {page === 5 && (
          <>
            <p>
              Ao criar um lançamento, escolha o número de ocorrências mensais.
            </p>
            {state.entries
              .filter(
                (v) => v.rule || ["Manual", "Agendado"].includes(v.status),
              )
              .sort((a, b) => a.date.localeCompare(b.date))
              .map(ledger)}
          </>
        )}
        {page === 6 && (
          <>
            <p>Custo mensal equivalente · exemplos</p>
            <h2 className="amount">{br(9500)}</h2>
            {["Cinema", "Nuvem", "Música"].map((n, i) => (
              <div className="listline" key={n}>
                <strong>{n}</strong>
                <span>{i === 1 ? "Anual" : "Mensal"}</span>
                <span>Ativa</span>
                <b>{br([4500, 2000, 3000][i])} / mês</b>
              </div>
            ))}
          </>
        )}
        {page === 7 && (
          <>
            <p>Patrimônio líquido · câmbio simulado de {br(500)} por dólar</p>
            <h2 className="amount">
              {br(
                11500000 -
                  500000 +
                  state.accounts.reduce(
                    (s, a) => s + a.balance * (a.currency === "USD" ? 5 : 1),
                    0,
                  ),
              )}
            </h2>
            <h2>Contas</h2>
            {state.accounts.map((a) => (
              <div className="listline" key={a.name}>
                <strong>{a.name}</strong>
                <span>{a.currency}</span>
                <span>{fmt(a.balance, a.currency)}</span>
                <b>{br(a.balance * (a.currency === "USD" ? 5 : 1))}</b>
              </div>
            ))}
            <h2>Investimentos</h2>
            <form
              className="filters"
              onSubmit={(e) => {
                e.preventDefault();
                const alias = String(
                  new FormData(e.currentTarget).get("alias"),
                ).trim();
                if (alias) change({ alias }, "Nome do investimento atualizado");
              }}
            >
              <input
                aria-label="Nome do investimento"
                name="alias"
                defaultValue={state.alias}
                required
              />
              <button>Salvar nome</button>
            </form>
            {[
              [state.alias, "Sparta prev advisory", "Previdência", 6000000],
              ["Reserva", "CDB", "Renda fixa", 4000000],
              ["Fundo global", "ETF", "Renda variável", 1500000],
            ].map(([n, s, c, v]) => (
              <div key={s} className="listline">
                <strong>{n}</strong>
                <span>{s}</span>
                <span>{c}</span>
                <b>{br(Number(v))}</b>
              </div>
            ))}
            <h2>Cartões · última fatura</h2>
            {state.entries.filter((e) => e.category === "Fatura").map(ledger)}
          </>
        )}
        {page === 8 && (
          <>
            <p>
              MCP.AI · aguardando acesso de servidor. Apenas contas de
              demonstração.
            </p>
            {state.accounts.map((a) => (
              <div className="listline" key={a.name}>
                <strong>{a.name}</strong>
                <span>{fmt(a.balance, a.currency)}</span>
                <span>
                  {series(state, a.name, today, today).difference
                    ? "Revisar saldo"
                    : "Saldo confere"}
                </span>
                <button
                  disabled={a.name === state.primary}
                  onClick={() =>
                    change({ primary: a.name }, "Conta principal • " + a.name)
                  }
                >
                  {a.name === state.primary ? "Principal" : "Tornar principal"}
                </button>
              </div>
            ))}
            <h2>Simular extrato</h2>
            <p>
              CSV com id;data;nome;valor ou OFX. Use dados fictícios. Nada será
              importado.
            </p>
            <section className="filters">
              <select
                aria-label="Conta para importar"
                value={account}
                onChange={(e) => {
                  setAccount(e.target.value);
                  report([]);
                }}
              >
                {accounts}
              </select>
              <input
                type="file"
                accept=".csv,.ofx"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  report([]);
                  fail("");
                  if (!file) return;
                  try {
                    if (file.size > 2000000) throw Error("Limite de 2 MB.");
                    report(
                      preview(readStatement(await file.text()), state, account),
                    );
                  } catch {
                    fail(
                      "Confira o formato do extrato, datas e valores. Limite de 2 MB.",
                    );
                  }
                }}
              />
            </section>
            <p role="alert">{error}</p>
            {batch.map((m, i) => (
              <div className="listline" key={i}>
                <span>{short(m.date)}</span>
                <strong>{m.name}</strong>
                <span>{m.result}</span>
                <b>
                  {fmt(
                    m.value,
                    state.accounts.find((a) => a.name === account)!.currency,
                  )}
                </b>
              </div>
            ))}
          </>
        )}
        {page === 9 && (
          <>
            <h2>Conexões e permissões</h2>
            {[
              "Google • leitura financeira não habilitada",
              "MCP.AI • cliente de servidor pendente",
              "IA • respostas locais de demonstração",
              "MCP da Lara • desativado",
              "WhatsApp e arquivamento • desativados",
              "Dados fictícios salvos somente neste navegador",
            ].map((v) => (
              <p key={v}>{v}</p>
            ))}
            <button
              onClick={() => {
                if (
                  confirm(
                    "Restaurar os exemplos e descartar suas alterações locais?",
                  )
                ) {
                  localStorage.removeItem(key);
                  location.reload();
                }
              }}
            >
              Restaurar demonstração
            </button>
          </>
        )}
      </main>
      <button
        className="float"
        aria-label="Conversar com a Lara"
        onClick={() => show("Lara")}
      >
        <Sparkles />
      </button>
      <dialog
        ref={dialog}
        onClose={() => show("")}
        className={popup === "Lara" ? "chat" : ""}
      >
        <div className="row">
          <h2>{popup}</h2>
          <button aria-label="Fechar" onClick={() => show("")}>
            <X size={18} />
          </button>
        </div>
        {popup === "Lara" ? (
          <>
            <p>Consulta local · IA ainda não conectada</p>
            <p>
              {answer ||
                "Pergunte sobre saldo, projeção ou pagamentos manuais."}
            </p>
            <form
              className="filters"
              onSubmit={(e) => {
                e.preventDefault();
                const q = String(
                  new FormData(e.currentTarget).get("question"),
                ).toLowerCase();
                reply(
                  /pag|manual/.test(q)
                    ? manual
                        .map((v) => short(v.date) + " • " + v.name)
                        .join(", ") || "Nada pendente"
                    : /saldo|negativ|proje/.test(q)
                      ? current.name +
                        " • Menor saldo em " +
                        short(min.date) +
                        ": " +
                        fmt(min.value)
                      : "Posso consultar o menor saldo ou listar pagamentos manuais.",
                );
                e.currentTarget.reset();
              }}
            >
              <input placeholder="Pergunte à Lara" name="question" />
              <button className="primary">Consultar</button>
            </form>
          </>
        ) : popup ? (
          form
        ) : null}
        {error && (
          <p role="alert" className="red">
            {error}
          </p>
        )}
      </dialog>
    </>
  );
}
