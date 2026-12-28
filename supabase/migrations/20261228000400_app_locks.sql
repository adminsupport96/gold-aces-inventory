-- One run at a time across servers (28 Dec 2026): the 2027 masterfile (src/lib/bible/sheet.ts) is filled by whichever server asks first, and two at once
-- could add the same new car twice. A run takes the row by moving held_until ahead, only when it is past; it lets go at the end, or 2 minutes later by itself.
-- Safe to run twice.
create table if not exists public.app_locks (
  name text primary key,
  held_until timestamptz not null default now()
);
alter table public.app_locks enable row level security;
revoke all on public.app_locks from anon, authenticated;
insert into public.app_locks (name) values ('bible_sheet') on conflict (name) do nothing;
