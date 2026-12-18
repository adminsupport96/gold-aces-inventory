# The seller's link Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Buying copies a signed link from the Seller card; the seller fills in only the missing boxes on a bare page at car-details-form.vercel.app; the answers wait on the car until Buying uses and saves them.

**Architecture:** An HMAC link (`signFileToken`) carries `seller:<plate>` and a 7-day expiry. A public page `src/app/f/[token]` (outside the app shell) reads the car with the admin client, asks the empty boxes, and stores answers in two new car-record columns. The proxy lets `/f/` through without a login and serves nothing else on the neutral host.

**Tech Stack:** Next.js 16 App Router (server component + server action), Supabase admin client, Vitest, PGlite DB tests.

**Spec:** `Docs/superpowers/specs/2026-12-18-seller-link-design.md`

## Global Constraints
- The seller's page shows no header, menu, logo, "Gold Aces", "MAD" or app name; tab title exactly "Your details".
- Link lifetime: 7 days. Secret: `GROKBOT_CALLBACK_SECRET`. Token id: `seller:` + normalized plate.
- Neutral address: `SELLER_LINK_URL` env, default `https://car-details-form.vercel.app`.
- The seller never writes the saved seller columns, only `seller_answers` / `seller_answered_at`. The name is never asked.
- Database change is a new migration file; the owner applies it.

## Review Focus
- A link for a car whose details became complete: the page says "Thank you, nothing more is needed." (Task 1 test on `askedKeys`).
- A tampered or expired link, or a scan-photo token: "This link has expired or is not valid." (Task 1 token tests).
- The seller sends a box that was not asked (a crafted request): ignored (Task 1 `checkAnswers` test).
- Any path other than `/f/...` on the neutral host: 404, never the login page (Task 2 test on `neutralHostBlocks`).
- Buying saves after "Use these": the waiting answers are cleared (Task 3, in `saveSeller`).

---

### Task 1: The link, the asked boxes and the answers (pure)

**Files:**
- Modify: `src/lib/docs/seller.ts`
- Create: `src/lib/docs/seller-link.ts`
- Test: `tests/seller-link.test.ts`

**Interfaces:**
- Produces: `askedKeys(start: Seller): SellerKey[]` (keys of `SELLER_COLUMN` whose value in `start` is blank, in `SELLER_COLUMN` order); `checkAnswers(asked: SellerKey[], input: unknown)` → `{ ok: true; value: Partial<Record<SellerKey,string>> } | { ok: false; errors: Partial<Record<SellerKey,string>> }` (only asked keys, non-blank, validated by `checkSeller`; at least one box filled, else `errors` on the first asked key "Fill in at least one box."); in `seller-link.ts`: `sellerToken(plate, secret, now?)`, `plateOfSellerToken(token, secret, now?) => string | null`, `sellerLinkBase() => string`, `SELLER_LINK_DAYS = 7`.

- [ ] Step 1: tests: `askedKeys` of a Seller with address and idNo filled → `["idType","idExpiry","contact","email"]`; all filled → `[]`. `checkAnswers(["email"], { email: "A@B.COM", address: "X" })` → `{ ok: true, value: { email: "a@b.com" } }`; `checkAnswers(["email"], { email: "" })` → not ok. Token: round trip gives the plate; after 7 days + 1 ms → null; a `signFileToken("abc-file-id", s)` token → null; wrong secret → null.
- [ ] Step 2: run `npx vitest run tests/seller-link.test.ts`: FAIL (missing exports).
- [ ] Step 3: implement (token wraps `signFileToken`/`verifyFileToken` with the `seller:` prefix).
- [ ] Step 4: run again: PASS.

### Task 2: Database, proxy and the public page

**Files:**
- Create: `supabase/migrations/20261218000100_seller_answers.sql` (two columns on `docs_units`, `seller_answers jsonb`, `seller_answered_at timestamptz`; recreate `docs_units_current` as in 20261216000100; safe to run twice)
- Modify: `tests/db/column-guard.test.ts` (both columns in `CAR_INTERNAL`), `src/proxy.ts`, `src/components/pwa/register-sw.tsx` (no service worker on `/f/`)
- Create: `src/app/f/[token]/page.tsx`, `src/app/f/[token]/form.tsx`, `src/app/f/[token]/actions.ts`
- Modify: `src/lib/docs/seller-server.ts` (`loadSeller` also returns `answers`, `answeredAt`; `saveSellerAnswers(plate, value, admin?)`)
- Test: `tests/proxy-public.test.ts` (or the existing proxy test file)

**Interfaces:**
- Consumes: Task 1.
- Produces: `neutralHostBlocks(host: string, pathname: string): boolean` exported from `src/proxy.ts` (true when host is the `sellerLinkBase()` host and the path does not start with `/f/`); `/f/` in `PUBLIC_PREFIXES`; `SellerView.answers: Partial<Record<SellerKey,string>> | null`, `SellerView.answeredAt: string | null`.

- [ ] Step 1: tests: `neutralHostBlocks("car-details-form.vercel.app", "/login")` true, `(…, "/f/x")` false, `("gold-aces-inventory-zl3e.vercel.app", "/login")` false; `sessionNotRequired("/f/x")` true.
- [ ] Step 2: run: FAIL. Implement. Run: PASS. `npx vitest run tests/db/column-guard.test.ts`: PASS with the migration.
- [ ] Step 3: page: metadata `title: { absolute: "Your details" }`, icons/manifest/applicationName/appleWebApp reset to null; bad token → "This link has expired or is not valid."; nothing asked → "Thank you, nothing more is needed."; else the car line (plate, make and model) and one box per asked key with seller-facing labels; after sending: "Thank you. We received your details."
- [ ] Step 4: check the rendered page on the dev server (port 3124): `/f/bad` has `<title>Your details</title>` and no "Gold Aces".

### Task 3: The Seller card

**Files:**
- Modify: `src/app/(app)/documents/[plate]/seller-card.tsx`, `seller-form.tsx`; `saveSeller` in `seller-server.ts` (clears the two columns)

- [ ] Step 1: **Copy link for the seller** (clipboard; off with a reason when nothing is missing, no record, or no secret); "The seller sent (date): …" with **Use these** (fills only the boxes, unsaved).
- [ ] Step 2: `NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit`, `npx vitest run`, `npm run lint`: all pass.
- [ ] Step 3: FEATURES.md, DATABASE.md, the code map line in CLAUDE.md; commit and push.
