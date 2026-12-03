-- xGol+: métricas para el dueño (visitas, cuentas, uso). Se pega entero en Supabase → SQL Editor → New query → Run.
-- Se puede correr más de una vez. Las vistas quedan en el esquema "metricas", que la API NO expone:
-- solo se ven desde el SQL Editor o Table Editor (elegí el esquema "metricas" arriba a la izquierda).
-- Ojo: "visitas" guarda eventos (cada sección que alguien abre o ve), no personas únicas.

create schema if not exists metricas;
revoke all on schema metricas from anon, authenticated;

-- 1) Eventos por día (hora de Bolivia), en teléfono o computadora y con o sin cuenta
create or replace view metricas.visitas_por_dia as
select (creado at time zone 'America/La_Paz')::date as dia,
       count(*) as eventos,
       count(*) filter (where disp = 'movil') as movil,
       count(*) filter (where disp = 'pc') as pc,
       count(*) filter (where cuenta) as con_cuenta
from public.visitas
group by 1
order by 1 desc;

-- 2) Secciones más usadas en los últimos 30 días
create or replace view metricas.secciones_30_dias as
select seccion, count(*) as veces,
       round(100.0 * count(*) / nullif(sum(count(*)) over (), 0), 1) as porcentaje
from public.visitas
where creado > now() - interval '30 days'
group by seccion
order by veces desc;

-- 3) Cuentas nuevas por día
create or replace view metricas.cuentas_por_dia as
select (created_at at time zone 'America/La_Paz')::date as dia, count(*) as cuentas_nuevas
from auth.users
group by 1
order by 1 desc;

-- 4) Resumen de una línea: lo que pregunta un comprador o un sponsor
create or replace view metricas.resumen as
select
  (select count(*) from auth.users) as cuentas_total,
  (select count(*) from auth.users where created_at > now() - interval '7 days') as cuentas_nuevas_7_dias,
  (select count(*) from public.estado_usuario where actualizado > now() - interval '7 days') as cuentas_activas_7_dias,
  (select count(*) from public.estado_usuario where actualizado > now() - interval '30 days') as cuentas_activas_30_dias,
  (select count(*) from public.visitas where creado > now() - interval '7 days') as eventos_7_dias,
  (select round(100.0 * count(*) filter (where disp = 'movil') / nullif(count(*), 0), 1)
     from public.visitas where creado > now() - interval '30 days') as porcentaje_movil_30_dias,
  (select count(*) from public.cierres_comunes) as cierres_compartidos,
  (select count(*) from public.consultas where not leido) as mensajes_sin_leer;

revoke all on all tables in schema metricas from anon, authenticated;

-- Para mirar todo junto:
-- select * from metricas.resumen;
-- select * from metricas.visitas_por_dia limit 30;
-- select * from metricas.secciones_30_dias;
-- select * from metricas.cuentas_por_dia limit 30;
