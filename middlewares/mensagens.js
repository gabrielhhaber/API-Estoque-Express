// Mensagem que aparece uma única vez, na página seguinte a um
// redirecionamento. Exemplo: "Produto cadastrado."
function mensagens(req, res, next) {
    res.locals.mensagem = null;
    if (req.method === 'GET' && req.session.mensagem) {
        res.locals.mensagem = req.session.mensagem;
        delete req.session.mensagem;
    }
    next();
}

module.exports = mensagens;
