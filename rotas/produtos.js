const express = require('express');
const { Op, UniqueConstraintError } = require('sequelize');
const { sequelize, Produto, Empresa } = require('../modelos/associacoes');
const { exigirLogin } = require('../middlewares/autenticacao');
const { precoParaCampo } = require('../servicos/formatacao');
const { SITUACOES, lerFiltros, aplicarFiltros } = require('../servicos/filtros');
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

// As empresas do usuário, em ordem alfabética, para as caixas de seleção.
async function buscarEmpresas(usuarioId) {
    const empresas = await Empresa.findAll({ where: { usuarioId } });
    return empresas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

async function mostrarFormulario(res, { produto = null, valores = {}, erros = [] }) {
    const empresas = await buscarEmpresas(res.locals.usuario.id);

    res.status(erros.length ? 422 : 200).render('produtos/formulario', {
        titulo: produto ? 'Editar produto' : 'Cadastrar produto',
        acao: produto ? `/produtos/${produto.id}/editar` : '/produtos',
        produto,
        empresas,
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
    const mensagem =
        'Você já tem um produto com este código. Confira também os arquivados.';
    return [{ campo: 'codigo', mensagem }];
}

function voltarParaLista(req, res, mensagem, endereco = '/produtos') {
    req.session.mensagem = { tipo: 'sucesso', texto: mensagem };
    res.redirect(endereco);
}

// Cada produto aparece em uma das duas listas.
function listaDoProduto(produto) {
    return produto.arquivado ? '/produtos/arquivados' : '/produtos';
}

// Busca os produtos do usuário, ativos ou arquivados, pelo valor de "arquivado".
function buscarProdutos(usuarioId, arquivado) {
    return Produto.findAll({
        where: { usuarioId, arquivado },
        // Traz junto a empresa de cada produto, em produto.empresa.
        include: { model: Empresa, as: 'empresa' },
    });
}

// Acrescenta um erro se a empresa escolhida não existir ou for de outra conta.
async function conferirEmpresa(empresaId, usuarioId, erros) {
    if (empresaId === null) return;

    const total = await Empresa.count({ where: { id: empresaId, usuarioId } });
    if (total === 0) {
        erros.push({ campo: 'empresaId', mensagem: 'Escolha uma empresa da lista.' });
    }
}

function ordenarPorNome(produtos) {
    return produtos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

// Quando a ação não combina com a situação do produto (por exemplo, editar
// um produto arquivado), avisa e volta para a lista onde ele está.
function recusarAcao(req, res, mensagem) {
    req.session.mensagem = { tipo: 'aviso', texto: mensagem };
    res.redirect(listaDoProduto(req.produto));
}

// Os dois middlewares abaixo são usados nas rotas que têm :id.
function exigirAtivo(req, res, next) {
    if (req.produto.arquivado) {
        return recusarAcao(
            req,
            res,
            `O produto ${req.produto.nome} está arquivado. Desarquive-o primeiro.`
        );
    }
    next();
}

function exigirArquivado(req, res, next) {
    if (!req.produto.arquivado) {
        return recusarAcao(
            req,
            res,
            `O produto ${req.produto.nome} não está arquivado.`
        );
    }
    next();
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

// Lista de produtos, com filtros pelo endereço. Exemplo:
// /produtos?nome=caneta&quantidade=>10
rotas.get('/', async (req, res) => {
    const todos = await buscarProdutos(res.locals.usuario.id, false);
    const empresas = await buscarEmpresas(res.locals.usuario.id);
    const { valores, criterios, descricoes, erros } = lerFiltros(
        req.query,
        empresas
    );

    // Se algum filtro estiver errado, não mostramos resultados enganosos.
    const produtos = erros.length
        ? []
        : ordenarPorNome(aplicarFiltros(todos, criterios));

    let titulo = 'Produtos';
    if (descricoes.length > 0 && erros.length === 0) {
        const quantos = produtos.length;
        titulo = `Produtos filtrados: ${quantos} ${quantos === 1 ? 'produto encontrado' : 'produtos encontrados'}`;
    }

    res.status(erros.length ? 422 : 200).render('produtos/lista', {
        titulo,
        valores,
        descricoes,
        erros,
        empresas,
        SITUACOES,
        produtos,
        totalAtivos: todos.length,
    });
});

// Lista de produtos arquivados
rotas.get('/arquivados', async (req, res) => {
    const produtos = await buscarProdutos(res.locals.usuario.id, true);

    res.render('produtos/arquivados', {
        titulo: 'Produtos arquivados',
        produtos: ordenarPorNome(produtos),
    });
});

// Cadastro

rotas.get('/novo', async (req, res) => {
    await mostrarFormulario(res, {
        valores: { quantidade: '0', quantidadeMinima: '0' },
    });
});

rotas.post('/', async (req, res) => {
    const { valores, dados, erros } = validarProduto(req.body);
    await conferirEmpresa(dados.empresaId, res.locals.usuario.id, erros);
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

rotas.get('/:id/editar', exigirAtivo, async (req, res) => {
    const p = req.produto;
    await mostrarFormulario(res, {
        produto: p,
        valores: {
            codigo: p.codigo,
            nome: p.nome,
            categoria: p.categoria,
            quantidadeMinima: String(p.quantidadeMinima),
            preco: precoParaCampo(p.precoCentavos),
            empresaId: String(p.empresaId ?? ''),
        },
    });
});

rotas.post('/:id/editar', exigirAtivo, async (req, res) => {
    // Na edição, a quantidade só muda pela movimentação de estoque.
    const { valores, dados, erros } = validarProduto({
        ...req.body,
        quantidade: String(req.produto.quantidade),
    });
    await conferirEmpresa(dados.empresaId, res.locals.usuario.id, erros);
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

rotas.get('/:id/movimentar', exigirAtivo, (req, res) => {
    mostrarMovimentacao(res, req.produto);
});

rotas.post('/:id/movimentar', exigirAtivo, async (req, res) => {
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
                // Não movimenta se o produto foi arquivado em outra aba.
                arquivado: false,
                quantidade: saida
                    ? { [Op.gte]: dados.quantidade }
                    : { [Op.lte]: LIMITE_INTEIRO - dados.quantidade },
            },
        }
    );
    await req.produto.reload();

    if (!alterados && req.produto.arquivado) {
        return recusarAcao(req, res, 'O produto foi arquivado. Nada foi alterado.');
    }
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

// Arquivar e desarquivar, também com uma página de confirmação

rotas.get('/:id/arquivar', exigirAtivo, (req, res) => {
    res.render('produtos/arquivar', {
        titulo: `Arquivar ${req.produto.nome}`,
        produto: req.produto,
    });
});

rotas.post('/:id/arquivar', exigirAtivo, async (req, res) => {
    // Arquivar só muda a marcação: os dados e o estoque continuam salvos.
    await req.produto.update({ arquivado: true });
    voltarParaLista(req, res, `Produto ${req.produto.nome} arquivado.`);
});

rotas.get('/:id/desarquivar', exigirArquivado, (req, res) => {
    res.render('produtos/desarquivar', {
        titulo: `Desarquivar ${req.produto.nome}`,
        produto: req.produto,
    });
});

rotas.post('/:id/desarquivar', exigirArquivado, async (req, res) => {
    await req.produto.update({ arquivado: false });
    voltarParaLista(
        req,
        res,
        `Produto ${req.produto.nome} desarquivado.`,
        '/produtos/arquivados'
    );
});

// Exclusão, sempre com uma página de confirmação

rotas.get('/:id/excluir', (req, res) => {
    res.render('produtos/excluir', {
        titulo: `Excluir ${req.produto.nome}`,
        produto: req.produto,
        // O link Cancelar volta para a lista onde o produto está.
        voltarPara: listaDoProduto(req.produto),
    });
});

rotas.post('/:id/excluir', async (req, res) => {
    const { nome } = req.produto;
    const lista = listaDoProduto(req.produto);
    await req.produto.destroy();
    voltarParaLista(req, res, `Produto ${nome} excluído.`, lista);
});

module.exports = rotas;
