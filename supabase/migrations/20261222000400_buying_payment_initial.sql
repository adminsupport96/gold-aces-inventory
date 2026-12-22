-- The payment to the seller can also be an initial payment (22 Dec 2026): paid in part, the rest still to pay. Safe to run twice.

alter table public.docs_units drop constraint if exists docs_units_buying_payment_check;
alter table public.docs_units add constraint docs_units_buying_payment_check check (buying_payment is null or buying_payment in ('paid', 'initial', 'reserved'));
