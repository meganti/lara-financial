import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import { broker } from "./broker";

export function settings(connect = false) {
  const base = process.env.APP_BASE_URL;
  if (
    !base ||
    ![
      "https://lara.example.invalid",
      "http://127.0.0.1:3187",
      "http://localhost:3000",
    ].includes(base)
  )
    throw Error("Origem não permitida");
  return {
    base,
    redirect_uri:
      base +
      (connect ? "/connections/google/callback" : "/auth/google/callback"),
    cookie: connect ? "lara_connect" : "lara_login",
    opts: {
      httpOnly: true,
      secure: base.startsWith("https:"),
      sameSite: "lax" as const,
      path: "/",
    },
  };
}
export function authParams(client_id: string, connect: boolean) {
  const [state, nonce, verifier] = [0, 1, 2].map(() =>
    randomBytes(32).toString("base64url"),
  );
  const { redirect_uri } = settings(connect);
  const params = new URLSearchParams({
    client_id,
    redirect_uri,
    response_type: "code",
    scope: connect
      ? "openid email https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/drive.readonly"
      : "openid email",
    state,
    nonce,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });
  if (connect) {
    params.set("access_type", "offline");
    params.set("prompt", "consent");
  }
  return { params, cookieValue: [state, nonce, verifier].join(".") };
}
export async function begin(connect = false, consentQuery = "") {
  try {
    const { client_id } = await broker({ action: "client" });
    if (!client_id) throw Error();
    const { cookie, opts } = settings(connect);
    const { params, cookieValue } = authParams(client_id, connect);
    const res = NextResponse.redirect(
      "https://accounts.google.com/o/oauth2/v2/auth?" + params,
    );
    res.cookies.set(cookie, cookieValue, { ...opts, maxAge: 900 });
    if (!connect) {
      res.cookies.delete("lara_resume");
      if (consentQuery && consentQuery.length <= 2400)
        res.cookies.set(
          "lara_resume",
          Buffer.from(consentQuery).toString("base64url"),
          { ...opts, maxAge: 600 },
        );
    }
    return res;
  } catch {
    return new Response("Autenticação indisponível.", { status: 503 });
  }
}
export async function finish(req: NextRequest, connect = false) {
  try {
    const { base, cookie, opts } = settings(connect);
    const [state, nonce, verifier] =
      req.cookies.get(cookie)?.value.split(".") || [];
    const code = req.nextUrl.searchParams.get("code");
    if (
      !state ||
      !nonce ||
      !verifier ||
      !code ||
      state !== req.nextUrl.searchParams.get("state")
    )
      throw Error();
    const { session } = await broker({
      action: connect ? "connect" : "login",
      base,
      code,
      nonce,
      verifier,
    });
    if (!session) throw Error();
    const resume = !connect && req.cookies.get("lara_resume")?.value;
    const target = new URL(base);
    if (resume) {
      target.pathname = "/oauth/authorize";
      target.search = Buffer.from(resume, "base64url").toString("utf8");
    }
    const res = NextResponse.redirect(target);
    if (resume) res.cookies.delete("lara_resume");
    res.cookies.delete(cookie);
    res.cookies.set("lara_session", session, { ...opts, maxAge: 28800 });
    return res;
  } catch {
    return NextResponse.redirect(new URL("/?auth=failed", settings().base));
  }
}
export async function session(token?: string) {
  if (!token) return false;
  try {
    return (await broker({ action: "session", session: token })).ok === true;
  } catch {
    return false;
  }
}
