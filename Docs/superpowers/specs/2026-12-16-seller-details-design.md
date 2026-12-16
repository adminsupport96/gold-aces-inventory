# Seller details from the papers, fewer required papers, and a details sheet for the seller

16 Dec 2026. Agreed with the owner in conversation.

## Why

Buying asks the seller for too many papers, and types details that are already printed on the papers. The owner wants:
- only the essentials required when buying a car, everything else optional;
- the seller's details for the deed taken from the papers (more accurate than staff typing them);
- a sheet the buying team can show the seller to check the details that will go on the deed, **without** showing Gold Aces' name, logo or that a dealer is buying.

The seller never touches the system: no login, no link, no form for the seller.

## Goals

1. **Required when buying (counted as missing until there):** the OR, the CR and the seller's ID (the representative's ID for a company car), plus the seller's **contact number** and **email**. The seller's name comes from the ID.
2. **Every other paper is optional:** it stays on the checklist so it can be uploaded and seen, but never counts as missing and never blocks the car. Which optional papers are listed per scenario comes from the owner's list (see Open).
3. **The reader reads more from the ID:** the holder's address and the ID's expiry, besides the name, ID type and number it reads now. The CR's owner address too, as a fallback when the ID has none (a passport).
4. **Seller details on the car:** the CR owner's name (existing `reg_owner_name`) and address, the owner's (or representative's) ID type, number and expiry, contact number, email, kept as the car record's own columns, filled from the checked CR and ID and editable by a person, like the OR/CR details today.
5. **Hints from the papers** on the car's page: "The CR says: encumbered to BDO", "The CR owner is a company", "The ID's name is not the CR owner: the seller is not the first owner". They fill the case or owner number when blank and warn when they differ from what Buying chose. They never overwrite a person's answer.
6. **Seller's open deed:** the existing deed printer prints the deed with the seller as vendor (name, address, ID from goal 4), the car from the checked OR/CR (`deedCarLines`), and the buyer (vendee) left blank.
7. **Details sheet for the seller (PDF):** a "Download details for the seller" button on the car's page makes a one-page PDF:

```
        DETAILS FOR THE DEED OF SALE
  Please check that everything below is correct.

  SELLER    Name, Address, ID (type, number, expiry), Contact, Email
  VEHICLE   Make / Type, Motor No., Serial No., Color, Plate No.
```

   No logo, no company name, no buyer, no price. The file name is neutral (`Deed details GAI9513.pdf`) and the PDF's title, author, creator and producer properties carry nothing that names Gold Aces. A blank field prints as a visible blank line so the seller can see what is missing. Buying sends the file itself (Messenger, Viber) or shows it on the phone; a correction is made in the app and the PDF downloaded again.

## Non-goals

- No seller-facing page, link or form, and no page without a login.
- No preview or facsimile of the deed itself.
- No signature or acceptance captured from the seller.
- Not reading second versus third owner from the papers (it cannot be told); Buying still says it.

## Anti-goals

- The seller's PDF, its file name or its hidden properties revealing Gold Aces or the dealer.
- A misread detail going onto the deed unchecked: the ID's readings are checked by a person before they fill the car (as the OR/CR's are).
- A hint from the papers overwriting what a person chose.

## Constraints

- New columns are a new migration in `supabase/migrations/`; the owner applies it. Every new column is named in `src/lib/cars/sections.ts` (a test checks it).
- Changing the reader prompt (`src/lib/docs/reader.ts`) means re-pasting `Docs/GROKBOT_SCANNER_ROUTINE.md` into the bot: say so when shipping.
- Roles through `src/lib/roles.ts` helpers only. The PDF button is for those who edit IN documents (`editsPapers`); the seller's details are private like the papers (not shown to Sales or Online Marketing).
- PDF with `pdf-lib` (already used by the deed).
- The new units tab mirror (`SHEET_OWNED`) is not touched: owner number stays a sheet column; the hint only warns when the papers disagree.

## Approaches considered

- **A. A PDF buying downloads and sends (chosen).** Nothing opens to the outside; the company name is hidden by design. Cost: a correction means sending the file again.
- **B. A link the seller opens.** Rejected: the link's address says "gold-aces-inventory", which shows the company, and it would be the app's first page without a login (expiry, guessing, forwarding).
- **C. A preview of the deed itself.** Rejected by the owner: only the information is wanted, not the deed; and the app only prints onto the pre-printed paper, so the deed's wording would have to be redone.
- **A seller form (questions the seller answers).** Dropped: the papers hold everything the deed needs except the contact number and email, which Buying types.

## Decided

- Approach A.
- Required: OR, CR, seller's ID, contact number, email. All else optional.
- The seller's sheet shows seller and vehicle details only; contact and email included.
- The open deed's price is left blank (the owner, 16 Dec 2026). The place is blank too.

## Open (the owner's)

- **The paper list per scenario** (regular, encumbered bank/financing, bank repo, company, company with a loan; first or second owner). Until it comes, every case shows its current list with all but the required ones marked optional.

## The seller is the one on the document (the owner, 16 Dec 2026)

The vendor on the open deed is the **registered owner named on the CR**, whoever brings the car (a second owner sells with the first owner's papers). So:
- vendor name = the CR's owner (`reg_owner_name`, already a column, filled from the checked CR); for a company car, the company's name as on the CR;
- vendor address = the address on the CR; the ID's address only when the CR's cannot be read;
- the required ID = the registered owner's ID (`owner_id`, as today), or the representative's ID for a company car (`representative_id`); its type, number and expiry go on the ID line and the notary line;
- contact number and email are of the person Buying deals with (they may be a second owner): they go on the seller's sheet, not on the deed.

## Calls made after review (Claude's; the owner may change them)

- **Only the IN (buying) papers change.** The sold-stage papers (AR photo, buyer's ID, deed to the buyer) stay required as today.
- **Cars already in the app:** the optional papers apply to every car (they can only lose "missing" marks). Contact number and email are required on Add a car (so only new cars must have them) and are warned on the car's Seller card when blank; they do not enter the papers checklist, so no current car's status changes.
- **An expired ID still counts,** with a warning on the car ("the seller's ID expired on ..."); it is not marked missing.
- **Owner number is never filled by a hint** (it is a sheet column, `SHEET_OWNED`): the hint only warns. The case is filled by a hint only when blank.
- **The open deed prints with blanks allowed** (the deed form's "Still blank" check does not stop this deed). The notary lines carry the seller's name and ID, as the deed to the buyer does for Gold Aces.

## Left to the builder

- Where the seller's details sit on the car's page (likely a "Seller" box on the IN documents tab, next to the deed card), and how the ID's reading is checked (reuse the OR/CR check flow, `confirm.ts`).
- Column names (likely `reg_owner_address`, `seller_id_type`, `seller_id_no`, `seller_id_expiry`, `seller_email`; `reg_owner_name` and `seller_contact` exist).
- Whether contact and email are asked on Add a car (likely: contact is already there; add email next to it, neither blocks saving, both show as missing until filled).
- The PDF's typeface and layout, within the sketch above.
