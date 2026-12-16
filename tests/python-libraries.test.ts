import assert from "node:assert/strict";
import test from "node:test";
import { pythonLibraryRequest } from "@ai-hq/core";
import {
  resolveWheel,
  wheelBytes,
} from "../packages/platform/src/python-wheels";

test("library declarations require distinct exact pins and preserve a direct director request", () => {
  assert.deepEqual(
    pythonLibraryRequest("# hq-requires: six==1.17.0\n# hq-review: director"),
    { pins: ["six==1.17.0"], director: true },
  );
  for (const value of [
    "six",
    "six>=1",
    "../x==1",
    "git+https://example.test",
    "x==1 x==2",
  ])
    assert.throws(() => pythonLibraryRequest("# hq-requires: " + value));
  assert.equal(pythonLibraryRequest("import math"), undefined);
});

test("external resolution pins a compatible artifact and detects substitution", async (t) => {
  const signal = AbortSignal.timeout(5000);
  const file = {
    filename: "example-1.0-py3-none-any.whl",
    packagetype: "bdist_wheel",
    size: 20,
    yanked: false,
    url: "https://files.pythonhosted.org/packages/ab/example.whl",
    digests: { sha256: "a".repeat(64) },
  };
  const metadata = {
    info: { name: "example", version: "1.0", requires_dist: [] },
    urls: [file],
  };
  t.mock.method(globalThis, "fetch", async (url: string) =>
    url.startsWith("https://pypi.org/")
      ? Response.json(metadata)
      : new Response("changed"),
  );
  const wheel = await resolveWheel("example==1.0", signal);
  await assert.rejects(wheelBytes(wheel, signal), /python_library_integrity/);
  file.yanked = true;
  await assert.rejects(
    resolveWheel("example==1.0", signal),
    /python_library_unsupported/,
  );
});
