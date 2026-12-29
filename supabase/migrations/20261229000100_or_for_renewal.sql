-- The OR box can also say FOR RENEWAL (29 Dec 2026), as in the owner's own bible: picked on the 2027 masterfile or in the app. It is not a Yes, so the car
-- stays NOT YET. Safe to run twice.
alter table public.docs_units drop constraint if exists docs_units_or_receipt_check;
alter table public.docs_units add constraint docs_units_or_receipt_check check (or_receipt in ('Yes', 'No', 'To follow', 'N/A', 'FOR RENEWAL'));
