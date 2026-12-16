import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import {
  Controller,
  Module,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Res,
  Catch,
  type ArgumentsHost,
  type ExceptionFilter,
  HttpException,
} from "@nestjs/common";
import { WebSocketServer, WebSocket } from "ws";
import express, { type Request, type Response } from "express";
import { Fault, type TaskFileInput } from "@ai-hq/core";
import {
  db,
  seed,
  appearance,
  saveAppearance,
  registry,
  integrationSettings,
  createIntegration,
  grantIntegration,
  triggerGrant,
  decideLibrary,
  type GrantInput,
  connect,
  connections,
  connectionModels,
  saveAgent,
  preferences,
  savePreference,
  agents,
  tasks,
  history,
  type AgentInput,
} from "@ai-hq/platform";
import { login, session } from "./auth";
const attempts = new Map<string, { count: number; until: number }>();
@Controller("api/v1")
class Api {
  @Get("health") async health() {
    await db.$queryRaw`SELECT 1`;
    return { status: "ok" };
  }
  @Get("session") async state(@Req() req: Request) {
    return {
      authenticated: !!(await session(req.headers.cookie)),
      setup: (await db.director.count()) === 0,
      appearance: await appearance(),
    };
  }
  @Post("login") async signin(
    @Body() b: { password: string; setupToken?: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = req.socket.remoteAddress ?? "local";
    const previous = attempts.get(ip);
    const a =
      previous && previous.until > Date.now()
        ? previous
        : { count: 0, until: Date.now() + 60000 };
    attempts.set(ip, a);
    if (++a.count > 12) throw new Fault("too_many_attempts", 429);
    const token = await login(b.password, b.setupToken);
    attempts.delete(ip);
    res.cookie("hq_session", token, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.COOKIE_SECURE === "true",
      path: "/",
      maxAge: 86400000,
    });
    return { ok: true };
  }
  @Post("logout") async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const s = await session(req.headers.cookie);
    if (s) await db.session.deleteMany({ where: { digest: s.digest } });
    res.clearCookie("hq_session", { path: "/" });
    return { ok: true };
  }
  @Put("appearance") customize(@Body() body: unknown) {
    return saveAppearance(body);
  }
  @Get("integrations") integrationSettings() {
    return integrationSettings();
  }
  @Post("integrations") createIntegration(
    @Body() b: { kind: string; name: string; config: unknown },
  ) {
    return createIntegration(b);
  }
  @Delete("integrations/:id") async removeIntegration(@Param("id") id: string) {
    await db.integration.deleteMany({ where: { id } });
    return { ok: true };
  }
  @Post("integration-grants") grant(@Body() b: GrantInput) {
    return grantIntegration(b);
  }
  @Delete("integration-grants/:id") async revoke(@Param("id") id: string) {
    await db.integrationGrant.deleteMany({ where: { id } });
    return { ok: true };
  }
  @Post("integration-grants/:id/run") trigger(
    @Param("id") id: string,
    @Body() b: { requestId: string },
  ) {
    return triggerGrant(id, b.requestId);
  }
  @Post("python-executions/:id/review") reviewLibrary(
    @Param("id") id: string,
    @Body() b: { decision?: unknown },
  ) {
    return decideLibrary(id, b?.decision);
  }
  @Get("providers") catalog() {
    return registry.catalog();
  }
  @Get("connections") connections() {
    return connections();
  }
  @Get("connections/:id/models") models(@Param("id") id: string) {
    return connectionModels(id);
  }
  @Post("connections") connect(
    @Body() b: { name: string; provider: string; config: unknown },
  ) {
    return connect(b.name, b.provider, b.config);
  }
  @Get("agents") agents() {
    return agents();
  }
  @Post("agents") add(@Body() b: AgentInput) {
    return saveAgent(b);
  }
  @Put("agents/:id") edit(@Param("id") id: string, @Body() b: AgentInput) {
    return saveAgent(b, id);
  }
  @Delete("agents/:id") archive(@Param("id") id: string) {
    return db.agent.update({
      where: { id },
      data: { active: false, archived: true },
      select: { id: true },
    });
  }
  @Get("agents/:id/connections/:connectionId/preferences")
  memories(
    @Param("id") agentId: string,
    @Param("connectionId") connectionId: string,
  ) {
    return preferences(agentId, connectionId);
  }
  @Post("agents/:id/connections/:connectionId/preferences")
  remember(
    @Param("id") agentId: string,
    @Param("connectionId") connectionId: string,
    @Body() body: { text?: unknown },
  ) {
    return savePreference(agentId, connectionId, body?.text);
  }
  @Delete("agents/:id/connections/:connectionId/preferences/:memoryId")
  async forget(
    @Param("id") agentId: string,
    @Param("connectionId") connectionId: string,
    @Param("memoryId") id: string,
  ) {
    await db.agentPreference.deleteMany({
      where: { id, agentId, connectionId },
    });
    return { ok: true };
  }
  @Get("tasks") history(@Query("agentId") agentId?: string) {
    return history(agentId);
  }
  @Post("tasks") assign(
    @Body()
    b: {
      agentId: string;
      prompt: string;
      requestId: string;
      peerId?: string;
      autoConsult?: boolean;
      files?: TaskFileInput[];
    },
  ) {
    return tasks.assign(
      b.agentId,
      b.prompt,
      b.requestId,
      b.peerId,
      b.autoConsult,
      b.files,
    );
  }
  @Get("files/:id") async download(
    @Param("id") id: string,
    @Query("preview") preview: string | undefined,
    @Res() res: Response,
  ) {
    const file = await db.taskFile.findUnique({
      where: { id },
      select: { name: true, bytes: true, executionId: true },
    });
    if (!file) throw new Fault("not_found", 404);
    res.set({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "sandbox; default-src 'none'; style-src 'unsafe-inline'",
    });
    res.attachment(file.name);
    if (
      preview === "1" &&
      file.executionId &&
      /\.(svg|png|jpe?g|webp)$/i.test(file.name)
    )
      res.set("Content-Disposition", "inline");
    res.send(Buffer.from(file.bytes));
  }
  @Post("tasks/:id/cancel") async cancel(@Param("id") id: string) {
    await tasks.cancel(id);
    return { ok: true };
  }
  @Get("events/cursor") async latestEvent() {
    return {
      id: (await db.event.aggregate({ _max: { id: true } }))._max.id ?? 0,
    };
  }
  @Get("events") events(@Query("after") after = "0") {
    return db.event.findMany({
      where: { id: { gt: cursor(after) } },
      orderBy: { id: "asc" },
      take: 250,
    });
  }
}
function cursor(v: string) {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 0 || n > 2147483647)
    throw new Fault("invalid_cursor");
  return n;
}
@Catch()
class Errors implements ExceptionFilter {
  catch(e: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const status =
      e instanceof Fault
        ? e.status
        : e instanceof HttpException
          ? e.getStatus()
          : 500;
    response.status(status).json({
      code:
        e instanceof Fault
          ? e.code
          : status === 404
            ? "not_found"
            : "request_failed",
    });
  }
}
@Module({ controllers: [Api] })
class App {}
await seed();
const app = await NestFactory.create(App, { logger: ["warn", "error"] });

app.use(async (req: Request, res: Response, next: () => void) => {
  try {
    if (
      req.method !== "GET" &&
      req.headers.origin &&
      new URL(req.headers.origin).host !== req.headers.host
    ) {
      res.status(403).json({ code: "invalid_origin" });
      return;
    }
    if (
      !["/api/v1/health", "/api/v1/session", "/api/v1/login"].includes(
        req.path,
      ) &&
      !(await session(req.headers.cookie))
    ) {
      res.status(401).json({ code: "unauthorized" });
      return;
    }
    next();
  } catch {
    res.status(503).json({ code: "unavailable" });
  }
});
app.use("/api/v1/tasks", express.json({ limit: "8mb" }));
app.use(express.json({ limit: "64kb" }));
app.useGlobalFilters(new Errors());
app.enableShutdownHooks();
await app.listen(Number(process.env.PORT ?? 3000), "0.0.0.0");
const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
app
  .getHttpServer()
  .on(
    "upgrade",
    async (
      req: import("node:http").IncomingMessage,
      socket: import("node:stream").Duplex,
      head: Buffer,
    ) => {
      try {
        const url = new URL(req.url ?? "/", "http://localhost");
        const after = cursor(url.searchParams.get("after") ?? "0");
        if (
          url.pathname !== "/api/v1/live" ||
          !req.headers.origin ||
          new URL(req.headers.origin).host !== req.headers.host ||
          !(await session(req.headers.cookie))
        ) {
          socket.destroy();
          return;
        }
        sockets.handleUpgrade(req, socket, head, (ws) => {
          let last = after;
          let reading = false;
          const timer = setInterval(async () => {
            if (reading || ws.readyState !== WebSocket.OPEN) return;
            reading = true;
            try {
              if (!(await session(req.headers.cookie))) {
                ws.close(1008);
                return;
              }
              const rows = await db.event.findMany({
                where: { id: { gt: last } },
                orderBy: { id: "asc" },
                take: 100,
              });
              for (const row of rows) {
                if (ws.bufferedAmount > 1000000) {
                  ws.close(1013);
                  break;
                }
                ws.send(JSON.stringify(row));
                last = row.id;
              }
            } catch {
              ws.close(1011);
            } finally {
              reading = false;
            }
          }, 400);
          ws.once("close", () => clearInterval(timer));
        });
      } catch {
        socket.destroy();
      }
    },
  );
