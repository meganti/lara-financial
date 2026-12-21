import { NextRequest } from "next/server";
import { origin, authorize, random, hash } from "../../../lib/mcp";
import { broker } from "../../../lib/broker";
import { session } from "../../../lib/auth";
export async function GET(req: NextRequest) {
  try {
    const { scope } = authorize(req.nextUrl.searchParams);
    if (!(await session(req.cookies.get("lara_session")?.value)))
      return new Response(
        "Entre na Lara em outra aba e recarregue esta página.",
        { status: 401 },
      );
    return new Response(
      `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Lara</title><h1>Autorizar o ChatGPT?</h1><p>Permitir consulta de ${scope.split(" ").join(", ")} por 15 minutos. O ChatGPT receberá os valores da consulta.</p><form method="post"><button name="approval" value="yes">Permitir leitura</button><button name="approval" value="no">Cancelar</button></form></html>`,
      {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy":
            "default-src 'none'; form-action 'self' https://chatgpt.com; frame-ancestors 'none'",
        },
      },
    );
  } catch {
    return new Response(null, { status: 400 });
  }
}
export async function POST(req: NextRequest) {
  try {
    const p = authorize(req.nextUrl.searchParams);
    if (req.headers.get("origin") !== origin) throw Error();
    const url = new URL(p.redirect);
    url.searchParams.set("iss", origin);
    url.searchParams.set("state", p.state);
    if ((await req.formData()).get("approval") !== "yes") {
      url.searchParams.set("error", "access_denied");
      return Response.redirect(url, 303);
    }
    const code = random();
    if (
      !(
        await broker({
          ...p,
          action: "consent",
          session: req.cookies.get("lara_session")?.value,
          code: hash(code),
        })
      ).ok
    )
      throw Error();
    url.searchParams.set("code", code);
    url.searchParams.set("state", p.state);
    return Response.redirect(url, 303);
  } catch {
    return new Response(null, { status: 403 });
  }
}
