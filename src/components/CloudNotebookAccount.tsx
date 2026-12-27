"use client";

import { useEffect, useState } from "react";
import { Cloud } from "lucide-react";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import type { ShootNotebook } from "../types/notebook";
import { copyNotebookFromBackup } from "../lib/notebook-backup";
import { createCloudPayload, getCloudLinkKey, parseCloudLink, restoreCloudPayload } from "../lib/cloud-notebook";
import { getMediaBlob } from "../lib/storage";
import type { BackupMedia } from "../lib/portable-notebook";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const table = "shootnote_account_notebooks";
let authClient: SupabaseClient | null = null;

interface Props {
  notebook?: ShootNotebook;
  onOpenNotebook: (notebook: ShootNotebook, media: BackupMedia[]) => Promise<void>;
}

type CloudEntry = { notebook_id: string; title: string | null };

export function CloudNotebookAccount(props: Props) {
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [panel, setPanel] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!url || !key) return;
    try {
      authClient ??= createClient(url, key, { auth: {
        flowType: "pkce",
        storageKey: "shootnote-account-auth",
      } });
      const next = authClient;
      const { data: { subscription } } = next.auth.onAuthStateChange((_event, current) => {
        setSession(current);
        setClient(next);
      });
      return () => subscription.unsubscribe();
    } catch {
      setError("การตั้งค่าบัญชีคลาวด์ไม่ถูกต้อง");
    }
  }, []);

  if (!url || !key) return null;

  async function changeSession() {
    if (!client || busy) return;
    setBusy(true);
    setError("");
    try {
      if (session) {
        const result = await client.auth.signOut({ scope: "local" });
        if (result.error) throw result.error;
      } else {
        const result = await client.auth.signInWithOAuth({
          provider: "github",
          options: { redirectTo: new URL("/", window.location.origin).href },
        });
        if (result.error) throw result.error;
      }
    } catch {
      setError(session ? "ออกจากระบบไม่สำเร็จ ลองใหม่อีกครั้ง" : "เข้าสู่ระบบ GitHub ไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="บัญชีและสมุดบนคลาวด์"
        aria-expanded={panel}
        onClick={() => setPanel(!panel)}
        className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-paper px-2 text-xs font-medium text-ink hover:bg-[#efede6]"
      >
        <Cloud className="h-4 w-4 text-accent" aria-hidden />
        <span className="hidden xl:inline">สมุดบนคลาวด์</span>
      </button>
      {panel && (
        <section aria-label="สมุดบนคลาวด์" className="fixed inset-x-3 top-16 z-50 max-h-[70dvh] overflow-auto rounded-xl border border-line bg-white p-4 text-sm text-ink shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80">
          {session?.user.email && <p className="mb-2 break-all font-semibold">{session.user.email}</p>}
          <button
            type="button"
            disabled={!client || busy}
            onClick={() => void changeSession()}
            className="rounded-lg border border-line bg-paper px-3 py-2 font-medium disabled:opacity-50"
          >
            {session ? "ออกจากระบบ" : "เข้าสู่ระบบด้วย GitHub"}
          </button>
          {error && <p role="alert" className="mt-2">{error}</p>}
          {session && <CloudLibrary key={session.user.id} session={session} {...props} />}
        </section>
      )}
    </div>
  );
}

function CloudLibrary({ session, notebook, onOpenNotebook }: Props & { session: Session }) {
  const [entries, setEntries] = useState<CloudEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const accountId = session.user.id;

  // Pin the token to this operation so an account switch cannot redirect a write.
  function accountClient() {
    return createClient(url!, key!, { accessToken: async () => session.access_token });
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try { await action(); }
    catch (err) { setMessage(err instanceof Error ? err.message : "เชื่อมต่อคลาวด์ไม่สำเร็จ ลองใหม่อีกครั้ง"); }
    finally { setBusy(false); }
  }

  async function refresh() {
    const result = await accountClient()
      .from(table).select("notebook_id,title:payload->>title").eq("user_id", accountId)
      .not("payload", "is", null).order("updated_at", { ascending: false }).limit(100);
    if (result.error) throw new Error("โหลดรายการสมุดไม่สำเร็จ");
    setEntries(result.data);
  }

  async function upload() {
    if (!notebook) return;
    const storageKey = getCloudLinkKey(accountId, notebook.id);
    const link = parseCloudLink(localStorage.getItem(storageKey));
    const notebookId = link?.notebookId ?? crypto.randomUUID();
    const payload = await createCloudPayload(notebook, notebookId, getMediaBlob);
    const client = accountClient();
    const query = link
      ? client.from(table).update({ payload }).eq("user_id", accountId).eq("notebook_id", notebookId)
          .eq("revision", link.revision).not("payload", "is", null)
      : client.from(table).insert({ notebook_id: notebookId, payload });
    // A filtered update can legitimately affect zero rows when another device saved first.
    const { data, error } = await query.select("revision");
    if (error || !data) throw new Error("บันทึกสมุดขึ้นคลาวด์ไม่สำเร็จ");
    if (link && data.length === 0) {
      throw new Error("มีฉบับใหม่กว่าบนคลาวด์ กรุณาเปิดฉบับล่าสุดจากรายการ สมุดในเครื่องยังอยู่");
    }
    if (data.length !== 1 || !Number.isSafeInteger(data[0].revision)) {
      throw new Error("ไม่ได้รับเลขฉบับสมุดจากคลาวด์");
    }
    localStorage.setItem(storageKey, JSON.stringify({ notebookId, revision: data[0].revision }));
    await refresh();
    setMessage("บันทึกสมุดขึ้นคลาวด์แล้ว");
  }

  async function download(entry: CloudEntry) {
    const { data, error } = await accountClient()
      .from(table).select("payload,revision").eq("user_id", accountId)
      .eq("notebook_id", entry.notebook_id).not("payload", "is", null).maybeSingle();
    if (error || !data || !Number.isSafeInteger(data.revision)) throw new Error("เปิดสมุดจากคลาวด์ไม่สำเร็จ");
    const restored = await restoreCloudPayload(data.payload, () => crypto.randomUUID());
    if (!restored) throw new Error("ไฟล์สมุดบนคลาวด์ไม่ถูกต้อง");
    const cloud = restored.notebook;
    const copy = copyNotebookFromBackup(cloud, {
      title: cloud.title || "สมุดจากคลาวด์", id: crypto.randomUUID(), folderId: null, now: Date.now(),
    });
    const storageKey = getCloudLinkKey(accountId, copy.id);
    localStorage.setItem(storageKey, JSON.stringify({ notebookId: entry.notebook_id, revision: data.revision }));
    try { await onOpenNotebook(copy, restored.media); }
    catch (err) { localStorage.removeItem(storageKey); throw err; }
    setMessage("เปิดเป็นสำเนาในเครื่องแล้ว");
  }

  const buttonStyle = "rounded-lg border border-line bg-paper px-3 py-2 text-left text-xs font-medium disabled:opacity-50";

  return (
    <div className="mt-3 space-y-2 border-t border-line pt-3">
      {notebook && <button className={buttonStyle} type="button" disabled={busy} onClick={() => void run(upload)}>บันทึกสมุดนี้ขึ้นคลาวด์</button>}
      <button className={buttonStyle} type="button" disabled={busy} onClick={() => void run(refresh)}>{entries ? "อัปเดตรายการ" : "ดูสมุดบนคลาวด์"}</button>
      {entries?.length === 0 && <p>ยังไม่มีสมุดบนคลาวด์</p>}
      {entries?.map(entry => (
        <button key={entry.notebook_id} className={`${buttonStyle} block w-full break-words`} type="button" disabled={busy} onClick={() => void run(() => download(entry))}>
          เปิดสำเนา · {entry.title || "สมุดจากคลาวด์"}
        </button>
      ))}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
