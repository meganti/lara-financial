import { discover } from "./proofs.ts";
import { ask, train, matchPolicy } from "./assistant.ts";
import { grants } from "./mcp.ts";
import { sync, routine } from "./routine.ts";
import { book } from "./book.ts";
import { googleCheck, coverage, evidence, archiveLinked } from "./providers.ts";
import postgres from "npm:postgres@3.4.7";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, {
  max: 1,
  prepare: false,
  connect_timeout: 6,
  idle_timeout: 5,
});
const reply = (status: number, result: unknown) =>
  Response.json(result, { status, headers: { "Cache-Control": "no-store" } });

import { createRemoteJWKSet, jwtVerify, SignJWT } from "npm:jose@6.3.1";
const jwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
async function google(req: Request) {
  const data = await req.json();
  const rows = await sql`select name,value from lara.web_login`;
  const cfg = Object.fromEntries(rows.map((r) => [r.name, r.value]));
  const [account] =
    await sql`select decrypted_secret as sub from vault.decrypted_secrets where name='LARA_GOOGLE_OWNER'`;
  if (
    !account?.sub ||
    !cfg.LARA_GOOGLE_CLIENT_ID ||
    !cfg.LARA_GOOGLE_CLIENT_SECRET ||
    !cfg.LARA_SESSION_SECRET
  )
    return reply(503, { ok: false });
  if (data.action === "googleCheck")
    return reply(200, await googleCheck(sql, cfg));
  if (["exchange", "mcp"].includes(data.action))
    return reply(200, await grants(sql, account.sub, data));
  const key = new TextEncoder().encode(cfg.LARA_SESSION_SECRET);
  if (
    [
      "session",
      "load",
      "save",
      "undo",
      "evidence",
      "ask",
      "consent",
      "revoke",
    ].includes(data.action)
  ) {
    try {
      await jwtVerify(data.session, key, {
        issuer: "lara",
        audience: "lara-web",
        algorithms: ["HS256"],
        subject: account.sub,
        requiredClaims: ["exp"],
      });
      if (data.action === "evidence")
        return reply(
          200,
          await evidence(sql, cfg, account.sub, data.source, data.reference),
        );
      if (data.action === "ask")
        return reply(200, await ask(sql, account.sub, data.question));
      if (["consent", "revoke"].includes(data.action))
        return reply(200, await grants(sql, account.sub, data));
      if (data.action !== "session")
        return reply(200, await book(sql, account.sub, data));
      return reply(200, { ok: true });
    } catch {
      return reply(403, { ok: false });
    }
  }
  if (data.action === "client")
    return reply(200, { client_id: cfg.LARA_GOOGLE_CLIENT_ID });
  const base = String(data.base);
  if (
    ![
      "http://127.0.0.1:3187",
      "http://localhost:3000",
      "https://lara.meganti.com.br",
    ].includes(base) ||
    !["login", "connect"].includes(data.action)
  )
    return reply(403, { ok: false });
  const connect = data.action === "connect";
  const redirect_uri =
    base + (connect ? "/connections/google/callback" : "/auth/google/callback");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    redirect: "error",
    body: new URLSearchParams({
      client_id: cfg.LARA_GOOGLE_CLIENT_ID,
      client_secret: cfg.LARA_GOOGLE_CLIENT_SECRET,
      redirect_uri,
      code: data.code,
      code_verifier: data.verifier,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) return reply(403, { ok: false });
  const g = await res.json();
  const { payload } = await jwtVerify(g.id_token, jwks, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: cfg.LARA_GOOGLE_CLIENT_ID,
    subject: account.sub,
    algorithms: ["RS256"],
    requiredClaims: ["exp", "nonce"],
  });
  if (
    !data.nonce ||
    payload.nonce !== data.nonce ||
    payload.email_verified !== true
  )
    return reply(403, { ok: false });
  if (connect) {
    const scopes = new Set(String(g.scope).split(" "));
    if (
      !g.refresh_token ||
      !["gmail.readonly", "drive.readonly"].every((x) =>
        scopes.has("https://www.googleapis.com/auth/" + x),
      )
    )
      return reply(403, { ok: false });
    await sql.begin(async (db) => {
      await db`select pg_advisory_xact_lock(8246704)`;
      const [old] =
        await db`select id from vault.secrets where name='LARA_GOOGLE_REFRESH_TOKEN'`;
      if (old)
        await db`select vault.update_secret(${old.id}::uuid,${g.refresh_token}::text)`;
      else
        await db`select vault.create_secret(${g.refresh_token}::text,'LARA_GOOGLE_REFRESH_TOKEN','Gmail and Drive read only')`;
      await db`update lara.integrations set status='consent_received' where provider in ('gmail','drive')`;
    });
  }
  await sql`update lara.integrations set status='verified', last_success=now() where provider='google_login'`;
  const session = await new SignJWT({ connected: connect })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("lara")
    .setSubject(account.sub)
    .setAudience("lara-web")
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(key);
  return reply(200, { session });
}

async function check(url: string, init: RequestInit) {
  try {
    const r = await fetch(url, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(9000),
    });
    if (!r.ok) {
      await r.body?.cancel();
      return { http: r.status, ok: false };
    }
    const data = await r.json();
    return {
      http: r.status,
      ok: url.startsWith("https://api.openai.com/")
        ? Array.isArray(data.data) && data.data.length > 0
        : data.ok === true &&
          Array.isArray(data.result?.connections) &&
          data.result.connections.length > 0,
    };
  } catch {
    return { http: 0, ok: false };
  }
}
Deno.serve(async (req) => {
  const token = req.headers.get("x-lara-ticket") || "";
  if (req.method !== "POST" || !/^[a-f0-9]{64}$/.test(token))
    return reply(403, { ok: false });
  try {
    const hash = Array.from(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
      ),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    const [request] =
      await sql`delete from lara.access_checks where ticket_hash=${hash} and issued_at>clock_timestamp()-interval '60 seconds' returning service`;
    if (!request) return reply(403, { ok: false });
    if (request.service === "lara_login") {
      if (req.headers.get("content-type") === "application/json")
        return await google(req);
      const [row] =
        await sql`select count(*) filter(where length(value)>10)::int as n from lara.web_login`;
      return reply(200, { configured: row.n === 3 });
    }
    if (request.service === "lara_ai") {
      if (req.headers.get("content-type") === "application/json") {
        const { action } = await req.json();
        if (action === "taxonomy") return reply(200, await train(sql));
        if (action === "matches") return reply(200, await matchPolicy(sql));
      }
      const [key] =
        await sql`select value from lara.ai_access where name='LARA_OPENAI_API_KEY'`;
      if (!key) return reply(503, { ok: false });
      return reply(
        200,
        await check("https://api.openai.com/v1/models", {
          headers: { Authorization: "Bearer " + key.value },
        }),
      );
    }
    if (request.service === "lara_finance") {
      if (req.headers.get("content-type") === "application/json") {
        const { action } = await req.json();
        if (/^products(ITAU|NUBANK|WISE|XP|MERCADOPAGO)$/.test(action)) {
          const [result] = await coverage(sql, false, action.slice(8), true);
          return reply(200, {
            result,
            sync:
              result?.bank && !result.blocked
                ? await sync(sql, result.bank, true)
                : null,
          });
        }
        if (action === "classify") {
          const [row] =
            await sql`select owner_id,revision,payload from lara.book order by revision desc limit 1`;
          if (!row) throw Error();
          row.payload.log = [
            "Classificação • regras pessoais e evidências",
            ...row.payload.log,
          ].slice(0, 100);
          return reply(
            200,
            await book(sql, row.owner_id, {
              action: "sync",
              version: row.revision,
              book: row.payload,
            }),
          );
        }
        if (action === "discover") return reply(200, await discover(sql));
        if (action === "routine") {
          const planned = await routine(sql);
          const docs = await archiveLinked(sql);
          const inbox = await discover(sql);
          return reply(200, {
            ...planned,
            documents: docs,
            inbox,
            incomplete: docs.failed > 0 || inbox.failed > 0,
          });
        }
        if (action === "onboard") {
          const results = [];
          for (const bank of ["Nubank", "Mercado Pago", "Wise"])
            results.push(await sync(sql, bank));
          return reply(200, { results });
        }
        if (action === "syncItau") return reply(200, await sync(sql, "Itaú"));
        if (/^refresh(Nubank|Wise|Mercado Pago|XP Banking)$/.test(action))
          return reply(200, await sync(sql, action.slice(7)));
        if (/^stage(ITAU|NUBANK|WISE|XP|MERCADOPAGO)$/.test(action)) {
          const [result] = await coverage(sql, true, action.slice(5));
          return reply(200, {
            result,
            sync:
              result?.bank && !result.blocked
                ? await sync(sql, result.bank)
                : null,
          });
        }
      }
      const keys = await sql`select name,value from lara.bank_access`;
      const result = await Promise.all(
        keys.map(async (k) => [
          k.name.slice(12),
          await check("https://api.mcp.ai/api/openfinance/connections/list", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + k.value,
              "Content-Type": "application/json",
            },
            body: "{}",
          }),
        ]),
      );
      return reply(200, Object.fromEntries(result));
    }
    return reply(403, { ok: false });
  } catch {
    return reply(503, { ok: false });
  }
});
