# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Owner and front desk, equally.** The owner uses it for decisions, money and follow-ups across
  branches; the front desk uses it all day for members, payments, attendance and enquiries.
- Trainers use attendance and class flows where permissions allow; the manager role exists for
  day-to-day oversight. Members do not log in at launch.

## Product Purpose

Run the daily operations of 619 Fitness Studio in one admin: members, memberships, dues, payments
and GST receipts/invoices, attendance, classes, enquiries and follow-ups. The product exists to
replace the legacy gym app completely.

Success after 30 days means all three: the legacy app is not opened, daily front-desk work is
faster and error-free, and renewals/follow-ups actually happen.

## Positioning

Complete gym administration with an AI layer on top. The owner opens the dashboard and sees who
needs attention today with a ready-to-send follow-up. Full parity earns the switch away from the
legacy app; the AI-guided daily list is what the legacy app cannot do.

## Operating Context

- One business, multiple branches. Launch starts with one branch and one owner; more branches are
  added inside the same business, not as separate tenants.
- India (Kalyanpur, Uttar Pradesh), INR, GST-compliant receipts and invoices. Displayed dates and
  times use Asia/Kolkata.
- Desktop browser at the front desk. Launch runs on a single self-hosted VPS with Docker, Postgres
  and Redis.
- Daily rituals: enquiry → follow-up; join/renew → payment and receipt; mark attendance; chase
  dues; run classes; check the attention list.

## Capabilities and Constraints

- Launch scope is full admin parity: dashboard, enquiries, follow-ups, members, memberships,
  plans, payments/receipts/invoices, dues, attendance, classes, trainers, reports, settings, and
  staff permissions.
- Roles: owner (everything), manager, front desk, trainer. Permissions gate screens and actions.
- No member portal and no public checkout at launch.
- Payments (Razorpay) and AI are separate launch gates; the admin must stay usable when either is
  mocked or absent.
- Receipt and invoice numbering starts fresh at `RCPT-000001` / `INV-000001`.
- UI copy is English only.

Explicitly undecided: a member-facing app, serving other gym businesses, Hindi or regional UI.

## Brand Commitments

- The on-screen brand is **619 Fitness Studio** only. The "Your Digital Lift" wordmark does not
  belong in the product UI.
- Voice: plain, direct, operational English.

## Evidence on Hand

- Source docs: `docs/superpowers/specs/2026-11-08-backend-modernization-design.md`,
  `docs/superpowers/specs/2026-12-01-phase-5-production-launch-design.md`, and
  `docs/superpowers/plans/2026-12-01-phase-5-production-launch.md`.
- Rehearsal evidence: `docs/superpowers/plans/2026-12-01-phase-5-evidence.md` covers the local
  production stack, smoke test, encrypted backup/restore, deploy/rollback and browser walkthrough.
- Development data is a synthetic 70-member seed. There is no real customer data, testimonial,
  case study, benchmark or production deployment; do not fabricate them.
- `yourdigitallift.com` still serves the legacy app; the new build is not deployed there yet.

## Product Principles

1. **Parity before retirement.** Every daily task must work in the new app before the legacy app is
   switched off.
2. **AI must lead to action.** An attention item without a clear next step and a ready follow-up is
   unfinished.
3. **Owner and front desk both win.** A decision-friendly dashboard cannot cost the front desk
   speed.
4. **One business, many branches.** Branch context is explicit; never drift into multi-tenant SaaS.
5. **Money must be trustworthy.** GST totals, receipts, invoices and payment history are auditable
   to the rupee.

## Accessibility & Inclusion

WCAG 2.2 AA for core flows: keyboard navigation, visible focus, labelled controls, sufficient
contrast, and screen-reader support on login, dashboard, members, billing and settings.
