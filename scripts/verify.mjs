import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import ts from "typescript";
const skip = new Set([
  ".git",
  "node_modules",
  "dist",
  ".turbo",
  ".agents",
  ".codex",
  ".aws",
  "test-results",
  ".artifacts",
]);
function* files(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    const f = join(dir, e.name);
    if (e.isDirectory()) yield* files(f);
    else yield f;
  }
}
for (const f of files(".")) {
  if (f.startsWith("packages/core/") && f.endsWith(".ts")) {
    const source = ts.createSourceFile(
      f,
      readFileSync(f, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    function inspect(node) {
      const spec =
        node.moduleSpecifier ??
        (ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          node.expression.getText(source) === "require")
          ? node.arguments[0]
          : null);
      if (
        spec &&
        (!ts.isStringLiteral(spec) ||
          !spec.text.startsWith(".") ||
          !resolve(dirname(f), spec.text).startsWith(
            resolve("packages/core") + "/",
          ))
      )
        throw new Error(
          "Forbidden dependency in " + f + ": " + spec.getText(source),
        );
      ts.forEachChild(node, inspect);
    }
    inspect(source);
  }
  if (f.endsWith(".md")) {
    for (const match of readFileSync(f, "utf8").matchAll(
      /\[[^\]]*\]\(([^)\s]+)\)/g,
    )) {
      const target = match[1].split("#")[0];
      if (
        target &&
        !/^(?:[a-z]+:|\/)/i.test(target) &&
        !existsSync(resolve(dirname(f), decodeURIComponent(target)))
      )
        throw new Error(f + " links to missing " + target);
    }
  }
}
console.log("Core boundaries and local documentation links passed.");
