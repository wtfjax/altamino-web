# Privacidade

O AltAmino Web é um cliente independente que roda no computador. A aplicação não mantém banco de usuários, não grava chamadas e não inclui serviços de análise de uso.

## O que fica no computador

- O navegador guarda tema, idioma, modo compacto e até 500 referências de posts salvos nesse perfil do navegador. Essa lista é local e não fica separada por conta. Em um PC compartilhado, remova os salvos ou limpe os dados do site antes de sair.
- A senha passa pelo servidor local para autenticação no AltAmino. O cliente não a grava. Se o navegador oferecer salvar a senha, essa opção é gerenciada pelo navegador.
- O identificador do AltAmino fica apenas na memória do servidor local. O navegador recebe um identificador aleatório de sessão em um cookie HttpOnly e SameSite Strict. A sessão local dura até oito horas, termina ao sair da conta ou quando o servidor é encerrado. Fechar a aba pode deixar a sessão ativa.
- Se as versões das portas 4318 e 4319 estiverem abertas juntas, cada uma usa seu próprio identificador de sessão. Sair de uma não encerra a outra. O navegador mantém as preferências e os salvos separados por endereço.
- A aplicação processa mensagens e mídia temporariamente. A conversão de áudio ocorre na memória com cache limitado por sessão, descartado ao sair. O navegador pode armazenar imagens e outros arquivos conforme as próprias configurações.

## O que vai para o AltAmino

O site consulta o AltAmino para ler comunidades, perfis, posts, conversas, itens, saldo e extrato conforme as permissões da conta. Imagens, mídias e chamadas podem usar servidores de terceiros indicados pelo serviço. Esses provedores podem processar dados técnicos como o endereço IP.

Ao publicar, curtir, comentar, enviar mensagens, convidar pessoas ou participar de uma comunidade, você usa a conta real. Sair do cliente ou limpar os dados locais não desfaz essas ações no AltAmino.

- **Perfis.** A prévia usa dados disponíveis. Abrir o perfil completo da comunidade ou o global pode registrar uma visita em cada um.
- **Reposts e revisão.** A prévia de um repost pede ao serviço um link do original. A confirmação cria um blog com crédito ao autor. Uma denúncia confirmada envia o motivo e os detalhes à moderação da comunidade.
- **Áudio.** A prévia da gravação fica no navegador. Ao enviar, o servidor local converte a gravação na memória e encaminha o áudio ao AltAmino. Em chamadas, o serviço de mídia recebe o áudio ou o vídeo quando você liga o dispositivo correspondente.
- **Moedas e cosméticos.** Compras e envios ao anfitrião descontam Amino Coins do saldo compartilhado. A aplicação de um balão em todos os chats de uma comunidade pode substituir as escolhas individuais.

## Cuidados

Use o endereço local em um computador de confiança. Evite expor a porta do servidor na internet. Não compartilhe cookies, senhas, tokens, arquivos de configuração privados ou registros com conversas. A política e os prazos de retenção do AltAmino e dos fornecedores de mídia são definidos por eles.
