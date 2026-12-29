import { NextResponse } from "next/server";
import { resolvePublicConfig } from "../../../lib/rust-config-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const result = await resolvePublicConfig(process.env.SHOOTNOTE_API_ENGINE);
  return NextResponse.json(result.payload, {
    headers: {
      "Cache-Control": "no-store",
      "X-ShootNote-API-Engine": result.engine,
    },
  });
}
