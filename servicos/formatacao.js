const moeda = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
});

function formatarPreco(centavos) {
    return moeda.format(centavos / 100);
}

// 1250 vira "12,50", um formato que o formulário aceita.
function precoParaCampo(centavos) {
    return (centavos / 100).toFixed(2).replace('.', ',');
}

// Faz "Café" e "cafe" serem iguais na busca.
function simplificar(valor) {
    return valor
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase();
}

function situacaoDoEstoque(produto) {
    if (produto.quantidade === 0) return 'Sem estoque';
    if (produto.quantidade <= produto.quantidadeMinima) return 'Estoque baixo';
    return 'Normal';
}

module.exports = {
    formatarPreco,
    precoParaCampo,
    simplificar,
    situacaoDoEstoque,
};
