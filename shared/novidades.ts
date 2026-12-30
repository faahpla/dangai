/**
 * O QUE MUDOU, versao por versao, do jeito que quem usa entende.
 *
 * Aparece numa janelinha na primeira vez que o Dangai abre depois de
 * atualizar (src/components/Novidades.tsx). Antes, a versao nova chegava e
 * ninguem sabia o que tinha de diferente.
 *
 * TODA VERSAO PUBLICADA TEM UMA ENTRADA AQUI, a mais nova em cima -- o teste
 * (scripts/teste/v-novidades.ts) confere que a do package.json esta na lista,
 * e o GitHub nao publica sem ele passar. Versao sem nada visivel (so conserto
 * por dentro) entra com `itens: []`: a janelinha nao abre por ela.
 *
 * Escreva para quem usa: o que muda na tela, sem nome de arquivo nem jargao.
 */

export interface Novidade {
  versao: string
  itens: readonly string[]
}

export const NOVIDADES: readonly Novidade[] = [
  {
    versao: '2.33.0',
    itens: [
      'Parallax: numa página de mangá, arte, capa ou quadro parado, o personagem se descola do fundo e os dois andam em ritmos diferentes. Fica no painel do Bloco, com ligar, direção e força, e nunca mostra a borda da imagem.',
      'Desenho animado feito pelo Claude: ele escreve a animação, o Dangai grava e ela entra na linha do tempo como um clipe comum, com cada momento preso na palavra que você fala. Se a fala mudar, o clipe avisa e o botão “Regravar” refaz.',
      'O Claude edita sem fechar o projeto: transições, câmera, tela dividida, sons que batem na palavra e imagens por cima, tudo de uma vez, e um Ctrl+Z desfaz o pedido inteiro. Ele também vê o vídeo como vai sair, sem mexer na sua tela.',
      'Seu rosto em tela cheia já entra aproximado: sem espaço vazio em cima, com o queixo acima da legenda e as mãos e o microfone na tela. Em projeto antigo, clique em “Enquadrar sozinho”.',
      'Vídeo em pé com menos de 61 segundos: a etapa de Áudio avisa ao lado da velocidade e diz até quantos por cento dá para acelerar. O Conferir também avisa.',
    ],
  },
  {
    versao: '2.32.0',
    itens: [
      'Alerta de spoiler (menu Explicar): quando o assunto passa do anime, a tinta cobre a tela, o vídeo vira página de mangá, ainda andando, e o SPOILER bate por cima com som. Vale para o anime, para você e para a tela dividida, em pé ou deitado.',
      'O alerta escreve sozinho o capítulo que você fala ali perto, e pode deixar um selo pequeno no canto enquanto durar o assunto. A palavra, a cor, a altura e o som você muda no painel.',
      'Transições com miniatura de verdade: paradas, mostram as duas cenas nítidas; com o mouse em cima, a transição toca com as suas cenas. As setas do Pan, do Desliza e do Zoom ficam dentro do cartão.',
      'Desfazer (Ctrl+Z) um clipe que acabou de entrar não deixa mais o painel vazio.',
    ],
  },
  {
    versao: '2.31.0',
    itens: [
      'O render não trava mais o computador: glitch e zoom com a camada de cor por cima gastavam memória demais. Agora saem leves, com a mesma imagem. E, se um pedaço parar no meio, o Dangai percebe e refaz sozinho, em vez de ficar preso no mesmo número.',
      'Transição de papel: o rasgo vai de ponta a ponta, sem a faixa que aparecia em cima e embaixo.',
      'Personagem recortado nunca mais aparece com a cabeça ou o corpo cortado reto no meio da tela: o lado que o anime corta sai sempre pela borda. Projeto antigo se ajusta ao abrir.',
      'Deixar a cena falar (menu Pausa): a narração para e o anime toca sozinho, com o som e a legenda dele.',
      'Parar a música (tecla P): silêncio da agulha até a frase acabar. A música volta sozinha, ainda casada com os cortes.',
      'Texto na palavra (menu Texto): Gigante enche a tela na hora em que a palavra é dita, Brilho acende a frase junto com a voz, e Frase no preto e Máquina são para os momentos de peso.',
      'Menu Explicar: o Quadro da lista mostra os itens do vídeo e acende um por um, e a Página de explicação mostra os poderes, quem se liga com quem ou a conta na tela, cada item na hora em que você fala.',
      'Aba Vídeo: o Equilíbrio avisa quando tem arte demais, som demais ou cena parada, e os capítulos do YouTube saem prontos para copiar.',
    ],
  },
  {
    versao: '2.30.0',
    itens: [
      'Tela de edição redesenhada: os assuntos (Bloco, Legendas, Estilo, Transição, Sons e Vídeo) ficam numa barra ao lado, e cada painel usa a largura toda, sem buraco e sem rolar. Em Configurações > Aparência você escolhe os botões com ícone e nome ou só com o ícone.',
      'Biblioteca nova: as séries viram capas. Abra uma, escolha a temporada e clique no número do episódio (ou do capítulo do mangá). “Continuar” guarda as últimas que você abriu, e a busca acha pelo nome, pelo personagem ou por “s01e42”.',
      'Bloco, legenda e voz começam juntos: o corte e a legenda caem no ponto em que o som da palavra sobe. Em projeto antigo, abra Legendas e clique em “Sincronizar com a narração”.',
      'Passar quadro a quadro mostra sempre o quadro certo.',
      'Transições: glitch e papel rasgado, e zoom que entra e que sai refeitos.',
      'Entrada da legenda com curva de verdade: clique na linha para criar um ponto, arraste e puxe as alças. O projeto novo já nasce com a última pontuação que você usou.',
      'Cor certa no vídeo pronto: o vermelho e o rosa saíam um pouco alaranjados no arquivo. Agora ele sai com a mesma cor da prévia.',
      'Conferir, no alto da tela: antes de renderizar, o Dangai olha o vídeo e aponta rosto em close demais, barra preta, personagem cortado pela borda, cena repetida, som mais alto que a voz e som fora do corte. Clique no aviso e ele leva até a cena. Nos sons, o “Arrumar” resolve sozinho.',
      'Biblioteca: cena em close e cena com barra preta aparecem marcadas, e o botão “Sem close” tira os closes da lista.',
      'Enquadramento automático melhor: o Dangai acha a cabeça do personagem mesmo de lado ou de longe e, quando a frase cita alguém, a cena se centra nessa pessoa.',
      'Imagem e clipe que já vêm em pé (9:16) e “Imagem inteira” agora também se mexem com o mouse na prévia. O zoom sobe só o necessário, e nunca abre barra preta.',
      'Som que encaixa sozinho: solte um efeito perto de um corte e a batida dele cai no corte. Se ele cobrir a voz, o volume desce. Para soltar livre, desligue o ímã.',
      'Cortar silêncios: a respiração e o estalo de boca no meio da pausa não enganam mais, e as pausas saem inteiras.',
      'A voz não cai mais de volume no fim da frase.',
      'Legenda: “a”, “o”, “de”, “que”, “me” e outras palavrinhas não ficam mais sozinhas na tela; elas vão junto com a palavra seguinte. Em projeto antigo, clique em “Refazer” no painel de Legenda.',
      'Cortar episódios: o nome do arquivo é lido direito (“E06” não vira mais episódio 1), e o Dangai avisa antes de cortar por cima de um episódio que já existe.',
    ],
  },
  {
    versao: '2.29.0',
    itens: [
      'Vídeo com você: a legenda não fica mais um instante no lugar errado quando a tela troca (só você, dividida, só anime). Cada palavra já aparece no lugar da tela em que ela fica.',
    ],
  },
  {
    versao: '2.28.0',
    itens: [
      'Gravação que já vem tratada: o “Pular” da etapa de Áudio agora usa o som exatamente como você deixou (estéreo, mesmo volume, sem efeito nenhum e a 100%) e leva direto para o roteiro.',
      'Marque “Sempre”, ao lado do Pular, e toda gravação que você soltar já pula a etapa de Áudio sozinha. A mesma escolha fica em Configurações > Sons. Para tratar o som de um vídeo, é só clicar em “Áudio” na barra de cima.',
    ],
  },
  {
    versao: '2.27.0',
    itens: [
      'Painel do bloco em abas, sem rolar: Quadro (quem aparece, enquadramento e zoom), Movimento (câmera livre, ritmo e velocidade) e Efeitos. Um assunto por vez, e a aba continua a mesma quando você passa para outro bloco. Textos, motions, imagens e camadas de ajuste também ganharam as abas deles.',
      '“Você no vídeo todo” (zoom nos cortes, jeito da troca, espelhar e legenda que desvia) agora fica na aba Vídeo.',
      'O upscale não perde mais tempo com a cena do anime nos blocos em que só você aparece.',
      'Gravação do celular abre na hora: vídeo longo e pesado do iPhone aparece na tela em poucos segundos, sem ficar “lendo” para sempre. Na etapa de Áudio já dá para ouvir e cortar com o som original enquanto a IA limpa a voz.',
      'O “Pronto” da etapa de Áudio não prende mais: você segue para o roteiro e as cenas, e o vídeo do seu rosto é cortado por trás, com a porcentagem na tela. Só a montagem espera ele terminar.',
      'Soltou a gravação do celular como vídeo pronto? O Dangai pergunta se é você falando, e abre na etapa certa.',
      'A legenda sincroniza mais rápido em computador com processador de muitos núcleos.',
    ],
  },
  {
    versao: '2.26.0',
    itens: [
      'Você, a tela dividida e o anime, na hora: três botões embaixo da prévia (ou as teclas 1, 2 e 3). Aperte com o vídeo tocando, como numa mesa de corte: a tela muda dali em diante, e a troca cai no começo da palavra. Serve também em tela cheia.',
      'Faixa “Tela” na linha do tempo: mostra quem está na tela no vídeo inteiro. Arraste a divisa para a troca acontecer antes ou depois. Um trecho listrado quer dizer que falta escolher a cena: clique nele e a Biblioteca abre.',
      'Sugerir (a varinha da faixa “Tela”): o Dangai lê a sua fala e monta uma primeira dinâmica entre você, a tela dividida e o anime. Não gostou? Um Ctrl+Z volta tudo.',
      'Motion mais simples: ficaram seis leves, em que a cena abre espaço para o texto e o vídeo não para (Nome por trás, Repare aqui, Número que empurra, Próximo da lista, Lombada e Palavra janela), e quatro para um momento especial. O resto saiu da lista; projeto antigo que usa continua igual.',
      'Com a tela dividida, a legenda acompanha a divisão quando um motion mexe na cena.',
      'O círculo de apontar agora é pincelada de tinta, que engrossa, falha e seca no fim.',
      'Equilíbrio: na janela de Motion, uma linha com o vídeo inteiro mostra onde há coisa demais. “Deixar leve” troca pela versão leve com o mesmo texto. Em Sugestões, o Dangai aponta onde a sua fala pede um nome, um número ou um capítulo. Nada entra sozinho.',
      'Área do TikTok, do Reels e do Shorts na prévia: os botões, a descrição e o que fica coberto. Aperte A para trocar de app, ou use o botão do celular embaixo da prévia. Se a legenda ou um texto ficar atrás dos botões, ele avisa. Não sai no vídeo, e os lugares são aproximados.',
    ],
  },
  {
    versao: '2.25.0',
    itens: [
      'Cartazes: no botão “Motion” (ou Shift+T), cinco páginas de pôster feitas com a cena da agulha. Pôster (o nome gigante atrás do personagem), Perfil (preto e branco, com três retratos), Spray na cena (o nome é pintado na parede, por trás dele), Olhar e Retrato (minimalistas, com a página quase vazia). A página pode ser clara ou escura.',
      'Cenas de anime: oito desenhos com impacto de luta. A cena congela e vira desenho junto com a letra: Entrada do personagem, Golpe, Página de mangá, Palavra gigante, Duelo, Número da lista, Cartão de episódio e Balão de fala. As amostras já mostram a sua cena.',
      'Três letras próprias do Dangai: a de anime, a alta de pôster (que estica sem engordar) e a de spray, pintada risco por risco.',
      'Em japonês: o nome sai em katakana, e o kanji vem do que você fala ali (“o rei dos piratas” vira 海賊王). Há uma lista de palavras com o que cada uma quer dizer; dá para trocar ou tirar.',
      'O personagem sai do fundo e passa na frente da letra. Para isso o Dangai baixa uma vez um recortador feito para anime (176 MB, pelo botão “Baixar” na lista de Motion). Sem ele, a cena entra inteira.',
      'No painel: troque a cena pela da agulha, ande alguns quadros atrás da melhor pose, clique no rosto para a letra não tampar, aproxime a foto e escolha as cores (da cena ou prontas).',
      'Os motions de antes continuam mais embaixo, em “Texto por cima da cena”.',
    ],
  },
  {
    versao: '2.24.0',
    itens: [
      'O seu rosto no vídeo: na tela inicial, “Começar com o meu rosto” (ou solte na etapa de Áudio o vídeo em que você fala). Você corta a fala e a imagem corta junto, com a mesma velocidade e os mesmos efeitos na voz. Microfone separado da câmera também serve: o app acerta os dois pela voz.',
      'Você e o anime na mesma tela: nas Cenas, cada frase tem o seu jeito — só você, só o anime, você em cima, embaixo, à esquerda, à direita ou numa janelinha. Frase sem cena mostra você na tela inteira. No editor, dá para mudar bloco por bloco e arrastar na prévia para enquadrar você ou o anime.',
      'Ao lado do rosto: os cortes da fala ganham uma leve aproximação para disfarçar o pulo, a legenda sai de cima de você, e o motion novo já nasce num lugar que não tampa o seu rosto.',
      'Motion com estilos: Limpo, Mangá, Recorte, Impresso, Revista, Anotado e Dossiê, cada um com a sua letra, a sua entrada e o seu desenho. Em “Variar”, cada motion sai diferente dos últimos. Dá para misturar tudo no painel.',
      'Motion junto com a voz: “Escrever o que eu falo aqui” põe a sua fala no motion, e cada palavra aparece na hora em que você diz. A cor de destaque pode sair da cena que está atrás.',
      'Cenas de motion: botão “Motion” na linha do tempo (ou Shift+T). São nove, já animadas: ficha do personagem, título, número que roda, citação, versus, lugar e data, posição da lista, lista e capítulo. Passe o mouse para ver cada uma, clique e digite. As cores, a letra e o ritmo que você escolher viram os do próximo.',
      'Print como cartão: escolha um print na V1/V2 e clique em “Transformar em cartão”. Ele ganha cantos redondos, sombra, perspectiva e um balanço lento, com o vídeo desfocado atrás.',
      'Apontar, nos Efeitos: marca-texto que corre linha por linha, círculo, sublinhado e holofote, na hora que você marcar. “Ajustar no vídeo” mostra a área em cima da prévia: arraste e puxe os cantos. Serve também para o desfoque, o mosaico e a tarja.',
      'Climas de cinema: Cinema, Memória, Tensão, Sonho e Impacto, no vídeo todo ou só numa cena. É uma camada de ajuste com vinheta, glow, franja, câmera na mão, luz e barras, cada um com o seu controle.',
      'A legenda sai enquanto um motion ou um cartão está na tela e volta depois. Dá para desligar no painel do clipe.',
      'Rastro de movimento: num clipe animado com quadros-chave, o que anda rápido borra na direção em que anda.',
    ],
  },
  {
    versao: '2.23.0',
    itens: [
      'Tela inicial: o corte de cenas ganhou um cartão próprio, “Corte de Cenas” — episódios, filmes e séries, baixar B-roll por link e o Acervo. Soltar os vídeos em cima dele já põe na fila para cortar. O Mangá virou uma linha discreta embaixo dos cartões.',
      '“Trocar cena” no editor abre a Biblioteca direto no episódio de onde o clipe veio, com ele aceso — é só clicar na cena nova.',
      'Projetos recentes não aparecem mais repetidos: o mesmo projeto aberto de dois jeitos virava dois cartões. A lista se arruma sozinha.',
      'Acervo: um episódio “sem a pasta no disco” agora tem o botão “Tirar do histórico”. Serve para o registro velho de um episódio que foi cortado de novo noutra pasta — sai só o registro, nada do disco.',
    ],
  },
  {
    versao: '2.22.1',
    itens: [
      'Upscale: clipe em 4K saía torto, em diagonal, no vídeo renderizado. Corrigido — e o clipe que já é mais nítido que o vídeo final (4K) nem passa mais pelo upscale, então não fica mais minutos “parado” nele.',
      'O upscale agora fica guardado: renderizar de novo, mesmo depois de fechar o Dangai ou atualizar, reaproveita as cenas já melhoradas. O que ficar 3 semanas sem uso sai sozinho.',
      'Estilo da legenda: o que você escolher (pontuação, cor, fonte, tamanho, contorno...) vira o padrão de verdade. Antes, abrir um projeto antigo e depois começar um vídeo novo trazia o estilo do antigo.',
    ],
  },
  {
    versao: '2.22.0',
    itens: [
      'Grão de filme: botão “Grão” na barra de cima (e na aba Vídeo). Liga, escolhe um estilo pronto (Sutil, Filme ou Forte), a intensidade e o tamanho do grão. Vale para o vídeo inteiro, por baixo da legenda e da marca, e o próximo projeto já nasce com o mesmo grão. Na prévia pequena ele quase some: confira em tela cheia (F).',
      'Abas no meio do editor: Vídeo, o que está escolhido (ex.: “Bloco 5” ou “Clipe · V2”), Legendas e Bins. A aba Vídeo junta o grão, a lista de marcadores (clique leva a agulha), o resumo do vídeo e os atalhos. A fila de cenas ficou escondida — um clique em “Mostrar a fila de cenas” abre.',
      'Enquadrar pela prévia: com um bloco escolhido, arraste a imagem na prévia grande para enquadrar e use a roda do mouse para o zoom do bloco (Shift anda reto).',
      'Velocidade também nos clipes das faixas V1/V2 (0,25x a 4x), no painel do clipe. O som que estiver na faixa de áudio continua em 1x.',
      'Cadeado e olho em cada faixa: faixa trancada não deixa escolher nem arrastar nada nela (fica listrada); o olho esconde a faixa de vídeo.',
      'Linha do tempo: mais alta, zoom com lupa e porcentagem, e o botão “Caber tudo” (Shift+Z) que mostra o vídeo inteiro com todas as faixas. O play e o relógio ficam só embaixo da prévia.',
      'Avisos juntos por tipo: em vez de “198 avisos”, uma linha como “Blocos curtos · 198”, que abre a lista. Os que estragam o vídeo aparecem em destaque.',
      'Rodapé mais fino e útil: “Salvo há 12 s”, o nome do projeto e o último vídeo renderizado. Marcadores novos nascem azuis e a linha deles pelas faixas é tracejada, para não confundir com a agulha.',
    ],
  },
  {
    versao: '2.21.0',
    itens: [
      'Texto livre, como no CapCut: aperte T (ou o botão “Texto” na linha do tempo) e um texto nasce na agulha, já pronto para digitar. Escolha a fonte (inclusive as do PC), tamanho, cor, contorno, sombra, tarja de fundo, alinhamento e maiúsculas. Tem estilos prontos (Clássico, Destaque, Tarja preta, Tarja branca, Alerta) e animação de entrada: digitando, palavra por palavra ou pop. Arraste, gire e anime o texto na prévia como qualquer clipe.',
      'Velocidade do bloco: no painel do bloco, “Velocidade” de 0,25x a 4x — câmera lenta ou acelerado. O bloco mostra o selo (ex.: 0,5x) na linha do tempo, e o vídeo sai igual à prévia. Vale para os blocos de cena; os clipes das faixas V1/V2 continuam em 1x.',
      'Marcadores: aperte M para marcar onde a agulha está (M de novo no mesmo lugar tira). A bandeirinha aparece na régua: clique leva a agulha até ela, arrastar muda o lugar, dois cliques abrem uma nota e a cor. Shift+↑ e Shift+↓ pulam de um marcador para o outro, e o ímã gruda neles. Ficam salvos no projeto e não aparecem no vídeo.',
      'Long Form: a prévia ficou bem maior — ocupa todo o espaço ao lado dos painéis, e dá para puxar a divisória entre os dois para o tamanho que quiser.',
      'Barra embaixo da prévia: tamanho do vídeo, voltar/avançar quadro e corte, play, zoom da prévia e tela cheia. E as guias: área do app (onde o título e os botões do Shorts/TikTok cobrem o vídeo), margens de segurança no horizontal, grade dos terços e cruz do centro.',
    ],
  },
  {
    versao: '2.20.0',
    itens: [
      'Render bem mais rápido: o vídeo é desenhado em pedaços, vários ao mesmo tempo. Medido aqui: um Short de 33 s caiu de 38 s para 18 s, e um Long Form de 10 min de 20 min para 7 min. Vale também depois do upscale.',
      'O som do vídeo é mixado enquanto a imagem é desenhada, e não mais depois.',
      'Se o jeito novo der qualquer problema num vídeo, o Dangai renderiza sozinho do jeito antigo — o vídeo sai de qualquer forma.',
      'Long Form: abrir um projeto de 10 min leva segundos (antes, minutos), a prévia toca sem travar, e a legenda e o estilo dela aparecem na barra de baixo também no formato horizontal. O arquivo sai como “-long.mp4”.',
    ],
  },
  {
    versao: '2.19.0',
    itens: [
      'Pausa para meme: na linha do tempo, “Pausa p/ meme”. Põe a agulha onde quer, escolhe o meme e o trecho dele (começo e fim). A narração para ali, o meme toca por cima com o som dele, e o vídeo volta de onde parou.',
      'Na pausa, legendas, cenas, sons e inserts que vêm depois andam junto — nada sai de sincronia. A música e o que estava tocando no ponto pausam e voltam de onde pararam. Tudo é um Ctrl+Z só.',
      'Shift anda reto de verdade: o lado (horizontal ou vertical) é escolhido uma vez no começo do arraste e não troca no meio, e soltar o Shift não dá pulo.',
    ],
  },
  {
    versao: '2.18.9',
    itens: [
      'Claude (MCP): gasta bem menos token. As respostas vêm mais curtas (o caminho de cada clipe aparece uma vez só, a lista de cenas caiu pela metade) e o Claude troca as cenas de todas as frases do Gerar recap num pedido só, em vez de um por frase.',
      'Claude (MCP): a lista de cenas agora traz a fala de cada cena, a imagem das cenas (ver_cenas) chega maior e mais nítida para o Claude, e o conferir vem agrupado com os ERROS primeiro.',
      'Claude (MCP): mover um som para a faixa "A3" pelo Claude dava erro e não gravava. Agora funciona.',
    ],
  },
  {
    versao: '2.18.8',
    itens: [
      'Segure Shift enquanto arrasta para andar reto: só na horizontal ou só na vertical. Vale no Enquadramento do bloco, no retângulo do zoom, na câmera livre e no insert arrastado na prévia.',
    ],
  },
  {
    versao: '2.18.7',
    itens: [
      'Thumbnail: novo controle "Entre linhas" (aba do texto, logo abaixo do Tamanho). A palavra com Ç ou Ã abria um espaço maior entre as linhas e não dava para mexer; agora você aproxima ou afasta as duas linhas, e no negativo dá para encostar uma palavra na outra.',
      'Editor: aperte L para ver o preview em 2x (aparece "2x" no canto do vídeo); L de novo volta a 1x. A narração, a música e os sons vão junto. O vídeo renderizado não muda. Dá para trocar a tecla em Configurações > Atalhos.',
      'Claude (MCP): a imagem das cenas (ver_cenas) agora mostra certo a cena que tem zoom fixo junto com câmera livre.',
    ],
  },
  {
    versao: '2.18.6',
    itens: [
      'Cortar episódios: o Dangai corta sempre como anime. Depois de cortar um filme no AnCut HUB, ele deixava gravado o modo “pessoas reais”, e o episódio dava erro (“matmul… 768 is different from 512”) e o batismo vinha sem sugestões.',
    ],
  },
  {
    versao: '2.18.5',
    itens: [
      'Cortar episódios: arquivo com outro nome do mesmo anime (“Black Clover (TV) - 115”) agora entra no anime que você já batizou naquela pasta — com as sugestões de nome no batismo e o reconhecimento dos personagens que você já tem. Antes virava um anime novo, sem ninguém.',
    ],
  },
  {
    versao: '2.18.4',
    itens: [
      'Atualizar espera o corte: com um episódio cortando ou esperando você batizar os personagens, o Dangai não atualiza (antes fechava e o corte se perdia).',
    ],
  },
  {
    versao: '2.18.3',
    itens: [
      'Cortar episódios: o episódio de anime nunca mais vai para a pasta de filmes. Se o AnCut HUB trocar a pasta dos animes pela dos filmes (ele faz isso ao cortar um filme), o Dangai corta na pasta da Biblioteca e corrige a configuração sozinho.',
    ],
  },
  {
    versao: '2.18.2',
    itens: [
      'IA (Gemini): no modo automático, o Dangai agora também usa o Gemini 4 Hydrogen, o modelo novo e grátis do Google. Os modelos Flash andam lotados ("demorou demais", "instável"), e o automático só tentava eles. Se o Hydrogen também estiver lotado, ele volta para os Flash como antes. Os Gemini 4 pagos nunca são escolhidos sozinhos.',
    ],
  },
  {
    versao: '2.18.1',
    itens: [
      'Gerar recap, aba Cenas: a sugestão volta a saber de onde cada frase vem. O Gemini andava falhando ao ligar o seu roteiro ao episódio ("demorou demais"), e as frases ficavam sem momento: as sugestões saíam aleatórias e o "Perto deste momento" vazio. Agora, quando o Gemini não liga, o Dangai liga sozinho as frases que citam algo claro do episódio (nomes e palavras das falas), sem IA e sem custo. As outras continuam como antes.',
    ],
  },
  {
    versao: '2.18.0',
    itens: [
      'Claude (MCP): "conferir" passa o checklist de edição no projeto aberto e diz o problema de cada cena, com número: clipe repetido, cena que congela no fim, close em tela cheia sem grid, grid com a mesma pessoa em cima e embaixo, cenas vizinhas parecidas, cena longa parada, gancho lento ou picotado, seta sem Ping, música trocando demais e efeito sonoro baixo ou alto demais perto da voz.',
      'Claude (MCP): "dividir_cena" parte uma cena em duas no segundo ou na palavra (a segunda parte pode já entrar com outro clipe), sem mexer no .dangai à mão.',
      'Claude (MCP): música e efeitos pelo "editar": trocar a música mantendo o lugar, entrar num ponto da faixa, tocar só um pedaço, fades, ducking e dividir uma música em duas com volumes diferentes.',
      'Claude (MCP): o "ver_cenas" mostra as duas metades do grid, e a busca na Biblioteca diz o quanto cada cena é animada (e ordena pelas mais animadas).',
    ],
  },
  {
    versao: '2.17.1',
    itens: [
      'Thumbnail, divisor "Brilho dentro": o "Brilho fora" agora chega no mesmo nível do "Rasgo com brilho" (o mesmo halo largo, na mesma cor). 100 no Brilho fora = o Rasgo com brilho em 100. Quem usava o Brilho fora baixinho vai ver o halo mais forte: baixe o valor se passar do ponto.',
    ],
  },
  {
    versao: '2.17.0',
    itens: [
      'Marca d’água por canal: em Configurações → Marca d’água, cadastre o PNG de cada canal (do tamanho do vídeo, com a marca já no lugar), o modo (Overlay, Normal, Luz suave...) e a força.',
      'No editor, o botão “Marca” (ao lado de Bins) escolhe a marca do vídeo. Ela vai por cima de tudo, legenda inclusive, e o próximo vídeo já começa com a última que você usou.',
    ],
  },
  {
    versao: '2.16.2',
    itens: [
      'Gerar recap, aba Cenas: episódios extras. Em "+ Episódios extras" você marca outros episódios que o Dangai já abriu (os do mesmo anime aparecem primeiro), e no seletor "Episódio" a grade passa a mostrar as cenas dele. Bom para vídeo de curiosidade e para frase que cita outro episódio ("depois de ser expulso da guilda"). O roteiro e a voz continuam do episódio principal; no "Abrir no editor" cada cena sai do episódio dela.',
      'Gerar recap, aba Cenas: "Perto do minuto". Digite 12:30 e Enter: a faixa "Perto deste momento" mostra as cenas desse minuto do episódio escolhido.',
      'Claude (MCP): o Claude também usa os episódios extras e escolhe as cenas do Gerar recap direto (episodios_extras, cenas_do_recap, escolher_cenas_do_recap).',
    ],
  },
  {
    versao: '2.16.1',
    itens: [
      'Thumbnail, divisor "Brilho dentro": agora também tem brilho por fora. Na aba Divisor ficam dois controles, "Brilho dentro" (a borda acesa por dentro do rasgo) e "Brilho fora" (o halo na mesma cor em volta). Começa em 0, então as thumbs que você já fez não mudam.',
    ],
  },
  {
    versao: '2.16.0',
    itens: [
      'Efeitos para censurar: no painel do bloco, do insert (faixa V1/V2) e da camada de ajuste há um quadro “Efeitos” com Desfoque, Mosaico e Tarja — na tela toda ou só numa área que você arrasta. Dá para empilhar vários e desligar no olho para comparar.',
      'No bloco, o efeito pega só a cena: o insert e a legenda por cima continuam nítidos. Na camada de ajuste, censura tudo o que está embaixo dela naquele trecho.',
      'Bins ligadas a uma pasta agora mostram as subpastas (por exemplo Humor › Triste, Feliz), para entrar e voltar como no Explorer. O botão “Tudo junto” volta a lista corrida.',
    ],
  },
  {
    versao: '2.15.0',
    itens: [
      'Fonte da legenda: em Estilo → Fonte aparecem todas as fontes instaladas no seu PC, com busca e cada nome escrito na própria fonte. Não precisa mais colar arquivo .ttf em pasta nenhuma.',
      'Negrito, Itálico e “Forçar negrito”: o N usa o negrito de verdade da fonte, o I usa o itálico dela (ou inclina a letra, se ela não tiver), e o “Forçar negrito” engrossa mesmo a fonte que não tem negrito.',
      'A fonte que você escolhe agora continua escolhida quando o Dangai abre de novo (antes só a cor e o tamanho voltavam).',
      'Configurações organizadas: um menu do lado (Inteligência artificial, Sons, Pastas, Cortar episódios, Atalhos, Módulos), cada coisa numa caixa com o que ela faz, e tudo do Gerar recap numa página só dele.',
    ],
  },
  {
    versao: '2.14.3',
    itens: [
      'Cortar episódios: soltar um episódio na janela agora só põe ele na fila — não aparece mais a pergunta do recap ("Usar como clipe / Gerar recap") por cima.',
    ],
  },
  {
    versao: '2.14.2',
    itens: [
      'Acervo mais enxuto: capas menores (cabem mais animes na tela), e o topo do anime numa faixa só — os números, o que falta e os botões.',
      'Na página do anime, escolha a ordem dos episódios (do primeiro ao último, do último ao primeiro, cortados por último, mais ou menos marcados) e o que mostrar (todos, só cortados, com personagem ou os que faltam). Fica guardado para a próxima vez.',
      '"Reconhecer os N só cortados": um botão manda todos os episódios do anime que ainda não têm ninguém marcado para a fila, de uma vez. Você escolhe Modo Descoberta (batizar na mão) ou reconhecer sozinho.',
      '"Reconhecer de novo" agora pergunta como: Batizar na mão (Modo Descoberta) ou sozinho, pelo elenco da internet. Antes ia direto para o automático, que em anime de elenco enorme demora e erra.',
      'Depois de cortar ou reconhecer, o Acervo mostra os números novos (antes ficava com os de quando abriu).',
    ],
  },
  {
    versao: '2.14.1',
    itens: [
      'Acervo: o episódio com muitas cenas (600+) não fica mais espremido em fiapos — cada cena aparece inteira na grade.',
      'Cortar episódios: episódio com 4 dígitos no nome ("One Piece - 1053 - Título") agora é lido certo — One Piece, episódio 1053. Antes o nome inteiro virava um anime separado, com episódio 1.',
      'Acervo: um vídeo que já foi cortado não aparece mais em "para cortar", mesmo que tenha entrado com outro nome de anime.',
    ],
  },
  {
    versao: '2.14.0',
    itens: [
      'Acervo (a Biblioteca do AnCut aqui dentro): no cartão Anime da tela inicial, "Acervo e personagens" (ou o botão "Acervo" na Biblioteca). Cada anime em capa, com quanto dele já tem personagem marcado.',
      'O que falta cortar: na página do anime aparecem os episódios que pulam ("Faltam na temporada 1: E03, E07") e os vídeos que ainda estão na pasta de onde você baixou e não foram cortados, com o botão "Cortar esse" — o episódio novo cai na mesma pasta do anime.',
      'Episódio aberto: as cenas separadas por personagem e as "Sem ninguém". Marque as cenas (Shift marca um trecho, Ctrl+A todas) e escolha "Marcar com…", "Tirar do personagem" ou "Lixeira". Quando o reconhecimento tem um palpite, aparece "É a Makima?" e um clique confirma.',
      'Personagens: todos do acervo, por anime, com o rosto. Clicou, vê as cenas dele de todos os episódios, e dá para marcar, tirar ou juntar com outro personagem (o mesmo personagem com dois nomes vira um só).',
      'Pacote de elenco: "Exportar elenco" na página do anime e "Importar elenco…" no alto do Acervo. Funciona com os pacotes do AnCut.',
    ],
  },
  {
    versao: '2.13.2',
    itens: [
      'Claude (MCP): o Claude agora põe a câmera livre sozinho — diz onde o personagem está no começo e no fim (e no meio, para seguir quem anda), e o Dangai segura dentro da borda, sem faixa preta. Também escolhe o ritmo do movimento (constante, suave, freia, ou o "chega rápido e assenta" do Levi).',
      'Claude (MCP): na conferência, a cena com câmera livre aparece no começo, no meio e no fim do movimento, igual ao preview.',
    ],
  },
  {
    versao: '2.13.1',
    itens: [
      'Gerar recap: quando o render termina, a tela "Vídeo pronto" abre com o vídeo parado no primeiro quadro. Ele só toca quando você clicar no play (ou no vídeo).',
    ],
  },
  {
    versao: '2.13.0',
    itens: [
      'Motor de cortes do Dangai: agora o Dangai corta sozinho, sem precisar do AnCut instalado. Em "Cortar episódios" (ou nas Configurações), "Baixar o motor" baixa uma vez só (uns 3 GB; tem a versão leve, sem a placa de vídeo). Quem tem o AnCut continua usando o motor dele até baixar o do Dangai. O histórico, os personagens e a pasta dos animes são os mesmos do AnCut.',
      '"Batizar na mão" (o Modo Descoberta do AnCut): o Dangai agrupa os rostos do episódio e você dá o nome de cada um, escolhendo pela foto do elenco. Clicar num rosto tira ele das fotos do personagem. Os nomeados passam a ser reconhecidos nos próximos episódios. Quando o "Cortar e reconhecer" não acha o anime ou as fotos, o próprio episódio na fila oferece batizar na mão.',
      'Biblioteca, botão direito num anime ou episódio da coluna da esquerda: juntar dois animes numa pasta só, mudar a temporada, passar para B-roll, ver os personagens do episódio (tirar o errado, reconhecer de novo), reforçar as fotos do elenco e repescar quem ficou sem marcação. Antes de mudar, ele mostra o que vai mudar.',
      'Configurações, "Cortar episódios": o motor, a pasta onde as cenas cortadas ficam, pular abertura e encerramento, Danbooru e o formato dos clipes (os mesmos ajustes do AnCut).',
    ],
  },
  {
    versao: '2.12.1',
    itens: [
      'Thumbnail: no "Quadro do vídeo" (e no "Quadro do projeto" do módulo Thumbnail) agora dá para copiar e salvar o quadro que você escolheu: botões "Copiar imagem" e "Salvar imagem como...", sempre o quadro limpo, sem legenda. No grid, um par para cima e outro para baixo.',
      'Edição rápida (Gerar recap): o gancho ganha 5 a 7 cortes, a música sai do guia das suas músicas (cada uma no clima e no ponto de entrada certos) e um pouco mais alta, e som de sino não entra mais como impacto.',
    ],
  },
  {
    versao: '2.12.0',
    itens: [
      'Cortar episódios aqui mesmo, sem abrir o AnCut: no cartão Anime da tela inicial (ou "Cortar episódio" na Biblioteca), solte os episódios, confira anime, temporada e episódio, e corte. É o mesmo corte do AnCut: mesma pasta, mesmo histórico, e o AnCut vê tudo igual. Dá para enfileirar vários e escolher "Só cortar" ou "Cortar e reconhecer". Precisa do AnCut instalado (o motor é dele).',
      'B-roll por link: na mesma janela, aba "B-roll por link", cole o link de um trailer ou gameplay (ou uma playlist), diga de que anime é, e ele baixa e corta como B-roll do anime.',
      'Biblioteca, botão direito numa cena: "Quem está na cena" (tirar o personagem errado, marcar quem faltou, ou um nome novo), "Mandar para a lixeira" (as cenas marcadas com Ctrl+clique vão juntas) e "Apagar o episódio inteiro" (mostra o que vai sumir e pede para confirmar). Muda no AnCut também.',
    ],
  },
  {
    versao: '2.11.4',
    itens: [
      'Claude (MCP): a cena acompanha a expressão da frase. "Ele odeia" vira uma cara de bravo, "foi empurrado" vira o empurrão: o Claude vê dezenas de cenas lado a lado e escolhe a expressão mais forte.',
    ],
  },
  {
    versao: '2.11.3',
    itens: [
      'Claude (MCP): em vídeo de curiosidade, o Claude acha a cena certa em vários episódios. Ele procura a fala nas legendas dos episódios que você mandar (diz o episódio e o minuto) e pega só as cenas daquele trecho na Biblioteca. Antes de montar, ele mostra de qual episódio e minuto é cada frase para você conferir.',
    ],
  },
  {
    versao: '2.11.2',
    itens: [
      'Claude (MCP): o Claude agora faz o "Reconhecer na mão" dos personagens. Ele agrupa os rostos do episódio, compara com as fotos do elenco, dá o nome de cada grupo e confirma — e o próximo episódio do anime já vem reconhecido. Vale para episódios cortados pelo Dangai (os do AnCut se reconhecem no AnCut).',
    ],
  },
  {
    versao: '2.11.1',
    itens: [
      'Etapa de Áudio, "Encolher as pausas": não fica mais parecendo travado. O "Lendo a gravação..." some quando termina, e o resultado aparece ali mesmo, embaixo da linha do tempo. Se não houver pausa para encolher, o painel continua aberto e diz para diminuir "Pausa maior que".',
    ],
  },
  {
    versao: '2.11.0',
    itens: [
      'Biblioteca: pasta com vídeos e imagens soltos (sem passar pelo AnCut) agora aparece. Cada vídeo entra inteiro, como uma cena (o trecho você escolhe no editor), e cada imagem como imagem. Ficam no nome da pasta, em "Soltos" (ou no nome da subpasta, tipo "Baixados"), e a busca acha pelo nome do arquivo.',
    ],
  },
  {
    versao: '2.10.5',
    itens: [
      'Edição rápida (Gerar recap): o clímax da música volta a entrar junto com o riser do gancho. Desde a 2.10.2, quando a música mal cobria o trecho, ela tocava do começo sem o drop.',
      'Edição rápida: o drop agora é a pancada de verdade. Em música com uma subida antes (o grave crescendo), o Dangai marcava o meio da subida, uns 2 segundos cedo; agora marca o primeiro bumbo depois dela.',
      'Claude (MCP): o Claude agora vê as suas cenas favoritas (a estrela da Biblioteca) e usa elas primeiro quando servem, e lista e aplica os seus presets de legenda.',
    ],
  },
  {
    versao: '2.10.4',
    itens: [
      'Módulo novo, "Claude (MCP)" (Configurações > Módulos): liga o Claude Code ao Dangai. Ligado, as Configurações mostram um comando para colar no terminal uma vez; depois o Claude edita o projeto aberto sozinho — vê as cenas no recorte vertical, muda enquadramento, ponto de entrada, efeito, zoom, grid, põe sons e setas — e o projeto reabre com a mudança. Tudo fica no seu PC, com senha.',
    ],
  },
  {
    versao: '2.10.3',
    itens: [
      'Thumbnail: estilo Kiumaz, com a fonte Bangers e o contorno mais fino. O Kizuni continua do jeito de sempre (Luckiest Guy).',
      'Thumbnail: divisor novo, "Brilho dentro": o rasgo azul-marinho com o azul aceso nas bordas, por dentro, sem o brilho em volta. O controle de Brilho deixa o aceso mais largo.',
    ],
  },
  {
    versao: '2.10.2',
    itens: [
      'Edição rápida (Gerar recap): as cenas agora entram com zoom em vez de deslizar para o lado — o deslize tirava o rosto do centro no vertical. Só o grid continua com as duas metades deslizando.',
      'Edição rápida: sem a transição de zoom na virada de cada parte; tudo em corte seco.',
      'Edição rápida: a música não entra mais no final da faixa, onde ela vai sumindo, nem recomeça do segundo zero, que é mudo. Antes isso deixava um trecho quase sem música e uma "troca" no meio de uma frase.',
    ],
  },
  {
    versao: '2.10.1',
    itens: [
      'Biblioteca de cenas: se nenhuma pasta foi escolhida, o Dangai agora usa sozinho a pasta onde o AnCut grava as cenas. Episódio mandado para o AnCut pelo Gerar recap aparece na Biblioteca junto com os outros. Quem já escolheu uma pasta continua com a dela.',
    ],
  },
  {
    versao: '2.10.0',
    itens: [
      'Thumbnail com abas: Imagens, Texto, Cores, Divisor e Seta. Cada uma cabe na tela sem rolar, um controle por linha, e a explicação aparece ao passar o mouse. Os modelos ficam numa faixa no alto.',
      'Modelo de abertura: clique na estrela de um modelo e a Thumbnail já abre com ele aplicado. Thumb já salva num projeto continua a dela.',
      'A seta e o divisor mudam de cor do mesmo jeito que o texto: cores prontas, "Outra" e Degradê (em cima e embaixo). Vale também para a seta de pincel. Na aba Cores, "Com a cor da linha 2" faz o divisor e a seta seguirem a linha 2: mudou ela, mudam os três.',
      'Ângulo da sombra, como no Photoshop (90° = reto para baixo), com uma rodinha para girar. Vale para o texto e para a seta.',
      'O divisor com cor usa o degradê do estilo do texto: no estilo Faah, o Slash não tem mais aquele brilho rosado em cima.',
    ],
  },
  {
    versao: '2.9.1',
    itens: [
      'Upscale: projeto com quadrinho de mangá que aparece inteiro (sobre ele mesmo desfocado) não falha mais com "bad extract area". Antes o render seguia sem upscale em nenhuma cena; agora o quadrinho é melhorado junto com o resto.',
    ],
  },
  {
    versao: '2.9.0',
    itens: [
      'Juntar projetos: dois ou três vídeos de ~30 s viram um de 60 s+ (o do TikTok), sem gravar de novo. Na tela inicial, em Recentes, clique em "Juntar projetos", escolha os projetos na ordem e o Dangai monta um projeto novo com tudo de cada um: cenas, legendas, sons, músicas e cor. Os projetos originais não mudam.',
      'Entre uma parte e outra, a ligação: "Só som" (um som no corte) ou "Frase gravada" ("E não para por aí..."). A frase tem a velocidade e os efeitos da etapa de Áudio, o botão Ouvir, a legenda no mesmo estilo e uma cena que você busca na Biblioteca. A música da parte anterior segue por baixo da frase.',
      'Embaixo, o tempo total diz se já passou de 1 minuto ou quanto falta.',
    ],
  },
  {
    versao: '2.8.6',
    itens: [
      'Gerar recap, Voz: a caixinha "Fresh Air" no áudio importado passa o seu Fresh Air (Slate Digital) na voz, com o preset do seu padrão da etapa de áudio. Só muda o som; o volume já é igualado sempre. Na primeira vez o Dangai baixa o leitor de plugins (~23 MB).',
      'Configurações > Biblioteca do recap: "Áudio importado começa com" 100%, 105%, 110%, 115% ou 120%, e o Fresh Air já marcado ou não. É só o começo: no passo Voz você muda quando quiser.',
    ],
  },
  {
    versao: '2.8.5',
    itens: [
      'Edição rápida, rosto: quando o app não tem certeza de quem é o personagem citado, o recorte agora vai pro rosto mais perto de onde ele acha que o personagem está, em vez de encostar na borda e cortar o rosto ao meio. E uma cabeça sem rosto (alguém de costas, um ombro escuro na frente) não ganha mais de um rosto visível do mesmo tamanho.',
    ],
  },
  {
    versao: '2.8.4',
    itens: [
      'Legenda com animação elástica: a palavra comprida não sai mais da tela no meio do bounce. O tamanho agora conta o ponto mais alto da curva, e só encolhe a linha que passaria das bordas.',
    ],
  },
  {
    versao: '2.8.3',
    itens: [
      'Gerar recap, corte das cenas: o corte não parte mais tantas cenas que continuam (a câmera andando, alguém passando na frente, o personagem caindo no mesmo plano). Vale para episódio cortado a partir desta versão; os que já estão na biblioteca ficam como estão. Se ainda sobrar uma cena partida, junte com o Mesclar da Biblioteca (Ctrl+clique nas duas).',
    ],
  },
  {
    versao: '2.8.2',
    itens: [
      'Soltar um arquivo num projeto já montado (pelo Gerar recap ou com os cortes que você fez) não bagunça mais as cenas: ele entra no fim e o resto fica onde estava. Antes, um vídeo solto na janela redividia todas as cenas em pedaços iguais.',
      'Gerar recap: a aba Cenas do editor agora mostra as cenas que você escolheu no recap, um trecho por cena, cortado na palavra certa. O "Remontar com essas cenas" dali refaz a mesma timeline. Vale para projeto aberto no editor a partir desta versão.',
      'Gerar recap: o "Enviar sempre para o AnCut" voltou a funcionar com o AnCut atualizado. Episódio que ficou no recap: feche o AnCut e use "Mover para o AnCut" no passo 1.',
    ],
  },
  {
    versao: '2.8.1',
    itens: [
      'Gerar recap, Voz: o "Cortar pausas" ganhou o modo Justo (o novo padrão), que corta pausas a partir de 0,18 s e deixa só 0,08 s. O ritmo fica de short. O Normal continua como antes.',
      'Gerar recap, Voz: dá para importar mais de um áudio de uma vez, como o gancho e o resto. Solte ou escolha os dois: o app emenda na ordem do nome ("1 gancho", "2 resto"), e o "Inverter a ordem" troca se precisar.',
      'Gerar recap, Roteiro: a imagem ao lado de cada frase agora diz MOMENTO. Ela é só o momento do episódio, não a cena final. O gancho vira 2 ou 3 cenas no passo Cenas.',
    ],
  },
  {
    versao: '2.8.0',
    itens: [
      'Thumbnail com modelos: deixe a thumb do seu jeito e clique em "Salvar modelo" (no alto do painel). Um clique aplica o mesmo visual em outra thumb: estilo, cores, fonte, contorno, sombra, tamanho, divisor e seta. O texto e as imagens ficam. Depois de aplicar aparece um "Desfazer".',
      'Sombra do texto na Thumbnail: o slider "Sombra", embaixo do Contorno. 0 tira a sombra, 100% é a do estilo e 200% é o dobro.',
      'Seta livre na Thumbnail: em Seta > Posição, escolha "Livre". Arraste a seta inteira na prévia para onde quiser (sem as bolinhas), a rodinha em cima dela muda o tamanho, e o painel tem Tamanho, Giro e Espelhar.',
      'Seletor de cor novo, no jeito do app: quadrado de cor, faixa de matiz, código, conta-gotas (pega uma cor de qualquer lugar da tela) e as cores usadas há pouco. Vale na Thumbnail e na cor da legenda.',
    ],
  },
  {
    versao: '2.7.0',
    itens: [
      'Filmes na Biblioteca: as cenas dos filmes que o AnCut cortou entram junto com as dos animes, marcadas como "Filme · 2010". Busque pelo nome do filme ou por "filme". O Dangai acha sozinho a pasta "Filmes\\Corte de Filmes" ao lado da biblioteca; para usar outra, vá em Configurações > Filmes cortados. Na primeira vez a Biblioteca demora um pouco mais, criando as miniaturas do filme.',
      'Soltar no cartão certo da tela inicial: arraste a narração em cima de Anime ou Mangá e o cartão acende, dizendo o que vai acontecer. No Vídeo pronto, soltar o vídeo abre para legendar; soltar em cima do Upscale melhora o vídeo direto, sem abrir a janela de escolher.',
    ],
  },
  {
    versao: '2.6.2',
    itens: [
      'Mudar a ordem das cenas voltou a funcionar: sem nenhum bloco escolhido (aperte Esc), arraste as cenas da fila no alto. Clicar sem arrastar abre o bloco daquela cena. Na 2.5.0, só de apertar o mouse o bloco abria e a fila sumia antes de dar para arrastar.',
      'Tela menor: com um áudio escolhido, o volume e os fades não ficam mais por cima do tempo e dos botões da linha do tempo. Quando não cabem, eles descem para uma linha própria.',
      'O preview de cima a baixo agora aparece para todo mundo. Quem já tinha arrastado alguma divisória continuava com o preview ao lado do bloco. Para voltar ao jeito antigo, use o botão de layout no alto.',
    ],
  },
  {
    versao: '2.6.1',
    itens: [
      'Thumbnail: clique com o botão direito numa sugestão para "Copiar imagem" (e dar Ctrl+V onde quiser) ou "Salvar imagem como..." (PNG ou JPG). Sai o quadro inteiro, em tamanho cheio.',
      'Thumbnail: o Rasgo com brilho ganhou o controle Brilho, no Divisor. Subindo, o brilho em volta fica maior e mais claro e o meio do rasgo menos escuro. Em 0 fica como antes.',
    ],
  },
  {
    versao: '2.6.0',
    itens: [
      'Legenda sem vírgula: no Estilo da legenda, em Pontuação, escolha "Só ? ! %". Some a vírgula, o ponto, as reticências, as aspas e o travessão do que aparece no vídeo; pergunta, exclamação e porcentagem ficam. O roteiro não muda: os cortes de cena continuam os mesmos.',
      'Legenda maior: o Tamanho agora vai até 300%. E a palavra comprida não encolhe mais à toa: ela só diminui se fosse sair pela borda da tela.',
    ],
  },
  {
    versao: '2.5.0',
    itens: [
      'Editor mais limpo: a barra de botões foi para o alto da janela, separada em grupos, e o Renderizar ficou em destaque. O play fica ao lado do tempo, na linha do tempo.',
      'Preview de cima a baixo, como no DaVinci: ele ocupa a direita inteira e a linha do tempo encolhe para caber, então o vídeo aparece bem maior. Para voltar ao jeito antigo, use o botão de layout no alto (o quadradinho ao lado do Upscale).',
      'Painéis em colunas: Enquadramento, Movimento e Ritmo do bloco ficam lado a lado, cada um no seu cartão, com sliders e gráficos menores. Na camada de ajuste, as Curvas, a Luz e a Cor e o Transform também ganharam colunas próprias.',
      'Câmera livre mais clara: o começo e o fim ficam lado a lado, e o enquadramento, que não vale com a câmera ligada, vira um recado curto.',
      'Com um bloco escolhido, a fila de miniaturas de cima some (ela repetia a linha do tempo); sem nada escolhido, ela volta. Esc solta o que está escolhido, e a coluna do bloco não aparece mais enquanto você mexe na camada de ajuste.',
      'O botão Música saiu da barra de cima. A Edição rápida continua pondo a música.',
    ],
  },
  {
    versao: '2.4.0',
    itens: [
      'Voltar ao Áudio não bagunça mais o vídeo: com as cenas já na timeline, tire o Fresh Air, mude um efeito, corte uma respiração ou mude a velocidade e dê "Pronto". Só o som troca. As transições, os ajustes de cada bloco, a seleção de cenas e as legendas ficam como você deixou, e tudo anda junto com a voz nova. Você volta direto para a timeline.',
      'Tela inicial nova, separada por nicho: Anime, Mangá, Vídeo pronto e Módulos, cada um com o que é dele. Soltar a narração continua sendo o começo de tudo, e o formato (Short ou Long form) fica no alto.',
      'Mangá no caminho de sempre: solte a narração, edite o áudio e, na etapa do Roteiro, solte o .txt do resumo (o botão "Salvar .txt" do Resumo de mangá). Os quadrinhos de cada frase vêm junto e a Biblioteca abre direto no capítulo. Os roteiros que o Resumo escreveu também aparecem ali para usar com um clique.',
      'Roteiro de mangá escrito fora do Dangai: na etapa do Roteiro, marque os capítulos antes de soltar o texto, e a IA escolhe os quadrinhos de cada frase enquanto a legenda sincroniza.',
      'Curvas na animação: na camada de ajuste (e nos clipes da faixa de vídeo), o "Ritmo" ganhou "Curva", com o gráfico para desenhar à mão e curvas prontas, inclusive as que passam do ponto e voltam. A curva vale para todas as passagens ou só para a passagem entre duas chaves onde a agulha está.',
      'Som do Pan: ao pôr a transição Pan, o som agora entra numa faixa de áudio e toca no preview e no vídeo. Antes ele ia para um lugar que não tocava. Dois Pans perto um do outro ganham um som cada.',
    ],
  },
  {
    versao: '2.3.0',
    itens: [
      'Resumo de mangá: na tela inicial (ou no Ctrl+K), escolha os capítulos da sua pasta de mangás. A IA lê as páginas e escreve o roteiro no seu jeito, e cada frase já vem com os quadrinhos que mostram o que ela conta. A primeira leitura de um capítulo leva 1 ou 2 minutos; depois fica guardada.',
      'Você corrige o roteiro ali mesmo: muda o texto, apaga ou cria frases (Enter abre a próxima) e troca os quadrinhos de cada frase no "+", que mostra o capítulo inteiro em ordem. "Copiar" leva o roteiro para gravar. Dá para fechar o Dangai no meio: o rascunho fica guardado.',
      'Gravou? Solte a narração na mesma tela. O projeto nasce com o título como nome, e depois de Áudio e Roteiro as cenas de cada trecho já chegam marcadas com os quadrinhos. A Biblioteca abre no capítulo, para trocar o que quiser, e é só montar.',
      'Os roteiros que você grava ficam como exemplo, e os próximos resumos saem mais parecidos com o que você aprovou.',
    ],
  },
  {
    versao: '2.2.1',
    itens: [
      'Cenas atrasadas depois de refazer o áudio: se você deu "Pronto" no Áudio, voltou, acelerou (ou cortou) e deu "Pronto" de novo, as frases eram sincronizadas com os tempos da narração anterior, e as cenas iam ficando cada vez mais atrasadas em relação à voz. Agora cada narração nova é ouvida de novo.',
      'Projeto que já ficou assim: ao abrir, o Dangai avisa e oferece "Acertar os tempos". Ele ouve a narração de agora e leva as frases, as cenas, as legendas e os sons para o tempo certo, sem trocar nenhuma cena escolhida. Também tem o comando "Acertar os tempos das cenas com a narração" no Ctrl+K.',
    ],
  },
  {
    versao: '2.2.0',
    itens: [
      'Efeitos do trecho funcionando: escolher Bip, Voz fina, Robô e os outros agora já muda o som do play. Antes, o play continuava tocando o som de antes até você cortar alguma coisa.',
      'Som automático no Pan: pôs a transição Pan numa emenda, o Flash Swoosh entra sozinho na faixa de SFX, com o ponto mais forte dele bem no corte. Trocar o Pan de lado não duplica, e tirar o Pan tira o som. O arquivo fica em Configurações > Som da transição Pan, onde dá para trocar ou desligar.',
    ],
  },
  {
    versao: '2.1.0',
    itens: [
      'Fresh Air ao vivo: com a janela do plugin aberta, o que você mexe (os presets, o Mid Air, o High Air) já vale no play, um ou dois segundos depois. Antes, só valia depois de fechar a janela. Na primeira vez, o Dangai baixa de novo o leitor de plugins (23 MB).',
      'O plugin fica: adicionou o Fresh Air uma vez, ele fica no seu padrão, com o preset que você deixou. As próximas gravações já começam com ele.',
      'Solte um áudio na faixa que quiser: ele entra na faixa e no instante onde você soltou, sem cortar nada. Se o lugar estiver ocupado, vai para a próxima faixa livre.',
      'Tecla B, como no DaVinci: corta na agulha e junta no último corte, tirando o pedaço entre os dois. Também tem o botão "Juntar".',
      'Efeitos de piada e de censura: escolha um trecho e, em "Efeito", ponha Bip, Silêncio, Voz fina, Voz grossa, Robô, Eco, Rádio ou Ao contrário. O trecho fica rosa e não muda de tamanho.',
      'Exportar áudio: o botão em cima grava o áudio editado (cortes, efeitos e velocidade) onde você escolher, em WAV ou MP3, sem sair da etapa.',
      'A linha do tempo do Áudio ficou lisa: o zoom não trava nem pisca mais, e com bastante zoom a régua mostra os décimos de segundo.',
      'Thumbnail direto do editor: o botão "Thumbnail" na barra do editor abre a tela da thumbnail já com o projeto aberto. Depois do render, ele fica aceso.',
    ],
  },
  {
    versao: '2.0.1',
    itens: [
      'Áudio: a agulha não pula mais para o começo. Depois de cortar ou mexer num trecho, o som é refeito, e dar play (ou estar tocando) nesse momento levava a agulha para o zero. Agora ela continua de onde estava.',
    ],
  },
  {
    versao: '2.0.0',
    itens: [
      'Faixas de áudio, como no DaVinci: a etapa de Áudio agora tem A1, A2 e mais. Arraste um trecho para mudar de lugar ou de faixa, puxe a borda para aparar, e o que está em faixas diferentes no mesmo instante toca junto. Os efeitos valem para tudo. O ímã (N) gruda o trecho na ponta dos outros e na agulha.',
      'Apagar: Delete tira o trecho e fecha o vão (o que vem depois anda para trás, em todas as faixas); Backspace tira e deixa o vão. Ctrl+clique escolhe mais de um trecho, e eles andam juntos. Seus projetos de antes abrem com tudo na A1, do jeito que estavam.',
      'Velocidade na linha do tempo: escolher 115% encolhe tudo na hora, e a régua e o relógio mostram o tempo final do vídeo. A velocidade agora fica em cima das faixas.',
      'Fresh Air: a janela do plugin abre no meio da tela, por cima do Dangai, e fecha pelo X dela ou pelo botão "Fechar" do Dangai. Ela também fecha sozinha ao sair da etapa ou fechar o Dangai. Na primeira vez, o Dangai baixa de novo o leitor de plugins (23 MB).',
      'A etapa de Áudio ficou mais leve: a agulha anda sem travar a tela, o espaço não toca e pausa ao mesmo tempo quando um botão está selecionado, e a onda mostra as palavras e as pausas.',
      'O vídeo renderizado sai sem assinatura de programa: os metadados não dizem mais "Made with Remotion", nem o nome das ferramentas usadas para montar o arquivo. A imagem e o som continuam exatamente iguais. Os vídeos renderizados antes desta versão ainda têm essa marca: renderize de novo os que for publicar.',
    ],
  },
  {
    versao: '1.100.0',
    itens: [
      'Velocidade do Áudio sem voz robótica: na 1.99, a narração acelerada saía com um som sintético depois do "Pronto". Agora ela é acelerada do mesmo jeito que o preview toca, e o que você ouve na etapa de Áudio é o que vai para a timeline. O tom continua o mesmo.',
      'Já acelerou uma narração na 1.99? Volte na etapa de Áudio e clique em "Pronto" de novo para gravar a versão sem o efeito.',
    ],
  },
  {
    versao: '1.99.0',
    itens: [
      'Velocidade no Áudio, sem mudar o tom: no painel dos efeitos, escolha 110%, 115% ou 120% (ou digite outro número, de 50% a 200%). É como o Change Clip Speed do DaVinci com o Pitch Correction ligado: a fala fica mais rápida e a sua voz continua com o mesmo tom, sem a vozinha fina.',
      'O preview já toca na velocidade escolhida, e o "Pronto" grava a narração acelerada. O "Salvar como meu padrão" guarda a velocidade também. Na primeira vez, o Dangai baixa de novo o leitor de plugins (23 MB), que agora faz a aceleração.',
    ],
  },
  {
    versao: '1.98.0',
    itens: [
      'Pasta dos projetos: soltou a narração, o Dangai pergunta o nome do projeto e já salva em Documentos > Dangai > Projetos. Nome repetido vira "nome (2)", nunca por cima de outro. A pasta muda nas Configurações, com um botão para abri-la.',
      'Salvar sozinho: com o projeto criado, cada mudança é gravada no próprio arquivo um segundo depois de você parar de mexer. O Ctrl+S continua funcionando. Se você disser "Agora não" ao nome, vale a cópia de segurança de antes ("Continuar de onde parou").',
      'Limpeza depois do render: o projeto é salvo e os arquivos de trabalho da etapa de Áudio são apagados (a gravação e a narração pronta ficam). As cópias das cenas preparadas para o vídeo saem quando você fecha o Dangai; as que sobraram de versões antigas saem sozinhas na abertura. Voltar ao Áudio refaz o que precisar.',
    ],
  },
  {
    versao: '1.97.0',
    itens: [
      'Correções no Áudio: regravou um pedaço? Selecione o trecho ruim e clique em "Importar correção" (ou solte o arquivo na tela): a correção entra no lugar dele, em azul, e passa pelos mesmos efeitos. Sem seleção, ela entra na agulha. O que sobrar dela, corte com C e Delete.',
      'Navegar no Áudio como na linha do tempo do editor: arraste a agulha pela régua de cima, Ctrl ou Alt + roda para dar zoom onde o mouse está, e o botão do meio (a rodinha pressionada) arrasta a vista.',
    ],
  },
  {
    versao: '1.96.0',
    itens: [
      'Barra de etapas no topo: Áudio → Roteiro → Cenas → Edição. A etapa feita ganha um ✓ e dá para ir a qualquer uma. Na barra do editor, os botões "Roteiro" e "Seleção" viraram as etapas "Roteiro" e "Cenas".',
      'Etapa do Roteiro: depois do áudio, solte o .txt (ou cole, ou siga sem roteiro) e a sincronia das legendas começa sozinha. Bateu com a voz, ela segue sozinha para as cenas; não bateu, ela para e avisa.',
      'As músicas no preview tocam exatamente o que a onda mostra. Antes, em MP3 de taxa variável, o preview pulava para o lugar errado (até 3 s antes); o vídeo final sempre esteve certo.',
    ],
  },
  {
    versao: '1.95.0',
    itens: [
      'Etapa de Áudio: solte a gravação crua e ela abre numa linha do tempo antes de tudo. Espaço toca, C corta, arrastar seleciona, Delete apaga fechando o buraco, Ctrl+Z desfaz, e cada trecho tem o próprio volume. "Cortar silêncios" encolhe todas as pausas longas de uma vez.',
      'Os efeitos da voz, na ordem: Isolar a voz (IA, como o Voice Isolation do DaVinci), Nivelar a voz (como o Dialogue Leveler), EQ, Compressor, plugins VST3 — o Fresh Air entra com a janela dele — e Normalizar. "Com efeitos / Sem efeitos" compara, e "Salvar como meu padrão" faz toda gravação nova já começar assim.',
      '"Pronto" grava a narração final ao lado da gravação ("nome (editado).wav") e abre a Biblioteca. Para voltar e mexer depois: o botão "Áudio" na barra de baixo. A IA de limpeza (27 MB) e o leitor de plugins (23 MB) são baixados na primeira vez.',
    ],
  },
  {
    versao: '1.94.1',
    itens: [
      'Vídeos de B-roll do AnCut HUB (trailer, gameplay, teaser baixado por link) aparecem na Biblioteca com o nome do vídeo, depois dos episódios do anime. Dá pra buscar e escolher na mão, mas a montagem automática não usa mais cena de trailer como se fosse de um episódio.',
    ],
  },
  {
    versao: '1.94.0',
    itens: [
      'Thumbnail: "Cor das imagens". Puxe a cor da camada de ajuste do projeto ("Do projeto"), use o Anime vivo ou um preset de cor seu, e ajuste exposição, contraste, saturação, vibrance, temperatura e nitidez. A cor vale só nas imagens: texto, seta e divisor ficam como estão.',
      'Thumbnail: cole uma imagem com Ctrl+V (ou no botão "Colar"). Vale print, "Copiar imagem" do navegador ou um arquivo copiado no Explorer.',
      'Thumbnail: no botão "Pasta..." você escolhe onde as thumbs são salvas. A pasta fica lembrada, e o "Salvar PNG" grava direto nela. Em "Padrão" volta ao lugar de sempre.',
    ],
  },
  {
    versao: '1.93.1',
    itens: [
      'IA do Gemini no automático: quando a cota grátis acaba e ele troca de modelo, não cai mais num modelo que só transcreve áudio (o "transcribe"). Antes ele ficava preso nele e tudo dava "Developer instruction is not enabled for this model" até fechar o app; agora pula para o próximo.',
    ],
  },
  {
    versao: '1.93.0',
    itens: [
      'Thumbnail: o texto ganhou "Estilo", com três presets: Kizuni (o de sempre), Faah (branco e roxo com o degradê dele, contorno fino, sombra curta e a seta roxa) e AJK (branco e amarelo chapados, contorno fino e a seta de pincel). Escolher um aplica tudo; depois dá para mexer em cada coisa.',
      'Contorno do texto: escolha a grossura (de 0, sem contorno, até 30) e a cor.',
      'Degradê próprio: cada linha pode ter as duas cores do degradê, a de cima e a de baixo.',
      'Fonte do PC: "Buscar fonte do PC" lista as fontes instaladas no Windows pelo nome. A Poppins Black também entrou nas fontes do app.',
      'Seta: além da vermelha, a roxa do Faah e a de pincel do AJK, sempre no formato do desenho original (só tamanho, giro e espelho).',
    ],
  },
  {
    versao: '1.92.1',
    itens: [
      'Thumbnail: com o Slash (ou o Rasgo) entre as duas imagens, a imagem de baixo não aparece mais por cima dele. O Slash é torto e curvo, e a emenda das imagens agora segue o meio dele de ponta a ponta, reto ou inclinado.',
    ],
  },
  {
    versao: '1.92.0',
    itens: [
      'Legenda editável na linha do tempo: clique numa legenda para escolher, arraste para mover e puxe as pontas para mudar a duração. C corta na agulha, Delete apaga e Ctrl+Z desfaz. Bom para quando o efeito na voz confunde o Whisper.',
      'Um "plim" quando o render termina (na fila, um só no fim). Para desligar: Configurações > Quando o render termina.',
      'Setas e emojis em .mov na faixa de vídeo: o preview não trava mais ao pular a agulha dentro deles, o que acontecia muito ao animar. Os que já estavam no projeto são preparados de novo uma vez.',
    ],
  },
  {
    versao: '1.91.1',
    itens: [
      'Legendar vídeo pronto não fica mais parado em "Distribuindo as cenas...": com o vídeo inteiro num bloco só, o app não pergunta nada à IA e vai direto do Whisper para as legendas.',
    ],
  },
  {
    versao: '1.91.0',
    itens: [
      'Soltou a narração (e o roteiro) sem nenhuma cena? A Biblioteca abre direto, na primeira frase. Se fechar sem escolher, o botão "Escolher na biblioteca" fica no lugar para voltar.',
      'Saíram o "Montar tudo", o "Montar recap" e o "Montar teoria". As cenas agora são sempre escolhidas por você na Biblioteca. O B-roll continua valendo para as sugestões.',
    ],
  },
  {
    versao: '1.90.1',
    itens: [
      'Gerar recap: o roteiro não é mais gerado sozinho ao abrir o episódio. O passo do roteiro abre com "Meu roteiro" (colar o seu) e "Gerar roteiro" (a IA escreve), e nada gasta cota até você escolher. Quem prefere o jeito antigo liga "Gerar roteiro sozinho" em Configurações > Roteiro do recap.',
    ],
  },
  {
    versao: '1.90.0',
    itens: [
      'Mangá na Biblioteca: ponha os capítulos em D:\\Mangás, uma pasta por anime e uma por capítulo, com as páginas do jeito que você baixa. O Dangai recorta os quadrinhos sozinho e mostra cada página seguida dos quadrinhos dela, em "Bleach > Mangá · Capítulo...". A sua pasta fica como está. Para usar outra pasta: Configurações > Mangás.',
      'Quadrinho deitado entra no vídeo inteiro, sobre ele mesmo desfocado, em vez de cortar dois terços dele. Câmera livre, zoom, giro e o resto continuam valendo como em qualquer cena.',
      'No bloco, "Mostrar a imagem inteira" liga e desliga isso em qualquer imagem, inclusive nos prints.',
      'Mangá nunca entra sozinho na montagem automática: só quando você escolhe.',
    ],
  },
  {
    versao: '1.89.1',
    itens: [
      'Edição rápida: os efeitos sonoros tocam inteiros, sem cortar o começo nem o fim (o sino e o impacto deixam a cauda soar). Cada um continua sincronizado no corte pelo ataque ou pelo pico. Só os golpes de um pacote com vários (o de espadas) são separados, e saem com fade.',
    ],
  },
  {
    versao: '1.89.0',
    itens: [
      'Edição rápida: a música entra no momento certo. O app acha pela onda onde cada música "entra" (o drop) e faz esse ponto cair no corte do gancho para o contexto, junto com o pico do riser. Durante o gancho toca o trecho calmo que vem antes do drop.',
      'A música muda quando o clima do roteiro muda (ação, épica, sentimental, romance, suspense, comédia, calma): entra outra música daquele clima, já no drop dela, com o riser curto e o impacto. Se a pasta de SFX tiver um "tape stop" ou "record scratch", ele entra quando o clima cai para algo calmo.',
      'O clima de cada música vem da subpasta (crie pastas como "acao", "sentimental", "romance", "epica" dentro da pasta de músicas) ou, para as soltas, de um palpite da IA pelo nome, feito uma vez por música.',
    ],
  },
  {
    versao: '1.88.2',
    itens: [
      'Edição rápida: o "Cartoon Bounce (OPPAI)" vira o som de peito balançando (quando a fala cita decote, seios, oppai...), e não abre mais o vídeo. A abertura fica com o cartoon pop.',
      'O "among us" vira o som de suspeito (suspeita, traidor, impostor, mentira), e o sino passa a contar como impacto.',
    ],
  },
  {
    versao: '1.88.1',
    itens: [
      'Edição rápida do recap: o vídeo sempre abre com um som (o cartoon pop, se a pasta de SFX tiver; senão um impacto), e a saída do gancho leva um riser com o pico no corte.',
      'No clímax entra o riser curto (com "sharp" no nome) junto do impacto.',
      'Sons de tema: quando a fala logo depois de uma virada cita espada, soco, magia, foto, sino, revelação e outros, entra o som daquele assunto no lugar do whoosh. Basta o nome do arquivo dizer o assunto (ex.: "sword slash"). Um arquivo com vários golpes é separado sozinho, e cada virada usa um golpe diferente.',
      'Cada som entra no momento certo pela onda: o pico do whoosh, do riser e do golpe cai no corte, e o ataque do impacto bate em cima dele.',
    ],
  },
  {
    versao: '1.88.0',
    itens: [
      'Montagem com B-roll: corrigido o que fazia ela pegar cenas sem nada a ver. Um B-roll com "Temporada 2 — ..." em cima dos episódios agora busca mesmo na 2ª temporada, e uma observação no fim do B-roll não puxa mais metade do vídeo para o último episódio.',
      'A montagem e as sugestões da Biblioteca só usam o anime do vídeo e os da mesma franquia (o Cyberpunk 2077 junto do Edgerunners, as aberturas junto do Bleach). Uma palavra comum como "cruel" não vira mais personagem de outro anime.',
      'O D, do Cyberpunk, agora é reconhecido no roteiro.',
    ],
  },
  {
    versao: '1.87.5',
    itens: [
      'Configurações > Voz do recap: escolha primeiro ElevenLabs ou Fish Audio, depois a voz e o modelo daquele serviço (Multilingual v2, Eleven v4, Flash v2.5, Eleven v3; S2.1 Pro, S2.1 Pro grátis, S2 Pro, S1). Cada um lembra a sua voz: trocar de um para o outro e voltar devolve a que estava.',
      'A lista de vozes carrega sozinha ao abrir, sem precisar clicar em "Testar".',
      'Saiu o "Trazer do AniRecap Studio".',
    ],
  },
  {
    versao: '1.87.4',
    itens: [
      'Gerar recap: todos os personagens ganham as fotos da galeria do MyAnimeList, e não só os 18 principais. No Black Clover, a Vanessa foi de 1 para 7 fotos e a Zora de 1 para 6. Os elencos já guardados buscam essas fotos uma vez, na próxima análise (no Black Clover, uns 2 minutos).',
      'O filtro de mangá não joga mais fora a arte colorida com fundo branco (como a imagem oficial do personagem). As que ele tinha descartado por engano voltam sozinhas. Página de mangá continua de fora.',
    ],
  },
  {
    versao: '1.87.3',
    itens: [
      'Gerar recap: o elenco e as fotos do MyAnimeList vêm direto do site dele. O Jikan, que parou de funcionar, saiu, e a análise não fica mais esperando por ele.',
      'Mais personagens reconhecidos: cada um ganha também a foto da AniList, procurada em todas as temporadas e filmes do anime, e não só no primeiro. No Black Clover, os personagens com uma foto só (abaixo do mínimo para reconhecer) caíram de 71 para 13. Os elencos já guardados ganham essas fotos sozinhos na próxima análise.',
    ],
  },
  {
    versao: '1.87.2',
    itens: [
      'Gerar recap: quem você já reconheceu no AnCut passa a ser reconhecido também nos episódios cortados pelo motor do Dangai. A cada corte, o Dangai pega do AnCut as fotos de quem ele ainda não conhecia. Quem ele já reconhecia continua igual.',
    ],
  },
  {
    versao: '1.87.1',
    itens: [
      'Gerar recap: quando o corte pelo AnCut para por falta de fotos do elenco, aparece o botão "Reconhecer na mão". O recap corta o episódio de novo na biblioteca dele, junta os rostos parecidos e você dá o nome de cada personagem. Antes o botão sumia e não tinha o que fazer.',
    ],
  },
  {
    versao: '1.87.0',
    itens: [
      'Legenda: botão "centralizar" ao lado do "voltar ao padrão" da Altura. Põe a legenda bem no meio da tela, sem precisar arrastar no olho.',
      'Thumbnail: "Rotação" do texto (de -15 a +15 graus). As duas linhas giram juntas, e a sombra continua caindo reta, como no Photoshop.',
      'Thumbnail: a seta tem sempre o formato da seta padrão (corpo grosso e ponta larga). O app só aumenta, gira ou espelha, nunca estica.',
      'Thumbnail: "Inclinação" da emenda e do divisor. A imagem de cima e a de baixo passam a se encontrar numa linha inclinada, e o divisor acompanha de ponta a ponta. O botão "= texto" usa o mesmo ângulo do texto.',
    ],
  },
  {
    versao: '1.86.0',
    itens: [
      'Thumbnail: divisor entre a imagem de cima e a de baixo (Rasgo com brilho, Rasgo, Slash ou Linha), com a cor que você quiser. Ele fica por cima das imagens e por baixo do texto.',
      'Thumbnail: "Tamanho do texto" de 70% a 150%. A linha longa cresce até o limite da largura e avisa quando chegou lá.',
      'Thumbnail: a seta fica sempre grande; quando o texto é largo, ela passa por trás da primeira letra e aponta para o rosto.',
      'Thumbnail: quadros com faixa preta de cinema perdem a faixa, e a imagem sempre cobre o espaço inteiro, sem sobrar fundo preto.',
    ],
  },
  {
    versao: '1.85.0',
    itens: [
      'Thumbnail: novo botão na tela inicial (ligue em Configurações > Módulos). Faz a capa 1080x1920 sem precisar do Gerar recap: suba as imagens do computador, ou escolha um projeto e pegue os quadros das cenas, sempre sem legenda.',
      'Na thumbnail, a barra "Quadro dentro da cena" deixa escolher qualquer quadro do mesmo clipe, quadro a quadro.',
      'Texto longo na thumbnail: a linha comprida encolhe sozinha sem passar por cima da outra, e as quatro fontes ficam alinhadas no mesmo lugar.',
    ],
  },
  {
    versao: '1.84.0',
    itens: [
      'Ler cenas do B-roll: com um B-roll aberto, o botão "Ler cenas do B-roll" (em cima, na Biblioteca) faz uma IA olhar cada cena dos episódios dele e escrever o que acontece nela. Roda no seu PC, de graça, pelo Ollama.',
      'Com as cenas lidas, as sugestões e o "Montar tudo" acham a cena certa dentro do episódio, e não só o episódio certo: "Uryu virou médico" traz a cena do consultório. Passe o mouse numa sugestão para ver o que a IA viu nela.',
      'A leitura leva uns 3 segundos por cena (um episódio, uns 25 minutos) e só é feita uma vez: o que foi lido fica guardado. O mesmo botão para a leitura, e na próxima vez ela continua de onde parou.',
    ],
  },
  {
    versao: '1.83.1',
    itens: [
      'Gerar recap: a tela "Vídeo pronto" ganhou a aba Thumbnail. Uma ou duas imagens (em cima e embaixo, com o botão ⇅ para inverter), texto em duas linhas na fonte Luckiest Guy com contorno e sombra, seta apontando o rosto, e "Salvar PNG" em 1080x1920 ao lado do vídeo.',
      'As imagens vêm das cenas do vídeo (as do gancho primeiro), de qualquer quadro do vídeo (sempre sem a legenda) ou do seu computador. Cada uma já entra enquadrada pelo rosto, fora das faixas que o TikTok cobre; dá para ajustar com zoom e arrastando.',
      'Você muda o texto, as cores, a fonte e a altura do texto. O PNG passa pelo upscale do Dangai e fica nítido. Tudo fica salvo no projeto.',
    ],
  },
  {
    versao: '1.82.0',
    itens: [
      'B-roll: solte o .txt do B-roll junto da narração e do roteiro (qualquer nome). O Dangai lê de que episódio sai cada parte do vídeo, e o "Montar tudo", o "Montar recap" e as sugestões da Biblioteca passam a preferir as cenas desses episódios.',
      'Na Biblioteca, cada frase mostra o episódio que o B-roll dá para ela, e o botão "Episódio 48 do B-roll" abre o episódio inteiro na grade. Para tirar o B-roll, clique no X ao lado dele.',
      'Se o B-roll pedir um episódio que ainda não foi cortado no AnCut, o Dangai avisa qual é.',
      'Marcar uma cena na Biblioteca não pula mais sozinho para a próxima frase. Para ir à próxima frase vazia, aperte Tab.',
    ],
  },
  {
    versao: '1.81.0',
    itens: [
      '"Do meu jeito" (barra de baixo): o Dangai aprendeu com os seus vídeos como você edita o som e a cor, e faz igual com um clique: a abertura (Illuminati / Return By Death), a música de fundo, os whooshes, stingers, shutters e risers nos cortes, e a sua camada de cor. Tudo editável, e Ctrl+Z desfaz tudo de uma vez.',
      'Ele continua aprendendo: cada vídeo que você salva entra na conta. Passe o mouse no botão para ver o que ele aprendeu.',
      '"Montar tudo": solte a narração e o roteiro e clique uma vez. Ele escolhe uma cena para cada frase e já põe os sons e a cor do seu jeito. Você só revisa.',
      'Uma cena da Biblioteca que não abre (vídeo preto ou estragado) não derruba mais a montagem: ele usa a próxima sugestão no lugar e avisa qual foi.',
    ],
  },
  {
    versao: '1.80.0',
    itens: [
      'Biblioteca por roteiro: ela já abre no anime do roteiro, mesmo quando um nome de personagem existe em dois animes (a "Lucy" de Cyberpunk e a de Mushoku Tensei). Para ver tudo, clique em "Todos".',
      'Marcou a cena que cobre a frase, o Dangai pula sozinho para a próxima frase vazia. Para pôr mais uma cena na mesma frase, é só clicar de volta nela.',
      'Primeira vez no Dangai: a tela inicial oferece baixar de uma vez o que ele usa no primeiro vídeo (transcrição, sincronizador de legendas e o navegador do render), em vez de parar no meio do trabalho.',
      'O preview não dá mais aquele erro escondido de áudio a cada play.',
    ],
  },
  {
    versao: '1.79.0',
    itens: [
      'Biblioteca: agora dá para favoritar uma cena que já está marcada. Antes, clicar na estrela de uma cena escolhida desmarcava a cena.',
    ],
  },
  {
    versao: '1.78.0',
    itens: [
      'O Dangai agora escreve com acento em todas as telas: Configurações, Seleção, Transição, vídeo, áudio, narração...',
      'O botão de avisos na barra de baixo agora diz "8 avisos", e não só "⚠ 8". Clique nele para ver o que conferir antes de renderizar.',
      'Na linha do tempo, o número do bloco não fica mais em cima do vizinho quando o bloco é estreito: ele some ali e aparece ao passar o mouse.',
    ],
  },
  {
    versao: '1.77.0',
    itens: [
      'Assistir em tela cheia: aperte F (ou o botão no canto do preview) para ver o vídeo grande, do tamanho da tela. Espaço toca e pausa; Esc sai.',
      'Copiar relatório: quando aparecer um erro em vermelho lá embaixo, clique em "Copiar relatório" do lado e cole no Discord. Vai junto o que o app anotou antes do erro, e isso ajuda a consertar bem mais rápido. Nenhuma chave de API vai junto.',
      'Esta janelinha: a cada atualização, ela conta o que mudou.',
    ],
  },
]

/** -1, 0 ou 1, comparando "1.76.0" com "1.77.0" numero a numero. */
export function compararVersoes(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d < 0 ? -1 : 1
  }
  return 0
}

/** No maximo isto de versoes de uma vez: quem pulou muitas ve as ultimas. */
const MAXIMO_DE_VERSOES = 5

/**
 * O que mostrar ao abrir a `atual`, tendo visto por ultimo a `vista`.
 *
 * - `vista` e a ultima versao que ja abriu aqui; o que veio depois dela ate a
 *   atual (inclusive) aparece;
 * - `vista` null e quem nunca viu a janelinha: se ja usava o Dangai (veio de
 *   uma versao de antes dela), mostra so a atual; se e a primeira vez, nada.
 */
export function novidadesParaMostrar(
  atual: string,
  vista: string | null,
  jaUsava: boolean,
  lista: readonly Novidade[] = NOVIDADES,
): Novidade[] {
  const comItens = lista.filter((n) => n.itens.length > 0)
  if (vista === null) return jaUsava ? comItens.filter((n) => compararVersoes(n.versao, atual) === 0) : []
  return comItens
    .filter((n) => compararVersoes(n.versao, vista) > 0 && compararVersoes(n.versao, atual) <= 0)
    .sort((a, b) => compararVersoes(b.versao, a.versao))
    .slice(0, MAXIMO_DE_VERSOES)
}
