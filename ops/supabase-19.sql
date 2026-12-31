-- xGol+ · paso 19: pago con tarjeta (Polar). Queda APAGADO hasta que el dueño lo encienda.
-- Un pago = un plazo (30 o 365 días). Sin renovación automática, igual que con Yape.
-- El precio y el descuento los pone el servidor; el plan se activa solo cuando Polar avisa que cobró (Edge Function «polar-aviso»).
-- Correr DESPUÉS de supabase-18.sql. Se puede correr más de una vez.

alter table public.pagos add column if not exists proveedor text not null default 'yape', add column if not exists monto_usd numeric, add column if not exists dias int;
alter table public.pagos drop constraint if exists pagos_proveedor_check;
alter table public.pagos add constraint pagos_proveedor_check check (proveedor in ('yape', 'polar'));
alter table public.pagos drop constraint if exists pagos_estado_check;
alter table public.pagos add constraint pagos_estado_check check (estado in ('pendiente', 'aprobado', 'rechazado', 'devuelto'));
create unique index if not exists pagos_polar on public.pagos (operacion) where proveedor = 'polar';  -- el mismo cobro nunca suma dos veces

-- cada intento de pago con tarjeta: qué plan y qué precio se le ofreció a quién
create table if not exists public.cobros_tarjeta (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan text not null check (plan in ('plus_mes', 'pro_mes', 'plus_anio')),
  centavos int not null check (centavos >= 50),
  promo text,
  pct int,
  creado timestamptz not null default now()
);
create index if not exists cobros_tarjeta_user on public.cobros_tarjeta (user_id, creado);
alter table public.cobros_tarjeta enable row level security;  -- sin políticas: solo las funciones de abajo
revoke all on public.cobros_tarjeta from anon, authenticated;

-- interruptor público: on = todos ven «Pagar con tarjeta»; prueba = solo lo ve el dueño
insert into public.ajustes (k, v) values ('tarjeta', '{"on": false, "prueba": false}') on conflict (k) do nothing;

-- la llama la función «pagar» con la sesión del cliente: revisa, calcula el precio y anota el intento
create or replace function public.tarjeta_inicio(p_plan text, p_promo text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); aj jsonb; pr jsonb; usd numeric; cod text := nullif(upper(regexp_replace(coalesce(p_promo, ''), '\s', '', 'g')), ''); n int; cid uuid; cent int; adm boolean := public.es_admin();
begin
  if uid is null then raise exception 'Iniciá sesión para pagar.'; end if;
  select v into aj from public.ajustes where k = 'tarjeta';
  if not (coalesce((aj->>'on')::boolean, false) or (adm and coalesce((aj->>'prueba')::boolean, false))) then raise exception 'El pago con tarjeta todavía no está disponible. Podés pagar con Yape.'; end if;
  if p_plan is null or p_plan not in ('plus_mes', 'pro_mes', 'plus_anio') then raise exception 'Plan no válido.'; end if;
  if (select count(*) from public.cobros_tarjeta where user_id = uid and creado > now() - interval '1 hour') >= 10 then raise exception 'Abriste muchos pagos seguidos. Esperá un rato y volvé a intentar.'; end if;
  select v into pr from public.ajustes where k = 'precio';
  usd := (pr->>(case p_plan when 'plus_mes' then 'mes_usd' when 'pro_mes' then 'pro_usd' else 'anio_usd' end))::numeric;
  if usd is null or usd <= 0 then raise exception 'No pudimos calcular el precio. Escribinos.'; end if;
  if cod is not null then
    perform public.ref_por_codigo(uid, cod);
    n := public.promo_pct(cod); if n is null then cod := null; end if;
  end if;
  cent := round(usd * (100 - coalesce(n, 0)));
  insert into public.cobros_tarjeta (user_id, plan, centavos, promo, pct) values (uid, p_plan, cent, cod, n) returning id into cid;
  return jsonb_build_object('cobro', cid, 'plan', p_plan, 'centavos', cent, 'uid', uid, 'email', (select email from auth.users where id = uid), 'admin', adm);
end $$;

-- la llama «polar-aviso» (service_role) cuando Polar confirma el cobro: activa el plan. Repetirla no suma de nuevo.
-- p_total: lo pagado en centavos, con impuestos. p_tasa: Bs por dólar, para la comisión del afiliado (vacío en las pruebas).
create or replace function public.polar_pagado(p_orden text, p_cobro uuid, p_total int, p_moneda text, p_cliente text default null, p_tasa numeric default null) returns text language plpgsql security definer set search_path = '' as $$
declare c public.cobros_tarjeta; d int; nuevo bigint; bien boolean;
begin
  select * into c from public.cobros_tarjeta where id = p_cobro;
  if c.id is null then return 'ajeno'; end if;
  d := case when c.plan = 'plus_anio' then 365 else 30 end;
  bien := lower(coalesce(p_moneda, '')) = 'usd' and coalesce(p_total, 0) >= c.centavos;
  insert into public.pagos (user_id, email, plan, operacion, proveedor, monto_usd, monto_bs, tasa, promo, pct, dias, estado, revisado)
    values (c.user_id, (select email from auth.users where id = c.user_id), c.plan, left(p_orden, 60), 'polar', round(c.centavos / 100.0, 2),
            case when p_tasa between 1 and 100 then round(c.centavos * p_tasa / 100, 2) end, case when p_tasa between 1 and 100 then round(p_tasa, 2) end,
            c.promo, c.pct, d, case when bien then 'aprobado' else 'pendiente' end, case when bien then now() end)
    on conflict do nothing returning id into nuevo;
  if nuevo is null then return 'repetido'; end if;
  if not bien then return 'revisar'; end if;  -- monto o moneda raros: queda pendiente para que lo mire el dueño
  insert into public.suscripciones (user_id, plan, estado, vence, proveedor, cliente_id, actualizado)
    values (c.user_id, c.plan, 'activa', now() + make_interval(days => d), 'polar', p_cliente, now())
    on conflict (user_id) do update set plan = excluded.plan, estado = 'activa', proveedor = 'polar', cliente_id = excluded.cliente_id, actualizado = now(),
      vence = greatest(public.suscripciones.vence, now()) + make_interval(days => d);
  if c.promo is not null then update public.promos set usos = usos + 1 where codigo = c.promo; end if;
  return 'activado';
end $$;

-- devolución completa: saca los días de ese pago. Si llega antes que el aviso del cobro, responde «falta» para que Polar reintente.
create or replace function public.polar_devuelto(p_orden text, p_cobro uuid) returns text language plpgsql security definer set search_path = '' as $$
declare p public.pagos;
begin
  if not exists (select 1 from public.cobros_tarjeta where id = p_cobro) then return 'ajeno'; end if;
  select * into p from public.pagos where operacion = left(p_orden, 60) and proveedor = 'polar' for update;
  if p.id is null then return 'falta'; end if;
  if p.estado = 'devuelto' then return 'repetido'; end if;
  update public.pagos set estado = 'devuelto', revisado = now() where id = p.id;
  if p.estado = 'aprobado' then
    update public.suscripciones set vence = greatest(vence - make_interval(days => coalesce(p.dias, 30)), now() - interval '1 second'), actualizado = now() where user_id = p.user_id;
  end if;
  return 'devuelto';
end $$;

-- lista del dueño: igual que el paso 13, con el medio de pago
create or replace function public.admin_pagos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores.'; end if;
  return coalesce((select jsonb_agg(x order by x.creado desc) from (
    select p.id, p.email, p.plan, p.operacion, p.monto_bs, p.tasa, p.creado, p.estado, p.promo, p.pct, p.proveedor, p.monto_usd, s.vence, s.plan as plan_actual
    from public.pagos p left join public.suscripciones s on s.user_id = p.user_id
    where p.estado = 'pendiente' or p.creado > now() - interval '30 days'
    order by (p.estado = 'pendiente') desc, p.creado desc limit 60) x), '[]'::jsonb);
end $$;

revoke all on function public.tarjeta_inicio(text, text), public.admin_pagos() from public, anon;
grant execute on function public.tarjeta_inicio(text, text), public.admin_pagos() to authenticated;
revoke all on function public.polar_pagado(text, uuid, int, text, text, numeric), public.polar_devuelto(text, uuid) from public, anon, authenticated;
grant execute on function public.polar_pagado(text, uuid, int, text, text, numeric), public.polar_devuelto(text, uuid) to service_role;

-- Probar (solo lo ve el dueño):   update public.ajustes set v = '{"on": false, "prueba": true}' where k = 'tarjeta';
-- Encender para todos:            update public.ajustes set v = '{"on": true, "prueba": false}' where k = 'tarjeta';
-- Apagar:                         update public.ajustes set v = '{"on": false, "prueba": false}' where k = 'tarjeta';
