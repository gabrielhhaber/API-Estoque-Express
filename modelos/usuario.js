const { DataTypes } = require('sequelize');
const sequelize = require('../banco');

const Usuario = sequelize.define(
    'Usuario',
    {
        nome: { type: DataTypes.STRING(80), allowNull: false },
        email: { type: DataTypes.STRING(254), allowNull: false, unique: true },
        // Nunca guardamos a senha, somente o hash gerado pelo bcrypt.
        senhaHash: { type: DataTypes.STRING, allowNull: false },
    },
    { tableName: 'usuarios' }
);

module.exports = Usuario;
