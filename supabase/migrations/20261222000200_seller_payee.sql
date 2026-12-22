-- Who receives the payment (22 Dec 2026): when the seller is not the owner, or someone else is paid, the seller's form asks that person's full name.
-- It waits in seller_answers and is kept here when Buying saves the Seller card. Safe to run twice.

alter table public.docs_units add column if not exists seller_payee_name text check (seller_payee_name is null or char_length(seller_payee_name) <= 160);

-- the view lists the record's columns as they were when it was made: made again, it has the new one (at the end, so "or replace" is allowed)
create or replace view public.docs_units_current as
  select distinct on (plate_no) * from public.docs_units where archived_at is null order by plate_no, arrival_date desc nulls last, created_at desc;
revoke all on public.docs_units_current from anon, authenticated;
