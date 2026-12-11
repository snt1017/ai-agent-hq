# ADR 2 · Durable runs before queue delivery

Accepted. Commit task, queued run and initial event together in PostgreSQL. Dispatch committed rows to BullMQ under the run ID. Claim using a conditional state transition before external inference. Limit concurrent conversation writes to one active task per agent.

Infrastructure retries can re-deliver an ID. Only a queued run may begin inference. If the worker loses its lease after dispatch, persist an uncertain outcome and require review. An operator can use the partial response to decide whether to submit a new request. API keys, raw SDK errors and model inputs stay out of worker logs.
