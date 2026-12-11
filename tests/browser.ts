import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  await page.goto(process.env.WEB_URL ?? "http://web:8080");
  await page.getByLabel("Setup token").fill(process.env.SETUP_TOKEN!);
  await page
    .getByLabel("Password", { exact: true })
    .fill("test-director-passphrase");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("button", { name: "Connections", exact: true }).click();
  await page
    .getByRole("button", { name: "New connection", exact: true })
    .click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("Local test");
  await dialog
    .getByLabel("Provider", { exact: true })
    .selectOption("contract-example");
  await dialog.getByLabel("Response prefix").fill("Received");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Agents", exact: true }).click();
  await page.getByRole("button", { name: "New agent" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("Ada");
  await dialog.getByLabel("Role", { exact: true }).fill("Engineer");
  await dialog.getByLabel("Instructions").fill("Answer test requests");
  await dialog
    .getByLabel("Connection", { exact: true })
    .selectOption({ label: "Local test" });
  await dialog.getByLabel("Model or deployment").fill("contract-model");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("button", { name: "Operations desk", exact: true })
    .click();
  await page.getByRole("button", { name: /Ada.*Engineer/ }).click();
  const startingCursor = await (
    await page.request.get(new URL("/api/v1/events/cursor", page.url()).href)
  ).json();
  await page.getByLabel("Message", { exact: true }).fill("check persistence");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(
    page.getByText("Received check persistence", { exact: true }),
  ).toBeVisible({ timeout: 30000 });
  const replay = await page.evaluate(
    (after: number) =>
      new Promise<string[]>((resolve, reject) => {
        const types: string[] = [];
        const socket = new WebSocket(
          "ws://" + location.host + "/api/v1/live?after=" + after,
        );
        const timeout = setTimeout(() => {
          socket.close();
          reject(new Error("Replay timed out"));
        }, 10000);
        socket.onmessage = ({ data }) => {
          const event = JSON.parse(data);
          types.push(event.kind);
          if (event.kind === "completed") {
            clearTimeout(timeout);
            socket.close();
            resolve(types);
          }
        };
      }),
    startingCursor.id,
  );
  assert.ok(replay.includes("queued") && replay.includes("message_delta"));
  await page.reload();
  await page.getByRole("button", { name: /Ada.*Engineer/ }).click();
  await expect(
    page.getByText("Received check persistence", { exact: true }),
  ).toBeVisible();
  const r = await page.request.get(
    "/api/v1/connections".replace(/^\//, new URL(page.url()).origin + "/"),
  );
  const rows = await r.json();
  assert.ok(rows[0].verifiedAt);
  assert.equal(rows[0].encrypted, undefined);
  console.log(
    "Browser passed: dynamic connection, real worker, streamed response, reload and verification.",
  );
} finally {
  await browser.close();
}
