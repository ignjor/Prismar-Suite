-- PRISMAR SUITE · Usuarios (estado final consolidado)
-- -----------------------------------------------------------------------------
-- Equivale a: supabase/migrations/20261212000000_create_users_rbac.sql
-- Requiere el esquema auth de Supabase (auth.users y auth.uid()).
--
-- Nota: la Edge Function admin-users necesita los GRANT manuales de service_role
-- sobre public.users documentados en README.md §9. No forman parte de las migraciones.

begin;

create table public.users (
  id uuid not null,
  role text not null,
  nombre text not null,
  apellido text not null,
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint users_pkey primary key (id),
  constraint users_id_fkey foreign key (id) references auth.users (id) on delete cascade,
  constraint users_role_check check (role in ('admin', 'manager', 'user')),
  constraint users_nombre_check check (
    nombre = btrim(nombre) and char_length(nombre) between 1 and 80
  ),
  constraint users_apellido_check check (
    apellido = btrim(apellido) and char_length(apellido) between 1 and 80
  ),
  constraint users_email_unique unique (email),
  constraint users_email_canonical_check check (email = lower(btrim(email))),
  constraint users_email_format_check check (
    char_length(email) between 3 and 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  )
);

comment on table public.users is
  'Perfil y rol de cada cuenta de Supabase Auth. Fuente de verdad de la autorización.';
comment on column public.users.id is 'Mismo UUID que auth.users.id.';
comment on column public.users.role is 'admin | manager | user. Solo lo modifica la Edge Function admin-users.';
comment on column public.users.email is 'Copia del correo de Supabase Auth, normalizada en minúsculas.';

-- -----------------------------------------------------------------------------
-- Funciones auxiliares
-- -----------------------------------------------------------------------------
-- Devuelve el rol del usuario autenticado. Sin parámetros: el cliente no puede
-- consultar ni elevar el rol de otra persona. SECURITY DEFINER permite leer
-- public.users desde las políticas sin recursión; el search_path vacío y las
-- referencias cualificadas evitan secuestro de objetos.
create function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.role
  from public.users u
  where u.id = auth.uid()
$$;

comment on function public.current_app_role() is
  'Rol del usuario autenticado (auth.uid()) según public.users. Devuelve NULL si no tiene perfil.';

revoke all on function public.current_app_role() from public;
revoke all on function public.current_app_role() from anon;
grant execute on function public.current_app_role() to authenticated;

-- Mantiene updated_at sin intervención del cliente.
create function public.set_users_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger users_set_updated_at
  before update on public.users
  for each row
  execute function public.set_users_updated_at();

-- Impide que el último administrador sea eliminado o degradado.
-- pg_advisory_xact_lock serializa las operaciones concurrentes: la comprobación
-- de "cuántos administradores quedan" se hace dentro del mismo bloqueo, por lo
-- que dos operaciones simultáneas no pueden dejar el sistema sin Admin.
create function public.enforce_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  remaining_admins integer;
begin
  if tg_op = 'DELETE' then
    if old.role <> 'admin' then
      return old;
    end if;
  elsif tg_op = 'UPDATE' then
    if old.role <> 'admin' or new.role = 'admin' then
      return new;
    end if;
  else
    return null;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('prismar-suite.public.users.last_admin')
  );

  select count(*)
    into remaining_admins
  from public.users u
  where u.role = 'admin'
    and u.id <> old.id;

  if remaining_admins = 0 then
    raise exception 'No se puede eliminar ni degradar al último administrador.'
      using errcode = '23514',
            hint = 'Asigna el rol admin a otro usuario antes de continuar.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

comment on function public.enforce_last_admin() is
  'Protección transaccional: impide degradar o eliminar al último Admin.';

create trigger users_enforce_last_admin
  before update or delete on public.users
  for each row
  execute function public.enforce_last_admin();

-- -----------------------------------------------------------------------------
-- RLS y privilegios: lectura del propio perfil; Admin lee todos; nadie escribe
-- -----------------------------------------------------------------------------

alter table public.users enable row level security;

revoke all on public.users from public;
revoke all on public.users from anon;
revoke all on public.users from authenticated;

-- PostgREST necesita SELECT para servir la consulta; las políticas filtran filas.
-- No se conceden INSERT/UPDATE/DELETE: la administración pasa por la Edge
-- Function con la clave privilegiada.
grant select on public.users to authenticated;

create policy "users_select_own_or_admin"
  on public.users
  for select
  to authenticated
  using (
    id = (select auth.uid())
    or public.current_app_role() = 'admin'
  );

commit;
