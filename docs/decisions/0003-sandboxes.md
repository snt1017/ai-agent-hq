# ADR 3 · Isolate generated code in local Docker Sandboxes

Accepted design; runner validation requires compatible hardware. Compose hosts the control plane. An authenticated runner on an operator-owned host controls one local microVM per code execution. The agent may start a disposable dependency against the microVM's Docker Engine.

Export an authorized Git revision, scope credentials and network access to the task, collect changes and artifacts, then dispose of the sandbox. Applying changes to a source repository requires director approval. See [runner acceptance](../runtimes.md).
