-- A car Gold Aces sold and buys back (15 Dec 2026). Add a car sees that the plate was sold and, on saving, keeps everything of the first time
-- round here before the car starts fresh: the Drive folder it had (renamed "SOLD BEFORE · ... · Mon YYYY", it stays in Sold units), its papers as
-- the app knew them (readings, types, checks), its approval stamps. The car's page shows them, read only, as "Earlier arrival".
-- The first sale stays in car_sales, marked with the earlier arrival, so the car's page shows only the new purchase's sale.
-- Safe to run twice. Apply it BEFORE deploying the app that reads earlier_arrival_id.

create table if not exists public.car_earlier_arrivals (
  id uuid primary key default gen_random_uuid(),
  plate_no text not null check (plate_no = upper(plate_no) and plate_no ~ '^[A-Z0-9]+$'),
  -- the car record of that first time round (one earlier arrival per record)
  unit_id uuid unique references public.docs_units (id) on delete set null,
  sold_on date,
  buyer text,
  folder_id text,
  folder_name text,
  folder_url text,
  -- folder_files rows, unit_workflow row and unit_stage_approvals rows as they were, kept as they were
  files jsonb not null default '[]'::jsonb,
  workflow jsonb,
  approvals jsonb not null default '[]'::jsonb,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists car_earlier_arrivals_plate on public.car_earlier_arrivals (plate_no);
alter table public.car_earlier_arrivals enable row level security;
revoke all on public.car_earlier_arrivals from anon, authenticated;

alter table public.car_sales add column if not exists earlier_arrival_id uuid references public.car_earlier_arrivals (id) on delete set null;
create index if not exists car_sales_earlier_arrival on public.car_sales (earlier_arrival_id) where earlier_arrival_id is not null;
