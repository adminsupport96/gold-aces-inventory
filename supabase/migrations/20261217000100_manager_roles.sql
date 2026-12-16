-- Two more roles (17 Dec 2026): Marketing Manager (Online Marketing, plus New cars to price and the new-unit messages) and Sales Manager
-- (Sales, plus the Reminders page and every due or overdue deal). Nobody changes role by this file: the Super Admin sets them on the Users page.
-- Safe to run twice.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('super_admin', 'admin', 'buying', 'marketing', 'marketing_manager', 'sales', 'sales_manager', 'documentation'));
