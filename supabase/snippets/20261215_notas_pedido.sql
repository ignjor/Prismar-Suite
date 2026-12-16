-- PRISMAR SUITE · Actualización de bases existentes: Notas del taller por pedido
-- -----------------------------------------------------------------------------
-- Añade public.notas con su FK ON DELETE CASCADE, restricciones, índice,
-- trigger de fechas, RLS y las RPC create_nota_pedido, update_nota_pedido y
-- delete_nota_pedido. Equivalente a 20261215000200_create_notas_pedido.sql.
--
-- Características:
--   * No elimina tablas, columnas ni datos existentes.
--   * Es idempotente: puede ejecutarse de nuevo sin recrear objetos existentes
--     ni duplicar políticas, restricciones, triggers o funciones.
--   * No modifica pedidos ni otras tablas.
--
-- Requisitos:
--   * public.current_app_role() debe existir (RBAC de 20261212000000).
--   * public.pedidos debe existir (Pedidos de 20261213000500).
--
-- Ejecutar manualmente en el SQL Editor con un rol administrativo dentro de su
-- transacción. No se ejecutó contra el proyecto remoto.

begin;

create table if not exists public.notas (
  id uuid not null default gen_random_uuid(),
  pedido_id uuid not null,
  titulo text not null,
  texto text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint notas_pkey primary key (id),
  constraint notas_pedido_id_fkey
    foreign key (pedido_id) references public.pedidos (id) on delete cascade,
  constraint notas_titulo_check check (
    char_length(titulo) between 1 and 100
    and btrim(titulo) <> ''
  ),
  constraint notas_texto_check check (
    char_length(texto) between 1 and 1000
    and btrim(texto) <> ''
  )
);

-- Garantiza las restricciones aunque la tabla ya existiera de una ejecución
-- parcial o de una definición anterior.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'notas_pedido_id_fkey'
      and conrelid = 'public.notas'::regclass
  ) then
    alter table public.notas
      add constraint notas_pedido_id_fkey
      foreign key (pedido_id) references public.pedidos (id) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'notas_titulo_check'
      and conrelid = 'public.notas'::regclass
  ) then
    alter table public.notas
      add constraint notas_titulo_check check (
        char_length(titulo) between 1 and 100
        and btrim(titulo) <> ''
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'notas_texto_check'
      and conrelid = 'public.notas'::regclass
  ) then
    alter table public.notas
      add constraint notas_texto_check check (
        char_length(texto) between 1 and 1000
        and btrim(texto) <> ''
      );
  end if;
end;
$$;

comment on table public.notas is
  'Notas del taller asociadas a un pedido. Un pedido admite hasta 10 notas; las escrituras se realizan mediante RPC autorizadas.';
comment on column public.notas.pedido_id is
  'Pedido al que pertenece la nota. ON DELETE CASCADE: al eliminar el pedido se eliminan sus notas.';
comment on column public.notas.titulo is
  'Título de la nota (1–100 caracteres, no solo espacios).';
comment on column public.notas.texto is
  'Contenido de la nota (1–1000 caracteres, no solo espacios). Se conservan los saltos de línea.';

create index if not exists notas_pedido_id_created_idx
  on public.notas (pedido_id, created_at asc, id asc);

create or replace function public.set_notas_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := pg_catalog.clock_timestamp();
  end if;

  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

comment on function public.set_notas_timestamps() is
  'Mantiene created_at y updated_at de public.notas.';

drop trigger if exists notas_set_timestamps on public.notas;
create trigger notas_set_timestamps
  before insert or update on public.notas
  for each row
  execute function public.set_notas_timestamps();

revoke all on function public.set_notas_timestamps() from public;
revoke all on function public.set_notas_timestamps() from anon;

create or replace function public.create_nota_pedido(
  p_pedido_id uuid,
  p_titulo text,
  p_texto text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_pedido_id uuid;
  v_titulo text;
  v_texto text;
  v_total integer;
  v_nota_id uuid;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para crear notas de pedidos.'
      using errcode = '42501';
  end if;

  v_titulo := pg_catalog.btrim(coalesce(p_titulo, ''));
  v_texto := pg_catalog.btrim(coalesce(p_texto, ''));

  if v_titulo = '' then
    raise exception 'El título de la nota es obligatorio.'
      using errcode = '23514';
  end if;

  if pg_catalog.char_length(v_titulo) > 100 then
    raise exception 'El título de la nota admite como máximo 100 caracteres.'
      using errcode = '23514';
  end if;

  if v_texto = '' then
    raise exception 'El contenido de la nota es obligatorio.'
      using errcode = '23514';
  end if;

  if pg_catalog.char_length(v_texto) > 1000 then
    raise exception 'El contenido de la nota admite como máximo 1000 caracteres.'
      using errcode = '23514';
  end if;

  select p.id into v_pedido_id
  from public.pedidos p
  where p.id = p_pedido_id
  for update;

  if not found then
    raise exception 'El pedido no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;

  select pg_catalog.count(*)::integer into v_total
  from public.notas n
  where n.pedido_id = p_pedido_id;

  if v_total >= 10 then
    raise exception 'El pedido ya tiene el máximo de 10 notas.'
      using errcode = '23514',
            hint = 'Elimina una nota existente antes de crear otra.';
  end if;

  insert into public.notas (pedido_id, titulo, texto)
  values (p_pedido_id, v_titulo, v_texto)
  returning id into v_nota_id;

  return v_nota_id;
end;
$$;

comment on function public.create_nota_pedido(uuid, text, text) is
  'Crea una nota del pedido dentro de una transacción, bloquea la fila del pedido y exige el máximo de 10 notas.';

revoke all on function public.create_nota_pedido(uuid, text, text) from public;
revoke all on function public.create_nota_pedido(uuid, text, text) from anon;
grant execute on function public.create_nota_pedido(uuid, text, text) to authenticated;

create or replace function public.update_nota_pedido(
  p_nota_id uuid,
  p_pedido_id uuid,
  p_titulo text,
  p_texto text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_pedido_id uuid;
  v_nota_id uuid;
  v_titulo text;
  v_texto text;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para actualizar notas de pedidos.'
      using errcode = '42501';
  end if;

  v_titulo := pg_catalog.btrim(coalesce(p_titulo, ''));
  v_texto := pg_catalog.btrim(coalesce(p_texto, ''));

  if v_titulo = '' then
    raise exception 'El título de la nota es obligatorio.'
      using errcode = '23514';
  end if;

  if pg_catalog.char_length(v_titulo) > 100 then
    raise exception 'El título de la nota admite como máximo 100 caracteres.'
      using errcode = '23514';
  end if;

  if v_texto = '' then
    raise exception 'El contenido de la nota es obligatorio.'
      using errcode = '23514';
  end if;

  if pg_catalog.char_length(v_texto) > 1000 then
    raise exception 'El contenido de la nota admite como máximo 1000 caracteres.'
      using errcode = '23514';
  end if;

  select p.id into v_pedido_id
  from public.pedidos p
  where p.id = p_pedido_id
  for update;

  if not found then
    raise exception 'El pedido no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;

  select n.id into v_nota_id
  from public.notas n
  where n.id = p_nota_id
    and n.pedido_id = p_pedido_id
  for update;

  if not found then
    if exists (select 1 from public.notas n where n.id = p_nota_id) then
      raise exception 'La nota no pertenece a este pedido.'
        using errcode = '22023';
    end if;

    raise exception 'La nota no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;

  update public.notas n
     set titulo = v_titulo,
         texto = v_texto
   where n.id = p_nota_id
     and n.pedido_id = p_pedido_id;
end;
$$;

comment on function public.update_nota_pedido(uuid, uuid, text, text) is
  'Actualiza título y contenido de una nota del pedido; la nota debe pertenecer al pedido indicado.';

revoke all on function public.update_nota_pedido(uuid, uuid, text, text) from public;
revoke all on function public.update_nota_pedido(uuid, uuid, text, text) from anon;
grant execute on function public.update_nota_pedido(uuid, uuid, text, text) to authenticated;

create or replace function public.delete_nota_pedido(
  p_nota_id uuid,
  p_pedido_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_pedido_id uuid;
  v_nota_id uuid;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para eliminar notas de pedidos.'
      using errcode = '42501';
  end if;

  select p.id into v_pedido_id
  from public.pedidos p
  where p.id = p_pedido_id
  for update;

  if not found then
    raise exception 'El pedido no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;

  select n.id into v_nota_id
  from public.notas n
  where n.id = p_nota_id
    and n.pedido_id = p_pedido_id
  for update;

  if not found then
    if exists (select 1 from public.notas n where n.id = p_nota_id) then
      raise exception 'La nota no pertenece a este pedido.'
        using errcode = '22023';
    end if;

    raise exception 'La nota no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;

  delete from public.notas n
  where n.id = p_nota_id
    and n.pedido_id = p_pedido_id;
end;
$$;

comment on function public.delete_nota_pedido(uuid, uuid) is
  'Elimina físicamente una nota del pedido; la nota debe pertenecer al pedido indicado.';

revoke all on function public.delete_nota_pedido(uuid, uuid) from public;
revoke all on function public.delete_nota_pedido(uuid, uuid) from anon;
grant execute on function public.delete_nota_pedido(uuid, uuid) to authenticated;

alter table public.notas enable row level security;

revoke all on public.notas from public;
revoke all on public.notas from anon;
revoke all on public.notas from authenticated;
grant select on public.notas to authenticated;

drop policy if exists "notas_select_admins_managers" on public.notas;
create policy "notas_select_admins_managers"
  on public.notas
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

commit;