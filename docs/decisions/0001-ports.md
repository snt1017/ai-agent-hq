# ADR 1 · Separate inference, runtime and isolation

Accepted. A provider generates output from model input. An agent runtime owns a coding session and emits session or approval events. A sandbox provisions isolation and collects outputs. These responsibilities differ in lifecycle and authentication. Define separate TypeScript ports in the core and keep SDK types inside each adapter.

Ship provider packages in the monorepo. The composition root imports known packages explicitly so a pull request exposes the code and dependency changes. Schema-driven discovery lets API, UI and worker consume the same registration. A new mandatory port member requires a migration note and a passing suite for every adapter.
