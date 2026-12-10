# SOS — Sharks Organization System · RoboTeam #9199

Versão adaptada diretamente do ZIP original de 08/12/2026. O painel continua em React/TypeScript, com os componentes e o CSS originais. O backend D1/Workers e a autenticação específica do ambiente anterior foram substituídos por Supabase Auth e PostgreSQL. Não depende de MySQL, phpMyAdmin, Wrangler ou de servidor Node.js na hospedagem estática.

## 1. Preparar o Supabase
1. Acesse https://supabase.com/dashboard e crie um projeto (ou use o projeto que já tem).
2. No SQL Editor, abra uma nova consulta, copie todo `supabase/banco-supabase.sql` e execute. O script é idempotente quanto aos registros iniciais: não substitui um painel existente. Se já usou o SQL da versão Supabase anterior, execute o SQL atualizado novamente no mesmo banco após fazer backup. Os registros e as contas são preservados, e as novas regras são instaladas.
3. Em Authentication > Users > Add user, crie e confirme a sua conta (Auto Confirm User). Em seguida, abra `supabase/primeiro-admin.sql`, substitua `SEU_EMAIL_AQUI` pelo seu e-mail e execute no SQL Editor. Desabilite novos cadastros públicos nas configurações de Auth. Para cada integrante, crie e confirme uma conta no Supabase e autorize-a no painel Membros e acesso.
4. Copie a Project URL e a Publishable Key (ou a chave anon legada) no botão Connect ou nas configurações de API. Nunca use service_role, sb_secret ou a senha do banco no frontend.

## 2. Executar localmente
Instale Node.js 22.13 ou superior. Extraia o ZIP e abra **a pasta que contém package.json** no VS Code. O arquivo `.env.local` já está incluído e configurado para o projeto informado. Para usar outro projeto, copie `.env.example` para `.env.local` (no CMD: `copy .env.example .env.local`; no PowerShell: `Copy-Item .env.example .env.local`). Preencha:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_sua_chave
```

Execute no terminal:

```sh
npm install
npm run dev
```

Abra http://localhost:3000. No PowerShell, se scripts estiverem bloqueados, use `npm.cmd install` e `npm.cmd run dev`.
O comando `npm start` também inicia o ambiente de desenvolvimento (a produção é estática). O lockfile original está em `legacy/config/` apenas como referência; `npm install` gera o novo. Não copie o lockfile antigo para a raiz.

## 3. Publicar no InfinityFree
1. Configure `.env.local` ANTES de compilar. Os valores públicos entram no build. Nunca envie `.env.local` para o servidor.
2. Execute `npm run build` (ou `npm.cmd run build`). O Next.js gera a pasta `out/`.
3. Faça backup dos arquivos atualmente publicados. Envie **todo o conteúdo de `out/`**, incluindo `_next/`, imagens e `index.html`, diretamente para `htdocs/`. Remova os arquivos de entrada PHP/HTML obsoletos da versão anterior; não apague arquivos de validação do certificado SSL. Se usar FTP, envie recursivamente os diretórios. Se houver limites de tamanho por arquivo, confira o log de upload.
4. Opcional: copie `extras/infinityfree/api/temporada.php` para `htdocs/api/temporada.php` para oferecer uma segunda tentativa de consulta de EPA quando o navegador não conseguir consultar o Statbotics diretamente. Ele não usa MySQL nem credenciais. Sem esse arquivo, permanece disponível o histórico local se a API externa falhar.
5. Acesse https://sharks9199.site.je (ou o domínio configurado) e entre com sua conta. Use HTTPS. Em Auth > URL Configuration, configure a URL principal HTTPS do site.

Não faça upload de app/, node_modules/, supabase/, legacy/, .env.local ou package.json para o InfinityFree. Não é necessário executar Node no servidor. Outra opção é importar o projeto para Vercel, definir as duas variáveis NEXT_PUBLIC_ nas configurações do projeto e compilar; o site estático também funciona nessa plataforma, sem o proxy PHP opcional.

## 4. Segurança e funcionamento
- O SQL habilita RLS e impede acesso direto às tabelas pelo navegador. As funções RPC verificam autenticação, autorização e revisão do painel.
- O SOS é privado: somente contas confirmadas e autorizadas da equipe de robô podem ler e editar. A atualização desativa a consulta pública. Apenas administradores podem excluir registros ou alterar sua seção. As últimas 50 alterações podem ser consultadas em Membros e acesso; snapshots anteriores ficam na tabela sharks_audit para recuperação administrativa pelo SQL Editor.
- O registro compartilhado usa revisão e transação para evitar sobrescrever alterações simultâneas; a interface consulta a cada 30 segundos quando não está editando. As validações no banco abrangem datas, reservas, dependências e vínculos. O SQL impõe limite de 1000 itens/2 MB por painel.
- O ZIP original não continha o banco privado publicado. A instalação nova inclui os seis registros de exemplo originais. Se já tiver exportado `workspace.json`, consulte `supabase/migrar-dados.py` (faça backup antes de aplicar). As contas e permissões anteriores não são migradas automaticamente.

## Estrutura
- `app/office.tsx`: página original (antes `app/page.tsx`), com alterações de acesso e chamadas de dados.
- `app/page.tsx`, `app/supabase.ts`, `app/access.css`: login, autorização, administração e integração Supabase.
- `app/model.ts`: modelo atualizado, prontidão corrigida e GUT/FMEA. `app/planning.tsx`, `app/operations.tsx`, `app/globals.css`, `app/seasons.json`: preservados.
- `app/assistant.tsx`, `app/assistant-model.ts`, `app/robot-overview.tsx`, `app/sos.css`: assistente, painel diário, saúde do robô e estilos.
- `app/scouting.tsx`: histórico original com consulta Statbotics adaptada.
- `public/`: imagens originais.
- `supabase/`: instalação SQL, administrador, testes SQL e migração.
- `legacy/`: backend/configuração Cloudflare antigos, documentação e lockfile antigos, mantidos como referência (não participam do build). `components/`, `hooks/`, `lib/`, `examples/` preservam os componentes auxiliares originais que o painel não importa. Para reutilizá-los, instale as respectivas dependências e inclua-os na configuração TypeScript conforme necessário.

## Validação e limitações
A sintaxe dos arquivos TypeScript/TSX ativos foi verificada por transpileModule, e os 25 testes isolados da lógica (npm test) passaram. Não foi possível instalar dependências nem gerar `out/` no ambiente de preparação por falha DNS no registry npm; portanto, a compilação real, o typecheck completo, a integração com Supabase e o login/hospedagem precisam ser testados. A URL e a chave publishable fornecidas já estão configuradas em `.env.local`; a conexão real ainda não foi validada. Os componentes e o CSS foram preservados, mas não houve comparação visual em navegador. Não use em produção antes de validar login, gravação, conflito de edição e rejeição de usuário sem autorização. `supabase/testar-supabase.sql` oferece verificações SQL adicionais.


## SOS 2.0 — novidades e assistente
O botão **Assistente SOS** aparece após o login. O modo local não usa API, não tem custo de IA e funciona com os dados carregados pelo painel. Ele reconhece comandos em português (não é um LLM). Use os exemplos do próprio chat. Exemplos:

- `Quais tarefas estão atrasadas?`
- `Saúde do robô`
- `Tarefas de Programação`
- `Criar tarefa: Calibrar PID; área: Programação; responsável: Guilherme; prazo: amanhã`
- `Reservar robô: Testar autônomo; área: Programação; data: amanhã; início: 14:00; fim: 15:00`
- `Concluir tarefa: Calibrar PID`
- `Registrar teste: Trajetória; área: Programação; subsistema: Swerve; resultado: Aprovado; ambiente: Robô real`
- `Registrar falha: Swerve desalinhado; área: Mecânica; subsistema: Swerve`
- `Solicitar compra: Correia; área: Mecânica; custo: 50`
- `Meta da semana: Validar autônomo`

A criação/edição passa pela prévia e confirmação, usa as mesmas RPCs e validações do painel e registra auditoria. O chatbot não tem ação de exclusão, acesso administrativo ou acesso a serviços externos no modo local. Se houver outra alteração simultânea, envie o pedido novamente. O formulário comum mantém o rascunho em memória e mostra o registro atual para revisão em caso de conflito; não há recuperação de rascunho após recarregar a página.

### IA generativa opcional (Gemini)
Não é necessária para usar o SOS. Se o responsável adulto pela equipe decidir habilitar a interpretação de frases livres, verifique a elegibilidade dos usuários, as condições do Gemini e as regras de privacidade da escola. O nível gratuito tem limites variáveis e pode utilizar os dados enviados para melhorar os serviços; não envie dados pessoais, credenciais, informações privadas ou confidenciais. Por padrão, a opção fica desligada em cada sessão. Somente o texto digitado é enviado ao provedor, não o banco ou o histórico completo.

1. Crie a chave em https://aistudio.google.com/apikey, caso elegível.
2. Instale a CLI do Supabase ou use `npx supabase` com Node configurado. Na pasta do projeto, execute:
   ```sh
   npx supabase login
   npx supabase link --project-ref SEU_PROJECT_REF
   npx supabase secrets set GEMINI_API_KEY=SUA_CHAVE
   npx supabase secrets set GEMINI_MODEL=gemini-3.1-flash-lite
   npx supabase functions deploy sos-assistant
   ```
   O código da Edge Function está em `supabase/functions/sos-assistant/index.ts`. Se o modelo mudar ou não estiver disponível na sua conta, escolha um modelo textual compatível com JSON que esteja disponível no nível gratuito. Não coloque a chave no frontend, `.env.local` público ou no GitHub. A função valida autorização pelo Supabase e não modifica o banco. Ela apenas traduz pedidos em comandos que o modo local valida. Caso falhe ou atinja a cota, o chat usa o modo local.
3. No painel, abra Assistente SOS e marque IA externa opcional. Revise o comando interpretado e confirme as alterações.

### Métodos de engenharia
- Saúde do robô: uma reprovação na mesma versão, na mesma data ou posterior ao último teste real aprovado, impede a validação. A regra é conservadora quando os testes possuem apenas data (sem hora).
- GUT e FMEA: notas de 1 a 5, opcionais, registradas em Falhas; GUT = gravidade × urgência × tendência, FMEA = gravidade × ocorrência × dificuldade de detecção. A lista de falhas abertas é ordenada por GUT.
- Meu dia: filtro de responsável, tarefas vencidas/ativas, impedimentos e estoque mínimo.
- Inventário: quantidade, mínimo, localização, situação e responsável. Documentação: link, versão, etapa e responsável.
- Auditoria: as últimas alterações posteriores à migração aparecem no painel administrativo. Não há restauração automática pela interface.

### O que ainda não foi implementado
O armazenamento continua em JSON único, com o limite existente de 1000 registros/2 MB, evitando uma migração destrutiva de dados. Permissões por área, integração automática GitHub/Onshape/TBA, notificações push, PWA offline, RACI/CPM completos e QR codes não fazem parte desta entrega. Auditoria registra snapshots completos e deve ser monitorada quanto ao espaço consumido. Antes de uso real, valide o SQL, a compilação e os fluxos em duas contas diferentes.
# Sharks-Organization-System-SOS-
# Sharks-Organization-System-SOS-
# Sharks-Organization-System-SOS-
# Sharks-Organization-System-


## Assistente Gemini (SOS RobotTeam)

O chat tem um modo local e um modo de IA com Gemini 3.1 Flash-Lite. A rota de servidor `/api/assistant/` valida o acesso do integrante no Supabase e limita a 20 pedidos/dia por pessoa e 100 por equipe. Não transmite o painel automaticamente; comandos de consulta são processados no navegador e alterações exigem confirmação. O histórico externo se limita às últimas seis mensagens da conversa com IA.

1. Crie uma chave no [Google AI Studio](https://aistudio.google.com/apikey), em um projeto elegível ao plano gratuito (não é necessário ativar cobrança para projetos elegíveis).
2. No projeto RobotTeam da Vercel, Settings → Environment Variables, adicione `GEMINI_API_KEY` como segredo de Production. **Nunca use `NEXT_PUBLIC_` nem envie a chave ao GitHub.**
3. Faça Redeploy do último deployment. Abra o Assistente SOS e ative o modo IA após ler o aviso de privacidade.

Alternativa: se o AI Gateway da Vercel estiver habilitado e o responsável aceitar as condições de cobrança/créditos, configure `SOS_ENABLE_AI_GATEWAY=true` em Production para usar OIDC, ou um `AI_GATEWAY_API_KEY` de servidor. A chave direta do Gemini tem prioridade. O Gateway não é ativado automaticamente. A API gratuita do Google pode usar os prompts para melhoria de produtos; não envie informações pessoais/confidenciais. A API pode impor cotas menores ou exigir verificação de conta. Erros do provedor não causam reenvio pago automático.
