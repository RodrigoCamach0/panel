-- xGol+ · paso 6: precios 4,99 / 39,99 USD y monto en bolivianos en cada aviso de pago. Correr DESPUÉS de supabase-5.sql. Se puede correr más de una vez.

update public.ajustes set v = v || '{"mes_usd": 4.99, "anio_usd": 39.99}'::jsonb where k = 'precio';

-- el aviso guarda cuánto se le mostró al cliente (Bs y cotización), para que el administrador lo compare con lo que llegó a Yape
alter table public.pagos add column if not exists monto_bs numeric check (monto_bs is null or (monto_bs > 0 and monto_bs < 100000));
alter table public.pagos add column if not exists tasa numeric check (tasa is null or (tasa > 1 and tasa < 100));

create or replace function public.avisar_pago(p_plan text, p_operacion text, p_monto_bs numeric default null, p_tasa numeric default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Iniciá sesión para avisar el pago.'; end if;
  if p_plan not in ('plus_mes', 'plus_anio') then raise exception 'Plan no válido.'; end if;
  if (select count(*) from public.pagos where user_id = uid and creado > now() - interval '1 day') >= 3 then
    raise exception 'Ya avisaste varios pagos hoy. Te respondemos en cuanto lo revisemos.';
  end if;
  insert into public.pagos (user_id, email, plan, operacion, monto_bs, tasa)
    values (uid, (select email from auth.users where id = uid), p_plan, left(trim(p_operacion), 60),
            case when p_monto_bs > 0 and p_monto_bs < 100000 then round(p_monto_bs, 2) end,
            case when p_tasa > 1 and p_tasa < 100 then round(p_tasa, 2) end);
  return public.mi_plan();
end $$;
drop function if exists public.avisar_pago(text, text);

create or replace function public.admin_pagos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  return coalesce((select jsonb_agg(x order by x.creado desc) from (
    select p.id, p.email, p.plan, p.operacion, p.monto_bs, p.tasa, p.creado, p.estado, s.vence, s.plan as plan_actual
    from public.pagos p left join public.suscripciones s on s.user_id = p.user_id
    where p.estado = 'pendiente' or p.creado > now() - interval '30 days'
    order by (p.estado = 'pendiente') desc, p.creado desc limit 60) x), '[]'::jsonb);
end $$;

revoke all on function public.avisar_pago(text, text, numeric, numeric), public.admin_pagos() from public, anon;
grant execute on function public.avisar_pago(text, text, numeric, numeric), public.admin_pagos() to authenticated;
