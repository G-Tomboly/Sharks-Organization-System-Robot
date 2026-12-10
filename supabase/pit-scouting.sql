create table public.sharks_scout_pit(
 season int not null check(season between 1992 and 2100),
 event text not null check(length(trim(event)) between 1 and 100),
 team int not null check(team between 1 and 999999),
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=16000),
 revision int not null default 1, updated_at timestamptz not null default now(),updated_by uuid not null,
 primary key(season,event,team)
);
alter table public.sharks_scout_pit enable row level security;
revoke all on public.sharks_scout_pit from public,anon,authenticated;
create function public.sharks_scout_pit_list(p_season int,p_event text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(public.sharks_role(),'') not in ('member','admin') then raise exception 'Acesso restrito.' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(p)-'updated_by' order by p.team) from public.sharks_scout_pit p where p.season=p_season and p.event=trim(p_event)),'[]'::jsonb);
end;$$;
create function public.sharks_scout_pit_save(p_season int,p_event text,p_team int,p_revision int,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();k text;v numeric;lim numeric;saved public.sharks_scout_pit;
begin
 if u is null or coalesce(public.sharks_role(),'') not in ('member','admin') then raise exception 'Acesso restrito.' using errcode='42501';end if;
 if p_season is null or p_season not between 1992 and 2100 or p_team is null or p_team not between 1 and 999999 or p_event is null or length(trim(p_event)) not between 1 and 100 or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>16000 then raise exception 'Ficha inválida.';end if;
 if exists(select 1 from jsonb_object_keys(p_data) key where key not in ('name','drivetrain','weight','speed','auto','teleop','endgame','reliability','defense','cycle','compatibility','autoCompatibility','mechanisms','intake','scoring','autoRoutes','endgameAbility','strategy','issues','photo','note')) then raise exception 'Campo desconhecido.';end if;
 foreach k in array array['weight','speed','auto','teleop','endgame','reliability','defense','cycle','compatibility','autoCompatibility'] loop
  if p_data->k is null or p_data->k='null'::jsonb then continue;end if;
  if jsonb_typeof(p_data->k)<>'number' then raise exception 'Campo numérico inválido: %',k;end if;
  v:=(p_data->>k)::numeric;lim:=case when k in ('compatibility','autoCompatibility') then 5 when k='reliability' then 100 when k='weight' then 200 when k='speed' then 20 when k='cycle' then 180 else 10000 end;
  if v<0 or v>lim or (k in ('compatibility','autoCompatibility') and (v<1 or trunc(v)<>v)) then raise exception 'Valor inválido: %',k;end if;
 end loop;
 foreach k in array array['name','drivetrain','mechanisms','intake','scoring','autoRoutes','endgameAbility','strategy','issues','photo','note'] loop
  if p_data->k is not null and (jsonb_typeof(p_data->k)<>'string' or length(p_data->>k)>1000) then raise exception 'Texto inválido: %',k;end if;
 end loop;
 if coalesce(p_data->>'photo','')<>'' and p_data->>'photo' !~* '^https?://[^[:space:]]+$' then raise exception 'Link de foto inválido.';end if;
 if p_revision is null then
 insert into public.sharks_scout_pit(season,event,team,data,updated_by) values(p_season,trim(p_event),p_team,p_data,u) on conflict do nothing returning * into saved;
 else
 update public.sharks_scout_pit p set data=p_data,updated_at=now(),updated_by=u,revision=p.revision+1 where p.season=p_season and p.event=trim(p_event) and p.team=p_team and p.revision=p_revision returning * into saved;
 end if;
 if saved.team is null then raise exception 'Ficha já cadastrada ou alterada. Atualize antes de salvar.' using errcode='40001';end if;
 return to_jsonb(saved)-'updated_by';
end;$$;
create function public.sharks_scout_pit_delete(p_season int,p_event text,p_team int,p_revision int) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.sharks_role() is distinct from 'admin' then raise exception 'Somente administradores podem excluir.' using errcode='42501';end if;
 delete from public.sharks_scout_pit where season=p_season and event=trim(p_event) and team=p_team and revision=p_revision;
 if not found then raise exception 'Ficha alterada ou inexistente.';end if;
end;$$;
revoke all on function public.sharks_scout_pit_list(int,text),public.sharks_scout_pit_save(int,text,int,int,jsonb),public.sharks_scout_pit_delete(int,text,int,int) from public,anon,authenticated;
grant execute on function public.sharks_scout_pit_list(int,text),public.sharks_scout_pit_save(int,text,int,int,jsonb),public.sharks_scout_pit_delete(int,text,int,int) to authenticated;
notify pgrst,'reload schema';