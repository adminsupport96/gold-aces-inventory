-- "Tell the Sales Manager it's sold" (17 Dec 2026): a person (Sales, Marketing, a manager or an Admin) tells the Sales Manager that a car is sold,
-- so it is taken off PRICELIST and put on the sold units sheet. Who told and when are kept; a report can be taken back.
-- The server reads and writes it with the service key only. Safe to run twice.

create table if not exists public.sold_reports (
  id uuid primary key default gen_random_uuid(),
  plate text not null check (plate ~ '^[A-Z0-9]{2,20}$'), -- as the app writes a plate: upper case, no spaces
  note text check (note is null or char_length(note) <= 300),
  reported_by uuid not null references public.profiles (id) on delete restrict,
  reported_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  withdrawn_by uuid references public.profiles (id) on delete set null
);
create unique index if not exists sold_reports_open on public.sold_reports (plate) where withdrawn_at is null; -- one open report per car

alter table public.sold_reports enable row level security;
revoke all on public.sold_reports from anon, authenticated;
