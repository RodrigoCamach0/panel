-- xGol+ · paso 15: el código del creador es uno solo. Si un afiliado tiene el código CHISITO y en «Códigos» existe un descuento CHISITO,
-- quien lo escriba al pagar recibe el descuento Y queda como referido del afiliado (aunque no haya entrado por su enlace).
-- Además el dueño puede elegir el código de cada afiliado (antes salía al azar).
-- Correr DESPUÉS de supabase-14.sql. Se puede correr más de una vez.

-- deja la cuenta como referida del afiliado dueño del código, si se puede (sin errores: devuelve si quedó)
create or replace function public.ref_por_codigo(uid uuid, c text) returns boolean language plpgsql security definer set search_path = '' as $$
declare af uuid;
begin
  if uid is null or c is null then return false; end if;
  if exists (select 1 from public.referidos where user_id = uid) then return false; end if;
  if exists (select 1 from public.admins where user_id = uid) or exists (select 1 from public.roles where user_id = uid) then return false; end if;
  select user_id into af from public.roles where codigo = c and rol = 'afiliado';
  if af is null or af = uid then return false; end if;
  insert into public.referidos (user_id, afiliado, codigo) values (uid, af, c) on conflict do nothing;
  return found;
end $$;

-- el código que tiene la cuenta y, si ese código también es un descuento vigente, su porcentaje
create or replace function public.mi_ref() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c text;
begin
  if uid is null then return jsonb_build_object('codigo', null, 'puede', false); end if;
  select codigo into c from public.referidos where user_id = uid;
  return jsonb_build_object('codigo', c, 'pct', case when c is not null then public.promo_pct(c) end,
    'puede', c is null and not public.es_admin() and not exists (select 1 from public.roles where user_id = uid));
end $$;

-- un solo campo al pagar: sirve como descuento, como código de creador o como las dos cosas
create or replace function public.aplicar_codigo(p_codigo text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c text := upper(regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g')); n int; es_af boolean;
begin
  if uid is null then raise exception 'Iniciá sesión para usar un código.'; end if;
  if (select count(*) from public.promo_intentos where user_id = uid and creado > now() - interval '1 hour') >= 10 then
    raise exception 'Probaste muchos códigos seguidos. Esperá un rato y volvé a intentar.';
  end if;
  delete from public.promo_intentos where creado < now() - interval '1 day';
  insert into public.promo_intentos (user_id) values (uid);
  if c !~ '^[A-Z0-9]{3,16}$' then raise exception 'El código tiene letras y números, de 3 a 16.'; end if;
  n := public.promo_pct(c);
  es_af := exists (select 1 from public.roles where codigo = c and rol = 'afiliado');
  if n is null and not es_af then raise exception 'El código % no existe o ya no está vigente.', c; end if;
  if es_af then perform public.ref_por_codigo(uid, c); end if;
  return jsonb_build_object('codigo', c, 'pct', n, 'afiliado', es_af, 'ref', public.mi_ref());
end $$;

-- avisar el pago: igual que el paso 13, y si el código es de un afiliado la cuenta queda como suya
create or replace function public.avisar_pago(p_plan text, p_operacion text, p_monto_bs numeric default null, p_tasa numeric default null, p_promo text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c text := nullif(upper(trim(coalesce(p_promo, ''))), ''); n int;
begin
  if uid is null then raise exception 'Iniciá sesión para avisar el pago.'; end if;
  if p_plan not in ('plus_mes', 'pro_mes', 'plus_anio') then raise exception 'Plan no válido.'; end if;
  if (select count(*) from public.pagos where user_id = uid and creado > now() - interval '1 day') >= 3 then
    raise exception 'Ya avisaste varios pagos hoy. Te respondemos en cuanto lo revisemos.';
  end if;
  if c is not null then
    perform public.ref_por_codigo(uid, c);
    n := public.promo_pct(c); if n is null then c := null; end if;
  end if;
  insert into public.pagos (user_id, email, plan, operacion, monto_bs, tasa, promo, pct)
    values (uid, (select email from auth.users where id = uid), p_plan, left(trim(p_operacion), 60),
            case when p_monto_bs > 0 and p_monto_bs < 100000 then round(p_monto_bs, 2) end,
            case when p_tasa > 1 and p_tasa < 100 then round(p_tasa, 2) end, c, n);
  return public.mi_plan();
end $$;

-- el dueño elige el código de un afiliado (ej.: CHISITO). Los referidos que ya tenía siguen siendo suyos.
create or replace function public.admin_codigo_afiliado(p_email text, p_codigo text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid; c text := upper(regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g'));
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  if c !~ '^[A-Z0-9]{4,12}$' then raise exception 'El código tiene letras y números, de 4 a 12.'; end if;
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null or not exists (select 1 from public.roles where user_id = u and rol = 'afiliado') then raise exception 'Esa cuenta no es afiliado.'; end if;
  if exists (select 1 from public.roles where codigo = c and user_id <> u) then raise exception 'El código % ya lo tiene otro afiliado.', c; end if;
  update public.roles set codigo = c where user_id = u;
  return public.admin_cuentas();
end $$;

revoke all on function public.ref_por_codigo(uuid, text) from public, anon, authenticated;
revoke all on function public.mi_ref(), public.aplicar_codigo(text), public.avisar_pago(text, text, numeric, numeric, text), public.admin_codigo_afiliado(text, text) from public, anon;
grant execute on function public.mi_ref(), public.aplicar_codigo(text), public.avisar_pago(text, text, numeric, numeric, text), public.admin_codigo_afiliado(text, text) to authenticated;
