create table public.sharks_scout_profiles(
 season integer not null check(season between 1992 and 2100),
 event text not null check(length(trim(event)) between 1 and 100),
 team integer not null check(team between 1 and 999999),
 name text not null default '' check(length(name)<=120),
 auto_points numeric not null check(auto_points between 0 and 10000),
 teleop_points numeric not null check(teleop_points between 0 and 10000),
 endgame_points numeric not null check(endgame_points between 0 and 10000),
 reliability numeric not null check(reliability between 0 and 100),
 deviation numeric check(deviation between 0 and 10000),
 defense numeric not null check(defense between 0 and 10000),
 penalties numeric not null check(penalties between 0 and 10000),
 samples integer not null check(samples between 0 and 10000),
 note text not null default '' check(length(note)<=1500),
 revision integer not null default 1 check(revision>=1),
 updated_at timestamptz not null default now(),
 updated_by uuid not null,
 primary key(season,event,team)
);
alter table public.sharks_scout_profiles enable row level security;
revoke all on public.sharks_scout_profiles from public,anon,authenticated;
create function public.sharks_scout_list(p_season integer,p_event text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or public.sharks_role() not in ('member','admin') or public.sharks_role() is null then raise exception 'Acesso restrito à equipe.' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(p)-'updated_by' order by p.team) from public.sharks_scout_profiles p where p.season=p_season and p.event=trim(p_event)),'[]'::jsonb);
end;$$;
create function public.sharks_scout_save(p_season integer,p_event text,p_team integer,p_revision integer,p_profile jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); p public.sharks_scout_profiles; saved public.sharks_scout_profiles;
begin
 if uid is null or public.sharks_role() not in ('member','admin') or public.sharks_role() is null then raise exception 'Acesso restrito à equipe.' using errcode='42501';end if;
 if p_season is null or p_season not between 1992 and 2100 or p_team is null or p_team not between 1 and 999999 or p_event is null or length(trim(p_event)) not between 1 and 100 or jsonb_typeof(p_profile) is distinct from 'object' or octet_length(p_profile::text)>12000 then raise exception 'Dados de scouting inválidos.';end if;
 p:=jsonb_populate_record(null::public.sharks_scout_profiles,p_profile);
 if p_revision is null then
 insert into public.sharks_scout_profiles(season,event,team,name,auto_points,teleop_points,endgame_points,reliability,deviation,defense,penalties,samples,note,updated_by)
 values(p_season,trim(p_event),p_team,coalesce(p.name,''),p.auto_points,p.teleop_points,p.endgame_points,p.reliability,p.deviation,p.defense,p.penalties,p.samples,coalesce(p.note,''),uid) on conflict do nothing returning * into saved;
 else
 update public.sharks_scout_profiles x set name=coalesce(p.name,''),auto_points=p.auto_points,teleop_points=p.teleop_points,endgame_points=p.endgame_points,reliability=p.reliability,deviation=p.deviation,defense=p.defense,penalties=p.penalties,samples=p.samples,note=coalesce(p.note,''),revision=x.revision+1,updated_at=now(),updated_by=uid
 where x.season=p_season and x.event=trim(p_event) and x.team=p_team and x.revision=p_revision returning * into saved;
 end if;
 if saved.team is null then raise exception 'Perfil atualizado por outro integrante. Recarregue os dados antes de salvar novamente.' using errcode='40001';end if;
 return to_jsonb(saved)-'updated_by';
end;$$;
create function public.sharks_scout_delete(p_season integer,p_event text,p_team integer,p_revision integer) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.sharks_role() is distinct from 'admin' then raise exception 'Somente administradores podem excluir perfis.' using errcode='42501';end if;
 delete from public.sharks_scout_profiles where season=p_season and event=trim(p_event) and team=p_team and revision=p_revision;
 if not found then raise exception 'Perfil alterado ou inexistente.';end if;
end;$$;
revoke all on function public.sharks_scout_list(integer,text),public.sharks_scout_save(integer,text,integer,integer,jsonb),public.sharks_scout_delete(integer,text,integer,integer) from public,anon,authenticated;
grant execute on function public.sharks_scout_list(integer,text),public.sharks_scout_save(integer,text,integer,integer,jsonb),public.sharks_scout_delete(integer,text,integer,integer) to authenticated;
notify pgrst,'reload schema';