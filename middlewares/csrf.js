const crypto = require('node:crypto');

// Proteção contra CSRF: cada formulário leva um código secreto da sessão.
// Um site malicioso não consegue descobrir esse código.
function criarToken(req, res, next) {
    if (!req.session.tokenCsrf) {
        req.session.tokenCsrf = crypto.randomBytes(32).toString('hex');
    }
    res.locals.tokenCsrf = req.session.tokenCsrf;
    next();
}

function conferirToken(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

    const recebido = Buffer.from(String(req.body?._csrf ?? ''));
    const esperado = Buffer.from(req.session.tokenCsrf);
    const confere =
        recebido.length === esperado.length &&
        crypto.timingSafeEqual(recebido, esperado);

    if (!confere) {
        return res.status(403).render('erro', {
            titulo: 'Formulário expirado',
            explicacao:
                'Por segurança, o formulário não foi aceito. ' +
                'Volte à página inicial e tente novamente.',
        });
    }
    next();
}

module.exports = { criarToken, conferirToken };
