import { add, cents, type State } from "./domain.ts";
import { refresh } from "./providers.ts";
type Kind = "refund" | "condo";
type Proof = {
  kind: Kind;
  day: string;
  amount: number | string;
  reference: string;
};
const formats: Record<Kind, { sender: string; subject: string }> = {
  refund: {
    sender: "no-reply@amil.com.br",
    subject: "Retorno de Análise de Reembolso",
  },
  condo: {
    sender: "naoresponda@alianca-rs.com.br",
    subject: "E-boleto - Aliança Administradora",
  },
};
const normalize = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
export function extractProof(kind: Kind, html: string) {
  const text = normalize(
    html
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;|&#160;/gi, " "),
  );
  const amounts = [...text.matchAll(/r\$\s*([\d.]+,\d{2})(?!\d)/g)];
  const dates = [...text.matchAll(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g)];
  if (amounts.length !== 1 || dates.length !== 1) return null;
  if (
    kind === "refund" &&
    (!text.includes("reembolso no valor de r$") ||
      !text.includes("liberado para pagamento em"))
  )
    return null;
  const [, d, m, y] = dates[0],
    day = y + "-" + m + "-" + d;
  try {
    const amount = cents(amounts[0][1]);
    return amount > 0 && add(day, 0) === day ? { amount, day } : null;
  } catch {
    return null;
  }
}
export function attachProofs(s: State, proofs: Proof[]): State {
  const candidates = s.entries.map((e) => {
    if (
      e.status !== "Efetivado" ||
      !e.ref ||
      !e.original ||
      !e.account.startsWith("Itaú · ") ||
      e.original.value !== e.value ||
      e.original.date !== e.date
    )
      return [];
    const n = normalize(e.original.name);
    return proofs.filter(
      (p) =>
        Math.abs(e.value) === Number(p.amount) &&
        (p.kind === "refund"
          ? e.value > 0 &&
            /^entrada amil assistencia medica/.test(n) &&
            e.date === p.day
          : e.value < 0 &&
            /alianca assessoria (e )?administracao|^debito automatico deb autor 026 pess/.test(
              n,
            ) &&
            [p.day, add(p.day, 1)].includes(e.date)),
    );
  });
  const categories = new Set(s.categories);
  const entries = s.entries.map((e, i) => {
    if (
      candidates[i].length !== 1 ||
      e.manualCategory ||
      e.documents?.length ||
      e.expected != null ||
      e.settlement ||
      e.parts
    )
      return e;
    const p = candidates[i][0];
    if (candidates.filter((list) => list.includes(p)).length !== 1) return e;
    const category = p.kind === "refund" ? "Reembolso de saúde" : "Condomínio";
    if (e.category !== "A identificar" && e.category !== category) return e;
    const uncertain =
      p.kind === "condo" && !normalize(e.original!.name).includes("alianca");
    categories.add(category);
    return {
      ...e,
      category,
      review: uncertain,
      evidence: uncertain
        ? "Boleto com mesmo valor · confirmar beneficiário"
        : "Valor, data e favorecido conferidos com aviso",
      documents: [
        {
          provider: "gmail" as const,
          reference: p.reference,
          label:
            p.kind === "refund" ? "Aviso de reembolso" : "Boleto de condomínio",
        },
      ],
    };
  });
  return { ...s, entries, categories: [...categories] };
}
const bytes = (v: string) =>
  Uint8Array.from(atob(v.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );
function parts(part: any): any[] {
  return [part, ...(part.parts || []).flatMap(parts)];
}
export async function discover(sql: any) {
  const [owner] =
    await sql`select decrypted_secret as sub from vault.decrypted_secrets where name='LARA_GOOGLE_OWNER'`;
  if (!owner?.sub) throw Error();
  const cfg = Object.fromEntries(
    (
      await sql`select name,value from lara.web_login where name in ('LARA_GOOGLE_CLIENT_ID','LARA_GOOGLE_CLIENT_SECRET')`
    ).map((x: any) => [x.name, x.value]),
  );
  const { headers } = await refresh(sql, cfg);
  async function read(path: string) {
    const r = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages" + path,
      { headers, redirect: "error", signal: AbortSignal.timeout(7500) },
    );
    if (!r.ok) throw Error();
    return r.json();
  }
  let found = 0,
    parsed = 0,
    failed = 0;
  for (const kind of Object.keys(formats) as Kind[]) {
    const { sender, subject } = formats[kind];
    const params = new URLSearchParams({
      q:
        "newer_than:45d from:" +
        sender +
        ' subject:"' +
        subject +
        '" -in:spam -in:trash',
      maxResults: "50",
    });
    const result = await read("?" + params);
    if (result.nextPageToken) failed++;
    for (const { id } of result.messages || []) {
      if (!/^[a-f0-9]{10,32}$/.test(id)) continue;
      const seen =
        await sql`select 1 from lara.incoming_proofs where owner_id=${owner.sub} and reference=${id}`;
      if (seen.length) continue;
      if (found >= 10) return { found, parsed, failed, more: true };
      try {
        const msg = await read("/" + id + "?format=full");
        if (
          msg.id !== id ||
          msg.labelIds?.some((l: string) =>
            ["SPAM", "TRASH", "DRAFT"].includes(l),
          )
        )
          continue;
        const h = (name: string) =>
          msg.payload.headers.find((x: any) => x.name.toLowerCase() === name)
            ?.value || "";
        if (
          (h("from").match(/<([^<>]+)>\s*$/)?.[1] || h("from"))
            .trim()
            .toLowerCase() !== sender ||
          !normalize(h("subject")).startsWith(normalize(subject))
        )
          continue;
        const auth = normalize(h("authentication-results"));
        if (
          !auth.startsWith("mx.google.com;") ||
          !auth.includes("dmarc=pass") ||
          !auth.includes("header.from=" + sender.split("@")[1])
        )
          continue;
        const all = parts(msg.payload);
        const plain =
          all.find(
            (p) => p.mimeType === "text/plain" && p.body?.data && !p.filename,
          ) ||
          all.find(
            (p) => p.mimeType === "text/html" && p.body?.data && !p.filename,
          );
        const extracted =
          extractProof(
            kind,
            plain
              ? new TextDecoder().decode(bytes(plain.body.data))
              : msg.snippet || "",
          ) ||
          (kind === "condo" ? extractProof(kind, msg.snippet || "") : null);
        const files: Uint8Array[] = [];
        if (kind === "condo") {
          for (const part of all
            .filter(
              (p) =>
                p.mimeType === "application/pdf" &&
                p.body?.attachmentId &&
                p.body.size <= 2000000,
            )
            .slice(0, 3)) {
            const f = await read(
              "/" +
                id +
                "/attachments/" +
                encodeURIComponent(part.body.attachmentId),
            );
            const pdf = bytes(f.data);
            if (
              pdf.length <= 2000000 &&
              new TextDecoder().decode(pdf.slice(0, 5)) === "%PDF-"
            )
              files.push(pdf);
          }
        }
        await sql.begin(async (db: any) => {
          await db`insert into lara.incoming_proofs(owner_id,reference,kind,day,amount) values(${owner.sub},${id},${kind},${extracted?.day ?? null},${extracted?.amount ?? null}) on conflict do nothing`;
          for (const pdf of files)
            await db`insert into lara.evidence(owner_id,source,reference,digest,body) values(${owner.sub},'gmail-pdf',${id},encode(extensions.digest(${pdf}::bytea,'sha256'),'hex'),${pdf}) on conflict do nothing`;
        });
        found++;
        if (extracted) parsed++;
      } catch {
        failed++;
      }
    }
  }
  return { found, parsed, failed };
}
