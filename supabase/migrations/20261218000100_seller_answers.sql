-- The seller's link (18 Dec 2026, Docs/superpowers/specs/2026-12-18-seller-link-design.md): what the seller sent through the link waits here,
-- apart from the saved seller's details, until Buying uses it and saves (saving clears it). Safe to run twice.

alter table public.docs_units add column if not exists seller_answers jsonb check (seller_answers is null or (jsonb_typeof(seller_answers) = 'object' and pg_column_size(seller_answers) <= 4000));
alter table public.docs_units add column if not exists seller_answered_at timestamptz;

-- the view lists the record's columns as they were when it was made: made again, it has the new ones (at the end, so "or replace" is allowed)
create or replace view public.docs_units_current as
  select distinct on (plate_no) * from public.docs_units where archived_at is null order by plate_no, arrival_date desc nulls last, created_at desc;
revoke all on public.docs_units_current from anon, authenticated;
