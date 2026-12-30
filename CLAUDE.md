# Dangai

Máquina de fazer shorts de recap de anime. Entra narração `.mp3`, prints e
roteiro `.txt`; sai um MP4 9:16 pronto para publicar. Não é um editor de vídeo —
é um caminho só, do material bruto ao arquivo final.

## Regra central

**O roteiro é a fonte da verdade.** O Whisper roda local e serve apenas para
obter os tempos; o texto das legendas vem sempre do roteiro, nunca da
transcrição. As cenas são cortadas pela pontuação do roteiro — um ponto final
encerra uma cena.

## Layout

| pasta | o que é |
|---|---|
| `src/` | renderer — `App.tsx`, `components/`, `hooks/`, `store/` |
| `src/store/projeto/` | o store do editor em fatias (`useProject` continua um só, em `store/project.ts`): cada arquivo é um grupo de ações — faixas, legendas, render, arquivo, fila... — e `apoio.ts` as funções puras que elas dividem |
| `src/remotion/` | composições Remotion que geram o vídeo |
| `electron/` | processo main e `electron/services/` |
| `shared/` | contrato entre main e renderer: `channels.ts`, `contract.ts`, `plan.ts`, `align.ts`, `rhythm.ts`, `sfx.ts`, `selection.ts` |
| `motor/ancut/` | o código do motor de cortes (o do AnCut), copiado do `ancut-hub-engine` por `node scripts/motor-ancut.mjs` (`--lock` regera a lista do Python). Não editar aqui: conserto vai no `ancut-hub-engine` e volta pelo script. O Python dele é baixado pela tela "Motor de cortes" (`electron/services/ancut/runtime`, o instalador do recap trazido para o núcleo) |

Mudou o formato de uma mensagem IPC? O tipo mora em `shared/` — mexa lá primeiro
e deixe os dois lados seguirem o tipo.

## Comandos

```bash
npm run dev          # app com recarga automática
npm run typecheck    # TS nos três processos
npm run build        # typecheck + bundles do Electron e do Remotion
npm run dist         # instalador em release/
```

`GH_TOKEN` (de `gh auth token`) só é necessário para **publicar** release.

Testar em dev com o Dangai instalado aberto: `DANGAI_DADOS=<pasta>` (só em dev) dá outra pasta de
dados ao app de teste, para um não gravar por cima das configurações e dos recentes do outro.

**Cada versão publicada tem uma entrada em `shared/novidades.ts`** (o que mudou, para quem usa;
aparece numa janelinha depois de atualizar). Escreva antes do `npm version`: o `v-novidades`
falha sem ela, e o GitHub não publica com teste falhando.

Ambiente: Node 24, ffmpeg 9 no PATH. Ver `E:\Projetos\COMO-RODAR.md`.

## O rosto dele (2.24)

`shared/rosto.ts` tem toda a conta (lugares, trocas, cortes, zoom, legenda) e `electron/services/rosto.ts`
grava, no "Pronto" da etapa de Áudio, `<gravação> (rosto).mp4`: o vídeo dele com os cortes e a velocidade
da narração, quadro N = quadro N do vídeo final. Quem muda a narração (Pronto, pausa para meme) tem de
gravá-lo de novo, senão a boca sai da voz. O lugar mora no bloco (`scene.rosto`) e na frase
(`ScriptBlock.rosto`); bloco só com ele usa a capa (`rosto.capa`) como imagem.

**Gravação pesada do celular (2.27): o original entra na hora, a cópia vem por trás.** O Chrome toca o .MOV do iPhone direto.
Clipe com mais de 45 s entra com um endereço provisório (`prepararPorTras` em `assets.ts`) e `src/store/preparo.ts` o troca quando a cópia
fica pronta, sem passo de Ctrl+Z; o render espera (`clipesProntos`). O primeiro "Pronto" só grava o som: o rosto é cortado por trás
(`src/store/rosto-por-tras.ts`) e só a montagem e a Edição esperam (`esperarRosto`); o corte cede o processador ao Whisper.
Não decodificar pela placa de vídeo: ela ignora a rotação do celular e o rosto sai deitado.
**Já vem tratado (2.28):** o "Pular" desliga a cadeia e volta a 100% (`cadeiaSemTratamento`); a gravação inteira sem corte sai do arquivo como veio,
sem mono nem teto (`semTratamento` em `concluirEdicao`). "Sempre" (`audioJaTratado`) pula a etapa ao soltar a gravação.

## Conferir, plano da cena e som no corte (2.30)

`assets/vision/cabeca.onnx` (MIT, vai no instalador) acha a cabeça de personagem: `electron/services/cabecas.ts`. Dela saem o enquadramento
automático (`rostoNoClipe`; se a frase cita alguém, `quem-na-cena.ts` acha essa pessoa pelos dados do AnCut), o selo "close"/"barra preta" e o
"Sem close" da Biblioteca (`shared/plano-da-cena.ts`, `src/store/planos.ts`) e o botão **Conferir** (`shared/conferir.ts`).
As réguas do Conferir foram medidas nos vídeos prontos dele: aviso falso faz ele parar de olhar, então regra nova só entra medida.
A lista da Biblioteca nunca pula de lugar: com "Sem close", só aparece até a primeira cena ainda não olhada.
Som solto perto de um corte bate no corte (`shared/encaixar-som.ts`), só com o ímã ligado; o áudio continua entrando em 0 dB e só desce se cobrir a voz.
Cortar silêncios: respiração (sem voz) e clique dentro da pausa contam como pausa (`temVozNoTrecho`); o que é alto nunca é cortado. Teste: `v-conferir`.

## A tela de edição (2.30)

"Não quero ficar scrollando pra achar alguma coisa": um assunto por vez, cada um cabendo sem rolar em 1920x1009 com a linha do tempo alta (393 px de painel).
O trilho da esquerda (`TrilhoDoPainel`) escolhe o assunto; dentro de "Bloco", as partes por tipo (bloco, clipe, texto, motion, ajuste) moram em `SECOES`
(`src/store/painel.ts`). Os painéis medem o próprio tamanho (`src/hooks/useLargura.ts`): largo = tudo lado a lado, estreito (vídeo deitado) = duas colunas
ou abas. Controle novo entra no painel do assunto dele; se passar da altura, divida em colunas, não empilhe.
Botão com nome: o nome vai numa `span.nome-do-botao`, que some quando ele escolhe "Só o ícone" (`useBotoes` em `src/store/layout.ts`); por isso todo botão precisa de `title`/`aria-label`.

## Biblioteca em capas (2.30)

A lista de episódios era "insana". Agora: capas (`components/biblioteca/Estante.tsx`) → temporada → números (`IndiceDaSerie.tsx`). A conta toda mora em
`shared/estante.ts` (`montarEstante`, `indiceDaSerie`, `chaveEpisodio`), testada com 22 mil cenas inventadas em `v-estante`: nunca varrer a biblioteca dele para testar.
Abrir uma série pela aba Mangás filtra a grade pelo tipo (`tipoDaEstante`), senão mistura com o anime.

## Som, corte e legenda no mesmo ponto (2.30)

`shared/ataque-da-fala.ts` acha onde o som da palavra sobe, e o alinhador e o whisper devolvem os tempos já ali (`transcript.noSom`). O bloco corta nesse ponto e a
legenda da primeira palavra começa no mesmo quadro (`legendasDoPlano`). Tempo novo de palavra passa por aí; projeto antigo, por `ressincronizarLegendas`. Teste: `v-sincronia`.

## A mescla do Long Form (2.31)

"Simples quando conta, editado quando explica, silêncio quando pesa." Seis funções; as que põem coisa no vídeo saem da agulha e em um passo de Ctrl+Z:
- **Deixar a cena falar** (menu Pausa): `shared/cena-fala.ts` + `electron/services/cena-fala.ts` montam "<narração> (cena N).mp4" com as cenas seguintes do episódio, o som
  (do episódio inteiro quando ele está no PC) e a legenda dele. Entra um BLOCO de verdade, nunca um clipe por cima. O anime é gravado bem mais baixo que a voz:
  o arquivo já sai 2 dB abaixo de `LUFS_DA_NARRACAO`, e a faixa fica em 0 dB. No último bloco a cena fecha o vídeo.
- **Parar a música** (P): `shared/parar-musica.ts`. São dois pedaços do mesmo arquivo com um buraco, e a música continua contando por baixo: volta casada com os cortes.
- **Texto na palavra** (menu Texto): `shared/texto.ts` (`JEITOS_DO_TEXTO`), `shared/letra-gigante.ts`. O som fica preso ao texto por `presoA` (`shared/som-preso.ts`). Número leva o que ele conta ("cinco minutos").
- **Quadro da lista** (menu Explicar): `shared/quadro.ts` (a conta), `src/store/quadro.ts`, `src/remotion/Quadro.tsx`. A lista mora na raiz (`quadro`) e cada clipe só diz quem acende; o que já está aceso
  sai dos clipes de antes. A foto é a cena que vem depois: o painel cresce até virar ela. Os capítulos do YouTube (aba Vídeo) saem daqui.
- **Página de explicação** (menu Explicar): `shared/pagina.ts` (a conta), `src/store/pagina.ts`, `src/remotion/Pagina.tsx`. Uma peça, três usos: poderes, ligação e a conta na tela.
  Cada item entra quando ele o diz; as fotos são as cenas que passam ali. A página nunca entra por cima de outra arte de tela cheia (`cheias`).
- **Equilíbrio** (aba Vídeo e Conferir): `shared/medidor.ts`. Arte demais, som demais, cena parada, sem respiro. As réguas ficam ACIMA do máximo que ele já publicou (medidas em 123 projetos): mudou uma, meça de novo.

As cinco primeiras também saem em lista, por `nucleo.mescla(passos)` (`shared/mescla.ts`, `src/store/mescla.ts`), que chama as MESMAS ações dos botões; é a ferramenta `mescla` do MCP. Função nova da mescla entra lá também.

Testes: `v-mescla`, `v-cena-fala`, `v-quadro`, `v-pagina`, `v-medidor`. Dangai antigo não abre projeto com os textos novos.

## O Claude edita e anima por dentro (2.33)

A meta: nenhum script por fora. Tudo pelo MCP (`modulos/claude`, do Levi: a conta mora em `shared/` e no núcleo, e ele só chama a fachada).
- **`passos`** (`nucleo.passos`, `shared/passos.ts` + `src/store/passos.ts`): a edição inteira numa lista, pelas ações do editor, sem reabrir e em UM Ctrl+Z; um passo que falha desfaz todos.
  Todo ponto do vídeo é segundo ou FALA (`shared/onde.ts`: "espada#2", "fim:espada", "cena:5", "espada-0.24"). Função nova do editor entra lá também.
- **`ver_previa`** (`electron/services/previa-do-video.ts`): os quadros finais pela composição do render, noutro Chrome; não mexe na agulha nem na janela dele, e recusa durante um render.
- **`pecas`** (`electron/services/pecas.ts`, `tapar-fundo.ts`, `tracker.ts`): recorte, cena parada, fundo sem o personagem (preenchimento simples, sem modelo) e o caminho de um ponto com a confiança dele.
- **Parallax**: `shared/parallax.ts` (a conta: nunca mostra a borda nem o buraco), `src/remotion/Parallax.tsx`, painel `ParallaxEdit.tsx`. Manda no lugar do efeito; sem o recorte, vira o movimento comum. Teste: `v-parallax`.
- **Desenho em código** (`desenho`): `shared/desenho.ts` (tempos por palavra, quem ficou para trás, emenda), `electron/services/desenho/` (a página isolada, o gravador e o `apoio.js`), `electron/services/desenhos.ts` (disco).
  O relógio do desenho é o do VÍDEO, por isso clipes seguidos emendam. A página não tem rede, Node nem relógio de verdade; ABRIR UM PROJETO NUNCA RODA CÓDIGO, só o Regravar e o MCP. O clipe fica em `Imagens/`
  e a receita em `Imagens/Desenhos/<nome>/`: nunca grava por cima nem apaga. No Dangai antigo é um clipe comum. Teste: `v-desenho`.
- **"Só eu" aproximado** (`enquadrarSoEu`, em `shared/rosto.ts`): o MENOR zoom que tira o vazio de cima com o pé da gravação na tela, contando o zoom dos cortes e a nitidez. Medido em sete gravações dele.
- **61 segundos** (`shared/duracao-minima.ts`): regra fixa dele para vídeo em pé. Avisa na velocidade da voz, no Conferir e no `conferir` do MCP. Teste: `v-duracao-minima`.

## O alerta de spoiler (2.32)

Para quando o assunto passa do anime: menu Explicar, "Alerta de spoiler" (`porSpoiler`, passo `spoiler` da mescla). A ideia é a notícia: O VÍDEO VIRA MANGÁ, ainda andando, com o SPOILER batido por cima.
`shared/spoiler.ts` tem a conta, `src/remotion/Spoiler.tsx` o desenho em duas metades: `AtrasDoSpoiler` embrulha a pilha de cenas (anime, ele, tela dividida) num filtro, e `PecaSpoiler` vai por cima.
A troca só acontece com a tinta cobrindo a tela inteira, e a tela só fecha duas vezes. Dura 2,4 s; clipe mais comprido deixa um selo no canto, e do selo a legenda volta e o Equilíbrio não conta (`alertaEmSegundos`).
O capítulo sai da fala (`capituloDaFala`). Com o rosto dele na tela dividida a palavra mora na emenda (`alturaComRosto`). A cor nasce sempre vermelha, não a do projeto. Teste: `v-spoiler`.

## As miniaturas das transições (2.32)

Oito cartões (`FAMILIAS` em `EditorDeTransicao.tsx`), com as setas dentro para Zoom, Pan e Desliza. Parada, a miniatura mostra as duas cenas NÍTIDAS no arranjo do gesto, nunca um quadro do meio (era só borrão); com o mouse em cima toca
a `Transicionada` de verdade, uma por vez. Sem as cenas (um clipe solto), só os ícones. O Ctrl+Z que tira o clipe escolhido também tira a escolha (`aplicar` em `undo.ts`), senão o painel ficava vazio.

## O personagem cortado nunca aparece cortado (2.31)

"Nunca em hipótese alguma": o quadro do anime corta a testa, o ombro ou o corpo de quase todo mundo, e o recorte posto em outro lugar deixava essa linha reta à mostra.
Toda peça que usa recorte passa por `shared/lugar-do-personagem.ts`: o lado cortado (`imagem.toca`) sai pela borda da janela em que ele é desenhado, inclusive na entrada
(por esse eixo ele não anda); se não dá, a peça usa a cena inteira. Desbotar o corte não vale. Quem passa da moldura por cima só passa se couber entre os lados (`cabeDosLados`).
`medirMancha` também conta como cortado o que é reto longe da borda (a barra preta, deitado numa pedra), e projeto antigo é medido de novo ao abrir.
`semFantasma` não deixa área meio transparente no recorte (a asa por onde a cor da página passava): cada uma fica inteira ou some. Teste: `v-recorte-sem-corte`, que falha se uma peça nova desenhar recorte por fora disso.

## Transições e cor do arquivo (2.30)

`glitch` e `papel` usam texturas sorteadas uma vez (`src/remotion/texturas-da-transicao.ts`): nada de `Math.random` no quadro, senão a prévia e o MP4 discordam.
Conferidas quadro a quadro contra o MP4. Dangai antigo não abre projeto com elas.
No papel uma metade desce e a outra sobe: a folha cresce enquanto abre (`shared/papel.ts`), senão a borda reta dela aparece em cima e embaixo (2.31).
**A cor:** o Remotion manda JPEG (BT.601) para o ffmpeg e diz que é 709; todo vídeo saía com o vermelho puxando para o laranja. `electron/services/cor-do-render.ts`
troca o filtro, e `v-cor-do-render` falha se uma versão nova do Remotion mudar o texto dele.

## O render não trava o PC (2.31)

Zoom ou glitch com a camada de cor chegava a 24 GB num quadro e travava a máquina: eram os quatro reflexos do CSS encaixados que espelham a borda. No MP4 o espelho agora são cópias viradas da cena,
só as que o quadro alcança (`shared/espelho.ts`, `Espelho` em `Transition.tsx`): até 2,1 GB por Chrome, a mesma imagem. Na prévia continuam os reflexos (leves lá, e o `<video>` não pode ser remontado).
Nunca `-webkit-box-reflect` no MP4. Quantos Chromes: `quantosChromes` (`shared/trechos.ts`), que também olha a placa.
Chrome morto não dá erro no Remotion: ele abre outro e fica avisando o mesmo progresso para sempre. `electron/services/vigia-do-render.ts` conta quadro NOVO; 90 s sem nenhum, o trecho cai, fica para o fim, sozinho,
e o Chrome perdido é fechado. Testar com `DANGAI_RENDER_TESTE` (`silencioMs` curto) matando um Chrome no meio. Teste: `v-render-vigiado`.

## As cenas de anime (2.25)

Motion que cobre a tela: `shared/anime.ts` (modelos, imagem, medidas), `shared/letra-do-anime.ts` (a letra do
Dangai, romana e katakana, em polígonos: não é fonte do PC), `src/remotion/AnimePecas.tsx` + `Anime.tsx` (o desenho,
em passos de 2 quadros). `electron/services/cena-de-anime.ts` tira o quadro do clipe (a placa) e recorta o personagem;
o projeto guarda os caminhos e a origem, e `src/store/anime.ts` troca por URL na hora de desenhar. Arquivo que sumiu é
refeito ao abrir. Sem o modelo de recorte tudo funciona com a placa inteira: toda cena nova tem de ficar boa nos dois casos.
Os CARTAZES (`CARTAZES`, desenhados em `AnimeCartazes.tsx`) sao o lado calmo: sem impacto nem tremor, pagina clara ou escura
(`pagina` troca papel e tinta). As letras deles moram em `shared/letras-do-cartaz.ts` (a alta, que estica sem engordar, e a de
spray, em riscos) junto da lista de kanjis; o kanji sai da letra japonesa do Windows (`electron/services/letra-japonesa.ts`).
Titulo comprido nunca perde palavra: `quebradas`, e nao `slice`.
Nada de piscar a tela inteira mais de duas vezes seguidas (fotossensibilidade).

## A dinâmica: ele, a tela dividida e o anime (2.26)

É o que mais importa no vídeo com o rosto dele. `shared/dinamica.ts` tem a conta: trocar de tela é um gesto no TEMPO (da agulha
até a próxima troca), não no bloco. `pintarATela` parte o bloco no ponto da troca (`shared/cortar-bloco.ts`; a cópia leva `+tela<ms>`
no id da imagem) e junta de volta quando a troca some, nunca juntando um corte que ele fez com o C. A troca cai no corte perto ou no
começo da palavra. `sugerirTela` monta a primeira versão. Na tela: `src/components/FaixaDaTela.tsx` (a faixa "Tela" e os três botões
da prévia, teclas 1/2/3). Teste: `v-dinamica`.

## O motion leve, os momentos e a área do app (2.26)

"Coisa clean só que dinâmica, bonita e não genérica", e SIMPLES: a galeria oferece seis leves (`shared/clean.ts`) e quatro momentos
(`MOMENTOS` em `shared/anime.ts`); os outros modelos só continuam desenhados por causa dos projetos antigos. Seis peças mais
enfeitadas foram feitas e recusadas por ele: não crie modelo novo em lote nem por palpite.
No leve QUEM SE MEXE É A CENA, e o texto mora na página que ela abre. São duas metades: `AtrasDoClean` embrulha a pilha
de baixo no `Video.tsx` (a árvore não muda de forma) e `PecaClean` sai pelo `FundoDoMotion`, do tamanho do quadro.
A cena começa e termina inteira e nunca descobre a própria janela (`v-clean`); a legenda da tela dividida anda com a emenda.
`shared/equilibrio.ts` diz o que pesa e quantos momentos cabem; `shared/onde-cabe.ts`, as sugestões
da fala; `shared/area-do-app.ts`, o que o TikTok, o Reels e o Shorts cobrem (estimativa: não há número oficial).
Tinta é `shared/pincel.ts` (cerdas com falhas) + `src/remotion/Pincel.tsx`, nunca uma linha grossa.
Modelo novo de motion: reinicie o dev inteiro, senão o main velho o troca por "titulo".

## Módulos (o Gerar recap do Levi)

Dois donos no mesmo `main`, sem PR: `modulos/recap/` é do Levi (leviclementino1-creator);
o resto é do Faah. Mudança no núcleo pedida pelo módulo entra pequena, um assunto
por commit. Antes de cada push: `git pull --rebase`, `npm run typecheck` e os testes.

**O núcleo guarda e devolve o que não entende** (fase 0, ver `v-modulos.ts`):

- dados de módulo em `modulos.<id>` — na raiz do projeto, em cada trecho de áudio
  e em cada clipe da faixa de vídeo; nas configurações, em `Settings.modulos`.
  O núcleo nunca interpreta; quem valida o próprio pedaço é o módulo;
- campos desconhecidos da raiz e dos itens (o `studio` do AniRecap Studio, um
  campo de versão futura) voltam ao arquivo como vieram
  (`projectFileSchemaQuePreserva`, `extrasDoProjeto`);
- arquivo com dado de módulo grava `version: 2`; sem, continua 1;
- `.anirecap` abre, mas nunca é regravado: o Salvar sugere um `.dangai`.
- `ducking` no trecho de áudio é do núcleo (não `modulos.recap`): com ele o trecho
  desce sob a voz pelo envelope das palavras do transcript (`shared/ducking.ts`),
  o mesmo no preview e no render; sem ele, nada muda (`v-som-mix.ts`).

Testes: `npx tsx --tsconfig tsconfig.node.json scripts/teste/v-<nome>.ts`. Todos de uma vez: `npm test` (scripts/testar.mjs). O GitHub roda `typecheck` + `npm test` a cada push no `main` e antes de cada versao (`.github/workflows/testes.yml`, chamado pelo `release.yml`): teste quebrado nao publica.

**Os ganchos** (fase 2). Um módulo só fala com o núcleo por aqui; o núcleo só conhece
o módulo pelos três arquivos de registro, uma linha por módulo:

| registro | o que entra | contrato |
|---|---|---|
| `modulos/registro.main.ts` | `ModuloDoMain` | `electron/modulos.ts` |
| `modulos/registro.preload.ts` | a fábrica da ponte (`modulos/<id>/electron/ponte.ts`) | `shared/modulos.ts` |
| `modulos/registro.renderer.ts` | `ModuloDoRenderer` | `src/modulos/api.ts` |

- **Main:** `configurar` → `registrarIpc` → `ligar` (depois da janela, só ligado) →
  `desligar`; `antesDeSair` segura a saída (teto de 11 min); `motivoParaNaoAtualizar`
  veta o "Atualizar" (só para módulo ligado). O `ligar` é o "depois da janela". Tudo em try/catch: módulo que quebra fica de fora e o Dangai abre.
  O `ctx` recusa canal fora de `<id>:` e dá `config`/`salvarConfig`, `chave`/`salvarChave`
  (cofre), `pasta(...)` (inclusive `local`: %LOCALAPPDATA%, para dado grande), `enviar`,
  `preencherDoNucleo` (migração: só campos ainda no padrão) e `ia` (o `gerarJson` do núcleo — com `imagens`, `modelo` forçado e o `uso` de
  tokens na resposta —, o `provedor()`, o `modelo()` e os `modelos()` — o módulo nunca vê as
  chaves de IA). O etiquetador tem `etiquetarComConfianca` (confiança por tag, cache do módulo).
  `transcribe` (whisper) e `alinharAoAudio` aceitam `signal`: o pedido sai na hora e o
  processo morre quando ninguém mais espera a mesma transcrição. Os leitores de pasta do `library.ts` (`episodiosEm`,
  `arquivosEm`, `acharKeyframe`, `nomesCanonicos`, `abrangidas`, `naturalmente`) são públicos.
- **Ponte:** `window.dangai.modulos.<id>`, montada pelo preload do núcleo com um
  `invocar`/`assinar` presos ao prefixo. A ponte roda no sandbox: só `import type` e constantes.
- **Renderer:** telas cheias (`nucleo.telaCheia` deixa o resto inerte e os atalhos quietos),
  botões na tela inicial, seções nas Configurações (desde 26/11 cada módulo ligado tem a
  própria página no menu da esquerda, com as seções dele em ordem; o `depoisDe` não muda
  mais o lugar; "abrir numa seção" acha a página e rola até ela),
  comandos na paleta, barra de render, barra de status, rótulo do clipe na timeline,
  etiqueta no card dos "Projetos recentes" (`rotuloDoProjeto`: o recente guarda os ids com
  `modulos.<id>` no projeto) e `interceptarArquivos` (soltar/diálogo). O módulo usa a
  **fachada** (`src/modulos/nucleo.ts`) (com `usarEuMesmo`/`reler`: o `ModuloPublico` do próprio módulo — config pública e tem/dica
  das chaves; e o `metadata`/`gerarMetadata`: título, descrição e hashtags do roteiro, os mesmos da barra de render) e o **kit de interface** (`src/modulos/kit.ts`), nunca o `useProject` nem `@/components`
  direto; mudar os dois é combinar antes. Cada módulo tem uma fronteira de erro sempre
  montada: erro de componente — inclusive na limpeza, ao desligar — some com ele, não com a janela.
- **Ligar/desligar:** Configurações > Módulos (`Settings.modulosLigados`); desligado por padrão.
- **Eventos:** `abrirProjeto`, `depoisDeSalvar`, `depoisDeRenderizar`, `narracaoTrocada`,
  `configuracoesMudaram` (`src/modulos/ganchos.ts`). Desde a 1.98 o auto save grava no próprio
  `.dangai` (`src/store/autosave.ts`), e **não** emite `depoisDeSalvar`: ele sai no Ctrl+S e quando
  o projeto nasce (o nome pedido ao soltar a narração, `nomearProjeto`). `aplicarNoDocumento`/`gravarNoProjeto` =
  um passo de Ctrl+Z; a fachada também tem `desfazer`/`refazer`, `semSujar` (mudar sem sujar e
  sem passo — conversão ao abrir) e `esquecerDoProjeto` (tirar um campo desconhecido da raiz).
  Não há "marcar limpo" de propósito.
- **Transcrição travada** (`transcriptTravado`, `nucleo.travarTranscript`): com os tempos
  vindos da voz gerada, análise e Biblioteca não rodam o Whisper — o
  roteiro novo é casado por texto sobre esses tempos. Trocar a narração destrava.
- O `settings.json` também guarda o que não conhece (campos de versão futura, a chave
  cifrada de um módulo que não está instalado).
