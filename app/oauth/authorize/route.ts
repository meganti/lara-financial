import { NextRequest } from "next/server";
import { origin, authorize, random, hash } from "../../../lib/mcp";
import { broker } from "../../../lib/broker";
import { begin, session } from "../../../lib/auth";
export async function GET(req: NextRequest) {
  try {
    const { scope } = authorize(req.nextUrl.searchParams);
    if (!(await session(req.cookies.get("lara_session")?.value)))
      return begin(false, req.nextUrl.searchParams.toString());
    const names: Record<string, string> = {
      saldo: "Saldo da conta principal",
      projecao: "Projeção de 30 dias",
      custos: "Custos do mês por categoria",
    };
    return new Response(
      `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lara · Autorizar leitura</title><style>body{font:17px/1.55 system-ui;color:#182d2b;max-width:30rem;padding:2rem;margin:6vh auto}h1{font-size:1.6rem}strong{font-size:2rem;color:#006b54}button{font:inherit;padding:.7rem 1rem;border:0;border-radius:.7rem;cursor:pointer;background:#006b54;color:white}button+button{background:#f6f8f7;color:#182d2b;margin-left:.5rem}</style><strong>lara.</strong><h1>Autorizar o ChatGPT?</h1><p>Durante 15 minutos, o ChatGPT poderá consultar os seguintes dados financeiros e receber seus valores.</p><ul>${scope
        .split(" ")
        .map((x) => "<li>" + names[x] + "</li>")
        .join(
          "",
        )}</ul><p>O acesso é somente para leitura. Você pode revogá-lo em Configuração.</p><form method="post"><button name="approval" value="yes">Permitir leitura</button><button name="approval" value="no">Cancelar</button></form></html>`,
      {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy":
            "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://chatgpt.com; frame-ancestors 'none'",
        },
      },
    );
  } catch {
    return new Response(
      "Solicitação inválida. Abra o plugin Lara no ChatGPT para iniciar outra conexão.",
      { status: 400 },
    );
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
