-- PRISMAR SUITE · Gastos del negocio (estado final consolidado)
-- -----------------------------------------------------------------------------
-- Crea public.gastos con sus restricciones, relación opcional con cuentas
-- bancarias, índices, triggers y RLS. Los gastos son movimientos independientes
-- de pedidos y pagos: no modifican el total oficial ni los abonos.
-- Requiere: 01_users.sql, 09_cuentas_bancarias.sql

begin;

create table public.gastos (
  id uuid not null default gen_random_uuid(),
  cuenta_bancaria_id uuid,
  monto numeric not null,
  fecha_cargo date not null default ((now() at time zone 'America/Santiago')::date),
  motivo text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint gastos_pkey primary key (id),
  constraint gastos_cuenta_bancaria_id_fkey
    foreign key (cuenta_bancaria_id) references public.cuentas_bancarias (id)
    on delete set null,
  constraint gastos_monto_check check (
    monto > 0
    and monto = trunc(monto)
    and monto <= 999999999999
  ),
  constraint gastos_motivo_check check (
    char_length(motivo) between 1 and 200
    and motivo = btrim(motivo)
    and btrim(motivo) <> ''
  )
);

comment on table public.gastos is
  'Cargos o gastos realizados por el negocio. Son movimientos independientes de pedidos y pagos.';

comment on column public.gastos.cuenta_bancaria_id is
  'Cuenta bancaria asociada al gasto, opcional e informativa. ON DELETE SET NULL conserva el gasto histórico si la cuenta se elimina.';

comment on column public.gastos.monto is
  'Importe del gasto en pesos chilenos enteros, mayor que cero y de hasta 12 dígitos (equivalente a numeric(12,0)).';

comment on column public.gastos.fecha_cargo is
  'Fecha calendario del cargo (DATE, sin hora). El valor predeterminado usa America/Santiago.';

comment on column public.gastos.motivo is
  'Descripción del gasto (1–200 caracteres, sin espacios externos ni contenido solo de espacios).';

-- Índices respaldados por las consultas reales -----------------------------------
-- cuenta_bancaria_id: integridad de la FK ON DELETE SET NULL y filtros por cuenta.
-- fecha_cargo: filtro mensual y orden descendente estable de Gastos del mes.

create index gastos_cuenta_bancaria_id_idx
  on public.gastos (cuenta_bancaria_id);

create index gastos_fecha_cargo_idx
  on public.gastos (fecha_cargo desc, created_at desc, id desc);

-- Normalización y validaciones ---------------------------------------------------

create function public.normalize_gastos_datos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.motivo := pg_catalog.btrim(coalesce(new.motivo, ''));

  if new.motivo = '' then
    raise exception 'El motivo del gasto es obligatorio.'
      using errcode = '23514';
  end if;

  if pg_catalog.char_length(new.motivo) > 200 then
    raise exception 'El motivo del gasto admite como máximo 200 caracteres.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

comment on function public.normalize_gastos_datos() is
  'Normaliza public.gastos.motivo: elimina espacios externos y exige entre 1 y 200 caracteres.';

create trigger gastos_normalize_datos
  before insert or update of motivo on public.gastos
  for each row
  execute function public.normalize_gastos_datos();

revoke all on function public.normalize_gastos_datos() from public;
revoke all on function public.normalize_gastos_datos() from anon;

-- Fechas -------------------------------------------------------------------------

create function public.set_gastos_timestamps()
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

comment on function public.set_gastos_timestamps() is
  'Mantiene created_at y updated_at de public.gastos sin confiar en el cliente.';

create trigger gastos_set_timestamps
  before insert or update on public.gastos
  for each row
  execute function public.set_gastos_timestamps();

revoke all on function public.set_gastos_timestamps() from public;
revoke all on function public.set_gastos_timestamps() from anon;

-- RLS y privilegios --------------------------------------------------------------

alter table public.gastos enable row level security;

revoke all on public.gastos from public;
revoke all on public.gastos from anon;
revoke all on public.gastos from authenticated;
grant select, insert, update, delete on public.gastos to authenticated;

create policy "gastos_select_admins_managers"
  on public.gastos
  for select
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

create policy "gastos_insert_admins_managers"
  on public.gastos
  for insert
  to authenticated
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "gastos_update_admins_managers"
  on public.gastos
  for update
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'))
  with check (public.current_app_role() in ('admin', 'manager'));

create policy "gastos_delete_admins_managers"
  on public.gastos
  for delete
  to authenticated
  using (public.current_app_role() in ('admin', 'manager'));

commit;
