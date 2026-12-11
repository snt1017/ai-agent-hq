import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import {
  agents,
  db,
  env,
  history,
  matches,
  taskView,
  tasks,
} from "@ai-hq/platform";
import { Fault } from "@ai-hq/core";
const app = express();
app.use(express.json({ limit: "64kb" }));
app.get("/health", (_req, res) => res.json({ status: "ok" }));
app.post("/mcp", async (req, res) => {
  const token = req.headers.authorization?.replace(/^Bearer /, "") ?? "";
  const write = matches(token, env("MCP_WRITE_TOKEN"));
  if (!write && !matches(token, env("MCP_READ_TOKEN"))) {
    res.sendStatus(401);
    return;
  }
  if (req.headers.origin) {
    res.sendStatus(403);
    return;
  }
  const server = new McpServer({ name: "ai-headquarters", version: "0.1.0" });
  function result(data: unknown) {
    return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
  }
  server.tool("list_agents", "List agents in this workspace", {}, async () =>
    result(await agents()),
  );
  server.tool(
    "get_agent",
    "Read one agent",
    { id: z.string() },
    async ({ id }) =>
      result(await db.agent.findFirst({ where: { id, archived: false } })),
  );
  server.tool(
    "list_tasks",
    "List recent tasks",
    { agentId: z.string().optional() },
    async ({ agentId }) => result(await history(agentId)),
  );
  for (const name of ["get_task_status", "get_task_result"]) {
    server.tool(
      name,
      "Read a task and its run",
      { id: z.string() },
      async ({ id }) =>
        result(await db.task.findUnique({ where: { id }, select: taskView })),
    );
  }
  server.tool("get_usage", "Sum reported tokens", {}, async () =>
    result(
      await db.run.aggregate({
        _sum: { inputTokens: true, outputTokens: true },
        _count: true,
      }),
    ),
  );
  if (write) {
    for (const name of ["assign_task", "send_agent_message"]) {
      server.tool(
        name,
        "Queue a message using a caller-supplied idempotency key",
        { agentId: z.string(), prompt: z.string(), requestId: z.string() },
        async (args) => {
          try {
            return result(
              await tasks.assign(args.agentId, args.prompt, args.requestId),
            );
          } catch (e) {
            return {
              ...result(e instanceof Fault ? e.code : "request_failed"),
              isError: true,
            };
          }
        },
      );
    }
    server.tool(
      "cancel_task",
      "Cancel an active task",
      { id: z.string() },
      async ({ id }) => {
        await tasks.cancel(id);
        return result({ id });
      },
    );
  }
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch {
    if (!res.headersSent) res.sendStatus(500);
  }
});
app.listen(Number(process.env.MCP_PORT ?? 3100), "0.0.0.0");
