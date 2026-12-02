// Filtros da lista de produtos.
//
// Cada filtro preenchido restringe a lista. Quando há vários, o produto
// precisa passar em todos eles (é um "E", e não um "OU").

const { formatarPreco, simplificar, situacaoDoEstoque } = require('./formatacao');
const { texto, lerInteiro, lerPreco } = require('./validacao');

const SITUACOES = ['Normal', 'Estoque baixo', 'Sem estoque'];

// Operadores aceitos nos filtros numéricos, com o texto usado para descrevê-los.
// Os de dois caracteres vêm primeiro: ">=" precisa ser lido antes de ">".
const OPERADORES = {
    '>=': 'maior ou igual a',
    '<=': 'menor ou igual a',
    '>': 'maior que',
    '<': 'menor que',
    '=': 'igual a',
};

// Lê textos como "10", ">10" ou "<= 20".
// Devolve { operador, numero } ou null se o formato for inválido.
// "leitor" é a função que converte o número (inteiro ou preço).
function lerComparacao(valor, leitor) {
    const operador =
        Object.keys(OPERADORES).find((o) => valor.startsWith(o)) ?? '=';
    // Sem operador, o valor é o texto inteiro. Com operador, é o que vem depois.
    const resto = valor.startsWith(operador) ? valor.slice(operador.length) : valor;
    const numero = leitor(resto.trim());
    return numero === null ? null : { operador, numero };
}

// Responde se o valor do produto passa na comparação.
function comparar(valor, { operador, numero }) {
    switch (operador) {
        case '>=': return valor >= numero;
        case '<=': return valor <= numero;
        case '>': return valor > numero;
        case '<': return valor < numero;
        default: return valor === numero;
    }
}

// Com uma caixa marcada, o valor chega como texto; com várias, como lista.
// Devolve sempre uma lista, sem itens vazios ou repetidos.
function lerLista(valor) {
    const itens = [valor].flat().map(texto).filter(Boolean);
    return [...new Set(itens)];
}

// Lê os filtros que vieram no endereço (req.query). Devolve:
//   valores: o que foi digitado, para preencher o formulário de novo;
//   criterios: os filtros já convertidos, prontos para aplicar;
//   descricoes: frases que explicam cada filtro ativo;
//   erros: lista de { campo, mensagem }, no mesmo formato dos formulários.
function lerFiltros(consulta, empresas) {
    const valores = {};
    for (const campo of [
        'busca', 'nome', 'codigo', 'categoria',
        'quantidade', 'minimo', 'preco', 'situacao',
    ]) {
        valores[campo] = texto(consulta[campo]).slice(0, 100);
    }
    // Empresa pode vir várias vezes no endereço: ?empresa=1&empresa=nenhuma
    valores.empresa = lerLista(consulta.empresa);

    const criterios = {};
    const descricoes = [];
    const erros = [];
    const erro = (campo, mensagem) => erros.push({ campo, mensagem });

    // Filtros de texto: o produto precisa conter o texto digitado.
    const rotulosDeTexto = {
        busca: 'Busca geral',
        nome: 'Nome',
        codigo: 'Código',
        categoria: 'Categoria',
    };
    for (const [campo, rotulo] of Object.entries(rotulosDeTexto)) {
        if (valores[campo]) {
            criterios[campo] = simplificar(valores[campo]);
            descricoes.push(`${rotulo} contém "${valores[campo]}"`);
        }
    }

    // Filtro de empresas: várias podem ser marcadas. "nenhuma" representa os
    // produtos sem vínculo, que têm empresaId igual a null.
    if (valores.empresa.length > 0) {
        const ids = [];
        const nomes = [];
        for (const marcada of valores.empresa) {
            if (marcada === 'nenhuma') {
                ids.push(null);
                nomes.push('Empresa desconhecida');
                continue;
            }
            const empresa = empresas.find((e) => String(e.id) === marcada);
            if (empresa) {
                ids.push(empresa.id);
                nomes.push(empresa.nome);
            }
        }

        // Se alguma opção não existir (ou for de outra conta), avisa.
        if (ids.length !== valores.empresa.length) {
            erro('empresa', 'Escolha somente empresas da lista.');
        } else {
            criterios.empresas = ids;
            descricoes.push(`Empresa: ${nomes.join(' ou ')}`);
        }
    }

    // Filtro de situação: uma das três situações possíveis.
    if (SITUACOES.includes(valores.situacao)) {
        criterios.situacao = valores.situacao;
        descricoes.push(`Situação ${valores.situacao}`);
    } else if (valores.situacao) {
        erro('situacao', 'Escolha uma situação da lista.');
    }

    // Filtros numéricos: aceitam 10, >10, <20, >=5 e <=8.
    const numericos = [
        {
            campo: 'quantidade',
            rotulo: 'Quantidade',
            leitor: lerInteiro,
            mostrar: String,
            ajuda: 'Use um número inteiro, como 10, ou com sinal, como >10, <20, >=5 ou <=8.',
        },
        {
            campo: 'minimo',
            rotulo: 'Estoque mínimo',
            leitor: lerInteiro,
            mostrar: String,
            ajuda: 'Use um número inteiro, como 10, ou com sinal, como >10, <20, >=5 ou <=8.',
        },
        {
            campo: 'preco',
            rotulo: 'Preço unitário',
            leitor: lerPreco,
            mostrar: (centavos) => formatarPreco(centavos),
            ajuda: 'Use um valor em reais, como 12,50, ou com sinal, como >12,50 ou <=100.',
        },
    ];
    for (const { campo, rotulo, leitor, mostrar, ajuda } of numericos) {
        if (!valores[campo]) continue;

        const comparacao = lerComparacao(valores[campo], leitor);
        if (comparacao === null) {
            erro(campo, ajuda);
        } else {
            criterios[campo] = comparacao;
            descricoes.push(
                `${rotulo} ${OPERADORES[comparacao.operador]} ${mostrar(comparacao.numero)}`
            );
        }
    }

    return { valores, criterios, descricoes, erros };
}

// Devolve somente os produtos que passam em todos os critérios.
function aplicarFiltros(produtos, criterios) {
    return produtos.filter((p) => {
        const nomeDaEmpresa = p.empresa ? p.empresa.nome : '';

        if (criterios.busca) {
            const tudo = `${p.codigo} ${p.nome} ${p.categoria} ${nomeDaEmpresa}`;
            if (!simplificar(tudo).includes(criterios.busca)) return false;
        }
        if (criterios.nome && !simplificar(p.nome).includes(criterios.nome)) return false;
        if (criterios.codigo && !simplificar(p.codigo).includes(criterios.codigo)) return false;
        if (criterios.categoria && !simplificar(p.categoria).includes(criterios.categoria)) return false;

        // Basta o produto pertencer a uma das empresas marcadas.
        if (criterios.empresas && !criterios.empresas.includes(p.empresaId)) return false;

        if (criterios.situacao && situacaoDoEstoque(p) !== criterios.situacao) return false;

        if (criterios.quantidade && !comparar(p.quantidade, criterios.quantidade)) return false;
        if (criterios.minimo && !comparar(p.quantidadeMinima, criterios.minimo)) return false;
        if (criterios.preco && !comparar(p.precoCentavos, criterios.preco)) return false;

        return true;
    });
}

module.exports = { SITUACOES, lerFiltros, aplicarFiltros };
