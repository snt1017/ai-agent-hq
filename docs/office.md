# The 3D office

The workspace opens on an isometric office. The top navigation stays in place across the office, operations desk, agents, connections and activity. On narrow screens, swipe along the navigation row to reach the remaining sections. Drag the room to orbit, scroll or pinch to zoom, or use the camera buttons. Reset view returns to the original angle. Select a character or focus its nameplate and press Enter to open its conversation. On small screens the team list below the room provides the same action.

## Customize the office

Sign in as the director and open **Customize office** beside **New agent**. Set the workspace name, subtitle, office title and wall sign. Select an accent for buttons and navigation, a background color and a paint color for the 3D wall. Upload a PNG, JPEG or WebP logo (up to 8 MB). The browser scales the image to a small PNG for the brand mark and wall sign. The sign, colors and branding also appear on the public sign-in screen.

Each floor starts with four desks. In **Desks per floor**, use the plus and minus buttons or select any number from 1 to 20. Click **Save** to resize the room and apply the changes. Empty desks are visible immediately. The office seats agents in creation order and opens additional floors when needed. Reducing capacity redistributes the team across floors and preserves conversations.

Settings are shared by the workspace and saved to PostgreSQL. Reload another open session to see the latest settings. **Restore defaults** loads the original settings into the form. Click **Save** to apply them or close the form to discard edits.

![A customized studio with twenty workstations and seven example agents](images/custom-office.webp)

## What the characters represent

The office uses the authenticated agent directory. The server reads each agent's latest run. A queued or running job takes precedence, then a paused agent, then a failed or blocked run. Other enabled agents are available. A running agent types at its desk. Reduced-motion mode keeps it still. Nameplates expose the status to screen readers, and the mobile team list displays the status in text.

Task events trigger the same data refresh used by the operations desk. Reloading reconstructs the office from the directory and persisted run state. Opening a character uses the existing conversation and history.

## Change the room

Edit furniture, materials and character meshes in [model.ts](../apps/web/src/office/model.ts). The [scene controller](../apps/web/src/office/scene.ts) owns the Three.js orthographic camera, lighting, picking and resource disposal. The [React view](../apps/web/src/office/office.tsx) owns floors, keyboard controls and translated nameplates. Update the [English dictionary](../apps/web/src/i18n.ts) when changing controls.

We use Three.js so characters and furniture retain depth when the director rotates the room. The renderer loads in a separate browser chunk. When WebGL is unavailable, the view displays a rendered room overview and the same selectable agent names.

Run `./scripts/check` to exercise selection, camera controls, multiple floors, mobile layout and the WebGL fallback in Chromium.

## Movement and conversations

Available agents play a handheld game. One player at a time walks through the aisles to the arcade on the veranda and returns to their desk. These breaks are local animations and make no model calls. A new task takes priority. Paused agents stay seated. With reduced motion enabled, characters hold still poses and the nameplates remain selectable.

To let one agent ask another for help, configure and activate both agents. Open the first agent's conversation, choose the second under **May consult**, enter the task and send it. The default is **Work independently**. With a colleague selected, the first model decides whether to ask a question. It can ask once per task. The colleague receives the question with its own instructions, connection and model. Its answer goes back to the first agent for the final response. Both agents are reserved for the duration of the task. Expand **Consultation with …** in the conversation to read the recorded exchange.

When the worker records a question, the initiating character visits the colleague's chair. Characters on separate floors gesture from their own desks. The speech indicator names the other participant. A completed exchange has a twenty-second visual replay so short calls can be seen. The tooltip then reads **Spoke with …**. Opening the office again uses the persisted timestamps. Failed, blocked and cancelled runs end the interaction.

[Watch the arcade and a desk-side conversation in a staged office](images/office-motion.webp).
