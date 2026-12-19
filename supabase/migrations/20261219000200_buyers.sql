-- Buyers (19 Dec 2026): every buyer registered once, from New receipt (the client fills the form on the salesperson's device), then picked on each
-- receipt. The mobile number is the key: one buyer per number. Promotions only for those who agreed. Read and written by the server only. Safe to run twice.

create table if not exists public.buyers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (btrim(full_name) <> '' and char_length(full_name) <= 120),
  mobile text not null check (mobile ~ '^09[0-9]{9}$'),          -- 09171234567
  email text not null check (char_length(email) <= 160 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address text not null check (btrim(address) <> '' and char_length(address) <= 300),
  birthday date,
  id_type text check (id_type is null or char_length(id_type) <= 60),
  id_no text check (id_no is null or char_length(id_no) <= 60),
  privacy_ok_at timestamptz not null,                              -- agreed that Gold Aces keeps the details for the sale
  promo_ok boolean not null default false,                         -- agreed to be contacted about promotions
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists buyers_mobile on public.buyers (mobile);
create index if not exists buyers_name on public.buyers (lower(full_name));

alter table public.buyers enable row level security;
revoke all on public.buyers from anon, authenticated;

-- the Buyers page can be given or hidden on the Users page
alter table public.profiles drop constraint if exists profiles_module_values_check;
alter table public.profiles add constraint profiles_module_values_check check (
  module_grants <@ array['home', 'dash_buy', 'dash_sell', 'dash_payments', 'activity', 'new', 'deals', 'reminders', 'cars', 'pricing', 'documents', 'register', 'add',
    'repairs', 'soldinfo', 'upload', 'transfer', 'settings', 'users', 'sync', 'dashboard', 'approvals', 'cash', 'buyers']
  and module_denies <@ array['home', 'dash_buy', 'dash_sell', 'dash_payments', 'activity', 'new', 'deals', 'reminders', 'cars', 'pricing', 'documents', 'register', 'add',
    'repairs', 'soldinfo', 'upload', 'transfer', 'settings', 'users', 'sync', 'dashboard', 'approvals', 'cash', 'buyers']
);
