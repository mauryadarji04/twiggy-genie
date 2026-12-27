# Architecture
Web (Next.js) → Express API → Postgres (Neon). The API also hosts `/mcp` and the Genie agent, which is itself an MCP client of `/mcp`.
REST, MCP and Genie share `apps/api/src/orders.ts` and `packages/guardrails`, so there is one set of rules.

## Why the confirmation id lives in code
A prompt can be ignored or injected. The id is random, single use, expires in 5 minutes, and is bound to user, cart, prices, address and limits. Placement consumes it in a transaction holding a per-user row lock.
Genie's model has no `place_order` tool; code calls it after an exact yes. External MCP clients do get the tool, so there the server cannot prove a human agreed.

## Ask or act
Genie acts when there is enough to search. It asks one question when there is no food preference, or a reference such as "make it two" has nothing to point to. This part is prompt-driven, unlike the safety rules.

## Untrusted data
Restaurant descriptions are never returned by any API or tool. Suspicious names are removed from MCP output.

## Limits
Chat context, TTS cache and rate limits are in memory, and the order simulator is a timer: run one API instance.
`open_hours` is not enforced (`is_open` is). The dataset has no per-dish availability.
