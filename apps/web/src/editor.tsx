import React, { useEffect, useState, type FormEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, X } from "lucide-react";
import {
  type Provider,
  type Agent,
  type Connection,
  api,
  errorMessage,
} from "./api";
import { t } from "./i18n";
export function Editor({
  mode,
  agent,
  links,
  providers,
  close,
  save,
  switchToConnections,
}: {
  mode: "agent" | "connection";
  agent: Agent | null;
  links: Connection[];
  providers: Provider[];
  close: () => void;
  save: (p: string, m: string, d: unknown) => Promise<void>;
  switchToConnections: () => void;
}) {
  const [pid, setPid] = useState(providers[0]?.id ?? ""),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  const [connectionId, setConnectionId] = useState(agent?.connectionId ?? "");
  const [models, setModels] = useState<string[]>([]);
  const discovery = providers.find(
    (p) => p.id === links.find((c) => c.id === connectionId)?.provider,
  )?.modelDiscovery;
  useEffect(() => {
    let current = true;
    setModels([]);
    if (mode === "agent" && connectionId && discovery)
      api<string[]>("connections/" + connectionId + "/models")
        .then((rows) => {
          if (current) setModels(rows);
        })
        .catch((e) => {
          if (current) setErr(errorMessage(e));
        });
    return () => {
      current = false;
    };
  }, [connectionId, discovery, mode]);
  const provider = providers.find((p) => p.id === pid);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const d = Object.fromEntries(fd);
    setBusy(true);
    try {
      if (mode === "connection") {
        const config = Object.fromEntries(
          (provider?.fields ?? []).map((f) => [f.key, fd.get("cfg." + f.key)]),
        );
        await save("connections", "POST", {
          name: d.name,
          provider: pid,
          config,
        });
      } else
        await save(
          agent?.id ? "agents/" + agent.id : "agents",
          agent?.id ? "PUT" : "POST",
          { ...d, active: fd.has("active") },
        );
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="dialog" aria-describedby={undefined}>
          <div className="panelhead">
            <Dialog.Title asChild>
              <h2>
                {t(
                  mode === "connection"
                    ? "newConnection"
                    : agent?.id
                      ? "edit"
                      : "newAgent",
                )}
              </h2>
            </Dialog.Title>
            <button aria-label={t("close")} onClick={close}>
              <X size={18} />
            </button>
          </div>
          <form onSubmit={submit}>
            <label>
              {t("name")}
              <input
                autoFocus
                name="name"
                required
                defaultValue={mode === "agent" ? agent?.name : ""}
              />
            </label>
            {mode === "connection" ? (
              <>
                <label>
                  {t("provider")}
                  <select
                    aria-label={t("provider")}
                    value={pid}
                    onChange={(e) => setPid(e.target.value)}
                  >
                    {providers.map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                {provider?.fields.map((f) => (
                  <label key={pid + f.key}>
                    {t(f.label)}
                    <input
                      name={"cfg." + f.key}
                      type={f.type}
                      required={f.required}
                      placeholder={f.hint}
                    />
                    {f.hint && <small>{t(f.hint)}</small>}
                  </label>
                ))}
              </>
            ) : (
              <>
                <label>
                  {t("role")}
                  <input name="role" required defaultValue={agent?.role} />
                </label>
                <label>
                  {t("instructions")}
                  <textarea
                    required
                    name="instructions"
                    defaultValue={agent?.instructions}
                  />
                </label>
                <label>
                  {t("connection")}
                  <select
                    aria-label={t("connection")}
                    name="connectionId"
                    required
                    value={connectionId}
                    onChange={(e) => {
                      setErr("");
                      setConnectionId(e.target.value);
                    }}
                  >
                    <option value="" disabled>
                      {t("select")}
                    </option>
                    {links.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                {!links.length && (
                  <button type="button" onClick={switchToConnections}>
                    {t("newConnection")}
                  </button>
                )}
                <label>
                  {t("model")}
                  <input
                    required
                    name="model"
                    list="connection-models"
                    defaultValue={agent?.model}
                  />
                  <datalist id="connection-models">
                    {models.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </label>
                <label className="check">
                  <input
                    name="active"
                    type="checkbox"
                    defaultChecked={agent?.connectionId ? agent.active : true}
                  />
                  {t("active")}
                </label>
              </>
            )}
            {err && (
              <p className="error" role="alert">
                {err}
              </p>
            )}
            <div className="actions">
              <button type="button" className="outline" onClick={close}>
                {t("cancel")}
              </button>
              <button
                className="primary"
                disabled={busy || (mode === "agent" && !links.length)}
              >
                <Check size={15} />
                {t("save")}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
