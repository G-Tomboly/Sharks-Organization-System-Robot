CREATE OR REPLACE FUNCTION public.sharks_validate(b jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare i jsonb; k text; opts jsonb := '{"Tarefas":["Planejado","Pronto","Em execução","Em validação","Concluído"],"Agenda do robô":["Reservado"],"Testes":["Planejado","Aprovado","Reprovado"],"Pessoas":["Ativo","Inativo"],"Compras":["Solicitado","Em compra","Recebido"],"Competição":["Pendente","Verificado"],"Subsistemas":["Ativo"],"Falhas":["Aberta","Em correção","Aguardando teste","Resolvida"],"Inventário":["Disponível","Em uso","Manutenção","Indisponível"],"Documentação":["Rascunho","Em revisão","Publicado"]}';
  lookup jsonb := '{}'::jsonb; pred text;
begin
  if b is null or jsonb_typeof(b) is distinct from 'object' or jsonb_typeof(b->'goal') is distinct from 'string' or trim(b->>'goal')='' or not public.sharks_valid_date(b->>'week') or jsonb_typeof(b->'items') is distinct from 'array' then return 'Confira a meta e a semana de referência.'; end if;
  if octet_length(b::text)>2000000 or jsonb_array_length(b->'items')>1000 then return 'Limite de 1000 registros ou 2 MB por painel.'; end if;
  for i in select value from jsonb_array_elements(b->'items') loop
    if jsonb_typeof(i) is distinct from 'object' or not coalesce(opts->(i->>'section') ? (i->>'status'),false) or not coalesce(i->>'area' in ('Programação','CAD','Mecânica',''),false) then return 'Confira a seção, a área e a etapa do registro.'; end if;
    if (i->>'section' in ('Subsistemas','Competição') or (i->>'section'='Pessoas' and i->>'personKind'='Técnico')) and i->>'area'<>'' then return 'Esta seção não possui área.'; end if;
    if i->>'section'='Competição' and (coalesce(i->>'matchKind','')<>'Torneio' or coalesce(i->>'owner','')<>'') then return 'Cadastre um torneio sem responsável.'; end if;
    if i->>'section'='Pessoas' and coalesce(i->>'personKind','Membro') not in ('Membro','Técnico') then return 'Tipo de pessoa inválido.'; end if;
    foreach k in array array['id','title','owner','block','start','end','note'] loop
      if jsonb_typeof(i->k) is distinct from 'string' then return 'Título ou identificador inválido.'; end if;
    end loop;
    if i->>'id'='' or trim(i->>'title')='' or lookup ? (i->>'id') then return 'Título ou identificador inválido.'; end if;
    lookup:=lookup || jsonb_build_object(i->>'id',i->>'section');
    if not public.sharks_valid_date(i->>'date') or not public.sharks_valid_date(i->>'week') then return 'Informe uma data válida.'; end if;
    foreach k in array array['begin','why','place','method','cost','unit','version','environment','evidence','predecessors','person','cause','fix','matchKind','matchTime','gravity','urgency','trend','occurrence','detection','quantity','minimum','location','personKind','code','category','manufacturer','supplier','legacyArea','priority','quadrant','until','staffKind','tournament','parentTaskId','ownerIds'] loop
      if i ? k and jsonb_typeof(i->k) is distinct from 'string' then return 'Campo de planejamento inválido.'; end if;
    end loop;
    foreach k in array array['gravity','urgency','trend','occurrence','detection'] loop
      if coalesce(i->>k,'')<>'' and i->>k !~ '^[1-5]$' then return 'Avaliações GUT e FMEA devem estar entre 1 e 5.'; end if;
    end loop;
    if i->>'section'='Inventário' and (coalesce(i->>'quantity','') !~ '^\d{1,8}$' or (coalesce(i->>'minimum','')<>'' and i->>'minimum' !~ '^\d{1,8}$')) then return 'Informe quantidades inteiras não negativas.'; end if;
    if coalesce(i->>'begin','')<>'' and (not public.sharks_valid_date(i->>'begin') or i->>'begin'>i->>'date') then return 'O início planejado precisa ocorrer até o prazo.'; end if;
    if i->>'section'='Competição' and coalesce(i->>'until','')<>'' and (not public.sharks_valid_date(i->>'until') or i->>'until'<i->>'date') then return 'A data de término do torneio não pode ser anterior ao início.'; end if;
    if coalesce(i->>'cost','')<>'' and i->>'cost' !~ '^\d+(\.\d{1,2})?$' then return 'Informe um custo em reais com até duas casas decimais.'; end if;
    if coalesce(i->>'evidence','')<>'' and i->>'evidence' !~* '^https?://' then return 'Informe um link de evidência HTTP ou HTTPS.'; end if;
    if i->>'section'='Agenda do robô' and (i->>'start' !~ '^([01]\d|2[0-3]):[0-5]\d$' or i->>'end' !~ '^([01]\d|2[0-3]):[0-5]\d$' or i->>'start'>=i->>'end') then return 'Horário indisponível. Confira o início e o fim.'; end if;
  end loop;
  for i in select value from jsonb_array_elements(b->'items') loop
    if coalesce(i->>'unit','')<>'' and (lookup->>(i->>'unit')) is distinct from 'Subsistemas' then return 'Revise o vínculo com o subsistema.'; end if;
    if coalesce(i->>'person','')<>'' and (lookup->>(i->>'person')) is distinct from 'Pessoas' then return 'Revise o vínculo com o integrante.'; end if;
    foreach pred in array string_to_array(coalesce(i->>'predecessors',''),'|') loop
      if pred<>'' and (lookup->>pred) is distinct from 'Tarefas' then return 'Revise as tarefas predecessoras.'; end if;
    end loop;
  end loop;
  if exists(with reservations as (select x->>'date' as d,x->>'start' as s,x->>'end' as e from jsonb_array_elements(b->'items') x where x->>'section'='Agenda do robô'), ordered as (select *,max(e) over(partition by d order by s,e rows between unbounded preceding and 1 preceding) as previous_end from reservations) select 1 from ordered where previous_end>s) then return 'Horário indisponível. Confira as outras reservas.'; end if;
  if exists(with recursive edges as (select x->>'id' as src,p as dst from jsonb_array_elements(b->'items') x cross join lateral unnest(string_to_array(coalesce(x->>'predecessors',''),'|')) p where x->>'section'='Tarefas' and p<>''), reach(src,dst) as (select src,dst from edges union select r.src,e.dst from reach r join edges e on e.src=r.dst) select 1 from reach where src=dst) then return 'As dependências formam um ciclo. Revise as predecessoras.'; end if;
  if exists(select 1 from jsonb_array_elements(b->'items') x where x->>'section'='Tarefas' and coalesce(x->>'parentTaskId','')<>'' and not exists(select 1 from jsonb_array_elements(b->'items') p where p->>'id'=x->>'parentTaskId' and p->>'section'='Tarefas' and p->>'id'<>x->>'id' and coalesce(p->>'parentTaskId','')='')) then return 'Escolha uma tarefa principal válida. Apenas um nível de subtarefas é permitido.';end if;
  if exists(select 1 from jsonb_array_elements(b->'items') x join lateral jsonb_array_elements(b->'items') p on p->>'id'=x->>'parentTaskId' where x->>'section'='Tarefas' and p->>'status'='Concluído' and x->>'status'<>'Concluído') then return 'Reabra a tarefa principal antes de adicionar ou reabrir subtarefas.';end if;
  if exists(select 1 from jsonb_array_elements(b->'items') x where x->>'section'='Tarefas' and (select count(*) from unnest(string_to_array(coalesce(x->>'ownerIds',''),'|')) r(id) where id<>'')>30) then return 'Limite de 30 responsáveis por tarefa.';end if;
  if exists(select 1 from jsonb_array_elements(b->'items') x cross join lateral unnest(string_to_array(coalesce(x->>'ownerIds',''),'|')) r(id) where x->>'section'='Tarefas' and r.id<>'' and (lookup->>r.id) is distinct from 'Pessoas') then return 'Revise os responsáveis da tarefa.';end if;
  if exists(select 1 from jsonb_array_elements(b->'items') x where x->>'section'='Tarefas' and exists(select r.id from unnest(string_to_array(coalesce(x->>'ownerIds',''),'|')) r(id) where r.id<>'' group by r.id having count(*)>1)) then return 'Responsável duplicado na tarefa.';end if;
  if exists(with recursive edges as (select x->>'id' src,p dst from jsonb_array_elements(b->'items') x cross join lateral unnest(string_to_array(coalesce(x->>'predecessors',''),'|')) p where x->>'section'='Tarefas' and p<>'' union select x->>'parentTaskId',x->>'id' from jsonb_array_elements(b->'items') x where x->>'section'='Tarefas' and coalesce(x->>'parentTaskId','')<>''), reach(src,dst) as (select src,dst from edges union select r.src,e.dst from reach r join edges e on r.dst=e.src) select 1 from reach where src=dst) then return 'Dependências e subtarefas formam um ciclo. Revise os vínculos.';end if;
  return null;
end; $function$
;
notify pgrst,'reload schema';
