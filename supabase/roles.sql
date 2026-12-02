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
--                registrar ventas. NO ve ventas históricas, ni ganancias,
--                ni gastos, ni puede borrar ni cambiar costos/precios.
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
drop policy if exists "admin ve ventas"    on public.sales;
drop policy if exists "admin ve renglones" on public.sale_items;
create policy "admin ve ventas" on public.sales
  for select to authenticated using (public.app_role() = 'admin');
create policy "admin ve renglones" on public.sale_items
  for select to authenticated using (public.app_role() = 'admin');

-- GASTOS: solo el admin
drop policy if exists "admin gastos" on public.expenses;
create policy "admin gastos" on public.expenses
  for all to authenticated
  using (public.app_role() = 'admin')
  with check (public.app_role() = 'admin');

-- ---------- PROTECCIÓN: el empleado no toca costo ni precio ----------
create or replace function public.products_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- solo aplica a usuarios de la app (no al SQL Editor / service role)
  if auth.uid() is not null and coalesce(public.app_role(), '') <> 'admin' then
    if tg_op = 'INSERT' then
      new.cost := 0;                       -- el admin lo completa después
    else
      new.cost           := old.cost;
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

-- ---------- ELIMINAR VENTA (solo admin) ----------
-- Borra la venta y devuelve las piezas al inventario.
create or replace function public.delete_sale(p_sale_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  it record;
begin
  if public.app_role() is distinct from 'admin' then
    raise exception 'Solo el administrador puede eliminar ventas';
  end if;
  if not exists (select 1 from public.sales where id = p_sale_id) then
    raise exception 'La venta no existe';
  end if;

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

-- ---------- COMPROBACIÓN ----------
-- Debe listar un admin y un employee:
select username, role from public.profiles order by role;
