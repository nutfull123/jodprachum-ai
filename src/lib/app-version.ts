import release from "./app-release.json" with { type: "json" };

export const APP_RELEASE_VERSION = release.version;
export const APP_UPDATE_HIGHLIGHTS: string[] = release.highlights;

export const CLIENT_BUILD_ID =
  process.env.NEXT_PUBLIC_APP_BUILD_ID || "dev";

export const CLIENT_BUILT_AT =
  process.env.NEXT_PUBLIC_APP_BUILT_AT || "";

export interface AppVersionPayload {
  buildId: string;
  version: string;
  builtAt: string;
  highlights: string[];
}

// Keep the HTTP payload contract in one place for the live Rust parity oracle.
export function getAppVersionPayload(
  serverBuildId: string | undefined,
  clientBuildId: string | undefined,
  clientBuiltAt: string | undefined,
): AppVersionPayload {
  return {
    buildId: serverBuildId?.trim() || clientBuildId || "dev",
    version: APP_RELEASE_VERSION,
    builtAt: clientBuiltAt || "",
    highlights: APP_UPDATE_HIGHLIGHTS,
  };
}

export const UPDATE_SNOOZE_MS = 10 * 60 * 1000;

export function shouldPromptAppUpdate(opts: {
  clientBuildId: string;
  serverBuildId: string;
  snoozedBuildId?: string | null;
  snoozedUntil?: number;
  now?: number;
}): boolean {
  const { clientBuildId, serverBuildId, snoozedBuildId, snoozedUntil } = opts;
  if (
    !clientBuildId ||
    !serverBuildId ||
    clientBuildId === "dev" ||
    serverBuildId === "dev"
  ) {
    return false;
  }
  if (clientBuildId === serverBuildId) {
    return false;
  }
  const now = opts.now ?? Date.now();
  if (
    snoozedBuildId === serverBuildId &&
    typeof snoozedUntil === "number" &&
    now < snoozedUntil
  ) {
    return false;
  }
  return true;
}
