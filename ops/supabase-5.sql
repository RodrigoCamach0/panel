-- xGol+ · paso 5: plan Plus (suscripciones). Correr DESPUÉS de supabase-4.sql. Se puede correr más de una vez.
-- Pago por ahora con QR de Yape: el usuario avisa "ya pagué" y el administrador lo activa desde el panel.
-- Más adelante, el webhook de Polar (Edge Function con service_role) escribe en la misma tabla.
-- Regla: nadie escribe suscripciones desde el navegador; solo funciones del servidor que revisan quién llama.

-- ============ tablas ============
create table if not exists public.suscripciones (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null check (plan in ('prueba', 'plus_mes', 'plus_anio')),
  estado text not null check (estado in ('prueba', 'activa', 'cancelada', 'vencida', 'pago_fallido')),
  vence timestamptz not null,
  proveedor text not null default 'yape' check (proveedor in ('yape', 'polar', 'manual')),
  cliente_id text,               -- id del cliente en el proveedor (Polar), vacío con Yape
  actualizado timestamptz not null default now()
);
create table if not exists public.admins (user_id uuid primary key references auth.users (id) on delete cascade);
create table if not exists public.ajustes (k text primary key, v jsonb not null);
create table if not exists public.pagos (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text,
  plan text not null check (plan in ('plus_mes', 'plus_anio')),
  operacion text not null check (length(operacion) between 3 and 60),
  creado timestamptz not null default now(),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobado', 'rechazado')),
  revisado timestamptz
);
-- análisis completo de cada partido (lo sube el robot con service_role); el navegador lo pide con ver_analisis()
create table if not exists public.analisis (
  k text primary key check (length(k) < 200),
  dia date not null,
  d jsonb not null check (pg_column_size(d) < 60000),
  actualizado timestamptz not null default now()
);
create index if not exists analisis_dia on public.analisis (dia);
-- qué partidos abrió hoy cada cuenta gratis (3 por día)
create table if not exists public.vistos (
  user_id uuid not null references auth.users (id) on delete cascade,
  dia date not null,
  k text not null,
  primary key (user_id, dia, k)
);

-- ============ RLS y permisos: el navegador solo lee lo suyo ============
alter table public.suscripciones enable row level security;
alter table public.admins enable row level security;
alter table public.ajustes enable row level security;
alter table public.pagos enable row level security;
alter table public.analisis enable row level security;
alter table public.vistos enable row level security;
revoke all on public.suscripciones, public.admins, public.ajustes, public.pagos, public.analisis, public.vistos from anon, authenticated;

grant select on public.suscripciones to authenticated;
drop policy if exists "ver mi suscripcion" on public.suscripciones;
create policy "ver mi suscripcion" on public.suscripciones for select to authenticated using (user_id = (select auth.uid()));

grant select on public.pagos to authenticated;
drop policy if exists "ver mis pagos" on public.pagos;
create policy "ver mis pagos" on public.pagos for select to authenticated using (user_id = (select auth.uid()));

grant select on public.ajustes to anon, authenticated;   -- precio y cambio del día: públicos
drop policy if exists "leer ajustes" on public.ajustes;
create policy "leer ajustes" on public.ajustes for select to anon, authenticated using (true);
insert into public.ajustes (k, v) values ('precio', '{"mes_usd": 5, "anio_usd": 40, "prueba_dias": 7, "gratis_dia": 3}') on conflict (k) do nothing;
-- admins, analisis y vistos: sin políticas ni permisos (solo las funciones de abajo y el service_role)

-- ============ ayudantes ============
create or replace function public.hoy_bo() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'America/La_Paz')::date $$;
create or replace function public.es_plus(uid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.suscripciones s where s.user_id = uid and s.vence > now() and s.estado in ('prueba', 'activa', 'cancelada'))
$$;
create or replace function public.es_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid())
$$;
create or replace function public.gratis_dia() returns int language sql stable security definer set search_path = '' as $$
  select coalesce((select (v->>'gratis_dia')::int from public.ajustes where k = 'precio'), 3)
$$;

-- ============ para el usuario ============
-- mi plan: estado, vencimiento, cuántos partidos gratis usó hoy, si puede empezar la prueba y si es administrador
create or replace function public.mi_plan() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); s public.suscripciones; n int;
begin
  if uid is null then return jsonb_build_object('sesion', false); end if;
  select * into s from public.suscripciones where user_id = uid;
  select count(*) into n from public.vistos where user_id = uid and dia = public.hoy_bo();
  return jsonb_build_object(
    'sesion', true, 'plus', public.es_plus(uid),
    'plan', s.plan, 'estado', case when s.vence <= now() then 'vencida' else s.estado end, 'vence', s.vence, 'proveedor', s.proveedor,
    'prueba_disponible', s.user_id is null,
    'usados', n, 'limite', public.gratis_dia(),
    'pendiente', exists (select 1 from public.pagos where user_id = uid and estado = 'pendiente'),
    'admin', public.es_admin(),
    'pendientes_admin', case when public.es_admin() then (select count(*) from public.pagos where estado = 'pendiente') else 0 end);
end $$;

-- prueba gratis: una sola vez por cuenta (si ya tuvo cualquier plan, no)
create or replace function public.iniciar_prueba() returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); dias int := coalesce((select (v->>'prueba_dias')::int from public.ajustes where k = 'precio'), 7);
begin
  if uid is null then raise exception 'Iniciá sesión para empezar la prueba.'; end if;
  insert into public.suscripciones (user_id, plan, estado, vence, proveedor) values (uid, 'prueba', 'prueba', now() + make_interval(days => dias), 'manual')
    on conflict (user_id) do nothing;
  if not found then raise exception 'La prueba gratis ya se usó en esta cuenta.'; end if;
  return public.mi_plan();
end $$;

-- "ya pagué con Yape": queda pendiente hasta que el administrador lo revise (máximo 3 avisos por día)
create or replace function public.avisar_pago(p_plan text, p_operacion text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Iniciá sesión para avisar el pago.'; end if;
  if p_plan not in ('plus_mes', 'plus_anio') then raise exception 'Plan no válido.'; end if;
  if (select count(*) from public.pagos where user_id = uid and creado > now() - interval '1 day') >= 3 then
    raise exception 'Ya avisaste varios pagos hoy. Te respondemos en cuanto lo revisemos.';
  end if;
  insert into public.pagos (user_id, email, plan, operacion)
    values (uid, (select email from auth.users where id = uid), p_plan, left(trim(p_operacion), 60));
  return public.mi_plan();
end $$;

-- análisis completo: Plus ve todo; gratis, hasta 3 partidos distintos por día (volver a abrir uno ya visto no cuenta)
-- ks nulo = "los que ya puedo ver" (Plus: los de los últimos días; gratis: los que abrió hoy)
create or replace function public.ver_analisis(ks text[] default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); hoy date := public.hoy_bo(); lim int := public.gratis_dia(); n int; x text; res jsonb := '{}'::jsonb; dd jsonb; sin_cupo boolean := false;
begin
  if uid is null then return jsonb_build_object('error', 'sesion'); end if;
  if public.es_plus(uid) then
    select coalesce(jsonb_object_agg(a.k, a.d), '{}'::jsonb) into res from public.analisis a
      where (ks is null and a.dia >= hoy - 1) or (ks is not null and a.k = any (ks[1:300]));
    return jsonb_build_object('plus', true, 'd', res);
  end if;
  if ks is null then
    select coalesce(jsonb_object_agg(a.k, a.d), '{}'::jsonb) into res from public.analisis a
      join public.vistos v on v.k = a.k and v.user_id = uid and v.dia = hoy;
  else
    foreach x in array ks[1:5] loop
      select d into dd from public.analisis where k = x;
      continue when dd is null;
      if not exists (select 1 from public.vistos where user_id = uid and dia = hoy and k = x) then
        select count(*) into n from public.vistos where user_id = uid and dia = hoy;
        if n >= lim then sin_cupo := true; continue; end if;
        insert into public.vistos (user_id, dia, k) values (uid, hoy, x) on conflict do nothing;
      end if;
      res := res || jsonb_build_object(x, dd);
    end loop;
  end if;
  select count(*) into n from public.vistos where user_id = uid and dia = hoy;
  return jsonb_build_object('plus', false, 'd', res, 'usados', n, 'limite', lim, 'sin_cupo', sin_cupo);
end $$;

-- lectura de capturas: suma 1 y devuelve el límite según el plan (gratis 1 por día, Plus 10)
create or replace function public.claude_uso() returns jsonb language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  n := public.claude_sumar_uso();
  return jsonb_build_object('usos', n, 'limite', case when public.es_plus(auth.uid()) then 10 else 1 end, 'plus', public.es_plus(auth.uid()));
end $$;

-- ============ para el administrador (solo cuentas en public.admins) ============
create or replace function public.admin_pagos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  return coalesce((select jsonb_agg(x order by x.creado desc) from (
    select p.id, p.email, p.plan, p.operacion, p.creado, p.estado, s.vence, s.plan as plan_actual
    from public.pagos p left join public.suscripciones s on s.user_id = p.user_id
    where p.estado = 'pendiente' or p.creado > now() - interval '30 days'
    order by (p.estado = 'pendiente') desc, p.creado desc limit 60) x), '[]'::jsonb);
end $$;

-- activar o extender: suma los días desde hoy o desde el vencimiento que tenga, lo que sea más tarde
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

create or replace function public.admin_rechazar(p_pago bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  update public.pagos set estado = 'rechazado', revisado = now() where id = p_pago and estado = 'pendiente';
  return public.admin_pagos();
end $$;

-- cambio del dólar paralelo (Bs por 1 USD) para mostrar el precio en bolivianos
create or replace function public.admin_tasa(p_tasa numeric) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  if p_tasa is null or p_tasa < 1 or p_tasa > 100 then raise exception 'Cambio no válido.'; end if;
  insert into public.ajustes (k, v) values ('tasa', jsonb_build_object('bs', p_tasa, 'fecha', now()))
    on conflict (k) do update set v = excluded.v;
end $$;

-- ============ permisos de las funciones ============
revoke all on function public.es_plus(uuid), public.es_admin(), public.gratis_dia(), public.hoy_bo() from public, anon, authenticated;
revoke all on function public.mi_plan(), public.iniciar_prueba(), public.avisar_pago(text, text), public.ver_analisis(text[]), public.claude_uso(),
  public.admin_pagos(), public.admin_activar(bigint, int), public.admin_rechazar(bigint), public.admin_tasa(numeric) from public, anon;
grant execute on function public.mi_plan(), public.iniciar_prueba(), public.avisar_pago(text, text), public.ver_analisis(text[]), public.claude_uso(),
  public.admin_pagos(), public.admin_activar(bigint, int), public.admin_rechazar(bigint), public.admin_tasa(numeric) to authenticated;

-- ============ una sola vez, a mano: hacerte administrador (cambiá el correo por el tuyo) ============
-- insert into public.admins (user_id) select id from auth.users where email = 'TU_CORREO' on conflict do nothing;
-- Revisión: select * from public.suscripciones order by actualizado desc;   select * from public.pagos order by creado desc;
