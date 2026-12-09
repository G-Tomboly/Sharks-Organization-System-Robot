-- Execute uma vez no SQL Editor do projeto SOS. Não altera os registros da oficina.
begin;
create or replace function public.sharks_change_role(p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(9199, 2);
  if public.sharks_role() is distinct from 'admin' then
    raise exception 'Somente administradores podem alterar funções.' using errcode='42501';
  end if;
  if p_role is null or p_role not in ('admin','member') then
    raise exception 'Função inválida.';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'A sua própria função deve ser alterada por outro administrador.';
  end if;
  update public.sharks_roles r set role=p_role
  where r.user_id=p_user_id and exists(
    select 1 from auth.users u where u.id=r.user_id and u.deleted_at is null and u.email_confirmed_at is not null
  );
  if not found then raise exception 'Conta autorizada não encontrada.'; end if;
end;
$$;
revoke all on function public.sharks_change_role(uuid,text) from public,anon,authenticated;
grant execute on function public.sharks_change_role(uuid,text) to authenticated;
notify pgrst, 'reload schema';
commit;
