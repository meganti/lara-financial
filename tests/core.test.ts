import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  add,
  cents,
  demo,
  localDay,
  matches,
  monthly,
  preview,
  selectCategory,
  series,
} from "../lib/domain";
import { readStatement } from "../lib/import";
import { due, insertJob, claimJob } from "../lib/jobs";
import { session, authParams, settings } from "../lib/auth";
const today = "2026-12-10",
  state = demo(today);
test("valores em centavos e datas civis", () => {
  assert.equal(cents("− R$ 1.234,56"), -123456);
  assert.equal(cents("1,2"), 120);
  assert.throws(() => cents("1.23"));
  assert.equal(localDay(new Date("2026-12-08T02:59:00Z")), "2026-12-07");
});
test("realizado, projeção, menor saldo e cenário conservador", () => {
  const a = series(state, state.primary, today, add(today, 30));
  assert.equal(a.difference, 0);
  assert.equal(a.actual, 680000);
  assert.equal(a.points.length, 31);
  assert.equal(a.points.find((p) => p.value < 0)?.date, "2026-12-18");
  assert.equal(Math.min(...a.points.map((p) => p.value)), -155000);
  assert.equal(a.balance("2026-12-31"), 445000);
  assert.equal(
    series(state, state.primary, today, add(today, 30), true).points.at(-1)
      ?.value,
    -255000,
  );
  assert.equal(series(state, "Conta reserva", today, today).actual, 200000);
});
test("vencido afeta a projeção uma vez, sem alterar o extrato", () => {
  const s = demo(today);
  s.entries[2].date = add(today, -1);
  const a = series(s, s.primary, today, add(today, 2));
  assert.equal(a.actual, 680000);
  assert.equal(a.points[2].value, 650000);
});
test("filtro vazio, seleção múltipla, valor e pesquisa sem acentos", () => {
  const e = state.entries[0];
  assert.equal(matches(e, [], ""), false);
  const selected = selectCategory(["Casa"], e.category);
  assert.equal(matches(e, selected, "850,00"), true);
  assert.equal(matches(e, selected, "Mérca"), true);
  assert.deepEqual(selectCategory(selected, e.category), ["Casa"]);
});
test("ciclo mensal preserva virada de ano e rejeita data inexistente", () => {
  assert.equal(monthly(state.entries[2], 2)[1].date, "2027-01-10");
  assert.throws(() => monthly({ ...state.entries[2], date: "2027-01-31" }, 2));
});
test("CSV em simulação preserva IDs, detecta repetições e divergências", () => {
  const e = state.entries[2],
    row = "001;10/12/2026;" + e.name + ";-302,00";
  const data = readStatement(
    "id;data;nome;valor\n" +
      row +
      "\n" +
      row +
      "\n" +
      row.replace("302", "306"),
  );
  const a = preview(data, state, state.primary);
  assert.equal(a[0].id, "001");
  assert.equal("delta" in a[0] && a[0].delta, -200);
  assert.equal(a[1].result, "Repetido");
  assert.equal(a[2].result, "Conflito de ID");
  assert.equal(e.value, -30000);
});
test("OFX de conta e rejeição de conteúdo inválido", () => {
  const ofx =
    "<OFX><STMTTRN><DTPOSTED>20261212<TRNAMT>-25.32<FITID>002<MEMO>Loja</STMTTRN></OFX>";
  assert.equal(readStatement(ofx)[0].value, -2532);
  assert.throws(() => readStatement("<!DOCTYPE xml>" + ofx));
  assert.throws(() =>
    readStatement("id;data;nome;valor\n1;31/02/2026;erro;1,00"),
  );
});
test("agenda considera fuso, inclusive segunda-feira", () => {
  assert.deepEqual(
    due(new Date("2026-12-21T12:00Z")).map((j) => j.routine),
    ["financeiro", "tributos", "seguros"],
  );
  assert.equal(due(new Date("2026-12-20T10:00Z")).length, 0);
});
test("migração repetível, unicidade e isolamento de tarefas", async () => {
  const db = new PGlite();
  try {
    const sql = readFileSync("migrations/001_core.sql", "utf8");
    await db.exec(sql);
    await db.exec(sql);
    for (let i = 0; i < 2; i++)
      await db.query(insertJob, ["test", "financeiro", today, 8]);
    assert.equal((await db.query("select * from jobs")).rows.length, 1);
    assert.equal((await db.query(claimJob, ["outro"])).rows.length, 0);
    assert.equal((await db.query(claimJob, ["test"])).rows.length, 1);
    await db.exec(
      "insert into accounts values('test','a','BRL',0,'2026-01-01',true)",
    );
    await assert.rejects(
      db.exec(
        "insert into accounts values('test','b','BRL',0,'2026-01-01',true)",
      ),
    );
  } finally {
    await db.close();
  }
});
test("login sem autorização financeira e sem sessão por padrão", async () => {
  process.env.APP_BASE_URL = "http://127.0.0.1:3187";
  assert.equal(await session(), false);
  const a = authParams("sample", false);
  assert.equal(a.params.get("scope"), "openid email");
  assert.equal(a.params.has("access_type"), false);
  assert.equal(a.params.get("code_challenge_method"), "S256");
  assert.notEqual(
    a.params.get("state"),
    authParams("sample", false).params.get("state"),
  );
});
test("consentimento separado usa leitura e recusa origem arbitrária", () => {
  process.env.APP_BASE_URL = "http://127.0.0.1:3187";
  const a = authParams("sample", true);
  assert.equal(a.params.get("access_type"), "offline");
  assert.equal(
    a.params.get("scope"),
    "openid email https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/drive.readonly",
  );
  assert.equal(
    a.params.get("redirect_uri"),
    "http://127.0.0.1:3187/connections/google/callback",
  );
  process.env.APP_BASE_URL = "https://invalid.test";
  assert.throws(() => settings());
});
