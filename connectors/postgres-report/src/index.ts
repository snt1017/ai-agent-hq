import postgres from "postgres";
import {
  columnNames,
  validIdentifier,
  Fault,
  type ReportSource,
} from "@ai-hq/core";

export const postgresReport: ReportSource = {
  id: "postgres-report",
  capability: "report",
  fields: [
    {
      key: "uri",
      label: "PostgreSQL connection URI",
      type: "password",
      required: true,
    },
    { key: "schema", label: "Schema", type: "text", required: true },
    {
      key: "relation",
      label: "Reporting view or table",
      type: "text",
      required: true,
    },
    {
      key: "columns",
      label: "Allowed columns (comma-separated)",
      type: "text",
      required: true,
    },
  ],
  validate(c) {
    const u = new URL(c.uri);
    if (
      !["postgres:", "postgresql:"].includes(u.protocol) ||
      !u.hostname ||
      u.hash ||
      [...u.searchParams].some(
        ([k, v]) => k !== "sslmode" || !["disable", "verify-full"].includes(v),
      ) ||
      !validIdentifier(c.schema) ||
      !validIdentifier(c.relation)
    )
      throw new Fault("invalid_configuration");
    columnNames(c.columns);
  },
  async read(c, signal) {
    signal.throwIfAborted();
    const url = new URL(c.uri);
    const sql = postgres({
      host: url.hostname,
      port: Number(url.port || 5432),
      username: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.slice(1)),
      ssl:
        url.searchParams.get("sslmode") === "disable" ? false : "verify-full",
      max: 1,
      connect_timeout: 5,
      connection: {
        statement_timeout: 8000,
        default_transaction_read_only: true,
      },
    });
    try {
      const rows =
        await sql`select r.* from (select ${sql(columnNames(c.columns))} from ${sql(c.schema)}.${sql(c.relation)} limit 50) r where octet_length(row_to_json(r)::text) <= 8192`;
      signal.throwIfAborted();
      return rows;
    } finally {
      await sql.end({ timeout: 1 });
    }
  },
};
