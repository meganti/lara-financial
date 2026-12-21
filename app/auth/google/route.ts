import { NextResponse } from "next/server";
import { settings } from "../../../lib/auth";
import { randomBytes, createHash } from "node:crypto";
export async function GET() {
  try {
    const { client_id, redirect_uri, opts } = await settings();
    const [state, nonce, verifier] = [0, 1, 2].map(() =>
      randomBytes(32).toString("base64url"),
    );
    const params = new URLSearchParams({
      client_id,
      redirect_uri,
      response_type: "code",
      scope: "openid email",
      state,
      nonce,
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    });
    const response = NextResponse.redirect(
      "https://accounts.google.com/o/oauth2/v2/auth?" + params,
    );
    response.cookies.set("lara_login", [state, nonce, verifier].join("."), {
      ...opts,
      maxAge: 600,
    });
    return response;
  } catch {
    return new Response("Login privado ainda sem configuração.", {
      status: 503,
    });
  }
}
