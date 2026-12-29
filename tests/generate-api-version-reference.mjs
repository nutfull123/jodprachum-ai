import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { getAppVersionPayload } from "../src/lib/app-version.ts";
import release from "../src/lib/app-release.json" with { type: "json" };
import pkg from "../package.json" with { type: "json" };

assert.equal(release.version, pkg.version);
assert.ok(release.highlights.length > 0 && release.highlights.every(x => typeof x === "string"));
const fields = ["SHOOTNOTE_SERVER_BUILD_ID", "NEXT_PUBLIC_APP_BUILD_ID", "NEXT_PUBLIC_APP_BUILT_AT"];
const cases = [
  ["default dev", {}],
  ["client build", { NEXT_PUBLIC_APP_BUILD_ID: "git-abc123", NEXT_PUBLIC_APP_BUILT_AT: "2026-12-30T00:00:00Z" }],
  ["explicit server override", { SHOOTNOTE_SERVER_BUILD_ID: "new-build", NEXT_PUBLIC_APP_BUILD_ID: "old-build" }],
  ["trim server", { SHOOTNOTE_SERVER_BUILD_ID: "  new-build\n", NEXT_PUBLIC_APP_BUILD_ID: "old-build" }],
  ["empty server", { SHOOTNOTE_SERVER_BUILD_ID: "", NEXT_PUBLIC_APP_BUILD_ID: "old-build" }],
  ["whitespace server", { SHOOTNOTE_SERVER_BUILD_ID: "\t \n", NEXT_PUBLIC_APP_BUILD_ID: "old-build" }],
  ["unicode BOM", { SHOOTNOTE_SERVER_BUILD_ID: "\ufeff\u3000", NEXT_PUBLIC_APP_BUILD_ID: "old-build" }],
  ["U+0085 significant", { SHOOTNOTE_SERVER_BUILD_ID: "\u0085", NEXT_PUBLIC_APP_BUILD_ID: "old-build" }],
  ["empty client", { NEXT_PUBLIC_APP_BUILD_ID: "", NEXT_PUBLIC_APP_BUILT_AT: "" }],
  ["client whitespace preserved", { NEXT_PUBLIC_APP_BUILD_ID: "  ", NEXT_PUBLIC_APP_BUILT_AT: "  " }],
  ["Thai ID", { SHOOTNOTE_SERVER_BUILD_ID: "  รุ่นใหม่  ", NEXT_PUBLIC_APP_BUILT_AT: "วันที่สร้าง" }],
  ["build time only", { NEXT_PUBLIC_APP_BUILT_AT: "2026-12-30" }],
];
const file = process.argv[2];
assert.ok(file);
writeFileSync(file, cases.map(([name, env]) => {
  const expected = getAppVersionPayload(...fields.map(key => env[key]));
  assert.equal(expected.version, release.version);
  assert.deepEqual(expected.highlights, release.highlights);
  return JSON.stringify({ name, env, expected });
}).join("\n") + "\n");
console.log(`Generated ${cases.length} TypeScript public version cases`);
