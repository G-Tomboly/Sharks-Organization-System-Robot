# SOS — atualização de dezembro

## Instalação em um projeto existente

1. Faça backup dos arquivos e do banco. Copie os arquivos atualizados por cima do checkout existente, preservando `.git` e `.env.local`.
2. No SQL Editor do mesmo projeto Supabase, execute **supabase/atualizar-sos.sql** uma vez. Para uma instalação nova, use `supabase/banco-supabase.sql` em vez disso. A migração preserva os registros antigos no JSON do banco e mantém uma cópia anterior na auditoria; habilidades e partidas/checklists antigos ficam arquivados, sem aparecer no painel. Áreas antigas que não pertencem às três áreas novas ficam sem área, com o valor original em `legacyArea`. Pessoas antigas sem tipo ficam classificadas como membro.
3. Rode `npm install` e `npm run dev`. Para publicar, faça commit/push do checkout existente. A função opcional de IA externa precisa ser republicada se estiver em uso.
4. Acesse Compras, Catálogo e inventário ou Testes. Clique em Selecionar arquivo, escolha a aba da planilha, confira o mapeamento e gere uma prévia. Confirme somente os registros que deseja importar. Atualizações de registros existentes são opcionais; por padrão, duplicidades são ignoradas.

## Importação

- Arquivos XLSX e CSV/TSV. XLS legado deve ser salvo como XLSX. O reconhecimento usa regras locais de cabeçalhos e sinônimos, sem serviço de IA ou envio da planilha a terceiros. Fórmulas só são lidas se houver resultado salvo no arquivo. O calendário Excel 1904 exige conversão para 1900 ou CSV.
- Inventário: código, nome, fabricante, categoria, fornecedor, estoque, estoque mínimo, localização e link. Se a quantidade não existir, a prévia indica zero para cadastro de catálogo; confirme somente se adequado.
- Compras: produto, código, quantidade, custo total ou unitário, fornecedor, status, data e observação.
- Testes: nome, resultado, ambiente, data, versão, subsistema, responsável e evidência. O nome do subsistema deve corresponder a um registro existente para ser vinculado. A versão não é presumida para testes concluídos vinculados.
- O painel original limita os registros ativos a 1000 e o JSON a 2 MB. Importe em lotes compatíveis. Arquivos não são salvos no banco: apenas registros confirmados.

## Verificação

`npm run typecheck` e `npm test` passaram. A compilação do Next.js e geração estática passaram, mas a etapa final do build não foi confirmada (timeout). A migração SQL não foi executada em um banco real e a interface não foi validada com autenticação real nesta entrega.
