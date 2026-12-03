-- xGol+ · paso 4: seguridad antes de cobrar. Correr DESPUÉS de supabase.sql, supabase-2.sql y supabase-3.sql.
-- Se puede correr más de una vez (no borra datos). No edita los archivos viejos: los completa.
-- Qué hace:
--   1) RLS encendida en todas las tablas públicas y permisos mínimos (anon no lee nada personal).
--   2) visitas: arregla las dos definiciones (columna creado y dia) y deja el tope por hora.
--   3) consultas: tope global (60/h, ya estaba) + tope por cuenta (5/h) y por persona sin cuenta.
--   4) cierres_comunes: tope por cuenta (40/h) y nadie puede cambiar ni borrar.
--   5) uso_claude: contador diario por usuario para la Edge Function "claude" (chat y capturas).

-- ============ 1) visitas: columnas que faltan según qué archivo se corrió primero ============
alter table public.visitas add column if not exists creado timestamptz not null default now();
alter table public.visitas add column if not exists dia date not null default ((now() at time zone 'America/La_Paz')::date);
alter table public.visitas enable row level security;
revoke all on public.visitas from anon, authenticated;
grant insert (seccion, disp, cuenta) on public.visitas to anon, authenticated;
drop policy if exists "sumar visitas" on public.visitas;
create policy "sumar visitas" on public.visitas for insert to anon, authenticated with check (true);

-- un solo control para visitas: fecha, hora y tope de 3000 por hora (los de más se descartan sin error)
create or replace function public.visitas_control() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.visitas where creado > now() - interval '1 hour') >= 3000 then
    return null;
  end if;
  new.creado := now();
  new.dia := (now() at time zone 'America/La_Paz')::date;
  return new;
end $$;
drop trigger if exists visitas_fecha on public.visitas;
drop trigger if exists visitas_control on public.visitas;
create trigger visitas_control before insert on public.visitas for each row execute function public.visitas_control();
create index if not exists visitas_creado on public.visitas (creado);

-- ============ 2) consultas: tope global y por cuenta ============
alter table public.consultas enable row level security;
revoke all on public.consultas from anon, authenticated;
grant insert (tipo, mensaje, responder_a) on public.consultas to anon, authenticated;
drop policy if exists "mandar consultas" on public.consultas;
create policy "mandar consultas" on public.consultas for insert to anon, authenticated with check (true);
create index if not exists consultas_creado on public.consultas (creado);

create or replace function public.consultas_control() returns trigger language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  -- tope general: 60 por hora entre todos
  if (select count(*) from public.consultas where creado > now() - interval '1 hour') >= 60 then
    raise exception 'Hay muchos mensajes en este momento. Probá en un rato.';
  end if;
  if uid is not null then
    -- con cuenta: 5 por hora y 20 por día
    if (select count(*) from public.consultas where autor = uid and creado > now() - interval '1 hour') >= 5
       or (select count(*) from public.consultas where autor = uid and creado > now() - interval '1 day') >= 20 then
      raise exception 'Ya mandaste varios mensajes. Probá más tarde.';
    end if;
  else
    -- sin cuenta: 20 por hora entre todos los que no iniciaron sesión, y el mismo texto no se repite
    if (select count(*) from public.consultas where autor is null and creado > now() - interval '1 hour') >= 20 then
      raise exception 'Hay muchos mensajes en este momento. Iniciá sesión o probá en un rato.';
    end if;
  end if;
  if exists (select 1 from public.consultas where mensaje = new.mensaje and creado > now() - interval '1 day') then
    raise exception 'Ese mensaje ya llegó. Gracias.';
  end if;
  new.creado := now();
  new.autor := uid;
  new.leido := false;
  return new;
end $$;
drop trigger if exists consultas_control on public.consultas;
create trigger consultas_control before insert on public.consultas for each row execute function public.consultas_control();

-- ============ 3) cierres_comunes: lectura pública (son resultados de partidos, nada personal), escritura con tope ============
alter table public.cierres_comunes enable row level security;
revoke all on public.cierres_comunes from anon, authenticated;
grant select (k, c, creado) on public.cierres_comunes to anon, authenticated; -- "autor" ya no se puede leer
grant insert (k, c) on public.cierres_comunes to authenticated;
drop policy if exists "leer todos" on public.cierres_comunes;
drop policy if exists "sumar con cuenta" on public.cierres_comunes;
create policy "leer todos" on public.cierres_comunes for select to anon, authenticated using (true);
create policy "sumar con cuenta" on public.cierres_comunes for insert to authenticated with check (autor = (select auth.uid()));
create index if not exists cierres_autor_creado on public.cierres_comunes (autor, creado);

create or replace function public.cierres_comunes_tope() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.cierres_comunes where autor = auth.uid() and creado > now() - interval '1 hour') >= 40 then
    raise exception 'Demasiados partidos seguidos. Probá en un rato.';
  end if;
  return new;
end $$;
drop trigger if exists cierres_comunes_tope on public.cierres_comunes;
create trigger cierres_comunes_tope before insert on public.cierres_comunes for each row execute function public.cierres_comunes_tope();

-- ============ 4) estado_usuario: se repasa (cada uno solo lo suyo) ============
alter table public.estado_usuario enable row level security;
revoke all on public.estado_usuario from anon;

-- ============ 5) uso_claude: cuántas veces usó cada cuenta el chat o las capturas hoy ============
create table if not exists public.uso_claude (
  user_id uuid not null references auth.users (id) on delete cascade,
  dia date not null default ((now() at time zone 'America/La_Paz')::date),
  usos int not null default 0,
  primary key (user_id, dia)
);
alter table public.uso_claude enable row level security;
revoke all on public.uso_claude from anon, authenticated;
grant select on public.uso_claude to authenticated;
drop policy if exists "ver mi uso" on public.uso_claude;
create policy "ver mi uso" on public.uso_claude for select to authenticated using (user_id = (select auth.uid()));
-- nadie escribe desde el navegador: solo esta función, que suma 1 y devuelve el total de hoy (la llama la Edge Function)
create or replace function public.claude_sumar_uso() returns int language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); hoy date := (now() at time zone 'America/La_Paz')::date; n int;
begin
  if uid is null then raise exception 'Hace falta iniciar sesión'; end if;
  insert into public.uso_claude (user_id, dia, usos) values (uid, hoy, 1)
    on conflict (user_id, dia) do update set usos = public.uso_claude.usos + 1
    returning usos into n;
  return n;
end $$;
revoke all on function public.claude_sumar_uso() from public, anon;
grant execute on function public.claude_sumar_uso() to authenticated;

-- ============ 6) que las funciones de control no se puedan llamar sueltas ============
revoke all on function public.visitas_control() from public, anon, authenticated;
revoke all on function public.consultas_control() from public, anon, authenticated;
revoke all on function public.cierres_comunes_tope() from public, anon, authenticated;

-- ============ Revisión (copiar en el SQL Editor; todo debe dar rls = true) ============
-- select relname, relrowsecurity as rls from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1;
-- select table_name, grantee, privilege_type from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','authenticated') order by 1,2;
