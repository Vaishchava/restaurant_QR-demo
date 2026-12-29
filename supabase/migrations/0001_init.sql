-- Smart QR Restaurant System — Initial Schema, RLS, Atomic RPCs, and Realtime
-- Target: Supabase Postgres 15+ (tested on Postgres 17)
-- Every table (except restaurants itself) carries restaurant_id NOT NULL.
-- Money is stored strictly as whole integer paise (>= 0).

create extension if not exists pgcrypto;

-- Non-exposed schema for SECURITY DEFINER RLS helpers
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Core Tables (exact 9 tables per SPEC.md)
-- ---------------------------------------------------------------------------

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  name_mr text not null,
  name_hi text not null,
  city text not null,
  demo_upi_id text not null default 'demo@upi',
  created_at timestamptz not null default now()
);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'kitchen')),
  display_name text not null,
  created_at timestamptz not null default now(),
  unique (restaurant_id, user_id)
);

create table public.dining_tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_number integer not null check (table_number > 0),
  label text not null,
  qr_token text not null unique check (char_length(qr_token) >= 24),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (restaurant_id, table_number)
);

create table public.table_sessions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_id uuid not null references public.dining_tables(id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'closed')),
  is_approved boolean not null default false,
  approved_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  guest_user_ids uuid[] not null default '{}',
  payment_method text check (payment_method in ('upi', 'cash')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid')),
  paid_at timestamptz,
  paid_by uuid references auth.users(id) on delete set null,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

-- At most one open session per table at a time
create unique index table_sessions_one_open_per_table
  on public.table_sessions (table_id)
  where status = 'open';

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  slug text not null,
  name_en text not null,
  name_mr text not null,
  name_hi text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (restaurant_id, slug)
);

create table public.dishes (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  slug text not null,
  name_en text not null,
  name_mr text not null,
  name_hi text not null,
  description_en text not null default '',
  description_mr text not null default '',
  description_hi text not null default '',
  price_paise integer not null check (price_paise >= 0),
  is_veg boolean not null default true,
  serving_vessel text not null check (serving_vessel in ('plate', 'bowl', 'glass')),
  portion_size text not null,
  serves_label text not null,
  image_url text not null default '',
  is_sample_photo boolean not null default true,
  is_available boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (restaurant_id, slug)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_session_id uuid not null references public.table_sessions(id) on delete cascade,
  table_id uuid not null references public.dining_tables(id) on delete cascade,
  order_number integer not null check (order_number > 0),
  idempotency_key uuid not null,
  status text not null default 'awaiting_approval'
    check (status in ('awaiting_approval', 'accepted', 'preparing', 'ready', 'served', 'cancelled')),
  is_first_order boolean not null default false,
  total_paise integer not null check (total_paise >= 0),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid')),
  accepted_at timestamptz,
  preparing_at timestamptz,
  ready_at timestamptz,
  served_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (table_session_id, idempotency_key)
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  dish_id uuid not null references public.dishes(id) on delete restrict,
  dish_name_en text not null,
  dish_name_mr text not null,
  dish_name_hi text not null,
  unit_price_paise integer not null check (unit_price_paise >= 0),
  quantity integer not null check (quantity > 0 and quantity <= 50),
  line_total_paise integer not null check (line_total_paise >= 0),
  note text not null default '',
  created_at timestamptz not null default now()
);

create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_session_id uuid not null references public.table_sessions(id) on delete cascade,
  table_id uuid not null references public.dining_tables(id) on delete cascade,
  request_type text not null check (request_type in ('waiter', 'water', 'bill', 'cleaning')),
  note text not null default '',
  status text not null default 'open' check (status in ('open', 'done')),
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Indexes for foreign keys & hot queries
-- ---------------------------------------------------------------------------

create index staff_user_id_idx on public.staff (user_id);
create index staff_restaurant_id_idx on public.staff (restaurant_id);

create index dining_tables_restaurant_id_idx on public.dining_tables (restaurant_id);

create index table_sessions_restaurant_id_idx on public.table_sessions (restaurant_id);
create index table_sessions_table_id_idx on public.table_sessions (table_id);
create index table_sessions_guest_user_ids_gin on public.table_sessions using gin (guest_user_ids);

create index categories_restaurant_sort_idx on public.categories (restaurant_id, sort_order);

create index dishes_restaurant_category_idx on public.dishes (restaurant_id, category_id, sort_order);
create index dishes_category_id_idx on public.dishes (category_id);

create index orders_restaurant_created_idx on public.orders (restaurant_id, created_at desc);
create index orders_restaurant_status_idx on public.orders (restaurant_id, status);
create index orders_session_id_idx on public.orders (table_session_id);
create index orders_table_id_idx on public.orders (table_id);

create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_restaurant_id_idx on public.order_items (restaurant_id);
create index order_items_dish_id_idx on public.order_items (dish_id);

create index service_requests_restaurant_status_idx on public.service_requests (restaurant_id, status, created_at desc);
create index service_requests_session_id_idx on public.service_requests (table_session_id);
create index service_requests_table_id_idx on public.service_requests (table_id);

-- ---------------------------------------------------------------------------
-- 3. updated_at trigger helper
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger dishes_set_updated_at
  before update on public.dishes
  for each row execute function public.set_updated_at();

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. RLS Helper Functions (stored in non-exposed `private` schema)
-- ---------------------------------------------------------------------------

create or replace function private.is_staff_of(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff s
    where s.restaurant_id = p_restaurant_id
      and s.user_id = (select auth.uid())
      and coalesce(((select auth.jwt())->>'is_anonymous')::boolean, false) = false
  );
$$;

create or replace function private.is_owner_of(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff s
    where s.restaurant_id = p_restaurant_id
      and s.user_id = (select auth.uid())
      and s.role = 'owner'
      and coalesce(((select auth.jwt())->>'is_anonymous')::boolean, false) = false
  );
$$;

create or replace function private.is_guest_of_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1
      from public.table_sessions ts
      where ts.id = p_session_id
        and (select auth.uid()) = any(ts.guest_user_ids)
    );
$$;

create or replace function private.is_guest_of_restaurant(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1
      from public.table_sessions ts
      where ts.restaurant_id = p_restaurant_id
        and (select auth.uid()) = any(ts.guest_user_ids)
    );
$$;

revoke all on function private.is_staff_of(uuid) from public, anon;
revoke all on function private.is_owner_of(uuid) from public, anon;
revoke all on function private.is_guest_of_session(uuid) from public, anon;
revoke all on function private.is_guest_of_restaurant(uuid) from public, anon;

grant execute on function private.is_staff_of(uuid) to authenticated;
grant execute on function private.is_owner_of(uuid) to authenticated;
grant execute on function private.is_guest_of_session(uuid) to authenticated;
grant execute on function private.is_guest_of_restaurant(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Grants (Explicit least-privilege — zero anon access to tables)
-- ---------------------------------------------------------------------------

revoke all on table
  public.restaurants,
  public.staff,
  public.dining_tables,
  public.table_sessions,
  public.categories,
  public.dishes,
  public.orders,
  public.order_items,
  public.service_requests
from anon, authenticated;

grant select on table
  public.restaurants,
  public.staff,
  public.dining_tables,
  public.table_sessions,
  public.categories,
  public.dishes,
  public.orders,
  public.order_items,
  public.service_requests
to authenticated;

grant update (
  name_en,
  name_mr,
  name_hi,
  description_en,
  description_mr,
  description_hi,
  price_paise,
  is_available,
  updated_at
) on table public.dishes to authenticated;

grant update (
  status,
  accepted_at,
  preparing_at,
  ready_at,
  served_at,
  payment_status,
  updated_at
) on table public.orders to authenticated;

grant update (
  status,
  resolved_by,
  resolved_at
) on table public.service_requests to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Row Level Security Policies (enabled & forced on all 9 tables)
-- ---------------------------------------------------------------------------

alter table public.restaurants enable row level security;
alter table public.staff enable row level security;
alter table public.dining_tables enable row level security;
alter table public.table_sessions enable row level security;
alter table public.categories enable row level security;
alter table public.dishes enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.service_requests enable row level security;

alter table public.restaurants force row level security;
alter table public.staff force row level security;
alter table public.dining_tables force row level security;
alter table public.table_sessions force row level security;
alter table public.categories force row level security;
alter table public.dishes force row level security;
alter table public.orders force row level security;
alter table public.order_items force row level security;
alter table public.service_requests force row level security;

-- restaurants
create policy restaurants_select_staff_or_guest
  on public.restaurants for select
  to authenticated
  using (private.is_staff_of(id) or private.is_guest_of_restaurant(id));

-- staff (only permanent staff of the same restaurant can see staff rows)
create policy staff_select_own_restaurant
  on public.staff for select
  to authenticated
  using (private.is_staff_of(restaurant_id));

-- dining_tables (staff only — guests never enumerate tables or qr_tokens)
create policy dining_tables_select_staff
  on public.dining_tables for select
  to authenticated
  using (private.is_staff_of(restaurant_id));

-- table_sessions (staff of restaurant OR anonymous guest attached to THAT session)
create policy table_sessions_select_staff_or_guest
  on public.table_sessions for select
  to authenticated
  using (
    private.is_staff_of(restaurant_id)
    or (select auth.uid()) = any(guest_user_ids)
  );

-- categories (staff or guest with a session at that restaurant)
create policy categories_select_staff_or_guest
  on public.categories for select
  to authenticated
  using (private.is_staff_of(restaurant_id) or private.is_guest_of_restaurant(restaurant_id));

-- dishes (staff or guest read; owner only update)
create policy dishes_select_staff_or_guest
  on public.dishes for select
  to authenticated
  using (private.is_staff_of(restaurant_id) or private.is_guest_of_restaurant(restaurant_id));

create policy dishes_update_owner
  on public.dishes for update
  to authenticated
  using (private.is_owner_of(restaurant_id))
  with check (private.is_owner_of(restaurant_id));

-- orders (staff of restaurant OR guest of that exact session; staff update)
create policy orders_select_staff_or_guest
  on public.orders for select
  to authenticated
  using (
    private.is_staff_of(restaurant_id)
    or private.is_guest_of_session(table_session_id)
  );

create policy orders_update_staff
  on public.orders for update
  to authenticated
  using (private.is_staff_of(restaurant_id))
  with check (private.is_staff_of(restaurant_id));

-- order_items (staff of restaurant OR guest of that exact session via order)
create policy order_items_select_staff_or_guest
  on public.order_items for select
  to authenticated
  using (
    private.is_staff_of(restaurant_id)
    or exists (
      select 1
      from public.orders o
      where o.id = order_items.order_id
        and private.is_guest_of_session(o.table_session_id)
    )
  );

-- service_requests (staff of restaurant OR guest of that exact session; staff update)
create policy service_requests_select_staff_or_guest
  on public.service_requests for select
  to authenticated
  using (
    private.is_staff_of(restaurant_id)
    or private.is_guest_of_session(table_session_id)
  );

create policy service_requests_update_staff
  on public.service_requests for update
  to authenticated
  using (private.is_staff_of(restaurant_id))
  with check (private.is_staff_of(restaurant_id));

-- ---------------------------------------------------------------------------
-- 7. Atomic Order Creation RPC (server-side pricing, sold-out check, idempotency)
-- ---------------------------------------------------------------------------

create or replace function public.place_order(
  p_session_id uuid,
  p_idempotency_key uuid,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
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
  if v_uid is null then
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

  -- Lock table session row so first-order approval check and idempotency stay race-free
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

  if not (v_uid = any(v_session.guest_user_ids)) then
    raise exception 'FORBIDDEN_SESSION' using errcode = '42501';
  end if;

  -- Return existing order if double-tap / retry sends the same idempotency_key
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

  -- Validate every line item strictly against Postgres dishes (ignore any client prices)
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

  -- Serialize order_number generation per restaurant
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

revoke all on function public.place_order(uuid, uuid, jsonb) from public, anon;
grant execute on function public.place_order(uuid, uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Supabase Realtime Publication
-- ---------------------------------------------------------------------------

alter table public.orders replica identity full;
alter table public.service_requests replica identity full;
alter table public.dishes replica identity full;
alter table public.table_sessions replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dishes'
  ) then
    alter publication supabase_realtime add table public.dishes;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'table_sessions'
  ) then
    alter publication supabase_realtime add table public.table_sessions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'service_requests'
  ) then
    alter publication supabase_realtime add table public.service_requests;
  end if;
end;
$$;
