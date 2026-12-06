# API reference (demo)

Base URL: `http://127.0.0.1:8000`.

## Authentication

The MVP now has local email/password auth with opaque Bearer sessions. Public
endpoints (`/api/auth/register`, `/api/auth/login`, `/api/auth/demo-login`) need
no token. Every other `/api/*` route expects:

```
Authorization: Bearer <token>
```

`X-User-Id` remains a legacy demo fallback when `DEMO_MODE=true` and **no**
Authorization header is supplied. Invalid/revoked tokens are rejected with 401.

Seeded accounts all use password `demo1234`:

| Email | User | Role |
|---|---|---|
| nino@family.ge | `usr_nino` | owner / approver |
| giorgi@family.ge | `usr_giorgi` | adult / approver |
| mariam@family.ge | `usr_mariam` | adult |
| luka@family.ge | `usr_luka` | child |
| other@family.ge | `usr_other` | other family owner |

Errors use FastAPI's shape; domain errors put a code and Georgian message in
`detail`:

```json
{"detail": {"code": "not_authorized", "message_ka": "…"}}
```

## Auth

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/api/auth/register` | `{full_name, email, password, family_name?, city?}` | creates family + owner + session |
| POST | `/api/auth/login` | `{email, password}` | returns `{token, user, family}` |
| POST | `/api/auth/demo-login` | — | demo user session (DEMO_MODE only) |
| POST | `/api/auth/logout` | — | revokes current Bearer session |
| GET | `/api/auth/me` | — | current user, family, role |

## Bootstrap & dashboard

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | `{ok, app, environment, llm_configured, tbc_configured, mcp_transport, sandbox}` |
| GET | `/api/bootstrap` | family, identity, budget, policy bundle, merchants, demo flags, LLM status, providers, MCP transport |
| GET | `/api/dashboard` | aggregates, spend chart, recent orders, data note |
| GET | `/api/metrics` | scoped counts, sandbox flag, blocked events |

## TBC sandbox hub & plans

| Method | Path | Notes |
|---|---|---|
| GET | `/api/tbc/overview` | cards, TBC mode, partners, payment history, subscription, budget |
| GET | `/api/tbc/cards` | sandbox cards (only last4 stored) |
| POST | `/api/tbc/cards` | `{holder_name, pan, expiry_month, expiry_year, make_default?}` — approver only |
| POST | `/api/tbc/cards/{id}/default` | make default |
| DELETE | `/api/tbc/cards/{id}` | remove |
| GET | `/api/tbc/partners` | TBC partner / verified merchant list |
| GET | `/api/tbc/history` | transactions + per-merchant purchase frequency |
| GET | `/api/tbc/shortfall?amount=` | budget shortfall and suggested family split |
| GET | `/api/plans` | plan catalog + current subscription |
| POST | `/api/plans/{plan_id}/subscribe` | owner only; sandbox billing, `charged: false` |

No real card data is stored: the server keeps only brand + last four digits.
Real TBC Checkout remains disabled until merchant credentials are configured.

## Family

| Method | Path | Notes |
|---|---|---|
| GET | `/api/family` | members + roles |
| GET | `/api/family/memory` | recurring estimates, category frequency, privacy note |
| GET | `/api/family/history` | purchase history |
| PUT | `/api/family/policy` | owner-only; `{policy, preferences}` |
| GET | `/api/family/bank-insights` | synthetic bank insight demo |
| POST | `/api/family/synthetic-bank/import` | demo import |
| POST/GET | `/api/money-requests` | family money request demo |
| POST | `/api/money-requests/{id}/resolve` | `{action: approve|decline}` |

## Merchants & baskets

| Method | Path | Notes |
|---|---|---|
| GET | `/api/merchants` | list |
| GET | `/api/merchants/{id}` | detail |
| GET | `/api/products?query=` | search |
| GET | `/api/products/{id}` | `{product, offers}` |
| GET | `/api/baskets/latest` | `{basket, options, run}` |
| GET | `/api/baskets/{id}` | one basket |

Basket item fields include `notes_ka`, `alternatives` (merchant name, price,
verification), `is_estimate`. Prices are DEMO.

## Agent

| Method | Path | Notes |
|---|---|---|
| POST | `/api/agent/runs` | `{message}` → `{run}` (blocking) |
| POST | `/api/agent/runs/stream` | SSE: `{"type":"step",...}` then `{"type":"result","run":...}` |
| GET | `/api/agent/runs?limit=` | recent runs |
| GET | `/api/agent/runs/{id}` | one run |

`run.planner` is `llm` or `deterministic-fallback`; `run.transport_notes` records
MCP fallback honestly.

## Orders, approval, payments

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/api/orders` | — | scoped list |
| GET | `/api/orders/{id}` | — | order, items, transactions, tracking, issues, refunds |
| POST | `/api/orders/{id}/approve` | `{expected_total, basket_id, note, provider?}` | approver only; stale basket → 409 `basket_changed`; `provider` defaults to `mock` |
| POST | `/api/orders/{id}/reject` | `{note}` | approver only |
| POST | `/api/orders/{id}/pay` | `{provider?: "mock"\|"tbc"}` | duplicate-safe; UNKNOWN requires verify; TBC fails closed when unconfigured |
| POST | `/api/orders/{id}/verify-status` | — | resolves `unknown` |
| POST | `/api/orders/{id}/simulate-delivery?scenario=missing|late|normal` | — | sandbox simulation |
| POST | `/api/orders/{id}/report-issue` | `{kind, description, affected_item?, evidence?}` | user claim, not auto-refunded |
| POST | `/api/orders/{id}/evidence` | evidence object | may upgrade confidence |
| POST | `/api/orders/{id}/refund` | `{amount?, reason?}` | sandbox, provider-confirmed |
| GET | `/api/transactions` | — | scoped |
| GET | `/api/refunds` | — | scoped |
| POST | `/api/payments/reconcile` | — | reconcile `unknown`/`processing` |
| POST | `/api/payments/transactions/{id}/mock-callback` | — | dev-only callback trigger |

## Security

| Method | Path | Notes |
|---|---|---|
| GET | `/api/security/audit?limit=` | scoped audit entries |
| GET | `/api/security/summary` | chain `{entries, valid, first_broken_seq, broken_sequences, checked_at}`, rule catalog, providers, counts |
| POST | `/api/security/test-injection` | `{text}` → `{detected, matches, authority_claims, treated_as, policy_changed}` |

## Demo control

| Method | Path | Notes |
|---|---|---|
| GET | `/api/demo/flags` | array of `{key, enabled, description_ka, target}` |
| PUT | `/api/demo/flags/{key}` | `{enabled}` — audited |
| POST | `/api/demo/reset` | owner-only; drop + reseed |

## Webhooks

| Method | Path | Notes |
|---|---|---|
| POST | `/api/webhooks/payments/mock` | HMAC `x-mock-signature: sha256=…` over raw body; idempotent by `event_id` |
| POST | `/api/webhooks/payments/tbc` | only meaningful when TBC is configured |

Webhook body:

```json
{
  "event_id": "evt_…",
  "provider": "mock",
  "transaction_ref": "mock_…",
  "status": "succeeded|failed|refunded|cancelled",
  "amount": 110.58,
  "currency": "GEL",
  "sandbox": true
}
```

## Example: run and approve

```powershell
$h = @{ "X-User-Id" = "usr_nino"; "Content-Type" = "application/json" }
$run = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/agent/runs -Headers $h `
  -Body (@{ message = "ოჯახის ყოველკვირეული შესყიდვა - ბიუჯეტი 250 ლარი" } | ConvertTo-Json)
$runId = $run.run.order_id
$body = @{ expected_total = $run.run.basket.total; basket_id = $run.run.basket.id } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/orders/$runId/approve" -Headers $h -Body $body
```
