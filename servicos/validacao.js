// Cada função de validação recebe o que veio do formulário e devolve:
//   valores: o texto digitado, para preencher o formulário de novo;
//   dados: os valores já convertidos, prontos para o banco;
//   erros: lista de { campo, mensagem }.

const LIMITE_INTEIRO = 1_000_000_000;

function texto(valor) {
    // Um formulário adulterado pode enviar listas em vez de texto.
    return typeof valor === 'string' ? valor.trim() : '';
}

function lerInteiro(valor) {
    if (!/^\d+$/.test(valor)) return null;
    const numero = Number(valor);
    return numero <= LIMITE_INTEIRO ? numero : null;
}

// Aceita "12", "12,5", "12,50" e "1.234,56". Devolve centavos ou null.
function lerPreco(valor) {
    const formato = /^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/;
    if (!formato.test(valor)) return null;
    const numero = Number(valor.replaceAll('.', '').replace(',', '.'));
    const centavos = Math.round(numero * 100);
    return centavos <= LIMITE_INTEIRO ? centavos : null;
}

function senhaGrandeDemais(senha) {
    // O bcrypt ignora tudo o que passar de 72 bytes.
    return Buffer.byteLength(senha, 'utf8') > 72;
}

function validarCadastro(corpo = {}) {
    const valores = {
        nome: texto(corpo.nome),
        email: texto(corpo.email).toLowerCase(),
    };
    // Senhas não passam pelo trim: espaços fazem parte delas.
    const senha = typeof corpo.senha === 'string' ? corpo.senha : '';
    const confirmacao =
        typeof corpo.confirmacao === 'string' ? corpo.confirmacao : '';
    const erros = [];
    const erro = (campo, mensagem) => erros.push({ campo, mensagem });

    if (valores.nome.length < 2 || valores.nome.length > 80) {
        erro('nome', 'Informe o nome, com 2 a 80 caracteres.');
    }
    if (
        valores.email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valores.email)
    ) {
        erro('email', 'Informe um e-mail válido, como nome@exemplo.com.');
    }
    if (senha.length < 8) {
        erro('senha', 'A senha precisa ter pelo menos 8 caracteres.');
    } else if (senhaGrandeDemais(senha)) {
        erro('senha', 'A senha é longa demais. Use uma senha mais curta.');
    }
    if (confirmacao === '' || confirmacao !== senha) {
        erro('confirmacao', 'Repita a mesma senha no campo de confirmação.');
    }

    return { valores, dados: { ...valores, senha }, erros };
}

// Aceita o CNPJ com ou sem pontuação. Devolve 14 caracteres ou null.
// São 12 letras ou números seguidos de 2 números. Só o formato é conferido,
// e não os dígitos verificadores, para permitir empresas fictícias.
function lerCnpj(valor) {
    const formato =
        /^[A-Z0-9]{2}\.?[A-Z0-9]{3}\.?[A-Z0-9]{3}\/?[A-Z0-9]{4}-?\d{2}$/;
    if (!formato.test(valor)) return null;
    return valor.replace(/[./-]/g, '');
}

// Aceita somente endereços http e https. Isso impede, por exemplo, um link
// "javascript:", que executaria código ao ser aberto. Devolve o endereço ou null.
function lerSite(valor) {
    if (!valor || /\s/.test(valor)) return null;
    // Sem "://", consideramos que a pessoa digitou algo como www.exemplo.com.
    const completo = valor.includes('://') ? valor : `https://${valor}`;
    // URL.parse devolve null quando o endereço é inválido.
    const url = URL.parse(completo);
    if (!url) return null;

    const valido =
        (url.protocol === 'http:' || url.protocol === 'https:') &&
        url.hostname.includes('.') &&
        !url.username &&
        !url.password &&
        url.href.length <= 200;
    return valido ? url.href : null;
}

function validarEmpresa(corpo = {}) {
    const valores = {
        nome: texto(corpo.nome),
        cnpj: texto(corpo.cnpj).toUpperCase(),
        site: texto(corpo.site),
    };
    const erros = [];
    const erro = (campo, mensagem) => erros.push({ campo, mensagem });

    if (!valores.nome || valores.nome.length > 100) {
        erro('nome', 'Informe o nome da empresa, com até 100 caracteres.');
    }
    const cnpj = lerCnpj(valores.cnpj);
    if (cnpj === null) {
        erro('cnpj', 'Informe o CNPJ no formato 12.345.678/0001-90.');
    }
    const site = lerSite(valores.site);
    if (site === null) {
        erro('site', 'Informe um site válido, como https://www.exemplo.com.br.');
    }

    return { valores, dados: { nome: valores.nome, cnpj, site }, erros };
}

function validarProduto(corpo = {}) {
    const valores = {
        codigo: texto(corpo.codigo).toUpperCase(),
        nome: texto(corpo.nome),
        categoria: texto(corpo.categoria),
        quantidade: texto(corpo.quantidade),
        quantidadeMinima: texto(corpo.quantidadeMinima),
        preco: texto(corpo.preco),
        empresaId: texto(corpo.empresaId),
    };
    const erros = [];
    const erro = (campo, mensagem) => erros.push({ campo, mensagem });

    if (!valores.codigo || valores.codigo.length > 30) {
        erro('codigo', 'Informe o código, com até 30 caracteres.');
    }
    if (!valores.nome || valores.nome.length > 100) {
        erro('nome', 'Informe o nome do produto, com até 100 caracteres.');
    }
    if (!valores.categoria || valores.categoria.length > 50) {
        erro('categoria', 'Informe a categoria, com até 50 caracteres.');
    }

    const quantidade = lerInteiro(valores.quantidade);
    if (quantidade === null) {
        erro(
            'quantidade',
            'Informe a quantidade com um número inteiro, de zero em diante.'
        );
    }
    const quantidadeMinima = lerInteiro(valores.quantidadeMinima);
    if (quantidadeMinima === null) {
        erro(
            'quantidadeMinima',
            'Informe o estoque mínimo com um número inteiro, de zero em diante.'
        );
    }
    const precoCentavos = lerPreco(valores.preco);
    if (precoCentavos === null) {
        erro('preco', 'Informe o preço em reais, como 12,50.');
    }

    // A empresa é opcional: um valor vazio vira null. A rota ainda confere
    // no banco se a empresa escolhida pertence ao usuário.
    let empresaId = null;
    if (valores.empresaId !== '') {
        empresaId = lerInteiro(valores.empresaId);
        if (empresaId === null) {
            erro('empresaId', 'Escolha uma empresa da lista.');
        }
    }

    const dados = {
        codigo: valores.codigo,
        nome: valores.nome,
        categoria: valores.categoria,
        quantidade,
        quantidadeMinima,
        precoCentavos,
        empresaId,
    };
    return { valores, dados, erros };
}

function validarMovimentacao(corpo = {}) {
    const valores = {
        tipo: texto(corpo.tipo),
        quantidade: texto(corpo.quantidade),
    };
    const erros = [];

    if (valores.tipo !== 'entrada' && valores.tipo !== 'saida') {
        erros.push({ campo: 'tipo', mensagem: 'Escolha entrada ou saída.' });
    }
    const quantidade = lerInteiro(valores.quantidade);
    if (quantidade === null || quantidade === 0) {
        erros.push({
            campo: 'quantidade',
            mensagem: 'Informe uma quantidade inteira maior que zero.',
        });
    }

    return { valores, dados: { tipo: valores.tipo, quantidade }, erros };
}

module.exports = {
    LIMITE_INTEIRO,
    texto,
    lerInteiro,
    lerPreco,
    senhaGrandeDemais,
    validarCadastro,
    validarEmpresa,
    validarProduto,
    validarMovimentacao,
};
