import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: [
    "--no-sandbox",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
try {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(process.env.WEB_URL ?? "http://web:8080");
  await page.getByLabel("Setup token").fill(process.env.SETUP_TOKEN!);
  await page
    .getByLabel("Password", { exact: true })
    .fill("test-director-passphrase");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "The office", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Atlas · Paused" }),
  ).toBeVisible();
  const nav = page.getByRole("navigation");
  const banner = page.getByRole("banner");
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const expectedBar = await banner.boundingBox();
    assert.ok(expectedBar);
    for (const name of [
      "Operations desk",
      "Agents",
      "Connections",
      "Activity",
      "The office",
    ]) {
      const link = nav.getByRole("button", { name, exact: true });
      await link.click();
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(
        page.getByRole("heading", { name, exact: true }).first(),
      ).toBeVisible();
      assert.deepEqual(await banner.boundingBox(), expectedBar);
      const main = await page.getByRole("main").boundingBox();
      assert.ok(main && main.y >= expectedBar.y + expectedBar.height - 1);
    }
  }
  await page.getByRole("button", { name: "Connections", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole("button", { name: "Add integration" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Operations API");
  await page.getByLabel("API origin").fill("https://api.example.test");
  await page.getByLabel("Operation name").fill("orders");
  await page.getByLabel("Path and query").fill("/orders");
  await page.getByRole("button", { name: "Add endpoint" }).click();
  await page.getByLabel("Operation name").nth(1).fill("totals");
  await page.getByLabel("Path and query").nth(1).fill("/totals");
  await page.getByLabel("Credential header").fill("X-API-Key");
  await page.getByLabel("Header value").fill("test-secret-browser");
  await page.getByRole("button", { name: "Save integration" }).click();
  await expect(page.getByText("Operations API", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Grant access" }).click();
  await page.getByLabel("Assigned agent").selectOption("atlas");
  await page
    .getByLabel("Report or triage instructions")
    .fill("Weekly order report");
  await page
    .locator(".integrations form")
    .getByRole("button", { name: "Grant access" })
    .click();
  await expect(page.getByText("Atlas · Operations API")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Connections", exact: true }).click();
  await expect(page.getByText("Atlas · Operations API")).toBeVisible();
  const settings = await (
    await page.request.get(new URL("/api/v1/integrations", page.url()).href)
  ).text();
  assert.ok(!settings.includes("test-secret-browser"));
  await page.getByRole("button", { name: "Revoke access" }).click();
  await expect(page.getByText("Atlas · Operations API")).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 800 });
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
  await page.getByRole("button", { name: "The office", exact: true }).click();
  const label = page.getByRole("button", {
    name: "Ada · Available",
    exact: true,
  });
  const stage = page.locator(".office-world canvas");
  await expect(stage).toBeVisible();
  await expect(label).toHaveAttribute("data-action", "playing");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(label).toHaveAttribute("data-action", "walking", {
    timeout: 20000,
  });
  await expect(label).toHaveAttribute("data-action", "arcade", {
    timeout: 25000,
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(label).toHaveAttribute("data-action", "playing");
  const initial = await label.boundingBox();
  assert.ok(initial);
  await page.getByRole("button", { name: "Rotate right" }).click();
  await expect
    .poll(async () => Math.abs((await label.boundingBox())!.x - initial.x))
    .toBeGreaterThan(2);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Reset view" }).click();
  await expect
    .poll(async () => Math.abs((await label.boundingBox())!.x - initial.x))
    .toBeLessThan(2);
  const nameBox = await label.boundingBox(),
    canvas = await stage.boundingBox();
  assert.ok(nameBox && canvas);
  // Pick the figure's head in the 3D canvas beneath its projected nameplate.
  const pixelsPerUnit = Math.min(canvas.height / 13.8, canvas.width / 19.35);
  await page.mouse.click(
    nameBox.x + nameBox.width / 2,
    nameBox.y + nameBox.height + 0.53 * pixelsPerUnit,
  );
  await expect(
    page.getByRole("region", { name: "Selected agent" }),
  ).toBeVisible();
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
  await page.getByRole("button", { name: "Ada · Available" }).click();
  await expect(
    page.getByText("Received check persistence", { exact: true }),
  ).toBeVisible();
  const r = await page.request.get(
    "/api/v1/connections".replace(/^\//, new URL(page.url()).origin + "/"),
  );
  const rows = await r.json();
  assert.ok(rows[0].verifiedAt);
  assert.equal(rows[0].encrypted, undefined);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  const origin = new URL(page.url()).origin;
  for (const name of ["Vale", "Sage", "Rowan"]) {
    const response = await page.request.post(origin + "/api/v1/agents", {
      data: {
        name,
        role: name === "Vale" ? "Accessibility reviewer" : "Designer",
        instructions: "Assist the director",
        connectionId: rows[0].id,
        model: "contract-model",
      },
    });
    assert.ok(response.ok());
  }
  await page.reload();
  await page.getByRole("button", { name: "Next floor" }).click();
  await expect(
    page.getByRole("button", { name: "Rowan · Available" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Rowan Available", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Selected agent" }),
  ).toBeVisible();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  // A WebGL-disabled client retains an agent selector and an actual room overview.
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type === "webgl2") return null;
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.reload();
  await expect(page.locator(".office-poster")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".office-poster")
        .evaluate((el) => (el as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page
    .getByRole("button", { name: "Ada · Available", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Selected agent" }),
  ).toBeVisible();
  // Customize from a mobile viewport with a fresh WebGL-capable page.
  const custom = await page.context().newPage();
  await custom.setViewportSize({ width: 390, height: 844 });
  await custom.emulateMedia({ reducedMotion: "reduce" });
  await custom.goto(origin);
  await custom.getByRole("button", { name: "Customize office" }).click();
  await page.close();
  const form = custom.getByRole("dialog");
  await form.getByLabel("Workspace name").fill("Juniper Studio");
  await form.getByLabel("Office title").fill("The studio");
  await form.getByLabel("Wall sign").fill("Juniper");
  await form.getByLabel("Accent", { exact: true }).fill("#724077");
  await form.getByLabel("Office wall").fill("#b494b8");
  await form.getByRole("button", { name: "Add one desk" }).click();
  await expect(form.getByLabel("Desks per floor")).toHaveValue("5");
  await form.getByLabel("Desks per floor").selectOption("20");
  await expect(
    form.getByRole("button", { name: "Add one desk" }),
  ).toBeDisabled();
  const logo = await custom.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#724077";
    ctx.fillRect(0, 0, 16, 16);
    return c.toDataURL().split(",")[1];
  });
  await form.getByLabel(/Upload logo/).setInputFiles({
    name: "studio.png",
    mimeType: "image/png",
    buffer: Buffer.from(logo, "base64"),
  });
  await expect(form.getByRole("button", { name: "Remove logo" })).toBeVisible();
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    custom.getByRole("heading", { name: "The studio" }),
  ).toBeVisible();
  await expect(custom.locator(".office-world canvas")).toBeVisible();
  await expect(custom.locator(".office-name")).toHaveCount(5);
  await expect(custom.getByRole("button", { name: "Next floor" })).toHaveCount(
    0,
  );
  await custom.reload();
  await expect(custom).toHaveTitle("The studio · Juniper Studio");
  await expect(custom.locator(".capacity-note")).toContainText("20 desks");
  await expect(custom.locator(".brand img")).toBeVisible();
  for (let n = 6; n <= 21; n++) {
    const created = await custom.request.post(origin + "/api/v1/agents", {
      data: {
        name: "Teammate " + n,
        role: "Designer",
        instructions: "Assist the director",
        connectionId: rows[0].id,
        model: "contract-model",
      },
    });
    assert.ok(created.ok());
  }
  await custom.reload();
  await expect(custom.locator(".office-name")).toHaveCount(20);
  await expect(custom.locator(".office-world canvas")).toBeVisible();
  await custom.getByRole("button", { name: "Next floor" }).click();
  await custom.getByRole("button", { name: "Teammate 21 · Available" }).click();
  await expect(
    custom
      .getByRole("region", { name: "Selected agent" })
      .getByRole("heading", { name: "Teammate 21" }),
  ).toBeVisible();
  await custom.getByRole("button", { name: "Close", exact: true }).click();
  const publicPage = await browser.newPage();
  await publicPage.goto(origin);
  await expect(
    publicPage.getByRole("heading", { name: "The studio" }),
  ).toBeVisible();
  await expect(publicPage.locator(".office-name")).toHaveCount(0);
  const data = (
    await (await publicPage.request.get(origin + "/api/v1/session")).json()
  ).appearance;
  assert.equal(
    (
      await publicPage.request.put(origin + "/api/v1/appearance", { data })
    ).status(),
    401,
  );
  assert.equal(
    (
      await custom.request.put(origin + "/api/v1/appearance", {
        data: { ...data, desks: 21 },
      })
    ).status(),
    400,
  );
  assert.equal(data.accent, "#724077");
  assert.equal(data.wall, "#b494b8");
  assert.match(data.logo, /^data:image\/png;base64,/);
  await publicPage.close();
  await custom.getByRole("button", { name: "Customize office" }).click();
  await form.getByRole("button", { name: "Restore defaults" }).click();
  await expect(form.getByLabel("Desks per floor")).toHaveValue("4");
  await form.getByRole("button", { name: "Close" }).click();
  await expect(custom.locator(".capacity-note")).toContainText("20 desks");
  await custom.getByRole("button", { name: "Previous floor" }).click();
  await custom
    .getByRole("button", { name: "Ada Available", exact: true })
    .click();
  await expect(custom.getByLabel("May consult")).toHaveValue("");
  await custom
    .getByLabel("Message", { exact: true })
    .fill("Review the accessibility of this form");
  await custom.getByRole("button", { name: "Send message" }).click();
  await expect(
    custom.getByText("Consultation with Vale", { exact: true }),
  ).toBeVisible({ timeout: 30000 });
  const speaker = custom.getByRole("button", {
    name: "Ada · Spoke with Vale",
    exact: true,
  });
  await expect(speaker).toHaveAttribute("title", /Accessibility reviewer/);
  await custom.locator(".office-world canvas").scrollIntoViewIfNeeded();
  await expect(speaker).toHaveAttribute("data-action", "talking");
  await custom.reload();
  await expect(speaker).toBeAttached();
  await custom.locator(".office-world canvas").scrollIntoViewIfNeeded();
  await expect(speaker).toHaveAttribute("data-action", "talking");
  await custom
    .getByRole("button", { name: "Ada Spoke with Vale", exact: true })
    .click();
  await custom.getByText("Consultation with Vale", { exact: true }).click();
  await expect(
    custom.getByText(
      "Received Which accessibility checks apply to this form?",
      {
        exact: true,
      },
    ),
  ).toBeVisible();
  await expect(custom.getByLabel("May consult")).toHaveValue("");
  await custom
    .getByLabel("Message", { exact: true })
    .fill("Answer independently");
  await custom.getByRole("button", { name: "Send message" }).click();
  await expect(
    custom.getByText("Received Answer independently", { exact: true }),
  ).toBeVisible({ timeout: 30000 });
  const independent = custom
    .locator(".messages article")
    .filter({ has: custom.getByText("Answer independently", { exact: true }) });
  await expect(independent.locator("details")).toHaveCount(0);
  await custom.getByText("Saved preferences", { exact: true }).click();
  await custom.getByLabel("New preference").fill("Use a checklist");
  await custom.getByRole("button", { name: "Remember", exact: true }).click();
  await custom.getByRole("button", { name: "Forget Use a checklist" }).click();
  await expect(
    custom.getByRole("button", { name: "Forget Use a checklist" }),
  ).toHaveCount(0);
  await custom
    .getByLabel("Message", { exact: true })
    .fill("Me gusta que uses listas cortas.");
  await custom.getByRole("button", { name: "Send message" }).click();
  await expect(
    custom.getByRole("button", {
      name: "Forget Me gusta que uses listas cortas.",
    }),
  ).toBeVisible();
  await expect(
    custom.getByText("Received Me gusta que uses listas cortas.", {
      exact: true,
    }),
  ).toBeVisible({ timeout: 30000 });
  await custom.getByRole("button", { name: "Close", exact: true }).click();
  await custom
    .getByRole("button", { name: "Connections", exact: true })
    .click();
  const integrations = custom.locator(".integrations");
  await integrations.getByRole("button", { name: "Add integration" }).click();
  await integrations.getByLabel("Integration type").selectOption("python-wasi");
  await integrations.getByLabel("Name", { exact: true }).fill("Local Python");
  await integrations.getByRole("button", { name: "Save integration" }).click();
  await integrations
    .locator(".integration-source")
    .filter({ hasText: "Local Python" })
    .getByRole("button", { name: "Grant access" })
    .click();
  await integrations
    .getByLabel("Assigned agent")
    .selectOption({ label: "Sage" });
  await integrations
    .getByLabel("Always ask the director about Python libraries")
    .check();
  await integrations
    .locator("form")
    .getByRole("button", { name: "Grant access" })
    .click();
  await expect(integrations.getByText("Sage · Local Python")).toBeVisible();
  const previousViewport = custom.viewportSize()!;
  for (const width of [360, 1280, 2048]) {
    await custom.setViewportSize({ width, height: 800 });
    const panel = (await integrations.boundingBox())!;
    const row = integrations
      .locator(".integration-source")
      .filter({ hasText: "Sage · Local Python" });
    const title = (await row.locator("strong").boundingBox())!;
    const revoke = (await row
      .getByRole("button", { name: "Revoke access" })
      .boundingBox())!;
    assert.ok(title.x - panel.x >= 14);
    assert.ok(panel.x + panel.width - revoke.x - revoke.width >= 14);
    assert.ok(
      title.x + title.width <= revoke.x || title.y + title.height <= revoke.y,
    );
    assert.ok(revoke.height >= (width === 360 ? 44 : 32));
    const card = (await custom
      .locator(".connection-card")
      .first()
      .boundingBox())!;
    assert.ok(card.width < 500 && card.x >= 0 && card.x + card.width <= width);
    assert.ok(
      await custom.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
  }
  await custom.setViewportSize(previousViewport);
  await custom.getByRole("button", { name: "The studio", exact: true }).click();
  await custom
    .getByRole("button", { name: /^Ada (Available|Spoke with Vale)$/ })
    .click();
  await custom
    .getByLabel("Message", { exact: true })
    .fill("Ask Sage to execute Python for the 47th prime");
  await custom.getByRole("button", { name: "Send message" }).click();
  const evidence = custom.getByRole("region", {
    name: "Python execution · Sage",
  });
  await expect(evidence.getByLabel("stdout")).toHaveText("211", {
    timeout: 30000,
  });
  await expect(evidence.locator("code")).toContainText("isqrt");
  await expect(evidence).toContainText("Exit code 0");
  await custom.reload();
  await custom
    .getByRole("button", { name: /^Ada (Available|Spoke with Sage)$/ })
    .click();
  await expect(evidence.getByLabel("stdout")).toHaveText("211");
  const csv = Buffer.from("region,sales\nNorth,317\nSouth,918\n");
  await custom.getByLabel("Attach files", { exact: true }).setInputFiles([
    { name: "sales.csv", mimeType: "text/csv", buffer: csv },
    {
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.alloc(68000, 65),
    },
  ]);
  await custom
    .getByLabel("Message", { exact: true })
    .fill("Ask Sage to use the six library");
  await custom.getByRole("button", { name: "Send message" }).click();
  await expect(
    custom.getByRole("button", { name: "Approve and run" }),
  ).toBeVisible({ timeout: 30000 });
  await custom.reload();
  await custom
    .getByRole("button", { name: /^Ada (Available|Blocked|Spoke with Sage)$/i })
    .click();
  const review = custom.getByRole("region", { name: "Python library request" });
  await expect(review).toContainText("six==1.17.0");
  await review.getByRole("button", { name: "Approve and run" }).click();
  await expect(
    custom
      .locator(".python-execution")
      .filter({ has: review })
      .getByLabel("stdout"),
  ).toHaveText("1.17.0", { timeout: 30000 });
  await custom.reload();
  await custom
    .getByRole("button", { name: /^Ada (Available|Spoke with Sage)$/ })
    .click();
  for (const name of ["sales.csv", "summary.xlsx", "chart.svg"]) {
    const link = custom.getByRole("link", {
      name: "Download " + name,
      exact: true,
    });
    const [download] = await Promise.all([
      custom.waitForEvent("download"),
      link.click(),
    ]);
    assert.equal(download.suggestedFilename(), name);
    const bytes = await readFile((await download.path())!);
    if (name === "sales.csv") assert.deepEqual(bytes, csv);
    if (name === "chart.svg") {
      assert.match(bytes.toString(), /<svg /);
      assert.match(bytes.toString(), /South/);
      assert.match(bytes.toString(), /918/);
    }
    if (name === "summary.xlsx") {
      assert.equal(bytes.readUInt32LE(), 0x04034b50);
      assert.match(bytes.toString(), /xl\/worksheets\/sheet1.xml/);
      assert.match(bytes.toString(), /<v>918<\/v>/);
    }
  }
  await expect
    .poll(() =>
      custom
        .getByRole("img", { name: "chart.svg" })
        .evaluate((img) => (img as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  const guest = await browser.newContext();
  const fileUrl = await custom
    .getByRole("link", { name: "Download summary.xlsx" })
    .getAttribute("href");
  assert.equal(
    (await guest.request.get(new URL(fileUrl!, custom.url()).href)).status(),
    401,
  );
  await guest.close();
  await custom.getByRole("button", { name: "Close", exact: true }).click();
  await custom
    .getByRole("button", { name: "Connections", exact: true })
    .click();
  await integrations
    .locator(".integration-source")
    .filter({ hasText: "Sage · Local Python" })
    .getByRole("button", { name: "Revoke access" })
    .click();
  await expect(integrations.getByText("Sage · Local Python")).toHaveCount(0);
  console.log(
    "Browser passed: dynamic connection, real worker, streamed response, reload and verification.",
  );
} finally {
  await browser.close();
}
