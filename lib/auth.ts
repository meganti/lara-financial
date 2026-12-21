import { loginFromVault } from "./vault";
import { SignJWT, jwtVerify, createRemoteJWKSet } from "jose";
export const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
export async function settings() {
  const {
    APP_BASE_URL: base,

    ALLOWED_GOOGLE_EMAIL: email,
    ALLOWED_GOOGLE_SUB: sub,
  } = process.env;
  const { client_id, secret, key } =
    process.env.NODE_ENV === "test"
      ? {
          client_id: process.env.GOOGLE_CLIENT_ID,
          secret: process.env.GOOGLE_CLIENT_SECRET,
          key: process.env.SESSION_SECRET,
        }
      : await loginFromVault();
  if (
    !base ||
    !client_id ||
    !secret ||
    !email ||
    !sub ||
    !key ||
    key.length < 32 ||
    !/^https:\/\/[^/]+$|^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base)
  )
    throw Error("Configure o acesso privado");
  return {
    base,
    client_id,
    secret,
    email,
    sub,
    key: new TextEncoder().encode(key),
    redirect_uri: base + "/auth/google/callback",
    opts: {
      httpOnly: true,
      secure: base.startsWith("https"),
      sameSite: "lax" as const,
      path: "/",
    },
  };
}
export async function sign() {
  const { key, sub } = await settings();
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("lara")
    .setAudience("lara-web")
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(key);
}
export async function session(token?: string) {
  if (!token) return false;
  try {
    const { key, sub } = await settings();
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer: "lara",
      audience: "lara-web",
      subject: sub,
    });
    return !!payload.exp;
  } catch {
    return false;
  }
}
