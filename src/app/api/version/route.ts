import { NextResponse } from "next/server";
import { CLIENT_BUILD_ID, CLIENT_BUILT_AT } from "../../../lib/app-version";
import { resolveAppVersion } from "../../../lib/rust-version-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const result = await resolveAppVersion(
    process.env.SHOOTNOTE_SERVER_BUILD_ID,
    CLIENT_BUILD_ID,
    CLIENT_BUILT_AT,
    process.env.SHOOTNOTE_API_ENGINE,
  );
  return NextResponse.json(result.payload, {
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "X-ShootNote-API-Engine": result.engine,
    },
  });
}
