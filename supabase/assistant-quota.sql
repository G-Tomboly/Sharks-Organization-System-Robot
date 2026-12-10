create table sharks_private.assistant_usage(day date not null,user_id uuid not null,requests int not null check(requests between 1 and 20),primary key(day,user_id));
revoke all on sharks_private.assistant_usage from public,anon,authenticated;
create or replace function public.sharks_assistant_quota() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();d date:=(now() at time zone 'America/Sao_Paulo')::date;n int;total int;
begin
 if u is null or coalesce(public.sharks_role(),'') not in ('admin','member') then raise exception 'Acesso restrito.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtext('sharks_assistant_daily_quota'));
 delete from sharks_private.assistant_usage where day<d-7;
 select coalesce(sum(requests),0) into total from sharks_private.assistant_usage where day=d;
 select coalesce((select requests from sharks_private.assistant_usage where day=d and user_id=u),0) into n;
 if n>=20 or total>=100 then return jsonb_build_object('allowed',false,'remaining',0);end if;
 insert into sharks_private.assistant_usage(day,user_id,requests) values(d,u,1) on conflict(day,user_id) do update set requests=sharks_private.assistant_usage.requests+1;
 return jsonb_build_object('allowed',true,'remaining',least(19-n,99-total));
end;$$;
revoke all on function public.sharks_assistant_quota() from public,anon,authenticated;
grant execute on function public.sharks_assistant_quota() to authenticated;
notify pgrst,'reload schema';