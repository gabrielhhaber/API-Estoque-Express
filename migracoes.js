// O sequelize.sync() cria as tabelas que ainda não existem, mas não altera
// as que já existem. Aqui acrescentamos as colunas que surgiram depois,
// sem apagar nenhum dado de um banco antigo.
const { DataTypes } = require('sequelize');

async function adicionarColunaSeFaltar(consultas, tabela, coluna, definicao) {
    // describeTable devolve um objeto com as colunas atuais da tabela.
    const colunasAtuais = await consultas.describeTable(tabela);
    if (!colunasAtuais[coluna]) {
        await consultas.addColumn(tabela, coluna, definicao);
    }
}

// Pode ser executada em toda inicialização: se a coluna já existe, nada muda.
async function migrarBanco(sequelize) {
    const consultas = sequelize.getQueryInterface();

    // Produtos que já existiam começam como não arquivados.
    await adicionarColunaSeFaltar(consultas, 'produtos', 'arquivado', {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
    });
}

module.exports = migrarBanco;
