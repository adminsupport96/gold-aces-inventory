# The seller's link (18 Dec 2026)

## Why
The Seller card's empty boxes (address, ID, contact, email) are filled by the seller, but the seller must not see which system Gold Aces uses.
So Buying sends the seller a plain link; the seller fills in only what is missing; Buying checks it and saves; then the open deed prints as today.

## Goals
- Buying copies a link for one car from the Seller card and sends it (Messenger, SMS).
- The link opens a bare page: no header, menu, logo, company name or app name; tab title "Your details", no app icon.
- It asks only for the Seller card boxes that are still empty (what the card shows, the CR's and the ID's readings included). Filled boxes are not shown. The name is never asked (it comes from the checked CR).
- Nothing missing: the page says "Thank you, nothing more is needed."
- The seller's answers wait on the car, apart from the saved details. The Seller card shows "The seller sent (date): …" with **Use these**, which puts them into the empty boxes (not saved). Buying checks them and presses **Save** as today. Saving clears the waiting answers.

- The link uses a neutral address: `car-details-form.vercel.app` (added in Vercel by the owner on 18 Dec 2026, the same app). That address serves only the seller's page: anything else there is "not found", so the app cannot be reached through it.

## Non-goals
- No list of links, no cancelling a link, no Telegram when the seller answers, no ID photo upload on the page.

## Approaches
- **Signed link, answers kept on the car (picked by the owner).** The link carries the plate and an expiry (7 days), signed; no table of links. Cannot be cancelled early, but once the details are complete it asks nothing.
- A table of links with who/when/used/cancel: more to build for control not needed.
- Answers sent to Buying by Telegram: no database change, but retyping and typos.

## How (builder's calls)
- Token: `signFileToken("seller:" + plate, GROKBOT_CALLBACK_SECRET, now, 7 days)` from `src/lib/docs/signed-url.ts` (the prefix keeps a seller link and a scan-photo link from opening each other). No secret: the Copy link button says it is not set up.
- Address: env `SELLER_LINK_URL` (`https://car-details-form.vercel.app`); the copied link is `<SELLER_LINK_URL>/f/<token>`, the app's own address when it is not set. The proxy answers 404 on that host for every path but `/f/...` (and the page's own assets).
- Page `src/app/f/[token]/` (outside the `(app)` group, so no app shell); `/f/` added to the proxy's public prefixes. Page metadata overrides the title and the icons.
- Database: `docs_units.seller_answers jsonb` and `seller_answered_at timestamptz` (new migration; internal, so listed in `CAR_INTERNAL` of `tests/db/column-guard.test.ts`). The page's save checks only the boxes it asked, with `checkSeller`, and writes only those two columns (the answers replace earlier ones while the link lasts).
- Seller card: **Copy link for the seller** for Buying and Documentation (`editsPapers`), off when nothing is missing or the car is not in Car Inventory.
- Tests: the token (plate, expiry, wrong prefix), which boxes are asked, the answers check.
