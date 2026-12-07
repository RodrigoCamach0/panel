-- xGol+ · paso 16: la comisión de cada pago queda guardada al confirmarlo.
-- Si después le cambiás el % a un afiliado, solo cuenta para los pagos nuevos: lo que ya ganó no cambia.
-- Correr DESPUÉS de supabase-15.sql. Se puede correr más de una vez.

alter table public.pagos add column if not exists afiliado uuid, add column if not exists comision_pct numeric;

-- los pagos ya confirmados se quedan con el % de hoy (solo los que todavía no lo tienen)
update public.pagos p set afiliado = f.afiliado, comision_pct = r.comision
  from public.referidos f join public.roles r on r.user_id = f.afiliado and r.rol = 'afiliado'
  where f.user_id = p.user_id and p.estado = 'aprobado' and p.comision_pct is null;

-- al confirmar un pago (o si se carga ya confirmado), se guarda el afiliado y su % de ese momento
create or replace function public.pago_fija_comision() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.estado is distinct from 'aprobado' or new.comision_pct is not null then return new; end if;
  if tg_op = 'UPDATE' then
    if old.estado = 'aprobado' then return new; end if;
  end if;
  select f.afiliado, r.comision into new.afiliado, new.comision_pct
    from public.referidos f join public.roles r on r.user_id = f.afiliado and r.rol = 'afiliado'
    where f.user_id = new.user_id;
  return new;
end $$;
revoke all on function public.pago_fija_comision() from public, anon, authenticated;
drop trigger if exists pago_fija_comision on public.pagos;
create trigger pago_fija_comision before insert or update of estado on public.pagos
  for each row execute function public.pago_fija_comision();

-- panel del afiliado: igual que en el paso 9, pero la comisión sale de lo guardado en cada pago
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
    'pagado_bs', tot,
    -- cada pago con el % que tenía al confirmarse (y solo los que entraron por este afiliado)
    'comision_bs', (select round(coalesce(sum(p.monto_bs * coalesce(p.comision_pct, ro.comision) / 100), 0), 2) from public.pagos p
                    where p.afiliado = uid and p.estado = 'aprobado'),
    'lista', coalesce((select jsonb_agg(x order by x.creado desc) from (
      select regexp_replace(u.email, '^(.{2})[^@]*', '\1***') as correo, f.creado,
             case when s.plan is null then 'gratis' when s.vence <= now() then 'vencido' when s.plan = 'prueba' then 'prueba' else 'plus' end as estado,
             (select coalesce(sum(p.monto_bs), 0) from public.pagos p where p.user_id = f.user_id and p.estado = 'aprobado') as pagado_bs
      from public.referidos f join auth.users u on u.id = f.user_id left join public.suscripciones s on s.user_id = f.user_id
      where f.afiliado = uid order by f.creado desc limit 100) x), '[]'::jsonb));
end $$;
