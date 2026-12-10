# Biblioteca de documentação do SOS Robot

- Pastas e subpastas, documentos já existentes e arquivos independentes.
- Upload de arquivos privados com limite individual de 20 MiB. Extensões autorizadas: .pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.md,.png,.jpg,.jpeg,.webp,.zip,.stl,.step,.stp,.dxf,.json,.java,.py,.cpp,.h,.log.
- Os documentos do quadro permanecem na raiz até que sejam movidos. Mover não modifica os registros originais do quadro.
- O armazenamento não usa URLs públicas. O download exige sessão autorizada e a política de acesso do bucket. O envio reserva primeiro uma linha de metadados, grava no Storage e só então conclui a publicação após validar o tamanho. Uploads interrompidos podem ser concluídos ou cancelados pelo autor.
- Administradores podem arquivar e restaurar arquivos e pastas vazias, com justificativa. Arquivamento mantém os bytes armazenados. O histórico registra as operações.
- Para um ambiente novo, após o esquema principal, aplique a migração de banco `sharks_document_library_private_storage` (a migração está registrada no projeto Supabase de produção). Não use a chave de serviço no navegador.
