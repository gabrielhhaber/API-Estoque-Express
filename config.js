const crypto = require('node:crypto');
const path = require('node:path');

// Carrega o arquivo .env, se ele existir (recurso nativo do Node.js).
try {
    process.loadEnvFile(path.join(__dirname, '.env'));
} catch (erro) {
    if (erro.code !== 'ENOENT') throw erro;
}

let segredoSessao = process.env.SESSION_SECRET;

if (!segredoSessao) {
    segredoSessao = crypto.randomBytes(32).toString('hex');
    console.warn(
        'Aviso: SESSION_SECRET não definido. Um segredo temporário foi criado ' +
        'e os logins serão perdidos quando o servidor reiniciar.'
    );
}

module.exports = {
    porta: Number(process.env.PORT) || 3000,
    arquivoBanco:
        process.env.ARQUIVO_BANCO || path.join(__dirname, 'estoque.sqlite'),
    segredoSessao,
};
