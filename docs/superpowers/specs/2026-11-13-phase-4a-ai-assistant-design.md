# Phase 4a — AI Today assistant design

## Intent

Phase 3c closed the last parity modules. Phase 4 is the new-stack work that the legacy app never had: AI, Razorpay payments, realtime, and queues. We split it into three projects — 4a AI, 4b payments, 4c realtime/queues — because each has different external dependencies and its own exit gate.

4a gives the owner, managers, and front desk a "Today" card on the dashboard: who needs attention today, a short written briefing, and a ready-to-edit message for a member. It is a decision aid, not an agent. It never sends anything, never changes data, and never runs a model-driven query loop.

The deterministic buckets are the product. The LLM only turns precomputed counts and names into prose. If the LLM is unavailable, the card still answers "who today".

## Goals

- Show five exact buckets for the active branch and today: expiring, overdue balance, follow-ups due, unanswered enquiries, inactive active members.
- Merge open `staff_tasks` into the same card when any exist.
- Generate one cached briefing per branch and date, on demand, streamed to the browser.
- Draft renewal, winback, or payment messages for one member, for a human to edit and send.
- Enforce per-user daily quotas and a per-branch monthly budget with a clear error.
- Record every completed generation in `ai_runs`; cache briefings in `ai_insights`.
- Keep contact details and notes out of the model context by default.

## Non-goals

- No chat interface, conversation memory, or model-driven tool loop.
- No automatic sends, payment actions, or writes other than `ai_runs`/`ai_insights`.
- No member-facing assistant; member login does not exist.
- No nightly churn/lead scoring, trainer plan drafting, or pgvector search.
- No admin settings screen for prompts, quotas, or provider keys; configuration is environment.
- No BullMQ or Socket.io work; those are 4c.
- No real AI key is required to build or test. Tests use `AI_PROVIDER=mock`.

## Anti-goals

- A prompt that can query arbitrary data or call services.
- Sending phone, email, address, ID numbers, member notes, or message bodies to a provider by default.
- Blocking the dashboard on a model call.
- A card that silently invents members or amounts not present in the deterministic context.
- A quota bypass that lets a retry loop spend without bound.

## Constraints

- Reuse the existing stack: NestJS, Prisma, Postgres, Redis (`RedisService`), Zod, Next 16, TanStack Query, existing UI primitives.
- No schema migration: `AiRun`, `AiInsight`, `StaffTask`, and the billing models already exist.
- No new runtime dependency: call the provider with `fetch`; parse SSE on the client with `ReadableStream`.
- Follow existing API patterns: session guard, Zod validation pipe, `resolveBranchId`, `ApiError`. The AI audit trail is `ai_runs`; no separate `audit_log` rows are written.
- Existing API and frontend builds must stay green; the full suite must not require a real AI key.
- Dates are `YYYY-MM-DD`, evaluated in the existing Kolkata helpers; money is integer paise.

## Approaches considered

1. **Spec-faithful, on-demand (chosen).** A small `ai` module: deterministic `/ai/today`, streamed `/ai/briefing` cached per branch/day, `/ai/draft-message`, Redis quotas, `ai_runs` audit, provider adapter with `mock` and one real provider. The card ships first value without 4c infrastructure.
2. **Deterministic-only first.** Ship the today card and template drafts with no LLM. Smallest slice, but only half the Phase 4 AI feature and no briefing.
3. **Queue-first.** Pre-generate briefings nightly with BullMQ and poll. Pulls 4c into 4a, adds moving parts, delays the first useful screen.

Approach 1 was chosen because it meets the roadmap and the design spec, keeps the LLM on demand, and leaves queue/realtime work where it belongs.

## Decisions

### Roles

Role strings in the database are exact: `owner`, `manager`, `front_desk`, `trainer`.

| Endpoint | `owner` | `manager` | `front_desk` | `trainer` |
|---|---|---|---|---|
| `GET /api/v1/ai/today` | yes | yes | yes | no |
| `POST /api/v1/ai/briefing` | yes | yes | no | no |
| `POST /api/v1/ai/draft-message` | yes | yes | yes | no |

Role checks are explicit in the service (a small local `requireRole` helper), matching the design spec's table. They are not new permission strings, so a staff permission override cannot widen AI access by accident. Branch scope always comes from `resolveBranchId`.

### `GET /api/v1/ai/today`

No query parameters. The date is always today in Kolkata. Returns counts for the full bucket and up to 8 rows per bucket for display/context:

```ts
type AiTodayResponse = {
  date: string;
  counts: {
    expiring: number;
    overdue_balance: number;
    followups_due: number;
    unanswered_enquiries: number;
    inactive_members: number;
  };
  buckets: {
    expiring: Array<{ client_id: number; name: string; plan_name: string; end_date: string; days_left: number }>;
    overdue_balance: Array<{ client_id: number; name: string; plan_name: string; balance_paise: number; due_date: string | null }>;
    followups_due: Array<{ followup_id: number; client_id: number; name: string; due_date: string; type: string }>;
    unanswered_enquiries: Array<{ enquiry_id: number; client_id: number; name: string; date: string }>;
    inactive_members: Array<{ client_id: number; name: string; plan_name: string; start_date: string; last_attendance: string | null }>;
  };
  tasks: Array<{ id: number; title: string; kind: string; due_date: string | null }>;
  briefing: { text: string; generated_at: string } | null;
};
```

`name` is first name plus last name when present. No phone, email, address, ID, or notes are returned by this endpoint. `briefing` is the cached `ai_insights` row for that branch/date, or `null`. The `tasks` array is empty until a tasks module writes rows; the card hides the section when it is empty.

### Bucket definitions (exact)

- **Expiring**: latest subscription per client with `status = 'active'`, `start_date <= date`, and `end_date` between the date and date + `expiring_days` (default 7, read from the existing `expiring_days` setting). "Latest" means the highest subscription `id` for that client. The dashboard count is per subscription; this bucket is per client, so it can be lower when a client has overlapping active rows.
- **Overdue balance**: subscription `status NOT IN ('cancelled','deleted')`, `balance_paise > 0` where balance is `total_amount_paise - paid - written_off` (reuse the billing include and balance math), and either the latest non-cancelled payment with a `next_due_date` has `next_due_date < date`, or `end_date < date`. "Latest payment" means the highest `payment.id` for that subscription. A brand-new partial payment is a balance due, not overdue until its due date passes.
- **Follow-ups due**: `followups.status = 'open'` and `due_date <= date`.
- **Unanswered enquiry**: `enquiries.status = 'open'`, `enquiries.date <= date - 3 days`, and no follow-up for that enquiry with `status IN ('done','closed')`. The open follow-up created at enquiry time is not contact.
- **Inactive active member**: a client with an active subscription whose `end_date >= date` and `start_date <= date - 10 days`, and no attendance on or after `max(start_date, date - 10 days)`. Never-checked-in clients count once their start date is old enough. `clients.status` is not used.
- **Tasks**: `staff_tasks.status = 'open'` for the branch, due date ascending with nulls last, then id.

Counts come from full queries; list rows are limited to 8 after ordering (expiring by end date, balances by amount, follow-ups/tasks by due date, enquiries by date, inactive by start date). The same rows and counts form the briefing context.

### `POST /api/v1/ai/briefing`

Body `{ refresh?: boolean }`. The date is always today in Kolkata. Response is SSE (`Content-Type: text/event-stream`):

```
data: {"type":"delta","text":"Good morning. "}

data: {"type":"delta","text":"Three members expire this week."}

data: {"type":"done","run_id":42,"cached":false}
```

- The cache row is `ai_insights` with `kind = 'briefing'`, `for_date = today`, and `payload = { text, generated_at }`. `generated_at` comes from the payload, not `created_at`, because an upsert keeps the original `created_at`.
- If the cache row exists and `refresh` is false, emit the cached text as one delta and `done` with `cached: true`, `run_id: null`; no provider call and no quota charge.
- Otherwise reserve quota, call the provider with the deterministic context, stream deltas, accumulate the text, upsert `ai_insights`, insert `ai_runs` with context/output/tokens/latency/status, and emit `done`.
- An error before the stream starts returns a normal API error (`429` quota, `503` provider unavailable). An error after the first delta emits `data: {"type":"error","message":"..."}` and logs the run with `status = 'error'`.
- The client may cancel; the server stops reading the provider stream and logs the run as `cancelled`.

The prompt contains only: branch name, date, counts, up to 8 names/plan/dates/amounts per bucket, and open task titles. Amounts are converted from paise to rupees in the context builder so the model never does scale arithmetic. The context is built from an explicit allowlist, not by passing `serializeSubscription` output (which includes phone and notes). It contains no contact details, notes, or message bodies. The system prompt marks all data as untrusted content to describe, not instructions to follow. There are no tools.

### `POST /api/v1/ai/draft-message`

Body `{ clientId: number; kind: "renewal" | "winback" | "payment" }`. Roles as above.

- Resolve the client in the session branch; 404 otherwise.
- Build a member summary from the client's latest subscription (highest `id`; for `payment`, the latest subscription with an outstanding balance): first name, plan name, start/end dates, balance, payment status, last attendance. A client with no subscription returns `400 AI_NO_SUBSCRIPTION`. No phone, email, address, ID, or notes.
- Use the matching branch template from the `whatsapp_settings` row (`suffix_before_expiry`, `suffix_after_expiry`, `suffix_balance_due`) as tone/context, not as the final text. `renewal` uses `suffix_before_expiry` when the subscription has not ended, otherwise `suffix_after_expiry`; `payment` uses `suffix_balance_due`; `winback` uses the irregular template. Missing keys fall back to the WhatsApp defaults.
- One non-streaming completion. Return `{ text }` and log `ai_runs` with `kind = 'draft'`; the context stores the allowlisted member summary plus `draft_kind`. The text is editable; there is no send endpoint.
- No cache: each draft is a fresh generation and counts against quota.

### Provider adapter

`AiProvider` interface: `stream(prompt, { signal }): AsyncIterable<{ text: string; promptTokens?: number; completionTokens?: number }>` and `complete(prompt)`. Two implementations:

- `mock`: deterministic text built from the context counts (never random), fixed token counts, used by all tests and by default in development.
- `openai`: Chat Completions over `fetch`, configurable `AI_BASE_URL` and `AI_MODEL`.

`AI_PROVIDER=anthropic|google` fails fast with a clear `503 AI_NOT_CONFIGURED` until an adapter is written; adding one is a single file behind the interface. `openai` with no `AI_API_KEY` or `AI_MODEL` is the same runtime `503`. The launch provider is whichever real key the owner supplies; no key is required to build, test, or demo.

### Quotas and budget

- Per-user daily quota: `AI_DAILY_QUOTA` (default 20) generations per user per day. Redis key `ai:quota:<userId>:<date>`, TTL 2 days; the limit follows the user across branches.
- Per-branch monthly budget: `AI_MONTHLY_BUDGET_PAISE` (default 50000). Spend is tracked in Redis key `ai:spend:<branchId>:<YYYY-MM>`, incremented by `Math.round((prompt_tokens * input_price + completion_tokens * output_price) / 1000)` in paise (prices from env, default 0), TTL 35 days.
- Reserve the daily quota atomically before the provider call: `INCR`, then if the result is over the limit `DECR` and return `429`. A provider failure still consumes the reserved unit; there is no refund. This closes the retry-loop hole.
- Order: check the monthly spend, then reserve the daily quota atomically, then call the provider. Exceeding either limit returns `429 AI_QUOTA_EXCEEDED` with the reset period in the message and logs `ai_runs` with `status = 'quota_blocked'`, zero tokens. Spend is added after completion from the actual token counts.
- Cache hits do not consume quota or spend.
- Redis failures fail closed for quota checks with `503 AI_UNAVAILABLE`; the card still renders the deterministic buckets.

### Environment

Add optional variables to `api/src/config/env.ts` and `api/.env.example`:

`AI_PROVIDER=mock|openai|anthropic|google` (default `mock`), `AI_MODEL`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MAX_OUTPUT_TOKENS=400`, `AI_DAILY_QUOTA=20`, `AI_MONTHLY_BUDGET_PAISE=50000`, `AI_INPUT_PRICE_PAISE_PER_1K=0`, `AI_OUTPUT_PRICE_PAISE_PER_1K=0`.

Missing `AI_API_KEY` for a real provider is a runtime `503`, not a boot failure, so the rest of the app and the test suite never depend on a key.

### Frontend

Add one `AiTodayCard` at the top of the dashboard, above the stats cards.

- Server-rendered initial data: the dashboard page already redirects anyone without `billing:read`, so `owner`, `manager`, and `front_desk` reach the card. The page fetches `/ai/today` only for those three exact roles and passes the result as `initialData` (otherwise `null`, and the card is not rendered).
- The card shows five count tiles, the open tasks when present, and the bucket lists (name, plan/date/amount, link to the member). No contact details.
- A cached briefing renders as text with its generated time. Buttons: **Generate** (or **Regenerate**) for `owner`/`manager` only, passed as a `canBrief` prop. While generating, deltas append into the card. Errors render inline; the deterministic buckets remain visible.
- Each bucket row has a **Draft message** action opening a dialog with a kind select, a loading state, the generated text in a textarea, and a Copy button. There is no Send button.
- A small `apiStream` helper in `frontend/src/lib/api.ts` posts JSON with `accept: text/event-stream`, the `x-csrf-token` header, and the existing branch header, yields decoded SSE events, and throws `ApiError` from the JSON body when the response is not ok. It is the only new client plumbing.
- Use existing `Card`, `Button`, `Table`/list, `Dialog`, `Textarea`, `Badge`, `toast` primitives and the existing `formatDate`/`formatINR`.

## Testing and evidence

- `api/test/ai.e2e-spec.ts` with `AI_PROVIDER=mock`:
  - each bucket with a fixture that proves the definition, including the 3-day enquiry rule, the 10-day attendance rule, the latest-subscription rule, and the overdue-vs-due distinction;
  - branch scoping and role denials: `front_desk` briefing 403, `trainer` 403 on all three, `front_desk` allowed on today and draft;
  - cached briefing (no second provider call, no quota spend), refresh, and one `ai_runs` row per generation;
  - context guardrail: `ai_runs.context` contains no phone, email, address, or notes;
  - quota and budget stops return 429 and log `quota_blocked`;
  - draft success, invalid kind 400, cross-branch client 404.
- Frontend: `npm --prefix frontend run typecheck`, lint, and build.
- Full existing suites stay green; no test needs Redis beyond what the suite already uses.
- Browser walkthrough with `AI_PROVIDER=mock`: generate a briefing, reload and see it cached, draft all three kinds, confirm no Send control and no contact details.
- Evidence appended to a Phase 4a evidence file with suite counts and the walkthrough table.

## What is left to the builder

- Exact Prisma queries for the five buckets, including the "latest subscription" and "no attendance since" conditions.
- SSE framing details and cancellation handling.
- The mock provider's exact prose and token counts.
- Card layout, list truncation copy, and dialog copy.
- Bucket list limits beyond the 8 named here, if a smaller list reads better.
- The Phase 4a task breakdown and commits.

## Risks

| Risk | Mitigation |
|---|---|
| Bucket queries disagree with dashboard/billing numbers | Reuse the billing include and balance math; fixture tests for every definition; expiring uses the dashboard's active/start/end conditions with one row per client |
| Model invents members or amounts | Deterministic context is the only source; system prompt forbids invention; the card renders deterministic rows, not model text |
| Contact data leaks to the provider | Context builder has an allowlist and a test asserting no phone/email/notes in `ai_runs.context` |
| Quota retry loop | `INCR` reservation with TTL before the provider call and a hard stop before any spend |
| LLM latency blocks the dashboard | Briefing is on demand and streamed; `/ai/today` is pure Postgres |
| Provider outage | 503 on briefing/draft; the deterministic card still works; cached briefing still renders |
| Redis outage | Quota fails closed with 503; the card keeps working |
| Streaming breaks through the Next rewrite | SSE is a plain streamed POST; verify in the walkthrough; fall back to non-streaming JSON if the proxy buffers |
