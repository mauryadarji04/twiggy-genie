# Twiggy Genie

Order food naturally from **any AI assistant** using **MCP (Model Context Protocol)** — backed by a real commerce API, hard server-side safety guardrails, a multi-turn Genie AI agent, a polished Next.js web app, and **Gnani voice + Hinglish** support.

Start with [setup.md](setup.md) for quick local setup, and see [ARCHITECTURE.md](ARCHITECTURE.md) for system design and safety guarantees.

---

## What’s Built

| Layer | Highlights |
| - | - |
| **Database (`packages/database`)** | Neon PostgreSQL + Prisma ORM with 120 restaurants & 3,000 dishes across 6 cities (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`). All money stored as integer **paise**. |
| **Shared (`packages/shared`)** | Zod schemas (`ProfileInput`, `EvalTokenInput`, `SignupInput`, `AddressInput`), Haversine ETA calculation, delivery fee rules, cart hashing, order state machine, and ranked dish/restaurant search helpers. |
| **Guardrails (`packages/guardrails`)** | Diet rules (`veg`, `jain`, `eggetarian`, `nonveg`), allergen blocking (declared + dish-name fallback + case-insensitive normalization), English & Hinglish chat extraction (`no`, `avoid`, `X-free`, Hindi terms), budget parsing, ₹2,000 high-value threshold, and prompt-injection filtering. |
| **Commerce API (`apps/api`)** | Express 5 REST API with bcrypt + HS256 JWT auth, `POST /api/eval/token`, restaurant & dish search, filtered menus, cart CRUD, transactional confirmation flow, background order lifecycle simulator, tracking, cancellation, and SSE order events. |
| **MCP Server (`/mcp`)** | Stateless Streamable HTTP server via `@modelcontextprotocol/sdk` exposing **9 typed tools** (all 8 mandatory + `update_cart_item`) with strict Zod schemas, bearer auth, user isolation, and untrusted-text sanitization. |
| **Genie Agent (`packages/agent`)** | Vercel AI SDK v6 (`streamText`) operating as a real MCP client over `/mcp`. Multi-turn memory, live `view_cart` every turn, OpenRouter (`openrouter/free`) or Google Gemini support, and `place_order` withheld from the model so only code can execute it after explicit confirmation. |
| **Voice & Hinglish (`apps/api/src/voice.ts`)** | Gnani Prisma v3.0 (STT, `hi-IN,en-IN`, `en-IN`, `hi-IN`, `gu-IN`) and Timbre v2.5 (TTS) with server-side caching keyed by voice, language, and text. |
| **Web App (`apps/web`)** | Next.js 15 + React 19 + Tailwind CSS v4 + shadcn/ui-style primitives (`Button`, `Badge`, `Card`, `Input`, `Select`, `Skeleton`, native `Dialog`) + React Bits-style components (`AuroraBackground`, `SpotlightCard`, `ShinyText`, `BlurText`, `AnimatedRupees`) + Framer Motion, light/dark mode, `requestAnimationFrame`-batched SSE streaming, dish recommendation cards, live cart with budget gauge, 5-step order tracker with inline cancel & one-click reorder, Preferences modal, mobile drawers, and voice input/playback. |
| **Evals & Tests (`scripts/`, `tests/`)** | Dataset validator, 20 unit tests (`tests/*.test.ts`), DB integration tests (`tests/integration/api.ts`), and 40-intent evaluation runner (`scripts/run-evals.ts`). |

---

## Project Structure

```text
twiggy-genie/
├── apps/
│   ├── api/                 # Express Commerce API, /mcp server, SSE chat & voice routes
│   │   └── src/
│   │       ├── index.ts     # Server bootstrap, security headers, rate limit, DNS config
│   │       ├── auth.ts      # JWT issuing/verification & requireAuth middleware
│   │       ├── crypto.ts    # bcrypt hashing helpers
│   │       ├── routes.ts    # Auth, /api/eval/token, /api/me & addresses
│   │       ├── commerce.ts  # Restaurants, filtered menus, dishes & Haversine ETA
│   │       ├── orders.ts    # Locked cart, confirmation IDs, high-value HMAC, simulator
│   │       ├── mcp.ts       # 9 MCP tool definitions & output sanitization
│   │       ├── mcpHttp.ts   # Stateless Streamable HTTP transport at /mcp
│   │       ├── chat.ts      # SSE /api/chat, /api/events & OpenRouter/Gemini resolver
│   │       └── voice.ts     # Gnani Prisma STT & Timbre TTS proxy + cache
│   └── web/                 # Next.js 15 Genie web application
│       ├── app/             # page.tsx, layout.tsx, globals.css, api.ts, voice.ts
│       ├── components/      # AuthScreen, ChatMessage, ToolTrace, DishCard, CartPanel,
│       │                    # OrderCard, PreferencesDialog, ThemeToggle
│       │   ├── ui/          # shadcn/ui-style primitives (button, badge, dialog, primitives)
│       │   └── bits/        # Aurora, SpotlightCard, ShinyText, BlurText, AnimatedRupees
│       └── lib/             # utils.ts (constants, helpers) & types.ts
├── packages/
│   ├── agent/               # Multi-turn Genie orchestration (MCP client + streamText)
│   ├── database/            # Prisma schema, client & migrations
│   ├── guardrails/          # Diet, allergen, budget, restaurant, injection & order validators
│   └── shared/              # Zod schemas, ETA/fee/hash math, ranked search helpers
├── data/                    # restaurants.json (120), dishes.json (3,000), intents.json (40)
├── scripts/                 # seed.ts, run-evals.ts
├── tests/                   # Unit tests (*.test.ts) & integration/api.ts
├── evals/                   # Generated eval-results.json & eval-report.md
├── render.yaml              # Render Blueprint for API deployment
├── ARCHITECTURE.md
└── setup.md
```

---

## Local Setup & Run

1. **Prerequisites:** Node.js 22+, a [Neon](https://neon.tech) Postgres database, and either an OpenRouter key (`OPENROUTER_API_KEY`) or a Google AI Studio key (`GEMINI_API_KEY` + `GEMINI_MODEL`). `GNANI_API_KEY` is optional (voice only).
2. **Configure environment:** Copy `.env.example` to `.env` and fill in `DATABASE_URL` (pooled), `DIRECT_URL` (direct), `JWT_SECRET` (32+ chars), and your LLM credentials. Never commit `.env`.
   - When `OPENROUTER_API_KEY` is set, it takes priority over Gemini and uses `LLM_MODEL` (default: `openrouter/free`, which routes to a live free tool-calling model).
   - Fixed free tool-calling OpenRouter models verified live include `google/gemma-4-31b-it:free`, `google/gemma-4-26b-a4b-it:free`, `nvidia/nemotron-3.5-lightning:free`, and `z-ai/glm-5.3:free`.
3. **Install, migrate & seed:**
   ```bash
   npm install
   npm run db:generate
   npm run db:migrate -- --name init
   npm run db:seed
   ```
   Verify `GET http://localhost:4000/health` returns `{"restaurants":120,"dishes":3000}`.
4. **Start dev servers:**
   ```bash
   npm run dev:api   # terminal 1 — http://localhost:4000
   npm run dev:web   # terminal 2 — http://localhost:3000
   ```

---

## Test Token (Automated Evaluation Contract)

`POST /api/eval/token` creates a **real, fresh user**, profile, and central city address on every request (`budget` defaults to `500` rupees when omitted):

```bash
curl -X POST http://localhost:4000/api/eval/token \
  -H 'content-type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

curl http://localhost:4000/api/me -H "authorization: Bearer TOKEN"
```

---

## Commerce API (Bearer Token Required)

| Endpoint | Purpose |
| - | - |
| `GET /api/restaurants` | Filter open restaurants in user’s city by `city`, `q`, `cuisine`, `minRating`, `maxPriceBand`, `maxDistanceKm`, `openOnly`. |
| `GET /api/restaurants/:id` | Restaurant details with Haversine `distanceKm` (`description` is never exposed). |
| `GET /api/restaurants/:id/menu` | Safe filtered menu supporting `q`, `diet`, `maxPrice`, `minRating`, `minSpice`, `maxSpice`, `maxEta`, `allergens`. |
| `GET /api/dishes` | Safe dish search across open restaurants with `maxPrice`, `minSpice`, `maxSpice`, `minRating`, `maxEta`, `diet`, `allergens`, `q`, `cuisine`. |
| `GET /api/dishes/:id` | Single dish details with `safeForYou` and `restaurantOpen` flags. |
| `GET /api/cart` | View active cart, line totals, delivery fee, ETA, guardrail problems, and unknown-allergen warnings. |
| `POST /api/cart/items` | Add `{ dishId, quantity }` (max 20/dish; validates open status, city, diet, allergens, single-restaurant rule). |
| `PATCH /api/cart/items/:id` | Update `{ quantity }` (`0` removes line). |
| `DELETE /api/cart/items/:id` / `DELETE /api/cart` | Remove item or clear cart. |
| `POST /api/orders/preview` | Validate cart (optional `{ maxTotal, excludeAllergens }`) and create a 5-minute single-use `confirmationId`. |
| `POST /api/orders` | Place order with `{ confirmationId, highValueCode? }` atomically under a per-user DB row lock. |
| `GET /api/orders` / `GET /api/orders/:id` | Order history and live order tracking with `events`. |
| `POST /api/orders/:id/cancel` | Cancel eligible orders (`PLACED` or `ACCEPTED`). |
| `GET /api/conversations` / `GET /api/conversations/:id` | Saved chat sessions and message history. |
| `POST /api/chat` | SSE chat stream (`message.delta`, `tool.started`, `tool.completed`, `cart.updated`, `order.preview`, `order.placed`, `error`, `usage`, `message.completed`). |
| `GET /api/events` | SSE stream pushing `order.status_changed` updates. |
| `POST /api/voice/stt` / `POST /api/voice/tts` | Gnani Prisma STT (`audio/wav`, 16 kHz mono) and cached Timbre TTS (`audio/mpeg`). |

**Pricing & ETA defaults:** Delivery fee is `₹25 + ₹5 × ceil(km)`. `ETA = ceil(prepMinutes + (km / TRAVEL_SPEED_KMH) × 60)` (`TRAVEL_SPEED_KMH` defaults to `20`). `ORDER_STEP_SECONDS` (default `30`) paces the order simulator.

---

## MCP Server (`/mcp`)

- **Transport:** Stateless Streamable HTTP (`POST /mcp`)
- **Auth:** `Authorization: Bearer <TOKEN>` (user ID comes strictly from the JWT, never tool arguments)
- **Tools (9):**
  1. `search_restaurants` — Open restaurants with safe dishes; `q` matches dish names (ranked exact phrase → all terms), restaurant name, or cuisine. Supports `city`, `cuisine`, `diet`, `max_price`, `min_rating`, `max_eta`, `spice_level`, `exclude_allergens`.
  2. `get_menu` — Safe menu for a restaurant with optional `q`, `diet`, `max_price`, `exclude_allergens`.
  3. `add_to_cart` — Add dish + quantity with optional `exclude_allergens`.
  4. `update_cart_item` — Update dish quantity (`0` removes).
  5. `view_cart` — Live cart with totals, ETA, warnings, and problems.
  6. `preview_order` — Validates cart (optional `max_total`, `exclude_allergens`) and issues a 5-minute `confirmationId`.
  7. `place_order` — Consumes `confirmation_id` (and `high_value_code` above ₹2,000).
  8. `track_order` — Status, ETA, and event history.
  9. `cancel_order` — Cancels eligible orders (`PLACED` / `ACCEPTED`).

### Connect External MCP Clients
- **MCP Inspector:** Run `npx @modelcontextprotocol/inspector`, choose **Streamable HTTP**, URL `http://localhost:4000/mcp`, header `Authorization: Bearer TOKEN`.
- **Cursor (`mcp.json`):**
  ```json
  {
    "mcpServers": {
      "twiggy": {
        "url": "http://localhost:4000/mcp",
        "headers": { "Authorization": "Bearer TOKEN" }
      }
    }
  }
  ```
- **Claude Desktop (`claude_desktop_config.json`):**
  ```json
  {
    "mcpServers": {
      "twiggy": {
        "command": "npx",
        "args": ["-y", "mcp-remote", "http://localhost:4000/mcp", "--header", "Authorization:${AUTH}"],
        "env": { "AUTH": "Bearer TOKEN" }
      }
    }
  }
  ```

---

## Testing & Evaluations

```bash
npm run data:check         # Validate 120 restaurants & 3,000 dishes
npm test                   # 20 unit tests (no database required)
npx tsc --noEmit           # Type-check API, packages & scripts
npx tsc -p apps/web/tsconfig.json --noEmit
npm run test:integration   # Requires running API & seeded DB
npm run evals              # Run data/intents.json end-to-end (EVAL_LIMIT, EVAL_DELAY_MS)
```

<!--evals-->
Not yet run.
<!--/evals-->

---

## Deployment

1. **Database:** Create a Neon Postgres project, commit `packages/database/prisma/migrations`, and seed once with `npm run db:seed`.
2. **API + MCP (`render.yaml`):** Create a Render Blueprint from `render.yaml`, set `DATABASE_URL`, `DIRECT_URL`, and LLM/Gnani keys (`JWT_SECRET` is auto-generated). Verify `https://<render-host>/health`. Run a **single instance** (chat memory, rate limiter, TTS cache, and order simulator live in-process).
3. **Web App (Vercel):** Import the repo with root directory `apps/web` and set `API_URL` to your Render URL before building.
4. **Remote MCP URL:** `https://<render-host>/mcp`.
