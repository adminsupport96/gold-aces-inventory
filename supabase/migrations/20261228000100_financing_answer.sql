-- Financing approved or not (28 Dec 2026): the Sales Manager answers too, not only the Admins. A financed sale saved before its down payment is
-- known has no loan yet (loan_status 'none'): it waits for the lender like any other, so it can be approved as well.
create or replace function public.set_loan_status(p_actor uuid, p_deal_id uuid, p_status text, p_on date default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_deal public.deals; v_last uuid;
begin
  if not exists (select 1 from public.profiles where id = p_actor and role in ('admin', 'super_admin', 'sales_manager')) then raise exception 'not_allowed'; end if;
  if p_status not in ('waiting', 'released') then raise exception 'loan_status_invalid'; end if;
  select * into v_deal from public.deals where id = p_deal_id for update;
  if not found then raise exception 'deal_not_found'; end if;
  if v_deal.status = 'cancelled' then raise exception 'deal_cancelled'; end if;
  if v_deal.sale_type <> 'financing' then raise exception 'no_loan'; end if;
  update public.deals
  set loan_status = p_status,
      loan_released_on = case when p_status = 'released' then coalesce(p_on, public.manila_today()) end
  where id = v_deal.id returning * into v_deal;
  select id into v_last from public.receipts where deal_id = v_deal.id and status = 'approved' order by created_at desc limit 1;
  if v_last is not null then perform public.queue_sync(v_last, 'edit', array['sheets', 'inventory']); end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, after)
  values (p_actor, 'deal.loan', 'deal', v_deal.id, jsonb_build_object('deal_no', v_deal.deal_no, 'status', p_status, 'on', v_deal.loan_released_on, 'institution', v_deal.institution));
  return jsonb_build_object('deal_id', v_deal.id, 'loan_status', v_deal.loan_status);
end;
$$;

revoke all on function public.set_loan_status(uuid, uuid, text, date) from public, anon, authenticated;
grant execute on function public.set_loan_status(uuid, uuid, text, date) to service_role;
