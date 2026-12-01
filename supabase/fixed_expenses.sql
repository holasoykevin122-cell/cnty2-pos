-- ============================================================
--  CNTY2 Jeans · GASTOS FIJOS + usuario kevin (admin)
--  Se ejecuta en: Supabase → SQL Editor → Run. Es idempotente.
--  Requiere haber corrido antes supabase/roles.sql.
-- ============================================================

-- Plantillas de gastos fijos mensuales (arriendo, nómina, servicios…)
create table if not exists public.fixed_expenses (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  concept    text not null,
  category   text not null default 'Otros',
  amount     numeric not null default 0,   -- monto por defecto (se ajusta cada mes)
  created_at timestamptz not null default now()
);
alter table public.fixed_expenses enable row level security;

drop policy if exists "admin gastos fijos" on public.fixed_expenses;
create policy "admin gastos fijos" on public.fixed_expenses
  for all to authenticated
  using (public.app_role() = 'admin')
  with check (public.app_role() = 'admin');

-- Cada gasto registrado puede venir de un gasto fijo
alter table public.expenses
  add column if not exists fixed_id uuid references public.fixed_expenses (id) on delete set null;
create index if not exists expenses_fixed_idx on public.expenses (fixed_id);

-- Usuario kevin = administrador (crear antes kevin@cnty2.app en Authentication → Users)
insert into public.profiles (id, username, role)
select id, split_part(email, '@', 1), 'admin'
from auth.users
where lower(email) = 'kevin@cnty2.app'
on conflict (id) do update set role = 'admin', username = excluded.username;

select username, role from public.profiles order by role, username;
