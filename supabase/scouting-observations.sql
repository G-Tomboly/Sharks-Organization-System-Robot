create table public.sharks_scout_observations(
 season integer not null check(season between 1992 and 2100), event text not null check(length(trim(event)) between 1 and 100), team integer not null check(team between 1 and 999999), match text not null check(length(trim(match)) between 1 and 80),
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=12000),revision integer not null default 1, updated_at timestamptz not null default now(),updated_by uuid not null,primary key(season,event,team,match));
alter table public.sharks_scout_observations enable row level security;
revoke all on public.sharks_scout_observations from public,anon,authenticated;
create function public.sharks_scout_observations_list(p_season integer,p_event text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(public.sharks_role(),'') not in ('member','admin') then raise exception 'Acesso restrito.' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(o)-'updated_by' order by o.match,o.team) from public.sharks_scout_observations o where o.season=p_season and o.event=trim(p_event)),'[]'::jsonb);
end;$$;
create function public.sharks_scout_observation_save(p_season integer,p_event text,p_team integer,p_match text,p_revision integer,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); k text; v numeric; maximum numeric; saved public.sharks_scout_observations;
begin
 if u is null or coalesce(public.sharks_role(),'') not in ('member','admin') then raise exception 'Acesso restrito.' using errcode='42501';end if;
 if p_season is null or p_season not between 1992 and 2100 or p_team is null or p_team not between 1 and 999999 or p_event is null or length(trim(p_event)) not between 1 and 100 or p_match is null or length(trim(p_match)) not between 1 and 80 or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>12000 then raise exception 'Observação inválida.';end if;
 if exists(select 1 from jsonb_object_keys(p_data) key where key not in ('functional','auto','teleop','endgame','defense','penalties','cycle','attempts','successes','autoSuccess','endSuccess','mobility','compatibility','autoCompatibility','role','mechanisms','strategy','note')) then raise exception 'Campo desconhecido.';end if;
 if jsonb_typeof(p_data->'functional') is distinct from 'boolean' then raise exception 'Informe se o robô funcionou.';end if;
 foreach k in array array['auto','teleop','endgame','defense','penalties','cycle','attempts','successes','mobility','compatibility','autoCompatibility'] loop
  if p_data->k is null or p_data->k='null'::jsonb then
   if k in ('auto','teleop','endgame') and p_data->>'functional'='true' then raise exception 'Informe os pontos por fase.';end if;
   continue;
  end if;
  if jsonb_typeof(p_data->k)<>'number' then raise exception 'Campo numérico inválido: %',k;end if;
  v:=(p_data->>k)::numeric;maximum:=case when k in ('mobility','compatibility','autoCompatibility') then 5 when k='cycle' then 180 else 10000 end;
  if v<0 or v>maximum or (k in ('mobility','compatibility','autoCompatibility','attempts','successes') and trunc(v)<>v) or (k in ('mobility','compatibility','autoCompatibility') and v<1) then raise exception 'Valor inválido: %',k;end if;
 end loop;
 if (coalesce(p_data->>'attempts','')='')<>(coalesce(p_data->>'successes','')='') or coalesce((p_data->>'successes')::numeric,0)>coalesce((p_data->>'attempts')::numeric,0) then raise exception 'Confira tentativas e acertos.';end if;
 foreach k in array array['autoSuccess','endSuccess'] loop
  if p_data->k is not null and p_data->k<>'null'::jsonb and jsonb_typeof(p_data->k)<>'boolean' then raise exception 'Campo de sucesso inválido.';end if;
 end loop;
 foreach k in array array['role','mechanisms','strategy','note'] loop
  if p_data->k is not null and (jsonb_typeof(p_data->k)<>'string' or length(p_data->>k)>1000) then raise exception 'Texto inválido.';end if;
 end loop;
 if p_revision is null then
  insert into public.sharks_scout_observations(season,event,team,match,data,updated_by) values(p_season,trim(p_event),p_team,lower(trim(p_match)),p_data,u) on conflict do nothing returning * into saved;
 else
  update public.sharks_scout_observations o set data=p_data,updated_by=u,updated_at=now(),revision=o.revision+1 where o.season=p_season and o.event=trim(p_event) and o.team=p_team and o.match=lower(trim(p_match)) and o.revision=p_revision returning * into saved;
 end if;
 if saved.team is null then raise exception 'Observação já cadastrada ou alterada. Atualize e edite o registro existente.' using errcode='40001';end if;
 return to_jsonb(saved)-'updated_by';
end;$$;
create function public.sharks_scout_observation_delete(p_season integer,p_event text,p_team integer,p_match text,p_revision integer) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.sharks_role() is distinct from 'admin' then raise exception 'Somente administradores podem excluir.' using errcode='42501';end if;
 delete from public.sharks_scout_observations where season=p_season and event=trim(p_event) and team=p_team and match=lower(trim(p_match)) and revision=p_revision;
 if not found then raise exception 'Registro alterado ou inexistente.';end if;
end;$$;
revoke all on function public.sharks_scout_observations_list(integer,text),public.sharks_scout_observation_save(integer,text,integer,text,integer,jsonb),public.sharks_scout_observation_delete(integer,text,integer,text,integer) from public,anon,authenticated;
grant execute on function public.sharks_scout_observations_list(integer,text),public.sharks_scout_observation_save(integer,text,integer,text,integer,jsonb),public.sharks_scout_observation_delete(integer,text,integer,text,integer) to authenticated;
notify pgrst,'reload schema';