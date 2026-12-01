const path = require('node:path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const criarArmazenamento = require('connect-session-sequelize');

const config = require('./config');
const { sequelize } = require('./modelos/associacoes');
const { carregarUsuario } = require('./middlewares/autenticacao');
const { criarToken, conferirToken } = require('./middlewares/csrf');
const mensagens = require('./middlewares/mensagens');
const criarRotasDeAutenticacao = require('./rotas/autenticacao');
const rotasDeProdutos = require('./rotas/produtos');
const rotasDeEmpresas = require('./rotas/empresas');
const formatacao = require('./servicos/formatacao');

// As sessões ficam no SQLite: o login resiste a um reinício do servidor.
const ArmazenamentoSequelize = criarArmazenamento(session.Store);

function criarApp() {
    const app = express();
    const armazenamento = new ArmazenamentoSequelize({
        db: sequelize,
        tableName: 'sessoes',
    });

    app.set('view engine', 'ejs');
    app.set('views', path.join(__dirname, 'views'));
    // Funções que todos os templates podem usar.
    app.locals.formatarPreco = formatacao.formatarPreco;
    app.locals.situacaoDoEstoque = formatacao.situacaoDoEstoque;
    app.locals.formatarCnpj = formatacao.formatarCnpj;
    app.locals.nomeDaEmpresa = formatacao.nomeDaEmpresa;

    // A ordem dos app.use abaixo é importante.

    // 1. Cabeçalhos de segurança.
    app.use(
        helmet({
            // O projeto roda em HTTP no servidor local, sem HTTPS.
            strictTransportSecurity: false,
            contentSecurityPolicy: {
                directives: { upgradeInsecureRequests: null },
            },
        })
    );
    // 2. Arquivos públicos (CSS).
    app.use(express.static(path.join(__dirname, 'public')));
    // 3. Leitura dos dados enviados pelos formulários.
    app.use(express.urlencoded({ extended: false, limit: '20kb' }));
    // 4. Sessão.
    app.use(
        session({
            name: 'estoque.sid',
            secret: config.segredoSessao,
            store: armazenamento,
            resave: false,
            saveUninitialized: false,
            rolling: true,
            cookie: {
                httpOnly: true,
                sameSite: 'lax',
                secure: false, // Mude para true quando publicar com HTTPS.
                maxAge: 8 * 60 * 60 * 1000, // expira após 8 horas sem uso
            },
        })
    );
    // 5. Dados que as páginas usam.
    app.use((req, res, next) => {
        res.locals.caminho = req.path;
        next();
    });
    app.use(criarToken);
    app.use(mensagens);
    app.use(carregarUsuario);
    // 6. Proteção dos formulários.
    app.use(conferirToken);

    // 7. Rotas.
    app.get('/', (req, res) => {
        res.redirect(res.locals.usuario ? '/produtos' : '/login');
    });
    app.use(criarRotasDeAutenticacao());
    app.use('/produtos', rotasDeProdutos);
    app.use('/empresas', rotasDeEmpresas);

    // 8. Nenhuma rota respondeu: página não encontrada.
    app.use((req, res) => {
        res.status(404).render('erro', {
            titulo: 'Página não encontrada',
            explicacao: 'O endereço informado não existe.',
        });
    });

    // 9. Erros. O Express 5 envia para cá também os erros de funções async.
    app.use((erro, req, res, next) => {
        console.error(erro);
        if (res.headersSent) return next(erro);
        const status = erro.status >= 400 && erro.status < 500 ? erro.status : 500;
        // O erro pode ter acontecido antes de estes valores existirem.
        res.locals.usuario ??= null;
        res.locals.mensagem ??= null;
        res.locals.tokenCsrf ??= '';
        res.locals.caminho ??= req.path;
        res.status(status).render('erro', {
            titulo: 'Algo deu errado',
            explicacao: 'Não foi possível concluir a operação. Tente novamente.',
        });
    });

    return { app, armazenamento };
}

module.exports = criarApp;
