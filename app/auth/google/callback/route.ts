import { NextRequest, NextResponse } from "next/server";
import { settings, sign, keys } from "../../../../lib/auth";
import { jwtVerify } from "jose";
export async function GET(req: NextRequest) {
  try {
    const { base, client_id, redirect_uri, opts, secret, email, sub } =
      await settings();
    const [state, nonce, code_verifier] =
      req.cookies.get("lara_login")?.value.split(".") || [];
    const code = req.nextUrl.searchParams.get("code");
    if (
      !state ||
      !nonce ||
      !code_verifier ||
      state !== req.nextUrl.searchParams.get("state") ||
      !code
    )
      throw Error();
    const result = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        client_id,
        client_secret: secret,
        redirect_uri,
        code_verifier,
        code,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
    });
    if (!result.ok) throw Error();
    const { payload } = await jwtVerify((await result.json()).id_token, keys, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: client_id,
      subject: sub,
      algorithms: ["RS256"],
    });
    if (
      payload.email_verified !== true ||
      payload.email !== email ||
      payload.nonce !== nonce ||
      !payload.exp
    )
      throw Error();
    const res = NextResponse.redirect(base);
    res.cookies.delete("lara_login");
    res.cookies.set("lara_session", await sign(), { ...opts, maxAge: 28800 });
    return res;
  } catch {
    return new Response("Acesso negado.", { status: 403 });
  }
}
