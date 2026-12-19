# Buyers: registered once, picked on every receipt (19 Dec 2026)

**Why:** each receipt kept the buyer as typed, with no email, so returning buyers were typed again and could not be reached for promotions.

**Design (approved in chat: "search if existing, create if not"):**
- New receipt, step 1: the salesperson searches registered buyers (name or mobile) and picks one, or presses **New buyer**: a full-screen form on the
  salesperson's own device that the client fills (no link). The salesperson then reviews, presses Save and confirms. The buyer's name, contact and
  address fill the receipt and cannot be typed over (Change buyer picks another). A second payment on an existing deal asks nothing.
- The form: full name, mobile (09…, the key: an existing mobile offers that buyer instead of a second one), email, complete address (required);
  birthday, ID type and number (optional); consent to keep the details for the sale (required) and to be contacted about promotions (optional).
- The server refuses a new deal whose contact is not a registered buyer's mobile.
- **Buyers** page (Admins and the Sales Manager, module `buyers`): every buyer, contact, promotions yes/no, registered when and by whom, and the
  receipts' deals found by the mobile number. Sales only search it from New receipt (personal data).
- The deed of sale to the buyer takes the buyer's address and ID from the registered buyer of the sale's name when the sale and the OUT papers lack them.
- Database: migration `20261219000200_buyers.sql` (table `buyers`, service key only; `buyers` added to the module names a grant may hold).

**Approaches:** a link the buyer opens on their own phone (like the seller's link) was set aside: the salesperson hands over their own device instead.
