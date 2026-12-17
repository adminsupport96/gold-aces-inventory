# The owner's notes (17 Dec 2026) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** late papers as photocopies, every IN paper for everyone, the deed and AR on plain A4 for everyone, and the Sales Manager's list of sold units to move.
**Spec:** `Docs/superpowers/specs/2026-12-17-notes-requests-design.md`

## Global Constraints
- Role checks only through `src/lib/roles.ts` helpers. No new sheet writes. One migration file (`sold_reports`).
- Checks: `NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit`, `npx vitest run`, `npm run lint`.

## Review Focus
1. A car whose OR is a photocopy and later gets the original: the "original to follow" mark must go away.
2. A file a person re-typed by hand (manualTypes) still carries the reading's original/photocopy.
3. The A4 deed with a very long address or two buyers must still fit on one A4 page (wrap, never cut).
4. A sold report on a plate typed differently (spaces, lower case) must still match PRICELIST and the sold sheet.
5. Online Marketing opening New receipt: the server actions must not refuse by role.

### Task 1: Photocopy, original to follow
- `src/lib/docs/analyze.ts`: drop the photocopy flag; `FileResult.copies: DocType[]` (types the file holds as a photocopy, ORIGINAL_ONLY only); `ChecklistItem.toFollow?: true` when present and every file of that type is a copy. `files-card.tsx` shows "Photocopy: original to follow". `buying-case.tsx` and `checks-catalog.ts` wording. Test `tests/docs-analyze.test.ts`: copy → no flag + toFollow; copy + original → no toFollow.

### Task 2: Every IN paper for everyone
- Remove `seesPrivateDocs`, `PRIVATE_DOCS` and their filters (`api/docs/file/[id]/route.ts`, `[plate]/page.tsx`). Tests updated where they name them.

### Task 3: The deed on plain A4
- `src/lib/deed/a4.ts` `deedA4(d: DeedInput, width: Width, open: (keyof DeedInput)[] = []): { lines: A4Line[]; overflow: boolean }` (A4 595×842 pt, Times, wrapped paragraphs, values bold, open keys as blank lines). `deed-form.tsx` "Print on A4" (needs no missing values and the check box; length limits of the form do not apply). The deed card shows on Overview for people without the Sale and transfer tab. Test `tests/deed-a4.test.ts`: wording and values present, open keys blank, a 300-character address still fits (overflow false).

### Task 4: AR for every role, full A4 page
- `navigation.ts` `new` and `deals` roles: ALL. `print-shell.tsx`: Per sheet (1 full page, default / 2 halves), remembered per computer like the paper. Test `tests/navigation.test.ts`: every role has `new` and `deals`.

### Task 5: Sold units to move
- Migration `20261217000200_sold_reports.sql`: `sold_reports(id uuid pk, plate text, note text ≤300, reported_by uuid → profiles, reported_at timestamptz default now(), withdrawn_at, withdrawn_by)`, RLS on, no policies (server only), one open report per plate (partial unique index).
- `roles.ts` `reportsSold(role)` (sales, marketing, managers, admins) and `movesSoldUnits(role)` (sales_manager, admins). Category `sold_reported` (roles sales_manager, right away). `src/lib/sold/to-move.ts` pure `soldToMove(reports, listed, sold, appSold)`; server `loadSoldToMove()`; actions report/withdraw; car page button card; `/sold` card. Test `tests/sold-to-move.test.ts`.

### Task 6: Docs and checks
- FEATURES.md, CLAUDE.md code map, DATABASE.md (`sold_reports`), sections test for the table if needed; tsc, vitest, lint; review.
