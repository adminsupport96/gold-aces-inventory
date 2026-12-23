-- Cancel and change unit on the transaction page (the owner, 23 Dec 2026).
-- 1. The Sales team cancels a deal too, not only the Admins. A cancelled car's open "it is sold" report (and its request for the releasing docs) is closed.
-- 2. change_unit: the buyer takes another car. The old deal is closed as it is (its ARs are not edited) and a new deal is made with a new AR, in one go.
--    What the buyer paid is carried over as "paid before the first receipt". The Marketing Manager, the Sales Manager and the Admins.
-- 3. A change unit AR may have no payment today: submit_receipt accepts that only for a payload that says which deal it changes.
-- Safe to run twice.

alter table public.deals add column if not exists changed_from uuid references public.deals (id) on delete set null;
create index if not exists deals_changed_from_idx on public.deals (changed_from) where changed_from is not null;

do $$
declare
  def text := pg_get_functiondef('public.submit_receipt(uuid, jsonb, boolean)'::regprocedure);
  was constant text := 'if v_paid = 0 and v_payout = 0 and v_due > 0 then raise exception ''payment_required''';
  now_is constant text := 'if v_paid = 0 and v_payout = 0 and v_due > 0 and nullif(p_payload ->> ''changes_deal'', '''') is null then raise exception ''payment_required''';
begin
  if position(now_is in def) > 0 then return; end if;
  if position(was in def) = 0 then raise exception 'submit_receipt is not the version this file expects: nothing was changed'; end if;
  execute replace(def, was, now_is);
end $$;

-- closes the open sold reports of these plates; returns the plates whose releasing docs were already given out
create or replace function public.close_sold_reports(p_actor uuid, p_plates text[])
returns jsonb language sql security definer set search_path = ''
as $$
  with closed as (
    update public.sold_reports set withdrawn_at = now(), withdrawn_by = p_actor
    where plate = any (p_plates) and withdrawn_at is null returning plate, released_at
  )
  select coalesce(jsonb_agg(plate) filter (where released_at is not null), '[]'::jsonb) from closed;
$$;

create or replace function public.cancel_deal(p_actor uuid, p_deal_id uuid, p_reason text, p_refund numeric default 0)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_reason text := btrim(coalesce(p_reason, '')); v_deal public.deals; v_paid numeric; v_last uuid; v_plates text[]; v_given jsonb;
begin
  if not exists (select 1 from public.profiles where id = p_actor and role in ('admin', 'super_admin', 'sales', 'sales_manager')) then raise exception 'not_allowed'; end if;
  if char_length(v_reason) < 3 then raise exception 'reason_required'; end if;
  select * into v_deal from public.deals where id = p_deal_id for update;
  if not found then raise exception 'deal_not_found'; end if;
  if v_deal.status = 'cancelled' then raise exception 'already_cancelled'; end if;
  select coalesce(sum(amount), 0) + v_deal.opening_paid into v_paid from public.receipts where deal_id = v_deal.id and status = 'approved';
  if coalesce(p_refund, 0) < 0 or coalesce(p_refund, 0) > v_paid then raise exception 'refund_invalid'; end if;

  update public.receipts set status = 'rejected', reject_reason = 'The deal was cancelled', reviewed_at = now()
  where deal_id = v_deal.id and status = 'pending';
  select array_agg(plate_no) into v_plates from public.deal_units where deal_id = v_deal.id;
  update public.deal_units set active = false where deal_id = v_deal.id;
  update public.deals set status = 'cancelled', cancelled_at = now(), cancel_reason = v_reason, refund_amount = coalesce(p_refund, 0)
  where id = v_deal.id returning * into v_deal;
  v_given := public.close_sold_reports(p_actor, v_plates);

  select id into v_last from public.receipts where deal_id = v_deal.id and status = 'approved' order by created_at desc limit 1;
  if v_last is not null then perform public.queue_sync(v_last, 'cancel', array['sheets', 'telegram', 'inventory']); end if;

  insert into public.audit_logs (actor_id, action, entity, entity_id, after)
  values (p_actor, 'deal.cancel', 'deal', v_deal.id, jsonb_build_object('deal_no', v_deal.deal_no, 'reason', v_reason, 'refund', coalesce(p_refund, 0)));
  return jsonb_build_object('deal_id', v_deal.id, 'deal_no', v_deal.deal_no, 'plates', to_jsonb(v_plates), 'docs_given', v_given);
end;
$$;

create or replace function public.change_unit(p_actor uuid, p_payload jsonb, p_require_proofs boolean default true)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_old public.deals; v_paid numeric; v_old_plates text[]; v_new_plates text[]; v_freed text[]; v_given jsonb; v_r jsonb; v_no text; v_to text;
begin
  if not exists (select 1 from public.profiles where id = p_actor and role in ('admin', 'super_admin', 'sales_manager', 'marketing_manager')) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('submit_receipt'));
  select * into v_old from public.deals where id = nullif(p_payload ->> 'changes_deal', '')::uuid for update;
  if not found then raise exception 'deal_not_found'; end if;
  if v_old.status = 'cancelled' then raise exception 'deal_cancelled'; end if;
  if v_old.loan_status = 'released' then raise exception 'loan_already_released'; end if;

  select array_agg(plate_no order by position) into v_old_plates from public.deal_units where deal_id = v_old.id;
  select array_agg(public.normalize_plate(u ->> 'plate')) into v_new_plates from jsonb_array_elements(p_payload -> 'units') u;
  select coalesce(array_agg(p), '{}') into v_freed from unnest(v_old_plates) p where p <> all (coalesce(v_new_plates, '{}'));
  if cardinality(v_freed) = 0 then raise exception 'same_unit'; end if;

  -- the money follows the buyer: counted here, whatever the screen said
  select v_old.opening_paid + coalesce(sum(amount), 0) - coalesce(sum(payout), 0) into v_paid from public.receipts where deal_id = v_old.id and status = 'approved';
  if v_paid < 0 then raise exception 'change_after_payout'; end if;

  select string_agg(btrim(u ->> 'make_type') || ' (' || btrim(u ->> 'plate') || ')', ', ') into v_to from jsonb_array_elements(p_payload -> 'units') u;
  update public.deal_units set active = false where deal_id = v_old.id;
  update public.deals set status = 'cancelled', cancelled_at = now(), cancel_reason = 'Change unit to ' || coalesce(v_to, 'another car'), refund_amount = 0 where id = v_old.id;
  update public.car_sales set stage = 'cancelled', updated_at = now() where deal_id = v_old.id;
  v_given := public.close_sold_reports(p_actor, v_freed);

  v_r := public.submit_receipt(p_actor, p_payload || jsonb_build_object('deal_id', null, 'earlier', v_paid::text), p_require_proofs);
  -- the sale stays the salesperson's, whoever makes the change
  update public.deals set changed_from = v_old.id, created_by = v_old.created_by where id = (v_r ->> 'deal_id')::uuid returning deal_no into v_no;

  insert into public.audit_logs (actor_id, action, entity, entity_id, after)
  values (p_actor, 'deal.change_unit', 'deal', v_old.id, jsonb_build_object('deal_no', v_old.deal_no, 'new_deal_no', v_no, 'to', v_to, 'carried', v_paid));
  return v_r || jsonb_build_object('freed', to_jsonb(v_freed), 'docs_given', v_given, 'carried', v_paid);
end;
$$;

revoke all on function public.close_sold_reports(uuid, text[]), public.cancel_deal(uuid, uuid, text, numeric), public.change_unit(uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.cancel_deal(uuid, uuid, text, numeric), public.change_unit(uuid, jsonb, boolean) to service_role;
