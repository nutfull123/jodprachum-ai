import { NextResponse } from "next/server";
import {
  CLIENT_BUILD_ID,
  CLIENT_BUILT_AT,
  getAppVersionPayload,
} from "../../../lib/app-version";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    getAppVersionPayload(process.env.SHOOTNOTE_SERVER_BUILD_ID, CLIENT_BUILD_ID, CLIENT_BUILT_AT),
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } },
  );
}
