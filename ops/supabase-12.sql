-- xGol+ · paso 12: el dueño pone el plan de cualquier cuenta a mano desde «Cuentas» (Gratis, Básico, Pro o Pro anual). Correr DESPUÉS de supabase-11.sql. Se puede correr más de una vez.
-- Básico y Pro: 30 días desde hoy · Pro anual: 365 días · Gratis: el plan vence ahora.

create or replace function public.admin_plan(p_email text, p_plan text, p_dias int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid; dias int;
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'No encontré esa cuenta.'; end if;
  if p_plan = 'gratis' then
    update public.suscripciones set vence = now(), estado = 'vencida', actualizado = now() where user_id = uid;
    return public.admin_cuentas();
  end if;
  if p_plan not in ('plus_mes', 'pro_mes', 'plus_anio') then raise exception 'Plan no válido.'; end if;
  dias := coalesce(p_dias, case when p_plan = 'plus_anio' then 365 else 30 end);
  insert into public.suscripciones (user_id, plan, estado, vence, proveedor, actualizado)
    values (uid, p_plan, 'activa', now() + make_interval(days => dias), 'manual', now())
    on conflict (user_id) do update set plan = excluded.plan, estado = 'activa', proveedor = 'manual', actualizado = now(),
      vence = now() + make_interval(days => dias);
  return public.admin_cuentas();
end $$;

revoke all on function public.admin_plan(text, text, int) from public, anon;
grant execute on function public.admin_plan(text, text, int) to authenticated;
