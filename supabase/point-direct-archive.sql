create or replace function public.sharks_punch_archive(p_id uuid,p_restore boolean,p_expected_entry timestamptz,p_expected_exit timestamptz,p_expected_deleted_at timestamptz,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); result jsonb;
begin
 if uid is null or public.sharks_role() is distinct from 'admin' then raise exception 'Somente administradores podem excluir ou restaurar pontos.' using errcode='42501';end if;
 if p_restore is null or p_reason is null or length(trim(p_reason)) not between 5 and 500 then raise exception 'Informe o motivo (5 a 500 caracteres).';end if;
 -- Lock pending requests before the attendance lock (same order as request review).
 if not p_restore then
  perform 1 from public.sharks_point_requests where attendance_id=p_id and status='Pendente' order by id for update;
 end if;
 result:=public.sharks_punch_archive_internal(p_id,p_restore,p_expected_entry,p_expected_exit,p_expected_deleted_at,p_reason);
 if not p_restore then
  update public.sharks_point_requests set status='Rejeitada',reviewed_by=uid,reviewed_at=clock_timestamp(),review_note='Encerrada: registro movido diretamente para a lixeira por administrador. Consulte a auditoria do ponto.'
  where attendance_id=p_id and status='Pendente' and kind in ('exclusao','correcao');
 end if;
 return result;
end;$$;
revoke all on function public.sharks_punch_archive(uuid,boolean,timestamptz,timestamptz,timestamptz,text) from public,anon,authenticated;
grant execute on function public.sharks_punch_archive(uuid,boolean,timestamptz,timestamptz,timestamptz,text) to authenticated;
create or replace function public.sharks_punch_trash(p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or public.sharks_role() is distinct from 'admin' then raise exception 'Somente administradores podem consultar a lixeira.' using errcode='42501';end if;
 if p_offset is null or p_offset<0 then raise exception 'Página inválida.';end if;
 select jsonb_build_object('total',(select count(*) from public.sharks_attendance where deleted_at is not null),'deleted',coalesce((select jsonb_agg(to_jsonb(q) order by q.deleted_at desc,q.id) from (select a.id,a.user_id,coalesce(u.email,'Conta removida') as email,a.entered_at,a.exited_at,a.deleted_at,coalesce(d.email,'Conta removida') as deleted_by_email from public.sharks_attendance a left join auth.users u on u.id=a.user_id left join auth.users d on d.id=a.deleted_by where a.deleted_at is not null order by a.deleted_at desc,a.id offset p_offset limit 50) q),'[]'::jsonb)) into result;
 return result;
end;$$;
revoke all on function public.sharks_punch_trash(integer) from public,anon,authenticated;
grant execute on function public.sharks_punch_trash(integer) to authenticated;
notify pgrst,'reload schema';