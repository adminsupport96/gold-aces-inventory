These are the lacking features that i want to be in the app.

Done on 17 Dec 2026: photocopy papers (original to follow), IN documents open to everyone, AR and deed printed on A4 by everyone, Sales Manager told when a unit is sold.

1. GrokBot entry point (MCP) so the bot can work on the app remotely.
   - What it does: read the cars, and add papers (photos) to a car.
   - Keys: I make my own app API keys, one per account, so the bot only does what that account's role can do. A key is shown once, can be revoked, and shows when it was last used. Every change it makes shows in the history as that person "through GrokBot".
   - Still to decide: where the photos are when I ask Grok to add them (a Telegram chat, a Drive folder, links?). Grok can't send the photo itself, only a link to it, or a program in between has to send it.
   - Keep the old GrokBot scanner entry point; don't remove it.

2. Seller's primary IDs on Add a car (21 Dec 2026).
   - Done: the ID type is chosen first, then the front and back photos (hidden until a type is chosen). The front is read for that type: the number, the expiry, the holder's name (into the CR owner box when it is empty) and the address (saved as the owner's address when no checked CR gives one). A glare warning shows when glare hides part of the name. PRC dates are read month first. Voter's ID, Alien ID (ACR I-Card) and Postal ID were added to the list. The seller's form (the link) picks its ID type from the same list and hides the expiry for IDs that do not expire.
   - Tested with real samples (samples/ids/, kept out of git): PhilSys, driver's license, PRC, passport. All four read right on the front; the license name is cut by glare in my sample, so it warns.
   - Still to test (no samples yet): UMID, SSS ID, Seaman's Book, Voter's ID, Alien ID (ACR I-Card), Postal ID. For Voter's, Alien and Postal the number is not read at all yet (its format is not known): it is typed by hand. Put one photo of each in its samples/ids/ folder.
   - Not added yet: the new MySSS Card (replaces UMID since Oct 2025): needs a sample to know what its front says.

3. PRICELIST tab: the app and the managers editing at the same moment (22 Dec 2026). Skipped for now. Do it before the live app is switched to the real sheet.
   - The problem: Add a car inserts a new row, then fills it in a second step. If a manager adds, deletes or sorts rows between the two (about a second), the details can be written over another car's row.
   - Same problem, smaller: the first price (New cars to price) and the status/remarks (Car Inventory). They check the plate before and after and warn me, but the warning comes after the write.
   - The fix: add the car in one single request (the row and its details together). For the price, the status and clearing the gray, put a hidden tag on the car's row and write to the tagged row, not to a row number. Still to test: does the tag hold when someone sorts the list?
   - Test on the test copy only: add, delete and sort rows while the app writes, then compare every other car before and after.
   - Two small ones to fix with it: a car added as the very last one in VAN may not be counted in the total, and a new row copies red or crossed-out text from the car above it.
   - PRICELIST tab only. NEW UNITS stays as it is.
   - Until it is fixed, if a row looks wrong: File > Version history in Google Sheets.

4. Later idea: the Marketing Manager works in the app instead of the PRICELIST sheet (22 Dec 2026).
   - First do number 3. Then a Price List page in the app that works like the sheet: same sections, columns, order and colors, click a cell and type, saves by itself, copy and paste, undo, history.
   - Move one task at a time: adding a car, then status and remarks, then prices, then removing or moving a car. After each one, lock those cells in the sheet. Each kind of data is edited in one place only.
   - At the end the PRICELIST tab is view only and the app keeps it updated.
   - Move on only when the manager says the app is as quick as the sheet. The manager tries it on the test copy first.
   - Still to ask: what the manager does most often in PRICELIST, and on a computer or a phone?

5. Telegram notifications: what I still have to do (23 Dec 2026). The app's part is done.
   - Vercel > the project > Settings > Environment Variables:
     - CRON_SECRET must be there (any long random text, 16 characters or more). Without it, messages only go out while someone has the app open.
     - APP_URL and APP_BASE_URL: if one has mad.dryveph.io, change it to https://gold-aces-inventory-zl3e.vercel.app
     - After any change there: redeploy, or it does not count.
   - Vercel > Observability > Schedules: "sync-run" should be on the list and its runs should succeed.
   - Each person connects once: open @gold_aces_grok_bot in Telegram, press Start, then in the app open My Telegram, type the Telegram ID (@userinfobot tells it), press Send me a code, type the code. I can see who is connected at the bottom of My Telegram.
   - Start with the Buying team: they get "Cars lacking documents" every 3 days at 9:00 AM.
   - Test mode (PRICELIST_TEST_MODE) is still on: no message for a new unit, or for a car marked for repair on the sheet, until it is off. Do number 3 first.
