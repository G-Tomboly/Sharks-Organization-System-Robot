create table sharks_private.scout_draft(
 season integer not null check(season between 1992 and 2100), event text not null check(length(btrim(event)) between 1 and 100),
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=20000),
 revision integer not null default 1, updated_at timestamptz not null default now(), updated_by uuid not null,
 primary key(season,event)
);
alter table sharks_private.scout_draft enable row level security;
revoke all on sharks_private.scout_draft from public,anon,authenticated;
create function public.sharks_draft_read(p_season integer,p_event text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(public.sharks_role(),'') not in ('admin','member') then raise exception 'Acesso restrito' using errcode='42501';end if;
 return (select to_jsonb(x)-'updated_by' from sharks_private.scout_draft x where season=p_season and event=p_event);
end;$$;
create function public.sharks_draft_save(p_season integer,p_event text,p_revision integer,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r sharks_private.scout_draft; a jsonb; v jsonb; n integer; ids integer[]:='{}'; blocked integer[]:='{}'; k text;
begin
 if u is null or coalesce(public.sharks_role(),'') not in ('admin','member') then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_season is null or p_season not between 1992 and 2100 or p_event is null or length(btrim(p_event)) not between 1 and 100 or p_revision is null or p_revision<0 or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>20000 then raise exception 'Registro inválido';end if;
 if exists(select 1 from jsonb_object_keys(p_data) f(key) where f.key not in ('alliances','unavailable','declined')) or coalesce(jsonb_typeof(p_data->'alliances'),'')<>'array' or jsonb_array_length(p_data->'alliances')<>8 then raise exception 'São necessárias oito alianças';end if;
 for a in select value from jsonb_array_elements(p_data->'alliances') loop
  if jsonb_typeof(a)<>'array' or jsonb_array_length(a)<>3 then raise exception 'Aliança inválida';end if;
  if a->0='null'::jsonb and (a->1<>'null'::jsonb or a->2<>'null'::jsonb) or a->1='null'::jsonb and a->2<>'null'::jsonb then raise exception 'Preencha capitão e escolhas em ordem';end if;
  for v in select value from jsonb_array_elements(a) loop
   if v='null'::jsonb then continue;end if;
   if jsonb_typeof(v)<>'number' or v#>>'{}' !~ '^[1-9][0-9]{0,5}$' then raise exception 'Equipe inválida';end if;
   n:=(v#>>'{}')::integer;if n=any(ids) then raise exception 'Equipe duplicada';end if;ids:=array_append(ids,n);
  end loop;
 end loop;
 foreach k in array array['unavailable','declined'] loop
  if coalesce(jsonb_typeof(p_data->k),'')<>'array' or jsonb_array_length(p_data->k)>300 then raise exception 'Lista inválida';end if;
  for v in select value from jsonb_array_elements(p_data->k) loop
   if jsonb_typeof(v)<>'number' or v#>>'{}' !~ '^[1-9][0-9]{0,5}$' then raise exception 'Equipe inválida';end if;
   n:=(v#>>'{}')::integer;if n=any(blocked) then raise exception 'Equipe repetida nas listas';end if;
   if k='unavailable' and n=any(ids) then raise exception 'Equipe indisponível já está em uma aliança';end if;
   if k='declined' and exists(select 1 from jsonb_array_elements(p_data->'alliances') q where q->1=v or q->2=v) then raise exception 'Equipe escolhida não pode constar como recusada';end if;
   blocked:=array_append(blocked,n);
  end loop;
 end loop;
 if p_revision=0 then insert into sharks_private.scout_draft(season,event,data,updated_by) values(p_season,p_event,p_data,u) on conflict do nothing returning * into r;
 else update sharks_private.scout_draft set data=p_data,revision=revision+1,updated_at=now(),updated_by=u where season=p_season and event=p_event and revision=p_revision returning * into r;end if;
 if not found then raise exception 'Draft atualizado por outro integrante. Recarregue antes de salvar.';end if;
 return to_jsonb(r)-'updated_by';
end;$$;
revoke all on function public.sharks_draft_read(integer,text),public.sharks_draft_save(integer,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.sharks_draft_read(integer,text),public.sharks_draft_save(integer,text,integer,jsonb) to authenticated;
notify pgrst,'reload schema';