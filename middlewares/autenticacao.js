const { Usuario } = require("../modelos/associacoes");

// Executa em todas as requisições: descobre quem está conectado.
async function carregarUsuario(req, res, next) {
    res.locals.usuario = null;
    if (req.session.usuarioId) {
        const usuario = await Usuario.findByPk(req.session.usuarioId, {
            attributes: ['id', 'nome', 'email'],
        });
        if (usuario) {
            res.locals.usuario = usuario;
        } else {
            delete req.session.usuarioId;
        }
    }
    next();
}

// Protege as páginas do estoque.
function exigirLogin(req, res, next) {
    if (!res.locals.usuario) {
        req.session.mensagem = {
            tipo: 'aviso',
            texto: 'Faça login para acessar o estoque.',
        };
        return res.redirect('/login');
    }
    // Impede que o botão Voltar mostre o estoque depois de sair.
    res.set('Cache-Control', 'no-store');
    next();
}

// Quem já entrou não precisa ver o login nem o cadastro.
function somenteVisitante(req, res, next) {
    if (res.locals.usuario) return res.redirect('/produtos');
    next();
}

module.exports = { carregarUsuario, exigirLogin, somenteVisitante };
