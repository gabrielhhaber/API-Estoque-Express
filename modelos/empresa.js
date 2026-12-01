const { DataTypes } = require('sequelize');
const sequelize = require('../banco');

const Empresa = sequelize.define(
    'Empresa',
    {
        nome: { type: DataTypes.STRING(100), allowNull: false },
        // Guardado sem pontuação, com 14 caracteres.
        cnpj: { type: DataTypes.STRING(14), allowNull: false },
        site: { type: DataTypes.STRING(200), allowNull: false },
        usuarioId: { type: DataTypes.INTEGER, allowNull: false },
    },
    {
        tableName: 'empresas',
        // O mesmo usuário não pode repetir um CNPJ.
        indexes: [{ unique: true, fields: ['usuarioId', 'cnpj'] }],
    }
);

module.exports = Empresa;
