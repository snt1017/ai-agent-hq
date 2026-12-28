import { FilePicker, FileLinks, readAttachment } from "./files";
import { Integrations } from "./integrations";
import { Preferences } from "./preferences";
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Building2,
  X,
  Activity,
  ArrowUpRight,
  Blocks,
  CircleDot,
  Layers3,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Network,
  Plus,
  Radio,
  Send,
  Settings2,
  Users,
} from "lucide-react";
import {
  api,
  errorMessage,
  type Agent,
  type Connection,
  type Provider,
  type Task,
  type Tab,
} from "./api";
import { defaultAppearance, type Appearance } from "@ai-hq/core";
import { Customize, applyTheme } from "./customize";
import { Editor } from "./editor";
import { t } from "./i18n";
import "./style.css";
const Office = React.lazy(() =>
  import("./office/office").then((module) => ({ default: module.Office })),
);
function Mark({ settings }: { settings: Appearance }) {
  return (
    <div className="brand">
      <span className="mark">
        {settings.logo ? (
          <img src={settings.logo} alt="" />
        ) : (
          <Layers3 size={24} />
        )}
      </span>
      <div>
        <strong>{settings.brand}</strong>
        <small>{settings.subtitle}</small>
      </div>
    </div>
  );
}
function Avatar({ agent }: { agent: Agent }) {
  return (
    <span className={"avatar tone" + (agent.name.charCodeAt(0) % 4)}>
      {agent.name.slice(0, 2).toUpperCase()}
    </span>
  );
}
function Status({ state }: { state: string }) {
  return (
    <span className={"status " + state}>
      <i />
      {t(state)}
    </span>
  );
}
function App() {
  const [auth, setAuth] = useState<{
    authenticated: boolean;
    setup: boolean;
    appearance: Appearance;
  }>();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () =>
    api<{ authenticated: boolean; setup: boolean; appearance: Appearance }>(
      "session",
    )
      .then(setAuth)
      .catch((e) => setErr(errorMessage(e)));
  useEffect(() => {
    void load();
  }, []);
  const settings = auth?.appearance ?? defaultAppearance;
  useEffect(() => applyTheme(settings), [settings]);
  if (auth?.authenticated)
    return (
      <Workspace
        settings={settings}
        onAppearance={(appearance) => setAuth({ ...auth, appearance })}
        logout={() => void api("logout", "POST").then(load)}
      />
    );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api(
        "login",
        "POST",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      await load();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="access office-access">
      <div className="access-world">
        <h1>{settings.officeTitle}</h1>
        {auth && (
          <React.Suspense fallback={null}>
            <Office preview agents={[]} settings={settings} />
          </React.Suspense>
        )}
      </div>
      <section className="accesscard">
        <Mark settings={settings} />
        <div className="rule" />
        <h1>{t(auth?.setup ? "setup" : "access")}</h1>
        <p>{t(auth?.setup ? "setupHint" : "accessHint")}</p>
        {auth && (
          <form onSubmit={submit}>
            {auth.setup && (
              <label>
                {t("token")}
                <input name="setupToken" type="password" required />
              </label>
            )}
            <label>
              {t("password")}
              <input
                type="password"
                name="password"
                required
                minLength={auth.setup ? 12 : 1}
                autoComplete={auth.setup ? "new-password" : "current-password"}
              />
            </label>
            <button className="primary" disabled={busy}>
              {t(auth.setup ? "begin" : "signin")}
              <ArrowUpRight size={16} />
            </button>
          </form>
        )}
        {err && <p role="alert">{err}</p>}
      </section>
    </main>
  );
}
function Workspace({
  logout,
  settings,
  onAppearance,
}: {
  logout: () => void;
  settings: Appearance;
  onAppearance: (s: Appearance) => void;
}) {
  const [tab, setTab] = useState<Tab>("office"),
    [agents, setAgents] = useState<Agent[]>([]),
    [links, setLinks] = useState<Connection[]>([]),
    [providers, setProviders] = useState<Provider[]>([]),
    [tasks, setTasks] = useState<Task[]>([]),
    [selected, setSelected] = useState("atlas"),
    [modal, setModal] = useState<"agent" | "connection" | null>(null),
    [draft, setDraft] = useState<Agent | null>(null),
    [err, setErr] = useState(""),
    [online, setOnline] = useState(false),
    [log, setLog] = useState<Task[]>([]),
    [allowedPeer, setAllowedPeer] = useState({ agentId: "", peerId: "" }),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [customizing, setCustomizing] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const closeInspector = () => setInspecting(false);
  useEffect(() => {
    if (!inspecting) return;
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") setInspecting(false);
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [inspecting]);
  const submission = useRef<{
    agentId: string;
    peerId?: string;
    autoConsult: boolean;
    prompt: string;
    requestId: string;
    files: File[];
  } | null>(null);
  const epoch = useRef(0);
  const replayCursor = useRef<number | null>(null);
  const refresh = useCallback(async () => {
    const n = ++epoch.current;
    const [a, c, p, r, h] = await Promise.all([
      api<Agent[]>("agents"),
      api<Connection[]>("connections"),
      api<Provider[]>("providers"),
      api<Task[]>("tasks"),
      api<Task[]>("tasks?agentId=" + encodeURIComponent(selected)),
    ]);
    if (n !== epoch.current) return;
    setAgents(a);
    setLinks(c);
    setProviders(p);
    setTasks(r);
    setLog(h);
  }, [selected]);
  useEffect(() => {
    let stopped = false;
    let socket: WebSocket;
    let timer: ReturnType<typeof setTimeout>;
    let redraw: ReturnType<typeof setTimeout> | undefined;
    async function open() {
      try {
        if (replayCursor.current === null)
          replayCursor.current = (
            await api<{ id: number }>("events/cursor")
          ).id;
        if (stopped) return;
        await refresh();
        if (stopped) return;
        const url = new URL("/api/v1/live", location.href);
        url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
        url.searchParams.set("after", String(replayCursor.current));
        socket = new WebSocket(url);
        socket.onopen = () => setOnline(true);
        socket.onmessage = ({ data }) => {
          replayCursor.current = JSON.parse(data).id;
          if (!redraw)
            redraw = setTimeout(() => {
              redraw = undefined;
              void refresh().catch((e) => setErr(errorMessage(e)));
            }, 100);
        };
        socket.onclose = retry;
      } catch (e) {
        if (!stopped) {
          setErr(errorMessage(e));
          retry();
        }
      }
    }
    function retry() {
      if (!stopped) {
        setOnline(false);
        timer = setTimeout(() => void open(), 1500);
      }
    }
    void open();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(redraw);
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
    };
  }, [refresh]);
  const agent = agents.find((a) => a.id === selected);
  const active = log.find((r) => ["running", "queued"].includes(r.run.state));
  const peers = agents.filter(
    (a) =>
      a.id !== selected &&
      a.active &&
      a.connectionId &&
      !["running", "queued", "reserved"].includes(a.officeState),
  );
  const choice = allowedPeer.agentId === selected ? allowedPeer.peerId : "";
  const peerId = choice && choice !== "independent" ? choice : undefined;
  const autoConsult = choice === "";
  const nav = {
    office: Building2,
    desk: LayoutDashboard,
    agents: Users,
    connections: Network,
    activity: Activity,
  };
  function edit(a: Agent | null) {
    setErr("");
    setDraft(a);
    setModal("agent");
  }
  async function save(path: string, method: string, data?: unknown) {
    setErr("");
    await api(path, method, data);
    await refresh();
    setModal(null);
  }
  async function send(e: FormEvent) {
    e.preventDefault();
    if (!agent || (!message.trim() && !files.length) || busy) return;
    setBusy(true);
    setErr("");
    try {
      if (
        submission.current?.agentId !== agent.id ||
        submission.current.prompt !== message ||
        submission.current.files !== files ||
        submission.current.peerId !== peerId ||
        submission.current.autoConsult !== autoConsult
      ) {
        submission.current = {
          agentId: agent.id,
          prompt: message,
          files,
          peerId,
          autoConsult,
          requestId: Array.from(
            crypto.getRandomValues(new Uint8Array(16)),
            (n) => n.toString(16).padStart(2, "0"),
          ).join(""),
        };
      }
      await api("tasks", "POST", {
        ...submission.current,
        prompt: message.trim() || t("reviewFiles"),
        files: await Promise.all(files.map(readAttachment)),
      });
      submission.current = null;
      setMessage("");
      setFiles([]);
      setAllowedPeer({ agentId: "", peerId: "" });
      await refresh();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  function roster() {
    return (
      <div className="roster">
        {agents.map((a) => (
          <button
            key={a.id}
            className={"agentrow " + (a.id === selected ? "chosen" : "")}
            onClick={() => {
              setSelected(a.id);
              setTab("desk");
              setMessage("");
              setFiles([]);
            }}
          >
            <Avatar agent={a} />
            <span>
              <strong>{a.name}</strong>
              <small>{a.role}</small>
            </span>
            <ArrowUpRight size={15} />
          </button>
        ))}
      </div>
    );
  }
  const chatPanel = (
    <section className="panel chat">
      {agent ? (
        <>
          <div className="panelhead">
            <div>
              <small>{t("conversation")}</small>
              <h2>{agent.name}</h2>
            </div>
            <button className="outline" onClick={() => edit(agent)}>
              <Settings2 size={15} />
              {t("configure")}
            </button>
          </div>
          {agent.connectionId && (
            <Preferences
              key={agent.id + ":" + agent.connectionId}
              agentId={agent.id}
              connectionId={agent.connectionId}
              latestTask={log[0]?.id}
            />
          )}
          <div className="messages">
            {!log.length ? (
              <div className="empty">
                <MessageSquare />
                <h3>{t("noTurns")}</h3>
                <p>{t(agent.connectionId ? "noTurnsBody" : "unconfigured")}</p>
              </div>
            ) : (
              [...log].reverse().map((task) => (
                <article key={task.id}>
                  <small>{t("you")}</small>
                  <p>{task.prompt}</p>
                  <FileLinks files={task.files.filter((f) => !f.executionId)} />
                  <small>
                    {agent.name} · {t(task.run.state)}
                  </small>
                  {task.consultation?.question && (
                    <details className="consultation">
                      <summary>
                        {t("consulted", { name: task.consultation.peer.name })}
                      </summary>
                      <p>{task.consultation.question}</p>
                      <p>{task.consultation.reply ?? t(task.run.state)}</p>
                    </details>
                  )}
                  {task.pythonExecutions.map((execution) => (
                    <section
                      className="python-execution"
                      key={execution.id}
                      aria-label={t("pythonEvidence", {
                        name: execution.agentName,
                      })}
                    >
                      <strong>
                        {t("pythonEvidence", { name: execution.agentName })}
                      </strong>
                      <pre>
                        <code>{execution.source}</code>
                      </pre>
                      {execution.libraryReview && (
                        <section
                          className="library-review"
                          aria-label={t("libraryReview")}
                        >
                          <strong>{t("libraryReview")}</strong>
                          {execution.libraryReview.packages.map((w) => (
                            <details key={w.pin}>
                              <summary>{w.pin}</summary>
                              <small>{w.filename}</small>
                              <code>SHA-256 {w.sha256}</code>
                              {w.advisories?.length ? (
                                <p>
                                  {t("pythonAdvisories", {
                                    ids: w.advisories.join(", "),
                                  })}
                                </p>
                              ) : null}
                            </details>
                          ))}
                          <p>{t(execution.libraryReview.reason)}</p>
                          {execution.libraryReview.state !==
                            execution.libraryReview.reason && (
                            <p>{t(execution.libraryReview.state)}</p>
                          )}
                          {execution.libraryReview.state === "pending" && (
                            <div className="actions">
                              {(["approve", "deny"] as const).map((action) => (
                                <button
                                  className="outline"
                                  key={action}
                                  onClick={() => {
                                    void api(
                                      "python-executions/" +
                                        execution.id +
                                        "/review",
                                      "POST",
                                      { decision: action },
                                    )
                                      .then(refresh)
                                      .catch((e) => setErr(errorMessage(e)));
                                  }}
                                >
                                  {t(
                                    action === "approve"
                                      ? "approveLibraries"
                                      : "denyLibraries",
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </section>
                      )}
                      <FileLinks
                        files={task.files.filter(
                          (f) => f.executionId === execution.id,
                        )}
                      />
                      {execution.exitCode !== null ? (
                        <>
                          <small>
                            {t("pythonExit", { code: execution.exitCode })}
                          </small>
                          <pre aria-label="stdout">{execution.stdout}</pre>
                          {execution.stderr && (
                            <pre aria-label="stderr">{execution.stderr}</pre>
                          )}
                        </>
                      ) : (
                        <p>
                          {t(
                            execution.error ??
                              task.run.error ??
                              (task.run.state === "running"
                                ? "running"
                                : "pythonUnverified"),
                          )}
                        </p>
                      )}
                    </section>
                  ))}
                  {task.run.answer && <p>{task.run.answer}</p>}
                  {task.run.error ? (
                    <p>{t(task.run.error)}</p>
                  ) : (
                    !task.run.answer && <p>{t("noResult")}</p>
                  )}
                </article>
              ))
            )}
          </div>
          <form className="composer" onSubmit={send}>
            {agent.active && (
              <label>
                {t("allowedColleague")}
                <select
                  value={choice}
                  onChange={(e) =>
                    setAllowedPeer({
                      agentId: selected,
                      peerId: e.target.value,
                    })
                  }
                >
                  <option value="">{t("chooseByRole")}</option>
                  <option value="independent">{t("workAlone")}</option>
                  {peerId && !peers.some((p) => p.id === peerId) && (
                    <option disabled value={peerId}>
                      {t("agent_busy")}
                    </option>
                  )}
                  {peers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <FilePicker
              files={files}
              onChange={setFiles}
              onError={setErr}
              disabled={!agent.active || busy}
            />
            <textarea
              aria-label={t("message")}
              placeholder={t("placeholder")}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={!agent.active}
            />
            <div>
              <small>{agent.model || t("unset")}</small>
              {active ? (
                <button
                  type="button"
                  className="outline"
                  onClick={() =>
                    void save("tasks/" + active.id + "/cancel", "POST").catch(
                      (e) => setErr(errorMessage(e)),
                    )
                  }
                >
                  {t("cancelRun")}
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={
                    !agent.active || busy || (!message.trim() && !files.length)
                  }
                >
                  <Send size={14} />
                  {t("send")}
                </button>
              )}
            </div>
          </form>
        </>
      ) : (
        <div className="empty">{t("agentEmpty")}</div>
      )}
    </section>
  );
  return (
    <div className="shell">
      <header className="workspace-bar">
        <Mark settings={settings} />
        <nav aria-label={t("workspace")}>
          {(Object.keys(nav) as Tab[]).map((k) => {
            const Icon = nav[k];
            return (
              <button
                key={k}
                aria-current={tab === k ? "page" : undefined}
                onClick={() => {
                  setErr("");
                  setTab(k);
                  setInspecting(false);
                }}
              >
                <Icon size={18} />
                {k === "office" ? settings.officeTitle : t(k)}
              </button>
            );
          })}
        </nav>
        <div className="identity">
          <div className="badge">HQ</div>
          <span>
            {t("director")}
            <small>{t("workspaceName")}</small>
          </span>
          <button aria-label={t("signout")} onClick={logout}>
            <LogOut size={16} />
          </button>
        </div>
      </header>
      <main className={tab === "office" ? "content office-page" : "content"}>
        <section
          className={tab === "connections" ? "body connections-page" : "body"}
        >
          <div className="heading">
            <h1>{tab === "office" ? settings.officeTitle : t(tab)}</h1>
            <span className="workspace-live">
              <Radio size={13} />
              {t(online ? "live" : "reconnecting")}
            </span>
            {tab === "office" && (
              <button
                className="outline customize-trigger"
                onClick={() => setCustomizing(true)}
              >
                <Settings2 size={16} />
                {t("customizeOffice")}
              </button>
            )}
            {tab !== "activity" && (
              <button
                className="primary"
                onClick={() => {
                  if (tab === "connections") {
                    setErr("");
                    setModal("connection");
                  } else edit(null);
                }}
              >
                <Plus size={16} />
                {t(tab === "connections" ? "newConnection" : "newAgent")}
              </button>
            )}
          </div>
          {err && !modal && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          {tab === "office" && (
            <div className="office-stage">
              <React.Suspense
                fallback={<div className="office-map" aria-busy="true" />}
              >
                <Office
                  settings={settings}
                  agents={agents}
                  onSelect={(a) => {
                    if (selected !== a.id) {
                      setLog([]);
                      setMessage("");
                      setFiles([]);
                    }
                    setSelected(a.id);
                    setInspecting(true);
                  }}
                />
              </React.Suspense>
              {inspecting && agent && (
                <section
                  className="office-inspector"
                  aria-label={t("currentAgent")}
                >
                  <div className="inspector-cap">
                    <Status state={agent.officeState} />
                    <button
                      autoFocus
                      aria-label={t("close")}
                      onClick={closeInspector}
                    >
                      <X size={17} />
                    </button>
                  </div>
                  {chatPanel}
                </section>
              )}
            </div>
          )}
          {tab === "desk" && (
            <>
              <div className="metrics">
                {[
                  [Users, t("runnable"), agents.filter((a) => a.active).length],
                  [Blocks, t("connectionCount"), links.length],
                  [CircleDot, t("runs"), tasks.length],
                ].map(([I, title, count]) => {
                  const Icon = I as typeof Users;
                  return (
                    <div key={String(title)}>
                      <span>
                        <Icon size={17} />
                        {String(title)}
                      </span>
                      <strong>{String(count)}</strong>
                    </div>
                  );
                })}
              </div>
              <div className="deskgrid">
                <section className="panel">
                  <div className="panelhead">
                    <h2>{t("directory")}</h2>
                    <small>{agents.length}</small>
                  </div>
                  {roster()}
                </section>
                {chatPanel}
              </div>
            </>
          )}
          {tab === "agents" && (
            <div className="cards">
              {agents.map((a) => (
                <section className="panel card" key={a.id}>
                  <div className="flexline">
                    <Avatar agent={a} />
                    <Status state={a.active ? "available" : "paused"} />
                  </div>
                  <h2>{a.name}</h2>
                  <p>{a.role}</p>
                  <small>{a.model || t("unset")}</small>
                  <footer>
                    <button onClick={() => edit(a)}>{t("edit")}</button>
                    <button
                      onClick={() =>
                        edit({ ...a, id: "", name: a.name + " " + t("copy") })
                      }
                    >
                      {t("duplicate")}
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(t("archiveConfirm")))
                          void save("agents/" + a.id, "DELETE").catch((e) =>
                            setErr(errorMessage(e)),
                          );
                      }}
                    >
                      {t("archive")}
                    </button>
                  </footer>
                </section>
              ))}
            </div>
          )}
          {tab === "connections" && (
            <div className="cards">
              {!links.length && (
                <div className="panel empty">
                  <Network />
                  <h2>{t("noConnections")}</h2>
                  <p>{t("noConnectionsBody")}</p>
                </div>
              )}
              {links.map((c) => (
                <section className="panel connection-card" key={c.id}>
                  <span className="connection-icon">
                    <Network size={20} />
                  </span>
                  <div>
                    <h2>{c.name}</h2>
                    <p>{providers.find((p) => p.id === c.provider)?.name}</p>
                  </div>
                  <div className="connection-verification">
                    <Status
                      state={c.verifiedAt ? "verified" : "neverVerified"}
                    />
                    {c.verifiedModel && <small>{c.verifiedModel}</small>}
                  </div>
                </section>
              ))}
            </div>
          )}
          {tab === "connections" && <Integrations agents={agents} />}
          {tab === "activity" && (
            <section className="panel">
              <div className="panelhead">
                <h2>{t("runHistory")}</h2>
              </div>
              {tasks.length ? (
                tasks.map((r) => (
                  <article className="taskrow" key={r.id}>
                    <Status state={r.run.state} />
                    <div>
                      <strong>{r.prompt}</strong>
                      <small>
                        {r.run.model} · {new Date(r.createdAt).toLocaleString()}
                      </small>
                    </div>
                  </article>
                ))
              ) : (
                <div className="empty">{t("noRuns")}</div>
              )}
            </section>
          )}
        </section>
      </main>
      {customizing && (
        <Customize
          settings={settings}
          onSave={onAppearance}
          close={() => setCustomizing(false)}
        />
      )}
      {modal && (
        <Editor
          key={modal}
          mode={modal}
          agent={draft}
          links={links}
          providers={providers}
          close={() => setModal(null)}
          save={save}
          switchToConnections={() => {
            setTab("connections");
            setModal("connection");
          }}
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
