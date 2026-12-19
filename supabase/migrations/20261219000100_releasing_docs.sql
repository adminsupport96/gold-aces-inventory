-- Releasing docs (19 Dec 2026): the sold report is also the salesperson's request for the releasing docs. The document officer marks when she gave the
-- originals to the salesperson: when and who. Safe to run twice.
alter table public.sold_reports add column if not exists released_at timestamptz;
alter table public.sold_reports add column if not exists released_by uuid references public.profiles (id) on delete set null;
