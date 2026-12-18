# Interface de chamadas

## Controles na conversa

- Abrir a conversa mostra a chamada disponível. **Entrar** conecta como ouvinte. O microfone e a câmera permanecem desligados.
- O ouvinte pode pedir para falar ou confirmar a participação quando a sala permite. Quando há fila, o botão também permite cancelar o pedido. A promoção mantém o microfone desligado até a pessoa ligá-lo.
- O botão **Convidar membro** lista os participantes da conversa. A pessoa escolhe um nome e confirma antes do envio. A opção fica indisponível para quem já está na chamada.
- O botão vermelho desliga. Os três pontos da faixa abrem a sala completa. O controle de minimizar devolve a conversa com o mesmo papel de parede.
- No computador, o painel de detalhes exibe as informações da conversa. Em telas pequenas, a engrenagem abre esse painel sobre a conversa.

## Referência visual

Os arquivos de referência do APK Android estão em [apk-layouts](apk-layouts/). A leitura incluiu `fragment_voice_chat.xml`, `sr_live_user_container.xml`, `sr_recycler_presenter_item.xml`, `item_voice_presenter_cell.xml`, `item_voice_presenter_cell_pair.xml`, `user_avatar_layout_mini_nobadge.xml` e `chat_input_layout_right_bottons.xml`. As medidas estão em [apk-call-dimens.json](apk-call-dimens.json) e os recursos em [apk-assets.json](apk-assets.json).

| Elemento | Referência do aplicativo |
| --- | --- |
| Faixa superior | Altura de 64 dp, miniaturas de 34 dp na faixa de 44 dp e ponto verde de 8 dp |
| Anfitrião | Sinalização `isHost` entre os apresentadores, com o organizador do chat como alternativa |
| Participantes | A linha superior reúne apresentadores e ouvintes, sem repetir o anfitrião já destacado |
| Grade de voz | Três colunas com 31,6% da largura útil, altura de 85% da coluna e retrato de 55% da célula |
| Entrada e pedido de voz | `ic_rtc_join_audio` e `ic_rtc_request_join_audio` |
| Microfone e mudo | `ic_rtc_bottom_mute`, `ic_rtc_bottom_mute_checked` e selo `ic_voice_muted` |
| Convite e saída | `ic_rtc_invite` e `ic_chat_input_end_button` |

## Sinal de fala

A borda verde usa `#98FF27`. Dois pulsos em `#46C635` se alternam em um ciclo de 3,5 segundos com defasagem de 1,75 segundo, seguindo a temporização encontrada em `CircleRippleView`. O navegador adapta as medidas ao tamanho disponível. A preferência por movimento reduzido mantém apenas a borda.

O destaque depende dos eventos de fala da conexão de mídia. Silêncio, microfone desligado, saída e desconexão removem o verde. O cliente identifica as pessoas pelo usuário ou pelo identificador da conexão. A interface apresenta o estado de mudo quando há informação correspondente.

## O que foi testado

Os testes automáticos cobrem a composição da lista, a identificação do anfitrião e os estados de fala, mudo e desconexão. No navegador, uma sala local simulou a entrada, a promoção com e sem aprovação, o cancelamento, a mudança de estado do microfone, a indicação de fala, o convite e a saída. Os controles também foram examinados em telas de 320 e 390 pixels de largura.

Os arquivos originais de ícones foram conferidos byte a byte. A animação foi recriada em CSS. Não houve comparação lado a lado com um aparelho, chamada com outra pessoa ou teste de áudio e vídeo entre navegador e Android nesta versão.
