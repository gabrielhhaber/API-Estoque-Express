const { DataTypes } = require('sequelize');
const sequelize = require('../banco');

function inteiroNaoNegativo() {
    return {
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: { min: 0 },
    };
}

const Produto = sequelize.define(
    'Produto',
    {
        codigo: { type: DataTypes.STRING(30), allowNull: false },
        nome: { type: DataTypes.STRING(100), allowNull: false },
        categoria: { type: DataTypes.STRING(50), allowNull: false },
        quantidade: inteiroNaoNegativo(),
        quantidadeMinima: inteiroNaoNegativo(),
        // Dinheiro é guardado em centavos (número inteiro) para evitar
        // erros de arredondamento. R$ 12,50 vira 1250.
        precoCentavos: inteiroNaoNegativo(),
        // Um produto arquivado sai da lista principal, mas não é apagado.
        arquivado: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
        },
        usuarioId: { type: DataTypes.INTEGER, allowNull: false },
        // null significa que o produto não está vinculado a uma empresa.
        empresaId: { type: DataTypes.INTEGER, allowNull: true },
    },
    {
        tableName: 'produtos',
        // O mesmo usuário não pode repetir um código.
        indexes: [{ unique: true, fields: ['usuarioId', 'codigo'] }],
    }
);

module.exports = Produto;
