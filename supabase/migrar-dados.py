"""Uso offline: python migrar-dados.py CAMINHO/workspace.json. Gera migracao.sql para SQL Editor. Não publique esses dados."""
import json, sys
from pathlib import Path
if len(sys.argv)!=2: raise SystemExit('Uso: python migrar-dados.py caminho/workspace.json')
row=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8-sig'))
board=row.get('body',row.get('data',row))
if isinstance(board,str): board=json.loads(board)
if not isinstance(board,dict) or not isinstance(board.get('items'),list) or not isinstance(board.get('goal'),str) or not isinstance(board.get('week'),str): raise SystemExit('Formato inválido.')
hexdata=json.dumps(board,ensure_ascii=False,separators=(',',':')).encode().hex()
sql=f"""-- ATENÇÃO: substitui os dados existentes. Faça backup primeiro.
begin;
do $$
declare b jsonb := convert_from(decode('{hexdata}','hex'),'UTF8')::jsonb; visible jsonb; problem text;
begin
 visible := jsonb_set(b,'{{items}}',coalesce((select jsonb_agg(x order by n) from jsonb_array_elements(b->'items') with ordinality t(x,n) where not public.sharks_archived(x)),'[]'::jsonb));
 problem := public.sharks_validate(visible);
 if problem is not null then raise exception '%', problem; end if;
 update public.sharks_workspace set body=b,revision=revision+1 where id=1;
end $$;
commit;
"""
Path('migracao.sql').write_text(sql,encoding='utf-8'); print('migracao.sql criado. Faça backup antes de importar.')
