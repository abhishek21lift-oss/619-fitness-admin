# Phase 3c — Store, biometrics, SMS/email, course orders design

## Intent

Finish the remaining parity modules before Phase 4: the store and its products/orders, biometric
settings and device records, SMS/email settings and outbox screens, and the course-order register.
The why is cutover: every legacy screen in scope must exist on the new stack, and the legacy app
only records these locally — it does not connect to an SMS gateway, an SMTP server, or a biometric
device.

## Goals

- Store CRUD, product management, order list/view/update, and the read-only course-order register.
- Biometric settings (basic and extended) plus the local device list.
- SMS activation/DLT OTP settings, balance, recharges, bulk queue, transactional history, and bulk
  campaign history.
- Email settings, a local test-email queue, and email message history.
- Permissions, audits, branch scoping, API tests, screens, and exit evidence for all of it.

## Non-goals

- No real SMS, SMTP, or biometric device connection. Every provider stays `local-outbox` and every
  device row stays a local record, matching the legacy screens' own wording.
- No order creation. Legacy exposes list/view/update only; orders arrive by import or seed.
- No storefront, checkout, payment gateway, product image upload, or stock movement ledger.
- No schema migration and no new runtime dependency.

## Anti-goals

- A screen that looks connected but silently drops messages.
- A second messages table or a parallel outbox.
- Re-implementing the notification recipient query in the messaging module.

## Constraints

- `Store`, `Product`, `Order`, `OrderItem`, `SmsRecharge`, `BiometricDevice`, `Message`, and
  `Setting` already exist in Prisma; no migration.
- Money is integer paise. Dates are ISO `YYYY-MM-DD`. Writes are audited in the same transaction.
- Branch scope comes from `resolveBranchId(user)`; never from a body.
- The legacy JSON setting keys are the source of truth: `fc_settings` holds the basic biometric
  keys, `biometric_extended` the extended keys, `sms_activation` the SMS sender details, `dlt_otp`
  the OTP details, and `email_settings` the SMTP details.
- The existing `Message` outbox is shared: channel `sms` or `email`, provider `local-outbox`.

## Approaches considered

**A. Two vertical slices (chosen).** Slice 1 ships store, products, orders, and course orders.
Slice 2 ships biometrics and messaging. Each has its own plan, tests, browser walkthrough, and
evidence. Small reviews, and the store ships first.

**B. One plan for all four modules.** Fewer planning steps, but one large diff and one long
verification pass; a store bug and a messaging bug land in the same review.

**C. Four module-sized plans.** Smallest diffs, but four setup/review cycles for shared plumbing
(permissions, setting keys, message outbox).

## Shared rules

- Add `store:read/write`, `biometrics:read/write`, and `sms:read/write` to the grantable permission
  list. Manager defaults gain `biometrics:write`; `store:*` and `sms:*` already exist.
- Every write checks `resolveBranchId` and writes an audit row.
- Lists return `{ rows, total, page, limit }` where the legacy screen pages, or `{ rows }` for a
  bounded register.
- A missing or cross-branch row returns `404 NOT_FOUND`; a missing permission returns
  `403 PERMISSION_DENIED`.

## Slice 1 — Store and course orders

### API: `api/src/store/*`

- `GET /stores` — active branch stores, searchable by name/description/address; `{ rows }`. The
  store code is virtual (`Store-{id}`), as in legacy; there is no code column.
- `POST /stores` — name required; description, address, phone, email optional; active defaults true.
- `PATCH /stores/:id` — same fields; no delete route. Deactivate instead.
- `GET /stores/:id/products` — products for a store in the active branch.
- `POST /stores/:id/products` — name, pricePaise ≥ 0, stock ≥ 0, image optional text, active.
- `PATCH /stores/:id/products/:productId` — same fields.
- `GET /orders` — from/to (default last 30 days), status, paymentStatus, q; branch-scoped through
  `store.branchId`; returns rows, totals (`totalPaise`, `receivedPaise`, `balancePaise`).
- `GET /orders/:id` — order, store, client, and items with product names.
- `PATCH /orders/:id` — status (`pending|confirmed|collected|cancelled`), paymentStatus
  (`pending|paid|cancelled|failed`), paymentType (`Online|Cash|Card|UPI`), receivedPaise ≥ 0.
- `GET /store/course-orders` — read-only join over `program_members`, `programs`, `clients` for the
  active branch; optional from/to on `joined_at` (omitted means all records, as legacy), search by
  member or program; fee status `free` when the program price is 0, otherwise `not_collected`.

Orders with a null store are invisible, matching the legacy branch join.

### Frontend

- `/store` — store list with create/edit dialog; a selected store shows its products with
  create/edit dialog.
- `/store/orders` — date range, status/payment filters, search, totals, link to detail.
- `/store/orders/[id]` — order summary, item table, and the update form.
- `/store/course-orders` — read-only register with date range and search.
- Add an **Orders** item under Store & e-commerce in `navigation.ts`.

### Seed data

Extend `api/prisma/seed.ts` idempotently with one demo store, two products, and one order so the
read-only order screens are walkable. No other seed changes.

### Tests

`api/test/store.e2e-spec.ts`: store and product create/update validation, branch isolation, no delete
route, order list filters/totals, order view, order update audit, course-order range/search, and
front-desk denial.

## Slice 2 — Biometrics and messaging

### API: `api/src/biometrics/*`

- `GET /biometrics` — basic settings (from `fc_settings`), extended settings (from
  `biometric_extended`), and the active branch's devices.
- `PATCH /biometrics/settings` — basic and extended fields in one write; booleans, bounded numbers,
  trimmed text; preserves other `fc_settings` keys.
- `POST /biometrics/devices` — name required; serial, type, server optional.
- `DELETE /biometrics/devices/:id` — branch-scoped local delete.

### API: `api/src/messaging/*`

- `GET /messaging` — SMS activation, DLT OTP settings, credits, used, balance, recent recharges,
  recent SMS history, email settings, and recent email history.
- `PATCH /messaging/sms/settings` — `sms_activation` (entityId, senderId, templateId) and `dlt_otp`
  fields in one write.
- `POST /messaging/sms/recharges` — credits > 0, amountPaise ≥ 0, reference optional; audit.
- `POST /messaging/sms/bulk` — group, serviceId optional, body; queues one `sms` message per
  recipient with `relatedType = campaign`; returns `{ queued }`.
- `GET /messaging/sms/history` — channel `sms`, optional relatedType filter, from/to, status.
- `PATCH /messaging/email/settings` — hostname, port, security (`SSL (465)|TLS (587)`), username,
  senderName, senderEmail.
- `POST /messaging/email/test` — valid recipient, queues a `local-outbox` email.
- `GET /messaging/email/history` — channel `email`, last 100.

Balance = sum of `SmsRecharge.credits` minus the count of `Message` rows with channel `sms`.
Bulk sending reuses the notification recipient selection; extract it into a shared helper rather
than copying the SQL.

### Frontend

- `/biometrics` — basic settings, extended settings, and device list with add/remove.
- `/messaging` — SMS balance/settings/bulk/history and email settings/test/history, in two sections.
- `/messaging/sms-recharges` — recharge form plus recharge history.
- Add permissions to the existing nav items and keep the `/messaging` placeholder replaced by the
  real page.

### Seed data

Extend the same seed with one biometric device and one SMS recharge so both screens have a row on a
fresh database. Keep the insert idempotent.

### Tests

`api/test/biometrics.e2e-spec.ts`: default settings, roundtrip, `fc_settings` preservation, device
add/remove and branch isolation, front-desk denial.

`api/test/messaging.e2e-spec.ts`: balance math, recharge validation, bulk queue counts per group,
history filters, email settings roundtrip, test email queue, permission denials.

## Exit

- Full API suite, legacy suite, typecheck, lint, and build pass.
- Browser walkthrough: store/product/order/course-order screens as owner and manager; biometrics and
  messaging as manager; front desk gets 403 on all four route groups; no provider connection is
  attempted.
- Evidence recorded in a new `docs/superpowers/plans/2026-11-13-phase-3c-evidence.md`.

## Risks

| Risk | Mitigation |
|---|---|
| Bulk SMS accidentally sends through a real provider | Provider stays `local-outbox`; no provider code or keys added. |
| Biometric write clobbers fitness-center settings | Read-modify-write the same `fc_settings` JSON and preserve unknown keys. |
| Orders with a null store disappear | Matches legacy; noted in the evidence. |
| Duplicate recipient query drifts from notifications | Shared helper with one test for both callers. |
| Legacy `sms_activation` and `dlt_otp` shapes drift | Keep the exact legacy key names and defaults. |

## Calls made

- Two slices, store first.
- Product management is new (legacy seeds products only); the roadmap names products.
- Course orders is a read-only register under `/store/course-orders`, not a new table.
- Orders are read/update only; creation stays out of scope.
- One combined biometrics screen and one combined messaging screen, matching the two nav entries.
- Store codes stay virtual; the seed gains demo rows for the read-only order screens.
- Audit actions: `store.create/update`, `product.create/update`, `order.update`,
  `biometric.settings`, `biometric.device.create/delete`, `sms.settings`, `sms.recharge`,
  `sms.bulk`, `email.settings`, `email.test`.
