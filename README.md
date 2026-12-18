# AltAmino Web v1.5.0

Cliente independente para ler comunidades, navegar em perfis e conversar pelo PC. A edição portátil e o site estático acessam o AltAmino pela internet. Não é necessário hospedar uma API própria nem configurar tokens do GitHub, da Vercel ou do AltAmino.

## Comece por aqui

- **[Abrir o AltAmino Web](https://altamino-web.vercel.app/)**. Entre com a conta do aplicativo ou escolha **Continuar sem entrar** para explorar o conteúdo público. O botão **Entrar** continua disponível. Cada aba tem a própria sessão.
- **[Abrir os chats](https://altamino-web.vercel.app/#chats)**. Se houver uma chamada ao abrir a conversa, escolha **Só ouvir**, **Quero falar** ou **Continuar só no chat**. O convite oferece a extensão para computador. Com a versão 1.5.0 instalada e acesso ao site permitido, os botões **Ouvir** e **Falar** aparecem na conversa e o convite de instalação deixa de aparecer. A extensão pede login na própria aba. A sala pode exigir autorização para falar.
- **[Baixar para Chrome](https://github.com/wtfjax/altamino-web/releases/download/v1.5.0/AltAmino-Chrome.zip)** ou **[baixar para Firefox](https://github.com/wtfjax/altamino-web/releases/download/v1.5.0/AltAmino-Firefox.zip)**. Os pacotes de teste exigem [instalação manual](reference/EXTENSAO.md). Confira a [versão publicada e os arquivos de verificação](https://github.com/wtfjax/altamino-web/releases/tag/v1.5.0).
- **PC**. Baixe [AltAmino-portatil.zip](docs/AltAmino-portatil.zip), extraia e abra **AltAmino.html** no navegador. Basta este arquivo para usar a interface. A conta e o chat exigem internet. Sua sessão termina quando você sai, fecha ou atualiza a aba.

## Hospedagem e chamadas

- **GitHub Pages**. Com o repositório no GitHub, em Settings → Pages, escolha Deploy from a branch, a branch *main* e a pasta */docs*. O site usa caminhos relativos, inclusive em um endereço com o nome do projeto. A consulta pública fica disponível sem login. O botão **Usar conta** oferece a edição portátil. O [GitHub desaconselha a coleta de senhas no Pages](https://docs.github.com/pt/pages/getting-started-with-github-pages/github-pages-limits).
- **Site com login e chat**. Importe a raiz do projeto na Vercel ou sirva o conteúdo de *dist-static* em uma hospedagem HTTPS confiável. O arquivo *vercel.json* define o comando e a pasta de saída. As senhas vão diretamente ao AltAmino. Quem controla os arquivos publicados também controla a página de login. Escolha uma hospedagem em que confia.
- **Chamadas no PC**. Há uma [extensão experimental para Chrome](docs/AltAmino-Chrome.zip) e uma [para Firefox](docs/AltAmino-Firefox.zip). Leia as [instruções de instalação e de teste](reference/EXTENSAO.md). A extensão abre o cliente inteiro em sua própria aba, com login separado. O objetivo é usar salas LiveKit sem servidor do projeto. O teste com uma conta e outro participante no Android ainda está pendente.

O site comum e o HTML portátil não fazem chamadas. A [conexão de sinalização](https://github.com/altamino/websocket/blob/7fcd897693325ae655be51d1827d2eea84aeaa68/helpers/middleware.py#L14-L20) precisa de cabeçalhos que o [WebSocket de uma página comum](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket/WebSocket) não deixa definir. O chat de texto usa a API HTTPS do AltAmino. O projeto não opera um servidor de mensagens, presença ou mídia.

Para usar o modo local opcional, instale [Node.js 22.12 ou superior](https://nodejs.org/) e execute *INICIAR.cmd*. Mantenha a janela aberta durante o uso. O iniciador confirma qual porta está disponível. O modo local tem uma sessão própria e chamadas experimentais. A compatibilidade com participantes do Android ainda requer uma chamada real.

## Histórico recuperado

| Marco | Pedido e origem |
|---|---|
| v1.0.0 | Primeiro site com comunidades, conta e chat. Reconstrução parcial com interface compilada preservada e servidor reconstituído da cópia compatível mais próxima. O código-fonte original da interface desta etapa não foi recuperado. |
| v1.1.0 | Temas, abas, destaques e loja. Fontes do pacote 0.4.0. |
| v1.2.0 | Posts, perfis, chat vertical, arte e controles de chamada. Fontes do pacote 0.5.0. |
| v1.3.0 | Site estático, GitHub Pages e edição portátil. |
| v1.4.0 | Extensões experimentais para chamadas no PC e leitura de codecs WebRTC. |
| v1.5.0 | Site na Vercel, login opcional na abertura e convite em chats com chamada ativa. Integração da extensão com o site e abertura da conversa escolhida. |

As versões são marcos do Git reconstruídos a partir dos arquivos disponíveis. As datas do Git registram a recuperação. A numeração foi padronizada e os arquivos gerados podem ser recriados nas versões com os fontes completos.

## Visitar uma comunidade

Use **Explorar** ou digite o nome na busca. O menu de preferências permite mudar o idioma das comunidades, o tema claro ou escuro e o modo compacto. A tecla **/** leva à busca.

- **AltAmino Oficial PT** (caminho #c/138) tem o tema azul e abre em **Destaques**. A página reúne os posts fixados, a capa principal, os destaques menores, as boas-vindas a novos membros, outros destaques e o feed recente.
- **Anime** (caminho #c/139) usa o próprio fundo verde e agrupa os destaques de outra forma.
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

Na edição sem servidor, o navegador consulta a conversa aberta a cada 5 segundos enquanto ela estiver visível. A lista lateral é atualizada a cada 25 segundos. As tentativas ficam mais espaçadas em caso de erros. Ao chegar à última mensagem, o site pode marcá-la como lida. Os áudios de até um minuto exigem permissão para o microfone e suporte à codificação AAC do navegador. Algumas mídias dependem dos formatos compatíveis com seu dispositivo.

### Recursos da extensão experimental e do modo local opcional

- Fora de uma chamada, com o campo de mensagem vazio, o **microfone** abre a gravação de voz de até um minuto. Escolha **Gravar**, **Parar** e ouça a prévia. Você pode refazer, descartar ou enviar o áudio. O navegador precisa de suporte a AAC ou, no modo local, do FFmpeg. O reprodutor permite pausar, avançar e mudar a velocidade.
- A **moeda** permite enviar Amino Coins ao anfitrião. Confira o destinatário, a quantidade e o saldo previsto antes de confirmar. O envio desconta moedas da sua conta e não pode ser desfeito.
- O botão **+** reúne as opções do chat. Para entrar em uma chamada ativa, toque em **Entrar**. Você começa como ouvinte. Para falar, confirme sua participação ou aguarde a aprovação da sala. Depois, ligue o microfone se quiser. Use **Convidar membro** para escolher e confirmar um convite. O telefone vermelho desliga a chamada.
- Durante uma chamada, o verde acompanha a fala detectada. O microfone riscado indica que o áudio está desligado. O navegador só solicita acesso ao microfone e à câmera quando você aciona os controles correspondentes.

## Validação e limites

O teste automático da extensão simula o navegador, a conta e o serviço de chamadas. Um teste separado com dois participantes locais WebRTC, áudio e vídeo sintéticos, recebeu Opus com relógio RTP de 48 kHz e VP8. Isso não determina o codec de uma sala real. Para conferi-lo durante uma chamada LiveKit, expanda **Conexão e codecs**. Só são identificados fluxos que já transportaram pacotes.

Na versão 0.5.0, os controles de posts, perfis, mensagens de voz e chamadas foram verificados em ambiente local com pessoas fictícias e áudio sintético. O teste inclui a troca entre ouvinte e participante, com e sem aprovação, e os indicadores de fala e mudo. Não houve publicação, denúncia, convite ou gasto real nesses testes. Voz, vídeo e projeção com usuários do Android continuam em validação. Alguns símbolos de apelidos dependem das fontes do sistema.

O site permite encaminhar denúncias. A área de análise para moderadores e a edição completa de perfis ficam fora desta versão.

## Desenvolvimento

Na raiz do projeto, com Node.js 22.12 ou superior, use o terminal.

~~~powershell
npm.cmd ci
npm.cmd run check
~~~

- *npm run dev* inicia o desenvolvimento do site estático em 127.0.0.1 na porta 5174.
- *npm run build* cria *dist-static* para HTTPS. Só para esta compilação, é possível instalar com *npm ci --ignore-scripts*.
- *npm run build:portable* gera o HTML e o ZIP em *dist-portable*.
- *npm run build:extensions* empacota as versões para Chrome e Firefox em *dist-addons*. Os comandos de compilação para HTTPS e Pages já incluem esta etapa.
- *npm run build:pages* também atualiza *docs* e os hashes de integridade. Edite os fontes, depois gere os arquivos antes de enviar ao GitHub.
- *npm run build:local* prepara *dist-web* para o modo opcional com *npm start*. Durante o desenvolvimento local, use *npm run server* e *npm run dev:local* em janelas separadas.
- *npm run check* executa os testes, confere os tipos e verifica a integridade das compilações. Os testes de conta e envio usam respostas simuladas. Não substituem uma chamada com um participante Android.

A disponibilidade depende das permissões da comunidade, da validação da conta e da política de acesso entre sites do AltAmino. Os testes não autorizam transações reais.

## Referências

- [Privacidade](PRIVACY.md) e [materiais de terceiros](THIRD_PARTY_NOTICES.md)
- [Comunidades e loja](reference/COMUNIDADES.md)
- [Recursos visuais do chat](reference/DESIGN.md)
- [Chamadas do modo local](reference/CALL-UI.md)
- [Extensão de chamadas e como verificar a mídia](reference/EXTENSAO.md)
- [Protocolo do modo local](reference/PROTOCOL.md)
