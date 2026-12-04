-- xGol+ · paso 9: cuentas de colaboradores y afiliados. Correr DESPUÉS de supabase-8.sql. Se puede correr más de una vez.
-- El dueño elige el rol de cada cuenta en «Panel del dueño → Cuentas».
-- Colaborador: Plus siempre + panel con el resumen del día y los mensajes de los clientes (para ayudar con el soporte).
-- Afiliado: Plus siempre + enlace propio (?ref=CODIGO) + panel con sus referidos (correo tapado), cuántos pagaron y su comisión.

create table if not exists public.roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  rol text not null check (rol in ('colaborador', 'afiliado')),
  codigo text unique check (codigo is null or codigo ~ '^[A-Z0-9]{4,12}$'),
  comision numeric not null default 20 check (comision >= 0 and comision <= 100),
  creado timestamptz not null default now()
);
alter table public.roles enable row level security;
revoke all on public.roles from anon, authenticated;

-- quién llegó por el enlace de qué afiliado (una sola vez por cuenta)
create table if not exists public.referidos (
  user_id uuid primary key references auth.users (id) on delete cascade,
  afiliado uuid not null references auth.users (id) on delete cascade,
  codigo text not null,
  creado timestamptz not null default now()
);
create index if not exists referidos_afiliado on public.referidos (afiliado);
alter table public.referidos enable row level security;
revoke all on public.referidos from anon, authenticated;

create or replace function public.mi_rol() returns text language sql stable security definer set search_path = '' as $$
  select rol from public.roles where user_id = auth.uid()
$$;

-- Plus: dueño, colaboradores, afiliados o suscripción vigente
create or replace function public.es_plus(uid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = uid)
      or exists (select 1 from public.roles r where r.user_id = uid)
      or exists (select 1 from public.suscripciones s where s.user_id = uid and s.vence > now() and s.estado in ('prueba', 'activa', 'cancelada'))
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
    'sesion', true, 'plus', public.es_plus(uid),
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

-- el dueño cambia el rol: 'cliente' (le saca el rol), 'colaborador' o 'afiliado'
create or replace function public.admin_rol(p_email text, p_rol text, p_comision numeric default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid; c text;
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  if p_rol not in ('cliente', 'colaborador', 'afiliado') then raise exception 'Rol no válido.'; end if;
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then raise exception 'No encontré esa cuenta.'; end if;
  if p_comision is not null and (p_comision < 0 or p_comision > 100) then raise exception 'La comisión va de 0 a 100 %%.'; end if;
  if p_rol = 'cliente' then
    delete from public.roles where user_id = u;
  else
    select codigo into c from public.roles where user_id = u;
    if p_rol = 'afiliado' and c is null then
      loop
        c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
        exit when not exists (select 1 from public.roles where codigo = c);
      end loop;
    end if;
    insert into public.roles (user_id, rol, codigo, comision) values (u, p_rol, c, coalesce(p_comision, 20))
      on conflict (user_id) do update set rol = excluded.rol, codigo = coalesce(public.roles.codigo, excluded.codigo),
        comision = coalesce(p_comision, public.roles.comision);
  end if;
  return public.admin_cuentas();
end $$;

-- cuentas (ahora con rol, código, comisión y cuántos referidos trajo)
create or replace function public.admin_cuentas() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  return coalesce((select jsonb_agg(x order by x.ultimo desc nulls last) from (
    select u.email, u.created_at as creado, u.last_sign_in_at as ultimo,
           coalesce(u.raw_app_meta_data->>'provider', 'email') as via,
           s.plan, s.estado, s.vence, exists (select 1 from public.admins a where a.user_id = u.id) as admin,
           r.rol, r.codigo, r.comision,
           (select count(*) from public.referidos f where f.afiliado = u.id) as referidos,
           (select ra.codigo from public.referidos ra where ra.user_id = u.id) as llego_por
    from auth.users u left join public.suscripciones s on s.user_id = u.id left join public.roles r on r.user_id = u.id
    order by u.last_sign_in_at desc nulls last limit 300) x), '[]'::jsonb);
end $$;

-- se llama al iniciar sesión si la persona llegó con ?ref=CODIGO (solo cuentas creadas hace menos de 30 días, una vez)
create or replace function public.registrar_ref(p_codigo text) returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); af uuid; c text := upper(trim(coalesce(p_codigo, '')));
begin
  if uid is null or c !~ '^[A-Z0-9]{4,12}$' then return false; end if;
  if exists (select 1 from public.referidos where user_id = uid) then return false; end if;
  if not exists (select 1 from auth.users where id = uid and created_at > now() - interval '30 days') then return false; end if;
  select user_id into af from public.roles where codigo = c and rol = 'afiliado';
  if af is null or af = uid then return false; end if;
  insert into public.referidos (user_id, afiliado, codigo) values (uid, af, c) on conflict do nothing;
  return found;
end $$;

-- panel del afiliado: su enlace, sus referidos (correo tapado) y su comisión sobre los pagos aprobados
create or replace function public.afiliado_panel() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); ro public.roles; tot numeric;
begin
  select * into ro from public.roles where user_id = uid and rol = 'afiliado';
  if ro.user_id is null then raise exception 'Solo para afiliados.'; end if;
  select coalesce(sum(p.monto_bs), 0) into tot from public.pagos p join public.referidos f on f.user_id = p.user_id
    where f.afiliado = uid and p.estado = 'aprobado';
  return jsonb_build_object(
    'codigo', ro.codigo, 'comision', ro.comision,
    'referidos', (select count(*) from public.referidos where afiliado = uid),
    'referidos_7d', (select count(*) from public.referidos where afiliado = uid and creado > now() - interval '7 days'),
    'con_plus', (select count(*) from public.referidos f join public.suscripciones s on s.user_id = f.user_id
                 where f.afiliado = uid and s.plan <> 'prueba' and s.vence > now()),
    'pagos', (select count(*) from public.pagos p join public.referidos f on f.user_id = p.user_id where f.afiliado = uid and p.estado = 'aprobado'),
    'pagado_bs', tot, 'comision_bs', round(tot * ro.comision / 100, 2),
    'lista', coalesce((select jsonb_agg(x order by x.creado desc) from (
      select regexp_replace(u.email, '^(.{2})[^@]*', '\1***') as correo, f.creado,
             case when s.plan is null then 'gratis' when s.vence <= now() then 'vencido' when s.plan = 'prueba' then 'prueba' else 'plus' end as estado,
             (select coalesce(sum(p.monto_bs), 0) from public.pagos p where p.user_id = f.user_id and p.estado = 'aprobado') as pagado_bs
      from public.referidos f join auth.users u on u.id = f.user_id left join public.suscripciones s on s.user_id = f.user_id
      where f.afiliado = uid order by f.creado desc limit 100) x), '[]'::jsonb));
end $$;

-- panel del colaborador: resumen del día (sin correos de clientes); los mensajes se leen con admin_mensajes
create or replace function public.colaborador_panel() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare hoy date := public.hoy_bo();
begin
  if not (public.es_admin() or public.mi_rol() = 'colaborador') then raise exception 'Solo para colaboradores.'; end if;
  return jsonb_build_object(
    'cuentas', (select count(*) from auth.users),
    'nuevas_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'plus', (select count(*) from public.suscripciones where plan <> 'prueba' and vence > now()),
    'visitas_hoy', (select count(*) from public.visitas where dia = hoy),
    'visitas_7d', (select count(*) from public.visitas where dia > hoy - 7),
    'mensajes_sin_leer', (select count(*) from public.consultas where not leido),
    'pagos_pendientes', (select count(*) from public.pagos where estado = 'pendiente'));
end $$;

-- los colaboradores también pueden leer y marcar los mensajes de «Escribinos»
create or replace function public.admin_mensajes() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.es_admin() or public.mi_rol() = 'colaborador') then raise exception 'Solo administradores.'; end if;
  return coalesce((select jsonb_agg(x order by x.creado desc) from (
    select c.id, c.creado, c.tipo, c.mensaje, c.responder_a, c.leido, u.email as cuenta
    from public.consultas c left join auth.users u on u.id = c.autor
    order by c.leido, c.creado desc limit 150) x), '[]'::jsonb);
end $$;
create or replace function public.admin_leido(p_id bigint, p_leido boolean default true) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (public.es_admin() or public.mi_rol() = 'colaborador') then raise exception 'Solo administradores.'; end if;
  update public.consultas set leido = p_leido where id = p_id;
end $$;

revoke all on function public.mi_rol(), public.es_plus(uuid) from public, anon, authenticated;
revoke all on function public.mi_plan(), public.admin_rol(text, text, numeric), public.admin_cuentas(), public.registrar_ref(text),
  public.afiliado_panel(), public.colaborador_panel(), public.admin_mensajes(), public.admin_leido(bigint, boolean) from public, anon;
grant execute on function public.mi_plan(), public.admin_rol(text, text, numeric), public.admin_cuentas(), public.registrar_ref(text),
  public.afiliado_panel(), public.colaborador_panel(), public.admin_mensajes(), public.admin_leido(bigint, boolean) to authenticated;
