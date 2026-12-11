import React, { useState, type FormEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Layers3, X, Minus, Plus } from "lucide-react";
import { defaultAppearance, maxDesks, type Appearance } from "@ai-hq/core";
import { api, errorMessage } from "./api";
import { t } from "./i18n";

async function readLogo(file: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 8 * 1024 * 1024
  )
    throw new Error("invalid_logo");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 88 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    bitmap.close();
  }
}

export function Customize({
  settings,
  onSave,
  close,
}: {
  settings: Appearance;
  onSave: (s: Appearance) => void;
  close: () => void;
}) {
  const [draft, setDraft] = useState(settings),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [reading, setReading] = useState(false);
  function change<K extends keyof Appearance>(key: K, value: Appearance[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      onSave(await api<Appearance>("appearance", "PUT", draft));
      close();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className="dialog customize-dialog"
          aria-describedby={undefined}
        >
          <div className="panelhead">
            <Dialog.Title asChild>
              <h2>{t("customizeOffice")}</h2>
            </Dialog.Title>
            <Dialog.Close aria-label={t("close")} disabled={busy}>
              <X size={18} />
            </Dialog.Close>
          </div>
          <form onSubmit={save}>
            <div
              className="brand-sample"
              style={{
                background: draft.background,
                borderColor: draft.accent,
              }}
            >
              <span className="sample-symbol" style={{ color: draft.accent }}>
                {draft.logo ? <img src={draft.logo} alt="" /> : <Layers3 />}
              </span>
              <div>
                <strong>{draft.brand}</strong>
                <small>{draft.subtitle}</small>
              </div>
            </div>
            <div className="appearance-grid">
              {(["brand", "subtitle", "officeTitle", "sign"] as const).map(
                (field, i) => (
                  <label key={field}>
                    {t("label_" + field)}
                    <input
                      required
                      value={draft[field]}
                      maxLength={[60, 64, 60, 28][i]}
                      onChange={(e) => change(field, e.target.value)}
                    />
                  </label>
                ),
              )}
            </div>
            <label>
              {t("logoFile")}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={reading || busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setReading(true);
                  setError("");
                  try {
                    change("logo", await readLogo(file));
                  } catch {
                    setError(t("invalid_logo"));
                  } finally {
                    setReading(false);
                  }
                }}
              />
            </label>
            {draft.logo && (
              <button
                type="button"
                className="outline"
                onClick={() => change("logo", "")}
              >
                {t("removeLogo")}
              </button>
            )}
            <div className="palette-fields">
              {(["accent", "background", "wall"] as const).map((field) => (
                <label key={field}>
                  {t("label_" + field)}
                  <input
                    type="color"
                    value={draft[field]}
                    onChange={(e) => change(field, e.target.value)}
                  />
                </label>
              ))}
            </div>
            <div className="desk-setting">
              <label htmlFor="desk-capacity">{t("deskCapacity")}</label>
              <div className="desk-stepper">
                <button
                  type="button"
                  aria-label={t("removeDesk")}
                  disabled={draft.desks <= 1}
                  onClick={() => change("desks", draft.desks - 1)}
                >
                  <Minus size={16} />
                </button>
                <select
                  id="desk-capacity"
                  value={draft.desks}
                  onChange={(e) => change("desks", Number(e.target.value))}
                >
                  {Array.from({ length: maxDesks }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label={t("addDesk")}
                  disabled={draft.desks >= maxDesks}
                  onClick={() => change("desks", draft.desks + 1)}
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <div className="actions">
              <button
                type="button"
                disabled={reading || busy}
                className="outline"
                onClick={() => {
                  setDraft({ ...defaultAppearance });
                  setError("");
                }}
              >
                {t("restoreDefault")}
              </button>
              <button className="primary" disabled={busy || reading}>
                {t("save")}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function applyTheme(settings: Appearance) {
  const root = document.documentElement;
  for (const field of ["accent", "background", "wall"] as const)
    root.style.setProperty("--hq-" + field, settings[field]);
  function ink(color: string) {
    const rgb = color
      .slice(1)
      .match(/../g)!
      .map((v) => parseInt(v, 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] > 0.179
      ? "#101710"
      : "#fff";
  }
  root.style.setProperty("--hq-page-ink", ink(settings.background));
  root.style.setProperty("--hq-contrast", ink(settings.accent));
  root.dataset.customPalette = String(
    settings.accent !== defaultAppearance.accent ||
      settings.background !== defaultAppearance.background,
  );
  document.title =
    settings.brand === defaultAppearance.brand &&
    settings.officeTitle === defaultAppearance.officeTitle
      ? "AI Headquarters"
      : settings.officeTitle + " · " + settings.brand;
}
