-- One place per kind of history (4 Dec 2026). Nothing recorded is lost: it moves before its table goes.
--   What changed on a car: docs_unit_history (every box of the car record, prices included).
--   Who did what:          audit_logs (feeds the car's activity history).

-- 1. car_price_history kept every price change a second time (docs_unit_history already has them).
--    Copy over what only it has (the changes made while the prices lived on car_stock), then drop it and its trigger.
insert into public.docs_unit_history (unit_id, plate_no, field, before_value, after_value, actor, source, at)
select p.unit_id, p.plate_no, p.field, p.old_value::text, p.new_value::text, p.changed_by, 'price_history', p.changed_at
from public.car_price_history p
where not exists (
  select 1 from public.docs_unit_history h
  where h.unit_id = p.unit_id and h.field = p.field and abs(extract(epoch from h.at - p.changed_at)) < 5
);
drop trigger if exists docs_units_price_history on public.docs_units;
drop function if exists public.docs_units_price_history();
drop table public.car_price_history;

-- 2. docs_handoff_events kept each handoff a third time (the sale has the dates, audit_logs has who did it).
--    The handoffs imported from the old sheet are only here: they move to audit_logs, where the car's history shows them.
insert into public.audit_logs (actor_id, action, entity, after, created_at)
select e.created_by, 'docs.handoff_sheet', 'unit_folder',
       jsonb_build_object('plate', e.plate_no, 'event', e.event, 'date', e.event_date, 'person', e.person, 'text', e.original_text, 'tab', e.tab),
       coalesce(e.event_date::timestamp at time zone 'Asia/Manila', e.created_at)
from public.docs_handoff_events e
where e.source = 'import';
drop table public.docs_handoff_events;
