import assert from "node:assert/strict";
import {
  wheelBytes,
  resolveWheel,
} from "../packages/platform/src/python-wheels";
import {
  executeWithWheels,
  executeWithFiles,
  wasiPython,
} from "../packages/platform/src/sandbox";

const run = (source: string) =>
  wasiPython.execute(source, AbortSignal.timeout(20000));
const isolated = await run(
  "import os\nfrom math import isqrt\nassert not os.environ.get('ENCRYPTION_KEY')\nassert not os.path.exists('/run/hq-python/runner.sock')\nassert not os.path.exists('/etc/passwd')\nprint(isqrt(49))",
);
assert.deepEqual(isolated, { exitCode: 0, stdout: "7\n", stderr: "" });
assert.notEqual((await run("open('/lib/new-file', 'w')")).exitCode, 0);
const error = await run(
  "import sys\nprint('diagnostic', file=sys.stderr)\nsys.exit(3)",
);
assert.equal(error.exitCode, 3);
assert.equal(error.stderr, "diagnostic\n");
assert.notEqual((await run("while True: pass")).exitCode, 0);
assert.notEqual((await run("print('x' * 65536)")).exitCode, 0);
assert.equal((await run("print(7 * 8)")).stdout, "56\n");
console.log("Offline Python isolation, errors, limits and recovery passed.");

const signal = AbortSignal.timeout(20000);
const wheel = await resolveWheel("six==1.17.0", signal);
const archive = await wheelBytes(wheel, signal);
const libraryResult = await executeWithWheels(
  "import six\nprint(six.__version__)",
  [archive],
  signal,
);
assert.deepEqual(libraryResult, {
  stdout: "1.17.0\n",
  exitCode: 0,
  stderr: "",
});
assert.notEqual((await run("import six")).exitCode, 0);

const fileRun = (source: string) =>
  executeWithFiles(source, [], [], AbortSignal.timeout(20000));
assert.deepEqual(
  (await fileRun("open('/outputs/empty.txt','w').close()")).files,
  [{ name: "empty.txt", data: "" }],
);
assert.deepEqual(
  (
    await fileRun(
      "import os\nassert not os.listdir('/outputs')\nassert not os.listdir('/inputs')",
    )
  ).files,
  [],
);
assert.notEqual(
  (await fileRun("import os\nos.mkdir('/outputs/nested')")).exitCode,
  0,
);
assert.deepEqual(
  (
    await fileRun(
      "open('/outputs/partial.txt','w').close()\nraise RuntimeError('stop')",
    )
  ).files,
  [],
);
