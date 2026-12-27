# Twiggy Genie

Start with [setup.md](setup.md).
Status: Phase 10 (evals, tests, deployment).

## Run
1. Node 22+. Create a Neon project, then `cp .env.example .env` and fill both URLs.
2. `npm install`
3. `npm run db:generate`
4. `npm run db:migrate -- --name init`
5. `npm run db:seed`
6. `npm run dev:api`, then open http://localhost:4000/health (expect 120 and 3000).

## Get a test token
After a schema change run `npm run db:generate` and `npm run db:migrate -- --name auth`.

    curl -X POST http://localhost:4000/api/eval/token -H 'content-type: application/json' \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
    curl http://localhost:4000/api/me -H "authorization: Bearer TOKEN"

## Commerce API (bearer token required)
Set `JWT_SECRET` in `.env`, then run `npm run db:generate && npm run db:migrate -- --name commerce`.
`GET /api/restaurants`, `/api/restaurants/R001`, `/api/restaurants/R001/menu`, `/api/dishes?maxPrice=300&minSpice=3&maxEta=30`, `/api/dishes/D0001`

Choices: results are limited to the user's city. ETA = prep + haversine distance at `TRAVEL_SPEED_KMH`.
Delivery goes to the newest address. "Closed" means `is_open: false`; `open_hours` is not enforced.

## Cart and orders
Migrate with `npm run db:migrate -- --name orders`.
`/api/cart`, `/api/cart/items/:dishId`, `POST /api/orders/preview`, `POST /api/orders {confirmationId, confirmHighValue}`, `/api/orders/:id`, `POST /api/orders/:id/cancel`
Delivery fee is ₹25 + ₹5/km. Cancel is allowed while PLACED or ACCEPTED. `ORDER_STEP_SECONDS` (30) paces the simulator, which needs a long-running server (not serverless).

## MCP server
Endpoint `POST /mcp` (Streamable HTTP, stateless), header `Authorization: Bearer TOKEN` (see "Get a test token"). Migrate with `npm run db:migrate -- --name mcp`.

- Inspector: `npx @modelcontextprotocol/inspector`, choose Streamable HTTP, URL `http://localhost:4000/mcp`, add the header.
- Cursor (`mcp.json`): `{"mcpServers":{"twiggy":{"url":"http://localhost:4000/mcp","headers":{"Authorization":"Bearer TOKEN"}}}}`
- Claude Desktop (`claude_desktop_config.json`): `{"mcpServers":{"twiggy":{"command":"npx","args":["-y","mcp-remote","http://localhost:4000/mcp","--header","Authorization:${AUTH}"],"env":{"AUTH":"Bearer TOKEN"}}}}`

Try: search_restaurants, add_to_cart, preview_order, place_order, track_order.

## Genie chat
Set the two Gemini values in `.env`, then:

    curl -N http://localhost:4000/api/chat -H "authorization: Bearer TOKEN" -H 'content-type: application/json' \
      -d '{"sessionId":"a","message":"spicy vegetarian food under 300"}'

The model has no `place_order` tool: the app calls it only after an explicit yes to the preview (twice above ₹2,000).

## Guardrails (`packages/guardrails`)
Run `npm run db:migrate -- --name guardrails`. Profile diet and allergens are enforced at search, add, update, preview and place. A dish name can block an allergen; an empty allergen list gets a warning, not a safety claim.
A limit passed as `max_total` blocks the order; the profile's default budget only warns. Above ₹2,000 `place_order` first refuses and returns a code. Over plain MCP the server cannot prove a human approved that second step; Genie requires a second yes.

## Web app
Run `npm run dev:api` and, in a second terminal, `npm run dev:web`; open http://localhost:3000. Set `API_URL` for the web app when the API is hosted elsewhere.
Voice uses Gnani Prisma v3.0 (speech to text) and Timbre v2.5 (text to speech). Set `GNANI_API_KEY` in `.env`; it stays on the server. Run `npm run db:migrate -- --name voice`.

## Tests and evals
With the API running: `npm run test:integration`, then `node --env-file=.env --import tsx scripts/run-evals.ts` (or `npm run evals`).

<!--evals-->
Not yet run.
<!--/evals-->

## Deploy
1. Commit `packages/database/prisma/migrations`, push, and create a Render Blueprint from `render.yaml`. Seed once with `npm run db:seed` pointed at Neon.
2. Import the repo in Vercel with root directory `apps/web` and set `API_URL` to the Render URL (before building).
3. MCP URL for clients: `https://<render-host>/mcp`. Check `/health` first.
