# Architecture

Twiggy Genie separates **AI reasoning**, **MCP tool access**, and **commerce safety rules** into three clear layers so that no model, prompt injection, or external MCP client can bypass dietary, allergen, budget, or confirmation checks.

## System Overview

```text
┌──────────────────────────────────────────────────────────┐
│  Clients                                                 │
│  • Next.js 15 Genie Web App (Chat, Voice, Cart, Orders)  │
│  • External MCP Clients (Claude, Cursor, MCP Inspector)  │
└────────────────────────────┬─────────────────────────────┘
                             │ HTTPS / SSE / Streamable HTTP
                             ▼
┌──────────────────────────────────────────────────────────┐
│  apps/api (Express 5 — Single Process)                   │
│  ├── /api/chat      → Genie Agent (packages/agent)       │
│  │                    connects as an MCP client to /mcp  │
│  ├── /api/voice/*   → Gnani Prisma STT & Timbre TTS      │
│  ├── /api/events    → SSE order status stream            │
│  ├── /api/*         → Twiggy Commerce REST API           │
│  └── /mcp           → Stateless MCP Server (9 tools)     │
└────────────────────────────┬─────────────────────────────┘
                             │ Shared enforcement layer
                             ▼
┌──────────────────────────────────────────────────────────┐
│  apps/api/src/orders.ts + packages/guardrails            │
│  Diet · Allergen · Budget · ₹2,000 Gate · Open Check ·   │
│  Injection Filter · Row-Locked Confirmation & Simulator  │
└────────────────────────────┬─────────────────────────────┘
                             │ Prisma ORM
                             ▼
┌──────────────────────────────────────────────────────────┐
│  Neon PostgreSQL (packages/database)                     │
│  Users · Profiles · Addresses · Restaurants · Dishes ·   │
│  Carts · Confirmations · Orders · OrderEvents · Chats    │
└──────────────────────────────────────────────────────────┘
```

REST routes, external MCP calls, and the Genie web agent all converge on `apps/api/src/orders.ts` and `packages/guardrails`, guaranteeing a single source of truth for validation and pricing.

---

## Layer Responsibilities

### 1. LLM & Agent Layer (`packages/agent`, `apps/api/src/chat.ts`)
- Built with Vercel AI SDK v6 (`streamText` + `dynamicTool` + `stepCountIs(10)`).
- Supports **OpenRouter** via `openrouter.chat(modelId)` (Chat Completions API, default `openrouter/free`) with priority over **Google Gemini** (`GEMINI_API_KEY` + `GEMINI_MODEL`).
- Fetches the live cart (`view_cart`) on every turn rather than trusting conversation memory.
- Extracts explicit chat budgets (`statedBudget`) and allergens (`statedAllergens`) in **English and Hinglish** (including `X-free`, `avoid`, `no`, and Hindi phrases) and merges them additively with the user's profile—chat text can only tighten restrictions, never relax them.
- Flattens JSON Schema `$ref`/`$defs` from MCP tool definitions for broad provider compatibility.
- **Ask vs. act:** Acts immediately when there is enough information to search (passing dish/restaurant names in `q`). Asks one short clarifying question when intent is ambiguous (e.g., `"something nice"` or `"make it two"` with an empty cart).

### 2. MCP Server Layer (`apps/api/src/mcp.ts`, `apps/api/src/mcpHttp.ts`)
- Exposes a **stateless Streamable HTTP** server at `POST /mcp`: a fresh `McpServer` and transport are created per request and closed on response close so state can never leak across users.
- Authenticates every request with `Authorization: Bearer <JWT>`. Identity (`userId`) is taken exclusively from `res.locals.userId`; no tool accepts a `userId` parameter.
- Registers 9 tools (`search_restaurants`, `get_menu`, `add_to_cart`, `update_cart_item`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) with strict Zod input and output schemas.
- `search_restaurants` and `get_menu` filter safely first, then rank matches via `filterRestaurantsByQuery` / `filterDishesByQuery` in `packages/shared/src/commerce.ts` (exact phrase → all query terms across dish name, restaurant name, and cuisine).
- Strips `description` from all database results and runs `cleanText()` over `name`, `restaurantName`, and `cuisine` before returning structured output.

### 3. Commerce & Safety Layer (`apps/api/src/orders.ts`, `apps/api/src/commerce.ts`, `packages/guardrails`)
- **Single-transaction row locking:** Cart mutations, previews, and order placement run inside `prisma.$transaction` holding `SELECT id FROM "User" WHERE id = $1 FOR UPDATE`, passing the transaction client `tx` into `context(userId, tx)` so concurrent edits cannot interleave or read stale data.
- **Confirmation IDs in backend code:**
  - `preview_order` revalidates restaurant status, city delivery match, diet, allergens, and optional `max_total`, then creates a random 24-byte `base64url` confirmation bound to `userId`, `cartId`, `cartHash` (dish IDs, quantities, current DB prices, address ID, total paise), `maxTotalPaise`, `excludeAllergens`, and a 5-minute TTL.
  - Any cart edit drops open confirmations.
  - `place_order` atomically consumes the confirmation (`usedAt` update guarded by `usedAt: null` and `expiresAt > now()`), recomputes the quote from live DB prices, verifies `cartHash`, and re-runs all guardrails before creating the order.
- **₹2,000 high-value gate:** Orders above `200_000` paise require a second confirmation carrying an HMAC-SHA256 `high_value_code` tied to `(confirmationId, totalPaise)` and `JWT_SECRET`.
  - In **Genie chat**, the model has **no `place_order` tool**; code calls `place_order` only after an explicit `isYes()` reply (twice above ₹2,000).
  - Over **external MCP**, clients do receive `place_order`, so the backend enforces the two-step refusal/code contract even though it cannot verify a human saw the prompt.
- **Allergens & diet:**
  - `veg`, `jain` (`jainFriendly === true`), `eggetarian`, `nonveg` enforced at search, menu, add, update, preview, and place.
  - Allergens are canonicalized case-insensitively and checked against both declared `dish.allergens` and dish-name keyword heuristics (`paneer`, `butter`, `kaju`, `prawn`, `naan`, etc.).
  - Dishes with an empty `allergens` array trigger a conservative warning when a user has active allergen restrictions instead of claiming they are guaranteed safe.
- **Money & ETA:** All prices, fees, and totals use integer **paise**. Delivery fee is `₹25 + ₹5 × ceil(km)`. `ETA = ceil(prepMinutes + (km / TRAVEL_SPEED_KMH) × 60)`.

---

## Frontend Architecture (`apps/web`)

- **Framework:** Next.js 15 App Router, React 19, Tailwind CSS v4, TypeScript.
- **Component system:**
  - `components/ui/`: shadcn/ui-style primitives (`button`, `badge`, `primitives`, native `<dialog>`).
  - `components/bits/`: GPU-composited visual enhancements (`AuroraBackground`, `SpotlightCard` via CSS variables for zero re-renders on pointer move, `ShinyText`, `BlurText`, `AnimatedRupees`).
  - Feature components: `AuthScreen`, `ChatMessage` (safe inline markdown without `dangerouslySetInnerHTML`), `ToolTrace`, `DishCard`, `CartPanel` (live budget progress bar), `OrderCard` (5-step lifecycle bar + inline cancel confirmation), `PreferencesDialog`, `ThemeToggle`.
- **Smoothness & Accessibility:**
  - `MotionConfig reducedMotion="user"` respects OS motion settings alongside CSS `@media (prefers-reduced-motion)` rules.
  - `requestAnimationFrame`-batched SSE token streaming keeps rendering smooth during fast LLM output.
  - Smart auto-scroll stays locked to the bottom only when the user hasn't scrolled up, paired with a floating **Latest** button.
  - `color-scheme: light dark` with `light-dark()` tokens, `@custom-variant dark`, and a pre-paint script prevent theme flash.
  - `dvh` layout sizing, `scrollbar-gutter: stable`, `overscroll-behavior: contain`, and native `<dialog>` modals for mobile drawers and preferences avoid scroll chaining and blocking browser `prompt()`/`confirm()` popups.
  - Reordering re-adds items through `/api/cart/items`, so all server-side guardrails re-run.

---

## Voice Pipeline (Gnani)

1. Browser records audio and converts WebM to **16 kHz mono WAV** (`apps/web/app/voice.ts`).
2. `POST /api/voice/stt` validates non-empty `audio/wav` bodies and forwards audio to Gnani **Prisma v3.0** (`https://api.vachana.ai/stt/v3`) with `GNANI_API_KEY` kept strictly server-side.
3. The transcript enters the **exact same** `/api/chat` → Genie agent → `/mcp` → guardrails pipeline as typed text (voice confirmations still pass `isYes()` and the ₹2,000 double-confirmation check).
4. `POST /api/voice/tts` synthesizes replies via Gnani **Timbre v2.5** and caches MP3 buffers in memory keyed by `(voice, language, text)`. The browser revokes object URLs after playback.

---

## Operational Limits & Deployment Notes

- **Single API instance:** Active chat session objects (including pending confirmations), in-memory rate limits (60 req/min/IP on `/api/auth` & `/api/eval`), TTS cache (max 100 entries), and the order lifecycle simulator (`setInterval` with exponential backoff on DB errors) run in-process.
- **Availability:** `is_open` is enforced across search, cart, preview, and placement; `open_hours` strings are stored but not enforced. The dataset has no per-dish availability flag.
- **Untrusted data:** Restaurant `description` fields in the dataset contain prompt injections (6 detected by `packages/guardrails/injection-filter.ts`). They are never exposed through REST or MCP endpoints.
- **DNS override:** Outside production, `apps/api/src/index.ts` optionally applies `DNS_SERVERS` (default `8.8.8.8,8.8.4.4`) with `ipv4first` ordering to handle restrictive ISP DNS servers resolving `*.neon.tech`.
