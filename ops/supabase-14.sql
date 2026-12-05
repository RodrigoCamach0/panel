-- xGol+ · paso 14: los códigos de descuento no se pueden adivinar probando. Para probar uno hay que iniciar sesión, y cada cuenta tiene 10 intentos por hora.
-- Correr DESPUÉS de supabase-13.sql. Se puede correr más de una vez.

create table if not exists public.promo_intentos (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  creado timestamptz not null default now()
);
create index if not exists promo_intentos_u on public.promo_intentos (user_id, creado);
alter table public.promo_intentos enable row level security;  -- sin políticas: solo la usa ver_promo
revoke all on public.promo_intentos from anon, authenticated;

create or replace function public.ver_promo(p_codigo text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c text := upper(regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g')); n int;
begin
  if uid is null then raise exception 'Iniciá sesión para usar un código de descuento.'; end if;
  if (select count(*) from public.promo_intentos where user_id = uid and creado > now() - interval '1 hour') >= 10 then
    raise exception 'Probaste muchos códigos seguidos. Esperá un rato y volvé a intentar.';
  end if;
  delete from public.promo_intentos where creado < now() - interval '1 day';
  insert into public.promo_intentos (user_id) values (uid);
  if c !~ '^[A-Z0-9]{3,16}$' then raise exception 'El código tiene letras y números, de 3 a 16.'; end if;
  n := public.promo_pct(c);
  if n is null then raise exception 'El código % no existe o ya no está vigente.', c; end if;
  return jsonb_build_object('codigo', c, 'pct', n);
end $$;

revoke all on function public.ver_promo(text) from public, anon;
grant execute on function public.ver_promo(text) to authenticated;

-- restos de pasos viejos: la versión de avisar_pago sin monto ya no la usa la página
drop function if exists public.avisar_pago(text, text);
