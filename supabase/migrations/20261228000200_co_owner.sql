-- A second registered owner (28 Dec 2026): a car owned by two people. The same details as the owner's (their ID, address, contact and email), so both
-- names go on the papers the sellers sign. A car has a co-owner when co_owner_name is filled. Safe to run twice.

alter table public.docs_units add column if not exists co_owner_name text check (co_owner_name is null or char_length(co_owner_name) <= 160);
alter table public.docs_units add column if not exists co_owner_address text check (co_owner_address is null or char_length(co_owner_address) <= 300);
alter table public.docs_units add column if not exists co_owner_id_type text check (co_owner_id_type is null or char_length(co_owner_id_type) <= 60);
alter table public.docs_units add column if not exists co_owner_id_no text check (co_owner_id_no is null or char_length(co_owner_id_no) <= 60);
alter table public.docs_units add column if not exists co_owner_id_expiry date;
alter table public.docs_units add column if not exists co_owner_contact text check (co_owner_contact is null or char_length(co_owner_contact) <= 60);
alter table public.docs_units add column if not exists co_owner_email text check (co_owner_email is null or (char_length(co_owner_email) <= 120 and co_owner_email like '%@%'));

-- the view lists the record's columns as they were when it was made: made again, it has the new ones (at the end, so "or replace" is allowed)
create or replace view public.docs_units_current as
  select distinct on (plate_no) * from public.docs_units where archived_at is null order by plate_no, arrival_date desc nulls last, created_at desc;
revoke all on public.docs_units_current from anon, authenticated;
