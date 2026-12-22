-- Who is selling (22 Dec 2026): the seller answers on the seller's form whether they are the registered owner and whether they receive the payment.
-- The answers wait in seller_answers and are kept here when Buying saves the Seller card. Blank: not answered. Safe to run twice.

alter table public.docs_units add column if not exists seller_is_owner text check (seller_is_owner is null or seller_is_owner in ('yes', 'no'));
alter table public.docs_units add column if not exists seller_gets_payment text check (seller_gets_payment is null or seller_gets_payment in ('yes', 'no'));

-- the view lists the record's columns as they were when it was made: made again, it has the new ones (at the end, so "or replace" is allowed)
create or replace view public.docs_units_current as
  select distinct on (plate_no) * from public.docs_units where archived_at is null order by plate_no, arrival_date desc nulls last, created_at desc;
revoke all on public.docs_units_current from anon, authenticated;
