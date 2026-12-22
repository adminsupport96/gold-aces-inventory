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
