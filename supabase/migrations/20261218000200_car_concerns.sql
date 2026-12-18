-- "Raise a concern" (18 Dec 2026): anyone who sees a car can say a detail of it looks wrong (the OR/CR details Buying checked on Add a car,
-- or anything else). The Buying team gets a Telegram message, and the concern shows on the car's page until Buying marks it fixed.
-- The server reads and writes it with the service key only. Safe to run twice.

create table if not exists public.car_concerns (
  id uuid primary key default gen_random_uuid(),
  plate text not null check (plate ~ '^[A-Z0-9]{2,20}$'), -- as the app writes a plate: upper case, no spaces
  note text not null check (char_length(note) between 1 and 500),
  raised_by uuid not null references public.profiles (id) on delete restrict,
  raised_at timestamptz not null default now(),
  fixed_at timestamptz,
  fixed_by uuid references public.profiles (id) on delete set null
);
create index if not exists car_concerns_open on public.car_concerns (plate) where fixed_at is null;

alter table public.car_concerns enable row level security;
revoke all on public.car_concerns from anon, authenticated;
