import { Fault, type Config, type ServiceDesk, type Ticket } from "@ai-hq/core";
async function call(
  c: Config,
  path: string,
  signal: AbortSignal,
  body?: unknown,
) {
  const res = await fetch(c.site + "/rest/servicedeskapi" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization:
        "Basic " + Buffer.from(c.email + ":" + c.token).toString("base64"),
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Fault("integration_failed");
  return res;
}
export const jiraDesk: ServiceDesk = {
  id: "jira-desk",
  capability: "triage",
  fields: [
    {
      key: "site",
      label: "Jira Cloud site (https://example.atlassian.net)",
      type: "url",
      required: true,
    },
    { key: "desk", label: "Service desk ID", type: "text", required: true },
    {
      key: "queue",
      label: "New requests queue ID",
      type: "text",
      required: true,
    },
    {
      key: "email",
      label: "Service account email",
      type: "text",
      required: true,
    },
    {
      key: "token",
      label: "Atlassian API token",
      type: "password",
      required: true,
    },
    {
      key: "question",
      label: "Approved public follow-up question",
      type: "text",
      required: true,
    },
  ],
  validate(c) {
    if (
      !/^https:\/\/[a-z0-9-]+\.atlassian\.net$/.test(c.site) ||
      !/^\d+$/.test(c.desk) ||
      !/^\d+$/.test(c.queue) ||
      c.question.length > 1000
    )
      throw new Fault("invalid_configuration");
  },
  async page(c, offset, signal) {
    const page = await (
      await call(
        c,
        `/servicedesk/${c.desk}/queue/${c.queue}/issue?start=${offset}&limit=5`,
        signal,
      )
    ).json();
    if (!Array.isArray(page.values) || page.values.length > 5)
      throw new Fault("integration_failed");
    const tickets: Ticket[] = [];
    for (const issue of page.values) {
      if (!/^\d+$/.test(String(issue.id)))
        throw new Fault("integration_failed");
      const data = await (await call(c, "/request/" + issue.id, signal)).json();
      if (
        String(data.serviceDeskId) !== c.desk ||
        !/^[A-Z][A-Z0-9_]*-\d+$/.test(data.issueKey) ||
        !Number.isFinite(data.createdDate?.epochMillis)
      )
        throw new Fault("integration_failed");
      const description = data.requestFieldValues?.find(
        (f: { fieldId: string }) => f.fieldId === "description",
      )?.value;
      tickets.push({
        id: String(issue.id),
        key: data.issueKey,
        created: data.createdDate.epochMillis,
        summary: String(issue.fields?.summary ?? "").slice(0, 500),
        description: (typeof description === "string"
          ? description
          : JSON.stringify(description ?? "")
        ).slice(0, 3500),
      });
    }
    return {
      tickets,
      next:
        page.isLastPage || !page.values.length
          ? 0
          : offset + page.values.length,
    };
  },
  async reply(c, ticket, signal) {
    await call(c, "/request/" + ticket.id + "/comment", signal, {
      public: true,
      body: c.question,
    });
  },
};
