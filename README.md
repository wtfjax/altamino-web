# AltAmino Web v1.2.0

Edição histórica baseada no ZIP 0.5.0. O Git mantém os fontes. O iniciador recompila a interface quando necessário.

Cliente independente para usar as comunidades e as conversas do AltAmino no navegador. A navegação lembra um fórum, com menu lateral, busca, lista de posts e espaço para as informações de cada comunidade.

## Abrir no Windows

1. Tenha o [Node.js 22.12 ou superior](https://nodejs.org/) instalado.
2. Extraia o ZIP inteiro e abra a pasta **AltAmino**.
3. Clique duas vezes em **INICIAR.cmd**. A primeira execução usa a internet para instalar as dependências. Mantenha a janela do servidor aberta enquanto usa o site. Para desligar um servidor iniciado nessa janela, pressione **Ctrl+C**.
4. O navegador abre o site automaticamente. Se ele não abrir, use o endereço mostrado na janela. O atalho reaproveita a mesma versão se ela já estiver aberta.

A porta padrão é [4318](http://127.0.0.1:4318/). Se houver uma versão anterior do AltAmino Web nessa porta, o iniciador usa [4319](http://127.0.0.1:4319/) para preservar a sessão anterior. As duas versões têm sessões e preferências separadas. Use o seu login no novo endereço.

## Visitar uma comunidade

Use **Explorar** ou digite o nome na busca. O menu de preferências permite mudar o idioma das comunidades, o tema claro ou escuro e o modo compacto. A tecla **/** leva à busca.

- **AltAmino Oficial PT** ([4318](http://127.0.0.1:4318/#c/138) ou [4319](http://127.0.0.1:4319/#c/138)) tem o tema azul e abre em **Destaques**. A página reúne os posts fixados, a capa principal, os destaques menores, as boas-vindas a novos membros, outros destaques e o feed recente.
- **Anime** ([4318](http://127.0.0.1:4318/#c/139) ou [4319](http://127.0.0.1:4319/#c/139)) usa o próprio fundo verde e agrupa os destaques de outra forma.
- A ordem, os títulos, a aba inicial e os módulos visíveis vêm da configuração de cada comunidade. A equipe de cada uma pode alterá-los. Use as setas ou deslize na faixa de abas em telas pequenas.
- Abra **Níveis** no cabeçalho para ver os títulos e a reputação exigida. Clique em um membro da faixa de boas-vindas ou no autor de uma publicação aberta para consultar os dados disponíveis naquela comunidade.
- Em **Salvos**, as referências ficam no perfil desse navegador. Veja [Privacidade](PRIVACY.md) antes de usar um computador compartilhado.

Você pode explorar o conteúdo público sem entrar. Para ver suas comunidades, participar de conversas, publicar, comentar ou curtir, use **Entrar** com sua própria conta. A disponibilidade de conteúdo depende das permissões da comunidade e da sua conta.

## Publicações e perfis

- Na comunidade, o post começa com a foto e o nome do autor, o nível quando disponível e o horário. O nome da comunidade aparece logo abaixo. No feed geral, o nome da comunidade vem primeiro.
- Use o **coração** para curtir e toque novamente para retirar a curtida. **Comentários** abre a discussão. **Compartilhar** oferece o endereço local e, em posts públicos, a opção de gerar um link do AltAmino com a conta conectada.
- Nos **três pontos**, **Repostar com link** mostra uma prévia com o autor e o link do original. Se confirmar, o site publica um novo blog na mesma comunidade pública com esses créditos e seu comentário opcional. A API consultada não oferece a criação do tipo nativo de repost.
- **Marcar para revisão** envia uma denúncia à moderação após a escolha do motivo e a confirmação. O serviço pode atualizar uma denúncia sua já aberta. A opção não aparece nos seus próprios posts.
- Clique em um autor ou participante para ver a prévia vertical do perfil. **Visitar perfil** consulta os dados da comunidade e pode registrar uma visita. Explore **Bio**, **Publicações**, **Perfil global** e a capa em tela cheia. O nível e a reputação pertencem à comunidade.

## Loja e moedas

O botão **Loja** no cabeçalho já seleciona a comunidade atual. A opção no menu lateral também permite escolher onde personalizar o perfil.

1. Em **Molduras** ou **Balões**, abra um item do **Catálogo** para ver a prévia, os preços e a validade. A **Carteira** mostra o saldo e o extrato da conta. As Amino Coins são compartilhadas entre as comunidades.
2. Para adquirir um item com a conta conectada, revise o total e o saldo previsto. Uma **compra confirmada desconta moedas reais da conta**. A confirmação expira em dois minutos. Se o valor ou saldo mudar, revise a oferta novamente. Se a resposta falhar, confira o extrato e os itens antes de repetir.
3. Em **Meus itens**, escolha a comunidade e aplique uma moldura ou um balão. A compra e a aplicação são ações separadas. Aplicar um balão a todos os chats de uma comunidade pode substituir as escolhas individuais. Essa opção pede uma confirmação extra.
4. Para mudar um único chat, abra **Sobre a conversa** e escolha **Balão desta conversa**.

O catálogo, a posse, o plano Amino+, as restrições e a disponibilidade são conferidos pelo serviço. O cliente não vende recargas de moedas.

## Conversas e chamadas

Abra **Chats** ou a aba de chats públicos de uma comunidade. Use **Abrir chat por link** para colar um link do AltAmino. **Entrar e abrir chat** pode fazer sua conta entrar na conversa se você ainda não participa dela.

No computador, a lista de conversas fica à esquerda, o papel de parede ocupa um quadro vertical e **Sobre a conversa** reúne a descrição, os participantes e as opções da sala. Em telas estreitas, abra os detalhes pela engrenagem.

- Fora de uma chamada, com o campo de mensagem vazio, o **microfone** abre a gravação de voz de até um minuto. Escolha **Gravar**, **Parar** e ouça a prévia. Você pode refazer, descartar ou enviar o áudio. A conversão para AAC usa o FFmpeg local. O reprodutor permite pausar, avançar e mudar a velocidade.
- A **moeda** permite enviar Amino Coins ao anfitrião. Confira o destinatário, a quantidade e o saldo previsto antes de confirmar. O envio desconta moedas da sua conta e não pode ser desfeito.
- O botão **+** reúne as opções do chat. Para entrar em uma chamada ativa, toque em **Entrar**. Você começa como ouvinte. Para falar, confirme sua participação ou aguarde a aprovação da sala. Depois, ligue o microfone se quiser. Use **Convidar membro** para escolher e confirmar um convite. O telefone vermelho desliga a chamada.
- Durante uma chamada, o verde acompanha a fala detectada. O microfone riscado indica que o áudio está desligado. O navegador só solicita acesso ao microfone e à câmera quando você aciona os controles correspondentes.

## Validação e limites

Na versão 0.5.0, os controles de posts, perfis, mensagens de voz e chamadas foram verificados em ambiente local com pessoas fictícias e áudio sintético. O teste inclui a troca entre ouvinte e participante, com e sem aprovação, e os indicadores de fala e mudo. Não houve publicação, denúncia, convite ou gasto real nesses testes. Voz, vídeo e projeção com usuários do Android continuam em validação. Alguns símbolos de apelidos dependem das fontes do sistema.

O site permite encaminhar denúncias. A área de análise para moderadores e a edição completa de perfis ficam fora desta versão.

## Desenvolvimento

Na pasta do projeto, rode os comandos no PowerShell.

```powershell
npm.cmd ci
npm.cmd run check
```

O segundo comando executa os testes, verifica os tipos e cria a pasta `dist-web`. Para desenvolver, rode `npm.cmd run server` em uma janela e `npm.cmd run dev` em outra. O site de desenvolvimento usa a porta 5174 e encaminha a API para a porta 4318. Verifique se essa porta está livre antes de iniciar o ambiente de desenvolvimento.

- [Implementação das comunidades e da loja](docs/COMUNIDADES.md)
- [Recursos visuais do chat](docs/DESIGN.md)
- [Chamadas](docs/CALL-UI.md)
- [Compatibilidade do protocolo](docs/PROTOCOL.md)
- [Direitos sobre os materiais de terceiros](THIRD_PARTY_NOTICES.md)

O código original usa a [licença MIT](LICENSE). O projeto foi preparado para uso local. O pacote não inclui contas, sessões, arquivos de captura ou chaves de implantação.