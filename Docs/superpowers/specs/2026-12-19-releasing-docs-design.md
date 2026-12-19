# Releasing docs: one request from Sales, one page for the document officer (19 Dec 2026)

**Why:** today a sold car's papers go through OUT documents, a separate "tell the Sales Manager" button and the transfer steps. The real process is shorter:
the salesperson asks for the releasing docs, the document officer (Shyne, Documentation role) hands the originals to the salesperson, the salesperson gives
them to the client, and the Sales Manager moves the car to the sold sheet. The app should follow that.

**Approaches:** (A, picked) the existing "Tell the Sales Manager it's sold" becomes "Sold: request the releasing docs": one press, one record (`sold_reports`),
read by the Sales Manager's list and the document officer's page. (B) a second button and table next to it: two presses for one sale, one gets forgotten.

**Design (approved in chat):**
- Car page: the card "Sold: request the releasing docs" sits on Sale and transfer (on Overview for roles without that tab). Shows who asked and when, then "Papers given to <name> on <date> by <officer>".
- The request sends Telegram to the Sales Manager (as before, `sold_reported`) and to Documentation (new category `release_requested`).
- Page "Releasing docs" (`/releasing`, menu entry following the `transfer` module: Documentation and the Admins): Waiting (car, plate, who asked, when, note, button "Papers given to <name>") and Given (the log: who, when, by whom).
- Database: migration adds `released_at`, `released_by` to `sold_reports`; the app reads them apart, so it works before the migration is applied (no Given yet).
- Not touched: OUT documents and the transfer steps (whether Gold Aces still does LTO transfers is open).
