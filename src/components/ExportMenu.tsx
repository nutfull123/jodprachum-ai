"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  FileSpreadsheet,
  FileText,
  Printer,
} from "lucide-react";
import type { SavedMeeting } from "../types/meeting";
import {
  downloadTextFile,
  formatAsMarkdown,
  formatForLineChat,
  formatTasksAsCsv,
} from "../lib/export-utils";
import { useFileNameDialog } from "./FileNameDialog";

interface ExportMenuProps {
  meeting: SavedMeeting;
}

export function ExportMenu({ meeting }: ExportMenuProps) {
  const [copiedType, setCopiedType] = useState<"line" | "md" | null>(null);

  const handleCopy = async (type: "line" | "md") => {
    const content =
      type === "line" ? formatForLineChat(meeting) : formatAsMarkdown(meeting);
    try {
      await navigator.clipboard.writeText(content);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2200);
    } catch {
      // Fallback textarea copy
      const el = document.createElement("textarea");
      el.value = content;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2200);
    }
  };

  const { requestName, nameDialog } = useFileNameDialog();

  const exportMeeting = async (extension: ".csv" | ".md") => {
    const fileName = await requestName({
      title: extension === ".csv" ? "ตั้งชื่อไฟล์ CSV" : "ตั้งชื่อไฟล์ Markdown",
      defaultName: meeting.analysis.meetingTitle + (extension === ".csv" ? "-tasks" : ""),
      extension,
      action: "ดาวน์โหลด",
    });
    if (!fileName) return;
    downloadTextFile(
      extension === ".csv" ? formatTasksAsCsv(meeting) : formatAsMarkdown(meeting),
      fileName,
      extension === ".csv" ? "text/csv;charset=utf-8;" : "text/markdown;charset=utf-8;"
    );
  };

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      {nameDialog}
      <button
        type="button"
        onClick={() => handleCopy("line")}
        className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-dark transition-colors shadow-sm"
      >
        {copiedType === "line" ? (
          <>
            <Check className="h-3.5 w-3.5" />
            <span>คัดลอกแล้ว!</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            <span>คัดลอกสรุปส่ง LINE</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => exportMeeting(".csv")}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper transition-colors"
      >
        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
        <span>ส่งออก CSV งาน</span>
      </button>

      <button
        type="button"
        onClick={() => exportMeeting(".md")}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper transition-colors"
      >
        <FileText className="h-3.5 w-3.5 text-indigo-600" />
        <span>ดาวน์โหลด .md</span>
      </button>

      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper transition-colors"
      >
        <Printer className="h-3.5 w-3.5 text-muted" />
        <span>พิมพ์ / PDF</span>
      </button>
    </div>
  );
}
