-- xGol+ · paso 13: códigos de descuento. El dueño los crea en la pestaña «Códigos» del panel del equipo; el cliente lo escribe al confirmar la compra.
-- Correr DESPUÉS de supabase-12.sql. Se puede correr más de una vez.

create table if not exists public.promos (
  codigo text primary key check (codigo ~ '^[A-Z0-9]{3,16}$'),
  pct int not null check (pct between 5 and 90),
  max_usos int check (max_usos is null or max_usos > 0),
  usos int not null default 0,
  vence timestamptz,
  activo boolean not null default true,
  creado timestamptz not null default now()
);
alter table public.promos enable row level security;  -- sin políticas: solo se usa por las funciones de abajo

alter table public.pagos add column if not exists promo text;
alter table public.pagos add column if not exists pct int;

-- porcentaje de un código vigente, o null
create or replace function public.promo_pct(c text) returns int language sql stable security definer set search_path = '' as $$
  select p.pct from public.promos p
  where p.codigo = upper(trim(c)) and p.activo and (p.vence is null or p.vence > now()) and (p.max_usos is null or p.usos < p.max_usos)
$$;

-- el cliente prueba un código antes de pagar
create or replace function public.ver_promo(p_codigo text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c text := upper(regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g')); n int;
begin
  if c !~ '^[A-Z0-9]{3,16}$' then raise exception 'El código tiene letras y números, de 3 a 16.'; end if;
  n := public.promo_pct(c);
  if n is null then raise exception 'El código % no existe o ya no está vigente.', c; end if;
  return jsonb_build_object('codigo', c, 'pct', n);
end $$;

-- avisar el pago, ahora con el código de descuento (opcional)
drop function if exists public.avisar_pago(text, text, numeric, numeric);
create or replace function public.avisar_pago(p_plan text, p_operacion text, p_monto_bs numeric default null, p_tasa numeric default null, p_promo text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c text := nullif(upper(trim(coalesce(p_promo, ''))), ''); n int;
begin
  if uid is null then raise exception 'Iniciá sesión para avisar el pago.'; end if;
  if p_plan not in ('plus_mes', 'pro_mes', 'plus_anio') then raise exception 'Plan no válido.'; end if;
  if (select count(*) from public.pagos where user_id = uid and creado > now() - interval '1 day') >= 3 then
    raise exception 'Ya avisaste varios pagos hoy. Te respondemos en cuanto lo revisemos.';
  end if;
  if c is not null then n := public.promo_pct(c); if n is null then c := null; end if; end if;
  insert into public.pagos (user_id, email, plan, operacion, monto_bs, tasa, promo, pct)
    values (uid, (select email from auth.users where id = uid), p_plan, left(trim(p_operacion), 60),
            case when p_monto_bs > 0 and p_monto_bs < 100000 then round(p_monto_bs, 2) end,
            case when p_tasa > 1 and p_tasa < 100 then round(p_tasa, 2) end, c, n);
  return public.mi_plan();
end $$;

-- activar: igual que el paso 11, y suma un uso al código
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
  if p.promo is not null and p.estado <> 'aprobado' then update public.promos set usos = usos + 1 where codigo = p.promo; end if;
  update public.pagos set estado = 'aprobado', revisado = now() where id = p_pago;
  return public.admin_pagos();
end $$;

create or replace function public.admin_pagos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  return coalesce((select jsonb_agg(x order by x.creado desc) from (
    select p.id, p.email, p.plan, p.operacion, p.monto_bs, p.tasa, p.creado, p.estado, p.promo, p.pct, s.vence, s.plan as plan_actual
    from public.pagos p left join public.suscripciones s on s.user_id = p.user_id
    where p.estado = 'pendiente' or p.creado > now() - interval '30 days'
    order by (p.estado = 'pendiente') desc, p.creado desc limit 60) x), '[]'::jsonb);
end $$;

-- panel del dueño: listar, crear o cambiar códigos
create or replace function public.admin_promos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  return coalesce((select jsonb_agg(to_jsonb(p) order by p.activo desc, p.creado desc) from public.promos p), '[]'::jsonb);
end $$;

create or replace function public.admin_promo(p_codigo text, p_pct int default null, p_max int default null, p_dias int default null, p_activo boolean default true) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c text := upper(regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g'));
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  if c !~ '^[A-Z0-9]{3,16}$' then raise exception 'El código tiene letras y números, de 3 a 16.'; end if;
  if p_pct is null then
    update public.promos set activo = p_activo where codigo = c;
  else
    if p_pct < 5 or p_pct > 90 then raise exception 'El descuento va de 5 a 90 %%.'; end if;
    insert into public.promos (codigo, pct, max_usos, vence, activo)
      values (c, p_pct, nullif(p_max, 0), case when p_dias > 0 then now() + make_interval(days => p_dias) end, true)
      on conflict (codigo) do update set pct = excluded.pct, max_usos = excluded.max_usos, vence = excluded.vence, activo = true;
  end if;
  return public.admin_promos();
end $$;

revoke all on function public.promo_pct(text) from public, anon, authenticated;
revoke all on function public.ver_promo(text), public.avisar_pago(text, text, numeric, numeric, text), public.admin_activar(bigint, int), public.admin_pagos(), public.admin_promos(), public.admin_promo(text, int, int, int, boolean) from public, anon;
grant execute on function public.ver_promo(text) to anon, authenticated;
grant execute on function public.avisar_pago(text, text, numeric, numeric, text), public.admin_activar(bigint, int), public.admin_pagos(), public.admin_promos(), public.admin_promo(text, int, int, int, boolean) to authenticated;
