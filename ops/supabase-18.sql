-- Avisos al teléfono (Web Push): quién los activó, de qué equipos, y qué avisos ya salieron. Lo usa ops/push.js (robot, con la clave service_role).
-- Correr una vez en Supabase → SQL Editor, después de supabase-17.sql. Se puede volver a correr sin problema.
create table if not exists public.push_subs(
  endpoint text primary key check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  equipos text[] not null default '{}',
  creado timestamptz not null default now(),
  visto timestamptz not null default now()
);
alter table public.push_subs enable row level security;   -- sin políticas: el navegador no lee ni escribe directo, solo por las funciones de abajo
create table if not exists public.push_enviados(k text primary key, en timestamptz not null default now());
alter table public.push_enviados enable row level security;

-- el navegador guarda o actualiza su suscripción (equipos favoritos, hasta 40)
create or replace function public.push_guardar(p_endpoint text,p_p256dh text,p_auth text,p_equipos text[])
returns void language plpgsql security definer set search_path=public as $$
begin
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint)>800 or length(coalesce(p_p256dh,''))>200 or length(coalesce(p_auth,''))>100 then
    raise exception 'suscripción no válida';
  end if;
  insert into push_subs(endpoint,p256dh,auth,equipos,visto)
  values (p_endpoint,p_p256dh,p_auth,(select coalesce(array_agg(left(x,60)),'{}') from unnest((coalesce(p_equipos,'{}'))[1:40]) x),now())
  on conflict (endpoint) do update set p256dh=excluded.p256dh,auth=excluded.auth,equipos=excluded.equipos,visto=now();
end $$;
-- el navegador se da de baja (apagó los avisos)
create or replace function public.push_borrar(p_endpoint text)
returns void language sql security definer set search_path=public as $$ delete from push_subs where endpoint=p_endpoint $$;

revoke all on function public.push_guardar(text,text,text,text[]) from public;
revoke all on function public.push_borrar(text) from public;
grant execute on function public.push_guardar(text,text,text,text[]) to anon, authenticated;
grant execute on function public.push_borrar(text) to anon, authenticated;
