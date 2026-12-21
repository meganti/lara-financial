import { NextRequest } from "next/server";
import { broker } from "../../../lib/broker";
import { settings } from "../../../lib/auth";
export async function POST(req: NextRequest) {
  const session = req.cookies.get("lara_session")?.value;
  if (
    !session ||
    req.headers.get("origin") !== settings().base ||
    req.headers.get("content-type") !== "application/json"
  )
    return new Response(null, { status: 403 });
  try {
    const { question, action, source, reference } = await req.json();
    if (!["ask", "revoke", "evidence"].includes(action)) throw Error();
    const r = await broker({ action, session, question, source, reference });
    return Response.json({ answer: r.answer, ok: r.ok });
  } catch {
    return new Response(null, { status: 503 });
  }
}
