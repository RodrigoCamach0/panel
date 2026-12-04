-- xGol+ · paso 11: tres planes (Básico 4,99/mes, Pro 9,99/mes, Pro anual 39,99/año). Correr DESPUÉS de supabase-10.sql. Se puede correr más de una vez.
-- plus_mes = Básico (el mensual de siempre), pro_mes = Pro mensual (nuevo), plus_anio = Pro anual (el anual de siempre, ahora con todo lo de Pro).
-- Nivel: 'pro' para Pro, Pro anual, prueba, dueño, colaboradores y afiliados; 'basico' para Básico; nada para Gratis.

alter table public.suscripciones drop constraint if exists suscripciones_plan_check;
alter table public.suscripciones add constraint suscripciones_plan_check check (plan in ('prueba', 'plus_mes', 'pro_mes', 'plus_anio'));
alter table public.pagos drop constraint if exists pagos_plan_check;
alter table public.pagos add constraint pagos_plan_check check (plan in ('plus_mes', 'pro_mes', 'plus_anio'));

update public.ajustes set v = v || '{"mes_usd": 4.99, "pro_usd": 9.99, "anio_usd": 39.99}'::jsonb where k = 'precio';

create or replace function public.nivel_de(uid uuid) returns text language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.admins a where a.user_id = uid) or exists (select 1 from public.roles r where r.user_id = uid) then 'pro'
    else (select case when s.plan = 'plus_mes' then 'basico' else 'pro' end from public.suscripciones s
          where s.user_id = uid and s.vence > now() and s.estado in ('prueba', 'activa', 'cancelada'))
  end
$$;

create or replace function public.mi_plan() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); s public.suscripciones; n int; adm boolean; ro public.roles; equipo text;
begin
  if uid is null then return jsonb_build_object('sesion', false); end if;
  adm := public.es_admin();
  select * into ro from public.roles where user_id = uid;
  equipo := case when adm then 'dueno' else ro.rol end;
  select * into s from public.suscripciones where user_id = uid;
  select count(*) into n from public.vistos where user_id = uid and dia = public.hoy_bo();
  return jsonb_build_object(
    'sesion', true, 'plus', public.es_plus(uid), 'nivel', public.nivel_de(uid),
    'plan', coalesce(equipo, s.plan),
    'estado', case when equipo is not null then 'activa' when s.vence <= now() then 'vencida' else s.estado end,
    'vence', case when equipo is not null then null else s.vence end,
    'proveedor', case when equipo is not null then 'manual' else s.proveedor end,
    'prueba_disponible', equipo is null and s.user_id is null,
    'usados', n, 'limite', public.gratis_dia(),
    'pendiente', exists (select 1 from public.pagos where user_id = uid and estado = 'pendiente'),
    'admin', adm, 'rol', ro.rol, 'codigo', ro.codigo,
    'pendientes_admin', case when adm then (select count(*) from public.pagos where estado = 'pendiente') else 0 end);
end $$;

create or replace function public.avisar_pago(p_plan text, p_operacion text, p_monto_bs numeric default null, p_tasa numeric default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Iniciá sesión para avisar el pago.'; end if;
  if p_plan not in ('plus_mes', 'pro_mes', 'plus_anio') then raise exception 'Plan no válido.'; end if;
  if (select count(*) from public.pagos where user_id = uid and creado > now() - interval '1 day') >= 3 then
    raise exception 'Ya avisaste varios pagos hoy. Te respondemos en cuanto lo revisemos.';
  end if;
  insert into public.pagos (user_id, email, plan, operacion, monto_bs, tasa)
    values (uid, (select email from auth.users where id = uid), p_plan, left(trim(p_operacion), 60),
            case when p_monto_bs > 0 and p_monto_bs < 100000 then round(p_monto_bs, 2) end,
            case when p_tasa > 1 and p_tasa < 100 then round(p_tasa, 2) end);
  return public.mi_plan();
end $$;

-- activar o extender: el plan pasa a ser el del pago y los días se suman desde hoy o desde el vencimiento, lo que sea más tarde
create or replace function public.admin_activar(p_pago bigint, p_dias int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.pagos; dias int;
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  select * into p from public.pagos where id = p_pago;
  if p.id is null then raise exception 'No encontré ese pago.'; end if;
  dias := coalesce(p_dias, case when p.plan = 'plus_anio' then 365 else 30 end);
  insert into public.suscripciones (user_id, plan, estado, vence, proveedor, actualizado)
    values (p.user_id, p.plan, 'activa', now() + make_interval(days => dias), 'yape', now())
    on conflict (user_id) do update set plan = excluded.plan, estado = 'activa', proveedor = 'yape', actualizado = now(),
      vence = greatest(public.suscripciones.vence, now()) + make_interval(days => dias);
  update public.pagos set estado = 'aprobado', revisado = now() where id = p_pago;
  return public.admin_pagos();
end $$;

-- lectura de capturas por día: Gratis 1, Básico 3, Pro 10
create or replace function public.claude_uso() returns jsonb language plpgsql security definer set search_path = '' as $$
declare n int; nv text := public.nivel_de(auth.uid());
begin
  n := public.claude_sumar_uso();
  return jsonb_build_object('usos', n, 'limite', case nv when 'pro' then 10 when 'basico' then 3 else 1 end, 'plus', nv is not null, 'nivel', nv);
end $$;

revoke all on function public.nivel_de(uuid) from public, anon, authenticated;
revoke all on function public.mi_plan(), public.avisar_pago(text, text, numeric, numeric), public.admin_activar(bigint, int), public.claude_uso() from public, anon;
grant execute on function public.mi_plan(), public.avisar_pago(text, text, numeric, numeric), public.admin_activar(bigint, int), public.claude_uso() to authenticated;
