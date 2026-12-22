-- Whether Gold Aces has fully paid the seller, or only reserved the car (22 Dec 2026): asked on Add a car with the buying price, changed later on the
-- car's page. Seen by the roles that see the buying price. Not the car's own status (stock_state). Empty on the cars added before. Safe to run twice.

alter table public.docs_units add column if not exists buying_payment text check (buying_payment is null or buying_payment in ('paid', 'reserved'));

-- the view lists the record's columns as they were when it was made: made again, it has the new one (at the end, so "or replace" is allowed)
create or replace view public.docs_units_current as
  select distinct on (plate_no) * from public.docs_units where archived_at is null order by plate_no, arrival_date desc nulls last, created_at desc;
revoke all on public.docs_units_current from anon, authenticated;
