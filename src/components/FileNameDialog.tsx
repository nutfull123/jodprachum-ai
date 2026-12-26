"use client";

import { useEffect, useRef, useState } from "react";
import { buildExportFileName, normalizeImportTitle, type ExportExtension } from "../lib/file-names";

type NameRequest = {
  title: string;
  defaultName: string;
  extension?: ExportExtension;
  importExtension?: string;
  description?: string;
  action: string;
};

// A native modal is keyboard accessible and traps focus, including on mobile Safari.
export function useFileNameDialog() {
  const [request, setRequest] = useState<NameRequest | null>(null);
  const [value, setValue] = useState("");
  const pending = useRef<((name: string | null) => void) | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const requestName = (next: NameRequest): Promise<string | null> => {
    if (pending.current) return Promise.resolve(null);
    return new Promise((resolve) => {
      pending.current = resolve;
      setValue(next.defaultName);
      setRequest(next);
    });
  };

  const finish = (name: string | null) => {
    const resolve = pending.current;
    pending.current = null;
    dialogRef.current?.close();
    setRequest(null);
    resolve?.(name);
  };

  useEffect(() => {
    if (request && dialogRef.current && !dialogRef.current.open) {
      dialogRef.current.showModal();
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [request]);

  useEffect(() => () => {
    pending.current?.(null);
    pending.current = null;
  }, []);

  const finalName = !request ? "" : request.extension
    ? buildExportFileName(value, request.extension)
    : normalizeImportTitle(value, request.importExtension);

  const nameDialog = request ? (
    <dialog
      ref={dialogRef}
      aria-label={request.title}
      onCancel={(event) => { event.preventDefault(); finish(null); }}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-paper p-0 text-ink shadow-2xl backdrop:bg-black/40"
    >
      <form
        className="space-y-4 p-5 sm:p-6"
        onSubmit={(event) => { event.preventDefault(); if (finalName) finish(finalName); }}
      >
        <div>
          <h2 className="text-lg font-bold">{request.title}</h2>
          {request.description && <p className="mt-1 text-xs text-muted">{request.description}</p>}
        </div>
        <label className="block text-sm font-medium">
          {request.extension ? "ชื่อไฟล์" : "ชื่อใหม่"}
          <input
            ref={inputRef}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            maxLength={160}
            placeholder={request.extension ? "ตั้งชื่อไฟล์" : "ตั้งชื่อเอกสาร"}
            className="mt-1.5 block w-full rounded-xl border border-line bg-white px-3 py-2.5 text-base text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </label>
        {request.extension && (
          <p className="break-all rounded-lg border border-line bg-white px-3 py-2 text-xs text-muted">
            ไฟล์ที่จะดาวน์โหลด: <strong className="text-ink">{finalName || "—"}</strong>
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => finish(null)} className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-medium">ยกเลิก</button>
          <button type="submit" disabled={!finalName} className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{request.action}</button>
        </div>
      </form>
    </dialog>
  ) : null;

  return { requestName, nameDialog };
}
