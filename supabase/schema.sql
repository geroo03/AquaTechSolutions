-- Esquema del panel de presupuestos de AquaTech (/presupuestos/).
-- Correrlo una vez en el SQL Editor de un proyecto de Supabase nuevo. No tiene datos.
-- Solo pueden existir usuarios de la lista private.usuarios_permitidos, y cada uno ve solo lo suyo.

create schema if not exists private;

-- Lista de mails habilitados (sin acceso desde la API: está fuera del esquema public)
create table private.usuarios_permitidos (email text primary key);
insert into private.usuarios_permitidos (email) values ('aquatech.cba@gmail.com');

-- Bloquea cualquier alta de usuario que no esté en la lista (equivale a cerrar el registro)
create or replace function private.solo_permitidos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from private.usuarios_permitidos p where lower(p.email) = lower(new.email)) then
    raise exception 'Registro cerrado';
  end if;
  return new;
end;
$$;

create trigger solo_permitidos
  before insert on auth.users
  for each row execute function private.solo_permitidos();

-- Presupuestos: el documento completo en JSON
create table public.presupuestos (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index presupuestos_user_id_idx on public.presupuestos (user_id);
alter table public.presupuestos enable row level security;

create policy "ver los propios" on public.presupuestos for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "crear los propios" on public.presupuestos for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "editar los propios" on public.presupuestos for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "borrar los propios" on public.presupuestos for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Datos del negocio que salen en el PDF (dirección, CUIT…): no están en el código de la web
create table public.emisor (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.emisor enable row level security;

create policy "ver el propio" on public.emisor for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "crear el propio" on public.emisor for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "editar el propio" on public.emisor for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Lista propia de materiales de Martín ("Mis materiales"), editable desde el panel
create table public.catalogo (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.catalogo enable row level security;

create policy "ver el propio" on public.catalogo for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "crear el propio" on public.catalogo for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "editar el propio" on public.catalogo for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Sin acceso anónimo
revoke all on public.presupuestos, public.emisor, public.catalogo from anon;

-- Permisos para los usuarios logueados (RLS filtra lo de cada uno). Los proyectos nuevos de
-- Supabase ya no los dan solos: sin esto todo responde "permission denied".
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on public.presupuestos, public.emisor, public.catalogo to authenticated;
grant all on public.presupuestos, public.emisor, public.catalogo to service_role;

-- Consulta diaria de GitHub Actions (supabase-activo.yml): el plan gratis pausa los proyectos sin
-- actividad. Lee una tabla real (no solo now()) para que cuente como uso de la base; devuelve solo la hora,
-- así anon no ve nada de los datos.
create or replace function public.ping()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$ select now() from (select count(*) from public.presupuestos) as uso $$;
revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
