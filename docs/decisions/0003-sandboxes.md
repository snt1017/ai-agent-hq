# ADR 3 · Isolate generated code in local Docker Sandboxes

Accepted design; runner validation requires compatible hardware. Compose hosts the control plane. An authenticated runner on an operator-owned host controls one local microVM per code execution. The agent may start a disposable dependency against the microVM's Docker Engine.

Export an authorized Git revision, scope credentials and network access to the task, collect changes and artifacts, then dispose of the sandbox. Applying changes to a source repository requires director approval. See [runner acceptance](../runtimes.md).

For delegated standard-library Python calculations, an agent-specific grant permits a fresh CPython WebAssembly guest in Wasmtime. This execution class needs no KVM or host Docker socket. The worker checks the executing agent's grant at submission, stores source and output separately from model text, and routes the result to the delegating agent. The microVM path continues to support the worker-wide policy for direct code tasks. [Operator guide](../runtimes.md#grant-python-to-a-colleague-on-a-host-without-kvm).
