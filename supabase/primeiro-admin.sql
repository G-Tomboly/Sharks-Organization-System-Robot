-- Crie a conta em Authentication > Users > Add user (Auto Confirm User).
-- Troque o e-mail abaixo pelo seu e-mail real. Execute no SQL Editor.
do $$
declare admin_email text := 'SEU_EMAIL_AQUI'; uid uuid;
begin
  select id into uid from auth.users where lower(email)=lower(admin_email) and email_confirmed_at is not null and deleted_at is null;
  if uid is null then raise exception 'Conta confirmada não encontrada. Confira o e-mail.'; end if;
  insert into public.sharks_roles(user_id,role) values(uid,'admin') on conflict(user_id) do update set role='admin';
end $$;
