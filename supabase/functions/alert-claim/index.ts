import postgres from "npm:postgres@3.4.7";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, {
  max: 1,
  prepare: false,
  idle_timeout: 5,
});
const templates: Record<string, string> = {
  bank_delayed: "A atualização bancária atrasou. Confira as conexões.",
  bank_recovered: "A atualização bancária foi restabelecida.",
  negative:
    "Há risco de saldo negativo nos próximos 30 dias. Confira o fluxo de caixa.",
  difference: "Há diferença de saldo. Confira a conciliação.",
  manual: "Confira seus pagamentos manuais próximos ou vencidos.",
  tributos: "Confira os tributos próximos ou vencidos.",
  seguros: "Confira os seguros próximos ou vencidos.",
  assinaturas: "Confira as assinaturas próximas ou vencidas.",
};
Deno.serve(async (request) => {
  const deny = () => new Response(null, { status: 403 });
  if (
    request.method !== "POST" ||
    Number(request.headers.get("content-length")) > 512
  )
    return deny();
  try {
    const { ticket } = await request.json();
    if (typeof ticket !== "string" || !/^[a-f0-9]{64}$/.test(ticket))
      return deny();
    const digest = Array.from(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ticket)),
      ),
      (v) => v.toString(16).padStart(2, "0"),
    ).join("");
    const result = await sql.begin(async (db) => {
      const [event] =
        await db`update lara.outbox set claimed_at=now(),ticket_hash=null where ticket_hash=${digest} and claimed_at is null and state='sending' and dispatched_at>now()-interval '90 seconds' returning kind,dispatch_id`;
      if (!event) throw Error();
      if (event.kind === "probe") return { simulation: true };
      if (!Object.hasOwn(templates, event.kind)) throw Error();
      const [target] =
        await db`select decrypted_secret as phone from vault.decrypted_secrets where name='LARA_ALERT_TARGET' and exists(select 1 from lara.integrations where provider='whatsapp' and enabled)`;
      if (!/^55[0-9]{11}$/.test(target?.phone)) throw Error();
      return {
        destino: target.phone + "@c.us",
        texto: "Lara • " + templates[event.kind],
        pedido: "lara-" + event.dispatch_id,
      };
    });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return deny();
  }
});
