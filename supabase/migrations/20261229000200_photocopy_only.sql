-- The CR and OR boxes can also say No - Photocopy Only (29 Dec 2026): only a photocopy is in, the original is to follow. It is not a Yes, so the car stays
-- NOT YET. Safe to run twice.
alter table public.docs_units drop constraint if exists docs_units_cr_check;
alter table public.docs_units add constraint docs_units_cr_check check (cr in ('Yes', 'No', 'To follow', 'N/A', 'No - Photocopy Only'));
alter table public.docs_units drop constraint if exists docs_units_or_receipt_check;
alter table public.docs_units add constraint docs_units_or_receipt_check check (or_receipt in ('Yes', 'No', 'To follow', 'N/A', 'FOR RENEWAL', 'No - Photocopy Only'));
