-- Repairs start right away (the owner, 23 Dec 2026): nobody approves a repair report any more. Run it once the new app is live.
-- 1. A report still waiting for approval starts, and its car is For repair unless it can be displayed while repaired (as an approval did).
-- 2. The bot's "approver" people only report now, like a repairman.
-- The old approval tables (escalation_chain, repair_approval_asks) stay, unused. Safe to run twice.

with started as (
  update public.car_repairs set approval = 'approved', status = 'IN PROGRESS', approved_at = now() where approval = 'pending' returning id, plate_no, can_display
), noted as (
  insert into public.repair_events (repair_id, kind, detail) select id, 'approved', 'Started: repairs no longer need approval' from started
)
update public.docs_units set stock_state = 'For repair', last_change_source = 'repairs'
where id in (select c.id from public.docs_units_current c join started s on s.plate_no = c.plate_no where s.can_display is not true)
  and (stock_state is null or stock_state = 'Onhand');

update public.repair_people set role = 'repairman', updated_at = now() where role = 'approver';
