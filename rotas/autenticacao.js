const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const { UniqueConstraintError } = require('sequelize');
const { Usuario } = require('../modelos/associacoes');
const { somenteVisitante } = require('../middlewares/autenticacao');
const {
    texto,
    senhaGrandeDemais,
    validarCadastro,
} = require('../servicos/validacao');

const CUSTO_BCRYPT = 12;
// Usado quando o e-mail não existe, para a resposta demorar o mesmo tempo.
const HASH_FALSO = bcrypt.hashSync('senha-que-ninguem-usa', CUSTO_BCRYPT);

function mostrarCadastro(res, valores = {}, erros = []) {
    res.status(erros.length ? 422 : 200).render('autenticacao/cadastro', {
        titulo: 'Criar conta',
        valores,
        erros,
    });
}

function mostrarLogin(res, valores = {}, erros = [], status = 200) {
    res.status(status).render('autenticacao/login', {
        titulo: 'Entrar',
        valores,
        erros,
    });
}

// Gera um novo identificador de sessão no login. Isso evita o ataque
// chamado "fixação de sessão".
function renovarSessao(req) {
    return new Promise((resolver, rejeitar) => {
        req.session.regenerate((erro) => (erro ? rejeitar(erro) : resolver()));
    });
}

function criarRotasDeAutenticacao() {
    const rotas = express.Router();

    // Depois de 10 erros em 15 minutos, é preciso esperar.
    const limiteDeLogin = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        skipSuccessfulRequests: true,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (req, res) => {
            const mensagem =
                'Muitas tentativas. Aguarde 15 minutos e tente novamente.';
            mostrarLogin(res, {}, [{ campo: 'email', mensagem }], 429);
        },
    });

    rotas.get('/cadastro', somenteVisitante, (req, res) => {
        mostrarCadastro(res);
    });

    rotas.post('/cadastro', somenteVisitante, async (req, res) => {
        const { valores, dados, erros } = validarCadastro(req.body);
        if (erros.length) return mostrarCadastro(res, valores, erros);

        try {
            await Usuario.create({
                nome: dados.nome,
                email: dados.email,
                senhaHash: await bcrypt.hash(dados.senha, CUSTO_BCRYPT),
            });
        } catch (erro) {
            if (!(erro instanceof UniqueConstraintError)) throw erro;
            return mostrarCadastro(res, valores, [
                { campo: 'email', mensagem: 'Já existe uma conta com este e-mail.' },
            ]);
        }

        // A atividade pede: primeiro cadastrar, depois fazer login.
        req.session.mensagem = {
            tipo: 'sucesso',
            texto: 'Conta criada. Agora faça login.',
        };
        res.redirect('/login');
    });

    rotas.get('/login', somenteVisitante, (req, res) => {
        // Depois de sair, a sessão antiga não existe mais;
        // por isso este aviso vem pelo endereço.
        if (req.query.saiu === '1') {
            res.locals.mensagem = { tipo: 'sucesso', texto: 'Você saiu do sistema.' };
        }
        mostrarLogin(res);
    });

    rotas.post('/login', somenteVisitante, limiteDeLogin, async (req, res) => {
        const email = texto(req.body?.email).toLowerCase();
        const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';

        const erros = [];
        if (!email) erros.push({ campo: 'email', mensagem: 'Informe o e-mail.' });
        if (!senha) erros.push({ campo: 'senha', mensagem: 'Informe a senha.' });
        if (erros.length) return mostrarLogin(res, { email }, erros, 422);

        const usuario = await Usuario.findOne({ where: { email } });
        const senhaCorreta = await bcrypt.compare(
            senha,
            usuario ? usuario.senhaHash : HASH_FALSO
        );

        if (!usuario || !senhaCorreta || senhaGrandeDemais(senha)) {
            // A mensagem não revela se o erro foi no e-mail ou na senha.
            const mensagem = 'E-mail ou senha incorretos.';
            return mostrarLogin(res, { email }, [{ campo: 'email', mensagem }], 401);
        }

        await renovarSessao(req);
        req.session.usuarioId = usuario.id;
        req.session.mensagem = {
            tipo: 'sucesso',
            texto: `Login realizado. Olá, ${usuario.nome}.`,
        };
        res.redirect('/produtos');
    });

    rotas.post('/sair', (req, res, next) => {
        req.session.destroy((erro) => {
            if (erro) return next(erro);
            res.clearCookie('estoque.sid');
            res.redirect('/login?saiu=1');
        });
    });

    return rotas;
}

module.exports = criarRotasDeAutenticacao;
