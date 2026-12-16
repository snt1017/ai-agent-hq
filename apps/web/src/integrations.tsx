import React, { useEffect, useState } from "react";
import type { Field } from "@ai-hq/core";
import { api, errorMessage, type Agent } from "./api";
import { t } from "./i18n";

type Settings = {
  catalog: { id: string; capability: string; fields: Field[] }[];
  integrations: { id: string; name: string; kind: string }[];
  grants: {
    id: string;
    agentId: string;
    integrationId: string;
    intervalMinutes: number;
    directorLibraries: boolean;
    objective: string;
    publicReply: boolean;
    slackGrantId: string | null;
  }[];
};
export function Integrations({ agents }: { agents: Agent[] }) {
  const [data, setData] = useState<Settings>(),
    [mode, setMode] = useState(""),
    [kind, setKind] = useState("http-report"),
    [source, setSource] = useState(""),
    [agent, setAgent] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [paths, setPaths] = useState([{ name: "", path: "" }]);
  const load = () => api<Settings>("integrations").then(setData);
  useEffect(() => {
    void load().catch((e) => setError(errorMessage(e)));
  }, []);
  const sourceKind = (id: string) =>
    data?.integrations.find((s) => s.id === id)?.kind;
  const capability = (id: string) =>
    data?.catalog.find((c) => c.id === sourceKind(id))?.capability;
  const label = (id: string) =>
    data?.integrations.find((s) => s.id === id)?.name;
  const adapter = data?.catalog.find((c) => c.id === kind);
  async function change(
    path: string,
    method: string,
    body?: unknown,
    message = "saved",
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(path, method, body);
      setMode("");
      setPaths([{ name: "", path: "" }]);
      await load();
      setNotice(t(message));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel integrations">
      <div className="panelhead">
        <h2>{t("toolIntegrations")}</h2>
        <button
          className="outline"
          onClick={() => {
            setMode(mode === "create" ? "" : "create");
            setError("");
          }}
        >
          {t("addIntegration")}
        </button>
      </div>
      {mode === "create" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const config = Object.fromEntries(
              (adapter?.fields ?? []).map((f) => [
                f.key,
                f.key === "endpoints"
                  ? paths.map((row) => row.name + " " + row.path).join("\n")
                  : fd.get(f.key),
              ]),
            );
            void change("integrations", "POST", {
              name: fd.get("name"),
              kind,
              config,
            });
          }}
        >
          <label>
            {t("name")}
            <input name="name" required maxLength={100} />
          </label>
          <label>
            {t("integrationType")}
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {data?.catalog.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.id)}
                </option>
              ))}
            </select>
          </label>
          {adapter?.fields.map((field) =>
            field.key === "endpoints" ? (
              <fieldset key={field.key}>
                <legend>{t("getEndpoints")}</legend>
                {paths.map((row, i) => (
                  <div className="endpoint-row" key={i}>
                    <label>
                      {t("endpointName")}
                      <input
                        required
                        value={row.name}
                        placeholder="orders"
                        maxLength={40}
                        onChange={(e) =>
                          setPaths(
                            paths.map((r, j) =>
                              i === j ? { ...r, name: e.target.value } : r,
                            ),
                          )
                        }
                      />
                    </label>
                    <label>
                      {t("endpointPath")}
                      <input
                        required
                        value={row.path}
                        placeholder="/v1/orders"
                        onChange={(e) =>
                          setPaths(
                            paths.map((r, j) =>
                              i === j ? { ...r, path: e.target.value } : r,
                            ),
                          )
                        }
                      />
                    </label>
                    {paths.length > 1 && (
                      <button
                        className="outline"
                        type="button"
                        onClick={() =>
                          setPaths(paths.filter((_, j) => j !== i))
                        }
                      >
                        {t("removeEndpoint")}
                      </button>
                    )}
                  </div>
                ))}
                {paths.length < 8 && (
                  <button
                    className="outline"
                    type="button"
                    onClick={() => setPaths([...paths, { name: "", path: "" }])}
                  >
                    {t("addEndpoint")}
                  </button>
                )}
              </fieldset>
            ) : (
              <label key={kind + field.key}>
                {t(field.label)}
                <input
                  name={field.key}
                  type={field.type}
                  required={field.required}
                  autoComplete="off"
                />
              </label>
            ),
          )}
          <button className="primary" disabled={busy || !adapter}>
            {t("saveIntegration")}
          </button>
        </form>
      )}
      {data?.integrations.map((s) => (
        <div className="integration-source" key={s.id}>
          <div className="integration-details">
            <strong>{s.name}</strong>
            <small>{t(s.kind)}</small>
          </div>
          <div className="integration-actions">
            <button
              className="outline"
              disabled={busy}
              onClick={() => {
                setSource(s.id);
                setAgent("");
                setMode("grant");
                setError("");
              }}
            >
              {t("grantAccess")}
            </button>
            <button
              className="outline destructive"
              disabled={busy}
              onClick={() => {
                if (window.confirm(t("removeIntegrationConfirm")))
                  void change("integrations/" + s.id, "DELETE");
              }}
            >
              {t("removeIntegration")}
            </button>
          </div>
        </div>
      ))}
      {mode === "grant" && (
        <form
          key={source}
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            void change("integration-grants", "POST", {
              integrationId: source,
              agentId: agent,
              objective: fd.get("objective"),
              intervalMinutes: Number(fd.get("minutes") || 0),
              publicReply: fd.has("reply"),
              directorLibraries: fd.has("directorLibraries"),
              slackGrantId: fd.get("slack") || undefined,
            });
          }}
        >
          <h3>{t("accessTo", { name: label(source) ?? "" })}</h3>
          <label>
            {t("assignedAgent")}
            <select
              value={agent}
              required
              onChange={(e) => setAgent(e.target.value)}
            >
              <option value="">{t("chooseAgent")}</option>
              {agents
                .filter(
                  (a) =>
                    !data?.grants.some(
                      (g) => g.agentId === a.id && g.integrationId === source,
                    ),
                )
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </label>
          {["report", "triage"].includes(capability(source) ?? "") && (
            <>
              <label>
                {t("automationObjective")}
                <textarea name="objective" required maxLength={1500} />
              </label>
              <label>
                {t("intervalMinutes")}
                <input
                  name="minutes"
                  type="number"
                  defaultValue={0}
                  min={0}
                  max={43200}
                  required
                />
              </label>
            </>
          )}
          {capability(source) === "python" && (
            <label className="check">
              <input type="checkbox" name="directorLibraries" />
              {t("directorLibraries")}
            </label>
          )}
          {capability(source) === "triage" && (
            <>
              <label>
                <input type="checkbox" name="reply" />
                {t("allowPublicReply")}
              </label>
              <label>
                {t("slackDestination")}
                <select key={agent} name="slack">
                  <option value="">{t("noDelivery")}</option>
                  {data?.grants
                    .filter(
                      (g) =>
                        g.agentId === agent &&
                        capability(g.integrationId) === "notify",
                    )
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {label(g.integrationId)}
                      </option>
                    ))}
                </select>
              </label>
            </>
          )}
          <button className="primary" disabled={busy}>
            {t("grantAccess")}
          </button>
        </form>
      )}
      {!!data?.grants.length && <h3>{t("agentAccess")}</h3>}
      {data?.grants.map((g) => (
        <div className="integration-source" key={g.id}>
          <div className="integration-details">
            <strong>
              {agents.find((a) => a.id === g.agentId)?.name ?? g.agentId} ·{" "}
              {label(g.integrationId)}
            </strong>
            <small>
              {capability(g.integrationId) === "python"
                ? t(
                    g.directorLibraries
                      ? "directorLibraries"
                      : "atlasLibraryPolicy",
                  )
                : ""}
              {g.objective}{" "}
              {g.intervalMinutes
                ? t("everyMinutes", { minutes: g.intervalMinutes })
                : ""}{" "}
              {g.publicReply ? t("publicReplyEnabled") : ""}{" "}
              {g.slackGrantId ? t("slackEnabled") : ""}
            </small>
          </div>
          <div className="integration-actions">
            {["report", "triage"].includes(
              capability(g.integrationId) ?? "",
            ) && (
              <button
                className="outline"
                disabled={busy}
                onClick={() =>
                  void change(
                    "integration-grants/" + g.id + "/run",
                    "POST",
                    { requestId: crypto.randomUUID() },
                    "integrationQueued",
                  )
                }
              >
                {t("runNow")}
              </button>
            )}
            <button
              className="outline destructive"
              disabled={busy}
              onClick={() =>
                void change("integration-grants/" + g.id, "DELETE")
              }
            >
              {t("revokeAccess")}
            </button>
          </div>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
