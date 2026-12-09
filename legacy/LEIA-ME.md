# Oficina Sharks #9199
Código-fonte da versão publicada em 8 de dezembro de 2026. Extraia a pasta inteira e abra-a no VS Code.

## Executar no computador
Use Node.js 22.13 ou superior com npm. Abra o terminal na pasta que contém package.json e execute:

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_outgoing_toxin.sql
npm start
```

Aplique o arquivo SQL uma vez por banco local novo. Abra no navegador o endereço indicado pelo terminal. O primeiro acesso cria os registros de exemplo. As alterações posteriores ficam no banco local do projeto.

## Conteúdo
- app/ contém as telas, componentes da oficina, histórico das temporadas e rotas de dados.
- public/ contém o escudo, o CAD exibido na visão geral e os demais recursos gráficos.
- db/ e drizzle/ contêm o esquema e as migrações do banco D1.
- worker/, scripts/ e os arquivos de configuração permitem compilar e executar a aplicação.
- README.md contém a documentação técnica do ambiente. Para hospedar uma cópia independente, configure um projeto próprio, seu banco D1 com o vínculo DB e as regras de acesso dos seus usuários.

O ZIP distribui o código e os recursos do site. As permissões de acesso e os registros privados da equipe permanecem na instalação publicada.
