// Acrescenta um botão "Mostrar senha" / "Ocultar senha" a cada campo de senha.
//
// O botão é criado aqui, pelo JavaScript, e não no HTML. Assim, quem usa o
// site sem JavaScript simplesmente não vê o botão, e o campo continua
// funcionando normalmente.
(function () {
    'use strict';

    // Troca o tipo do campo: "password" esconde o texto; "text" mostra.
    function definirVisibilidade(campo, botao, aviso, rotulo, visivel) {
        campo.type = visivel ? 'text' : 'password';
        botao.textContent = (visivel ? 'Ocultar ' : 'Mostrar ') + rotulo;
        // Um texto em uma região "status" é lido pelo leitor de tela sem
        // mover o foco. Ele confirma o que o clique fez.
        aviso.textContent = visivel ? 'Senha visível.' : 'Senha oculta.';
    }

    function criarBotao(campo) {
        // O texto do botão usa o rótulo do campo: "senha" ou "confirmação da
        // senha". Assim, cada botão da página tem um nome diferente.
        const rotuloDoCampo = document.querySelector(`label[for="${campo.id}"]`);
        const rotulo = rotuloDoCampo
            ? rotuloDoCampo.textContent.trim().toLowerCase()
            : 'senha';

        const botao = document.createElement('button');
        // type="button" evita que o clique envie o formulário.
        botao.type = 'button';
        botao.className = 'botao-secundario';
        // Diz ao leitor de tela qual campo o botão controla.
        botao.setAttribute('aria-controls', campo.id);

        const aviso = document.createElement('span');
        aviso.className = 'so-leitor';
        aviso.setAttribute('role', 'status');

        definirVisibilidade(campo, botao, aviso, rotulo, false);
        // O aviso não deve ser lido quando a página carrega.
        aviso.textContent = '';

        botao.addEventListener('click', () => {
            const visivel = campo.type === 'password';
            definirVisibilidade(campo, botao, aviso, rotulo, visivel);
        });

        // Ao sair da página, a senha volta a ficar oculta. Isso evita que
        // ela apareça se a pessoa usar o botão Voltar do navegador.
        window.addEventListener('pagehide', () => {
            campo.type = 'password';
        });

        campo.insertAdjacentElement('afterend', botao);
        botao.insertAdjacentElement('afterend', aviso);
    }

    document.querySelectorAll('input[type="password"]').forEach(criarBotao);
})();
