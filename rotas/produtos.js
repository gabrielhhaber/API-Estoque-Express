const express = require('express');
const { Op, UniqueConstraintError } = require('sequelize');
const { sequelize, Produto } = require('../modelos/associacoes');
const { exigirLogin } = require('../middlewares/autenticacao');
const { precoParaCampo, simplificar } = require('../servicos/formatacao');
const {
    LIMITE_INTEIRO,
    texto,
    validarProduto,
    validarMovimentacao,
} = require('../servicos/validacao');

const rotas = express.Router();
// Tudo o que está abaixo desta linha exige login.
rotas.use(exigirLogin);

// Funções de apoio

function mostrarFormulario(res, { produto = null, valores = {}, erros = [] }) {
    res.status(erros.length ? 422 : 200).render('produtos/formulario', {
        titulo: produto ? 'Editar produto' : 'Cadastrar produto',
        acao: produto ? `/produtos/${produto.id}/editar` : '/produtos',
        produto,
        valores,
        erros,
    });
}
function mostrarMovimentacao(res, produto, valores = {}, erros = []) {
    res.status(erros.length ? 422 : 200).render('produtos/movimentar', {
        titulo: `Movimentar estoque de ${produto.nome}`,
        produto,
        valores,
        erros,
    });
}
function errosDeCodigoRepetido(erro) {
    if (!(erro instanceof UniqueConstraintError)) throw erro;
    const mensagem = 'Você já tem um produto com este código.';
    return [{ campo: 'codigo', mensagem }];
}

function voltarParaLista(req, res, mensagem) {
    req.session.mensagem = { tipo: 'sucesso', texto: mensagem };
    res.redirect('/produtos');
}

// Sempre que a rota tiver :id, busca o produto DO USUÁRIO CONECTADO.
// Assim ninguém acessa produtos de outra conta trocando o número no endereço.
rotas.param('id', async (req, res, next, id) => {
    const produto = /^\d+$/.test(id)
        ? await Produto.findOne({
            where: { id: Number(id), usuarioId: res.locals.usuario.id },
        })
        : null;

    if (!produto) {
        return res.status(404).render('erro', {
            titulo: 'Produto não encontrado',
            explicacao: 'Este produto não existe ou já foi excluído.',
        });
    }
    req.produto = produto;
    next();
});

rotas.get('/', async (req, res) => {
    const busca = texto(req.query.busca).slice(0, 100);
    const todos = await Produto.findAll({
        where: { usuarioId: res.locals.usuario.id },
    });

    const termo = simplificar(busca);
    const produtos = todos
        .filter((p) =>
            simplificar(`${p.codigo} ${p.nome} ${p.categoria}`).includes(termo)
        )
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

    res.render('produtos/lista', {
        titulo: busca ? `Resultados da busca por ${busca}` : 'Produtos',
        busca,
        produtos,
        totalCadastrado: todos.length,
    });
});

// Cadastro

rotas.get('/novo', (req, res) => {
    mostrarFormulario(res, {
        valores: { quantidade: '0', quantidadeMinima: '0' },
    });
});

rotas.post('/', async (req, res) => {
    const { valores, dados, erros } = validarProduto(req.body);
    if (erros.length) return mostrarFormulario(res, { valores, erros });

    try {
        await Produto.create({ ...dados, usuarioId: res.locals.usuario.id });
    } catch (erro) {
        return mostrarFormulario(res, {
            valores,
            erros: errosDeCodigoRepetido(erro),
        });
    }
    voltarParaLista(req, res, `Produto ${dados.nome} cadastrado.`);
});

// Edição

rotas.get('/:id/editar', (req, res) => {
    const p = req.produto;
    mostrarFormulario(res, {
        produto: p,
        valores: {
            codigo: p.codigo,
            nome: p.nome,
            categoria: p.categoria,
            quantidadeMinima: String(p.quantidadeMinima),
            preco: precoParaCampo(p.precoCentavos),
        },
    });
});

rotas.post('/:id/editar', async (req, res) => {
    // Na edição, a quantidade só muda pela movimentação de estoque.
    const { valores, dados, erros } = validarProduto({
        ...req.body,
        quantidade: String(req.produto.quantidade),
    });
    if (erros.length) {
        return mostrarFormulario(res, { produto: req.produto, valores, erros });
    }

    delete dados.quantidade;
    try {
        await req.produto.update(dados);
    } catch (erro) {
        return mostrarFormulario(res, {
            produto: req.produto,
            valores,
            erros: errosDeCodigoRepetido(erro),
        });
    }
    voltarParaLista(req, res, `Produto ${dados.nome} atualizado.`);
});

// Entrada e saída de estoque

rotas.get('/:id/movimentar', (req, res) => {
    mostrarMovimentacao(res, req.produto);
});

rotas.post('/:id/movimentar', async (req, res) => {
    const { valores, dados, erros } = validarMovimentacao(req.body);
    if (erros.length) {
        return mostrarMovimentacao(res, req.produto, valores, erros);
    }

    const saida = dados.tipo === 'saida';
    const variacao = saida ? -dados.quantidade : dados.quantidade;
    // A conta e a conferência do saldo acontecem em um único comando no banco.
    // Assim, duas abas abertas ao mesmo tempo não deixam o estoque negativo.
    // O literal é seguro: "variacao" é um número que já foi validado.
    const [alterados] = await Produto.update(
        { quantidade: sequelize.literal(`quantidade + (${variacao})`) },
        {
            where: {
                id: req.produto.id,
                quantidade: saida
                    ? { [Op.gte]: dados.quantidade }
                    : { [Op.lte]: LIMITE_INTEIRO - dados.quantidade },
            },
        }
    );
    await req.produto.reload();

    if (!alterados) {
        const mensagem = saida
            ? `Estoque insuficiente. Há ${req.produto.quantidade} em estoque.`
            : 'A entrada ultrapassa o limite de estoque do sistema.';
        return mostrarMovimentacao(res, req.produto, valores, [
            { campo: 'quantidade', mensagem },
        ]);
    }

    voltarParaLista(
        req,
        res,
        `${saida ? 'Saída' : 'Entrada'} registrada. ${req.produto.nome}: ` +
        `${req.produto.quantidade} em estoque.`
    );
});

// Exclusão, sempre com uma página de confirmação

rotas.get('/:id/excluir', (req, res) => {
    res.render('produtos/excluir', {
        titulo: `Excluir ${req.produto.nome}`,
        produto: req.produto,
    });
});

rotas.post('/:id/excluir', async (req, res) => {
    const { nome } = req.produto;
    await req.produto.destroy();
    voltarParaLista(req, res, `Produto ${nome} excluído.`);
});

module.exports = rotas;
