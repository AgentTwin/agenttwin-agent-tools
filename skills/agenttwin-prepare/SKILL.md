---
name: agenttwin-prepare
description: Prepare a real repository workflow for AgentTwin testing with explicit invocation, synthetic fixtures, supported provider operations and unchanged correctness checks. Use when a repository has no AgentTwin contract or a workflow needs a tested preparation plan before running.
---

# Prepare an AgentTwin workflow

Prefer local MCP `contract` in the target Git checkout. Review any existing contract before calling: it may execute. For a fresh checkout inspect the draft, `gaps`, and the `contract:missing` gap's schema via `details.uri`. Do not use `auto` (external repair agent) or `batch` (planning only) for this flow. CLI fallback in 0.3.50: `agenttwin contract draft` prints the draft (ports, setup, boot, discovery), `agenttwin contract schema` prints the JSON schema, and `agenttwin contract [--workflow <name>]` verifies an authored `.agenttwin/contract.json`. Episode declaration is MCP-only in 0.3.50; CLI-only setup writes the `episodes` array with the same fields and `expectationSource` into `.agenttwin/contract.json` before verifying.

Start from a real application entry point: follow its imported helpers to external effects. Discovery candidates are static code paths, not confirmed end-to-end workflows. Identify the exact invocation, required environment, dependencies, input and expected outputs. Ignore unrelated utility functions.

When discovery has a usable plan and named ports, call `contract` with `episodes` and the same optional `workflow` selector. Each episode needs a unique `id`, `priority` (money, data-write, messaging or read), HTTP `entry` (`kind:"http"`, `method`, `path`), synthetic `input`, `outcome`, and applicable `faults`. Cover all required ports. Do not send setup, a contract object, credentials or examples. If an operation lacks an adapter, report that blocker rather than connecting to production.

For `outcome`, supply the discovered `port`, state `path`, positive `count`, human-readable `expect`, and `expectationSource:{kind,ref}`. For `request-key`, use `ref:"input.<field>"`, match that supplied value in `where` and set `change:"new"`. For `twin-write`, name the required write and count new records. Cite an independent rule for `business-invariant` or a test/spec for `declared-count`. Never use a run, assumed one or generated placeholder to set the count.

Define expected final state, forbidden effects and preserved records before execution. Obtain missing business requirements from the user rather than guessing success criteria. Review local execution's filesystem and network access. Run the prepared workflow clean, then select a declared fault with the same seed and unchanged assertions. Capture exact commands, exit codes and evidence paths. An untriggered fault is incomplete, not a passing fault test.

`created` is not `verified`. Inspect commands, then call `contract` without episodes to dry-run, and follow the test-workflow skill for `run`, `break`, `verify` and `check_receipt`. Creation refuses existing files. For a required boot overlay, custom twin or existing-contract change, report the precise gap and obtain authorization before any local repair.
