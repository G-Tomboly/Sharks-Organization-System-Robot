create table public.sharks_personal_profiles(
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '' check(length(display_name)<=60),
 avatar jsonb not null default '{"skin":2,"hair":0,"hairColor":0,"shirt":0,"accessory":0,"background":0}'::jsonb,
 photo text not null default '' check(length(photo)<=180000 and (photo='' or photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')),
 mode text not null default 'avatar' check(mode in ('avatar','photo')),
 updated_at timestamptz not null default now(),
 constraint avatar_shape check(jsonb_typeof(avatar)='object' and avatar ?& array['skin','hair','hairColor','shirt','accessory','background'] and avatar - array['skin','hair','hairColor','shirt','accessory','background']='{}'::jsonb and avatar->>'skin' ~ '^[0-5]$' and avatar->>'hair' ~ '^[0-4]$' and avatar->>'hairColor' ~ '^[0-4]$' and avatar->>'shirt' ~ '^[0-4]$' and avatar->>'accessory' ~ '^[0-3]$' and avatar->>'background' ~ '^[0-4]$'),
 constraint photo_mode check(mode<>'photo' or photo<>'')
);
alter table public.sharks_personal_profiles enable row level security;
revoke all on public.sharks_personal_profiles from public,anon,authenticated;
grant select,insert,update on public.sharks_personal_profiles to authenticated;
create policy profile_select on public.sharks_personal_profiles for select to authenticated using(user_id=(select auth.uid()) and (select public.sharks_role()) in ('member','admin'));
create policy profile_insert on public.sharks_personal_profiles for insert to authenticated with check(user_id=(select auth.uid()) and (select public.sharks_role()) in ('member','admin'));
create policy profile_update on public.sharks_personal_profiles for update to authenticated using(user_id=(select auth.uid()) and (select public.sharks_role()) in ('member','admin')) with check(user_id=(select auth.uid()) and (select public.sharks_role()) in ('member','admin'));
create function public.sharks_my_achievement_stats() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce(public.sharks_role(),'') not in ('member','admin') then raise exception 'Acesso restrito à equipe.' using errcode='42501';end if;
 return jsonb_build_object(
 'profile',exists(select 1 from public.sharks_personal_profiles where user_id=u),
 'sessions',(select count(*) from public.sharks_attendance where user_id=u and deleted_at is null and exited_at is not null),
 'hours',(select coalesce(floor(sum(greatest(0,extract(epoch from exited_at-entered_at)))/3600),0) from public.sharks_attendance where user_id=u and deleted_at is null and exited_at is not null),
 'edits',(select count(*) from public.sharks_audit where actor=u),
 'arena',(select count(*) from public.sharks_scout_observations where updated_by=u),
 'pit',(select count(*) from public.sharks_scout_pit where updated_by=u),
 'files',(select count(*) from public.sharks_doc_nodes where created_by=u and kind='file' and ready and archived_at is null));
end;$$;
revoke all on function public.sharks_my_achievement_stats() from public,anon,authenticated;
grant execute on function public.sharks_my_achievement_stats() to authenticated;
notify pgrst,'reload schema';