import {
  emptyBook,
  portfolio,
  classification,
  connect,
  localDay,
  add,
  series,
  type State,
  type Stage,
} from "./domain.ts";
import { book, valid } from "./book.ts";
export async function sync(sql: any, bank: string, products = false) {
  const [owner] =
    await sql`select decrypted_secret as sub from vault.decrypted_secrets where name='LARA_GOOGLE_OWNER'`;
  if (!owner?.sub) throw Error();
  const [last] =
    await sql`select revision,payload from lara.book where owner_id=${owner.sub} order by revision desc limit 1`;
  const today = localDay();
  const rows =
    await sql`select bank,account,checked_at,snapshot from lara.visible_accounts where bank=${bank} and checked_at>now()-interval '6 hours'`;
  let s: State = last?.payload || emptyBook();
  let updated = 0;
  if (products) {
    const batch =
      await sql`select source,checked_at,snapshot from lara.portfolio_stage where bank=${bank} and checked_at>now()-interval '15 minutes' and (bank<>'XP Banking' or source='approved')`;
    for (const x of batch) {
      if (bank === "XP Banking") {
        const positions =
          await sql`select asset_id from lara.verified_positions v join lara.personal_connections c on v.bank=c.bank and c.allowed_account=v.account where v.bank=${bank}`;
        if (!x.snapshot.assets) continue;
        x.snapshot.assets = x.snapshot.assets.filter((a: any) =>
          positions.some((p: any) => p.asset_id === a.id),
        );
        if (!x.snapshot.assets.length) continue;
      }
      const next = portfolio(
        s,
        x.source,
        x.snapshot,
        new Date(x.checked_at).toISOString(),
      );
      if (JSON.stringify(next) !== JSON.stringify(s)) {
        s = next;
        updated++;
      }
    }
  }
  for (const row of (products ? [] : rows) as Stage[]) {
    if (row.snapshot.until !== today) continue;
    if (!s.accounts.length && bank !== "Itaú") continue;
    if (
      !s.accounts.some((a) => a.external === row.account) &&
      rows.filter((r: Stage) => r.snapshot.currency === row.snapshot.currency)
        .length !== 1
    )
      continue;
    const b = { ...row, checked_at: new Date(row.checked_at).toISOString() };
    if (
      s.accounts.find((a) => a.external === row.account)?.checked ===
      b.checked_at
    )
      continue;
    try {
      s = connect(s, b, today);
    } catch {
      await sql`update lara.integrations set status='conflict' where provider='open_finance'`;
      return { conflict: true };
    }
    const hints = new Map(b.snapshot.items.map((m) => [m.id, m.hint]));
    const account = s.accounts.find((x) => x.external === b.account)?.name;
    s.entries = s.entries.map((e) => {
      if (
        e.account !== account ||
        !e.original ||
        e.category !== "A identificar" ||
        !e.review
      )
        return e;
      const category = classification(hints.get(e.original.id));
      return category === "A identificar"
        ? { ...e, original: { ...e.original, hint: hints.get(e.original.id) } }
        : {
            ...e,
            original: { ...e.original, hint: hints.get(e.original.id) },
            category,
            review: e.expected != null && e.expected !== e.value,
          };
    });
    updated++;
  }
  if (!updated || !s.primary) return { updated };
  const [config] =
    await sql`select mapping from lara.ai_budget where scope='lara'`;
  const mapped = (hint?: string) => {
    const value = config?.mapping?.[hint || ""];
    return s.categories.includes(value) ? value : "A identificar";
  };
  s.entries = s.entries.map((e) =>
    e.review && e.category === "A identificar"
      ? { ...e, category: mapped(e.original?.hint) }
      : e,
  );
  s.purchases = s.purchases?.map((p) =>
    p.category === "A identificar" ? { ...p, category: mapped(p.hint) } : p,
  );
  s.log = ["Sincronização • " + bank, ...s.log].slice(0, 100);
  if (!valid(s, today))
    return {
      conflict: true,
      validation: {
        accounts: s.accounts.length,
        entries: s.entries.length,
        categories: s.entries.filter((e) => !s.categories.includes(e.category))
          .length,
        invalid: s.entries.filter((e) => !e.value || !e.date || !e.name).length,
      },
    };
  const result = await book(sql, owner.sub, {
    action: "sync",
    version: last?.revision || 0,
    book: s,
  });
  if (result.conflict) return { conflict: true };
  await sql`update lara.integrations set status='partial',last_success=now() where provider='open_finance'`;
  return { updated, revision: result.version };
}
export function notices(s: State, today: string) {
  const risk = series(s, s.primary, today, add(today, 30));
  const items = s.entries
    .filter(
      (e) => e.status === "Manual" && e.value < 0 && e.date <= add(today, 3),
    )
    .map((e) => ({ kind: "manual", id: e.id }));
  if (risk.points.some((x) => x.value < 0))
    items.push({ kind: "negative", id: "primary" });
  if (risk.difference) items.push({ kind: "difference", id: "primary" });
  return items;
}
export async function routine(sql: any) {
  const [owner] =
    await sql`select decrypted_secret as sub from vault.decrypted_secrets where name='LARA_GOOGLE_OWNER'`;
  const [last] =
    await sql`select payload from lara.book where owner_id=${owner.sub} order by revision desc limit 1`;
  if (!last) return { ready: false };
  const day = localDay(),
    hour = Number(
      new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo",
        hour: "2-digit",
        hourCycle: "h23",
      }).format(new Date()),
    );
  const slots: [string, number][] = [
    ["financeiro", 8],
    ["financeiro", 20],
    ["tributos", 9],
    ["assinaturas", 20],
  ];
  if (new Date(day + "T12:00Z").getUTCDay() === 1) slots.push(["seguros", 9]);
  const state: State = last.payload;
  for (const [kind, h] of slots) {
    if (hour < h) continue;
    await sql.begin(async (db: any) => {
      const inserted =
        await db`insert into lara.jobs(owner_id,routine,local_day,slot,completed_at) values(${owner.sub},${kind},${day},${h},now()) on conflict do nothing returning id`;
      if (!inserted.length) return;
      const notifications =
        kind === "financeiro"
          ? notices(state, day)
          : state.entries
              .filter(
                (e) =>
                  e.category.toLowerCase() === kind &&
                  e.status !== "Efetivado" &&
                  e.date <= add(day, 7),
              )
              .map((e) => ({ kind, id: e.id }));
      for (const n of notifications) {
        const id = JSON.stringify([day, n.kind, n.id]);
        await db`insert into lara.outbox(owner_id,event_id,kind) values(${owner.sub},${id},${n.kind}) on conflict do nothing`;
      }
      await db`update lara.jobs set result=${db.json({ held: notifications.length })} where id=${inserted[0].id}`;
    });
  }
  return { ready: true };
}
