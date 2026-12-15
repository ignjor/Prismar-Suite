-- -----------------------------------------------------------------------------
-- Entrega del pedido independiente del estado de confección de sus productos.
--
-- La vista «Ver pedido» marca el pedido como entregado sin exigir que todas
-- sus líneas estén completas y sin modificar pedido_items.completo. El estado
-- de cada producto y la entrega global del pedido son independientes.
--
-- Cambios mínimos:
--   * assert_pedido_integridad deja de exigir líneas completas para entregar;
--     conserva el invariante de al menos un producto por pedido.
--   * Nueva RPC set_pedido_entregado(uuid): SECURITY DEFINER, search_path='',
--     valida Admin/Manager, bloquea la fila y marca entregado = true.
--   * No se modifica la creación de pedidos, la edición ni los pagos. Un
--     pedido entregado sigue sin poder reabrirse ni editarse.
-- -----------------------------------------------------------------------------

create or replace function public.assert_pedido_integridad(p_pedido_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_pedido_id is null then
    return;
  end if;

  -- Sin pedido no hay nada que comprobar (borrado en cascada).
  if not exists (
    select 1
    from public.pedidos p
    where p.id = p_pedido_id
  ) then
    return;
  end if;

  if not exists (
    select 1
    from public.pedido_items i
    where i.pedido_id = p_pedido_id
  ) then
    raise exception 'El pedido debe tener al menos un producto.'
      using errcode = '23514',
            hint = 'Agrega productos antes de guardar el pedido.';
  end if;
end;
$$;

comment on function public.assert_pedido_integridad(uuid) is
  'Verifica que el pedido conserva al menos una línea. La entrega global es independiente del estado completo de sus líneas.';

comment on column public.pedidos.entregado is
  'Entrega global del pedido. Es independiente del estado completo de sus líneas.';

-- Marca la entrega global sin tocar productos ni pagos. Si el pedido ya está
-- entregado no ejecuta cambios (operación idempotente).
create or replace function public.set_pedido_entregado(p_pedido_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_entregado boolean;
begin
  v_role := public.current_app_role();

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'No tienes permisos para entregar pedidos.'
      using errcode = '42501';
  end if;

  select p.entregado into v_entregado
  from public.pedidos p
  where p.id = p_pedido_id
  for update;

  if not found then
    raise exception 'El pedido no existe o ya no está disponible.'
      using errcode = 'P0002';
  end if;

  if v_entregado then
    return;
  end if;

  update public.pedidos p
     set entregado = true
   where p.id = p_pedido_id;
end;
$$;

comment on function public.set_pedido_entregado(uuid) is
  'Marca la entrega global del pedido sin modificar pedido_items ni pagos. Mantiene los bloqueos de un pedido ya entregado.';

revoke all on function public.set_pedido_entregado(uuid) from public;
revoke all on function public.set_pedido_entregado(uuid) from anon;
grant execute on function public.set_pedido_entregado(uuid) to authenticated;
