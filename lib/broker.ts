import { randomBytes, createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import { Pool } from "pg";

let pool: Pool | undefined;
async function ticket() {
  const raw = randomBytes(32).toString("hex");
  const digest = createHash("sha256").update(raw).digest("hex");
  if (
    process.env.LARA_LOCAL_TICKET_HELPER &&
    process.env.APP_BASE_URL === "http://127.0.0.1:3187"
  ) {
    await promisify(execFile)(process.env.LARA_LOCAL_TICKET_HELPER, [digest], {
      timeout: 16000,
    });
  } else {
    const host = process.env.LARA_DB_HOST;
    if (!host?.endsWith(".supabase.co")) throw Error("Servidor não autorizado");
    const dir = process.env.LARA_PRIVATE_DIR || "/opt/lara/private";
    const fields = readFileSync(dir + "/login.pgpass", "utf8")
      .trim()
      .split(":");
    if (fields[0] !== host || fields[3] !== "lara_login" || !fields[4])
      throw Error("Conexão ausente");
    pool ??= new Pool({
      host,
      user: "lara_login",
      password: fields[4],
      database: "postgres",
      max: 2,
      connectionTimeoutMillis: 5000,
      ssl: {
        rejectUnauthorized: true,
        ca: readFileSync(dir + "/ca.crt", "utf8"),
      },
    });
    await pool.query("insert into lara.access_checks(ticket_hash) values($1)", [
      digest,
    ]);
  }
  return raw;
}

export async function broker(payload: Record<string, unknown>) {
  const origin = process.env.LARA_SUPABASE_URL;
  if (!origin || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(origin))
    throw Error("Configuração pendente");
  const token =
    process.env.LARA_ANON_JWT ||
    readFileSync(
      (process.env.LARA_PRIVATE_DIR || "/opt/lara/private") + "/anon",
      "utf8",
    ).trim();
  const res = await fetch(origin + "/functions/v1/access-check", {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      "x-lara-ticket": await ticket(),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw Error("Autenticação não concluída");
  return (await res.json()) as {
    ok?: boolean;
    answer?: string;
    scope?: string;
    documents?: { source: string; received_at: string; digest: string }[];
    version?: number;
    book?: import("./domain").State;
    conflict?: boolean;
    services?: {
      provider: string;
      status: string;
      last_success: string | null;
    }[];
    staged?: import("./domain").Stage[];
    client_id?: string;
    session?: string;
  };
}
