import { useEffect, useState, type FormEvent } from "react";
import { api, errorMessage } from "./api";
import { t } from "./i18n";

type Entry = { id: string; text: string };

export function Preferences({
  agentId,
  connectionId,
  latestTask,
}: {
  agentId: string;
  connectionId: string;
  latestTask?: string;
}) {
  const path =
    "agents/" +
    encodeURIComponent(agentId) +
    "/connections/" +
    encodeURIComponent(connectionId) +
    "/preferences";
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [revision, reload] = useState(0);
  useEffect(() => {
    if (!open) return;
    let current = true;
    api<Entry[]>(path)
      .then((list) => {
        if (current) setEntries(list);
      })
      .catch((e) => {
        if (current) setError(errorMessage(e));
      });
    return () => {
      current = false;
    };
  }, [path, open, latestTask, revision]);
  async function change(id?: string) {
    setSaving(true);
    setError("");
    try {
      if (id) await api(path + "/" + encodeURIComponent(id), "DELETE");
      else {
        await api(path, "POST", { text: value });
        setValue("");
      }
      reload((n) => n + 1);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    void change();
  }
  return (
    <details
      className="preferences"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>{t("savedPreferences")}</summary>
      {open && (
        <>
          <p>{t("memoryHint")}</p>
          <ul>
            {entries.map((entry) => (
              <li key={entry.id}>
                <span>{entry.text}</span>
                <button
                  className="outline"
                  type="button"
                  disabled={saving}
                  onClick={() => void change(entry.id)}
                  aria-label={t("forgetPreference", { text: entry.text })}
                >
                  {t("forget")}
                </button>
              </li>
            ))}
          </ul>
          <form onSubmit={submit}>
            <label>
              {t("newPreference")}
              <input
                value={value}
                maxLength={500}
                onChange={(e) => setValue(e.target.value)}
              />
            </label>
            <button className="outline" disabled={saving || !value.trim()}>
              {t("remember")}
            </button>
          </form>
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </details>
  );
}
