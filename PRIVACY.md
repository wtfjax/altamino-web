# Privacidade

O AltAmino Web é um cliente independente que roda no computador. A aplicação não mantém banco de usuários, não grava chamadas e não inclui serviços de análise de uso.

## Site estático e edição portátil

No GitHub Pages, o site mostra as áreas públicas e oferece os pacotes para PC. No HTML aberto pelo PC ou em uma hospedagem HTTPS compatível, o navegador envia o login ao AltAmino por HTTPS. O cliente não grava sua senha. O navegador pode oferecer salvá-la. A sessão fica na memória de um processo isolado da aba, por até oito horas. Sair, recarregar ou fechar a aba termina a sessão do cliente. Cada aba exige seu próprio login.

O site busca novas mensagens periodicamente quando a conversa está visível. Ao chegar ao fim da conversa, a última mensagem pode ser marcada como lida. Os rascunhos do chat ficam na aba. As notas de voz são convertidas no navegador, se ele oferecer suporte. Nessas edições não há chamadas de áudio e vídeo.

## Extensão experimental para PC

O ícone abre o cliente em uma aba própria. A extensão usa um novo login. Ao usar a conta, você envia ao AltAmino os dados de autenticação e as ações que escolhe, como pesquisas, mensagens, publicação de conteúdo e uso da carteira. Não há formulário de pagamento por cartão. A política do próprio serviço rege esses dados.

Em https://altamino-web.vercel.app/ a extensão responde ao teste de disponibilidade da página. Isso permite esconder o convite de instalação. Ao instalar ou atualizar, a extensão procura as abas abertas desse endereço e ativa nelas a mesma integração. Ela não lê campos de login, mensagens nem cookies da página. Não há um marcador permanente de instalação no site.

Ao clicar em **Ouvir** ou **Falar**, o navegador abre a aba da extensão com os identificadores da comunidade e da conversa e a opção escolhida no fragmento do endereço. O navegador pode guardar esse endereço no histórico. A extensão remove o fragmento específico da sala ao abrir os chats após o login. A sessão do site fica separada. A conta da extensão precisa participar da conversa. Você ainda confirma a entrada na chamada e decide quando usar o microfone. O botão de download abre o GitHub, que recebe a solicitação do arquivo.

As permissões cobrem o serviço e as mídias do AltAmino e os três endereços seguros de conexão ao vivo. A extensão usa a identificação da sessão durante a abertura de um WebSocket de sua própria aba. O Chrome aplica uma regra de sessão em memória para uma única URL, aba e origem. O Firefox usa um filtro temporário para o mesmo fim. O cliente pede a remoção ao abrir, desistir ou falhar. Em uma falha do navegador, fechar o navegador por completo encerra eventuais regras de sessão restantes.

Abrir os chats pode conectar a conta ao serviço de presença. Entrar em uma chamada revela sua participação à sala. A transmissão da câmera e do microfone depende dos controles e permissões. A integração experimental usa o serviço de mídia LiveKit indicado pelo AltAmino. O painel de formatos consulta as estatísticas WebRTC da aba e não envia o diagnóstico ao projeto. Nenhum token de acesso deve ser compartilhado para solucionar problemas.

## Preferências e servidor local opcional

- O navegador guarda tema, idioma, modo compacto e até 500 referências de posts salvos nesse perfil do navegador. Essa lista é local e não fica separada por conta. Em um PC compartilhado, remova os salvos ou limpe os dados do site antes de sair.
- Somente no modo iniciado por INICIAR.cmd, a senha passa pelo servidor local para autenticação no AltAmino. O cliente não a grava. Se o navegador oferecer salvar a senha, essa opção é gerenciada pelo navegador.
- Nesse modo, o identificador do AltAmino fica apenas na memória do servidor local. O navegador recebe um identificador aleatório de sessão em um cookie HttpOnly e SameSite Strict. A sessão local dura até oito horas, termina ao sair da conta ou quando o servidor é encerrado. Fechar a aba pode deixar a sessão ativa.
- Se as versões das portas 4318 e 4319 estiverem abertas juntas, cada uma usa seu próprio identificador de sessão. Sair de uma não encerra a outra. O navegador mantém as preferências e os salvos separados por endereço.
- A aplicação processa mensagens e mídia temporariamente. A conversão de áudio ocorre na memória com cache limitado por sessão, descartado ao sair. O navegador pode armazenar imagens e outros arquivos conforme as próprias configurações.

## O que vai para o AltAmino

O site consulta o AltAmino para ler comunidades, perfis, posts, conversas, itens, saldo e extrato conforme as permissões da conta. Imagens, mídias e chamadas podem usar servidores de terceiros indicados pelo serviço. Esses provedores podem processar dados técnicos como o endereço IP.

Ao publicar, curtir, comentar, enviar mensagens, convidar pessoas ou participar de uma comunidade, você usa a conta real. Sair do cliente ou limpar os dados locais não desfaz essas ações no AltAmino.

- **Perfis.** A prévia usa dados disponíveis. Abrir o perfil completo da comunidade ou o global pode registrar uma visita em cada um.
- **Reposts e revisão.** A prévia de um repost pede ao serviço um link do original. A confirmação cria um blog com crédito ao autor. Uma denúncia confirmada envia o motivo e os detalhes à moderação da comunidade.
- **Áudio.** A prévia da gravação fica no navegador. Na edição com servidor local, ao enviar, o servidor converte a gravação na memória e encaminha o áudio ao AltAmino. Em chamadas, o serviço de mídia recebe o áudio ou o vídeo quando você liga o dispositivo correspondente.
- **Moedas e cosméticos.** Compras e envios ao anfitrião descontam Amino Coins do saldo compartilhado. A aplicação de um balão em todos os chats de uma comunidade pode substituir as escolhas individuais.

## Cuidados

Use o endereço local em um computador de confiança. Evite expor a porta do servidor na internet. Não compartilhe cookies, senhas, tokens, arquivos de configuração privados ou registros com conversas. A política e os prazos de retenção do AltAmino e dos fornecedores de mídia são definidos por eles.
