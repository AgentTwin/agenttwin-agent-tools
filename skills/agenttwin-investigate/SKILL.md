---
name: agenttwin-investigate
description: Investigate an AgentTwin failed run, derive an application repair from recorded events and assertions, and verify the repair without changing the captured correctness checks. Use when an AgentTwin run fails or break returns a finding and you need the cause and a verified fix.
---

# Investigate an AgentTwin result

Prefer the local MCP `break`, `verify`, `check_receipt` and `agenttwin://` resources when connected. Use the exact local `break` finding ID, never a substituted demo. Read `agenttwin://runs/{runId}` (the part before `/` in that ID) and `details.uri` for omitted evidence. The `run.json` record is not the proof receipt. CLI fallback: read `.agenttwin/runs/<runId>/run.json` and `report.md`, run `agenttwin verify --id <finding-id> --json`, and reproduce with `agenttwin check-receipt <receipt.json> --replay --json`.

Inspect application output, ordered events, initial/final state, assertion expected/actual values, fault activation and source/spec digests. Distinguish an application bug from an unsupported operation, invalid specification, untriggered fault or infrastructure error. Do not infer production provider behavior from a bounded adapter.

With permission to execute the checkout, call `verify` with the exact `id`. Require the same fault to fire, the same mismatch and a reproduced product finding before attributing it to application code. Report `could-not-verify` as blocked. Use `check_receipt` with `file:proofReceipt.path` and `replay:true` to reproduce the verdict.

Name the affected path, observed error, causal evidence, required behavior and exact reproduction call. Patch only the application with user authorization. Never relax assertions or fixtures to obtain green status. Reverify the exact finding ID and replay the new receipt.

A passing receipt is bounded evidence, not independent attestation or a claim of production equivalence. Include limitations and exact output in the report, removing secrets and private records before sharing.
