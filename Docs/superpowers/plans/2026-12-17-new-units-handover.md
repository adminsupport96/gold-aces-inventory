# New units handover Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Marketing Manager and Sales Manager roles; column P (DOCS CHECK) written FOR CHECKING on new NEW UNITS rows; Telegram for new units, TO FIX and units not on PRICELIST; a "To move to PRICELIST" list on New cars to price.

**Architecture:** Roles as a role family in `roles.ts` (a manager is its base role everywhere, plus extras). The sheet side runs inside the existing mirror pass (`mirrorIfSheetChanged`, after every sheet change): pure planning in `sheet-rows.ts`, one-cell writes in `sheet.ts`, messages through `notify()` with dedupe keys. The list is computed from `readSheetPicture` + `readPriceListValues`.

**Tech Stack:** Next.js 16, Supabase, Google Sheets API, vitest.

**Spec:** `Docs/superpowers/specs/2026-12-17-new-units-handover-design.md`

## Global Constraints

- The app writes only P of a NEW UNITS row, only the text `FOR CHECKING`, only when P is blank, the arrival date is on or after `2026-12-17`, and the tab's P header (row with "Date Arrived") is filled. Nothing new is written to PRICELIST.
- One new-unit message per plate ever (`dedupe: new-unit:<PLATE>`); TO FIX at most once a day per plate (`to-fix:<PLATE>:<today>`); the waiting list once a day (`pricelist-waiting:<today>`).
- Roles through `src/lib/roles.ts` helpers only. Labels: "Marketing Manager", "Sales Manager"; ids `marketing_manager`, `sales_manager`.

## Review Focus

1. A tab without the P header: nothing is written to P (test in Task 2).
2. P already CHECKED / TO FIX / any text: never overwritten (Task 2).
3. A unit on PRICELIST under a plate written with a space: not on the list (Task 4).
4. A sold unit (SOLD on the sold units sheet) arriving after go-live: no P write, no message (Task 2).
5. A Marketing Manager everywhere else behaves as Online Marketing (sees no sales, adds OUT papers) and a Sales Manager as Sales (Task 1).

---

### Task 1: The two roles

**Files:** Create `supabase/migrations/20261217000100_manager_roles.sql`. Modify `src/lib/roles.ts`, `src/lib/navigation.ts`, `src/lib/notify/categories.ts`, `src/lib/page-notes.ts`, the Users page role choices (`src/app/(app)/admin/users/*`), every place `tsc` or a grep for `"sales"`/`"marketing"` role comparisons finds. Test: `tests/navigation.test.ts`, `tests/roles*.test.ts` (or new `tests/manager-roles.test.ts`), `tests/db/*` role check.

- [ ] Failing tests: `ROLES` contains both; `ROLE_LABELS`; `approvesOut`, `movesToSold`, `editsCars`, `editsOut` of `sales_manager` equal `sales`'s; `marketsCars`, `seesSales`, `editsOut` of `marketing_manager` equal `marketing`'s; `seesBuyingPrice` false for both; module `pricing` for `marketing_manager`, `reminders` for `sales_manager`, plus every module of their base role; categories: `overdue_digest` reaches `sales_manager`.
- [ ] Implement: `isSalesRole(r)`, `isMarketingRole(r)` in roles.ts and use them in the helpers; navigation role lists; categories; page notes; migration replaces `profiles_role_check` with the 8 roles (safe to run twice).
- [ ] tsc, vitest (navigation, roles, db), commit.

### Task 2: Column P on NEW UNITS

**Files:** `src/lib/pricelist/sheet-rows.ts`, `src/lib/pricelist/sheet.ts`. Test: `tests/pricelist-sheet.test.ts`.

**Produces:** `SheetUnit.docsCheck: string` (column P, trimmed, upper-case); `UnitTab.docsHeader: boolean`; `export const DOCS_CHECK_FROM = "2026-12-17"`; `forChecking(units: SheetUnit[], tabsWithHeader: Set<string>, sold: Map<string,string>): SheetUnit[]` (arrival ≥ DOCS_CHECK_FROM, docsCheck blank, tab in set, not SOLD); `writeForChecking(tab: string, row: number): Promise<boolean>` (re-reads P of that row, writes only if blank).

- [ ] Failing tests: `sheetUnits` reads P into `docsCheck`; `forChecking` keeps a 2026-12-17 blank row, drops 2026-12-16, a row with "CHECKED", a row on a tab without header, a SOLD plate; `layoutOk` still true with 16 columns.
- [ ] Implement: read ranges A1:O → A1:P for the NEW UNITS tabs; header check: the cell P of the header row is non-empty.
- [ ] vitest, commit.

### Task 3: The handover pass and its messages

**Files:** Create `src/lib/pricelist/handover.ts` (server). Modify `src/lib/pricelist/mirror.ts` (call it after the mirror), `src/lib/notify/categories.ts` (`new_unit`: documentation + marketing_manager; `unit_to_fix`: buying; `pricelist_waiting`: marketing_manager), `src/lib/notify/schedule.ts` (9:00 `pricelistWaiting`). Test: `tests/pricelist-handover.test.ts` (pure texts and choices).

**Produces (pure, in sheet-rows.ts or handover-text.ts):** `newUnitText(u: SheetUnit): string`, `toFixText(u): string`, `waitingText(units, today): string | null`.

- [ ] Failing tests: texts contain the plate, the car, the tab and row; `waitingText` with none → null; `toFix(units)` = units whose docsCheck is "TO FIX" and not SOLD.
- [ ] Implement `handoverPass()`: for `forChecking` units → `writeForChecking`, then `notify({ category: "new_unit", dedupe: new-unit:PLATE })`; TO FIX units → `notify({ category: "unit_to_fix", dedupe: to-fix:PLATE:today })`. Errors are logged, never thrown into the mirror.
- [ ] Morning: units of Task 4's list arrived before today → `pricelist_waiting`.
- [ ] tsc, vitest, commit.

### Task 4: "To move to PRICELIST"

**Files:** `src/lib/pricelist/sheet-rows.ts` (pure `toMove(units, sold, listed: Set<string>): (SheetUnit & { reserved: boolean })[]`, newest first), `src/lib/pricelist/send.ts` or a new `to-move.ts` (server read), `src/app/(app)/new-cars/page.tsx` (+ a small list component). Test: `tests/pricelist-sheet.test.ts`.

- [ ] Failing tests: unsold not listed → in; SOLD → out; RESERVATION → in with reserved; listed under "GAI 1234" → out (plates normalized by the caller); latest row per plate.
- [ ] Implement and show: plate, car, arrived, "2026 NEW UNITS row N", DOCS CHECK value (blank shows "—"), Reserved pill.
- [ ] tsc, vitest, commit.

### Task 5: Docs, checks, review

- [ ] FEATURES.md, CLAUDE.md code map, memory `sheets-unit-flow.md`. Tell the owner: add P header "DOCS CHECK" and its dropdown (FOR CHECKING, CHECKED, TO FIX) on 2026 NEW UNITS.
- [ ] tsc, vitest, lint; one fresh review; apply the migration (owner asked); ask before pushing.
