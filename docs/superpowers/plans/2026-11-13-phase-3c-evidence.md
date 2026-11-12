# Phase 3c Evidence

## Slice 1 — Store, products, orders, course orders

Completed 2026-11-13.

### Scope shipped

- Store list, create, and update with a virtual `Store-{id}` code, branch scope, audits, and no delete route.
- Product list, create, and update under a store, with money and stock validation and audits.
- Order list with date range, status, payment-status, search, pagination, totals, and branch scope.
- Order detail with line items and an update form for status, payment status, payment type, and received amount.
- Read-only course-order register over program enrolments with date/search filters and a value summary.
- Permissions `store:read/write`, `biometrics:read/write`, and `sms:read/write`; managers gain store, biometrics, and SMS defaults.
- Screens `/store`, `/store/orders`, `/store/orders/[id]`, and `/store/course-orders`.
- Demo seed: one store, two products, and one order, idempotent across runs.
- No database schema change and no new runtime dependency.

### Files added

- `api/src/store/store.schemas.ts`
- `api/src/store/store.serializers.ts`
- `api/src/store/store.service.ts`
- `api/src/store/stores.controller.ts`
- `api/src/store/order.schemas.ts`
- `api/src/store/order.serializers.ts`
- `api/src/store/orders.service.ts`
- `api/src/store/orders.controller.ts`
- `api/src/store/course-orders.schemas.ts`
- `api/src/store/course-orders.service.ts`
- `api/src/store/course-orders.controller.ts`
- `api/src/store/store.module.ts`
- `api/test/store.e2e-spec.ts`
- `frontend/src/app/(app)/store/page.tsx`
- `frontend/src/app/(app)/store/orders/page.tsx`
- `frontend/src/app/(app)/store/orders/[id]/page.tsx`
- `frontend/src/app/(app)/store/course-orders/page.tsx`
- `frontend/src/components/store/store-manager.tsx`
- `frontend/src/components/store/order-table.tsx`
- `frontend/src/components/store/order-detail.tsx`
- `frontend/src/components/store/course-order-table.tsx`

### Files modified

- `api/src/app.module.ts` — register the store module.
- `api/src/auth/permissions.ts` — manager `biometrics:write` default.
- `api/src/staff/staff.schemas.ts` — grantable store, biometrics, and SMS permissions.
- `api/prisma/seed.ts` — demo store, products, and order.
- `frontend/src/lib/navigation.ts` — Phase 3c permissions and the Orders item.
- `frontend/src/lib/types.ts` — store, product, order, and course-order types.

### Suite results

| Gate | Command | Result |
|---|---|---|
| API | `npm --prefix api test` | 41 files passed, 317 tests passed, 0 failed |
| Legacy | `npm test` | 23 tests passed, 0 failed |
| API lint | `npm --prefix api run lint` | PASS |
| API build | `npm --prefix api run build` | PASS |
| Frontend types | `npm --prefix frontend run typecheck` | PASS |
| Frontend lint | `npm --prefix frontend run lint` | PASS |
| Frontend build | `npm --prefix frontend run build -- --webpack` | PASS; routes `/store`, `/store/orders`, `/store/orders/[id]`, and `/store/course-orders` emitted |

### Browser walkthrough

| Account | Check | Result |
|---|---|---|
| Unauthenticated | `/store` redirects to `/login` | PASS |
| `admin@ydl.local` | `/store` listed the seeded `619 Nutrition Store`; created `Annex Counter` with phone `9876501234`; the store appeared as `Store-002` | PASS |
| `admin@ydl.local` | Created product `Resistance Band` at ₹899 with stock 6 in `Annex Counter`; edited the stock to 4 and the table showed 4 | PASS |
| `admin@ydl.local` | `/store/orders` showed the seeded order with Total ₹2,950, Received ₹0, Balance ₹2,950; opened it, set status `collected`, payment status `paid`, received ₹2,950, and saved | PASS |
| `admin@ydl.local` | The order list after saving showed Received ₹2,950, Balance ₹0, payment `paid`, status `collected`; summary cards matched | PASS |
| `admin@ydl.local` | `/store/course-orders` rendered the read-only register and the Course orders, Recorded value, and Free enrolments cards | PASS |
| `sonam@ydl.local` (front desk) | The Store & e-commerce, Biometrics, and SMS & email nav groups were absent | PASS |
| `sonam@ydl.local` (front desk) | Direct `/store` returned the 403 Access denied page | PASS |
| `manager@ydl.local` | `/store` and `/store/orders/1` rendered; the order update form and Save changes button were present | PASS |

No API log line showed an SMS gateway, SMTP, or biometric device connection attempt. The only browser console error was the expected `403 Forbidden` resource entry from the front-desk access-denied check; every other walked page had no console errors.

### Deviations

None.

### Residual risks

- Orders with a null store are invisible by design; the order queries scope through `store.branchId`.
- No real SMS, SMTP, or biometric device connection exists; those screens remain local records only.
- Order creation is out of scope; orders are listed, viewed, and updated only.
