-- The seller's details for the open deed and the seller's sheet (16 Dec 2026, Docs/superpowers/specs/2026-12-16-seller-details-design.md):
-- the registered owner's address (from the checked CR), the owner's ID (from the ID's reading, checked by a person) and the seller's email.
-- Safe to run twice.

alter table public.docs_units add column if not exists reg_owner_address text check (reg_owner_address is null or char_length(reg_owner_address) <= 300);
alter table public.docs_units add column if not exists seller_id_type text check (seller_id_type is null or char_length(seller_id_type) <= 60);
alter table public.docs_units add column if not exists seller_id_no text check (seller_id_no is null or char_length(seller_id_no) <= 60);
alter table public.docs_units add column if not exists seller_id_expiry date;
alter table public.docs_units add column if not exists seller_email text check (seller_email is null or (char_length(seller_email) <= 120 and seller_email like '%@%'));

-- the view lists the record's columns as they were when it was made: made again, it has the new ones (at the end, so "or replace" is allowed)
create or replace view public.docs_units_current as
  select distinct on (plate_no) * from public.docs_units where archived_at is null order by plate_no, arrival_date desc nulls last, created_at desc;
revoke all on public.docs_units_current from anon, authenticated;
