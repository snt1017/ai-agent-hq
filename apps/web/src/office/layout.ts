// Reserve the eastern side for the meeting table and lounge. Extend the desk
// grid west and south as the director adds workstations.
export function floorPlan(count: number) {
  const columns = Math.max(2, Math.ceil(Math.sqrt(count)));
  const rows = Math.max(2, Math.ceil(count / columns));
  const west = (columns - 2) * 3.45;
  const south = (rows - 2) * 3.43;
  const seats = Array.from({ length: count }, (_, i) => ({
    x: -5 - west + (i % columns) * 3.45,
    z: -2.05 + Math.floor(i / columns) * 3.43,
  }));
  return { seats, columns, west, south };
}

// The arcade faces the walkway so its screen and the player remain visible.
export const arcadeHeading = -2.15;
