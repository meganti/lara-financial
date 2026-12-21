import { summary } from "./assistant.ts";
export async function grants(sql: any, sub: string, d: any) {
  if (d.action === "revoke") {
    await sql`update lara.mcp_grants set revoked_at=now() where owner_id=${sub} and revoked_at is null`;
    return { ok: true };
  }
  const [active] =
    await sql`select enabled from lara.integrations where provider='chatgpt_mcp'`;
  if (!active?.enabled) throw Error();
  if (d.action === "consent") {
    if (
      !/^([A-Za-z0-9_-]{43})$/.test(d.challenge) ||
      !/^([a-f0-9]{64})$/.test(d.code) ||
      typeof d.scope !== "string" ||
      !d.scope
        .split(" ")
        .every((v: string) => ["saldo", "custos", "projecao"].includes(v))
    )
      throw Error();
    await sql`insert into lara.mcp_grants(code_hash,owner_id,challenge,client_id,redirect_uri,scope) values(${d.code},${sub},${d.challenge},${d.client},${d.redirect},${d.scope})`;
    return { ok: true };
  }
  if (d.action === "exchange") {
    const [row] =
      await sql`update lara.mcp_grants set token_hash=${d.token},token_until=now()+interval '15 minutes' where owner_id=${sub} and code_hash=${d.code} and token_hash is null and code_until>now() and revoked_at is null and challenge=${d.challenge} and client_id=${d.client} and redirect_uri=${d.redirect} returning scope`;
    if (!row) throw Error();
    return { scope: row.scope };
  }
  const [row] =
    await sql`select scope from lara.mcp_grants where owner_id=${sub} and token_hash=${d.token} and token_until>now() and revoked_at is null`;
  if (!row) throw Error();
  if (!d.tool) return { scope: row.scope };
  if (typeof d.tool !== "string" || !row.scope.split(" ").includes(d.tool))
    throw Error();
  const [s] =
    await sql`select payload from lara.book where owner_id=${sub} order by revision desc limit 1`;
  await sql`insert into lara.audit_log(owner_id,actor,event) values(${sub},'mcp',${d.tool})`;
  return { answer: summary(s.payload, d.tool) };
}
