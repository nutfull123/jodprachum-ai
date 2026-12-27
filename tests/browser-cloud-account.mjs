import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(process.env.PLAYWRIGHT_REQUIRE_PATH);
const { chromium } = require("playwright");
const browser = await chromium.launch();
const origin = "http://127.0.0.1:3010";
const syncOrigin = "https://shootnote-account.test";
const firstOwner = "00000000-0000-0000-0000-000000000001";
const secondOwner = "00000000-0000-0000-0000-000000000002";
const starter = "สมุดจด ShootNote · เริ่มต้นใช้งาน";
const rowsByOwner = new Map();
const received = [];

function openPanel(page) {
  return page.getByRole("button", { name: "บัญชีและสมุดบนคลาวด์" }).click();
}

async function openDevice(accountId) {
  const page = await browser.newPage({ serviceWorkers: "block", viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(20_000);
  await page.route("https://**", route => route.abort());
  if (!accountId) return page;
  const user = {
    id: accountId, aud: "authenticated", role: "authenticated", email: accountId + "@example.test",
    created_at: "2026-01-01T00:00:00Z", app_metadata: { provider: "github" }, user_metadata: {},
  };
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = encode({ alg: "HS256", typ: "JWT" }) + "." + encode({ sub: accountId, exp: expires }) + ".test-token";
  await page.addInitScript(session => {
    localStorage.setItem("shootnote-account-auth", JSON.stringify(session));
  }, { access_token: token, token_type: "bearer", refresh_token: "test-only", user, expires_at: expires, expires_in: 3600 });

  await page.route(syncOrigin + "/**", route => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    const headers = {
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, POST, PATCH, OPTIONS",
      "access-control-allow-headers": "apikey, authorization, content-type, x-client-info, prefer, accept-profile, content-profile, x-supabase-api-version",
      "content-type": "application/json",
    };
    const send = (json, status = 200) => route.fulfill({ status, headers, body: JSON.stringify(json) });
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (url.pathname === "/auth/v1/user") return send(user);

    assert.equal(url.pathname, "/rest/v1/shootnote_account_notebooks");
    assert.equal(req.headers().authorization, "Bearer " + token);
    received.push({ method, accountId, url });
    const notes = rowsByOwner.get(accountId) ?? [];
    if (method === "POST") {
      const row = req.postDataJSON();
      assert.equal(row.payload.id, row.notebook_id);
      assert.equal(row.user_id, undefined);
      notes.push({ ...row, revision: 1 });
      rowsByOwner.set(accountId, notes);
      return send([{ revision: 1 }], 201);
    }

    assert.equal(url.searchParams.get("user_id"), "eq." + accountId);
    const notebookId = url.searchParams.get("notebook_id")?.slice(3);
    if (method === "PATCH") {
      const revision = Number(url.searchParams.get("revision")?.slice(3));
      const row = notes.find(note => note.notebook_id === notebookId && note.revision === revision);
      if (!row) return send([]);
      row.payload = req.postDataJSON().payload;
      return send([{ revision: ++row.revision }]);
    }
    assert.equal(method, "GET");
    if (notebookId) return send(notes.filter(row => row.notebook_id === notebookId));
    return send(notes.map(row => ({ notebook_id: row.notebook_id, title: row.payload.title })));
  });
  return page;
}

async function openStarter(page) {
  await page.goto(origin);
  await page.getByText(starter, { exact: true }).first().click();
  await page.locator("[data-editor-paper='true']").waitFor();
}

try {
  const guest = await openDevice();
  await guest.route(syncOrigin + "/**", route => route.fulfill({ status: 200, body: "Captured OAuth setup" }));
  await openStarter(guest);
  await openPanel(guest);
  const oauth = guest.waitForRequest(request => new URL(request.url()).pathname === "/auth/v1/authorize");
  await guest.getByRole("button", { name: "เข้าสู่ระบบด้วย GitHub" }).click();
  const outgoing = new URL((await oauth).url());
  assert.equal(outgoing.origin, syncOrigin);
  assert.equal(outgoing.searchParams.get("provider"), "github");
  assert.equal(outgoing.searchParams.get("code_challenge_method"), "s256");
  assert.ok(outgoing.searchParams.get("code_challenge"));
  assert.equal(outgoing.searchParams.get("redirect_to"), origin + "/");
  await guest.close();

  const first = await openDevice(firstOwner);
  await openStarter(first);
  await openPanel(first);
  await first.getByRole("button", { name: "บันทึกสมุดนี้ขึ้นคลาวด์" }).click();
  await first.getByText("บันทึกสมุดขึ้นคลาวด์แล้ว", { exact: true }).waitFor();
  assert.equal(rowsByOwner.get(firstOwner).length, 1);

  const second = await openDevice(firstOwner);
  await second.goto(origin);
  await openPanel(second);
  await second.getByRole("button", { name: "ดูสมุดบนคลาวด์" }).click();
  await second.getByRole("button", { name: "เปิดสำเนา · " + starter, exact: true }).click();
  await second.getByText("เปิดเป็นสำเนาในเครื่องแล้ว", { exact: true }).waitFor();
  await second.locator("[data-editor-paper='true']").waitFor();
  await second.getByRole("button", { name: "บันทึกสมุดนี้ขึ้นคลาวด์" }).click();
  await second.getByText("บันทึกสมุดขึ้นคลาวด์แล้ว", { exact: true }).waitFor();

  await first.getByRole("button", { name: "บันทึกสมุดนี้ขึ้นคลาวด์" }).click();
  await first.getByText(/มีฉบับใหม่กว่าบนคลาวด์/).waitFor();
  await first.locator("[data-editor-paper='true']").waitFor();
  assert.equal(rowsByOwner.get(firstOwner)[0].revision, 2);
  const updates = received.filter(req => req.method === "PATCH");
  assert.equal(updates.length, 2);
  assert.ok(updates.every(req => req.url.searchParams.get("revision") === "eq.1"));

  await first.goto(origin);
  const choosing = first.waitForEvent("filechooser");
  await first.getByTitle("นำเข้าไฟล์สำรอง .shootnote", { exact: true }).click();
  const attachmentNote = {
    format: "shootnote-v1",
    notebook: {
      id: "attached-original", title: "สมุดพร้อมไฟล์แนบ", kind: "notebook", paperTemplate: "blank", pageHeight: 1000,
      createdAt: 1, updatedAt: 1, metaUpdatedAt: 1, strokes: [],
      items: [{ id: "file", type: "file", x: 10, y: 20, width: 120, height: 64, zIndex: 0,
        title: "ไฟล์ไทย", fileName: "ไฟล์ไทย.txt", mimeType: "text/plain", mediaBlobId: "original", updatedAt: 1 }],
    },
    portableMedia: [{ id: "original", mimeType: "text/plain", fileName: "ไฟล์ไทย.txt", base64: "ACr/" }],
  };
  await (await choosing).setFiles({ name: "ไฟล์แนบ.shootnote.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(attachmentNote)) });
  await first.getByRole("dialog", { name: "ตั้งชื่อสมุดจากไฟล์สำรอง" }).getByRole("button", { name: "นำเข้า", exact: true }).click();
  await first.locator("[data-editor-paper='true']").waitFor();
  await openPanel(first);
  await first.getByRole("button", { name: "บันทึกสมุดนี้ขึ้นคลาวด์" }).click();
  await first.getByText("บันทึกสมุดขึ้นคลาวด์แล้ว", { exact: true }).waitFor();
  const uploaded = rowsByOwner.get(firstOwner).find(row => row.payload.title === attachmentNote.notebook.title);
  const firstAttachment = uploaded.payload.notebook.portableMedia[0];
  assert.equal(firstAttachment.base64, "ACr/");
  assert.notEqual(firstAttachment.id, "original");
  await second.goto(origin);
  await openPanel(second);
  await second.getByRole("button", { name: "ดูสมุดบนคลาวด์" }).click();
  await second.getByRole("button", { name: "เปิดสำเนา · " + attachmentNote.notebook.title, exact: true }).click();
  await second.getByText("เปิดเป็นสำเนาในเครื่องแล้ว", { exact: true }).waitFor();
  await second.getByRole("button", { name: "บันทึกสมุดนี้ขึ้นคลาวด์" }).click();
  await second.getByText("บันทึกสมุดขึ้นคลาวด์แล้ว", { exact: true }).waitFor();
  const secondAttachment = uploaded.payload.notebook.portableMedia[0];
  assert.equal(secondAttachment.base64, firstAttachment.base64);
  assert.equal(secondAttachment.sha256, firstAttachment.sha256);
  assert.notEqual(secondAttachment.id, firstAttachment.id);
  assert.equal(uploaded.revision, 2);
  console.log("Cloud attachment round trip passed: exact bytes across two browser contexts");

  const other = await openDevice(secondOwner);
  await other.goto(origin);
  await openPanel(other);
  await other.getByRole("button", { name: "ดูสมุดบนคลาวด์" }).click();
  await other.getByText("ยังไม่มีสมุดบนคลาวด์", { exact: true }).waitFor();
  assert.ok(received.some(req => req.accountId === secondOwner && req.method === "GET"));
  console.log("Browser account flows passed: guest editor, GitHub PKCE initiation, sharing across devices, revision conflict and distinct account");
} finally {
  await browser.close();
}
