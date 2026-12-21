import { attachProofs } from "./proofs.ts";
import { enrich } from "./classify.ts";
const label = (s: unknown) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= 500;
const amount = (n: number) => Number.isSafeInteger(n) && Math.abs(n) <= 1e14;
const date = (d: string) =>
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  !isNaN(Date.parse(d)) &&
  new Date(d).toISOString().startsWith(d);
const distinct = (xs: string[]) =>
  xs.every(label) && new Set(xs).size === xs.length;
const currency = (x: string) => /^[A-Z]{3}$/.test(x);
export function valid(s: any, today: string) {
  try {
    const names = s.accounts.map((a: any) => a.name);
    if (
      !names.includes(s.primary) ||
      !distinct(names) ||
      !distinct(s.categories) ||
      !s.categories.includes("A identificar") ||
      !s.log.every(label) ||
      s.log.length > 100
    )
      return false;
    if (
      !s.accounts.every(
        (a: any) =>
          currency(a.currency) &&
          amount(a.opening) &&
          amount(a.balance) &&
          date(a.since) &&
          a.since <= today,
      )
    )
      return false;
    if (
      !distinct(s.entries.map((e: any) => e.id)) ||
      !distinct(s.entries.filter((e: any) => e.ref).map((e: any) => e.ref))
    )
      return false;
    if (
      !s.entries.every(
        (e: any) =>
          label(e.name) &&
          date(e.date) &&
          e.date >= s.accounts.find((a: any) => a.name === e.account).since &&
          s.categories.includes(e.category) &&
          amount(e.value) &&
          e.value &&
          [
            "Efetivado",
            "Manual",
            "Automático",
            "Agendado",
            "Previsto",
          ].includes(e.status) &&
          (e.status !== "Efetivado" || e.date <= today),
      )
    )
      return false;
    return (
      [s.assets, s.purchases].every(
        (xs) =>
          distinct(xs.map((x: any) => x.id)) &&
          xs.every(
            (x: any) =>
              label(x.name) &&
              currency(x.currency) &&
              amount(x.value) &&
              date(x.date),
          ),
      ) &&
      s.assets.every((x: any) => label(x.group) && label(x.alias)) &&
      s.purchases.every(
        (x: any) => label(x.card) && s.categories.includes(x.category),
      )
    );
  } catch {
    return false;
  }
}
export async function book(sql: any, owner: string, data: any) {
  return sql.begin(async (db: any) => {
    await db`select pg_advisory_xact_lock(8246705)`;
    const [last] =
      await db`select revision,payload from lara.book where owner_id=${owner} order by revision desc limit 1`;
    const version = last?.revision || 0;
    const quarantined =
      await db`select a->>'id' as id from lara.portfolio_stage p, jsonb_array_elements(p.snapshot->'assets') a where bank='XP Banking' and source='investments' and not exists(select 1 from lara.verified_positions v join lara.personal_connections c on c.bank=v.bank and c.allowed_account=v.account where v.bank=p.bank and v.asset_id=a->>'id')`;
    const restricted = new Set(quarantined.map((r: any) => r.id));
    const protect = (state: any) => {
      if (state?.assets)
        state.assets = state.assets.filter((x: any) => !restricted.has(x.id));
      return state;
    };
    if (data.action === "load")
      return {
        version,
        book: protect(last?.payload),
        documents:
          await db`select source,received_at,digest from lara.evidence where owner_id=${owner} order by received_at desc limit 100`,
        staged:
          await db`select bank,account,checked_at,snapshot from lara.visible_accounts order by bank,account`,
        services: await db`select provider,case
             when provider in ('whatsapp','chatgpt_mcp') and not enabled then 'pending' when provider='chatgpt_mcp' and enabled then
               case when exists(select 1 from lara.mcp_grants where owner_id=${owner} and revoked_at is null and token_until>now()) then 'connected'
                    when exists(select 1 from lara.mcp_grants where owner_id=${owner} and token_until is not null) then 'expired'
                    else 'awaiting_consent' end
             else status end as status,last_success from lara.integrations union all select 'monitor',case when exists(select 1 from lara.incidents where resolved_at is null) then 'delayed' else 'verified' end,null::timestamptz order by provider`,
      };
    if (data.version !== version) return { conflict: true };
    let state = data.book;
    if (data.action === "undo") {
      const [prev] =
        await db`select payload from lara.book where owner_id=${owner} and revision=${version - 1}`;
      if (!prev) return { conflict: true };
      state = {
        ...prev.payload,
        log: ["Restaurada versão " + (version - 1), ...last.payload.log].slice(
          0,
          100,
        ),
      };
    }
    if (
      !valid(
        state,
        new Intl.DateTimeFormat("sv-SE", {
          timeZone: "America/Sao_Paulo",
        }).format(new Date()),
      )
    )
      throw Error();
    protect(state);
    const denied =
      await db`select account from lara.bank_stage except select account from lara.visible_accounts`;
    if (
      state.accounts.some(
        (a: any) =>
          a.external && denied.some((x: any) => x.account === a.external),
      )
    )
      throw Error();
    if (data.action === "sync") {
      state = await enrich(db, state);
      const proofs =
        await db`select reference,kind,day::text as day,amount from lara.incoming_proofs where owner_id=${owner} and amount is not null`;
      state = attachProofs(state, proofs);
      if (
        !valid(
          state,
          new Intl.DateTimeFormat("sv-SE", {
            timeZone: "America/Sao_Paulo",
          }).format(new Date()),
        )
      )
        throw Error();
    }
    if (data.action === "save" && last) {
      const old = new Map<string, any>(
        last.payload.entries.map((e: any) => [e.id, e]),
      );
      const cards = new Map<string, any>(
        last.payload.purchases.map((p: any) => [p.id, p]),
      );
      for (const e of state.entries)
        if (
          old.has(e.id) &&
          (old.get(e.id).category !== e.category ||
            (old.get(e.id).review && !e.review) ||
            old.get(e.id).manualCategory)
        )
          e.manualCategory = true;
      for (const p of state.purchases)
        if (cards.has(p.id) && cards.get(p.id).category !== p.category)
          p.manualCategory = true;
    }
    await db`insert into lara.book(owner_id,revision,payload) values(${owner},${version + 1},${db.json(state)})`;
    await db`insert into lara.audit_log(owner_id,actor,event) values(${owner},${data.action === "sync" ? "worker" : "owner"},${data.action + " " + (version + 1)})`;
    return { version: version + 1 };
  });
}
