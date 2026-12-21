import { enabled, origin, hash, scopes } from "../../lib/mcp";
import { broker } from "../../lib/broker";

const descriptions: Record<string, string> = {
  saldo:
    "Consulta o último saldo disponível da conta principal e a data da consulta bancária.",
  projecao:
    "Calcula o menor saldo e o primeiro dia negativo da conta principal nos próximos 30 dias com os lançamentos cadastrados.",
  custos:
    "Consulta os gastos em reais do mês atual por categoria, incluindo compras efetivadas do cartão.",
};
const challenge = (requested: string[]) =>
  'Bearer resource_metadata="' +
  origin +
  '/.well-known/oauth-protected-resource", scope="' +
  requested.join(" ") +
  '"';
function denied(requested = scopes) {
  return new Response(null, {
    status: 401,
    headers: {
      "WWW-Authenticate": challenge(requested),
      "Cache-Control": "no-store",
    },
  });
}
export async function POST(req: Request) {
  if (!enabled()) return new Response(null, { status: 404 });
  if (
    req.headers.has("origin") &&
    ![origin, "https://chatgpt.com"].includes(req.headers.get("origin")!)
  )
    return new Response(null, { status: 403 });
  if (
    req.method !== "POST" ||
    Number(req.headers.get("content-length")) > 65536
  )
    return new Response(null, { status: 400 });
  const data = await req.json().catch(() => null);
  if (data?.jsonrpc !== "2.0" || typeof data.method !== "string")
    return denied();
  const { method, id, params, jsonrpc } = data;
  const send = (result: unknown) =>
    Response.json(
      { id, jsonrpc, result },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  const error = (code: number, message: string) =>
    Response.json({ id, jsonrpc, error: { code, message } });
  // Discovery is static. Do not look up a book, session or account here.
  if (method === "initialize")
    return send({
      protocolVersion: ["2025-11-25", "2025-06-18", "2025-03-26"].includes(
        params?.protocolVersion,
      )
        ? params.protocolVersion
        : "2025-11-25",
      capabilities: { tools: {} },
      serverInfo: { name: "lara", version: "1.1.0" },
    });
  if (method === "notifications/initialized")
    return new Response(null, { status: 202 });
  if (method === "ping") return send({});
  if (method === "tools/list")
    return send({
      tools: scopes.map((name) => {
        const securitySchemes = [{ type: "oauth2", scopes: [name] }];
        return {
          name,
          description: descriptions[name],
          inputSchema: {
            type: "object",
            properties: {},
            additionalProperties: false,
          },
          annotations: {
            readOnlyHint: true,
            openWorldHint: false,
            destructiveHint: false,
            idempotentHint: true,
          },
          securitySchemes,
          _meta: { securitySchemes },
        };
      }),
    });
  if (method !== "tools/call") return error(-32601, "Operação indisponível");
  const tool = params?.name;
  if (
    !scopes.includes(tool) ||
    (params.arguments !== undefined &&
      (!params.arguments ||
        typeof params.arguments !== "object" ||
        Array.isArray(params.arguments) ||
        Object.keys(params.arguments).length))
  )
    return error(-32602, "Consulta inválida");
  const raw = req.headers
    .get("authorization")
    ?.match(/^Bearer ([\w-]{43})$/)?.[1];
  if (!raw) return denied([tool]);
  try {
    const { answer } = await broker({ action: "mcp", token: hash(raw), tool });
    if (!answer) return denied([tool]);
    return send({ content: [{ type: "text", text: answer }] });
  } catch {
    return denied([tool]);
  }
}
