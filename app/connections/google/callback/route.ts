import { NextRequest } from "next/server";
import { finish } from "../../../../lib/auth";
export const GET = (req: NextRequest) => finish(req, true);
