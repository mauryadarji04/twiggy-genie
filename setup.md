# Twiggy Genie: setup

## 1. What you need
- Node.js 22 or newer
- A [Neon](https://neon.tech) Postgres project
- A Gemini API key and model id from Google AI Studio (for the Genie chat and evals)
- A Gnani API key (only for voice)

The REST API and MCP server work without the Gemini and Gnani keys.

## 2. Configure
Unzip, open a terminal in `twiggy-genie`, and copy `.env.example` to `.env` (`cp .env.example .env`, or `copy .env.example .env` on Windows).

| Variable | Value |
| - | - |
| `DATABASE_URL` | Neon **pooled** connection string (host contains `-pooler`) |
| `DIRECT_URL` | Neon **direct** connection string (used for migrations) |
| `JWT_SECRET` | 32+ random characters: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Key and a current model that supports tool calling |
| `GNANI_API_KEY` | Voice only |
| `PORT`, `TRAVEL_SPEED_KMH`, `ORDER_STEP_SECONDS` | Defaults: 4000, 20, 30 |

Never commit `.env`.

## 3. Install and load data
    npm install
    npm run db:generate
    npm run db:migrate -- --name init
    npm run db:seed

The seed should report 120 restaurants and 3000 dishes.

## 4. Run
    npm run dev:api     # terminal 1, http://localhost:4000/health
    npm run dev:web     # terminal 2, http://localhost:3000

Open the web app, choose "I’m new here", and sign up.

## 5. Get a test token
macOS or Linux:

    curl -X POST http://localhost:4000/api/eval/token -H 'content-type: application/json' \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

Windows PowerShell:

    Invoke-RestMethod -Method Post http://localhost:4000/api/eval/token -ContentType application/json -Body '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

## 6. Connect an MCP client
URL `http://localhost:4000/mcp`, header `Authorization: Bearer TOKEN`.

- Inspector: `npx @modelcontextprotocol/inspector`, transport "Streamable HTTP".
- Cursor and Claude Desktop: see the config examples in `README.md`.

Try `search_restaurants`, `add_to_cart`, `preview_order`, `place_order`, `track_order`.

## 7. Test and evaluate
    npm test                    # no database needed
    npm run test:integration    # API running; writes test users and orders to your database
    npm run evals               # API running, Gemini configured

To run only 3 intents first: `EVAL_LIMIT=3 npm run evals`, or in PowerShell `$env:EVAL_LIMIT=3; npm run evals`.
Set `EVAL_DELAY_MS` if you hit rate limits. Results go to `evals/` and `README.md`.

## 8. Deploy
1. Commit `packages/database/prisma/migrations` and push to a public GitHub repo.
2. Render: create a Blueprint from `render.yaml` and fill in the variables.
3. Seed Neon once with `npm run db:seed`.
4. Vercel: import the repo, set root directory `apps/web`, set `API_URL` to the Render URL.
5. Check `https://<render-host>/health`, then use `https://<render-host>/mcp`.

Run a single API instance.

## Troubleshooting
- `JWT_SECRET must be at least 32 characters`: set it in `.env`.
- `GEMINI_MODEL is not set`: add it and restart the API.
- Voice unavailable: check the API log for the Gnani status code.
- Restaurant is closed or does not deliver: pick an open restaurant in your profile’s city.
