-- What Gold Aces paid for the car, and the buying team's below price, typed by Buying in Add a car (5 Dec 2026). They belong to the buying side and
-- are NOT the selling department's prices (list_price, target_price, reprice, retarget). Seen only by Super Admin, Admin and Buying (seesBuyingPrice
-- in src/lib/roles.ts): no screen that other roles open reads these columns.

drop view if exists public.docs_units_current;
alter table public.docs_units
  add column if not exists buying_price numeric check (buying_price is null or buying_price >= 0),
  add column if not exists buying_below_price numeric check (buying_below_price is null or buying_below_price >= 0);
create view public.docs_units_current as
  select distinct on (plate_no) * from public.docs_units where archived_at is null order by plate_no, arrival_date desc nulls last, created_at desc;
revoke all on public.docs_units_current from anon, authenticated;
