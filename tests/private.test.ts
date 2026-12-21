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
import { summary } from "../supabase/functions/access-check/assistant";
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
