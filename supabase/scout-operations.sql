create table sharks_private.scout_operations (
 season integer not null check(season between 1992 and 2100),
 event text not null check(length(btrim(event)) between 1 and 100),
 kind text not null check(kind in ('picklist','match')),
 record_key text not null check(length(record_key) between 1 and 100),
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=48000),
 revision integer not null default 1,
 updated_at timestamptz not null default now(),
 updated_by uuid not null,
 primary key(season,event,kind,record_key)
);
alter table sharks_private.scout_operations enable row level security;
revoke all on sharks_private.scout_operations from public,anon,authenticated;
create function public.sharks_scout_operations_list(p_season integer,p_event text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(public.sharks_role(),'') not in ('admin','member') then raise exception 'Acesso restrito' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(x)-'updated_by' order by kind,record_key) from sharks_private.scout_operations x where season=p_season and event=p_event),'[]'::jsonb);
end;$$;
create function public.sharks_scout_operations_save(p_season integer,p_event text,p_kind text,p_key text,p_revision integer,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r sharks_private.scout_operations; entry jsonb; k text; ids integer[]:='{}'; team integer; person text; people text[]:='{}';
begin
 if u is null or coalesce(public.sharks_role(),'') not in ('admin','member') then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_season is null or p_season not between 1992 and 2100 or p_event is null or length(btrim(p_event)) not between 1 and 100 or p_key is null or length(p_key) not between 1 and 100 or p_kind is null or p_kind not in ('picklist','match') or p_revision is null or p_revision<0 or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>48000 then raise exception 'Registro inválido';end if;
 if p_kind='picklist' then
  if p_key<>'main' or coalesce(jsonb_typeof(p_data->'entries'),'')<>'array' or exists(select 1 from jsonb_object_keys(p_data) as f(key) where f.key<>'entries') then raise exception 'Picklist inválida';end if;
  if jsonb_array_length(p_data->'entries')>150 then raise exception 'Limite de 150 equipes';end if;
  for entry in select value from jsonb_array_elements(p_data->'entries') loop
   if jsonb_typeof(entry)<>'object' or coalesce(jsonb_typeof(entry->'team'),'')<>'number' or coalesce(entry->>'team','') !~ '^[1-9][0-9]{0,5}$' or coalesce(entry->>'status','') not in ('Disponível','Escolhida','Indisponível','Não selecionar') or coalesce(jsonb_typeof(entry->'note'),'')<>'string' or length(entry->>'note')>500 or exists(select 1 from jsonb_object_keys(entry) as f(key) where f.key not in ('team','status','note')) then raise exception 'Equipe inválida';end if;
   team:=(entry->>'team')::integer;if team=any(ids) then raise exception 'Equipe duplicada';end if;ids:=array_append(ids,team);
  end loop;
 else
  if p_key !~ '^[a-z0-9_]{1,100}$' or exists(select 1 from jsonb_object_keys(p_data) as f(key) where f.key not in ('assignments','roles','auto','teleop','endgame','risks','review')) then raise exception 'Partida inválida';end if;
  foreach k in array array['assignments','roles'] loop
   if coalesce(jsonb_typeof(p_data->k),'')<>'object' then raise exception 'Distribuição inválida';end if;
   if (select count(*) from jsonb_object_keys(p_data->k))>6 then raise exception 'Máximo de seis robôs';end if;
   for entry in select jsonb_build_object('key',key,'value',value) from jsonb_each(p_data->k) loop
    if entry->>'key' !~ '^[1-9][0-9]{0,5}$' or jsonb_typeof(entry->'value')<>'string' or length(entry->>'value')>160 then raise exception 'Distribuição inválida';end if;
    if k='assignments' then person:=lower(btrim(entry->>'value'));if person<>'' then if person=any(people) then raise exception 'Um scouter não pode observar dois robôs na mesma partida';end if;people:=array_append(people,person);end if;end if;
   end loop;
  end loop;
  foreach k in array array['auto','teleop','endgame','risks','review'] loop
   if coalesce(jsonb_typeof(p_data->k),'')<>'string' or length(p_data->>k)>3000 then raise exception 'Campo de estratégia inválido';end if;
  end loop;
 end if;
 if p_revision=0 then
  insert into sharks_private.scout_operations(season,event,kind,record_key,data,updated_by) values(p_season,p_event,p_kind,p_key,p_data,u) on conflict do nothing returning * into r;
 else
  update sharks_private.scout_operations set data=p_data,revision=revision+1,updated_at=now(),updated_by=u where season=p_season and event=p_event and kind=p_kind and record_key=p_key and revision=p_revision returning * into r;
 end if;
 if not found then raise exception 'Registro alterado por outro integrante. Atualize antes de salvar.';end if;
 return to_jsonb(r)-'updated_by';
end;$$;
revoke all on function public.sharks_scout_operations_list(integer,text),public.sharks_scout_operations_save(integer,text,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.sharks_scout_operations_list(integer,text),public.sharks_scout_operations_save(integer,text,text,text,integer,jsonb) to authenticated;
notify pgrst,'reload schema';