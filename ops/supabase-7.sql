-- xGol+ · paso 7: panel del dueño (resumen, cuentas, mensajes y visitas). Correr DESPUÉS de supabase-6.sql. Se puede correr más de una vez.
-- Todo es solo para administradores (tabla public.admins). Las visitas siguen siendo anónimas: se cuentan, no se sabe quién es quién.

-- resumen general
create or replace function public.admin_resumen() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare hoy date := public.hoy_bo();
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  return jsonb_build_object(
    'cuentas', (select count(*) from auth.users),
    'nuevas_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'ingresaron_7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'plus', (select count(*) from public.suscripciones where plan <> 'prueba' and vence > now() and estado in ('activa', 'cancelada')),
    'pruebas', (select count(*) from public.suscripciones where plan = 'prueba' and vence > now()),
    'pagos_pendientes', (select count(*) from public.pagos where estado = 'pendiente'),
    'mensajes_sin_leer', (select count(*) from public.consultas where not leido),
    'visitas_hoy', (select count(*) from public.visitas where dia = hoy),
    'visitas_7d', (select count(*) from public.visitas where dia > hoy - 7),
    'dias', coalesce((select jsonb_agg(x order by x.dia desc) from (
      select dia, count(*) as n, count(*) filter (where disp = 'movil') as movil, count(*) filter (where cuenta) as con_cuenta
      from public.visitas where dia > hoy - 14 group by dia) x), '[]'::jsonb),
    'secciones', coalesce((select jsonb_agg(x order by x.n desc) from (
      select seccion, count(*) as n from public.visitas where dia > hoy - 7 group by seccion order by count(*) desc limit 15) x), '[]'::jsonb));
end $$;

-- cuentas: correo, cuándo se creó, último ingreso y plan
create or replace function public.admin_cuentas() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  return coalesce((select jsonb_agg(x order by x.ultimo desc nulls last) from (
    select u.email, u.created_at as creado, u.last_sign_in_at as ultimo,
           coalesce(u.raw_app_meta_data->>'provider', 'email') as via,
           s.plan, s.estado, s.vence, exists (select 1 from public.admins a where a.user_id = u.id) as admin
    from auth.users u left join public.suscripciones s on s.user_id = u.id
    order by u.last_sign_in_at desc nulls last limit 300) x), '[]'::jsonb);
end $$;

-- mensajes del formulario «Escribinos»
create or replace function public.admin_mensajes() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  return coalesce((select jsonb_agg(x order by x.creado desc) from (
    select c.id, c.creado, c.tipo, c.mensaje, c.responder_a, c.leido, u.email as cuenta
    from public.consultas c left join auth.users u on u.id = c.autor
    order by c.leido, c.creado desc limit 150) x), '[]'::jsonb);
end $$;

create or replace function public.admin_leido(p_id bigint, p_leido boolean default true) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  update public.consultas set leido = p_leido where id = p_id;
end $$;

revoke all on function public.admin_resumen(), public.admin_cuentas(), public.admin_mensajes(), public.admin_leido(bigint, boolean) from public, anon;
grant execute on function public.admin_resumen(), public.admin_cuentas(), public.admin_mensajes(), public.admin_leido(bigint, boolean) to authenticated;

-- para hacerte administrador (una sola vez, con el correo con el que entrás al panel; no lo guardes en este archivo porque el repo es público):
-- insert into public.admins (user_id) select id from auth.users where email = 'TU_CORREO' on conflict do nothing;
