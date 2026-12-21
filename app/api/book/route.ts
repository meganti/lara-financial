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
    if (Number(req.headers.get("content-length")) > 3500000)
      return new Response(null, { status: 413 });
    const { action, version, book } = await req.json();
    if (!["save", "undo"].includes(action) || !Number.isInteger(version))
      return new Response(null, { status: 400 });
    const r = await broker({ action, version, book, session });
    if (r.conflict) return new Response(null, { status: 409 });
    if (r.version !== version + 1) throw Error();
    return Response.json({ version: r.version });
  } catch {
    return new Response(null, { status: 503 });
  }
}
