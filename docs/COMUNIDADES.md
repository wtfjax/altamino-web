# Comunidades, níveis e loja

## O que é configurado por comunidade

A configuração pública define a página inicial, os atalhos, a ordem e os nomes das abas. O cliente compara a navegação enviada pelo AltAmino com a lista de páginas disponíveis e com os módulos habilitados. Uma página desativada, oculta ou com destino desconhecido não vira um atalho sem função. Links externos compatíveis exigem um clique.

A tela de Destaques separa as publicações fixadas, distribui as capas de acordo com o formato escolhido, insere as seções de membros e chats que estiverem habilitadas, carrega destaques anteriores e, se houver feed, exibe as publicações recentes. A página usa as imagens dos posts. Contagens de membros, nomes dos destaques e abas podem mudar conforme a comunidade.

O tema pode incluir cores, logotipo, arte do cabeçalho e fundo. O servidor aceita apenas o pacote de tema indicado pelo AltAmino para a comunidade, confere a origem, limita os tamanhos dos arquivos e entrega as imagens reconhecidas. Quando não há arte disponível, o site usa as cores e a capa que recebeu. O tema geral do site usa a marca azul do Oficial PT.

A tabela de níveis vem da comunidade. A reputação na tela de perfil é a que o AltAmino informou naquele contexto. Quando há limites válidos para o nível atual e o seguinte, a barra mostra o progresso entre esses dois números. Não se calcula o nível de uma comunidade com a tabela de outra. Níveis ocultos ou desativados são omitidos.

## Loja e proteção contra ações repetidas

A carteira e o histórico pertencem à conta. A coleção e a aplicação dos itens usam o contexto selecionado. A loja permite inspecionar o catálogo sem entrar quando a comunidade for aberta. Saldo, extrato, itens pessoais e mudanças de conta exigem sessão.

1. Uma prévia consulta o preço atual, a validade, o plano aplicável e o saldo. O servidor local emite uma confirmação de uso único, válida por dois minutos.
2. Após a confirmação da pessoa, a oferta é consultada novamente. Mudanças de preço, plano aplicável, nome, prazo ou saldo invalidam a operação. O cliente bloqueia operações concorrentes da mesma conta no mesmo servidor local.
3. A compra só é mostrada como concluída quando a resposta registra a posse do item. Se a resposta for inconclusiva, o site orienta a verificar a coleção e a carteira. O cliente não repete a compra automaticamente.
4. A aplicação consulta a posse e o destino. Para todos os chats de uma comunidade, a interface pede uma confirmação específica. A aplicação de uma moldura é local à comunidade selecionada. O cliente confere o estado após a mudança antes de exibir sucesso.

O servidor remoto decide quais operações aceita. Alterações feitas em paralelo no aplicativo Android ou em outro dispositivo podem mudar o resultado de uma consulta.

## Onde fazer manutenção

| Parte | Servidor local | Interface |
| --- | --- | --- |
| Abas, aparência e módulos | `server/community-navigation.js`, `server/community-art.js` | `src/forum/Community.tsx`, `src/forum/community.css` |
| Conteúdo de cada seção | `server/community-sections.js`, `server/forum.js` | `src/forum/Highlights.tsx`, `src/forum/CommunityViews.tsx` |
| Perfil e nível | `server/profiles.js`, `server/forum-model.js`, `server/chat-model.js` | `src/forum/Profile.tsx`, `src/forum/Identity.tsx`, `src/NativePresentation.tsx` |
| Curtida, denúncia e repost com link | `server/forum.js` | `src/forum/Posts.tsx`, `src/forum/PostActions.tsx` |
| Participantes, convites e moedas no chat | `server/chat-tools.js` | `src/RoomTools.tsx` |
| Catálogo, carteira e ações | `server/shop-model.js`, `server/shop.js` | `src/forum/Shop.tsx`, `src/forum/ShopItem.tsx` |

## Verificação da versão 0.5.0

- O feed público da comunidade Oficial PT exibiu foto, apelido, nível, horário e comunidade na primeira página. O coração usa a operação de curtida do serviço. As enquetes conservam os votos nas próprias opções.
- A API de blogs consultada não inclui a criação de um repost nativo. A alternativa **Repostar com link** cria um blog em comunidade pública após uma prévia com crédito e link do original. A confirmação fica vinculada à sessão e à publicação por cinco minutos e só vale uma vez.
- **Marcar para revisão** usa a central de denúncias da comunidade. O cliente exige um motivo, aceita um comentário e avisa que uma denúncia anterior em aberto pode ser atualizada. Ações de escrita foram verificadas com dados fictícios.
- A prévia de perfil aproveita os dados já carregados. A consulta completa de outra pessoa é explícita porque o serviço pode registrar uma visita. A visão global omite o nível e a reputação específicos de uma comunidade.

## Verificação da versão 0.4.0

- Confira as regras de apresentação e de compra com os dados fictícios de `test/community.test.js` e `test/shop.test.js`. O comando `npm.cmd run check` também cobre o restante do cliente e cria os arquivos de produção.
- No serviço público, o Oficial PT abriu com seis abas, três fixados e um evento em destaque. Anime trouxe quatro abas e uma composição diferente. Uma terceira comunidade trouxe Ranking e Pasta compartilhada. Esses resultados são exemplos observados, sem contagens fixadas no código.
- O catálogo retornou 27 molduras e 11 balões no momento da verificação. O teste de navegação por conta, compra, extrato e aplicação foi feito separadamente com dados fictícios, sem alterar contas reais.
- A verificação das larguras de 320, 390, 412 e 1.440 pixels foi feita no navegador. Ela não valida as chamadas com o aplicativo Android.

Referência de protocolo consultada em [AltAmino API](https://github.com/altamino/api/tree/07c5b54e4ea78b3eddce7466cf07d8aadae98d8f).
