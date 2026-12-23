-- The seller's own name (23 Dec 2026): asked only when the seller is not the owner on the CR and someone else is paid (a son sells, his mother gets the
-- money). When the seller is the one paid, the name is seller_payee_name. Safe to run twice.

alter table public.docs_units add column if not exists seller_name text check (seller_name is null or char_length(seller_name) <= 160);

-- the view lists the record's columns as they were when it was made: made again, it has the new one (at the end, so "or replace" is allowed)
create or replace view public.docs_units_current as
  select distinct on (plate_no) * from public.docs_units where archived_at is null order by plate_no, arrival_date desc nulls last, created_at desc;
revoke all on public.docs_units_current from anon, authenticated;
