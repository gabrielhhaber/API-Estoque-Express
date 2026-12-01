const sequelize = require('../banco');
const Usuario = require('./usuario');
const Produto = require('./produto');
const Empresa = require('./empresa');

// Um usuário tem muitos produtos; cada produto pertence a um usuário.
Usuario.hasMany(Produto, { foreignKey: 'usuarioId', onDelete: 'CASCADE' });
Produto.belongsTo(Usuario, { foreignKey: 'usuarioId' });

// Um usuário tem muitas empresas; cada empresa pertence a um usuário.
Usuario.hasMany(Empresa, { foreignKey: 'usuarioId', onDelete: 'CASCADE' });
Empresa.belongsTo(Usuario, { foreignKey: 'usuarioId' });

// Uma empresa pode ter muitos produtos. O vínculo é opcional: se a empresa
// for excluída, o produto continua salvo, com empresaId igual a null.
Empresa.hasMany(Produto, { foreignKey: 'empresaId', onDelete: 'SET NULL' });
// "as" define o nome da propriedade: produto.empresa.
Produto.belongsTo(Empresa, {
    as: 'empresa',
    foreignKey: 'empresaId',
    onDelete: 'SET NULL',
});

module.exports = { sequelize, Usuario, Produto, Empresa };
