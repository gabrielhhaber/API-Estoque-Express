# Controle de Estoque Artemis Stock Management

Sistema de controle de estoque feito com Node.js, Express, EJS, SQLite e Sequelize, pensado para ser usado com leitores de tela, como o NVDA.

## Funcionalidades

- Cadastro, login e logout.
- Cadastro, edição, exclusão, arquivamento e desarquivamento de produtos.
- Entradas e saídas de estoque.
- Filtros de produtos por coluna.
- Cadastro de empresas, com vínculo opcional aos produtos.

## Como executar

É necessário ter o Node.js 22 ou mais novo. Instale os pacotes:

```powershell
npm ci
```

Copie `.env.example` para um arquivo chamado `.env` e preencha `SESSION_SECRET`. Para gerar um valor:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Inicie o servidor:

```powershell
npm start
```

Acesse http://localhost:3000. Para encerrar, pressione Ctrl+C no terminal.

## Filtros por número

Nos campos de quantidade, estoque mínimo e preço, digite um número para buscar o valor exato, ou comece com `>`, `<`, `>=` ou `<=`. Exemplos: `10`, `>10`, `<20`, `>=12,50`.

## Desenvolvimento

Desenvolvido por Gabriel Haberkamp.
