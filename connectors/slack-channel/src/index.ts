import { Fault, type NotificationChannel } from "@ai-hq/core";
export const slackChannel: NotificationChannel = {
  id: "slack-channel",
  capability: "notify",
  fields: [
    {
      key: "webhook",
      label: "Slack incoming webhook for one channel",
      type: "password",
      required: true,
    },
  ],
  validate(c) {
    if (
      !/^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/.test(
        c.webhook,
      )
    )
      throw new Fault("invalid_configuration");
  },
  async notify(c, ticket, signal) {
    const res = await fetch(c.webhook, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "Service desk request " + ticket.key + " needs team review.",
      }),
    });
    if (!res.ok || (await res.text()).trim() !== "ok")
      throw new Fault("integration_failed");
  },
};
