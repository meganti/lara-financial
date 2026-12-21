import { NextResponse } from "next/server";
import { settings } from "../../../lib/auth";
export function POST(req: Request) {
  const { base } = settings();
  if (req.headers.get("origin") !== base)
    return new Response(null, { status: 403 });
  const response = NextResponse.redirect(base, 303);
  response.cookies.delete("lara_session");
  return response;
}
