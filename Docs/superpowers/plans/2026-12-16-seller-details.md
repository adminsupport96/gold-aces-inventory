# Seller details, fewer required papers, seller's sheet and open deed: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Buying needs only the OR, CR and the owner's ID; the seller's details for the deed come from the checked papers; Buying can download a neutral "details for the deed" PDF for the seller and print the seller's open deed.

**Architecture:** Five new columns on the car record (`docs_units`). The CR's owner address joins the OR/CR person check (it fills the car like the other CR boxes). The scanner reads the ID's address and expiry. A new "Seller" card on the IN documents tab holds the seller's details (prefilled from the checked CR and the ID's reading, saved by a person), the seller's PDF and the open deed (the existing `DeedForm`, with blanks allowed).

**Tech Stack:** Next.js 16 server actions, Supabase, pdf-lib, vitest.

**Spec:** `Docs/superpowers/specs/2026-12-16-seller-details-design.md`

## Global Constraints

- New columns only through a new migration file; the owner applies it. Every new column is named in `src/lib/cars/sections.ts` (a test checks it).
- Roles only through `src/lib/roles.ts` helpers. The Seller card shows to those who edit IN documents (`editsPapers`, the page's `canAct`).
- The seller's PDF and its file name and properties never contain "Gold Aces", "MAD", a logo, a buyer or a price. File name `Deed details <PLATE>.pdf`.
- The open deed's price, place and buyer (vendee) lines are blank.
- The vendor is the registered owner named on the CR (`reg_owner_name`); the ID is the owner's (`owner_id`) or, for a company, the representative's (`representative_id`).
- Owner number (`owner_no`) is a sheet column: nothing here writes it.
- Changing the scanner prompt (`src/lib/docs/reader.ts`) means updating `Docs/GROKBOT_SCANNER_ROUTINE.md` too and telling the owner to re-paste it into the bot.
- Only the IN (buying) papers change; the OUT papers (AR photo, buyer's ID, deed to the buyer) stay required.

## Review Focus

1. A car with no checked CR yet: the Seller card shows the name and address blank (not an error) and the PDF prints blank lines. Test in Task 5.
2. An ID read with an expiry in the past: the card warns "The owner's ID expired on …" but the ID still counts on the checklist. Test in Task 5.
3. A company car: the representative's ID fills the ID line, not an unmatched ID. Test in Task 5.
4. An address longer than the deed blank: the open deed form shows its usual "too long" note and refuses to print. Covered by the existing `deedLayout` fit; test in Task 6.
5. Cars already in the app: only lose "missing" marks (no new missing). Test in Task 2.

---

### Task 1: The new columns

**Files:**
- Create: `supabase/migrations/20261216000100_seller_details.sql`
- Modify: `src/lib/cars/sections.ts`
- Test: the existing sections test (`npx vitest run tests/cars-sections*`; find it with `grep -l SECTIONS tests`)

**Interfaces:**
- Produces: `docs_units` columns `reg_owner_address text (≤300)`, `seller_id_type text (≤60)`, `seller_id_no text (≤60)`, `seller_id_expiry date`, `seller_email text (≤120, must contain "@")`. `FIELD_NAME`: "Owner's address", "Owner's ID", "Owner's ID no.", "Owner's ID expires", "Seller's email".

- [ ] **Step 1:** Write the migration like `20261215000102_buying_questions.sql`: `add column if not exists` with the checks above, then re-create `docs_units_current` and revoke it from anon/authenticated (copy those two statements). Safe to run twice.
- [ ] **Step 2:** Add the names to `FIELD_NAME`; `reg_owner_address` in the "registration" section after `reg_owner_name`; the four `seller_*` after `seller_contact` in "buying".
- [ ] **Step 3:** Run the PGlite DB tests and the sections test: `npx vitest run tests/db tests/` filtered to sections. Expected: PASS.
- [ ] **Step 4:** Commit.

### Task 2: Only the OR, CR and the owner's ID are required

**Files:**
- Modify: `src/lib/docs/types.ts`, `src/lib/docs/analyze.ts` (`checklist`, `detectCase`), `src/app/(app)/documents/add/buying-case.tsx`
- Test: the existing checklist tests (`grep -l "checklist(" tests`)

**Interfaces:**
- Produces: `export const NEEDED_WHEN_BUYING: DocType[] = ["official_receipt", "certificate_of_registration", "owner_id", "representative_id"]` in `types.ts`. `REQUIRED_BY_CASE` and `secondOrs` keep their lists (the owner's per-scenario list replaces them later); they now mean "listed".

- [ ] **Step 1: Failing tests**
  - `checklist("company_encumbered", [])` → `missing` keys are exactly the case's OR, CR and `representative_id` plus the three OUT items; `board_resolution`, `chattel_cancellation`, `deed_owner_to_dealer` are items with `optional: true`.
  - `checklist("clean", [], 2)` → `or_transfer` is listed with `optional: true`.
  - For every case, `checklist(case, results).missing` after the change is a subset of the same call's missing before (take the old missing from a copy of the old `REQUIRED_BY_CASE` in the test).
  - `detectCase` with a CR detection `{ lender: "BDO UNIBANK" }` and no loan papers → `"encumbered"`; `caseReason` says "The CR says it is encumbered to BDO UNIBANK."
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** In `checklist`, an "available" item is `optional: true` unless its type is in `NEEDED_WHEN_BUYING`. In `detectCase`, after the loan-paper check: a CR with `lender` → `"encumbered"` (before the bank-deed check stays as is). Add the reason line in `caseReason`.
- [ ] **Step 4:** `buying-case.tsx`: split the list into "Needed" (the case's papers in `NEEDED_WHEN_BUYING`) and "If the seller has them" (the rest), same `DOC_LABELS`.
- [ ] **Step 5:** Run the docs tests (`npx vitest run tests/docs*`); expect PASS. Commit.

### Task 3: The CR's owner address in the OR/CR check

**Files:**
- Modify: `src/lib/docs/ocr/fields.ts`, `src/lib/docs/ocr/car-fields.ts`, `src/lib/docs/ocr/orcr.ts`, `src/lib/docs/types.ts` (`Detection.ownerAddress?: string | null`)
- Test: the existing OCR field tests (`grep -l checkOrcrValue tests`)

**Interfaces:**
- Produces: `OrcrField` gains `"ownerAddress"`; in `CR_FIELDS` after `ownerName`, not in `REQUIRED`; `FIELD_LABEL.ownerAddress = "Owner's address"`; `CAR_COLUMN.ownerAddress = "reg_owner_address"`; `STANDARD.reg_owner_address = checkWords("value", 300)`.

- [ ] **Step 1: Failing tests:** `checkOrcrValue("ownerAddress", "12 mango st, lahug, cebu city")` → `{ ok: true, value: "12 MANGO ST, LAHUG, CEBU CITY" }`; a 301-character address → `ok: false`; `carValueOf("ownerAddress", "LAHUG CEBU")` → `"LAHUG CEBU"`.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement (the default branch allows 80: give `ownerAddress` its own case allowing 300). In `orcr.ts` add `ownerAddress: { labels: ["OWNER'S ADDRESS", "OWNERS ADDRESS", "ADDRESS"], fits: wordish }` to both CR layouts (the OCR may miss it: the person types it).
- [ ] **Step 4:** Run `npx vitest run tests/docs-ocr*` (and the confirm tests); PASS. The OR/CR check form lists fields from `CR_FIELDS`: check it renders the new box (`grep -rn CR_FIELDS src/app`). Commit.

### Task 4: The scanner reads the ID's address and expiry

**Files:**
- Modify: `src/lib/docs/reader.ts`, `src/lib/docs/types.ts` (`Detection.address?`, `Detection.idExpiry?`), `src/lib/docs/service.ts` (`EDITABLE` gains `"address"`, `"idExpiry"`), `Docs/GROKBOT_SCANNER_ROUTINE.md`
- Test: the reader parse tests (`grep -l readerPrompt tests` or the reply-parsing test)

- [ ] **Step 1: Failing test:** parsing a reply with `{ type: "government_id", holder_name: "JUAN DELA CRUZ", address: "12 Mango St, Lahug, Cebu City", id_expiry: "2028-05-10" }` gives a detection with `address` and `idExpiry`; `id_expiry: "05/10/2028"` gives `idExpiry: null`.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Schema: `address` (text, up to 200: its own preprocess, not `text`'s 120), `id_expiry` (YYYY-MM-DD only, like `valid_until`). Prompt: add both keys to the JSON sample and one rule line: `"address": ONLY on a government ID: the holder's address as printed, else null. "id_expiry": ONLY on a government ID: its expiry date as YYYY-MM-DD, else null.` Mirror the same in `GROKBOT_SCANNER_ROUTINE.md`.
- [ ] **Step 4:** Run; PASS. Commit.

### Task 5: The Seller card (details, saved by a person)

**Files:**
- Create: `src/lib/docs/seller.ts` (pure), `src/lib/docs/seller-server.ts` (load + save), `src/app/(app)/documents/[plate]/seller-card.tsx` (server) + `seller-form.tsx` (client)
- Modify: `src/app/(app)/documents/actions.ts` (the save action), `src/app/(app)/documents/[plate]/page.tsx` (render in the IN documents tab, after `SheetCard`, when `canAct`)
- Test: `tests/docs-seller.test.ts`

**Interfaces:**
- Produces (pure, `seller.ts`):
  - `interface Seller { name: string; address: string; idType: string; idNo: string; idExpiry: string; contact: string; email: string }`
  - `sellerOf(unit: Record<string, string | null>, ids: Detection[], caseType: CaseType): Seller`: saved columns win; blanks fall back to the reading: name ← `reg_owner_name`; address ← `reg_owner_address`, else the ID's `address`; ID ← the first detection of the owner's ID (`representative_id` for `company`/`company_encumbered`, else `owner_id`) with `documentNumber`.
  - `sellerWarnings(s: Seller, today: string): string[]`: `"The owner's ID expired on <date>."` when `idExpiry < today`; `"No email for the seller yet."`, `"No contact number for the seller yet."`.
  - `checkSeller(input: Record<string, string>): { ok: true; value: Partial<Seller> } | { ok: false; errors: Record<string, string> }`: email must contain "@" and ≤120; contact as `add-unit.ts` checks it (reuse that rule: move it to an exported `checkContact` there); expiry YYYY-MM-DD; lengths as the columns.
- Produces (server): `saveSellerAction(plate: string, input: Record<string, string>)` in `actions.ts`, guarded by `editsPapers`, writes `reg_owner_address, seller_id_type, seller_id_no, seller_id_expiry, seller_contact, seller_email` with `updated_by` = the user and `last_change_source: "app"`; never writes `reg_owner_name` (that comes from the CR check).

- [ ] **Step 1: Failing tests** (`tests/docs-seller.test.ts`): `sellerOf` with no record values and no IDs → all blank; with an ID detection `{ documentNumber: "G01", idType: "DRIVER'S LICENSE", idExpiry: "2020-01-01", address: "CEBU" }` filed as `owner_id` → those values; a `company` case uses the `representative_id` one; a saved column beats the reading. `sellerWarnings` for 2020-01-01 on 2026-12-16 → contains "expired on 2020-01-01". `checkSeller({ email: "x" })` → error on email.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement `seller.ts`. **Step 4:** Run; PASS.
- [ ] **Step 5:** Server load in `seller-server.ts`: `carRecordOf` for the columns; the IDs from `car.files` whose `doc_types` include the ID type (as `deed-card.tsx` does with `detectionsOf`). The card: the read-only name with "from the checked CR", the boxes, Save, the warnings, then the two download buttons of Tasks 6 and 7.
- [ ] **Step 6:** `npx tsc --noEmit`, the docs tests. Commit.

### Task 6: The seller's details PDF

**Files:**
- Create: `src/lib/deed/seller-sheet.ts` (pure lines), and the download in `seller-form.tsx`
- Test: `tests/deed-seller-sheet.test.ts`

**Interfaces:**
- Produces: `sellerSheet(s: Seller, car: Pick<DeedInput, "make_type" | "motor_no" | "serial_no" | "color" | "plate_no">): { title: string; note: string; sections: { heading: "SELLER" | "VEHICLE"; rows: [label: string, value: string][] }[] }`. Title "DETAILS FOR THE DEED OF SALE", note "Please check that everything below is correct.", SELLER rows Name, Address, ID (`type No. number, exp. date`), Contact, Email; VEHICLE rows Make / Type, Motor No., Serial No., Color, Plate No. A blank value is `"________________________"`.

- [ ] **Step 1: Failing tests:** rows in that order; a blank address → the underline; `JSON.stringify(sellerSheet(...))` contains no `GOLD`, `ACES`, `MAD`, `PRICE`, `BUYER`.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Download in the client with pdf-lib, Helvetica, one A4 page; `setTitle("Deed details")`, `setAuthor("")`, `setCreator("")`, `setProducer("")`, `setSubject("")`, `setKeywords([])`; file `Deed details <PLATE>.pdf`. Car lines from `deedCarLines(unit, formatPlate(plate))`.
- [ ] **Step 6:** Commit.

### Task 7: The seller's open deed

**Files:**
- Modify: `src/lib/deed/layout.ts` (`deedLayout(d, width, optional?)`), `src/app/(app)/documents/[plate]/deed-form.tsx` (props `optional?: (keyof DeedInput)[]`, `vendorLegend?: string`, `resetLabel?: string`), `seller-card.tsx` (renders it)
- Test: `tests/deed-layout.test.ts` (or the existing deed test file)

- [ ] **Step 1: Failing test:** `deedLayout({ ...filled, vendee_name: "", vendee_address: "", vendee_cei: "", price: "", place: "" }, roughWidth, ["vendee_name", "vendee_address", "vendee_cei", "price", "place"]).missing` → `[]`; without the third argument it lists those five. A 400-character `vendor_address` → `tooLong` not empty (Review Focus 4).
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement: `missing` skips the optional keys. `DeedForm` passes `optional` through; the vendor legend reads "Seller (vendor): the registered owner on the CR"; the buyer and price fieldsets are hidden when all their keys are optional (they print blank).
- [ ] **Step 4:** In the Seller card: `initial` = vendor from the Seller (name, address, `idType No. idNo, exp. idExpiry`), the car from `deedCarLines`, everything else `""`. Title "Open deed of sale (seller to buyer left blank)".
- [ ] **Step 5:** PASS; commit.

### Task 8: Add a car asks for the email

**Files:**
- Modify: `src/lib/docsbible/add-unit.ts`, `src/app/(app)/documents/add/buying-case.tsx`, `src/app/(app)/documents/add/add-flow.tsx`, `src/app/(app)/documents/actions.ts` (passes `seller_email`)
- Test: `tests/docsbible-add-unit.test.ts`

- [ ] **Step 1: Failing tests:** saving without contact → `errors.seller_contact = "Type the seller's contact number."`; without email → `errors.seller_email = "Type the seller's email."`; `"juan@"`-like without a dot after @ is accepted only if it has "@" (keep it simple: `/^[^\s@]+@[^\s@]+$/`); the value is saved lower-case as `seller_email`.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement: both required for a new car; an Email box next to Seller's contact (`type="email"`, `inputMode="email"`). **Step 4:** PASS. Commit.

### Task 9: Docs and checks

- [ ] `Docs/FEATURES.md`: a paragraph on the required papers, the Seller card, the seller's PDF and the open deed. `CLAUDE.md` code map: `src/lib/docs/seller.ts`, `seller-card.tsx`, `src/lib/deed/seller-sheet.ts`. `Docs/DATABASE.md`: the five columns.
- [ ] Update memory `buying-papers-rules.md`: required = OR, CR, owner's ID, contact, email; the rest optional until the owner's per-scenario list.
- [ ] `NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit`, `npx vitest run`, `npm run lint`: all clean.
- [ ] The new columns must exist before this code is live (Add a car and the Seller card write them): push only after the owner applied the migration.
- [ ] Commit. Tell the owner: apply `20261216000100_seller_details.sql`, and re-paste `Docs/GROKBOT_SCANNER_ROUTINE.md` into the scanner bot.
