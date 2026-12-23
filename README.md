# AgentTwin agent tools

AgentTwin runs your real workflow against local digital twins of the services it calls, injects failures such as a timeout after a committed write, and checks whether the final state matches the outcomes you declared.

This repository is the public coding-agent bundle for [AgentTwin](https://agenttwin.si/): four skills, plugin manifests for Claude Code, Cursor and Codex, and configuration for the local `agenttwin` MCP server (execution) and the remote `agenttwin-docs` MCP server (documentation only). MIT licensed.

## Connect your coding agent

The local MCP server speaks stdio and runs in the repository you want to test:

```sh
npx -y agenttwin@latest mcp
```

The client installs below start it for you. Once connected, ask your agent to test a workflow, for example “test the checkout flow for duplicate writes” or “what happens if the refund call times out after it commits?”.

### Claude Code

```sh
/plugin marketplace add AgentTwin/agenttwin-agent-tools
/plugin install agenttwin@agenttwin
```

On Claude Code 2.1.275 or newer the one-step form also works:

```sh
/plugin install agenttwin --marketplace AgentTwin/agenttwin-agent-tools
```

The plugin installs all four skills and configures both MCP servers from `.mcp.json`: the local execution server `agenttwin` and the docs-only `agenttwin-docs`.

### Cursor

In Cursor, open Customize → Plugins, add this repository as a plugin source (`https://github.com/AgentTwin/agenttwin-agent-tools`), and install `agenttwin`. The repository includes `.cursor-plugin/plugin.json`, `.cursor-plugin/marketplace.json` and `.cursor/rules/agenttwin.mdc`.

If your Cursor setup does not use plugin marketplaces, add the execution server directly in `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "agenttwin": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "agenttwin@latest", "mcp"]
    },
    "agenttwin-docs": {
      "type": "http",
      "url": "https://agenttwin.si/mcp/docs"
    }
  }
}
```

### Codex

```sh
codex plugin marketplace add AgentTwin/agenttwin-agent-tools
codex plugin add agenttwin@agenttwin
```

Codex reads `.claude-plugin/marketplace.json` and `plugin.json`, registers the local execution server `agenttwin` and the docs server `agenttwin-docs`, and installs the skills. For MCP only:

```sh
codex mcp add agenttwin -- npx -y agenttwin@latest mcp
codex mcp add agenttwin-docs --url https://agenttwin.si/mcp/docs
```

### Skills only or another MCP client

```sh
npx skills add AgentTwin/agenttwin-agent-tools
```

This installs the four skill files only; it does not install the CLI or run application code. Any MCP client can use the execution server entry from `mcp.json`:

```json
{ "mcpServers": { "agenttwin": { "command": "npx", "args": ["-y", "agenttwin@latest", "mcp"] } } }
```

Start the server in the repository under test. Check that `tools/list` includes `check_receipt` and the `episodes` argument on `contract`; both require `agenttwin` 0.3.50 or newer.

## What the agent can do

The local MCP server gives the agent seven tools: `contract`, `twin`, `run`, `break`, `verify`, `check_receipt` and `list`. The normal loop is:

1. `contract` discovers the repository and its draft ports; on a fresh repo it asks the agent to declare HTTP episodes with synthetic input, declared faults and an independent outcome expectation.
2. `contract` with `episodes` creates `.agenttwin/contract.json` without executing the app; the next `contract` dry-run verifies setup and boot, and can install, build and seed on this machine.
3. `run` passes the clean baseline for a workflow and seed. `break` injects the declared faults on the same source, workflow and seed and returns findings that reproduced on replay.
4. `verify` replays one finding on current code and writes a proof receipt; `check_receipt` with `replay: true` checks and reproduces that receipt’s verdict. `list` gives episode IDs.

With `AGENTTWIN_ALL_TOOLS=1`, the local server also lists advanced repository, hosted-workspace and maintenance tools. The four skills use the seven default tools.

## Example: an agent catches a duplicate write under a fault

This is a real run from `agenttwin@0.3.50` over the local MCP stdio server. The repository was a small Node service whose `POST /buy` calls an HTTP API `orders.test` described by an OpenAPI file; its README says one order must be created per purchase, including retries. The agent connected to the `agenttwin` server, called `contract` to discover the port, then declared one episode (`buy`, `POST /buy`, fault `lost-response`, expected one new order keyed by the request’s `sku`). Response fields below are trimmed to the relevant ones; the finding and receipt are from that one run.

```text
# tools/call contract -> status created, not yet tested
{
  "status": "created",
  "contractVerified": false,
  "next": { "tool": "contract", "requires": "review-setup" }
}

# tools/call contract (no arguments) after reviewing setup -> dry-run verified
{ "status": "verified", "contractVerified": true }

# tools/call run { "workflow": "buy", "seed": "01010101010101010101010101010101" }
{
  "status": "passed",
  "episodes": [{
    "id": "buy",
    "requiredOutcomesMet": true,
    "verifiedOutcome": { "verified": true },
    "checks": [{ "check": "api-0/orders {\"sku\":\"sample\"}", "expected": 1, "observed": 1, "passed": true }]
  }],
  "next": { "tool": "break", "args": { "workflow": "buy", "seed": "01010101010101010101010101010101" } }
}

# tools/call break { "workflow": "buy", "seed": "01010101010101010101010101010101" }
{
  "status": "findings",
  "faults": { "exercised": ["lost-response"], "notExercised": [], "unjudged": [], "inapplicable": [] },
  "findings": [{
    "id": "24a65d62-952d-42df-8160-a5c652710f17/lost-response",
    "kind": "product-finding",
    "fault": "lost-response",
    "description": "buy: lost-response: the app left more effects than declared; check retry and idempotency handling (HTTP 201, expected 1, observed 2)",
    "expected": 1,
    "observed": 2,
    "reproducedOnReplay": true,
    "verify": { "tool": "verify", "arguments": { "id": "24a65d62-952d-42df-8160-a5c652710f17/lost-response" } }
  }],
  "next": { "tool": "verify", "requires": "authorized-code-fix", "reason": "Fix the code yourself with user authorization, then call verify with each finding id." }
}

# tools/call verify { "id": "24a65d62-952d-42df-8160-a5c652710f17/lost-response" }
{
  "id": "24a65d62-952d-42df-8160-a5c652710f17/lost-response",
  "verdict": "still-failing",
  "evidence": {
    "runId": "24a65d62-952d-42df-8160-a5c652710f17",
    "episodeId": "buy",
    "faultId": "lost-response",
    "faultTriggered": true,
    "checks": [{ "check": "api-0/orders {\"sku\":\"sample\"}", "expected": 1, "observed": 2, "passed": false }]
  },
  "proofReceipt": {
    "id": "d085a454-9e70-4032-9999-1d562fe84507",
    "path": ".agenttwin/receipts/d085a454-9e70-4032-9999-1d562fe84507.json",
    "signatureStatus": "unsigned"
  }
}

# tools/call check_receipt { "file": ".agenttwin/receipts/d085a454-9e70-4032-9999-1d562fe84507.json", "replay": true }
{
  "result": "valid",
  "valid": true,
  "signatureStatus": "unsigned",
  "replayed": {
    "verdict": "still-failing",
    "detail": "The fault (lost-response) fired again and the episode still fails."
  }
}
```

In that run, `lost-response` made the orders call commit and then lose its reply. The service retried without an idempotency key, so the twin held two orders against a declared count of one. In a follow-up run of the same fixture, after an authorized change adding one idempotency key to the retry, calling `verify` with the finding ID returned `verdict: "fixed"` and `check_receipt` with `replay: true` returned `valid: true` with `replayed.verdict: "fixed"`.

## The same test with the CLI by hand

The sample workflow shows the same fault-and-catch flow without an agent. No account or API key is needed:

```sh
npx agenttwin@0.3.50 example --out ./agenttwin-example
cd agenttwin-example
npx agenttwin@0.3.50 run --file agenttwin.world.json --seed 00000000000000000000000000000001
npx agenttwin@0.3.50 run --file agenttwin.world.json --seed 00000000000000000000000000000001 --fault timeout-after-write
```

The first run exits 0 with `PASSED: support_workflow (2/2 checks)`. The faulted run exits 1; actual output from `agenttwin@0.3.50` (trimmed to the verdict, fault, checks and finding):

```text
FAILED: support_workflow (1/2 checks passed) · manifest a6873870a130994e

  Injected fault: Crm tickets: the service saved the write, then its reply was lost
  Likely cause: Your code retried after the lost reply without an idempotency key, so the service applied the write a second time.
  FAIL Crm tickets: expected 1, found 2 (the same write happened twice)
  PASS Slack messages where channel=C_SUPPORT: 1 as expected
  FINDING Your agent created the same crm ticket twice when crm timed out after saving the write (impact: 1 occurrence: the same record exists twice downstream)
```

For a repository that already has `.agenttwin/contract.json`, the CLI equivalents of the MCP loop are `npx agenttwin@0.3.50 contract`, `list`, `run --workflow <id> --seed <hex>`, `break --workflow <id> --seed <hex>`, `verify --id <finding-id>` and `check-receipt <receipt.json> --replay --json`.

## Local execution MCP and documentation MCP

| Server | Where it runs | Tools | Access |
| --- | --- | --- | --- |
| `agenttwin` (execution) | Local stdio: `npx -y agenttwin@latest mcp` | `contract`, `twin`, `run`, `break`, `verify`, `check_receipt`, `list` | Reads the current checkout, can install, build, seed and boot code on this machine, and writes `.agenttwin/contract.json`, runs and receipts. No hosted account needed. |
| `agenttwin-docs` (documentation) | Remote streamable HTTP: `https://agenttwin.si/mcp/docs` | `search_docs`, `read_doc`, `list_docs`, `lookup_cli_command`, `get_provider_operations` | Public documentation only. No credentials, customer data, repository access or execution. |

Both servers are configured in `.mcp.json`, `mcp.json` and the plugin manifests, with `agenttwin` as the execution server. Remote docs can explain schemas and supported operations, but only the local server can inspect or test your repository.

## Skills

The skills prefer the local MCP tools when `agenttwin` is connected and fall back to the `agenttwin@0.3.50` CLI when it is not. Each skill names the CLI fallback it can use.

| Skill | Use it when |
| --- | --- |
| [agenttwin-test-workflow](skills/agenttwin-test-workflow/SKILL.md) | You want the default end-to-end loop: declare outcomes, pass the clean baseline, inject declared faults, replay findings and verify a fix. Start here for workflow testing, retry/timeout checks and duplicate-write checks. |
| [agenttwin-prepare](skills/agenttwin-prepare/SKILL.md) | A repository has no contract, or `contract` returns gaps: choose a real entry point, define synthetic inputs, map supported operations and declare independent outcome checks. |
| [agenttwin-investigate](skills/agenttwin-investigate/SKILL.md) | An AgentTwin run failed or `break` returned a finding: inspect events and checks, separate an application bug from an unsupported operation, invalid spec, untriggered fault or infrastructure error, and verify an authorized repair. |
| [agenttwin-replay](skills/agenttwin-replay/SKILL.md) | You need to check a proof receipt, replay its verdict on current code, inspect its signature status, or tell a reproduced failure from a verified repair. |

`AGENTS.md` holds the same short guidance for coding agents; `.cursor/rules/agenttwin.mdc` is an optional Cursor rule. All four skills target `agenttwin` 0.3.50 or newer.

## Pull request gate

Use [AgentTwin/agenttwin-action](https://github.com/AgentTwin/agenttwin-action) to run AgentTwin on pull requests. Its `mode: gate` runs affected contract episodes, declared faults and permanent regression checks and writes a proof receipt; `mode: run` is the older single-workflow check. The CLI can also generate a workflow with `npx agenttwin check install`; see the action README for the current workflow file and gate rules.

## Limits

- Local execution is not a filesystem or network sandbox. Review application code, fixtures and the exact setup, boot and seed commands before running. Docker (`--runtime docker`) isolates Node HTTP workflows but is not the default, and some preparation steps still run on the host.
- Twins implement the supported operations listed in [operation contracts](https://agenttwin.si/docs/provider-operations.md). Unsupported operations block or return errors; discovery alone does not make a workflow runnable. A pass means the declared checks held under the faults tested, not a production replica or provider parity.
- The plugin and MCP path do not add a human approval prompt. Creating a contract from `episodes` does not execute the app, but the next `contract` dry-run can install dependencies, build, seed and boot it. Ask before running untrusted commands or editing source, and keep the declared checks unchanged.
- Receipts are unsigned unless signing is configured. `signed` alone does not establish origin without a pinned public key. A replayed failure is a reproduced failure, not a passing workflow.
- `npx agenttwin@latest` resolves at run time. Pin a version in CI and when you need to reproduce the output above. Older CLI versions lack `check_receipt` and the `episodes` argument used by these skills.

## Maintained references

- [Developer portal](https://agenttwin.si/developers/)
- [What AgentTwin does](https://agenttwin.si/what-is-agenttwin/)
- [Local MCP guide](https://agenttwin.si/docs/mcp.md) and [preparation guide](https://agenttwin.si/docs/preparation.md)
- [Quick start](https://agenttwin.si/docs/quickstart.md) and [sample walkthrough](https://agenttwin.si/docs/example.md)
- [CLI reference](https://agenttwin.si/docs/cli.md), [authentication](https://agenttwin.si/auth.md) and [API policy](https://agenttwin.si/api-policy/)
- [Operation contracts](https://agenttwin.si/docs/provider-operations.md) and [synthetic sandbox](https://agenttwin.si/sandbox/)
- [Agent index](https://agenttwin.si/llms.txt)
