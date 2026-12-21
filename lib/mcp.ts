import { createHash, randomBytes } from "node:crypto";
export const origin = "https://lara.example.invalid",
  resource = origin + "/mcp";
export const scopes = ["saldo", "projecao", "custos"];
export const random = () => randomBytes(32).toString("base64url");
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const challenge = (s: string) =>
  createHash("sha256").update(s).digest("base64url");
export const enabled = () =>
  process.env.LARA_MCP_ENABLED === "true" &&
  process.env.APP_BASE_URL === origin;
export function client(p: URLSearchParams) {
  const id = p.get("client_id"),
    redirect = p.get("redirect_uri");
  if (
    !enabled() ||
    !id ||
    id !== process.env.LARA_MCP_CLIENT_ID ||
    !redirect ||
    redirect !== process.env.LARA_MCP_REDIRECT ||
    new URL(redirect).origin !== "https://chatgpt.com" ||
    p.get("resource") !== resource
  )
    throw Error();
  return { client: id, redirect };
}
export function authorize(p: URLSearchParams) {
  const result = client(p);
  const scope = p.get("scope"),
    state = p.get("state") || "",
    code = p.get("code_challenge") || "";
  if (
    !scope ||
    !scope.split(" ").every((x) => scopes.includes(x)) ||
    new Set(scope.split(" ")).size !== scope.split(" ").length ||
    !state ||
    state.length > 1024 ||
    p.get("response_type") !== "code" ||
    p.get("code_challenge_method") !== "S256" ||
    !/^[\w-]{43}$/.test(code)
  )
    throw Error();
  return { ...result, scope, state, challenge: code };
}
