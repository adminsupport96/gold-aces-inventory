-- The AR is made first; its proofs and signed copy come after, on the car (the owner, 23 Dec 2026).
-- 1. A photo of the car's folder can belong to a receipt (the signed copy, the proof of the refund) or to one payment of it (its proof).
-- 2. A cancelled sale's receipts are VOID, and so are those of a changed unit: the new AR carries the same payments, so nothing counts twice.
-- 3. The car given up by a change of unit is cleared on PRICELIST too (a sync job, like a cancel).
-- 4. The OUT documents of a sale that did not continue (the buyer's ID, the deed) leave the car's OUT list: kept with the void receipt, for the record.
-- Safe to run twice.

alter table public.folder_files add column if not exists receipt_id uuid references public.receipts (id) on delete set null;
alter table public.folder_files add column if not exists payment_id uuid references public.receipt_payments (id) on delete set null;
create index if not exists folder_files_receipt_idx on public.folder_files (receipt_id) where receipt_id is not null;

-- the signed copy of a void receipt is kept, but the car's OUT documents no longer count it: the next buyer signs their own
create or replace function public.receipt_was_voided() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.folder_files set archive = 'payment', archive_tag = 'Signed receipt', stage = 'in' where receipt_id = new.id and archive is null;
  return null;
end;
$$;
drop trigger if exists receipt_was_voided on public.receipts;
create trigger receipt_was_voided after update of status on public.receipts for each row
  when (new.status = 'void' and old.status is distinct from 'void') execute function public.receipt_was_voided();

-- the car starts clean for the next buyer: its OUT papers stay with the void receipt, and what was approved on them is taken back
create or replace function public.clear_out_papers(p_plates text[], p_receipt uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.folder_files set archive = 'payment', archive_tag = 'Cancelled sale', stage = 'in', receipt_id = coalesce(receipt_id, p_receipt)
  where plate_no = any (p_plates) and stage = 'out' and archive is null;
  delete from public.unit_stage_approvals where plate_no = any (p_plates);
end;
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
  select id into v_last from public.receipts where deal_id = v_deal.id and status = 'approved' order by created_at desc limit 1;
  update public.receipts set status = 'void', void_reason = v_reason, voided_by = p_actor, voided_at = now() where deal_id = v_deal.id and status = 'approved';
  select array_agg(plate_no) into v_plates from public.deal_units where deal_id = v_deal.id;
  update public.deal_units set active = false where deal_id = v_deal.id;
  update public.unit_folders set deal_id = null where deal_id = v_deal.id; -- the car's folder no longer belongs to this buyer
  update public.deals set status = 'cancelled', cancelled_at = now(), cancel_reason = v_reason, refund_amount = coalesce(p_refund, 0)
  where id = v_deal.id returning * into v_deal;
  v_given := public.close_sold_reports(p_actor, v_plates);
  perform public.clear_out_papers(v_plates, v_last);

  if v_last is not null then perform public.queue_sync(v_last, 'cancel', array['sheets', 'telegram', 'inventory']); end if;

  insert into public.audit_logs (actor_id, action, entity, entity_id, after)
  values (p_actor, 'deal.cancel', 'deal', v_deal.id, jsonb_build_object('deal_no', v_deal.deal_no, 'reason', v_reason, 'refund', coalesce(p_refund, 0), 'received', v_paid));
  return jsonb_build_object('deal_id', v_deal.id, 'deal_no', v_deal.deal_no, 'plates', to_jsonb(v_plates), 'docs_given', v_given);
end;
$$;

create or replace function public.change_unit(p_actor uuid, p_payload jsonb, p_require_proofs boolean default true)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_old public.deals; v_paid numeric; v_again numeric; v_last uuid; v_reason text; v_old_plates text[]; v_new_plates text[]; v_freed text[]; v_given jsonb; v_r jsonb; v_no text; v_to text;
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

  -- the money follows the buyer: the new AR must show at least what the void ones did (counted here, whatever the screen said)
  if exists (select 1 from public.receipts where deal_id = v_old.id and status = 'approved' and payout > 0) then raise exception 'change_after_payout'; end if;
  select coalesce(sum(amount), 0) into v_paid from public.receipts where deal_id = v_old.id and status = 'approved';
  select coalesce(sum(public.to_num(p ->> 'amount')), 0) into v_again from jsonb_array_elements(p_payload -> 'payments') p;
  if v_again < v_paid then raise exception 'carried_less'; end if;

  select string_agg(btrim(u ->> 'make_type') || ' (' || btrim(u ->> 'plate') || ')', ', ') into v_to from jsonb_array_elements(p_payload -> 'units') u;
  v_reason := 'Change unit to ' || coalesce(v_to, 'another car');
  select id into v_last from public.receipts where deal_id = v_old.id and status = 'approved' order by created_at desc limit 1;
  update public.receipts set status = 'void', void_reason = v_reason, voided_by = p_actor, voided_at = now() where deal_id = v_old.id and status = 'approved';
  update public.deal_units set active = false where deal_id = v_old.id;
  update public.unit_folders set deal_id = null where deal_id = v_old.id; -- the car's folder no longer belongs to this buyer
  update public.deals set status = 'cancelled', cancelled_at = now(), cancel_reason = v_reason, refund_amount = 0 where id = v_old.id;
  update public.car_sales set stage = 'cancelled', updated_at = now() where deal_id = v_old.id;
  v_given := public.close_sold_reports(p_actor, v_freed);
  perform public.clear_out_papers(v_freed, v_last);

  v_r := public.submit_receipt(p_actor, p_payload || jsonb_build_object('deal_id', null, 'earlier', v_old.opening_paid::text), p_require_proofs);
  -- the sale stays the salesperson's, whoever makes the change
  update public.deals set changed_from = v_old.id, created_by = v_old.created_by where id = (v_r ->> 'deal_id')::uuid returning deal_no into v_no;
  if v_last is not null then perform public.queue_sync(v_last, 'cancel', array['inventory']); end if;

  insert into public.audit_logs (actor_id, action, entity, entity_id, after)
  values (p_actor, 'deal.change_unit', 'deal', v_old.id, jsonb_build_object('deal_no', v_old.deal_no, 'new_deal_no', v_no, 'to', v_to, 'carried', v_paid));
  return v_r || jsonb_build_object('freed', to_jsonb(v_freed), 'docs_given', v_given, 'carried', v_paid);
end;
$$;

revoke all on function public.receipt_was_voided(), public.clear_out_papers(text[], uuid), public.cancel_deal(uuid, uuid, text, numeric), public.change_unit(uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.cancel_deal(uuid, uuid, text, numeric), public.change_unit(uuid, jsonb, boolean) to service_role;
