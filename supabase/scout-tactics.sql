create table sharks_private.scout_tactics(
 season integer not null check(season between 1992 and 2100),
 event text not null check(length(btrim(event)) between 1 and 100),
 match_key text not null check(match_key ~ '^[a-z0-9_]{1,100}$'),
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=64000),
 revision integer not null default 1,updated_at timestamptz not null default now(),updated_by uuid not null,
 primary key(season,event,match_key)
);
alter table sharks_private.scout_tactics enable row level security;
revoke all on sharks_private.scout_tactics from public,anon,authenticated;
create function public.sharks_tactics_read(p_season integer,p_event text,p_match text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(public.sharks_role(),'') not in ('admin','member') then raise exception 'Acesso restrito' using errcode='42501';end if;
 return (select to_jsonb(t)-'updated_by' from sharks_private.scout_tactics t where season=p_season and event=p_event and match_key=p_match);
end;$$;
create function public.sharks_tactics_save(p_season integer,p_event text,p_match text,p_revision integer,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r sharks_private.scout_tactics; u uuid:=auth.uid(); k text; layer jsonb; entry jsonb; point jsonb; ids text[]:='{}'; tid text;
begin
 if u is null or coalesce(public.sharks_role(),'') not in ('admin','member') then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_revision is null or p_revision<0 or p_season is null or p_season not between 1992 and 2100 or p_event is null or length(btrim(p_event)) not between 1 and 100 or p_match is null or p_match !~ '^[a-z0-9_]{1,100}$' or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>64000 then raise exception 'Plano inválido';end if;
 if exists(select 1 from jsonb_object_keys(p_data) as f(key) where f.key not in ('teams','layers','goal','planB','avoid','notes')) then raise exception 'Campos inválidos';end if;
 foreach k in array array['goal','planB','avoid','notes'] loop
 if coalesce(jsonb_typeof(p_data->k),'')<>'string' or length(p_data->>k)>3000 then raise exception 'Texto inválido';end if;end loop;
 if coalesce(jsonb_typeof(p_data->'teams'),'')<>'array' or jsonb_array_length(p_data->'teams')<>6 then raise exception 'Selecione seis robôs';end if;
 for entry in select value from jsonb_array_elements(p_data->'teams') loop
 if jsonb_typeof(entry)<>'object' or coalesce(entry->>'team','') !~ '^[1-9][0-9]{0,5}$' or coalesce(jsonb_typeof(entry->'role'),'')<>'string' or length(entry->>'role')>120 or coalesce(jsonb_typeof(entry->'note'),'')<>'string' or length(entry->>'note')>500 or exists(select 1 from jsonb_object_keys(entry) as f(key) where f.key not in ('team','role','note')) then raise exception 'Robô inválido';end if;
 tid:=entry->>'team';if tid=any(ids) then raise exception 'Equipe duplicada';end if;ids:=array_append(ids,tid);
 end loop;
 if coalesce(jsonb_typeof(p_data->'layers'),'')<>'object' or exists(select 1 from jsonb_object_keys(p_data->'layers') as f(key) where f.key not in ('auto','teleop','endgame')) then raise exception 'Camadas inválidas';end if;
 foreach k in array array['auto','teleop','endgame'] loop
 layer:=p_data->'layers'->k;
 if coalesce(jsonb_typeof(layer),'')<>'object' or exists(select 1 from jsonb_object_keys(layer) as f(key) where f.key not in ('paths','zones','note')) then raise exception 'Camada inválida';end if;
 if coalesce(jsonb_typeof(layer->'note'),'')<>'string' or length(layer->>'note')>3000 or coalesce(jsonb_typeof(layer->'paths'),'')<>'object' or coalesce(jsonb_typeof(layer->'zones'),'')<>'array' or jsonb_array_length(layer->'zones')>24 then raise exception 'Camada inválida';end if;
 for entry in select jsonb_build_object('team',key,'points',value) from jsonb_each(layer->'paths') loop
 if not (entry->>'team'=any(ids)) or jsonb_typeof(entry->'points')<>'array' or jsonb_array_length(entry->'points')>24 then raise exception 'Rota inválida';end if;
 for point in select value from jsonb_array_elements(entry->'points') loop
 if jsonb_typeof(point)<>'array' or jsonb_array_length(point)<>2 or jsonb_typeof(point->0)<>'number' or jsonb_typeof(point->1)<>'number' or (point->>0)::numeric not between 0 and 1000 or (point->>1)::numeric not between 0 and 500 then raise exception 'Coordenada inválida';end if;
 end loop;end loop;
 for entry in select value from jsonb_array_elements(layer->'zones') loop
 if jsonb_typeof(entry)<>'object' or coalesce(entry->>'kind','') not in ('coleta','pontuação','defesa','risco','endgame') or coalesce(jsonb_typeof(entry->'x'),'')<>'number' or coalesce(jsonb_typeof(entry->'y'),'')<>'number' or (entry->>'x')::numeric not between 0 and 1000 or (entry->>'y')::numeric not between 0 and 500 or exists(select 1 from jsonb_object_keys(entry) as f(key) where f.key not in ('kind','x','y')) then raise exception 'Zona inválida';end if;
 end loop;
 end loop;
 if p_revision=0 then insert into sharks_private.scout_tactics(season,event,match_key,data,updated_by) values(p_season,p_event,p_match,p_data,u) on conflict do nothing returning * into r;
 else update sharks_private.scout_tactics set data=p_data,revision=revision+1,updated_at=now(),updated_by=u where season=p_season and event=p_event and match_key=p_match and revision=p_revision returning * into r;end if;
 if not found then raise exception 'Plano atualizado por outro integrante. Recarregue antes de salvar.';end if;
 return to_jsonb(r)-'updated_by';
end;$$;
revoke all on function public.sharks_tactics_read(integer,text,text),public.sharks_tactics_save(integer,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.sharks_tactics_read(integer,text,text),public.sharks_tactics_save(integer,text,text,integer,jsonb) to authenticated;
notify pgrst,'reload schema';