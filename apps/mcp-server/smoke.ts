import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
for (const scope of ["READ", "WRITE"]) {
  const client = new Client({ name: "ai-hq-check", version: "1.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://mcp:3100/mcp"), {
      requestInit: {
        headers: {
          Authorization: "Bearer " + process.env["MCP_" + scope + "_TOKEN"],
        },
      },
    }),
  );
  try {
    const tools = (await client.listTools()).tools.map((t) => t.name);
    assert.ok(tools.includes("list_agents"));
    assert.equal(tools.includes("assign_task"), scope === "WRITE");
    const result = await client.callTool({
      name: "list_agents",
      arguments: {},
    });
    assert.ok(JSON.stringify(result.content).includes("Atlas"));
    if (scope === "WRITE") {
      const agents = JSON.parse(
        (result.content as { text: string }[])[0].text,
      ) as { id: string; name: string }[];
      const agent = agents.find((a) => a.name === "Ada");
      assert.ok(agent);
      const args = {
        agentId: agent.id,
        prompt: "MCP assignment",
        requestId: "mcp-smoke",
      };
      const submitted = await client.callTool({
        name: "assign_task",
        arguments: args,
      });
      assert.ok(!submitted.isError);
      const id = JSON.parse(
        (submitted.content as { text: string }[])[0].text,
      ).id;
      let answer = "";
      for (let attempt = 0; attempt < 100; attempt++) {
        const response = await client.callTool({
          name: "get_task_result",
          arguments: { id },
        });
        const task = JSON.parse(
          (response.content as { text: string }[])[0].text,
        );
        if (task.run.state === "completed") {
          answer = task.run.answer;
          break;
        }
        await new Promise((r) => setTimeout(r, 200));
      }
      assert.equal(answer, "Received MCP assignment");
    }
    if (scope === "READ") {
      const denied = await client
        .callTool({ name: "cancel_task", arguments: { id: "none" } })
        .catch(() => ({ isError: true }));
      assert.ok(denied.isError);
    }
  } finally {
    await client.close();
  }
}
console.log("MCP discovery, authenticated read and scope enforcement passed.");
