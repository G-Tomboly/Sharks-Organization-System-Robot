create table sharks_private.sos_improvement (
 id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('pdca','pit')),
 season integer not null check(season between 1992 and 2100),
 scope text not null default '', title text not null check(length(btrim(title)) between 1 and 160),
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=24000),
 revision integer not null default 1, updated_at timestamptz not null default now(), updated_by uuid not null
);
create unique index sos_pit_scope_unique on sharks_private.sos_improvement(season,scope,lower(btrim(title))) where kind='pit';
alter table sharks_private.sos_improvement enable row level security;
revoke all on sharks_private.sos_improvement from public,anon,authenticated;
create table sharks_private.sos_season_archive (
 id uuid primary key default gen_random_uuid(), season integer not null check(season between 1992 and 2100),
 title text not null check(length(btrim(title)) between 1 and 160), legacy text not null default '' check(length(legacy)<=12000),
 captured_at timestamptz not null default now(), captured_by uuid not null, board_revision integer not null,
 snapshot jsonb not null
);
alter table sharks_private.sos_season_archive enable row level security;
revoke all on sharks_private.sos_season_archive from public,anon,authenticated;

create function public.sharks_improvement_list(p_season integer,p_kind text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(public.sharks_role(),'') not in ('admin','member') then raise exception 'Acesso restrito' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x)-'updated_by' order by updated_at desc) from sharks_private.sos_improvement x where season=p_season and kind=p_kind),'[]'::jsonb);
end;$$;
create function public.sharks_improvement_save(p_id uuid,p_revision integer,p_season integer,p_kind text,p_scope text,p_title text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r sharks_private.sos_improvement; k text; stage text; board jsonb;
begin
 if u is null or coalesce(public.sharks_role(),'') not in ('admin','member') then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_kind not in ('pdca','pit') or p_season not between 1992 and 2100 or p_title is null or length(btrim(p_title)) not between 1 and 160 or p_scope is null or length(p_scope)>160 or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>24000 then raise exception 'Registro inválido';end if;
 select body into board from public.sharks_workspace where id=1;
 if p_kind='pdca' then
  if p_scope<>'' or exists(select 1 from jsonb_object_keys(p_data) k where k not in ('stage','area','owner','deadline','problem','plan','do','check','act','task','test')) then raise exception 'Campos PDCA inválidos';end if;
  foreach k in array array['stage','area','owner','deadline','problem','plan','do','check','act','task','test'] loop
   if coalesce(jsonb_typeof(p_data->k),'')<>'string' or length(p_data->>k)>4000 then raise exception 'Campo PDCA inválido';end if;
  end loop;
  stage:=p_data->>'stage';
  if stage not in ('Plan','Do','Check','Act','Concluído') or p_data->>'area' not in ('Programação','CAD','Mecânica','Todas') or btrim(p_data->>'problem')='' then raise exception 'Informe problema e área válidos';end if;
  if (stage in ('Do','Check','Act','Concluído') and btrim(p_data->>'plan')='') or (stage in ('Check','Act','Concluído') and btrim(p_data->>'do')='') or (stage in ('Act','Concluído') and btrim(p_data->>'check')='') or (stage='Concluído' and btrim(p_data->>'act')='') then raise exception 'Preencha as etapas anteriores antes de avançar';end if;
  if p_data->>'deadline'<>'' then perform (p_data->>'deadline')::date;end if;
  if p_data->>'task'<>'' and not exists(select 1 from jsonb_array_elements(board->'items') j where j->>'id'=p_data->>'task' and j->>'section'='Tarefas') then raise exception 'Tarefa vinculada não encontrada';end if;
  if p_data->>'test'<>'' and not exists(select 1 from jsonb_array_elements(board->'items') j where j->>'id'=p_data->>'test' and j->>'section'='Testes') then raise exception 'Teste vinculado não encontrado';end if;
 else
  if not exists(select 1 from jsonb_array_elements(board->'items') j where j->>'id'=p_scope and j->>'section'='Competição' and j->>'matchKind' is distinct from 'Partida') then raise exception 'Torneio não encontrado';end if;
  if exists(select 1 from jsonb_object_keys(p_data) k where k not in ('checks','battery','notes','result')) or coalesce(jsonb_typeof(p_data->'checks'),'')<>'array' then raise exception 'Checklist inválido';end if;
  if jsonb_array_length(p_data->'checks')>12 or exists(select 1 from jsonb_array_elements(p_data->'checks') j where jsonb_typeof(j)<>'string' or j#>>'{}' not in ('battery','bumper','fasteners','wiring','mechanisms','radio','code','auto','drive','spares','inspect','post')) then raise exception 'Verificações inválidas';end if;
  foreach k in array array['battery','notes','result'] loop if coalesce(jsonb_typeof(p_data->k),'')<>'string' or length(p_data->>k)>4000 then raise exception 'Campo de partida inválido';end if;end loop;
 end if;
 if p_revision=0 then
  insert into sharks_private.sos_improvement(id,kind,season,scope,title,data,updated_by) values(p_id,p_kind,p_season,p_scope,btrim(p_title),p_data,u) returning * into r;
 else
  update sharks_private.sos_improvement set title=btrim(p_title),data=p_data,revision=revision+1,updated_by=u,updated_at=now() where id=p_id and revision=p_revision and kind=p_kind and season=p_season and scope=p_scope returning * into r;
  if not found then raise exception 'Registro alterado por outra pessoa. Atualize antes de salvar.';end if;
 end if;
 return to_jsonb(r)-'updated_by';
end;$$;
create function public.sharks_legacy_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(public.sharks_role(),'') not in ('admin','member') then raise exception 'Acesso restrito' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'season',season,'title',title,'legacy',legacy,'captured_at',captured_at,'board_revision',board_revision,'records',jsonb_array_length(snapshot->'board'->'items')) order by season desc,captured_at desc) from sharks_private.sos_season_archive),'[]'::jsonb);
end;$$;
create function public.sharks_legacy_read(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(public.sharks_role(),'') not in ('admin','member') then raise exception 'Acesso restrito' using errcode='42501';end if;
 return (select to_jsonb(x)-'captured_by' from sharks_private.sos_season_archive x where id=p_id);
end;$$;
create function public.sharks_legacy_capture(p_season integer,p_title text,p_legacy text) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); new_id uuid; b jsonb; rev integer;
begin
 if u is null or coalesce(public.sharks_role(),'')<>'admin' then raise exception 'Somente administradores podem arquivar' using errcode='42501';end if;
 if p_season not between 1992 and 2100 or p_title is null or length(btrim(p_title)) not between 1 and 160 or p_legacy is null or length(p_legacy)>12000 then raise exception 'Arquivo inválido';end if;
 select body,revision into b,rev from public.sharks_workspace where id=1;
 if b is null then raise exception 'Painel indisponível';end if;
 insert into sharks_private.sos_season_archive(season,title,legacy,captured_by,board_revision,snapshot)
 values(p_season,btrim(p_title),p_legacy,u,rev,jsonb_build_object('board',b,
 'seasonPlans',coalesce((select jsonb_agg(to_jsonb(x)) from public.sharks_season_plans x where season=p_season),'[]'::jsonb),
 'improvements',coalesce((select jsonb_agg(to_jsonb(x)-'updated_by') from sharks_private.sos_improvement x where season=p_season),'[]'::jsonb),
 'scoutingProfiles',coalesce((select jsonb_agg(to_jsonb(x)-'updated_by') from public.sharks_scout_profiles x where season=p_season),'[]'::jsonb),
 'pitScouting',coalesce((select jsonb_agg(to_jsonb(x)-'updated_by') from public.sharks_scout_pit x where season=p_season),'[]'::jsonb),
 'arenaScouting',coalesce((select jsonb_agg(to_jsonb(x)-'updated_by') from public.sharks_scout_observations x where season=p_season),'[]'::jsonb),
 'documentIndex',coalesce((select jsonb_agg(to_jsonb(x)-'created_by'-'object_path') from public.sharks_doc_nodes x where ready and archived_at is null),'[]'::jsonb)))
 returning id into new_id;
 return new_id;
end;$$;
revoke all on function public.sharks_improvement_list(integer,text),public.sharks_improvement_save(uuid,integer,integer,text,text,text,jsonb),public.sharks_legacy_list(),public.sharks_legacy_read(uuid),public.sharks_legacy_capture(integer,text,text) from public,anon,authenticated;
grant execute on function public.sharks_improvement_list(integer,text),public.sharks_improvement_save(uuid,integer,integer,text,text,text,jsonb),public.sharks_legacy_list(),public.sharks_legacy_read(uuid),public.sharks_legacy_capture(integer,text,text) to authenticated;
notify pgrst,'reload schema';

CREATE OR REPLACE FUNCTION public.sharks_improvement_save(p_id uuid, p_revision integer, p_season integer, p_kind text, p_scope text, p_title text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); r sharks_private.sos_improvement; k text; stage text; board jsonb;
begin
 if u is null or coalesce(public.sharks_role(),'') not in ('admin','member') then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_kind not in ('pdca','pit') or p_season not between 1992 and 2100 or p_title is null or length(btrim(p_title)) not between 1 and 160 or p_scope is null or length(p_scope)>160 or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>24000 then raise exception 'Registro inválido';end if;
 select body into board from public.sharks_workspace where id=1;
 if p_kind='pdca' then
  if p_scope<>'' or exists(select 1 from jsonb_object_keys(p_data) as field(key) where field.key not in ('stage','area','owner','deadline','problem','plan','do','check','act','task','test')) then raise exception 'Campos PDCA inválidos';end if;
  foreach k in array array['stage','area','owner','deadline','problem','plan','do','check','act','task','test'] loop
   if coalesce(jsonb_typeof(p_data->k),'')<>'string' or length(p_data->>k)>4000 then raise exception 'Campo PDCA inválido';end if;
  end loop;
  stage:=p_data->>'stage';
  if stage not in ('Plan','Do','Check','Act','Concluído') or p_data->>'area' not in ('Programação','CAD','Mecânica','Todas') or btrim(p_data->>'problem')='' then raise exception 'Informe problema e área válidos';end if;
  if (stage in ('Do','Check','Act','Concluído') and btrim(p_data->>'plan')='') or (stage in ('Check','Act','Concluído') and btrim(p_data->>'do')='') or (stage in ('Act','Concluído') and btrim(p_data->>'check')='') or (stage='Concluído' and btrim(p_data->>'act')='') then raise exception 'Preencha as etapas anteriores antes de avançar';end if;
  if p_data->>'deadline'<>'' then perform (p_data->>'deadline')::date;end if;
  if p_data->>'task'<>'' and not exists(select 1 from jsonb_array_elements(board->'items') j where j->>'id'=p_data->>'task' and j->>'section'='Tarefas') then raise exception 'Tarefa vinculada não encontrada';end if;
  if p_data->>'test'<>'' and not exists(select 1 from jsonb_array_elements(board->'items') j where j->>'id'=p_data->>'test' and j->>'section'='Testes') then raise exception 'Teste vinculado não encontrado';end if;
 else
  if not exists(select 1 from jsonb_array_elements(board->'items') j where j->>'id'=p_scope and j->>'section'='Competição' and j->>'matchKind' is distinct from 'Partida') then raise exception 'Torneio não encontrado';end if;
  if exists(select 1 from jsonb_object_keys(p_data) as field(key) where field.key not in ('checks','battery','notes','result')) or coalesce(jsonb_typeof(p_data->'checks'),'')<>'array' then raise exception 'Checklist inválido';end if;
  if jsonb_array_length(p_data->'checks')>12 or exists(select 1 from jsonb_array_elements(p_data->'checks') j where jsonb_typeof(j)<>'string' or j#>>'{}' not in ('battery','bumper','fasteners','wiring','mechanisms','radio','code','auto','drive','spares','inspect','post')) then raise exception 'Verificações inválidas';end if;
  foreach k in array array['battery','notes','result'] loop if coalesce(jsonb_typeof(p_data->k),'')<>'string' or length(p_data->>k)>4000 then raise exception 'Campo de partida inválido';end if;end loop;
 end if;
 if p_revision=0 then
  insert into sharks_private.sos_improvement(id,kind,season,scope,title,data,updated_by) values(p_id,p_kind,p_season,p_scope,btrim(p_title),p_data,u) returning * into r;
 else
  update sharks_private.sos_improvement set title=btrim(p_title),data=p_data,revision=revision+1,updated_by=u,updated_at=now() where id=p_id and revision=p_revision and kind=p_kind and season=p_season and scope=p_scope returning * into r;
  if not found then raise exception 'Registro alterado por outra pessoa. Atualize antes de salvar.';end if;
 end if;
 return to_jsonb(r)-'updated_by';
end;$function$;