import React, { useEffect, useRef, useState } from "react";
import {
  Gamepad2,
  MessageCircleMore,
  ChevronLeft,
  ChevronRight,
  Focus,
  Minus,
  MousePointer2,
  Plus,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import { defaultAppearance, type Appearance } from "@ai-hq/core";
import { floorPlan } from "./layout";
import { t } from "../i18n";
import type { Agent } from "../api";
import { mountOffice } from "./scene";
import "./office.css";

export function Office({
  agents,
  onSelect,
  settings,
  preview = false,
}: {
  agents: Agent[];
  onSelect?: (agent: Agent) => void;
  settings: Appearance;
  preview?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null),
    view = useRef<ReturnType<typeof mountOffice> | null>(null),
    labels = useRef(new Map<string, HTMLButtonElement>());
  const [unavailable, setUnavailable] = useState(false),
    [floor, setFloor] = useState(0);
  const total = Math.max(1, Math.ceil(agents.length / settings.desks)),
    current = Math.min(floor, total - 1),
    team = agents.slice(
      current * settings.desks,
      (current + 1) * settings.desks,
    );
  const [clock, tick] = useState(0);
  const now = Date.now();
  const chats = new Map(
    agents
      .filter(
        (a) =>
          a.conversation &&
          (a.conversation.until === null || a.conversation.until > now),
      )
      .map((a) => [a.id, a.conversation!]),
  );
  const nextExpiry = Math.min(
    ...Array.from(chats.values(), (c) => c.until ?? Infinity),
  );
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const timer = setTimeout(
      () => tick(clock + 1),
      Math.max(0, nextExpiry - Date.now()) + 1,
    );
    return () => clearTimeout(timer);
  }, [nextExpiry, clock]);
  function peerName(id: string) {
    return agents.find((a) => a.id === chats.get(id)?.peerId)?.name;
  }
  function activity(a: Agent) {
    const name = peerName(a.id);
    return name
      ? t(chats.get(a.id)?.until === null ? "talkingWith" : "spokeWith", {
          name,
        })
      : t(a.officeState);
  }
  function description(a: Agent) {
    return a.name + " · " + activity(a);
  }
  const pick = useRef<(id: string) => void>(() => {});
  pick.current = (id) => {
    const agent = agents.find((candidate) => candidate.id === id);
    if (agent) onSelect?.(agent);
  };
  useEffect(() => {
    if (!host.current) return;
    try {
      setUnavailable(false);
      view.current = mountOffice(
        host.current,
        settings,
        (id) => pick.current(id),
        (id) => labels.current.get(id),
      );
    } catch {
      setUnavailable(true);
    }
    return () => {
      view.current?.dispose();
      view.current = null;
    };
  }, [settings]);
  useEffect(() => {
    view.current?.setResidents(
      team.map((agent) => ({
        id: agent.id,
        state: agent.officeState,
        partner: chats.get(agent.id)?.peerId ?? null,
        visiting: chats.get(agent.id)?.visiting ?? false,
      })),
    );
  }, [team]);
  return (
    <>
      <section
        className={
          "office-map" +
          (preview ? " office-preview" : "") +
          (unavailable ? " office-fallback" : "")
        }
        aria-label={settings.officeTitle}
      >
        <div className="office-world" ref={host} aria-hidden="true" />
        {unavailable &&
          (settings.desks === 4 &&
          settings.wall === defaultAppearance.wall &&
          settings.sign === defaultAppearance.sign &&
          !settings.logo ? (
            <img
              className="office-poster"
              src="/office-overview.webp"
              alt={t("officeOverview")}
            />
          ) : (
            <div
              className="office-plan"
              aria-label={t("officeOverview")}
              style={{
                gridTemplateColumns:
                  "repeat(" + floorPlan(settings.desks).columns + ",1fr)",
                borderTopColor: settings.wall,
              }}
            >
              <strong>{settings.sign}</strong>
              {Array.from({ length: settings.desks }, (_, i) => (
                <span className="plan-desk" key={i}>
                  {i + 1}
                </span>
              ))}
            </div>
          ))}
        {!preview && (
          <div className="office-floor">
            <span className="floor-dot" />
            {t("officeFloor", { floor: String(current + 1).padStart(2, "0") })}
            <span className="capacity-note">
              · {t("deskCount", { count: settings.desks })}
            </span>
            {total > 1 && (
              <>
                <button
                  aria-label={t("previousFloor")}
                  disabled={current === 0}
                  onClick={() => setFloor(current - 1)}
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  aria-label={t("nextFloor")}
                  disabled={current === total - 1}
                  onClick={() => setFloor(current + 1)}
                >
                  <ChevronRight size={14} />
                </button>
              </>
            )}
          </div>
        )}
        <div className="office-labels">
          {team.map((a) => (
            <button
              key={a.id}
              ref={(el) => {
                if (el) labels.current.set(a.id, el);
                else labels.current.delete(a.id);
              }}
              className="office-name"
              onClick={() => onSelect?.(a)}
              aria-label={description(a)}
              title={[
                description(a),
                agents.find((peer) => peer.id === chats.get(a.id)?.peerId)
                  ?.role,
              ]
                .filter(Boolean)
                .join(" · ")}
            >
              <span className={"office-dot state-" + a.officeState} />
              {a.name}
              {peerName(a.id) ? (
                <MessageCircleMore
                  className="speech-icon"
                  aria-hidden
                  size={15}
                />
              ) : (
                <Gamepad2 className="game-icon" aria-hidden size={14} />
              )}
            </button>
          ))}
        </div>
        {!unavailable && (
          <div
            className="office-controls"
            role="group"
            aria-label={t("cameraControls")}
          >
            <button
              title={t("rotateLeft")}
              aria-label={t("rotateLeft")}
              onClick={() => view.current?.orbit(-Math.PI / 8)}
            >
              <RotateCcw size={16} />
            </button>
            <button
              title={t("rotateRight")}
              aria-label={t("rotateRight")}
              onClick={() => view.current?.orbit(Math.PI / 8)}
            >
              <RotateCw size={16} />
            </button>
            <i />
            <button
              title={t("zoomOut")}
              aria-label={t("zoomOut")}
              onClick={() => view.current?.zoom(1 / 1.2)}
            >
              <Minus size={17} />
            </button>
            <button
              title={t("zoomIn")}
              aria-label={t("zoomIn")}
              onClick={() => view.current?.zoom(1.2)}
            >
              <Plus size={17} />
            </button>
            <i />
            <button
              title={t("resetCamera")}
              aria-label={t("resetCamera")}
              onClick={() => view.current?.reset()}
            >
              <Focus size={17} />
            </button>
          </div>
        )}
        {!preview && (
          <div className="office-hint">
            <MousePointer2 size={13} />
            {t(unavailable ? "selectName" : "officeHint")}
          </div>
        )}
      </section>
      {!preview && team.length > 0 && (
        <div className="office-mobile-team">
          <h2>{t("agents")}</h2>
          {team.map((a) => (
            <button key={a.id} onClick={() => onSelect?.(a)}>
              <span className={"office-dot state-" + a.officeState} />
              <strong>{a.name}</strong>
              <span>{activity(a)}</span>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
      )}
    </>
  );
}
