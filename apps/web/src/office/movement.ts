import { floorPlan } from "./layout";

type Point = { x: number; z: number };
type Stop = Point & { parent: string | null };

// The route tree follows the aisle behind each row and the passage along
// the eastern edge of the desks. A visitor stops beside the colleague's chair.
export function walkingRoutes(count: number) {
  const { seats, south, columns } = floorPlan(count);
  const stops = new Map<string, Stop>();
  const put = (id: string, x: number, z: number, parent: string | null) =>
    stops.set(id, { x, z, parent });
  const rows = Math.ceil(count / columns);
  put("arcade", -0.95, 3.67 + south, null);
  put("turn", -0.95, 3.02 + south, "arcade");
  put("terrace", 0.42, 3.02 + south, "turn");
  seats.forEach(({ x, z }, i) => {
    const row = Math.floor(i / columns);
    const aisle = z - 1.45;
    put(
      "hall" + row,
      0.42,
      aisle,
      row + 1 < rows ? "hall" + (row + 1) : "terrace",
    );
    put(
      "lane" + i,
      x + 1.25,
      aisle,
      i % columns < columns - 1 && i + 1 < count
        ? "lane" + (i + 1)
        : "hall" + row,
    );
    put("guest" + i, x + 1.25, z - 0.63, "lane" + i);
    put("desk" + i, x + 0.45, z - 0.63, "guest" + i);
  });
  return stops;
}
type Routes = ReturnType<typeof walkingRoutes>;
export function walker(routes: Routes, slot: number) {
  let at = "desk" + slot,
    goal = at;
  let path: string[] = [];
  const position = { x: routes.get(at)!.x, z: routes.get(at)!.z };
  let heading = -0.46;
  function ancestry(node: string) {
    const result: string[] = [];
    let id: string | null = node;
    while (id !== null) {
      result.push(id);
      id = routes.get(id)!.parent;
    }
    return result;
  }
  return {
    position,
    step(target: string, distance: number, snap: boolean) {
      if (snap) {
        at = goal = target;
        path = [];
        Object.assign(position, { x: routes.get(at)!.x, z: routes.get(at)!.z });
      }
      if (goal !== target) {
        // Complete the current aisle segment before changing direction.
        const next = path[0] ?? at;
        const from = ancestry(next),
          to = ancestry(target);
        while (from.length && to.length && from.at(-1) === to.at(-1)) {
          at = from.pop()!;
          to.pop();
        }
        path = [...from, at, ...to.reverse()];
        goal = target;
      }
      while (path.length) {
        const id = path[0],
          point = routes.get(id)!;
        const dx = point.x - position.x,
          dz = point.z - position.z,
          len = Math.hypot(dx, dz);
        if (len > 0.001) heading = Math.atan2(dx, dz);
        if (len > distance) {
          position.x += (dx * distance) / len;
          position.z += (dz * distance) / len;
          break;
        }
        position.x = point.x;
        position.z = point.z;
        at = id;
        path.shift();
        distance -= len;
      }
      return { walking: path.length > 0, heading };
    },
  };
}
