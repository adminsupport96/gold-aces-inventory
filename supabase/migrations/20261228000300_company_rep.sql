-- Who signs for a company (28 Dec 2026): a car whose CR names a company keeps the company in reg_owner_name, as printed on the CR, and its
-- representative's full name here, so the papers say "COMPANY, REPRESENTED BY NAME". Safe to run twice.

alter table public.docs_units add column if not exists company_rep_name text check (company_rep_name is null or char_length(company_rep_name) <= 160);

-- the view lists the record's columns as they were when it was made: made again, it has the new one (at the end, so "or replace" is allowed)
create or replace view public.docs_units_current as
  select distinct on (plate_no) * from public.docs_units where archived_at is null order by plate_no, arrival_date desc nulls last, created_at desc;
revoke all on public.docs_units_current from anon, authenticated;
