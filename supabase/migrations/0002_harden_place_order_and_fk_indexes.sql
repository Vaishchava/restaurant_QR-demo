-- Tighten place_order RPC so only server-side service_role can execute it
-- (Next.js POST /api/orders verifies the guest JWT first, then passes p_guest_user_id).
-- Also add covering indexes for the remaining 3 FK columns reported by Supabase Advisors.

drop function if exists public.place_order(uuid, uuid, jsonb);

create or replace function public.place_order(
  p_session_id uuid,
  p_guest_user_id uuid,
  p_idempotency_key uuid,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.table_sessions%rowtype;
  v_existing public.orders%rowtype;
  v_item jsonb;
  v_dish_id uuid;
  v_qty integer;
  v_note text;
  v_dish public.dishes%rowtype;
  v_sold_out text[] := '{}';
  v_total_paise integer := 0;
  v_line_total integer := 0;
  v_order_number integer;
  v_is_first_order boolean;
  v_status text;
  v_order_id uuid;
  v_prepared_items jsonb := '[]'::jsonb;
  v_elem jsonb;
begin
  if p_guest_user_id is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  if p_idempotency_key is null then
    raise exception 'IDEMPOTENCY_KEY_REQUIRED' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_CART' using errcode = '22023';
  end if;

  if jsonb_array_length(p_items) > 40 then
    raise exception 'TOO_MANY_ITEMS' using errcode = '22023';
  end if;

  select *
  into v_session
  from public.table_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_session.status <> 'open' then
    raise exception 'SESSION_CLOSED' using errcode = 'P0001';
  end if;

  if not (p_guest_user_id = any(v_session.guest_user_ids)) then
    raise exception 'FORBIDDEN_SESSION' using errcode = '42501';
  end if;

  select *
  into v_existing
  from public.orders
  where table_session_id = p_session_id
    and idempotency_key = p_idempotency_key;

  if found then
    return jsonb_build_object(
      'order_id', v_existing.id,
      'order_number', v_existing.order_number,
      'status', v_existing.status,
      'is_first_order', v_existing.is_first_order,
      'total_paise', v_existing.total_paise,
      'duplicate', true
    );
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_dish_id := (v_item->>'dish_id')::uuid;
    v_qty := (v_item->>'quantity')::integer;
    v_note := left(coalesce(trim(v_item->>'note'), ''), 200);

    if v_qty is null or v_qty < 1 or v_qty > 50 then
      raise exception 'INVALID_QUANTITY' using errcode = '22023';
    end if;

    select *
    into v_dish
    from public.dishes
    where id = v_dish_id
      and restaurant_id = v_session.restaurant_id
    for share;

    if not found then
      raise exception 'INVALID_DISH' using errcode = 'P0002';
    end if;

    if not v_dish.is_available then
      v_sold_out := array_append(v_sold_out, v_dish.name_en);
    else
      v_line_total := v_dish.price_paise * v_qty;
      v_total_paise := v_total_paise + v_line_total;
      v_prepared_items := v_prepared_items || jsonb_build_array(
        jsonb_build_object(
          'dish_id', v_dish.id,
          'dish_name_en', v_dish.name_en,
          'dish_name_mr', v_dish.name_mr,
          'dish_name_hi', v_dish.name_hi,
          'unit_price_paise', v_dish.price_paise,
          'quantity', v_qty,
          'line_total_paise', v_line_total,
          'note', v_note
        )
      );
    end if;
  end loop;

  if array_length(v_sold_out, 1) > 0 then
    raise exception 'SOLD_OUT:%', array_to_string(v_sold_out, ', ') using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_session.restaurant_id::text));

  select coalesce(max(order_number), 0) + 1
  into v_order_number
  from public.orders
  where restaurant_id = v_session.restaurant_id;

  v_is_first_order := (not v_session.is_approved)
    and not exists (
      select 1
      from public.orders
      where table_session_id = p_session_id
        and status <> 'cancelled'
    );

  if v_is_first_order then
    v_status := 'awaiting_approval';
  else
    v_status := 'accepted';
  end if;

  insert into public.orders (
    restaurant_id,
    table_session_id,
    table_id,
    order_number,
    idempotency_key,
    status,
    is_first_order,
    total_paise,
    accepted_at
  )
  values (
    v_session.restaurant_id,
    p_session_id,
    v_session.table_id,
    v_order_number,
    p_idempotency_key,
    v_status,
    v_is_first_order,
    v_total_paise,
    case when v_status = 'accepted' then now() else null end
  )
  returning id into v_order_id;

  for v_elem in select * from jsonb_array_elements(v_prepared_items)
  loop
    insert into public.order_items (
      restaurant_id,
      order_id,
      dish_id,
      dish_name_en,
      dish_name_mr,
      dish_name_hi,
      unit_price_paise,
      quantity,
      line_total_paise,
      note
    )
    values (
      v_session.restaurant_id,
      v_order_id,
      (v_elem->>'dish_id')::uuid,
      v_elem->>'dish_name_en',
      v_elem->>'dish_name_mr',
      v_elem->>'dish_name_hi',
      (v_elem->>'unit_price_paise')::integer,
      (v_elem->>'quantity')::integer,
      (v_elem->>'line_total_paise')::integer,
      v_elem->>'note'
    );
  end loop;

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'status', v_status,
    'is_first_order', v_is_first_order,
    'total_paise', v_total_paise,
    'duplicate', false
  );
end;
$$;

revoke all on function public.place_order(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.place_order(uuid, uuid, uuid, jsonb) to service_role;

create index if not exists service_requests_resolved_by_idx on public.service_requests (resolved_by);
create index if not exists table_sessions_approved_by_idx on public.table_sessions (approved_by);
create index if not exists table_sessions_paid_by_idx on public.table_sessions (paid_by);
