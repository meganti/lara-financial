import { Pool } from "pg";

let pool: Pool | undefined;
export function readLogin(rows: { name: string; value: string }[]) {
  const values = new Map(rows.map((r) => [r.name, r.value]));
  const client_id = values.get("LARA_GOOGLE_CLIENT_ID");
  const secret = values.get("LARA_GOOGLE_CLIENT_SECRET");
  const key = values.get("LARA_SESSION_SECRET");
  if (!client_id || !secret || !key || key.length < 32)
    throw Error("Login indisponível");
  return { client_id, secret, key };
}
export async function loginFromVault() {
  const connectionString = process.env.LARA_AUTH_DATABASE_URL;
  if (!connectionString) throw Error("Conexão privada indisponível");
  const address = new URL(connectionString);
  if (
    !["postgresql:", "postgres:"].includes(address.protocol) ||
    address.search ||
    address.username.split(".")[0] === "postgres"
  )
    throw Error("Use a conexão restrita da aplicação");
  pool ??= new Pool({
    connectionString,
    ssl: {
      rejectUnauthorized: true,
      ca: process.env.LARA_DB_CA_PEM?.replace(/\\n/g, "\n"),
    },
    max: 2,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
    idleTimeoutMillis: 15000,
  });
  const { rows } = await pool.query("select name,value from lara.web_login");
  return readLogin(rows);
}
