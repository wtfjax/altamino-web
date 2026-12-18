# Materiais de terceiros

AltAmino Web é um cliente independente. Não é uma versão oficial do AltAmino.

- A imagem em `public/altamino-oficial-pt.png` vem do perfil público da comunidade AltAmino Oficial PT. O ícone `public/altamino.ico` contém a mesma arte em tamanhos para Windows. A extensão usa a entrada de 128 pixels desse ícone.
- A pasta `public/apk/` contém recursos de interface extraídos do aplicativo para compatibilidade visual. A procedência e as somas de verificação estão em [reference/apk-assets.json](reference/apk-assets.json) e [reference/APK-SOURCE.json](reference/APK-SOURCE.json). Nenhum APK está incluído.
- Imagens, marcas e materiais de terceiros continuam sujeitos aos direitos dos respectivos titulares. A licença MIT deste projeto cobre o código original e não concede direitos sobre esses materiais.
- A fonte Roboto conserva sua licença SIL Open Font License na pasta `public/fonts/`.
- As dependências do npm conservam as licenças dos respectivos projetos.
- Os pacotes da extensão incluem em AVISOS.txt as licenças da interface, do cliente LiveKit e das bibliotecas de comunicação. A cópia de [LICENSE do Protocol Buffers](https://github.com/protocolbuffers/protobuf/blob/v25.3/LICENSE) está em `extension/LICENSE-protobuf.txt`.
- O [código público da API do AltAmino](https://github.com/altamino/api/tree/07c5b54e4ea78b3eddce7466cf07d8aadae98d8f) foi consultado como referência dos formatos de dados, dos perfis e das operações da loja. O código do servidor consultado tem licença AGPLv3. O repositório desse servidor não faz parte do pacote.

As cópias de recursos incluídas nas compilações seguem os mesmos termos. O pacote não inclui credenciais de usuários, bancos de usuários, sessões gravadas ou capturas de rede.


A implementação de compatibilidade também consultou a [referência pública da conexão em tempo real](https://github.com/altamino/websocket/tree/7fcd897693325ae655be51d1827d2eea84aeaa68). As constantes do protocolo publicado pelo serviço não identificam contas individuais.

A interface utiliza React, React DOM, Scheduler, Lucide, fflate, @noble/hashes, buffer, base64-js e ieee754. A compilação estática inclui os textos dessas licenças. Os arquivos do aplicativo e suas marcas pertencem aos titulares originais. Confira a autorização deles antes de redistribuir o material ou publicar em lojas de extensões.
