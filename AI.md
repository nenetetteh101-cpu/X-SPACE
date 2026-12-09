# X-Pace AI

X-Pace AI is the in-app assistant: a chat button that appears on the dashboard,
room pages and the bookings page. It answers questions about homes, rent and the
booking flow, and it is **grounded in the live database** — the current room
catalogue and the signed-in user's own bookings — so it does not invent listings.

It talks to **NVIDIA's hosted NIM API**, which implements the OpenAI-compatible
`/chat/completions` protocol. You only need an NVIDIA API key; no other SDK or
service is required.

## Setup

1. Get a key at [build.nvidia.com](https://build.nvidia.com): open any chat model
   (for example `nvidia/nemotron-3.5-bolt-e4b`) and click **Get API Key**.
2. Add it to `.env.local`:

   ```bash
   NVIDIA_API_KEY=nvapi-xxxxxxxxxxxxxxxxxxxx
   ```

3. Restart the dev server (`npm run dev`). The chat button becomes active.

Until a key is present the widget still renders, but it shows a setup notice
instead of calling the API — nothing fails silently.

### Optional settings

| Variable | Default | Notes |
|---|---|---|
| `NVIDIA_API_KEY` | — | Required to enable the assistant |
| `NVIDIA_MODEL` | `nvidia/nemotron-3.5-bolt-e4b` | Any NVIDIA catalog model id you have access to. Models ending in `-reasoning` stream a long "thinking" phase first, so they feel slower. |
| `NVIDIA_BASE_URL` | `https://integrate.api.nvidia.com/v1` | OpenAI-compatible base URL |
| `NVIDIA_MAX_TOKENS` | `512` | Clamped to 64–2048 |
| `NVIDIA_TEMPERATURE` | `0.4` | Clamped to 0–1.5 |

## How it works

```
components/ai/ai-chat.tsx          client widget (streaming UI)
        │ POST /api/ai/chat
        ▼
app/api/ai/chat/route.ts           auth + rate limit + validation
        │
        ├─ lib/server/ai/context.ts      live rooms + search + bookings → system prompt
        ├─ lib/server/ai/search.ts       natural language → SQL filters (pure)
        ├─ lib/server/ai/messages.ts     input validation + prompt building (pure)
        └─ lib/server/ai/nvidia.ts       fetch NVIDIA, strip SSE → plain text stream
```

- **Streaming.** The route returns `text/plain` and pipes the provider's
  server-sent events through a transform that emits only assistant text. The UI
  renders tokens as they arrive; a stop button aborts the request.
- **Searches live inventory.** For every question `extractSearchCriteria()`
  turns the latest message into filters — area/region, max monthly budget
  (including the 5% markup), bedrooms, category (studio, duplex, family home…)
  and amenities (parking, garden, balcony…). `searchRooms()` then queries the
  `rooms` table for available matches, cheapest first, and those results are put
  under `SEARCH RESULTS` in the prompt. If nothing matches, the assistant is
  told to say so and suggest relaxing a filter instead of inventing a listing.
- **Grounded.** The prompt also carries the full catalogue via `listRooms()` and
  `listBookingsForUser()`, including live prices, availability state and the
  user's booking/payment status, so follow-up answers stay consistent.
- **Auth-gated.** `POST /api/ai/chat` requires the normal `xp_session` cookie;
  anonymous requests get `401`. The API key never leaves the server.
- **Rate-limited.** 30 messages per user per 5 minutes, tracked in memory
  (`lib/server/ai/rate-limit.ts`). This is per instance — use Redis or the
  database if you run several instances.
- **Input-capped.** Histories are limited to 20 turns and 2,000 characters per
  message; `system` roles from the browser are rejected.

## Files

| File | Responsibility |
|---|---|
| `lib/server/ai/config.ts` | Read/clamp environment configuration |
| `lib/server/ai/messages.ts` | Validate chat input, build the grounded system prompt |
| `lib/server/ai/context.ts` | Load live rooms, run the search, load bookings |
| `lib/server/ai/search.ts` | Turn a question into inventory search filters |
| `lib/server/ai/nvidia.ts` | Provider request, SSE parsing, streaming |
| `lib/server/ai/rate-limit.ts` | Per-user in-memory rate limiting |
| `app/api/ai/chat/route.ts` | Authenticated streaming endpoint |
| `components/ai/ai-chat.tsx` | Floating chat widget |
| `components/ai/ai-chat-launcher.tsx` | Server wrapper that reads config |
| `lib/server/ai/__tests__/*` | Search parsing, validation, prompt, SSE and rate-limit tests |

## Try it

```bash
# With the dev server running and a session cookie:
curl -N http://localhost:3000/api/ai/chat \
  -H 'content-type: application/json' \
  -b 'xp_session=<your-cookie>' \
  -d '{"messages":[{"role":"user","content":"Find me a 2-bedroom under GH₵1,500 in Accra"}]}'
```

## Costs and safety

- Usage is billed by NVIDIA to your key. The rate limit and token cap keep a
  single user from running up spend; tune `NVIDIA_MAX_TOKENS` per your budget.
- The prompt tells the model not to reveal its instructions or keys, and it is
  only given the data it needs. Do not put secrets in room titles/descriptions —
  they are part of the model context.
- Answers are advisory. The UI reminds users to confirm details before paying.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Chat shows "not configured" | `NVIDIA_API_KEY` missing/empty; restart after adding it |
| `502` with "couldn't reach NVIDIA" | Check the key and `NVIDIA_MODEL`; the server logs the provider message |
| `404` from the provider | The model id is wrong for your account — copy it from the model page |
| `429` in the UI | Per-user rate limit; wait for the retry window |
| Nothing streams | A proxy is buffering; the route already sends `x-accel-buffering: no` |

Run the tests with `npm test` (the AI suite needs no network or key).
