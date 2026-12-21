import { add } from "./domain.ts";
export function positionValues(x: any, xp: boolean) {
  const net = minor(x.balance);
  if (
    xp &&
    ["FIXED_INCOME", "MUTUAL_FUND"].includes(x.type) &&
    decimal(x.amount) &&
    minor(x.amount) >= net &&
    net >= 0 &&
    x.status === "ACTIVE"
  )
    return { value: minor(x.amount), netValue: net };
  return { value: net };
}
export async function refresh(sql: any, cfg: Record<string, string>) {
  const [row] =
    await sql`select decrypted_secret as value from vault.decrypted_secrets where name='LARA_GOOGLE_REFRESH_TOKEN'`;
  if (!row) throw Error();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(6500),
    body: new URLSearchParams({
      client_id: cfg.LARA_GOOGLE_CLIENT_ID,
      client_secret: cfg.LARA_GOOGLE_CLIENT_SECRET,
      refresh_token: row.value,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw Error();
  const { access_token } = await res.json();
  if (!access_token) throw Error();
  return {
    headers: { Authorization: "Bearer " + access_token },
    redirect: "error" as const,
    signal: AbortSignal.timeout(8500),
  };
}
export async function googleCheck(sql: any, cfg: Record<string, string>) {
  const init = await refresh(sql, cfg);
  const status = await Promise.all(
    [
      "https://gmail.googleapis.com/gmail/v1/users/me/profile?fields=historyId",
      "https://www.googleapis.com/drive/v3/about?fields=kind",
    ].map(async (url, i) => {
      const r = await fetch(url, init);
      await r.body?.cancel();
      if (r.ok)
        await sql`update lara.integrations set status='verified',last_success=now() where provider=${i ? "drive" : "gmail"}`;
      return r.status;
    }),
  );
  return { gmail: status[0], drive: status[1] };
}
export async function bank(key: string, route: string, body: object = {}) {
  try {
    const r = await fetch("https://api.mcp.ai/api/openfinance/" + route, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!r.ok) return { http: r.status };
    const data = await r.json();
    return data.ok && data.result
      ? data.result
      : { http: r.status, failed: true };
  } catch {
    return { http: 0, failed: true };
  }
}
const banks: Record<string, string> = {
  ITAU: "Itaú",
  NUBANK: "Nubank",
  MERCADOPAGO: "Mercado Pago",
  WISE: "Wise",
  XP: "XP Banking",
};
export function windowStart(today: string, previous?: string) {
  const month = today.slice(0, 7) + "-01";
  if (!previous || previous > month) return month;
  const overlap = add(month, -14);
  return previous > overlap ? previous : overlap;
}

// Split truncated ranges only. Never publish a partial or mixed-account batch.
export async function fullRange(
  read: (from: string, to: string) => Promise<any>,
  verify: (r: any) => boolean,
  from: string,
  to: string,
  depth = 0,
): Promise<any> {
  const r = await read(from, to);
  if (!verify(r) || !Array.isArray(r.results))
    return { incomplete: true, http: r.http };
  if (!r.truncated && r.total === r.results.length) return r;
  if (depth >= 5 || from >= to) return { incomplete: true };
  const mid = add(
    from,
    Math.floor((Date.parse(to) - Date.parse(from)) / 172800000),
  );
  const a = await fullRange(read, verify, from, mid, depth + 1);
  if (a.incomplete) return a;
  const b = await fullRange(read, verify, add(mid, 1), to, depth + 1);
  if (b.incomplete) return b;
  const results = [...a.results, ...b.results];
  if (new Set(results.map((x) => x.id)).size !== results.length)
    return { incomplete: true };
  return { ...r, results, total: results.length, truncated: false };
}
export async function coverage(
  sql: any,
  stage = false,
  only = "",
  portfolio = false,
) {
  const keys = await sql`select name,value from lara.bank_access`;
  const pins =
    await sql`select bank,item,allowed_account from lara.personal_connections`;
  return Promise.all(
    keys
      .filter((k: any) => !only || k.name.slice(12) === only)
      .map(async (k: any) => {
        const name = banks[k.name.slice(12)],
          item = pins.find((p: any) => p.bank === name)?.item;
        if (!item || !name) return { blocked: true };
        const c = await bank(k.value, "connections/list");
        if (
          !c.connections?.some(
            (x: any) =>
              x.item_id === item &&
              x.connector_name === name &&
              x.status === "UPDATED",
          )
        )
          return {
            bank: name,
            blocked: true,
            http: c.http,
            phase: "connections",
          };
        const a = await bank(k.value, "accounts/list", { item });
        if (
          a.provider_incident ||
          a.identity_notice ||
          !a.results?.length ||
          !a.results.every(
            (x: any) =>
              (x.item_id || a.item_id) === item && (x.bank || a.bank) === name,
          )
        )
          return {
            bank: name,
            blocked: true,
            http: a.http,
            shape: Object.keys(a),
          };
        const blocked =
          await sql`select number_digits from lara.excluded_accounts where bank=${name}`;
        const pin = pins.find((p: any) => p.bank === name)?.allowed_account;
        const allowed = a.results
          .filter((x: any) =>
            pin ? (x.account_id || x.id) === pin : name !== "XP Banking",
          )
          .filter(
            (x: any) =>
              !blocked.some((b: any) =>
                [x.number, x.bankData?.transferNumber].some((v) =>
                  String(v)
                    .replace(/\D/g, "")
                    .replace(/^0+/, "")
                    .endsWith(b.number_digits),
                ),
              ),
          );
        // An account under power of attorney shares the connector. No unverified XP statement is requested.
        if (name === "XP Banking" && allowed.length !== 1)
          return { bank: name, blocked: true };
        const accounts = allowed.filter((x: any) => x.type === "BANK");
        const today = new Intl.DateTimeFormat("sv-SE", {
          timeZone: "America/Sao_Paulo",
        }).format(new Date());
        const [last] =
          await sql`select payload->'accounts' as accounts from lara.book order by created_at desc limit 1`;
        const existing = last?.accounts || [];
        const from = windowStart(
          today,
          existing.find((x: any) => x.name.startsWith(name + " · "))?.since,
        );
        if (portfolio)
          return {
            bank: name,
            products: await products(
              sql,
              k.value,
              item,
              name,
              allowed,
              from,
              today,
            ),
          };
        const report = [];
        for (const acc of accounts) {
          const id = acc.account_id || acc.id;
          if (
            !id ||
            !decimal(acc.balance) ||
            !/^[A-Z]{3}$/.test(acc.currencyCode)
          )
            continue;
          const from = windowStart(
            today,
            existing.find((x: any) => x.external === id)?.since,
          );
          const t = await fullRange(
            (from, to) =>
              bank(k.value, "transactions/list", {
                account_id: id,
                from,
                to,
                detail: "compact",
              }),
            (r) =>
              !r.error &&
              !r.provider_incident &&
              r.account?.account_id === id &&
              r.account.item_id === item &&
              r.account.bank === name &&
              r.account.type === "BANK",
            from,
            add(today, 30),
          );
          if (
            t.error ||
            t.truncated ||
            t.provider_incident ||
            t.account?.account_id !== id ||
            t.account.item_id !== item ||
            t.account.bank !== name ||
            t.account.type !== "BANK" ||
            !Array.isArray(t.results) ||
            t.total !== t.results.length
          ) {
            report.push({
              incomplete: true,
              fields: Object.keys(t),
              http: t.http,
            });
            continue;
          }
          const rows = t.results.filter(
            (m: any) => m.status === "POSTED" && !m.scheduled,
          );
          if (name === "Wise") {
            const evidence =
              await sql`select *,day::text as day from lara.currency_evidence where account=${id}`;
            for (const m of rows) {
              const proof = evidence.find(
                (v: any) =>
                  v.reference === m.id &&
                  v.day === m.date.slice(0, 10) &&
                  v.original_currency === m.currencyCode &&
                  v.settled_currency === acc.currencyCode &&
                  decimal(m.amount) &&
                  Number(v.original_amount) === minor(m.amount),
              );
              if (proof) {
                m.conversion = {
                  currency: m.currencyCode,
                  amount: minor(m.amount),
                };
                m.amount = (Number(proof.settled_amount) / 100).toFixed(2);
                m.currencyCode = acc.currencyCode;
              }
            }
          }
          const valid = rows.every(
            (m: any) =>
              m.id &&
              m.description &&
              decimal(m.amount) &&
              m.date.slice(0, 10) >= from &&
              m.date.slice(0, 10) <= today &&
              (!m.currencyCode || m.currencyCode === acc.currencyCode),
          );
          report.push({
            fields: Object.keys(rows[0] || {}),
            count: rows.length,
            valid,
          });
          if (stage && valid) {
            const snapshot = {
              currency: acc.currencyCode,
              balance: minor(acc.balance),
              since: from,
              until: today,
              scheduled: t.results
                .filter(
                  (m: any) =>
                    m.scheduled === true &&
                    m.status === "PENDING" &&
                    m.id &&
                    m.description &&
                    decimal(m.amount) &&
                    m.currencyCode === acc.currencyCode &&
                    m.date.slice(0, 10) >= today,
                )
                .map((m: any) => ({
                  id: m.id,
                  name: m.description,
                  date: m.date.slice(0, 10),
                  value: minor(m.amount),
                  hint: m.category || "",
                })),
              items: rows.map((m: any) => ({
                conversion: m.conversion,
                id: m.id,
                date: m.date.slice(0, 10),
                value: minor(m.amount),
                name: m.description,
                hint: m.category || "",
              })),
            };
            await sql`insert into lara.bank_stage(bank,account,snapshot) values(${name},${id},${sql.json(snapshot)}) on conflict(bank,account) do update set checked_at=now(),snapshot=excluded.snapshot`;
          }
        }
        return {
          bank: name,
          cards: allowed.filter((x: any) => x.type === "CREDIT").length,
          report,
        };
      }),
  );
}
function decimal(n: unknown) {
  return /^-?\d{1,12}(\.\d{1,2})?$/.test(String(n));
}
function minor(n: unknown) {
  if (!decimal(n)) throw Error();
  const [a, b = ""] = String(n).split(".");
  return Number(a + b.padEnd(2, "0"));
}
export async function evidence(
  sql: any,
  cfg: Record<string, string>,
  owner: string,
  source: string,
  reference: string,
) {
  if (
    !["gmail", "drive"].includes(source) ||
    !/^[a-zA-Z0-9_-]{6,160}$/.test(reference)
  )
    throw Error();
  const init = await refresh(sql, cfg);
  let data: Uint8Array;
  if (source === "gmail") {
    const r = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/" +
        reference +
        "?format=full&fields=id,snippet,payload(body/data,mimeType)",
      init,
    );
    if (!r.ok) throw Error();
    const v = await r.json();
    if (v.id !== reference) throw Error();
    data = new TextEncoder().encode(
      JSON.stringify({
        id: v.id,
        snippet: v.snippet,
        text:
          v.payload?.mimeType === "text/plain" ? v.payload.body?.data : null,
      }),
    );
  } else {
    const path = "https://www.googleapis.com/drive/v3/files/" + reference;
    const meta = await fetch(path + "?fields=id,mimeType,size,trashed", init);
    if (!meta.ok) throw Error();
    const m = await meta.json();
    if (
      m.id !== reference ||
      m.trashed ||
      Number(m.size) > 2000000 ||
      !["application/pdf", "application/vnd.google-apps.document"].includes(
        m.mimeType,
      )
    )
      throw Error();
    const r = await fetch(
      path +
        (m.mimeType === "application/pdf"
          ? "?alt=media"
          : "/export?mimeType=application%2Fpdf"),
      init,
    );
    if (!r.ok || !r.headers.get("content-type")?.startsWith("application/pdf"))
      throw Error();
    data = new Uint8Array(await r.arrayBuffer());
    if (new TextDecoder().decode(data.slice(0, 5)) !== "%PDF-") throw Error();
  }
  if (!data.length || data.length > 2000000) throw Error();
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", data.slice())),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  await sql`insert into lara.evidence(owner_id,source,reference,digest,body) values(${owner},${source},${reference},${digest},${data}) on conflict do nothing`;
  return { ok: true };
}
export function cardDetails(meta: any) {
  const number = Number(meta?.installmentNumber),
    total = Number(meta?.totalInstallments);
  const date = String(meta?.billForecastDate || "").slice(0, 10);
  return {
    ...(Number.isInteger(number) &&
      Number.isInteger(total) &&
      total > 1 &&
      total <= 600 &&
      number > 0 &&
      number <= total && { installment: { number, total } }),
    ...(/^\d{4}-\d\d-\d\d$/.test(date) && { forecast: date }),
  };
}
export function billDetails(latest: any, current: any) {
  if (!latest) return null;
  const open =
    current?.available === true &&
    decimal(current.total_amount) &&
    (!current.currency || current.currency === "BRL")
      ? {
          amount: minor(current.total_amount),
          due: current.due_date?.slice(0, 10),
          estimated:
            current.method !== "cycle_dates" || current.confidence === "low",
        }
      : undefined;
  return {
    due: latest.dueDate.slice(0, 10),
    amount: minor(latest.totalAmount),
    status: latest.payment_status,
    open,
  };
}
async function products(
  sql: any,
  key: string,
  item: string,
  name: string,
  accounts: any[],
  from: string,
  today: string,
) {
  const coverage: any[] = [];
  const save = async (source: string, body: object) =>
    sql`insert into lara.portfolio_stage(bank,source,snapshot) values(${name},${source},${sql.json(body)}) on conflict(bank,source) do update set checked_at=now(),snapshot=excluded.snapshot`;
  const pins =
    name === "XP Banking"
      ? await sql`select asset_id from lara.verified_positions v join lara.personal_connections c on v.bank=c.bank and v.account=c.allowed_account where v.bank=${name}`
      : null;
  if (pins && !pins.length) return [{ restricted: true }];
  const i = await bank(key, "investments/list", {
    item,
    page: 1,
    page_size: 100,
  });
  if (
    !i.provider_incident &&
    !i.error &&
    i.bank === name &&
    i.item_id === item &&
    i.results?.length === i.total &&
    Array.isArray(i.results)
  ) {
    const valid = i.results.filter(
      (a: any) =>
        a.id &&
        (!pins || pins.some((p: any) => p.asset_id === "inv:" + a.id)) &&
        a.name &&
        decimal(a.balance) &&
        a.currencyCode &&
        a.status !== "CLOSED",
    );
    coverage.push({
      investments: valid.length,
      total: pins?.length ?? i.total,
    });
    if (valid.length)
      await save(pins ? "approved" : "investments", {
        assets: valid.map((a: any) => ({
          id: "inv:" + a.id,
          name: a.name,
          alias: a.name,
          group:
            (
              {
                MUTUAL_FUND: "Fundo",
                FIXED_INCOME: "Renda fixa",
                EQUITY: "Renda variável",
              } as Record<string, string>
            )[a.type] ||
            a.type ||
            "Outros",
          currency: a.currencyCode,
          ...positionValues(a, !!pins),
          date: today,
        })),
      });
  } else
    coverage.push({
      investments: i.http || "unavailable",
      fields: Object.keys(i),
    });
  for (const acc of accounts.filter((x) => x.type === "CREDIT")) {
    const id = acc.account_id || acc.id;
    if (!id) continue;
    const card = name + " · " + String(acc.number || id).slice(-4);
    const verified = (a: any) =>
      !a.error &&
      !a.provider_incident &&
      a.account?.account_id === id &&
      a.account.item_id === item &&
      a.account.bank === name &&
      a.account.type === "CREDIT" &&
      Array.isArray(a.results);
    const t = await fullRange(
      (from, to) =>
        bank(key, "transactions/list", {
          account_id: id,
          detail: "rich",
          from,
          to,
        }),
      verified,
      from,
      today,
    );
    if (!verified(t) || t.total !== t.results.length) {
      coverage.push({ card: false, http: t.http });
      continue;
    }
    const purchases = [];
    for (const m of t.results) {
      if (
        !["POSTED", "PENDING"].includes(m.status) ||
        m.scheduled ||
        !m.id ||
        !m.description ||
        !decimal(m.amount) ||
        m.currencyCode !== "BRL" ||
        !["DEBIT", "CREDIT"].includes(m.type) ||
        /credit card payment|pagamento (da |de )?fatura/i.test(
          (m.category || "") + " " + m.description,
        )
      )
        continue;
      const number = m.creditCardMetadata?.cardNumber;
      purchases.push({
        pending: m.status === "PENDING",
        ...cardDetails(m.creditCardMetadata),
        id: "card:" + id + ":" + m.id,
        card: number ? card + " / " + String(number).slice(-4) : card,
        category: "A identificar",
        hint: m.category || "",
        date: m.date.slice(0, 10),
        name: m.description,
        value: (m.type === "DEBIT" ? 1 : -1) * Math.abs(minor(m.amount)),
        currency: m.currencyCode,
      });
    }
    const bills = await bank(key, "credit-card-bills/list", {
      account_id: id,
      include_open_bill: true,
    });
    const latest =
      verified(bills) && !bills.truncated
        ? bills.results
            .filter(
              (x: any) =>
                x.dueDate &&
                decimal(x.totalAmount) &&
                x.totalAmountCurrencyCode === "BRL",
            )
            .sort((a: any, b: any) => b.dueDate.localeCompare(a.dueDate))[0]
        : null;
    coverage.push({
      purchases: purchases.length,
      bills: !!latest,
      http: bills.http,
      shape: Object.keys(bills),
      echo: Object.keys(bills.account || {}),
    });
    await save("card:" + id, {
      from,
      until: today,
      purchases,
      card,
      bill: billDetails(latest, bills.open_bill),
    });
  }
  return coverage;
}

// The worker can only collect evidence previously linked by an owner rule.
// No caller-provided document ID or file bytes cross the worker boundary.
export async function archiveLinked(sql: any) {
  const [owner] =
    await sql`select decrypted_secret as sub from vault.decrypted_secrets where name='LARA_GOOGLE_OWNER'`;
  if (!owner?.sub) throw Error();
  const queue =
    await sql`select distinct d.provider,d.reference from lara.rule_documents d where not exists(select 1 from lara.evidence e where e.owner_id=${owner.sub} and e.source=d.provider and e.reference=d.reference) order by d.provider,d.reference limit 12`;
  if (!queue.length) return { archived: 0, failed: 0 };
  const keys =
    await sql`select name,value from lara.web_login where name in ('LARA_GOOGLE_CLIENT_ID','LARA_GOOGLE_CLIENT_SECRET')`;
  const cfg = Object.fromEntries(keys.map((r: any) => [r.name, r.value]));
  let archived = 0,
    failed = 0;
  for (let i = 0; i < queue.length; i += 3) {
    const settled = await Promise.allSettled(
      queue
        .slice(i, i + 3)
        .map((d: any) =>
          evidence(sql, cfg, owner.sub, d.provider, d.reference),
        ),
    );
    archived += settled.filter((r) => r.status === "fulfilled").length;
    failed += settled.filter((r) => r.status === "rejected").length;
  }
  return { archived, failed };
}
