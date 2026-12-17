# The owner's notes of 17 Dec 2026: late papers, open papers, AR and deed on A4, sold units to move

**Why.** The buying team can now save a unit with few papers, and some cars come with copies first. Sales need copies of the papers to prove a car is good. Everyone should be able to make the AR and the deed with the right details and print them directly on A4. The Sales Manager removes sold units from PRICELIST and adds them to the sold units sheet, and needs to know which ones.

## Decisions (the owner, 17 Dec 2026)
1. **Photocopies, any car, original to follow.** A photocopy of any paper is accepted for every car (not only encumbered or company cars) and blocks nothing: no warning on the photo. The checklist marks that paper "Photocopy: original to follow" until an original of it is in the folder.
2. **Every IN paper for everyone**, the notarized closed deed included: viewed and downloaded by every role (the private-deed rule is removed).
3. **The deed and the AR on plain A4.**
   - Deed: a new "Print on A4" file sets the whole deed (all its wording, the details in the text) on a plain A4 sheet, black, no pre-printed form needed. The long bond print file and the preview stay. The seller's open deed gets it too (buyer, price and place blank lines). Everyone who can open the car can make it (Claude's call: the deed card also shows on the Overview tab for people without the Sale and transfer tab).
   - AR: the New receipt page and Transactions open to **every role** (owner's choice, knowing a saved AR is a money record: balance, Drive copy, Telegram, car status). The print page gets a **Per sheet** choice: one AR on a full page (the default) or two to a sheet cut in half, as before; the chosen paper stays per computer, A4 being the first.
4. **Sold units to move.**
   - "Tell the Sales Manager it's sold" on a car's page, for Sales, Online Marketing, both managers and the Admins: it records the car, who told and when (a note is optional), and sends the Sales Manager a Telegram message saying who and when.
   - A **Sold units to move** list for the Sales Manager (and the Admins) at the top of Sold units: every reported car, and every car SOLD on the sold units sheet or Sold in the app that is still on PRICELIST, with who reported it and the date, and what is left (off PRICELIST, on the sold units sheet). A car leaves the list by itself when it is off PRICELIST and SOLD on the sold units sheet; a report can be taken back by the Sales Manager, an Admin or the person who made it.
   - The app still writes nothing to PRICELIST or the sold units sheet.

## Non-goals
The paper list per scenario (on hold). Any new write to the sheets. Changing the receipt's money rules.

## Constraints
One new table (`sold_reports`), a migration file the owner applies. Role checks through `src/lib/roles.ts` helpers only.
