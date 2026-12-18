# AltAmino Web v1.1.0

Edição histórica baseada no ZIP 0.4.0. O Git mantém os fontes. O iniciador recompila a interface quando necessário.

Cliente independente para usar as comunidades e as conversas do AltAmino no navegador. A navegação lembra um fórum, com menu lateral, busca, lista de posts e espaço para as informações de cada comunidade.

## Abrir no Windows

1. Tenha o [Node.js 22.12 ou superior](https://nodejs.org/) instalado.
2. Extraia o ZIP inteiro e abra a pasta **AltAmino**.
3. Clique duas vezes em **INICIAR.cmd**. A primeira execução usa a internet para instalar as dependências. Mantenha a janela do servidor aberta enquanto usa o site. Para desligar um servidor iniciado nessa janela, pressione **Ctrl+C**.
4. O navegador abre [AltAmino Web](http://127.0.0.1:4318/). Se o navegador não abrir sozinho, use esse link. Se a mesma versão já estiver rodando, o atalho usa a instância aberta.

Não precisa instalar Git. Se o iniciador detectar outra versão na porta 4318, feche o servidor antigo antes de iniciar o novo.

## Visitar uma comunidade

Use **Explorar** ou digite o nome na busca. O menu de preferências permite mudar o idioma das comunidades, o tema claro ou escuro e o modo compacto. A tecla **/** leva à busca.

- [AltAmino Oficial PT](http://127.0.0.1:4318/#c/138) tem o tema azul e abre em **Destaques**. A página reúne os posts fixados, a capa principal, os destaques menores, as boas-vindas a novos membros, outros destaques e o feed recente.
- [Anime](http://127.0.0.1:4318/#c/139) usa o próprio fundo verde e agrupa os destaques de outra forma.
- A ordem, os títulos, a aba inicial e os módulos visíveis vêm da configuração de cada comunidade. A equipe de cada uma pode alterá-los. Use as setas ou deslize na faixa de abas em telas pequenas.
- Abra **Níveis** no cabeçalho para ver os títulos e a reputação exigida. Clique em um membro da faixa de boas-vindas ou no autor de uma publicação aberta para consultar os dados disponíveis naquela comunidade.
- Em **Salvos**, as referências ficam no perfil desse navegador. Veja [Privacidade](PRIVACY.md) antes de usar um computador compartilhado.

Você pode explorar o conteúdo público sem entrar. Para ver suas comunidades, participar de conversas, publicar, comentar ou votar, use **Entrar** com sua própria conta. As permissões do AltAmino continuam valendo. Um chat, uma comunidade privada ou uma aba vazia podem depender de convite, participação ou conteúdo disponível.

## Loja e moedas

O botão **Loja** no cabeçalho já seleciona a comunidade atual. A opção no menu lateral também permite escolher onde personalizar o perfil.

1. Em **Molduras** ou **Balões**, abra um item do **Catálogo** para ver a prévia, os preços e a validade. A **Carteira** mostra o saldo e o extrato da conta. As Amino Coins são compartilhadas entre as comunidades.
2. Para adquirir um item com a conta conectada, revise o total e o saldo previsto. Uma **compra confirmada desconta moedas reais da conta**. A confirmação expira em dois minutos. Se o valor ou saldo mudar, revise a oferta novamente. Se a resposta falhar, confira o extrato e os itens antes de repetir.
3. Em **Meus itens**, escolha a comunidade e aplique uma moldura ou um balão. A compra e a aplicação são ações separadas. Aplicar um balão a todos os chats de uma comunidade pode substituir as escolhas individuais. Essa opção pede uma confirmação extra.
4. Para mudar um único chat, abra **Sobre a conversa** e escolha **Balão desta conversa**.

O catálogo, a posse, o plano Amino+, as restrições e a disponibilidade são conferidos pelo serviço. O cliente não vende recargas de moedas.

## Conversas e chamadas

Abra **Chats** ou a aba de chats públicos de uma comunidade. Use **Abrir chat por link** para colar um link do AltAmino. **Entrar e abrir chat** pode fazer sua conta entrar na conversa se você ainda não participa dela.

O chat inclui mensagens em tempo real, respostas, imagens, figurinhas, nomes personalizados, molduras, balões e reprodução de áudio. O reprodutor permite pausar, avançar e mudar a velocidade. Se o navegador não conseguir tocar AAC ou M4A, o servidor local pode converter o áudio da mensagem com FFmpeg após verificar o acesso.

A participação em chamadas é opcional. Escolha ouvir ou solicitar participação de acordo com as regras da sala. O microfone e a câmera dependem de ação sua e da permissão do navegador. Voz, vídeo e projeção continuam experimentais. Ainda podem ocorrer falhas de entrada, aprovação ou conexão com usuários do aplicativo.

## Validação e limites

Na versão 0.4.0, a leitura das comunidades, as abas e o catálogo foram conferidos com dados públicos. O fluxo de saldo, compra, extrato e aplicação de cosméticos foi verificado com uma conta fictícia em ambiente local. Nenhuma compra foi feita para testar no serviço real. As telas foram conferidas em larguras de celular e computador no navegador. Alguns símbolos de apelidos dependem das fontes disponíveis no sistema.

O site não reproduz todos os recursos do aplicativo Android. As telas de moderação, edição completa de perfis e criação de novos chats não fazem parte desta etapa.

## Desenvolvimento

Na pasta do projeto, rode os comandos no PowerShell.

```powershell
npm.cmd ci
npm.cmd run check
```

O segundo comando executa os testes, verifica os tipos e cria a pasta `dist`. Para desenvolver, rode `npm.cmd run server` em uma janela e `npm.cmd run dev` em outra. O site de desenvolvimento usa a porta 5174 e encaminha a API para a porta 4318. Encerre o servidor anterior antes de subir outro na mesma porta.

- [Implementação das comunidades e da loja](docs/COMUNIDADES.md)
- [Recursos visuais do chat](docs/DESIGN.md)
- [Chamadas](docs/CALL-UI.md)
- [Compatibilidade do protocolo](docs/PROTOCOL.md)
- [Direitos sobre os materiais de terceiros](THIRD_PARTY_NOTICES.md)

O código original usa a [licença MIT](LICENSE). O projeto foi preparado para uso local. O pacote não inclui contas, sessões, arquivos de captura ou chaves de implantação.