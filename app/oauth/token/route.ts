import { client, random, challenge, hash } from "../../../lib/mcp";
import { broker } from "../../../lib/broker";
export async function POST(req: Request) {
  try {
    const p = new URLSearchParams(await req.text()),
      c = client(p),
      token = random(),
      v = p.get("code_verifier") || "";
    if (
      !/^[\w.~-]{43,128}$/.test(v) ||
      p.get("grant_type") !== "authorization_code"
    )
      throw Error();
    const { scope } = await broker({
      ...c,
      action: "exchange",
      token: hash(token),
      challenge: challenge(v),
      code: hash(p.get("code") || ""),
    });
    if (!scope) throw Error();
    return Response.json(
      { access_token: token, token_type: "Bearer", expires_in: 900, scope },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ error: "invalid_grant" }, { status: 400 });
  }
}
