import { Fault, type ReportSource } from "@ai-hq/core";

function endpoints(origin: string, text: string) {
  const site = new URL(origin);
  if (site.origin !== origin || site.protocol !== "https:")
    throw new Fault("invalid_configuration");
  const lines = text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!lines.length || lines.length > 8)
    throw new Fault("invalid_configuration");
  const seen = new Set<string>();
  return lines.map((line) => {
    const match = /^([A-Za-z][\w-]{0,39})\s+(\/[^\s#]*)$/.exec(line);
    if (!match || seen.has(match[1])) throw new Fault("invalid_configuration");
    seen.add(match[1]);
    const url = new URL(match[2], origin);
    if (
      match[2].startsWith("//") ||
      match[2].includes("\\") ||
      url.origin !== origin ||
      url.username ||
      url.password
    )
      throw new Fault("invalid_configuration");
    return { name: match[1], url };
  });
}
export const httpReport: ReportSource = {
  id: "http-report",
  capability: "report",
  fields: [
    {
      key: "origin",
      label: "API origin (https://api.example.com)",
      type: "url",
      required: true,
    },
    { key: "endpoints", label: "GET endpoints", type: "text", required: true },
    {
      key: "header",
      label: "Credential header (Authorization or X-API-Key)",
      type: "text",
    },
    {
      key: "credential",
      label: "Header value, e.g. Bearer …",
      type: "password",
    },
  ],
  validate(c) {
    endpoints(c.origin, c.endpoints);
    if (
      Boolean(c.header) !== Boolean(c.credential) ||
      (c.header && !/^(Authorization|X-API-Key)$/i.test(c.header)) ||
      /[\r\n]/.test(c.credential ?? "")
    )
      throw new Fault("invalid_configuration");
  },
  async read(c, signal) {
    const records = [];
    for (const { name, url } of endpoints(c.origin, c.endpoints)) {
      const res = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
        redirect: "error",
        headers: {
          Accept: "application/json",
          ...(c.header ? { [c.header]: c.credential } : {}),
        },
      });
      if (!res.ok || !res.body) {
        await res.body?.cancel();
        throw new Fault("integration_failed");
      }
      const reader = res.body.getReader();
      const chunks = [];
      let size = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 65536) throw new Fault("integration_output_limit");
          chunks.push(Buffer.from(value));
        }
      } finally {
        await reader.cancel();
      }
      records.push({
        endpoint: name,
        data: JSON.parse(Buffer.concat(chunks).toString("utf8")),
      });
    }
    return records;
  },
};
