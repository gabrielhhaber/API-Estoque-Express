// Arquivo de entrada do sistema. Para iniciar: npm start
const config = require('./config');
const { sequelize } = require('./modelos/associacoes');
const criarApp = require('./app');
const migrarBanco = require('./migracoes');

async function iniciar() {
  const { app, armazenamento } = criarApp();

  await sequelize.authenticate();
  // Cria as tabelas que ainda não existem. Não altera tabelas já criadas.
  await sequelize.sync();
  // Acrescenta colunas novas às tabelas antigas.
  await migrarBanco(sequelize);
  await armazenamento.sync();

  // 127.0.0.1: somente este computador consegue acessar.
  app.listen(config.porta, '127.0.0.1', (erro) => {
    if (erro) {
      console.error(`Não foi possível iniciar o servidor: ${erro.message}`);
      process.exit(1);
    }
    console.log(`Servidor pronto em http://localhost:${config.porta}`);
    console.log('Para encerrar, pressione Ctrl+C.');
  });
}

iniciar().catch((erro) => {
  console.error('Falha ao iniciar:', erro);
  process.exit(1);
});
