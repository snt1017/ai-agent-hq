# The 3D office

The workspace opens on an isometric office. Drag the room to orbit, scroll or pinch to zoom, or use the camera buttons. Reset view returns to the original angle. Select a character or focus its nameplate and press Enter to open its conversation. On small screens the team list below the room provides the same action.

Each floor has four desks. Creating a fifth agent opens a second floor in the floor selector. Agents are seated in creation order. An empty desk is available for the next agent. Before login the office preview contains only the furniture.

## What the characters represent

The office uses the authenticated agent directory. The server reads each agent's latest run. A queued or running job takes precedence, then a paused agent, then a failed or blocked run. Other enabled agents are available. A running agent types at its desk. Reduced-motion mode keeps it still. Nameplates expose the status to screen readers, and the mobile team list displays the status in text.

Task events trigger the same data refresh used by the operations desk. Reloading reconstructs the office from the directory and persisted run state. Opening a character uses the existing conversation and history.

## Change the room

Edit furniture, materials and character meshes in [model.ts](../apps/web/src/office/model.ts). The [scene controller](../apps/web/src/office/scene.ts) owns the Three.js orthographic camera, lighting, picking and resource disposal. The [React view](../apps/web/src/office/office.tsx) owns floors, keyboard controls and translated nameplates. Update the [English dictionary](../apps/web/src/i18n.ts) when changing controls.

We use Three.js so characters and furniture retain depth when the director rotates the room. The renderer loads in a separate browser chunk. When WebGL is unavailable, the view displays a rendered room overview and the same selectable agent names.

Run `./scripts/check` to exercise selection, camera controls, multiple floors, mobile layout and the WebGL fallback in Chromium.
