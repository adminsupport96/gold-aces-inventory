-- Add a car asks more about how Gold Aces buys the car (15 Dec 2026): the seller's contact number, and the case is chosen there
-- (Regular, Encumbered, Company, or Company + financed). The owner number (owner_no) and the renewal date (or_expiry) are columns already.
-- Safe to run twice.

alter table public.docs_units add column if not exists seller_contact text check (seller_contact is null or char_length(seller_contact) <= 60);

-- the view lists the record's columns as they were when it was made: made again, it has the new one (at the end, so "or replace" is allowed)
create or replace view public.docs_units_current as
  select distinct on (plate_no) * from public.docs_units where archived_at is null order by plate_no, arrival_date desc nulls last, created_at desc;
revoke all on public.docs_units_current from anon, authenticated;

-- a company that bought the car under financing: every paper of both lists
alter table public.unit_folders drop constraint if exists unit_folders_case_type_check;
alter table public.unit_folders add constraint unit_folders_case_type_check
  check (case_type in ('clean', 'encumbered', 'encumbered_bank', 'encumbered_financing', 'repo_bank', 'company', 'company_encumbered'));
