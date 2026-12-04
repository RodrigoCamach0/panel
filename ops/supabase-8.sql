-- xGol+ · paso 8: las cuentas de dueño (tabla public.admins) tienen Plus siempre, sin vencimiento. Correr DESPUÉS de supabase-7.sql. Se puede correr más de una vez.

create or replace function public.es_plus(uid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = uid)
      or exists (select 1 from public.suscripciones s where s.user_id = uid and s.vence > now() and s.estado in ('prueba', 'activa', 'cancelada'))
$$;

create or replace function public.mi_plan() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); s public.suscripciones; n int; adm boolean;
begin
  if uid is null then return jsonb_build_object('sesion', false); end if;
  adm := public.es_admin();
  select * into s from public.suscripciones where user_id = uid;
  select count(*) into n from public.vistos where user_id = uid and dia = public.hoy_bo();
  return jsonb_build_object(
    'sesion', true, 'plus', public.es_plus(uid),
    'plan', case when adm then 'dueno' else s.plan end,
    'estado', case when adm then 'activa' when s.vence <= now() then 'vencida' else s.estado end,
    'vence', case when adm then null else s.vence end,
    'proveedor', case when adm then 'manual' else s.proveedor end,
    'prueba_disponible', not adm and s.user_id is null,
    'usados', n, 'limite', public.gratis_dia(),
    'pendiente', exists (select 1 from public.pagos where user_id = uid and estado = 'pendiente'),
    'admin', adm,
    'pendientes_admin', case when adm then (select count(*) from public.pagos where estado = 'pendiente') else 0 end);
end $$;

revoke all on function public.es_plus(uuid) from public, anon, authenticated;
revoke all on function public.mi_plan() from public, anon;
grant execute on function public.mi_plan() to authenticated;
