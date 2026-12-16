# New units handover: docs check column, Telegram, "To move to PRICELIST", two manager roles

17 Dec 2026. Agreed with the owner in conversation.

## Why

Buying adds a unit (a red row A–N on the year's NEW UNITS tab). The docs officer checks the row against the papers; the marketing lead moves units into PRICELIST and prices them. The two jobs are independent: a unit may go on PRICELIST before the docs officer has checked it. Both must know when a unit arrives, and the marketing lead must see what is not on PRICELIST yet, without extra work on the sheet.

## Goals

1. **Column P "DOCS CHECK" on the NEW UNITS tabs.** The owner adds the header and the dropdown (FOR CHECKING, CHECKED, TO FIX). The app writes **FOR CHECKING** into P of a new unit's row when P is blank; the docs officer changes it to CHECKED or TO FIX; the app never changes a value already in P. "New" = arrival date (column A) on or after 17 Dec 2026: the ~900 older rows are left alone. The app writes P only when the tab's P header is filled.
2. **Telegram, once per unit:** a new unit on a NEW UNITS tab → Documentation and the Marketing Manager ("🚗 New unit on 2026 NEW UNITS: GAI1234 19 TOYOTA VIOS, row 897. Docs officer: check the row. Marketing: add it to PRICELIST."). P set to TO FIX → Buying (at most once a day while it says TO FIX). A morning reminder to the Marketing Manager listing the unsold units not on PRICELIST that arrived before today.
3. **"To move to PRICELIST"** on the New cars to price page: every unsold unit on a NEW UNITS tab whose plate is not on PRICELIST (verified or not), newest first, with its arrival date, tab row, the docs officer's P value and Reserved. SOLD on the sold units sheet is left out (as Car documents does). A unit leaves the list once its plate is on PRICELIST.
4. **Two roles:** **Marketing Manager** = Online Marketing + the New cars to price page (and may set a car's first price there) + the two marketing messages. **Sales Manager** = Sales + the Reminders page and the daily list of every due or overdue deal. Neither sees buying prices.

## Non-goals and anti-goals

- No new writes to the PRICELIST tab (the existing first-price write stays as it is). No column Q.
- The app never overwrites a person's value in P, never writes P on rows older than 17 Dec 2026, never colours more than A–N.
- No notification floods: one new-unit message per plate, ever.

## Constraints

- Sheet writes stay minimal: one cell (P) per new unit, only when blank.
- Roles through `src/lib/roles.ts` helpers; a Marketing Manager behaves as Online Marketing everywhere else, a Sales Manager as Sales.
- The role list in the database is a migration (`profiles_role_check`); Claude applies it at the owner's request.

## Approaches considered

- **P written by the app, status of PRICELIST computed in the app (chosen).** One manual step (the docs officer's), nothing new on PRICELIST.
- A dropdown the marketing lead keeps: rejected as redundant (the app sees PRICELIST).
- A column Q written by the app: rejected by the owner (less sheet editing).

## Left to the builder

- Where the morning reminder is scheduled (the existing digests), the dedupe keys, the list's layout.
