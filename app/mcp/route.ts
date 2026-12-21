import { enabled, origin, hash } from "../../lib/mcp";
import { broker } from "../../lib/broker";
export async function POST(req: Request) {
  if (!enabled()) return new Response(null, { status: 404 });
  if (
    req.headers.has("origin") &&
    ![origin, "https://chatgpt.com"].includes(req.headers.get("origin")!)
  )
    return new Response(null, { status: 403 });
  try {
    if (req.method !== "POST") throw Error();
    const raw = req.headers
      .get("authorization")
      ?.match(/^Bearer ([\w-]{43})$/)?.[1];
    if (!raw) throw Error();
    const { method, id, params, jsonrpc } = await req.json();
    if (
      jsonrpc !== "2.0" ||
      (method === "tools/call" && Object.keys(params?.arguments || {}).length)
    )
      throw Error();
    const tool = method === "tools/call" ? params?.name : undefined;
    const { scope, answer } = await broker({
      action: "mcp",
      token: hash(raw),
      tool,
    });

    if (method === "notifications/initialized")
      return new Response(null, { status: 202 });
    const send = (result: unknown) => Response.json({ id, jsonrpc, result });
    if (method === "initialize")
      return send({
        protocolVersion: ["2025-11-25", "2025-06-18", "2025-03-26"].includes(
          params.protocolVersion,
        )
          ? params.protocolVersion
          : "2025-11-25",
        capabilities: { tools: {} },
        serverInfo: { name: "lara", version: "1.0.0" },
      });
    if (method === "ping") return send({});
    if (method === "tools/list")
      return send({
        tools: (scope || "").split(" ").map((name) => ({
          name,
          description: "Consulta pessoal de " + name,
          inputSchema: {
            type: "object",
            properties: {},
            additionalProperties: false,
          },
          annotations: {
            readOnlyHint: true,
            openWorldHint: false,
            destructiveHint: false,
          },
        })),
      });
    if (tool && answer)
      return send({ content: [{ type: "text", text: answer }] });
    return Response.json({
      jsonrpc,
      id,
      error: { code: -32601, message: "Operação indisponível" },
    });
  } catch {
    return new Response(null, {
      status: 401,
      headers: {
        "WWW-Authenticate":
          'Bearer resource_metadata="' +
          origin +
          '/.well-known/oauth-protected-resource"',
      },
    });
  }
}
