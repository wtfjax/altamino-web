# Chamadas no PC

A extensão abre o AltAmino em uma aba própria. O login acontece nessa aba. Ela não se conecta a uma página do GitHub nem compartilha a sessão com o site aberto. Você precisa de internet e de uma conta aceita pelo AltAmino. Esta é uma versão de teste independente, sem assinatura de loja.

## Entrar pelo site

1. No [AltAmino Web](https://altamino-web.vercel.app/#chats), abra uma conversa. O convite aparece uma vez na entrada se a sala tiver uma chamada ativa. **Continuar só no chat** fecha a janela. O botão **Entrar** na faixa da chamada permite reabrir as opções.
2. Escolha **Só ouvir** ou **Quero falar**. Baixe e instale o pacote do seu navegador. Se já usava a versão 1.4.0, atualize os arquivos para ter a integração com o site.
3. Permita o acesso da extensão a **altamino-web.vercel.app**. Ao voltar à conversa, procure **Ouvir** e **Falar** no lugar do convite. Se o navegador não detectar a instalação, confira se a extensão está ativa e se tem acesso ao site. Você também pode abrir a extensão pelo ícone. Recarregar o site encerra a sessão dessa aba.
4. Escolha **Ouvir** ou **Falar** e entre na conta na nova aba. A extensão confere se a conta já participa da conversa. Você decide quando entrar na chamada, inicialmente com o microfone desligado. A opção **Falar** mostra como pedir a palavra e respeita as permissões da sala.

A integração automática funciona no endereço da Vercel acima. Em outras hospedagens e na edição portátil, use o ícone da extensão e escolha a conversa manualmente.

## Instalar e testar

- **Chrome para PC, a partir do 121**. Extraia [AltAmino-Chrome.zip](../docs/AltAmino-Chrome.zip) em uma pasta permanente. Em **chrome://extensions**, ative o modo do desenvolvedor, escolha **Carregar sem compactação** e selecione a pasta que contém *manifest.json*. [Instruções do Chrome](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked).
- **Firefox para PC, a partir do 142**. Extraia [AltAmino-Firefox.zip](../docs/AltAmino-Firefox.zip). Abra **about:debugging#/runtime/this-firefox**, escolha **Carregar extensão temporária** e selecione *manifest.json*. A instalação temporária acaba ao reiniciar o navegador. [Instruções da Mozilla](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/).

Use somente um arquivo de origem conhecida. Se o navegador ou a organização bloquear a instalação, use o aplicativo oficial. Confira o acesso aos endereços do AltAmino nas permissões da extensão.

1. Clique no ícone da extensão e entre com a sua conta. O acesso dura até oito horas e termina ao sair, atualizar ou fechar essa aba.
2. Em **Chats**, use o ícone de fones no topo. Em **Chamadas no PC**, escolha **Verificar conexão de chamadas**. O teste espera uma resposta ao comando de controle. Ele não liga a câmera, não captura som e não entra em nenhuma chamada.
3. Combine com outra pessoa uma sala de teste. Abra a conversa e escolha **Entrar**. Você começa como ouvinte. Use o botão de som se o navegador pedir um clique para reproduzir o áudio.
4. Clique em **Participar da chamada** e confirme. A sala pode exigir autorização. Depois que a sala liberar, ative o microfone se quiser falar. A câmera é opcional em salas de vídeo.
5. Abra **Controles da chamada** ou **Ver sala** e expanda **Conexão e codecs**. A área mostra os formatos identificados nos pacotes recebidos e enviados. É normal aparecer apenas a recepção quando você está ouvindo. O número em kHz indica o relógio RTP. RED indica redundância.
6. Para validar com o Android, confirme com a outra pessoa se cada lado ouve o outro, se o mudo interrompe a voz e se o vídeo aparece nos dois sentidos. Depois, use o telefone vermelho e confira se a câmera e o microfone pararam. Não compartilhe senhas, tokens, cabeçalhos de conexão ou capturas de tráfego.

Para remover a extensão, saia da conta e selecione **Remover** no gerenciador de extensões.

## Por que há uma extensão

O cliente envia as operações normais do chat por HTTPS ao AltAmino. A conexão ao vivo de presença e de chamadas usa um WebSocket seguro. A [autenticação do serviço](https://github.com/altamino/websocket/blob/7fcd897693325ae655be51d1827d2eea84aeaa68/helpers/middleware.py#L14-L20) exige campos que o [construtor WebSocket do navegador](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket/WebSocket) não permite ao site definir. GitHub Pages não executa a parte local opcional do projeto.

O navegador da pessoa executa a extensão e entrega os campos de sessão na abertura da própria conexão. Nenhum servidor do projeto hospeda logins nem transporta o áudio. Os serviços de autenticação, mensagens e mídia do AltAmino continuam necessários. Em caso de falha na conexão ao vivo, o texto pode continuar por consulta periódica.

- **Chrome** usa [uma regra de sessão](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest) que exige a URL completa, a origem da extensão, a aba e o tipo WebSocket. O canal de limpeza aceita apenas a aba interna. Ele não recebe a senha nem a identificação de sessão.
- **Firefox** usa [um filtro de abertura](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/webRequest/onBeforeSendHeaders) com validação de endereço, documento, aba e tipo. O filtro fornece os campos uma única vez.
- As permissões cobrem o serviço e as mídias do AltAmino, os três endereços seguros de conexão e o site **altamino-web.vercel.app**. O script de integração atua na página principal desse domínio, inclusive nas abas já abertas durante a instalação. Ele sinaliza a presença da extensão e recebe cliques nos botões de abertura. O destino aceita apenas a comunidade, a conversa e a opção de participação. Veja a [política de privacidade](../PRIVACY.md).
- O tráfego de mídia usa o [SDK LiveKit para navegador](https://github.com/livekit/client-sdk-js/tree/v2.26.3) e WebRTC. O aplicativo Android inclui componentes LiveKit e Agora. O [servidor público](https://github.com/altamino/websocket/blob/7fcd897693325ae655be51d1827d2eea84aeaa68/helpers/agora.py) também inclui uma implementação Agora. Uma sala que forneça só uma credencial Agora precisa do aplicativo ou de outra edição compatível. A extensão recusa esse formato e sai da sala.
- O formato de uma nota de voz no chat é uma escolha separada. A implementação do cliente web usa AAC-LC quando o navegador oferece suporte.

## O que foi verificado nesta versão

[Ver a tela do teste local com os formatos de envio e recepção](chamada-local.png)

Os testes de código cobrem as restrições de endereço, a limpeza de permissões temporárias, a sessão e os eventos de chamada com um serviço simulado. Em um teste local de mídia, duas abas se conectaram a uma instância de teste do LiveKit no mesmo computador. Os participantes eram fictícios. O áudio e o vídeo eram sinais sintéticos. As duas abas receberam e enviaram Opus com relógio RTP de 48 kHz e vídeo VP8. O teste de voz também verificou a interrupção da captura no mudo e a retomada depois de religar o microfone. Ao sair, as conexões e as faixas de mídia terminaram.

A conta, as respostas de controle do AltAmino e as APIs de permissão das extensões foram simuladas. O servidor de teste local não faz parte dos arquivos distribuídos. Faltam a instalação em perfis reais de Chrome e Firefox, a autenticação na conexão de produção e uma chamada com outro participante do aplicativo. O resultado de um teste local não determina o codec nem a disponibilidade de uma sala real.
