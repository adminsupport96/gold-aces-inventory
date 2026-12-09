-- No Google Sheet is read or written any more (7 Dec 2026): the copies of MAD's sheets, their copy function, the old sheet sync states, the sold-sheet
-- grokbot's requests and the saved sheet dashboard go. All were empty when this was written. Their triggers and indexes go with them.
-- Kept: parse_sheet_date (the OR expiry trigger uses it) and car_sales' passbook columns (part of the sale record).

drop function if exists public.replace_sheet_rows(text, text, jsonb);

drop table if exists public.sheet_bank_lines;
drop table if exists public.sheet_sale_payments;
drop table if exists public.sheet_sync_tabs;
drop table if exists public.sheet_purchases;
drop table if exists public.sheet_holds;
drop table if exists public.sheet_sold_rows;
drop table if exists public.sheet_sale_entries;
drop table if exists public.sheet_copy_tabs;
drop table if exists public.sheet_inventory_rows;
drop table if exists public.sheet_sold_info_rows;
drop table if exists public.sheet_in_lieu;
drop table if exists public.sheet_sale_rows;
drop table if exists public.sold_sheet_requests;
drop table if exists public.unit_sheet_sync;
drop table if exists public.dashboard_snapshots;
