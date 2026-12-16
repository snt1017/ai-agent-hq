import React from "react";
import { Download, Paperclip, X } from "lucide-react";
import { taskFileCount, taskFileLimit, validFileName } from "@ai-hq/core";
import { t } from "./i18n";

export type SavedFile = {
  id: string;
  name: string;
  size: number;
  executionId: string | null;
};
export function readAttachment(
  file: File,
): Promise<{ name: string; data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("file_read_failed"));
    reader.onload = () =>
      resolve({ name: file.name, data: String(reader.result).split(",")[1] });
    reader.readAsDataURL(file);
  });
}
function size(bytes: number) {
  return bytes >= 1048576
    ? (bytes / 1048576).toFixed(1) + " MiB"
    : Math.ceil(bytes / 1024) + " KiB";
}
export function FilePicker({
  files,
  onChange,
  onError,
  disabled,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  onError: (error: string) => void;
  disabled: boolean;
}) {
  return (
    <section className="attachment-picker">
      <label className="outline file-picker-label">
        <Paperclip size={15} />
        {t("attachFiles")}
        <input
          type="file"
          multiple
          aria-label={t("attachFiles")}
          disabled={disabled}
          onChange={(event) => {
            const next = [...files, ...Array.from(event.target.files ?? [])];
            event.target.value = "";
            if (
              next.length > taskFileCount ||
              next.reduce((n, f) => n + f.size, 0) > taskFileLimit ||
              next.some((f) => !validFileName(f.name)) ||
              new Set(next.map((f) => f.name.normalize("NFC").toLowerCase()))
                .size !== next.length
            ) {
              onError(t("invalid_task_files"));
              return;
            }
            onError("");
            onChange(next);
          }}
        />
      </label>
      {files.map((f, i) => (
        <span className="draft-file" key={f.name}>
          {f.name} · {size(f.size)}
          <button
            type="button"
            disabled={disabled}
            aria-label={t("removeFile", { name: f.name })}
            onClick={() => onChange(files.filter((_, n) => n !== i))}
          >
            <X size={14} />
          </button>
        </span>
      ))}
    </section>
  );
}
export function FileLinks({ files }: { files: SavedFile[] }) {
  if (!files.length) return null;
  return (
    <ul className="chat-files">
      {files.map((f) => {
        const url = "/api/v1/files/" + encodeURIComponent(f.id);
        return (
          <li key={f.id}>
            {f.executionId && /\.(svg|png|jpe?g|webp)$/i.test(f.name) && (
              <img loading="lazy" src={url + "?preview=1"} alt={f.name} />
            )}
            <a
              href={url}
              download={f.name}
              aria-label={t("downloadFile", { name: f.name })}
            >
              <Download size={16} />
              <span>{f.name}</span>
              <small>{size(f.size)}</small>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
