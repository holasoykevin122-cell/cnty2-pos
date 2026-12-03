-- ============================================================
--  CNTY2 Jeans · ROLES (administrador / empleado)
--  Se ejecuta UNA vez en: Supabase → SQL Editor → Run.
--  Es seguro volver a correrlo (idempotente).
--
--  ANTES de correrlo:
--   1. Authentication → Users → Add user → "Create new user"
--        viviana@cnty2.app  (administradora)
--        sara@cnty2.app     (empleada)
--        con su contraseña y "Auto Confirm User" marcado.
--
--  Reglas que aplica este script:
--   · sara@cnty2.app     → rol EMPLEADO
--   · viviana@cnty2.app  → rol ADMINISTRADOR
--   · cualquier otra cuenta queda SIN rol (no puede entrar a la app)
--     hasta que se le asigne uno a mano.
--
--  Qué puede hacer cada rol (lo hace cumplir la base de datos):
--   · ADMIN    → todo: ventas, ganancias, gastos, costos, borrar.
--   · EMPLEADO → ver productos, subir stock y fotos, crear productos,
--                registrar, ver y corregir ventas de los últimos 7 días. NO ve ganancias,
--                ni gastos, ni puede borrar productos ni cambiar precios. SÍ puede poner costos.
-- ============================================================

-- ---------- PERFILES (quién es admin / empleado) ----------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  username   text not null,
  role       text not null check (role in ('admin', 'employee')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Rol de quien está conectado (security definer: evita recursión en RLS)
create or replace function public.app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;
grant execute on function public.app_role() to authenticated;

drop policy if exists "ver perfiles" on public.profiles;
create policy "ver perfiles" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.app_role() = 'admin');
-- (sin políticas de insert/update: los roles solo se cambian desde el SQL Editor)

-- ---------- ASIGNAR ROLES ----------
insert into public.profiles (id, username, role)
select id, split_part(email, '@', 1), 'employee'
from auth.users
where lower(email) = 'sara@cnty2.app'
on conflict (id) do update set role = 'employee', username = excluded.username;

insert into public.profiles (id, username, role)
select id, split_part(email, '@', 1), 'admin'
from auth.users
where lower(email) = 'viviana@cnty2.app'
on conflict (id) do update set role = 'admin', username = excluded.username;

-- ---------- COLUMNA DE CATEGORÍA EN GASTOS ----------
alter table public.expenses add column if not exists category text not null default 'Otros';

-- ============================================================
--  POLÍTICAS: los datos pasan a ser de la TIENDA (compartidos),
--  ya no de cada usuario. Lo que cambia es QUÉ puede hacer cada rol.
-- ============================================================
drop policy if exists "own products"  on public.products;
drop policy if exists "own sales"     on public.sales;
drop policy if exists "own sale_items" on public.sale_items;
drop policy if exists "own expenses"  on public.expenses;

-- PRODUCTOS: ambos leen y crean/editan; solo el admin borra
drop policy if exists "staff ve productos"      on public.products;
drop policy if exists "staff crea productos"    on public.products;
drop policy if exists "staff edita productos"   on public.products;
drop policy if exists "admin borra productos"   on public.products;
create policy "staff ve productos" on public.products
  for select to authenticated using (public.app_role() in ('admin', 'employee'));
create policy "staff crea productos" on public.products
  for insert to authenticated with check (public.app_role() in ('admin', 'employee'));
create policy "staff edita productos" on public.products
  for update to authenticated
  using (public.app_role() in ('admin', 'employee'))
  with check (public.app_role() in ('admin', 'employee'));
create policy "admin borra productos" on public.products
  for delete to authenticated using (public.app_role() = 'admin');

-- VENTAS y RENGLONES: solo el admin las consulta (el empleado vende
-- a través de record_sale, que no necesita leerlas)
-- (la lectura de ventas se define más abajo, en "VER / EDITAR / ELIMINAR VENTAS")

-- GASTOS: solo el admin
drop policy if exists "admin gastos" on public.expenses;
create policy "admin gastos" on public.expenses
  for all to authenticated
  using (public.app_role() = 'admin')
  with check (public.app_role() = 'admin');

-- ---------- PROTECCIÓN: la vendedora no cambia el precio de productos ya creados ----------
create or replace function public.products_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- solo aplica a usuarios de la app (no al SQL Editor / service role)
  if auth.uid() is not null and coalesce(public.app_role(), '') <> 'admin' then
    -- La vendedora puede poner y cambiar el COSTO, pero no el precio de un producto ya creado.
    if tg_op = 'UPDATE' then
      new.price          := old.price;
      new.price_variable := old.price_variable;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists products_guard_trg on public.products;
create trigger products_guard_trg
  before insert or update on public.products
  for each row execute function public.products_guard();

-- Cuando el admin define el costo de un producto que se vendió con costo 0,
-- se corrige el costo de esas ventas (ganancia histórica fiel).
create or replace function public.backfill_unit_cost()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.cost = 0 and new.cost > 0 then
    update public.sale_items set unit_cost = new.cost
     where product_id = new.id and unit_cost = 0;
  end if;
  return new;
end;
$$;
drop trigger if exists backfill_unit_cost_trg on public.products;
create trigger backfill_unit_cost_trg
  after update of cost on public.products
  for each row execute function public.backfill_unit_cost();

-- ---------- VENTA ATÓMICA (security definer) ----------
-- Toma el costo desde la base de datos (el empleado no necesita conocerlo).
-- sold_at permite registrar ventas pasadas (ej. las de ayer que no se anotaron).
drop function if exists public.record_sale(jsonb);
create or replace function public.record_sale(items jsonb, sold_at timestamptz default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale_id uuid;
  v_total   numeric := 0;
  v_cost    numeric;
  v_at      timestamptz := coalesce(sold_at, now());
  it        jsonb;
begin
  if public.app_role() is null then
    raise exception 'Sin permiso para registrar ventas';
  end if;
  if v_at > now() + interval '10 minutes' then
    raise exception 'La fecha de la venta no puede ser futura';
  end if;
  if v_at < now() - interval '400 days' then
    raise exception 'La fecha de la venta es demasiado antigua';
  end if;
  if public.app_role() <> 'admin' and v_at < now() - interval '7 days' then
    raise exception 'La vendedora solo puede registrar ventas de los últimos 7 días';
  end if;

  for it in select * from jsonb_array_elements(items) loop
    v_total := v_total + (it->>'qty')::int * (it->>'unit_price')::numeric;
  end loop;

  insert into public.sales (total, created_at) values (v_total, v_at) returning id into v_sale_id;

  for it in select * from jsonb_array_elements(items) loop
    select cost into v_cost from public.products
     where id = (it->>'product_id')::uuid;

    insert into public.sale_items (sale_id, product_id, name, qty, unit_price, unit_cost, created_at)
    values (
      v_sale_id,
      (it->>'product_id')::uuid,
      it->>'name',
      (it->>'qty')::int,
      (it->>'unit_price')::numeric,
      coalesce(v_cost, 0),
      v_at
    );

    update public.products
       set stock = greatest(0, stock - (it->>'qty')::int),
           sold  = sold + (it->>'qty')::int
     where id = (it->>'product_id')::uuid;
  end loop;

  return v_sale_id;
end;
$$;
grant execute on function public.record_sale(jsonb, timestamptz) to authenticated;

-- ---------- VER / EDITAR / ELIMINAR VENTAS ----------
-- El administrador ve todas las ventas. La vendedora (employee) ve y corrige solo
-- las de los últimos 7 días. Cada edición o borrado queda anotado en sales_audit.

drop policy if exists "admin ve ventas"    on public.sales;
drop policy if exists "admin ve renglones" on public.sale_items;
drop policy if exists "staff ve ventas"    on public.sales;
drop policy if exists "staff ve renglones" on public.sale_items;
create policy "staff ve ventas" on public.sales
  for select to authenticated
  using (
    public.app_role() = 'admin'
    or (public.app_role() = 'employee' and created_at >= now() - interval '7 days')
  );
create policy "staff ve renglones" on public.sale_items
  for select to authenticated
  using (
    public.app_role() = 'admin'
    or (public.app_role() = 'employee' and created_at >= now() - interval '7 days')
  );

-- Registro de cambios (solo lo lee el admin; lo escriben las funciones de abajo)
create table if not exists public.sales_audit (
  id         uuid primary key default gen_random_uuid(),
  at         timestamptz not null default now(),
  user_id    uuid default auth.uid(),
  action     text not null,          -- 'delete' | 'edit'
  sale_id    uuid,
  sale_date  timestamptz,
  total      numeric,
  detail     jsonb
);
alter table public.sales_audit enable row level security;
drop policy if exists "admin ve auditoria" on public.sales_audit;
create policy "admin ve auditoria" on public.sales_audit
  for select to authenticated using (public.app_role() = 'admin');

-- Elimina una venta y devuelve las piezas al inventario.
create or replace function public.delete_sale(p_sale_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale public.sales%rowtype;
  v_role text := public.app_role();
  it     record;
begin
  if v_role is null then
    raise exception 'Sin permiso';
  end if;
  select * into v_sale from public.sales where id = p_sale_id;
  if not found then
    raise exception 'La venta no existe';
  end if;
  if v_role <> 'admin' and v_sale.created_at < now() - interval '7 days' then
    raise exception 'Solo el administrador puede eliminar ventas de más de 7 días';
  end if;

  insert into public.sales_audit (action, sale_id, sale_date, total, detail)
  select 'delete', v_sale.id, v_sale.created_at, v_sale.total,
         coalesce(jsonb_agg(jsonb_build_object('name', name, 'qty', qty, 'unit_price', unit_price)), '[]'::jsonb)
  from public.sale_items where sale_id = p_sale_id;

  for it in select product_id, qty from public.sale_items where sale_id = p_sale_id loop
    if it.product_id is not null then
      update public.products
         set stock = stock + it.qty,
             sold  = greatest(0, sold - it.qty)
       where id = it.product_id;
    end if;
  end loop;

  delete from public.sales where id = p_sale_id;  -- sale_items se borra en cascada
end;
$$;
grant execute on function public.delete_sale(uuid) to authenticated;

-- Edita una venta: reemplaza sus renglones (cantidades, precios, productos) y/o la fecha.
create or replace function public.update_sale(p_sale_id uuid, items jsonb, sold_at timestamptz default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale  public.sales%rowtype;
  v_role  text := public.app_role();
  v_total numeric := 0;
  v_cost  numeric;
  v_at    timestamptz;
  v_old   jsonb;
  it      jsonb;
  o       record;
begin
  if v_role is null then
    raise exception 'Sin permiso';
  end if;
  select * into v_sale from public.sales where id = p_sale_id;
  if not found then
    raise exception 'La venta no existe';
  end if;
  if v_role <> 'admin' and v_sale.created_at < now() - interval '7 days' then
    raise exception 'Solo el administrador puede editar ventas de más de 7 días';
  end if;
  if jsonb_array_length(items) = 0 then
    raise exception 'La venta debe tener al menos un producto (para quitarla, elimínala)';
  end if;

  v_at := coalesce(sold_at, v_sale.created_at);
  if v_at > now() + interval '10 minutes' then
    raise exception 'La fecha de la venta no puede ser futura';
  end if;
  if v_at < now() - interval '400 days' then
    raise exception 'La fecha de la venta es demasiado antigua';
  end if;
  if v_role <> 'admin' and v_at < now() - interval '7 days' then
    raise exception 'La vendedora solo puede dejar ventas dentro de los últimos 7 días';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'qty', qty, 'unit_price', unit_price)), '[]'::jsonb)
    into v_old from public.sale_items where sale_id = p_sale_id;
  insert into public.sales_audit (action, sale_id, sale_date, total, detail)
  values ('edit', v_sale.id, v_sale.created_at, v_sale.total,
          jsonb_build_object('antes', v_old, 'despues', items));

  -- 1) devolver al inventario lo de la venta original
  for o in select product_id, qty from public.sale_items where sale_id = p_sale_id loop
    if o.product_id is not null then
      update public.products
         set stock = stock + o.qty,
             sold  = greatest(0, sold - o.qty)
       where id = o.product_id;
    end if;
  end loop;
  delete from public.sale_items where sale_id = p_sale_id;

  -- 2) aplicar los renglones nuevos
  for it in select * from jsonb_array_elements(items) loop
    if (it->>'qty')::int <= 0 then
      raise exception 'La cantidad debe ser mayor a 0';
    end if;
    v_total := v_total + (it->>'qty')::int * (it->>'unit_price')::numeric;
    select cost into v_cost from public.products where id = (it->>'product_id')::uuid;

    insert into public.sale_items (sale_id, product_id, name, qty, unit_price, unit_cost, created_at)
    values (
      p_sale_id,
      (it->>'product_id')::uuid,
      it->>'name',
      (it->>'qty')::int,
      (it->>'unit_price')::numeric,
      coalesce(v_cost, 0),
      v_at
    );
    update public.products
       set stock = greatest(0, stock - (it->>'qty')::int),
           sold  = sold + (it->>'qty')::int
     where id = (it->>'product_id')::uuid;
  end loop;

  update public.sales set total = v_total, created_at = v_at where id = p_sale_id;
end;
$$;
grant execute on function public.update_sale(uuid, jsonb, timestamptz) to authenticated;

-- ---------- COMPROBACIÓN ----------
-- Debe listar un admin y un employee:
select username, role from public.profiles order by role;
