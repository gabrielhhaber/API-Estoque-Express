const express = require('express');
const { UniqueConstraintError } = require('sequelize');
const { Empresa, Produto } = require('../modelos/associacoes');
const { exigirLogin } = require('../middlewares/autenticacao');
const { formatarCnpj } = require('../servicos/formatacao');
const { validarEmpresa } = require('../servicos/validacao');

const rotas = express.Router();
// Tudo o que está abaixo desta linha exige login.
rotas.use(exigirLogin);

// Funções de apoio

// Sem "empresa", o formulário é de cadastro. Com ela, é de edição.
function mostrarFormulario(res, { empresa = null, valores = {}, erros = [] }) {
    res.status(erros.length ? 422 : 200).render('empresas/formulario', {
        titulo: empresa ? 'Editar empresa' : 'Cadastrar empresa',
        acao: empresa ? `/empresas/${empresa.id}/editar` : '/empresas',
        valores,
        erros,
    });
}

function errosDeCnpjRepetido(erro) {
    if (!(erro instanceof UniqueConstraintError)) throw erro;
    const mensagem = 'Você já tem uma empresa com este CNPJ.';
    return [{ campo: 'cnpj', mensagem }];
}

function voltarParaLista(req, res, mensagem) {
    req.session.mensagem = { tipo: 'sucesso', texto: mensagem };
    res.redirect('/empresas');
}

// Sempre que a rota tiver :id, busca a empresa DO USUÁRIO CONECTADO.
rotas.param('id', async (req, res, next, id) => {
    const empresa = /^\d+$/.test(id)
        ? await Empresa.findOne({
            where: { id: Number(id), usuarioId: res.locals.usuario.id },
        })
        : null;

    if (!empresa) {
        return res.status(404).render('erro', {
            titulo: 'Empresa não encontrada',
            explicacao: 'Esta empresa não existe ou já foi excluída.',
        });
    }
    req.empresa = empresa;
    next();
});

// Lista

rotas.get('/', async (req, res) => {
    const empresas = await Empresa.findAll({
        where: { usuarioId: res.locals.usuario.id },
    });
    empresas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

    res.render('empresas/lista', { titulo: 'Empresas', empresas });
});

// Cadastro

rotas.get('/nova', (req, res) => {
    mostrarFormulario(res, {});
});

rotas.post('/', async (req, res) => {
    const { valores, dados, erros } = validarEmpresa(req.body);
    if (erros.length) return mostrarFormulario(res, { valores, erros });

    try {
        await Empresa.create({ ...dados, usuarioId: res.locals.usuario.id });
    } catch (erro) {
        return mostrarFormulario(res, {
            valores,
            erros: errosDeCnpjRepetido(erro),
        });
    }
    voltarParaLista(req, res, `Empresa ${dados.nome} cadastrada.`);
});

// Edição

rotas.get('/:id/editar', (req, res) => {
    const { nome, cnpj, site } = req.empresa;
    mostrarFormulario(res, {
        empresa: req.empresa,
        valores: { nome, cnpj: formatarCnpj(cnpj), site },
    });
});

rotas.post('/:id/editar', async (req, res) => {
    const { valores, dados, erros } = validarEmpresa(req.body);
    if (erros.length) {
        return mostrarFormulario(res, { empresa: req.empresa, valores, erros });
    }

    try {
        await req.empresa.update(dados);
    } catch (erro) {
        return mostrarFormulario(res, {
            empresa: req.empresa,
            valores,
            erros: errosDeCnpjRepetido(erro),
        });
    }
    voltarParaLista(req, res, `Empresa ${dados.nome} atualizada.`);
});

// Exclusão, sempre com uma página de confirmação

rotas.get('/:id/excluir', async (req, res) => {
    // Conta também os produtos arquivados.
    const totalProdutos = await Produto.count({
        where: { empresaId: req.empresa.id },
    });

    res.render('empresas/excluir', {
        titulo: `Excluir ${req.empresa.nome}`,
        empresa: req.empresa,
        totalProdutos,
    });
});

rotas.post('/:id/excluir', async (req, res) => {
    const { nome } = req.empresa;
    // Os produtos não são apagados: o banco coloca null no empresaId deles
    // (regra onDelete: 'SET NULL', definida nas associações).
    await req.empresa.destroy();
    voltarParaLista(req, res, `Empresa ${nome} excluída.`);
});

module.exports = rotas;
