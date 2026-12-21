export const zone = "America/Sao_Paulo";
export const localDay = (date = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(date);
export function add(day: string, n: number) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function shift(month: string, n: number) {
  const d = new Date(month + "-01T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}
export const short = (s: string) =>
  s.slice(0, 10).split("-").reverse().slice(0, 2).join("/");
export const titleMonth = (m: string) =>
  new Date(m + "-01T12:00Z").toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
export const money = (n: number, currency = "BRL") =>
  (n / 100).toLocaleString("pt-BR", { style: "currency", currency });
export function cents(raw: string) {
  const s = raw.replace(/R\$|\s/g, "").replace("−", "-");
  if (!/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s))
    throw Error("Use um valor como 1.234,56.");
  const [i, d = ""] = s.replace(/[+.-]/g, "").split(",");
  const n = Number(i + d.padEnd(2, "0"));
  if (!Number.isSafeInteger(n) || n > 1e12)
    throw Error("Valor fora do limite.");
  return s.startsWith("-") ? -n : n;
}
export const statuses = [
  "Efetivado",
  "Manual",
  "Automático",
  "Agendado",
  "Previsto",
] as const;
export type Entry = {
  settlement?: string;
  parts?: { id: string; value: number; rule?: string }[];
  documents?: {
    label: string;
    provider: "gmail" | "drive";
    reference: string;
  }[];

  manualCategory?: boolean;
  excludedCost?: boolean;
  evidence?: string;
  scheduled?: boolean;
  id: string;
  date: string;
  account: string;
  name: string;
  category: string;
  value: number;
  status: (typeof statuses)[number];
  rule?: string;
  review?: boolean;
  source?: string;
  ref?: string;
  original?: Movement;
  expected?: number;
  variableRule?: string;
  matchDays?: number;
  exactValue?: boolean;
  forecast?: Entry;
};
export type Account = {
  external?: string;
  checked?: string;
  name: string;
  currency: string;
  balance: number;
  opening: number;
  since: string;
};
export type State = {
  cards?: Record<string, CardInfo>;
  accounts: Account[];
  entries: Entry[];
  categories: string[];
  primary: string;
  alias: string;
  log: string[];
  assets?: Asset[];
  purchases?: Purchase[];
};
export function demo(today: string): State {
  const name = "Conta principal",
    since = add(today, -25);
  const accounts = [
    { name, currency: "BRL", opening: 740000, balance: 680000, since },
    {
      name: "Conta reserva",
      currency: "BRL",
      opening: 200000,
      balance: 200000,
      since,
    },
    { name: "Conta internacional", currency: "USD", opening: 200000, balance: 200000, since },
  ];
  const entries: Entry[] = [];
  function row(
    offset: number,
    title: string,
    value: number,
    category: string,
    status: Entry["status"],
    review = false,
    account = name,
  ) {
    const date = add(today, offset);
    entries.push({
      id: String(entries.length),
      date,
      account,
      name: title,
      value,
      category,
      status,
      review,
      source: status === "Efetivado" ? title : undefined,
    });
  }
  row(-7, "Mercado", -85000, "Alimentação", "Efetivado");
  row(-2, "Pix recebido", 25000, "A identificar", "Efetivado", true);
  row(0, "Aula semanal", -30000, "Saúde", "Manual");
  row(3, "Serviço doméstico", -50000, "Casa", "Manual");
  row(5, "Aluguel", -320000, "Moradia", "Manual");
  row(8, "Fatura A", -400000, "Fatura", "Automático");
  row(10, "Internet", -35000, "Casa", "Agendado");
  row(16, "Contrato mensal", 600000, "Trabalho", "Previsto");
  row(26, "Seguro anual", -100000, "Seguros", "Automático");
  row(11, "Fatura B", -100000, "Fatura", "Automático", false, "Conta reserva");
  return {
    accounts,
    primary: name,
    entries,
    categories: [
      "Alimentação",
      "Casa",
      "Moradia",
      "Saúde",
      "Transporte",
      "Lazer",
      "Seguros",
      "Fatura",
      "Trabalho",
      "A identificar",
    ],
    alias: "Plano de exemplo",
    log: [],
  };
}
export function series(
  state: State,
  account: string,
  today: string,
  until: string,
  conservative = false,
) {
  const a = state.accounts.find((v) => v.name === account)!;
  const entries = state.entries.filter(
    (v) => v.account === account && v.date >= a.since,
  );
  const booked = entries.filter(
    (e) => e.status === "Efetivado" && e.date <= today,
  );
  const planned = entries.filter(
    (e) => e.status !== "Efetivado" && (!conservative || e.value < 0),
  );
  const realized = (d: string) =>
    booked.reduce((s, e) => s + (e.date <= d ? e.value : 0), a.opening);
  const actual = realized(today);
  const balance = (d: string) =>
    d < today
      ? realized(d)
      : planned.reduce((s, e) => s + (e.date <= d ? e.value : 0), actual);
  const points = [];
  for (let d = today; d <= until; d = add(d, 1))
    points.push({ date: d, value: balance(d) });
  return { actual, balance, points, difference: a.balance - actual, entries };
}
export function selectCategory(selected: string[], category: string) {
  return selected.includes(category)
    ? selected.filter((s) => s !== category)
    : [...selected, category];
}
export function matches(v: Entry, cats: string[], query: string) {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  if (!cats.includes(v.category)) return false;
  if (norm(v.name).includes(norm(query.trim()))) return true;
  try {
    return Math.abs(v.value) === Math.abs(cents(query));
  } catch {
    return false;
  }
}
export function monthly(e: Entry, count: number) {
  const rows = [e];
  for (let i = 1; i < count; i++) {
    const date = shift(e.date.slice(0, 7), i) + e.date.slice(7);
    if (add(date, 0) !== date)
      throw Error(
        "O dia não existe em todos os meses. Escolha uma data até o dia 28 ou registre só esta ocorrência.",
      );
    rows.push({ ...e, id: e.id + "-" + i, date });
  }
  return rows;
}
export type Movement = {
  conversion?: { currency: string; amount: number };
  hint?: string;
  id: string;
  date: string;
  name: string;
  value: number;
};
export function preview(input: Movement[], state: State, account: string) {
  const seen = new Map<string, Movement>();
  const used = new Set<string>();
  return input.map((m) => {
    const prior = seen.get(m.id);
    seen.set(m.id, m);
    if (prior)
      return {
        ...m,
        result:
          prior.date === m.date &&
          prior.value === m.value &&
          prior.name === m.name
            ? "Repetido"
            : "Conflito de ID",
      };
    const same = state.entries.filter(
      (e) =>
        e.account === account &&
        e.name.toLowerCase() === m.name.toLowerCase() &&
        e.date === m.date,
    );
    if (same.some((e) => e.status === "Efetivado" && e.value === m.value))
      return { ...m, result: "Possível duplicata" };
    const candidate = same.filter(
      (e) =>
        e.status !== "Efetivado" && Math.sign(e.value) === Math.sign(m.value),
    );
    if (candidate.length !== 1 || used.has(candidate[0].id))
      return { ...m, result: candidate.length ? "Revisar" : "Novo movimento" };
    used.add(candidate[0].id);
    return {
      ...m,
      result: "Sugestão de vínculo",
      delta: m.value - candidate[0].value,
    };
  });
}

export type Asset = {
  netValue?: number;
  id: string;
  name: string;
  alias: string;
  group: string;
  value: number;
  date: string;
  currency: string;
};
export type Purchase = Movement & {
  installment?: { number: number; total: number };
  forecast?: string;
  manualCategory?: boolean;
  pending?: boolean;
  card: string;
  category: string;
  currency: string;
};
export function emptyBook(): State {
  return {
    accounts: [],
    entries: [],
    categories: [
      "A identificar",
      "Alimentação",
      "Casa",
      "Moradia",
      "Saúde",
      "Transporte",
      "Lazer",
      "Seguros",
      "Tributos",
      "Fatura",
      "Transferência",
      "Assinaturas",
      "Trabalho",
    ],
    primary: "",
    alias: "",
    log: [],
    assets: [],
    purchases: [],
  };
}
export function repeat(e: Entry, count: number, interval: string) {
  if (!Number.isInteger(count) || count < 1 || count > 120)
    throw Error("Quantidade inválida");
  return Array.from({ length: count }, (_, i) => {
    const month = shift(e.date.slice(0, 7), i);
    const date =
      interval === "mensal"
        ? month +
          "-" +
          Math.min(
            Number(e.date.slice(-2)),
            Number(add(shift(month, 1) + "-01", -1).slice(-2)),
          )
            .toString()
            .padStart(2, "0")
        : add(e.date, i * (interval === "semanal" ? 7 : 14));
    return { ...e, id: i ? e.id + "-" + i : e.id, date };
  });
}
export function reconcile(
  s: State,
  account: string,
  items: Movement[],
  today: string,
  source = "ofx",
) {
  const a = s.accounts.find((x) => x.name === account);
  if (!a) throw Error("Conta inválida");
  const entries = s.entries.slice();
  const norm = (n: string) =>
    n
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const fresh = new Map<string, Movement>();
  for (const m of items) {
    const ref = JSON.stringify([source, account, m.id]);
    const prev = entries.find((e) => e.ref === ref)?.original || fresh.get(ref);
    if (prev) {
      if (
        prev.value !== m.value ||
        prev.name !== m.name ||
        prev.date !== m.date
      )
        throw Error("ID repetido com informações divergentes.");
      continue;
    }
    if (m.date < a.since || m.date > today || !m.value)
      throw Error("Confira a abertura da conta e o período do extrato.");
    fresh.set(ref, m);
  }
  for (const [ref, m] of fresh) {
    const related = (e: Movement) =>
      e.date === m.date &&
      norm(m.name) !== "" &&
      norm(e.name) === norm(m.name) &&
      Math.sign(e.value) === Math.sign(m.value);
    const same = entries.filter((e) => e.account === account && related(e));
    const options = same.filter(
      (e) => e.status !== "Efetivado" || (!e.ref && e.value === m.value),
    );
    const unique =
      options.length === 1 && [...fresh.values()].filter(related).length === 1;
    const match = unique ? options[0] : undefined;
    const category = match?.category || classification(m.hint);
    const row: Entry = {
      ...match,
      ...m,
      id: match?.id || ref,
      source: m.name,
      ref,
      original: m,
      account,
      status: "Efetivado",
      category,
      review:
        category === "A identificar" ||
        !!same.find((e) => e.ref && e.value === m.value) ||
        !!(match && match.value !== m.value),
      expected: match?.value,
    };
    if (match) entries[entries.indexOf(match)] = row;
    else entries.push(row);
  }
  return entries;
}
export type Stage = {
  bank: string;
  account: string;
  checked_at: string;
  snapshot: {
    currency: string;
    balance: number;
    since: string;
    until: string;
    items: Movement[];
    scheduled?: Movement[];
  };
};
export function connect(s: State, b: Stage, today: string) {
  const { items, balance, currency, since } = b.snapshot;
  const existing = s.accounts.find((a) => a.external === b.account);
  const name =
    existing?.name || b.bank + " · " + currency + " " + b.account.slice(-4);
  if (
    (existing && existing.currency !== currency) ||
    (!existing && s.accounts.some((a) => a.name === name))
  )
    throw Error("Conflito de conta");
  const a = {
    name,
    currency,
    balance,
    since: existing?.since || since,
    opening:
      existing?.opening ?? balance - items.reduce((sum, m) => sum + m.value, 0),
    external: b.account,
    checked: b.checked_at,
  };
  const next = {
    ...s,
    accounts: [...s.accounts.filter((x) => x.name !== name), a],
    primary: s.primary || name,
  };
  const previous = s.entries.filter(
    (e) => e.account === name && e.scheduled && e.status !== "Efetivado",
  );
  const clean = {
    ...next,
    entries: b.snapshot.scheduled
      ? bankSchedule(next, name, [], today).concat(
          previous.flatMap((e) =>
            e.forecast &&
            e.forecast.account === name &&
            e.forecast.variableRule === e.variableRule &&
            e.forecast.rule === e.rule &&
            ["Previsto", "Manual", "Automático"].includes(e.forecast.status) &&
            !e.forecast.ref &&
            !e.forecast.scheduled
              ? [e.forecast]
              : [],
          ),
        )
      : next.entries,
  };
  const posted = {
    ...clean,
    entries: reconcile(clean, name, items, today, "mcp"),
  };
  return b.snapshot.scheduled
    ? {
        ...posted,
        entries: bankSchedule(posted, name, b.snapshot.scheduled, today).map(
          (e) => {
            if (
              e.account !== name ||
              !e.original ||
              (!e.scheduled && !items.some((m) => m.id === e.original?.id)) ||
              e.manualCategory
            )
              return e;
            const same = (m: Movement) =>
              m.name === e.original?.name &&
              m.date === e.original.date &&
              m.value === e.original.value;
            const candidates = previous.filter(
              (p) => p.original && same(p.original),
            );
            if (
              candidates.length !== 1 ||
              !candidates[0].manualCategory ||
              [...items, ...(b.snapshot.scheduled || [])].filter(same)
                .length !== 1
            )
              return e;
            const prior = candidates[0];
            return {
              ...e,
              manualCategory: true,
              category: prior.category,
              evidence: prior.evidence,
              review: prior.review,
            };
          },
        ),
      }
    : posted;
}

export function billLabel(s: State, key: string, c: CardInfo) {
  if (c.amount == null || !c.due) return "Sem fatura fechada";
  if (c.amount === 0) return "Sem valor a pagar";
  if (c.amount < 0) return "Saldo credor";
  const links = s.entries.filter(
    (e) =>
      e.status === "Efetivado" &&
      e.settlement?.startsWith(key + ":") &&
      e.date === c.due &&
      e.category === "Fatura" &&
      e.value === -c.amount! &&
      s.purchases?.some(
        (p) =>
          p.id === e.settlement &&
          p.category === "Fatura" &&
          p.currency === "BRL" &&
          p.value === e.value &&
          p.date === e.date,
      ),
  );
  if (links.length === 1) return "Pagamento conciliado no vencimento";
  if (links.length > 1) return "Conferir pagamentos em duplicidade";
  if (c.status === "PAID") return "Pagamento identificado pela integração";
  if (c.status === "OPEN") return "Em aberto na integração";
  return "Pagamento sem confirmação";
}
export type CardInfo = {
  status?: string;
  open?: { amount: number; due?: string; estimated: boolean };
  card: string;
  due?: string;
  amount?: number;
  checked: string;
};
export function classification(hint: string | undefined) {
  const v = (hint || "").toLowerCase().trim();
  if (
    /^(eating out|food delivery|food and drinks|groceries|supermarket|restaurants|bakery|food)$/.test(
      v,
    )
  )
    return "Alimentação";
  if (
    /^(transportation|taxi and ride-hailing|taxi|fuel|parking|public transportation|gas stations|tolls)$/.test(
      v,
    )
  )
    return "Transporte";
  if (
    /^(pharmacy|pharmacies|health|healthcare|medical services|gym|health and fitness|gyms and fitness centers|sports practice)$/.test(
      v,
    )
  )
    return "Saúde";
  if (v === "transfer - internal") return "Transferência";
  if (/^(insurance|life insurance|car insurance)$/.test(v)) return "Seguros";
  if (/^(rent|mortgage|housing)$/.test(v)) return "Moradia";
  if (
    /^(electricity|water|internet|utilities|telephone|telecommunications|gas)$/.test(
      v,
    )
  )
    return "Casa";
  if (
    /^(taxes|taxes and government fees|income taxes|vehicle ownership taxes and fees)$/.test(
      v,
    )
  )
    return "Tributos";
  if (/^(credit card payment|credit card bill payment)$/.test(v))
    return "Fatura";
  if (/^(entertainment|cinema|sports|leisure)$/.test(v)) return "Lazer";
  if (/^(subscriptions|streaming services)$/.test(v)) return "Assinaturas";
  return "A identificar";
}
export function portfolio(
  s: State,
  source: string,
  record: {
    assets?: Asset[];
    purchases?: Purchase[];
    from?: string;
    until?: string;
    card?: string;
    bill?: Omit<CardInfo, "card" | "checked">;
  },
  checked: string,
): State {
  const assets = new Map(s.assets?.map((x) => [x.id, x]));
  const previous = new Map(s.purchases?.map((x) => [x.id, x]));
  const purchases = new Map(previous);
  for (const x of record.assets || [])
    assets.set(x.id, { ...x, alias: assets.get(x.id)?.alias || x.name });
  if (record.purchases)
    for (const [id, p] of purchases)
      if (
        p.pending &&
        id.startsWith(source + ":") &&
        (!record.from || p.date >= record.from) &&
        (!record.until || p.date <= record.until)
      )
        purchases.delete(id);
  for (const x of record.purchases || []) {
    const equal = (p: Purchase) =>
      p.card === x.card &&
      p.currency === x.currency &&
      p.date === x.date &&
      p.value === x.value &&
      p.name === x.name;
    const prior = [...previous.values()].filter(
      (p) =>
        p.pending &&
        p.id.startsWith(source + ":") &&
        !purchases.has(p.id) &&
        equal(p),
    );
    const old =
      previous.get(x.id) ||
      (prior.length === 1 && record.purchases?.filter(equal).length === 1
        ? prior[0]
        : undefined);
    purchases.set(x.id, {
      ...x,
      manualCategory: old?.manualCategory,
      category: old?.category || classification(x.hint),
    });
  }
  const cards = { ...s.cards };
  if (record.card && (record.bill || !cards[source]))
    cards[source] = { card: record.card, ...record.bill, checked };
  return {
    ...s,
    cards,
    assets: [...assets.values()],
    purchases: [...purchases.values()],
  };
}

export function bankSchedule(
  state: State,
  account: string,
  scheduled: Movement[],
  day: string,
) {
  const entries = state.entries.filter(
    (e) => e.account !== account || !e.scheduled || e.status === "Efetivado",
  );
  const ids = new Set(
    entries.filter((e) => e.account === account).map((e) => e.original?.id),
  );
  for (const m of scheduled) {
    if (ids.has(m.id) || m.date < day || m.date > add(day, 30) || !m.value)
      continue;
    const possible = entries.find(
      (e) =>
        e.account === account &&
        e.date === m.date &&
        e.status !== "Efetivado" &&
        !e.scheduled &&
        e.name.toLowerCase() === m.name.toLowerCase() &&
        Math.sign(e.value) === Math.sign(m.value),
    );
    if (possible) {
      if (m.value !== possible.value)
        entries[entries.indexOf(possible)] = { ...possible, review: true };
      continue;
    }
    ids.add(m.id);
    entries.push({
      ...m,
      account,
      id: JSON.stringify(["agenda", account, m.id]),
      category: classification(m.hint),
      status: "Agendado",
      source: m.name,
      scheduled: true,
      original: m,
    });
  }
  return entries;
}
export function pause(entries: Entry[], e: Entry, following: boolean) {
  if (e.status === "Efetivado" || e.ref || e.scheduled)
    throw Error("Movimento protegido");
  return entries.filter(
    (x) =>
      x.status === "Efetivado" ||
      x.ref ||
      x.scheduled ||
      !(
        x.id === e.id ||
        (following && e.rule && x.rule === e.rule && x.date >= e.date)
      ),
  );
}
