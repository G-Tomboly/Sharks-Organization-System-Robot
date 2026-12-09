-- OPCIONAL: execute no SQL Editor depois de banco-supabase.sql.
-- Testes de validação em dados temporários; não altera o painel.
begin;
do $$
declare b jsonb; i jsonb; reason text; d text := '2026-12-09'; w text := '2026-12-07';
begin
 b := jsonb_build_object('goal','Teste','week',w,'items','[]'::jsonb);
 if public.sharks_validate(b) is not null then raise exception 'Teste de painel válido falhou'; end if;
 i := jsonb_build_object('id','r1','section','Agenda do robô','title','Reserva','area','Programação','status','Reservado','date',d,'week',w,'owner','','block','','note','','start','14:00','end','15:00');
 b := jsonb_set(b,'{items}',jsonb_build_array(i,i||'{"id":"r2","start":"14:30","end":"15:30"}'::jsonb));
 reason := public.sharks_validate(b);
 if reason is null or reason not like 'Horário indisponível%' then raise exception 'Teste de conflito de reservas falhou: %',reason; end if;
 b := jsonb_set(b,'{items}',jsonb_build_array(i,i||'{"id":"r2","start":"15:00","end":"15:30"}'::jsonb));
 if public.sharks_validate(b) is not null then raise exception 'Teste de reservas adjacentes falhou'; end if;
 i := i||'{"id":"t1","section":"Tarefas","status":"Planejado","predecessors":"t2"}'::jsonb;
 b := jsonb_set(b,'{items}',jsonb_build_array(i,i||'{"id":"t2","predecessors":"t1"}'::jsonb));
 reason := public.sharks_validate(b);
 if reason is null or reason not like '%ciclo%' then raise exception 'Teste de ciclo falhou: %',reason; end if;
 if public.sharks_valid_date('2026-02-30') then raise exception 'Teste de data inválida falhou'; end if;
 raise notice 'Validações concluídas com sucesso.';
end $$;
-- Visitante não recebe permissão de edição e não tem acesso direto às tabelas.
set local role anon;
do $$
begin
 if (public.sharks_access()->>'can_read')::boolean then raise exception 'Visitante tem leitura indevida'; end if;
 if (public.sharks_access()->>'can_edit')::boolean then raise exception 'Visitante tem permissão indevida'; end if;
 if has_table_privilege('public.sharks_workspace','SELECT') or has_table_privilege('public.sharks_workspace','UPDATE') then raise exception 'Permissão direta indevida'; end if;
 if has_function_privilege('public.sharks_save(jsonb,integer)','EXECUTE') then raise exception 'Visitante pode chamar função de edição'; end if;
end $$;
rollback;
