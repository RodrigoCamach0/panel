-- xGol+ · paso 10: el código de afiliado también se puede escribir a mano (al crear la cuenta o en «Mi cuenta»), con mensajes claros.
-- Correr DESPUÉS de supabase-9.sql. Se puede correr más de una vez.

-- si la cuenta ya tiene código y si todavía puede cargar uno (primeros 30 días, sin código, y no siendo del equipo)
create or replace function public.mi_ref() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c text;
begin
  if uid is null then return jsonb_build_object('codigo', null, 'puede', false); end if;
  select codigo into c from public.referidos where user_id = uid;
  return jsonb_build_object('codigo', c,
    'puede', c is null and not public.es_admin() and not exists (select 1 from public.roles where user_id = uid)
             and exists (select 1 from auth.users where id = uid and created_at > now() - interval '30 days'));
end $$;

-- cargar el código de un afiliado; si no se puede, el error dice por qué
create or replace function public.usar_codigo(p_codigo text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); af uuid; c text := upper(regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g')); ya text;
begin
  if uid is null then raise exception 'Iniciá sesión para cargar el código.'; end if;
  if c !~ '^[A-Z0-9]{4,12}$' then raise exception 'El código tiene letras y números, de 4 a 12.'; end if;
  select codigo into ya from public.referidos where user_id = uid;
  if ya is not null then raise exception 'Tu cuenta ya tiene el código %.', ya; end if;
  if public.es_admin() or exists (select 1 from public.roles where user_id = uid) then raise exception 'Las cuentas del equipo no usan códigos de afiliado.'; end if;
  if not exists (select 1 from auth.users where id = uid and created_at > now() - interval '30 days') then
    raise exception 'El código se carga en los primeros 30 días de la cuenta.'; end if;
  select user_id into af from public.roles where codigo = c and rol = 'afiliado';
  if af is null then raise exception 'No existe el código %. Revisá que esté bien escrito.', c; end if;
  insert into public.referidos (user_id, afiliado, codigo) values (uid, af, c) on conflict do nothing;
  return public.mi_ref();
end $$;

revoke all on function public.mi_ref(), public.usar_codigo(text) from public, anon;
grant execute on function public.mi_ref(), public.usar_codigo(text) to authenticated;
