import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyBook,
  connect,
  reconcile,
  repeat,
  series,
  type Stage,
  type Entry,
} from "../lib/domain";
import { valid } from "../supabase/functions/access-check/book";
import { summary, ask } from "../supabase/functions/access-check/assistant";
import { notices } from "../supabase/functions/access-check/routine";
import { authorize, challenge } from "../lib/mcp";
import { POST } from "../app/mcp/route";
const today = "2026-12-21";
const m = { id: "bank1", name: "Internet", date: today, value: -11200 };
const b: Stage = {
  bank: "Teste",
  account: "test1",
  checked_at: today,
  snapshot: {
    balance: 5000,
    currency: "BRL",
    since: "2026-12-01",
    until: today,
    items: [m],
  },
};
const s = connect(emptyBook(), b, today);
const e: Entry = {
  ...m,
  id: "rule",
  category: "Casa",
  account: s.primary,
  status: "Manual",
  value: -10000,
};
test("abertura, titular e repetição de lote", () => {
  assert.equal(valid(s, today), true);
  assert.equal(s.accounts[0].opening, 16200);
  assert.deepEqual(connect(s, b, today), s);
  assert.equal(series(s, s.primary, today, today).difference, 0);
  assert.throws(() =>
    connect(
      s,
      { ...b, snapshot: { ...b.snapshot, items: [{ ...m, value: 10 }] } },
      today,
    ),
  );
  assert.equal(valid({ ...s, primary: "outro" }, today), false);
  assert.equal(valid({ ...s, entries: [e, e] }, today), false);
  assert.equal(
    valid({ ...s, entries: [{ ...e, date: "2026-02-30" }] }, today),
    false,
  );
});
test("conciliação preserva evidência e diferença", () => {
  const rows = reconcile({ ...s, entries: [e] }, s.primary, [m], today);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].expected, -10000);
  assert.equal(rows[0].original?.value, -11200);
  assert.equal(rows[0].review, true);
  assert.equal(rows[0].category, "Casa");
  assert.equal(rows[0].status, "Efetivado");
});
test("originais iguais e IDs distintos ficam visíveis", () => {
  const rows = reconcile(
    { ...s, entries: [e] },
    s.primary,
    [m, { ...m, id: "bank2" }],
    today,
  );
  assert.equal(rows.length, 3);
  assert.equal(rows.filter((x) => x.review).length, 2);
});
test("ciclos com âncora, ano bissexto e virada", () => {
  assert.deepEqual(
    repeat({ ...e, date: "2028-01-31" }, 3, "mensal").map((x) => x.date),
    ["2028-01-31", "2028-02-29", "2028-03-31"],
  );
  assert.equal(repeat(e, 2, "semanal")[1].date, "2026-12-28");
  assert.equal(repeat(e, 2, "quinzenal")[1].date, "2027-01-04");
});
test("alertas e consultas não exibem credenciais ou histórico", () => {
  const x = { ...s, entries: [...s.entries, e] };
  assert.deepEqual(
    notices(x, today).map((n) => n.kind),
    ["manual", "negative"],
  );
  assert.match(summary(x, "projecao", today), /negativo/);
  assert.doesNotMatch(summary(x, "custos", today), /Internet/);
  assert.throws(() => summary(x, "pagar"));
});
test("MCP fechado e PKCE S256", async () => {
  assert.equal((await POST(new Request("https://example.org"))).status, 404);
  assert.throws(() => authorize(new URLSearchParams()));
  assert.equal(
    challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  );
});
import { portfolio, classification } from "../lib/domain";
test("cartão pendente substituído sem duplicação e fatura fora dos custos", () => {
  const p = {
    ...m,
    id: "card:test:1",
    value: 4500,
    card: "Cartão",
    category: "A identificar",
    currency: "BRL",
    hint: "Eating out",
  };
  const a = portfolio(
    s,
    "card:test",
    {
      purchases: [{ ...p, pending: true }],
      card: "Cartão",
      bill: { due: today, amount: 12000 },
    },
    today,
  );
  assert.equal(a.purchases?.[0].category, "Alimentação");
  assert.doesNotMatch(summary(a, "custos", today), /Alimentação/);
  const b = portfolio(
    a,
    "card:test",
    { purchases: [{ ...p, id: "card:test:2" }] },
    today,
  );
  assert.equal(b.purchases?.length, 1);
  assert.match(summary(b, "custos", today), /Alimentação/);
  assert.equal(classification("Unknown"), "A identificar");
});
test("atualiza o ativo e mantém o apelido", () => {
  const asset = {
    id: "inv:1",
    group: "Fundo",
    currency: "BRL",
    value: 123,
    name: "Original",
    alias: "Original",
    date: today,
  };
  const next = portfolio(
    { ...s, assets: [{ ...asset, alias: "Reserva" }] },
    "investments",
    { assets: [asset] },
    today,
  );
  assert.equal(next.assets?.[0].alias, "Reserva");
  assert.equal(next.assets?.[0].name, "Original");
});
import { bankSchedule, pause } from "../lib/domain";
test("agenda só entra uma vez e não duplica baixa", () => {
  const planned = { ...m, id: "next", date: "2026-12-22" };
  const entries = bankSchedule(s, s.primary, [m, planned, planned], today);
  assert.equal(entries.length, 2);
  assert.equal(bankSchedule({ ...s, entries }, s.primary, [], today).length, 1);
  assert.throws(() => pause(entries, entries[1], true));
});
test("pausa preserva os eventos já efetivados", () => {
  const plan = repeat({ ...e, rule: e.id }, 4, "mensal");
  plan[2].status = "Efetivado";
  assert.deepEqual(pause(plan, plan[1], true), [plan[0], plan[2]]);
});
import { reserve } from "../supabase/functions/access-check/assistant";
import { PGlite } from "@electric-sql/pglite";
import { book } from "../supabase/functions/access-check/book";
import { readFileSync } from "node:fs";
test("revisões por titular, concorrência, restauração e última reserva permitida", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create schema lara;create table lara.ai_budget(scope text primary key,monthly_limit_usd_cents integer);insert into lara.ai_budget values('lara',5);create table lara.audit_log(owner_id text,actor text,event text);",
    );
    const ddl = readFileSync(
      "supabase/migrations/20261221170000_private_book.sql",
      "utf8",
    ).split("revoke all")[0];
    await db.exec(ddl);
    await db.exec(
      "create table lara.bank_stage(bank text,account text);create table lara.personal_connections(bank text,allowed_account text);create table lara.portfolio_stage(bank text,source text,snapshot jsonb);create table lara.verified_positions(bank text,account text,asset_id text);" +
        readFileSync(
          "supabase/migrations/20261221194000_visible_accounts.sql",
          "utf8",
        ).split("revoke all")[0],
    );
    await db.exec(
      "insert into lara.bank_stage values('XP Banking','allowed'),('XP Banking','excluded');insert into lara.personal_connections values('XP Banking','allowed')",
    );
    assert.deepEqual(
      (await db.query("select account from lara.visible_accounts")).rows,
      [{ account: "allowed" }],
    );

    const sql = {
      begin: (run: any) =>
        db.transaction(async (tx) => {
          const tag = async (
            parts: TemplateStringsArray,
            ...values: unknown[]
          ) => {
            const text = parts.reduce(
              (str, part, i) => str + (i ? "$" + i : "") + part,
              "",
            );
            return (await tx.query(text, values)).rows;
          };
          tag.json = JSON.stringify;
          return run(tag);
        }),
    };
    await assert.rejects(
      book(sql, "one", {
        action: "save",
        version: 0,
        book: {
          ...s,
          accounts: s.accounts.map((x) => ({ ...x, external: "excluded" })),
        },
      }),
    );
    assert.deepEqual(
      await book(sql, "one", { action: "save", version: 0, book: s }),
      { version: 1 },
    );
    assert.deepEqual(
      await book(sql, "one", { action: "save", version: 0, book: s }),
      { conflict: true },
    );
    assert.deepEqual(await book(sql, "two", { action: "undo", version: 1 }), {
      conflict: true,
    });
    assert.deepEqual(
      await book(sql, "one", {
        action: "save",
        version: 1,
        book: { ...s, entries: [] },
      }),
      { version: 2 },
    );
    assert.deepEqual(await book(sql, "one", { action: "undo", version: 2 }), {
      version: 3,
    });
    assert.equal(
      (await db.query<any>("select payload from lara.book where revision=3"))
        .rows[0].payload.entries.length,
      1,
    );
    assert.equal(await reserve(sql), true);
    assert.equal(await reserve(sql), false);
  } finally {
    await db.close();
  }
});
import { grants } from "../supabase/functions/access-check/mcp";
test("consentimento MCP exige o cliente, o escopo e um código único com revogação", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create schema lara;create table lara.integrations(provider text,enabled boolean);insert into lara.integrations values('chatgpt_mcp',true);" +
        readFileSync(
          "supabase/migrations/20261221173000_mcp_grants.sql",
          "utf8",
        ).split("revoke all")[0],
    );
    const sql = async (parts: TemplateStringsArray, ...args: unknown[]) =>
      (
        await db.query(
          parts.reduce((s, p, i) => s + (i ? "$" + i : "") + p, ""),
          args,
        )
      ).rows;
    const d = {
      client: "demo",
      code: "1".repeat(64),
      challenge: "p".repeat(43),
      redirect: "https://chatgpt.com/example",
      scope: "saldo",
      token: "2".repeat(64),
    };
    await grants(sql, "one", { ...d, action: "consent" });
    await assert.rejects(grants(sql, "two", { ...d, action: "exchange" }));
    await assert.rejects(
      grants(sql, "one", { ...d, client: "wrong", action: "exchange" }),
    );
    assert.equal(
      (await grants(sql, "one", { ...d, action: "exchange" })).scope,
      "saldo",
    );
    await assert.rejects(grants(sql, "one", { ...d, action: "exchange" }));
    await assert.rejects(
      grants(sql, "one", { ...d, action: "mcp", tool: "custos" }),
    );
    await db.exec(
      "create table lara.book(owner_id text,revision int,payload jsonb);create table lara.audit_log(owner_id text,actor text,event text)",
    );
    await db.query("insert into lara.book values('one',1,$1::jsonb)", [
      JSON.stringify(s),
    ]);
    const all = {
      ...d,
      scope: "saldo projecao custos",
      code: "3".repeat(64),
      token: "4".repeat(64),
    };
    await grants(sql, "one", { ...all, action: "consent" });
    await grants(sql, "one", { ...all, action: "exchange" });
    for (const tool of all.scope.split(" ")) {
      const r = await grants(sql, "one", { ...all, action: "mcp", tool });
      assert.equal(r.answer, summary(s, tool));
    }
    assert.equal(
      (await db.query("select event from lara.audit_log")).rows.length,
      3,
    );
    await db.exec(
      "update lara.mcp_grants set token_until=now()-interval '1 minute'",
    );
    await assert.rejects(
      grants(sql, "one", { ...all, action: "mcp", tool: "saldo" }),
    );
    await grants(sql, "one", { action: "revoke" });
    await assert.rejects(grants(sql, "one", { ...d, action: "mcp" }));
  } finally {
    await db.close();
  }
});
import {
  classify,
  type Rule,
} from "../supabase/functions/access-check/classify";
test("regra exata é distinta do reembolso e respeita sentido e titular", () => {
  const rules: Rule[] = [
    {
      code: "fixed",
      direction: -1,
      category: "Auxílio",
      pattern: "pix enviado teste$",
      amount: 12345,
      review: false,
    },
    {
      code: "default",
      direction: -1,
      category: "Reembolso",
      pattern: "pix enviado teste$",
      review: false,
    },
  ];
  const entries = [-12345, -12346, 12345].map((value) => ({
    ...e,
    value,
    name: "PIX enviado Téste",
  }));
  assert.deepEqual(
    classify({ ...s, entries }, rules, {}).entries.map((e) => e.category),
    ["Auxílio", "Reembolso", "Casa"],
  );
  assert.equal(
    classify(
      { ...s, entries: [{ ...entries[0], manualCategory: true }] },
      rules,
      {},
    ).entries[0].category,
    "Casa",
  );
});
test("evidência exige quantidade, conta e data", () => {
  const rules: Rule[] = [
    {
      code: "test",
      direction: -1,
      category: "Tributo",
      pattern: "internet",
      amount: 10000,
      on_day: today,
      bank: "Teste",
      expected_count: 2,
      review: false,
    },
  ];
  assert.equal(
    classify({ ...s, entries: [e] }, rules, {}).entries[0].review,
    true,
  );
  const rows = classify(
    { ...s, entries: [e, { ...e, id: "two" }, { ...e, date: "2026-12-20" }] },
    rules,
    {},
  ).entries;
  assert.deepEqual(
    rows.map((x) => x.category),
    ["Tributo", "Tributo", "Casa"],
  );
});
import { linkBills } from "../supabase/functions/access-check/classify";
test("vincula quitação única, bloqueia par duplicado e não altera saldo", () => {
  const payment = { ...s.entries[0], category: "Fatura" };
  const card = {
    ...m,
    id: "p",
    category: "Fatura",
    card: "Teste · 0000",
    currency: "BRL",
  };
  const state = { ...s, entries: [payment], purchases: [card] };
  const policy = { sameDayUnique: "link" };
  assert.equal(linkBills(state, policy).entries[0].settlement, "p");
  assert.equal(
    linkBills({ ...state, purchases: [card, { ...card, id: "b" }] }, policy)
      .entries[0].settlement,
    undefined,
  );
  assert.equal(
    linkBills({ ...state, purchases: [{ ...card, value: -1 }] }, policy)
      .entries[0].settlement,
    undefined,
  );
  assert.equal(linkBills(state, {}).entries[0].settlement, undefined);
  assert.equal(
    series(linkBills(state, policy), s.primary, today, today).actual,
    s.accounts[0].balance,
  );
});

import { positionValues } from "../supabase/functions/access-check/providers";
test("posição bruta XP preserva o líquido e não afeta outros bancos", () => {
  const x = {
    type: "FIXED_INCOME",
    status: "ACTIVE",
    balance: "91.10",
    amount: "100.00",
  };
  assert.deepEqual(positionValues(x, true), { value: 10000, netValue: 9110 });
  assert.deepEqual(positionValues(x, false), { value: 9110 });
  assert.deepEqual(positionValues({ ...x, amount: null }, true), {
    value: 9110,
  });
});
test("previsão variável baixa uma vez por mês mesmo com outro valor e dia", () => {
  const plan = {
    ...e,
    variableRule: "test",
    rule: "annual",
    name: "Serviço",
    date: "2026-12-01",
  };
  const paid = s.entries[0];
  const run = (entries: Entry[]) =>
    classify(
      { ...s, entries },
      [
        {
          code: "test",
          direction: -1,
          pattern: "^internet$",
          category: "Casa",
          review: false,
        },
      ],
      {},
    ).entries;
  const rows = run([plan, paid]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].expected, plan.value);
  assert.equal(rows[0].value, m.value);
  assert.equal(rows[0].original?.name, m.name);
  assert.equal(rows[0].review, false);
  assert.deepEqual(run(rows), rows);
  assert.equal(
    run([plan, paid, { ...paid, id: "other", ref: "other" }]).length,
    3,
  );
  assert.equal(run([{ ...plan, date: "2027-01-01" }, paid]).length, 2);
});

import {
  fullRange,
  windowStart,
} from "../supabase/functions/access-check/providers";
test("virada de ano preserva a abertura e recupera lançamentos tardios uma vez", () => {
  const jan = "2027-01-02";
  assert.equal(windowStart(jan, today), today);
  assert.equal(windowStart(jan, b.snapshot.since), "2026-12-18");
  assert.equal(windowStart(jan), "2027-01-01");
  const batch = {
    ...b,
    checked_at: jan,
    snapshot: {
      ...b.snapshot,
      since: "2026-12-18",
      until: jan,
      balance: 4000,
      items: [m, { ...m, id: "late", date: "2026-12-31", value: -1000 }],
    },
  };
  const next = connect(connect(s, batch, jan), batch, jan);
  assert.equal(next.entries.length, 2);
  assert.equal(series(next, s.primary, jan, jan).difference, 0);
});
test("lote truncado é subdividido e origem divergente invalida o conjunto", async () => {
  const read = async (from: string, to: string) => ({
    account: from,
    total: from === to ? 1 : 2,
    results: [{ id: from }],
  });
  const result = await fullRange(read, () => true, "2026-12-31", "2027-01-01");
  assert.equal(result.results.length, 2);
  assert.equal(
    (
      await fullRange(
        read,
        (r) => r.account !== "2027-01-01",
        "2026-12-31",
        "2027-01-01",
      )
    ).incomplete,
    true,
  );
});
test("agendamento com ID substituído carrega a confirmação manual para o extrato", () => {
  const due = { ...m, id: "p", date: "2027-01-03" };
  const entries = bankSchedule(s, s.primary, [due], today);
  const plan = {
    ...s,
    entries: entries.map((x) =>
      x.scheduled ? { ...x, category: "Casa", manualCategory: true } : x,
    ),
  };
  const result = connect(
    plan,
    {
      ...b,
      snapshot: {
        ...b.snapshot,
        scheduled: [],
        items: [{ ...due, id: "new" }],
      },
    },
    due.date,
  );
  assert.equal(result.entries.length, 2);
  assert.equal(result.entries[1].category, "Casa");
  assert.equal(result.entries[1].status, "Efetivado");
});
test("cartão preserva pendências anteriores ao intervalo e confirmação após troca de ID", () => {
  const p = {
    ...m,
    id: "c:1",
    value: 100,
    card: "Cartão",
    currency: "BRL",
    category: "Casa",
    pending: true,
    manualCategory: true,
  };
  const state = {
    ...s,
    purchases: [p, { ...p, id: "c:2", date: "2026-12-01" }],
  };
  const next = portfolio(
    state,
    "c",
    {
      from: "2026-12-18",
      until: "2027-01-01",
      purchases: [
        {
          ...p,
          id: "c:3",
          pending: false,
          manualCategory: false,
          category: "A identificar",
        },
      ],
    },
    "2027-01-01",
  );
  assert.deepEqual(
    next.purchases?.map((x) => [x.id, x.category]),
    [
      ["c:2", "Casa"],
      ["c:3", "Casa"],
    ],
  );
});
test("uma mensalidade prevista vira agendamento e baixa única, mesmo se a agenda mudar", () => {
  const jan = "2027-01-02";
  const due = { ...m, id: "bill", date: "2027-01-06" };
  const plan = {
    ...e,
    status: "Previsto" as const,
    rule: "series",
    variableRule: "bill",
    name: "Curso",
    date: "2027-01-05",
  };
  const step = (
    state: typeof s,
    scheduled: (typeof m)[],
    items: (typeof m)[],
    day: string,
  ) =>
    classify(
      connect(
        state,
        { ...b, snapshot: { ...b.snapshot, scheduled, items, until: day } },
        day,
      ),
      [
        {
          code: "bill",
          category: "Casa",
          pattern: "^internet$",
          direction: -1,
          review: false,
        },
      ],
      {},
    );
  const start = step({ ...s, entries: [plan] }, [due], [], jan);
  assert.equal(start.entries.length, 1);
  assert.equal(start.entries[0].status, "Agendado");
  assert.equal(start.entries[0].value, due.value);
  const refreshed = step(start, [{ ...due, id: "changed" }], [], jan);
  assert.deepEqual(step(refreshed, [], [], jan).entries, [plan]);
  const posted = step(refreshed, [], [{ ...due, id: "paid" }], due.date);
  assert.equal(posted.entries.length, 1);
  assert.equal(posted.entries[0].status, "Efetivado");
  assert.equal(posted.entries[0].name, "Curso");
  assert.equal(posted.entries[0].expected, plan.value);
});
test("MCP restringe a origem, o recurso e o conjunto de leituras", () => {
  const env = { ...process.env };
  try {
    Object.assign(process.env, {
      LARA_MCP_ENABLED: "true",
      APP_BASE_URL: "https://lara.example.invalid",
      LARA_MCP_CLIENT_ID: "https://chatgpt.com/oauth/client.json",
      LARA_MCP_REDIRECT:
        "https://chatgpt.com/connector_platform_oauth_redirect",
    });
    const p = new URLSearchParams({
      client_id: process.env.LARA_MCP_CLIENT_ID!,
      redirect_uri: process.env.LARA_MCP_REDIRECT!,
      resource: "https://lara.example.invalid/mcp",
      scope: "saldo projecao custos",
      code_challenge_method: "S256",
      code_challenge: challenge("a".repeat(44)),
      state: "teste",
      response_type: "code",
    });
    assert.equal(authorize(p).scope, "saldo projecao custos");
    for (const [k, v] of [
      ["scope", "saldo editar"],
      ["redirect_uri", "https://chatgpt.com/other"],
      ["resource", "https://example.org"],
      ["client_id", "https://example.org/oauth/client.json"],
    ]) {
      const copy = new URLSearchParams(p);
      copy.set(k, v);
      assert.throws(() => authorize(copy));
    }
  } finally {
    process.env = env;
  }
});
test("monitor detecta subconta desatualizada e recuperação, sem repetir eventos", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create schema lara;
  create table lara.book(owner_id text,payload jsonb,created_at timestamptz default now());
  create table lara.incidents(id serial primary key,owner_id text,bank text,resolved_at timestamptz);
  create unique index single_incident on lara.incidents(owner_id,bank) where resolved_at is null;
  create table lara.outbox(owner_id text,event_id text unique,kind text);
  create table lara.access_checks(issued_at timestamptz);
  create table lara.personal_connections(bank text);
  create table lara.visible_accounts(bank text,account text,checked_at timestamptz);
  insert into lara.book(owner_id,payload) values('demo',jsonb_build_object('entries','[]'::jsonb,'log','[]'::jsonb,'accounts',jsonb_build_array(jsonb_build_object('external','a','checked',now()),jsonb_build_object('external','b','checked',now()))));
  insert into lara.personal_connections values('bank');
  insert into lara.visible_accounts values ('bank','a',now()),('bank','b',now()-interval '2 days');`);
    await db.exec(
      readFileSync(
        "supabase/migrations/20261221211500_book_health.sql",
        "utf8",
      ),
    );
    await db.exec(
      "select lara.monitor();select lara.monitor();update lara.visible_accounts set checked_at=now();select lara.monitor();select lara.monitor()",
    );
    assert.deepEqual(
      (await db.query("select kind from lara.outbox order by event_id")).rows,
      [{ kind: "bank_delayed" }, { kind: "bank_recovered" }],
    );
    await assert.rejects(db.exec("update lara.book set payload='{}'::jsonb"));
  } finally {
    await db.close();
  }
});
import { settleParts } from "../supabase/functions/access-check/classify";
test("pagamento dividido ou agrupado preserva extrato, evita duplicidade e exige soma exata", () => {
  const payment = (id: string, value: number): Entry => ({
    ...e,
    id,
    value,
    status: "Efetivado",
    original: { ...m, id, value },
    ref: id,
    review: true,
    category: "A identificar",
  });
  const first = payment("first", -4000),
    second = payment("second", -6000);
  const run = (...entries: Entry[]) => settleParts({ ...s, entries });
  const split = run(e, first, second);
  assert.equal(split.entries.length, 2);
  assert.deepEqual(
    split.entries.map((x) => x.original?.value),
    [-4000, -6000],
  );
  assert.deepEqual(settleParts(split), split);
  const grouped = run(
    { ...e, value: -1000 },
    { ...e, id: "b", value: -3000 },
    first,
  );
  assert.equal(grouped.entries.length, 1);
  assert.equal(grouped.entries[0].parts?.length, 2);
  assert.equal(run(e, first, payment("short", -5900)).entries.length, 3);
  assert.equal(
    run(e, first, { ...second, manualCategory: true }).entries.length,
    3,
  );
  assert.equal(
    run(e, first, { ...second, account: "different" }).entries.length,
    3,
  );
});

test("catálogo MCP não precisa de conta e todas as consultas exigem OAuth", async () => {
  const env = { ...process.env };
  try {
    Object.assign(process.env, {
      LARA_MCP_ENABLED: "true",
      APP_BASE_URL: "https://lara.example.invalid",
    });
    const invoke = (method: string, params: object = {}) =>
      POST(
        new Request("https://lara.example.invalid/mcp", {
          method: "POST",
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        }),
      );
    const list = (await (await invoke("tools/list")).json()).result.tools;
    assert.deepEqual(
      list.map((t: { name: string }) => t.name),
      ["saldo", "projecao", "custos"],
    );
    for (const { name, _meta } of list) {
      assert.deepEqual(_meta.securitySchemes, [
        { type: "oauth2", scopes: [name] },
      ]);
      const r = await invoke("tools/call", { name, arguments: {} });
      assert.equal(r.status, 401);
      assert.match(r.headers.get("www-authenticate")!, new RegExp(name));
      assert.equal(await r.text(), "");
    }
    assert.equal(
      (await (await invoke("tools/call", { name: "pagar" })).json()).error.code,
      -32602,
    );
    assert.equal((await invoke("notifications/initialized")).status, 202);
  } finally {
    process.env = env;
  }
});
import {
  attachProofs,
  extractProof,
} from "../supabase/functions/access-check/proofs";
test("extrai valor e data únicos, rejeita ambiguidade e datas inválidas", () => {
  const text =
    "Seu reembolso no valor de R$&nbsp;120,32 será liberado para pagamento em 01/02/2027";
  assert.deepEqual(extractProof("refund", text), {
    amount: 12032,
    day: "2027-02-01",
  });
  assert.equal(extractProof("refund", text + " R$ 90,00"), null);
  assert.equal(extractProof("condo", "31/02/2027 R$ 30,00"), null);
  assert.equal(extractProof("refund", "01/02/2027 R$ 30,00"), null);
});
test("aviso só vincula beneficiário, valor e data únicos sem substituir decisão pessoal", () => {
  const x = {
    ...e,
    status: "Efetivado" as const,
    ref: "test",
    account: s.accounts[0].name,
    category: "A identificar",
    value: 12300,
    original: { ...m, name: "Crédito Operadora Exemplo", value: 12300 },
  };
  const proof = {
    kind: "refund" as const,
    day: x.date,
    amount: x.value,
    reference: "example",
  };
  const run = (rows: Entry[]) =>
    attachProofs({ ...s, entries: rows }, [proof], {
      refund: {
        sender: "demo@example.invalid",
        subject: "Exemplo",
        prefix: "Crédito Operadora Exemplo",
      },
    }).entries;
  assert.equal(
    attachProofs({ ...s, entries: [x] }, [proof]).entries[0].category,
    "A identificar",
  );
  assert.equal(run([x])[0].category, "Reembolso de saúde");
  assert.equal(run([x, { ...x, id: "other" }])[0].category, "A identificar");
  assert.equal(
    run([{ ...x, manualCategory: true }])[0].category,
    "A identificar",
  );
  assert.equal(
    run([{ ...x, original: { ...x.original, name: "Outro" } }])[0].category,
    "A identificar",
  );
});
import {
  billDetails,
  cardDetails,
} from "../supabase/functions/access-check/providers";
import { billLabel } from "../lib/domain";
test("fatura fechada, parcial e parcelas usam fontes distintas", () => {
  const info = billDetails(
    {
      totalAmount: "125.32",
      dueDate: today,
      payment_status: "PAST_DUE_UNCONFIRMED",
    },
    {
      available: true,
      total_amount: "78.01",
      method: "calendar_month_fallback",
    },
  )!;
  assert.equal(info.amount, 12532);
  assert.equal(info.open?.amount, 7801);
  assert.equal(info.open?.estimated, true);
  assert.deepEqual(
    cardDetails({ installmentNumber: 4, totalInstallments: 3 }),
    {},
  );
  assert.deepEqual(
    cardDetails({ installmentNumber: 2, totalInstallments: 3 }),
    { installment: { number: 2, total: 3 } },
  );
  const card = { ...info, checked: today, card: "card a" };
  const r = {
    ...e,
    status: "Efetivado" as const,
    category: "Fatura",
    value: -12532,
    settlement: "card:a:payment",
  };
  const purchase = {
    ...m,
    id: r.settlement,
    category: r.category,
    value: r.value,
    currency: "BRL",
    card: card.card,
  };
  const linked = { ...s, entries: [r], purchases: [purchase] };
  assert.equal(
    billLabel(linked, "card:a", card),
    "Pagamento conciliado no vencimento",
  );
  assert.equal(billLabel(linked, "card:b", card), "Pagamento sem confirmação");
  assert.equal(
    billLabel({ ...linked, entries: [r, r] }, "card:a", card),
    "Conferir pagamentos em duplicidade",
  );
});

test("consultas locais funcionam sem reserva de IA ou chamada externa", async () => {
  for (const [question, intent] of [
    ["Qual é o meu saldo?", "saldo"],
    ["Quando minha conta pode ficar negativa?", "projecao"],
    ["Projeção", "projecao"],
    ["Gastos do mês", "custos"],
    ["Pendências", "pendencias"],
  ]) {
    const result = await ask(async () => [{ payload: s }], "teste", question);
    assert.equal(result.answer, summary(s, intent));
  }
});

test("agenda semanal distingue presentes e repõe a previsão ao cancelar", () => {
  const plans: Entry[] = ["2026-12-28", "2027-01-04"].map((date) => ({
    ...e,
    date,
    id: date,
    name: "Serviço",
    status: "Manual",
    value: -5000,
    rule: "weekly",
    variableRule: "service",
    matchDays: 2,
    exactValue: true,
  }));
  const run = (entries: Entry[]) =>
    classify(
      { ...s, entries },
      [
        {
          code: "service",
          pattern: "^internet$",
          direction: -1,
          review: false,
          category: "Casa",
        },
      ],
      {},
    );
  const movement = { ...m, date: "2026-12-29", value: -5000 };
  const step = (entries: Entry[], scheduled: (typeof m)[]) =>
    run(
      connect(
        { ...s, entries },
        { ...b, snapshot: { ...b.snapshot, scheduled, items: [] } },
        today,
      ).entries,
    );
  const scheduled = step(plans, [movement]);
  assert.equal(scheduled.entries.length, 2);
  assert.equal(
    scheduled.entries.find((x) => x.scheduled)?.forecast?.id,
    plans[0].id,
  );
  assert.deepEqual(
    step(scheduled.entries, []).entries.sort((a, b) =>
      a.date.localeCompare(b.date),
    ),
    plans,
  );
  assert.equal(step(plans, [{ ...movement, value: -7000 }]).entries.length, 3);
  assert.equal(
    step(plans, [{ ...movement, date: "2027-01-01" }]).entries.length,
    3,
  );
  const auto = {
    ...plans[0],
    status: "Automático" as const,
    exactValue: false,
  };
  assert.equal(step([auto], [{ ...movement, value: -7000 }]).entries.length, 1);
});
