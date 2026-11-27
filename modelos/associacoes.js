const sequelize = require('../banco');
const Usuario = require('./usuario');
const Produto = require('./produto');

// Um usuário tem muitos produtos; cada produto pertence a um usuário.
Usuario.hasMany(Produto, { foreignKey: 'usuarioId', onDelete: 'CASCADE' });
Produto.belongsTo(Usuario, { foreignKey: 'usuarioId' });

module.exports = { sequelize, Usuario, Produto };
