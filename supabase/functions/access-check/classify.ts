import type { State, Entry, Purchase } from "./domain.ts";
export type Rule = {
  code: string;
  pattern: string;
  direction: number;
  category: string;
  amount?: number;
  on_day?: string;
  bank?: string;
  evidence?: string;
  review: boolean;
  expected_count?: number;
  documents?: Entry["documents"];
};
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export function classify(
  s: State,
  rules: Rule[],
  mapping: Record<string, string>,
) {
  const categories = new Set(s.categories);
  const add = (v: string) => {
    categories.add(v);
    return v;
  };
  const compiled = rules.map((r) => ({ ...r, regex: new RegExp(r.pattern) }));
  // Repeated equal guides are matched by group, never assigned individually.
  const counts = new Map<string, number>();
  function match(e: Entry) {
    if (e.rule && !e.ref && !e.scheduled) return;
    const n = norm(e.original?.name || e.name);
    const a = s.accounts.find((a) => a.name === e.account);
    if (!a?.external || a.currency !== "BRL" || e.manualCategory) return;
    return compiled.find(
      (r) =>
        r.direction === Math.sign(e.value) &&
        (!r.amount || Number(r.amount) === Math.abs(e.value)) &&
        (!r.on_day || r.on_day === e.date) &&
        (!r.bank || e.account.startsWith(r.bank + " · ")) &&
        r.regex.test(n),
    );
  }
  const decisions = s.entries.map(match);
  for (const r of decisions)
    if (r) counts.set(r.code, (counts.get(r.code) || 0) + 1);
  // Require a unique plan and a unique bank record in the same period.
  const settled = new Map<Entry, Entry>();
  const ambiguous = new Set<Entry>();
  for (const plan of s.entries) {
    if (
      !plan.variableRule ||
      !["Manual", "Previsto", "Automático"].includes(plan.status) ||
      plan.ref ||
      plan.manualCategory
    )
      continue;
    const inPeriod = (x: Entry) =>
      x.account === plan.account &&
      (plan.matchDays == null
        ? x.date.slice(0, 7) === plan.date.slice(0, 7)
        : Math.abs(Date.parse(x.date) - Date.parse(plan.date)) <=
          Math.min(14, plan.matchDays) * 86400000) &&
      Math.sign(x.value) === Math.sign(plan.value);
    const candidates = s.entries.filter(
      (x, i) =>
        inPeriod(x) &&
        (!plan.exactValue || x.value === plan.value) &&
        ((x.status === "Efetivado" && !!x.ref) ||
          (x.status === "Agendado" && x.scheduled)) &&
        decisions[i]?.code === plan.variableRule &&
        !decisions[i]?.review,
    );
    if (
      candidates.length === 1 &&
      !candidates[0].rule &&
      s.entries.filter(
        (x) => inPeriod(x) && x.variableRule === plan.variableRule,
      ).length === 1
    ) {
      const candidate = candidates[0];
      if (settled.has(candidate)) ambiguous.add(candidate);
      settled.set(candidate, plan);
    }
  }
  for (const candidate of ambiguous) settled.delete(candidate);
  const consumed = new Set(settled.values());
  const entries = s.entries
    .map((e, i) => {
      const r = decisions[i];
      if (!r) return e;
      const mismatch =
        r.on_day && r.amount && counts.get(r.code) !== (r.expected_count || 1);
      if (mismatch)
        return {
          ...e,
          review: true,
          evidence: "Conferir número de ocorrências",
        };
      const plan = settled.get(e);
      return {
        ...e,
        ...(plan && {
          rule: plan.rule,
          variableRule: plan.variableRule,
          name: plan.name,
          expected: plan.value,
          ...(e.scheduled && { forecast: plan }),
        }),
        category: add(r.category),
        review:
          r.review ||
          (e.variableRule !== r.code &&
            e.expected != null &&
            e.value !== e.expected),
        evidence: r.evidence || "Regra pessoal",
        excludedCost: ["pension", "xp-apply"].includes(r.code),
        documents: r.documents || [],
      };
    })
    .filter((e) => !consumed.has(e));
  const purchases = s.purchases?.map((p: Purchase) => {
    if (p.manualCategory) return p;
    const n = norm(p.name);
    const label = (c: string) => ({ ...p, category: add(c) });
    if (p.value < 0 && /^pagamento debito automatico/.test(n))
      return label("Fatura");
    if (
      /spotify|netflix|youtubepremium|amazon prime canais|ad free for pri|clube livelo|melimais|ifood club/.test(
        n,
      )
    )
      return label("Assinaturas");
    if (/hair stylis/.test(n)) return label("Cuidados pessoais");
    if (/petz |petiexpress/.test(n)) return label("Pets");
    if (/sohojoias/.test(n)) return label("Acessórios");
    if (/amazonmktplc|mercadolivre/.test(n)) return label("Compras online");
    if (/tagitau/.test(n)) return label("Transporte");
    if (/mcp|apple com bill/.test(n)) return label("Serviços digitais");
    if (/unifique/.test(n)) return label("Casa");
    if (/liv independencia/.test(n)) return label("Livros");
    if (p.category !== "A identificar") return p;
    const inferred = mapping[p.hint || ""];
    if (inferred && inferred !== "A identificar") return label(inferred);
    return p;
  });
  return { ...s, entries, purchases, categories: [...categories] };
}
export async function enrich(db: any, s: State) {
  const rules =
    await db`select r.*,r.on_day::text as on_day, (select jsonb_agg(jsonb_build_object('label',d.label,'provider',d.provider,'reference',d.reference) order by label) from lara.rule_documents d where d.code=r.code) as documents from lara.personal_rules r order by priority desc,code`;
  const [config] =
    await db`select mapping,match_policy from lara.ai_budget where scope='lara'`;
  return linkBills(
    settleParts(classify(s, rules, config?.mapping || {})),
    config?.match_policy || {},
  );
}

export function linkBills(s: State, policy: Record<string, string>): State {
  const cards = (s.purchases || []).filter(
    (p) => p.category === "Fatura" && p.value < 0,
  );
  const payments = s.entries.filter(
    (e) => e.category === "Fatura" && e.value < 0 && e.status === "Efetivado",
  );
  const eligible = (e: Entry, p: Purchase) =>
    e.date === p.date &&
    e.value === p.value &&
    p.currency === s.accounts.find((a) => a.name === e.account)?.currency &&
    e.account.split(" · ")[0] === p.card.split(" · ")[0];
  const entries = s.entries.map((e) => {
    if (!payments.includes(e)) return e;
    const candidates = cards.filter((p) => eligible(e, p));
    if (
      candidates.length === 1 &&
      payments.filter((b) => eligible(b, candidates[0])).length === 1 &&
      policy.sameDayUnique === "link"
    ) {
      return {
        ...e,
        settlement: candidates[0].id,
        evidence:
          "Fatura conciliada • " +
          candidates[0].card +
          " · mesma instituição, data e valor",
        review: false,
      };
    }
    if (e.settlement || candidates.length > 1)
      return {
        ...e,
        settlement: undefined,
        evidence: "Conferir correspondência da fatura",
        review: true,
      };
    return e;
  });
  return { ...s, entries };
}

// Only merge a complete set of same-day parts. Never guess a subset.
// Every posted movement stays in the ledger with its original ID and amount.
export function settleParts(s: State): State {
  const buckets = new Map<string, Entry[]>();
  for (const e of s.entries) {
    const name = norm(e.original?.name || e.name);
    if (!name || !e.value) continue;
    const key = JSON.stringify([e.account, e.date, name, Math.sign(e.value)]);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(e);
  }
  const consumed = new Set<Entry>(),
    replacements = new Map<Entry, Entry>();
  for (const group of buckets.values()) {
    if (
      group.length < 3 ||
      group.length > 25 ||
      group.some(
        (x) =>
          x.scheduled ||
          x.variableRule ||
          x.settlement ||
          x.expected != null ||
          x.excludedCost ||
          x.documents?.length,
      )
    )
      continue;
    const plans = group.filter(
      (x) => !x.ref && ["Manual", "Previsto", "Automático"].includes(x.status),
    );
    const paid = group.filter(
      (x) =>
        x.status === "Efetivado" &&
        x.ref &&
        x.original &&
        x.value === x.original.value &&
        x.date === x.original.date,
    );
    if (
      !plans.length ||
      !paid.length ||
      plans.length + paid.length !== group.length ||
      (plans.length > 1 && paid.length > 1)
    )
      continue;
    const category = plans[0].category;
    if (
      category === "A identificar" ||
      plans.some((p) => p.category !== category) ||
      paid.some(
        (p) =>
          p.manualCategory ||
          p.evidence ||
          (p.category !== "A identificar" && p.category !== category),
      )
    )
      continue;
    const sum = (rows: Entry[]) =>
      rows.reduce((total, e) => total + e.value, 0);
    if (sum(plans) !== sum(paid)) continue;
    const parts = plans.map(({ id, value, rule }) => ({ id, value, rule }));
    for (const p of plans) consumed.add(p);
    for (const p of paid)
      replacements.set(p, {
        ...p,
        category,
        review: false,
        parts,
        evidence:
          plans.length === 1
            ? "Pagamento em " + paid.length + " partes · soma conferida"
            : "Pagamento agrupado · " + plans.length + " previsões conferidas",
      });
  }
  return {
    ...s,
    entries: s.entries
      .filter((e) => !consumed.has(e))
      .map((e) => replacements.get(e) || e),
  };
}
