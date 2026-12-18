# Reconstrução visual a partir do APK

## Origem e rastreabilidade

Versão analisada: `com.altamino.amino.master` **3.4.33730**. Os APKs originais permanecem fora do projeto e não foram alterados. `APK-SOURCE.json` registra seus hashes.

- `apk-colors.json`: paleta extraída de `resources.arsc` (login `account_bg=#231075`, voz/ações `amino_green=#00CE7D`). O cabeçalho da comunidade usa `themePack.themeColor` real quando disponível.
- **124 recursos originais** estão registrados em `apk-assets.json`, com caminho no APK, arquivo de destino e SHA-256. A conferência comparou cada arquivo do site aos bytes do recurso dentro do APK.
- `apk-layouts/`: XML Android binário decodificado, com IDs traduzidos pelos nomes de `resources.arsc`.
- `apk-layouts/bubble-render.txt`: instruções de `BubbleService.getBubbleDrawable` extraídas do DEX; referência para escala, espelhamento e nove fatias.
- `public/apk/`: cópias dos ícones, logos, selos de nível e Amino+ efetivamente usados.
- Roboto: fonte do repositório público `google/fonts`, diretório `ofl/roboto`; licença em `public/fonts/OFL.txt`. O APK usa fonte de sistema Android, não inclui Roboto como arquivo próprio.

Não foi necessário presumir que algum repositório de terceiros fosse o aplicativo original. O APK forneceu layouts, recursos e comportamento de renderização; o servidor público AltAmino forneceu os contratos dos dados cosméticos.

## Medidas e comportamentos extraídos

| Referência original | Implementação |
| --- | --- |
| `chat_message_item.xml`: margem interna 6 dp, avatar de 40 dp | Padding e coluna de avatar do chat |
| `user_avatar_layout_mini.xml`: `avatarSizeRatio=0.78` | Retrato ocupa 78% da coluna; moldura ocupa o contêiner |
| `item_chat_message_nickname_layout.xml`: 12 dp, branco, sombra leve | Nick original completo, sem substituir por “Você” |
| `chat_bubble_text.xml`: 15 dp, `#222222` | Texto e formatação Amino B/C/I/U/S sem inserir HTML |
| `chat_actionbar_left.xml`: título e contagem 20 dp, branco, sombra | Cabeçalho sobre o wallpaper, voltar à esquerda, configuração à direita |
| `chat_input_layout_new.xml`: menu, switcher, campo de 14 dp/34 dp | Mesmos ícones e ordem; controle de call mantido junto ao envio conforme pedido |
| `chat_time_item.xml`: 13 dp, padding 22 dp/4 dp | Separadores de horário entre intervalos de conversa |
| `fragment_email_login.xml`: 24 dp, botão 52 dp/16 dp | Formulário de login compacto; removido o landing page inventado |
| `BubbleService`: imagem de origem 320 dpi; espelha recebidas | Nove fatias, escala 0,5 para CSS dp e insets top/right/bottom/left; insets laterais trocados nas recebidas |
| `AvatarFrameConfig.avatarFramePath` | A moldura vem do ZIP, não da capa de catálogo |

## Interface vertical

No computador, a conversa tem largura de até 460 px e o perfil de até 430 px. As imagens conservam as proporções e podem ter as bordas recortadas. Se a capa e o papel de parede do perfil forem iguais, o cliente usa uma única imagem de fundo. A ampliação permite ver a imagem inteira. A tela pequena aproveita o espaço disponível.

O ícone da loja usa `drawer_store.gif` e respeita a preferência por movimento reduzido. A carteira usa `amino_coin_big.png` e `amino_coin_small.png`. Na conversa, `ic_chat_input_voice.png` e `ic_chat_input_tip.png` ficam junto ao campo vazio. Os controles da sala ocupam esse espaço durante chamadas.

## Dados reais usados

- Wallpaper: `thread.extensions.bm[1]`, aplicado ao contêiner inteiro; não substituído pelo ícone do chat.
- Bolha: `thread.chatBubbles[uid]`, configuração e imagens do pacote original.
- Moldura: `author.avatarFrame.resourceUrl` → `config.json` → `avatarFramePath`. Detecta GIF/WebP pelo cabeçalho, mesmo se o arquivo se chamar `.png`.
- Nick: preserva Unicode e aplica as cores/gradientes de `extensions.altaminoNameStyle`.
- Nível: `author.level` determina o selo original correspondente, sem derivar privilégio.
- Amino+: somente `accountMembershipStatus=1` exibe o selo ativo. `membershipStatus` da comunidade não serve como assinatura.
- Insígnias: campos públicos de `extensions.profileBadge`.
- Figurinha recebida: `extensions.sticker.iconV2/icon` e mídia 113. Emojis internos `ndcsticker://e/...` são decodificados como UTF-8.
- Envio: usa `stickerId`, tipo 3 e o endpoint real de mensagens. O serviço continua validando posse e Amino+.
- Seletor: pacotes ativos da própria conta e pacotes compartilhados da comunidade. Não inventa pacotes nem compra/ativa itens.

## Segurança dos pacotes

Proxy autenticado, host fixo `media.altamino.top`, HTTPS, sem redirecionamentos nem credenciais remotas enviadas ao CDN. Download limitado a 8 MB, descompressão a 20 MB e 128 entradas. Nenhum arquivo é extraído no disco. Apenas imagens identificadas pelo cabeçalho são retornadas; SVG/HTML/scripts são descartados. Cache de no máximo 32 MB; carregamento do frontend serializado e deduplicado.

## Verificação real já realizada

Na conta conectada, antes do reinício do backend:

- Viewport do chat: **414 × 854 CSS px**, sem overflow horizontal.
- Wallpaper real decodificado: **576 × 1024 px**.
- Roboto carregada.
- 50 mensagens renderizadas, 37 selos de nível, 18 selos Amino+, 30 nicks com estilo e 9 imagens de figurinha.
- Todos os ícones originais visíveis carregaram.
- Pacotes públicos reais de moldura e bolha baixados e decodificados pelo novo módulo: `frame.png` e `background.png` disponíveis; configuração da bolha contém `zoomPoint=[64,58]`, `contentInsets=[46,42,25,40]`.

Esses números são metadados de renderização, não uma exportação das mensagens. Nenhum texto privado foi salvo como fixture.

## Alcance da interface

A navegação lateral adapta a experiência para computadores. A tela de entrada oferece login por e-mail. Cadastro e recuperação de senha continuam fora do cliente. A apresentação de alguns efeitos animados, símbolos e elementos do chat pode diferir da versão Android.

O site agora inclui o feed, as páginas configuráveis por comunidade e o catálogo de molduras e balões. Consulte [Comunidades, níveis e loja](COMUNIDADES.md) para o que foi verificado no serviço público e o que foi testado com uma conta simulada. Os testes não dependem de publicar uma mensagem ou gastar moedas de uma conta real.
