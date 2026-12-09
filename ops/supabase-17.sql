-- xGol+ · paso 17: la prueba gratis de 7 días es una sola vez por PERSONA, no por cuenta.
-- No se repite con: el mismo correo escrito distinto (Gmail con puntos o +algo), correos temporales,
-- el mismo navegador (id guardado) ni el mismo equipo en la misma red (huella + IP, 60 días).
-- El registro queda aunque se borre la cuenta.
-- Correr DESPUÉS de supabase-16.sql. Se puede correr más de una vez.

create table if not exists public.pruebas_usadas (
  id bigint generated always as identity primary key,
  correo text not null,      -- normalizado con correo_base()
  dispositivo text,          -- id al azar guardado en el navegador
  huella text,               -- resumen del navegador (pantalla, idioma, zona horaria, gráficos)
  ip text,
  user_id uuid,              -- sin referencia a la cuenta: si la borra, el registro queda
  creada timestamptz not null default now()
);
alter table public.pruebas_usadas enable row level security;  -- sin políticas: nadie la lee desde el navegador
create index if not exists pruebas_usadas_correo on public.pruebas_usadas (correo);
create index if not exists pruebas_usadas_disp on public.pruebas_usadas (dispositivo);
create index if not exists pruebas_usadas_huella on public.pruebas_usadas (huella, ip);

-- a.b.c+lo-que-sea@gmail.com → abc@gmail.com ; nombre+algo@dominio → nombre@dominio
create or replace function public.correo_base(c text) returns text language sql immutable set search_path = '' as $$
  with p as (select split_part(lower(trim(coalesce(c, ''))), '@', 1) as u, split_part(lower(trim(coalesce(c, ''))), '@', 2) as d)
  select case when d in ('gmail.com', 'googlemail.com') then replace(split_part(u, '+', 1), '.', '') || '@gmail.com'
              else split_part(u, '+', 1) || '@' || d end
  from p
$$;

create or replace function public.correo_temporal(c text) returns boolean language sql immutable set search_path = '' as $$
  select split_part(lower(trim(coalesce(c, ''))), '@', 2) = any (array[
    'mailinator.com','yopmail.com','yopmail.net','guerrillamail.com','guerrillamail.info','guerrillamail.net','sharklasers.com','grr.la',
    '10minutemail.com','10minutemail.net','temp-mail.org','temp-mail.io','tempmail.com','tempmail.net','tempmailo.com','tempail.com',
    'tmpmail.org','tmpmail.net','tmail.ws','mail.tm','mail.gw','minuteinbox.com','1secmail.com','1secmail.net','1secmail.org',
    'trashmail.com','trashmail.de','getnada.com','nada.email','dispostable.com','maildrop.cc','mohmal.com','emailondeck.com',
    'fakeinbox.com','throwawaymail.com','mintemail.com','burnermail.io','spamgourmet.com','inboxkitten.com','tempr.email',
    'discard.email','mailnesia.com','mytemp.email','emailfake.com','crazymailing.com','mailcatch.com','cuvox.de','fexpost.com',
    'linshiyouxiang.net','mailpoof.com','etempmail.net','tempinbox.com','spambox.us','mailtemp.net','correotemporal.org',
    'emailtemporal.org','tempmail.plus','moakt.com','luxusmail.org','rootfest.net','byom.de','wegwerfmail.de'])
$$;

-- lo que ya usaron prueba o plan antes de hoy, cuenta como usado
insert into public.pruebas_usadas (correo, user_id, creada)
select public.correo_base(u.email), s.user_id, now()
from public.suscripciones s join auth.users u on u.id = s.user_id
where not exists (select 1 from public.pruebas_usadas p where p.user_id = s.user_id);

drop function if exists public.iniciar_prueba();
create or replace function public.iniciar_prueba(p_disp text default null, p_huella text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  dias int := coalesce((select (v->>'prueba_dias')::int from public.ajustes where k = 'precio'), 7);
  h json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  v_ip text := trim(coalesce(nullif(h->>'cf-connecting-ip', ''), split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)));
  v_correo text;
  d text := nullif(left(trim(coalesce(p_disp, '')), 80), '');
  hu text := nullif(left(trim(coalesce(p_huella, '')), 80), '');
begin
  if uid is null then raise exception 'Iniciá sesión para empezar la prueba.'; end if;
  select email into v_correo from auth.users where id = uid;
  if public.correo_temporal(v_correo) then
    raise exception 'Para la prueba gratis usá un correo permanente (Gmail, Outlook, Hotmail…).';
  end if;
  v_correo := public.correo_base(v_correo);
  if exists (select 1 from public.pruebas_usadas p
             where p.user_id is distinct from uid
               and (p.correo = v_correo
                    or (d is not null and p.dispositivo = d)
                    or (hu is not null and v_ip <> '' and p.huella = hu and p.ip = v_ip and p.creada > now() - interval '60 days'))) then
    raise exception 'La prueba gratis ya se usó desde este correo o este dispositivo. Podés seguir con un plan; si creés que es un error, escribinos.';
  end if;
  insert into public.suscripciones (user_id, plan, estado, vence, proveedor) values (uid, 'prueba', 'prueba', now() + make_interval(days => dias), 'manual')
    on conflict (user_id) do nothing;
  if not found then raise exception 'La prueba gratis ya se usó en esta cuenta.'; end if;
  insert into public.pruebas_usadas (correo, dispositivo, huella, ip, user_id) values (v_correo, d, hu, nullif(v_ip, ''), uid);
  return public.mi_plan();
end $$;

revoke all on function public.iniciar_prueba(text, text) from public, anon;
grant execute on function public.iniciar_prueba(text, text) to authenticated;
revoke all on function public.correo_base(text), public.correo_temporal(text) from public, anon, authenticated;
