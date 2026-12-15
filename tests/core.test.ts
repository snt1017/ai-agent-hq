import test from "node:test";
import assert from "node:assert/strict";
import {
  Registry,
  statedPreference,
  TaskService,
  validateConfig,
  executionSnapshot,
} from "@ai-hq/core";
import { fixture } from "./fixture";
import { createRegistry } from "@ai-hq/platform";
test("production catalog excludes test adapters", () =>
  assert.equal(
    createRegistry()
      .catalog()
      .some((p) => p.id === fixture.id),
    false,
  ));
test("paused, archived, unconfigured and busy agents cannot start new work", () => {
  const agent = {
    active: true,
    archived: false,
    model: "model",
    instructions: "reply",
    connection: { id: "local", provider: "ollama" },
  };
  for (const unavailable of [
    null,
    { ...agent, active: false },
    { ...agent, archived: true },
    { ...agent, connection: null },
  ])
    assert.throws(
      () => executionSnapshot(unavailable, false),
      /agent_unavailable/,
    );
  assert.throws(() => executionSnapshot(agent, true), /agent_busy/);
  assert.deepEqual(executionSnapshot(agent, false), {
    model: "model",
    instructions: "reply",
    connectionId: "local",
    provider: "ollama",
  });
});
test("registry discovers a new package and rejects conflicting IDs", () => {
  const registry = new Registry([fixture]);
  assert.equal(registry.catalog()[0].fields[0].key, "prefix");
  assert.equal(registry.get(fixture.id), fixture);
  assert.throws(() => registry.register(fixture));
  assert.throws(() => registry.get("absent"));
});
test("schema ignores undeclared fields and validates required values", () => {
  assert.deepEqual(validateConfig(fixture, { prefix: " yes ", secret: "x" }), {
    prefix: "yes",
  });
  assert.throws(() => validateConfig(fixture, {}));
});
test("task inputs are validated before persistence", async () => {
  const service = new TaskService({
    enqueue: async () => ({ id: "task" }),
    cancel: async () => {},
  });
  assert.throws(() => service.assign("id", " ", "request"));
  assert.deepEqual(await service.assign("id", "hi", "request"), { id: "task" });
});

test("direct English and Spanish preference statements are recognized", () => {
  assert.equal(
    statedPreference("Recuerda que prefiero tablas."),
    "prefiero tablas.",
  );
  assert.equal(
    statedPreference("I prefer short summaries."),
    "I prefer short summaries.",
  );
  assert.equal(
    statedPreference("Me gusta que uses ejemplos."),
    "Me gusta que uses ejemplos.",
  );
  assert.equal(
    statedPreference("Prefiero las listas. ¿Cómo va la tarea?"),
    "Prefiero las listas.",
  );
  assert.equal(
    statedPreference("A partir de ahora usa listas."),
    "A partir de ahora usa listas.",
  );
  for (const prompt of [
    "Do I prefer tables?",
    "Translate 'I prefer tables'",
    "¿Recuerdas lo de ayer?",
    "Review the ticket",
  ])
    assert.equal(statedPreference(prompt), undefined);
});
