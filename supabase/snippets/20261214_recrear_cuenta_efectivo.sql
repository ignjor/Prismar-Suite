-- PRISMAR SUITE · Recuperar la cuenta bancaria EFECTIVO
-- -----------------------------------------------------------------------------
-- Cuándo usarlo:
--   Solo si la cuenta bancaria predeterminada EFECTIVO desapareció de
--   public.cuentas_bancarias por una intervención manual o una incidencia.
--   El sistema no permite eliminarla ni editarla; este script es el único
--   mecanismo autorizado para recrearla.
--
-- Cómo usarlo:
--   1. Abrir el SQL Editor de Supabase (o el entorno local que corresponda).
--   2. Ejecutar este archivo completo en una transacción.
--   3. Debe finalizar con el mensaje de verificación.
--
-- Garantías:
--   * No duplica EFECTIVO si ya existe (es seguro ejecutarlo varias veces).
--   * No modifica otras cuentas ni pagos existentes.
--   * No asigna "order" manualmente: lo calcula el trigger con MAX("order") + 1.
--   * Inserta únicamente la fila especial con todos los datos bancarios en NULL.
--   * Mantiene activo = true y es_efectivo = true.
--   * Si el estado de la base impide recrearla, lanza un error explícito.
--   * No forma parte del pipeline de despliegue ni se ejecuta automáticamente.

begin;

do $$
declare
  v_efectivo integer;
  v_conflicto integer;
begin
  if to_regclass('public.cuentas_bancarias') is null then
    raise exception 'No existe public.cuentas_bancarias. Aplica primero la migración o el snippet de cuentas bancarias y pagos.';
  end if;

  select count(*)
    into v_efectivo
  from public.cuentas_bancarias c
  where c.es_efectivo;

  if v_efectivo > 1 then
    raise exception 'Estado inconsistente: existe más de una cuenta marcada como EFECTIVO. Corrige manualmente antes de continuar.';
  end if;

  if v_efectivo = 1 then
    return;
  end if;

  select count(*)
    into v_conflicto
  from public.cuentas_bancarias c
  where c.nombre = 'EFECTIVO';

  if v_conflicto > 0 then
    raise exception 'Estado inconsistente: existe una cuenta llamada EFECTIVO sin la marca es_efectivo. Corrige manualmente antes de continuar.';
  end if;
end;
$$;

-- El trigger assign_cuentas_bancarias_order asigna el siguiente "order" y el
-- trigger de normalización mantiene los datos canónicos. Todos los datos
-- bancarios permanecen en NULL; activo y es_efectivo se fijan en true.
insert into public.cuentas_bancarias (
  nombre,
  banco,
  tipo_cuenta,
  numero_cuenta,
  rut_titular,
  nombre_titular,
  correo,
  activo,
  es_efectivo
)
select
  'EFECTIVO',
  null,
  null,
  null,
  null,
  null,
  null,
  true,
  true
where not exists (
  select 1
  from public.cuentas_bancarias c
  where c.es_efectivo
);

-- Verificación final: si el registro no existe, el script falla en lugar de
-- ocultar el problema.
do $$
declare
  v_efectivo integer;
  v_activo boolean;
  v_datos_en_null boolean;
begin
  select
    count(*),
    bool_and(c.activo),
    bool_and(
      c.banco is null
      and c.tipo_cuenta is null
      and c.numero_cuenta is null
      and c.rut_titular is null
      and c.nombre_titular is null
      and c.correo is null
    )
    into v_efectivo, v_activo, v_datos_en_null
  from public.cuentas_bancarias c
  where c.es_efectivo
    and c.nombre = 'EFECTIVO';

  if v_efectivo <> 1 then
    raise exception 'No se pudo recuperar la cuenta bancaria EFECTIVO: el registro no existe o está duplicado.';
  end if;

  if v_activo is not true then
    raise exception 'La cuenta bancaria EFECTIVO existe pero no está activa. Corrígela manualmente.';
  end if;

  if v_datos_en_null is not true then
    raise exception 'La cuenta bancaria EFECTIVO tiene datos bancarios asignados. Deben permanecer en NULL.';
  end if;
end;
$$;

commit;
