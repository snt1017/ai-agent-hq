import test from "node:test";
import assert from "node:assert/strict";
import { walker, walkingRoutes } from "../apps/web/src/office/movement";
test("agents reach the arcade, a colleague and home on each supported floor", () => {
  for (let count = 1; count <= 20; count++) {
    const routes = walkingRoutes(count);
    for (let slot = 0; slot < count; slot++) {
      const actor = walker(routes, slot);
      for (const target of ["arcade", "guest" + (count - 1), "desk" + slot]) {
        let frames = 0;
        while (actor.step(target, 0.28, false).walking)
          assert.ok(++frames < 400);
        const { x, z } = routes.get(target)!;
        assert.deepEqual(actor.position, { x, z });
      }
      actor.step("arcade", 1, false);
      const before = { ...actor.position };
      actor.step("desk" + slot, 0.1, false);
      assert.ok(
        Math.hypot(actor.position.x - before.x, actor.position.z - before.z) <
          0.101,
      );
      actor.step("desk" + slot, 0, true);
      assert.equal(actor.position.x, routes.get("desk" + slot)!.x);
    }
  }
});
