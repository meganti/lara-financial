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
};
export type Account = {
  name: string;
  currency: string;
  balance: number;
  opening: number;
  since: string;
};
export type State = {
  accounts: Account[];
  entries: Entry[];
  categories: string[];
  primary: string;
  alias: string;
  log: string[];
};
export function demo(today: string): State {
  const name = "Itaú PF",
    since = add(today, -25);
  const accounts = [
    { name, currency: "BRL", opening: 740000, balance: 680000, since },
    {
      name: "Nubank",
      currency: "BRL",
      opening: 200000,
      balance: 200000,
      since,
    },
    { name: "Wise", currency: "USD", opening: 200000, balance: 200000, since },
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
  row(0, "Treino semanal", -30000, "Saúde", "Manual");
  row(3, "Serviço doméstico", -50000, "Casa", "Manual");
  row(5, "Aluguel", -320000, "Moradia", "Manual");
  row(8, "Fatura Black", -400000, "Fatura", "Automático");
  row(10, "Internet", -35000, "Casa", "Agendado");
  row(16, "Contrato mensal", 600000, "Trabalho", "Previsto");
  row(26, "Seguro anual", -100000, "Seguros", "Automático");
  row(11, "Fatura Azul", -100000, "Fatura", "Automático", false, "Nubank");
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
    alias: "Previdência familiar",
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
