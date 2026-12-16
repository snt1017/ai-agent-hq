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

Send a task with **May consult → Choose automatically by role** (the default). The assigned model sees the names and roles of active, configured colleagues who are free. It decides whether anyone can help with this task and, if so, sends one question to its chosen colleague. Set descriptive roles in **Agents** to make expertise discoverable. The colleague uses its own connection, model and instructions. The original agent uses the reply to finish the task. Expand **Consultation with …** in the conversation to see the question and response.

Automatic selection can cross floors. Only the assigned agent is reserved at first. If the chosen colleague has become busy, the agent continues independently. You can still select **Work independently** or a specific colleague for an individual task. A named colleague is reserved when the task is submitted.

When the worker records a question, the initiating character visits the colleague's chair. Characters on separate floors gesture from their own desks. The speech indicator names the other participant. A completed exchange has a twenty-second visual replay so short calls can be seen. The tooltip then reads **Spoke with …**. Opening the office again uses the persisted timestamps. Failed, blocked and cancelled runs end the interaction.

[Watch the arcade and a desk-side conversation in a staged office](images/office-motion.webp).

## Long-term preferences

Select an agent and open **Saved preferences** in its conversation. Enter a preference there in any language, or send a direct chat message such as “I prefer short status reports” or “Me gusta que uses listas cortas.” Explicit reminders beginning with “Remember that” or “Recuerda que” also work. Chat recognition checks the opening sentence for English and Spanish preference phrases. Use the form to save longer wording verbatim. The list shows exactly what was saved. Use **Forget** to remove an entry or replace it with an updated preference.

Preferences are stored in PostgreSQL per agent and model connection. Returning to the same connection restores its list. Each list supports 20 entries of up to 500 characters each. Saving takes effect when the task is accepted and survives failed model calls, restarts and backup restoration. The worker includes saved preferences in direct answers and in that agent's answers to colleague questions, independently of recent chat history. Forgetting removes the standing instruction. Past conversations still contain their original messages.

## Attach a file and download a report

Open an agent's conversation and use **Attach files**. Select up to six files totalling 5 MiB, enter a request, and send. For example, attach the [regional sales CSV](examples/regional-sales.csv) and ask Atlas to delegate to Mímir: “Sum sales by region and return an Excel workbook and a bar chart.” Give the executing agent a Python sandbox grant under **Connections**. You can also ask that agent to generate files from a prompt alone.

The conversation keeps the original uploads. After successful execution, each output appears under the executing agent’s Python entry with a download link. Chart images also have previews. The files and their names persist in PostgreSQL across page reloads, restarts and database backups. Downloads require a director session.

Only files from the current task are mounted at `/inputs`. The model receives a list of their names and sizes and can generate code to analyze the bytes inside Python. Printed results can reach the configured model. Attach a file again to use it in a new task. Agents can write up to six regular files totalling 5 MiB under `/outputs`. Each execution gets new directories. Library approval resumes the same task with its original uploads.

The sandbox includes `hq_reports.write_xlsx(path, rows)` for a single-sheet Excel workbook and `hq_reports.bar_chart(path, labels, values, title)` for an SVG chart. Code can also generate other file formats supported by this interpreter. Uploading a file preserves its bytes. Reading a specialized format may require a compatible Python library.
