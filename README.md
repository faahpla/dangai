<div align="center">

<img src="build/icon.png" width="96" alt="Ícone do Dangai">

# Dangai

**Máquina de fazer shorts de recap de anime.**<br>
Você solta a narração, as prints e o roteiro. Ele devolve um MP4 9:16 pronto para publicar.

[![Última versão](https://img.shields.io/github/v/release/faahpla/dangai?label=vers%C3%A3o&color=e11d74)](https://github.com/faahpla/dangai/releases/latest)
[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?logo=windows&logoColor=white)](https://github.com/faahpla/dangai/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/faahpla/dangai/total?label=downloads&color=2ea44f)](https://github.com/faahpla/dangai/releases)

[**Baixar**](#instalar) · [Recursos](#o-que-ele-faz) · [Gerar recap](#gerar-recap) · [Desenvolver](#desenvolver)

<br>

<img src="docs/readme/00-short.webp" width="320" alt="Trecho de um short feito pelo Dangai">

<sub>Trecho de um short renderizado pelo Dangai.</sub>

</div>

---

Não é um editor de vídeo. É um caminho só, do material bruto ao arquivo final,
com ajuste manual onde importa.

<p align="center">
  <a href="https://github.com/faahpla/dangai/releases/download/showreel/Dangai-Showreel.mp4">
    <img src="docs/readme/showreel.webp" width="720" alt="Showreel do Dangai: uma linha rosa atravessa o caminho inteiro, do áudio e do roteiro até o MP4 9:16 pronto">
  </a>
  <br>
  <sub>Showreel de 30 segundos. <a href="https://github.com/faahpla/dangai/releases/download/showreel/Dangai-Showreel.mp4"><b>Ver em 1080p com som</b></a> (MP4, 35 MB).</sub>
</p>

<p align="center">
  <img src="docs/readme/01-editor.webp" width="900" alt="O editor do Dangai">
</p>

## O que ele faz

<table>
<tr>
<td width="50%" valign="top">

**Transcrição local**<br>
Whisper na sua máquina (base, small ou medium). O áudio não vai para lugar nenhum.

<img src="docs/readme/02-transcricao.webp" alt="Transcrição local">

</td>
<td width="50%" valign="top">

**Legenda pelo roteiro**<br>
O texto vem do roteiro, sem erro de escrita. Os tempos vêm da narração.

<img src="docs/readme/03-legenda.webp" alt="Legenda pelo roteiro">

</td>
</tr>
<tr>
<td valign="top">

**Cenas pela pontuação**<br>
Um ponto final fecha uma ideia. É ali que o olho aceita outra imagem.

<img src="docs/readme/04-cenas.webp" alt="Cenas cortadas pela pontuação">

</td>
<td valign="top">

**Ken Burns e transições**<br>
Zoom, pan e ritmo em cada imagem, transição entre as cenas e enquadramento por clipe.

<img src="docs/readme/05-ken-burns.webp" alt="Ken Burns e transições">

</td>
</tr>
<tr>
<td valign="top">

**SFX**<br>
Seus .mp3 e .wav entram em rodízio nas transições. Dá para pôr mais na mão, em faixas próprias.

<img src="docs/readme/06-sfx.webp" alt="SFX na timeline">

</td>
<td valign="top">

**Render 1080x1920 a −14 LUFS**<br>
23.976 fps, H.264, legendas queimadas em Komika Axis e áudio normalizado.

<img src="docs/readme/07-render.webp" alt="Render">

</td>
</tr>
<tr>
<td valign="top">

**Biblioteca de cenas**<br>
Os episódios cortados em cenas, com busca por fala, anime ou personagem.

<img src="docs/readme/08-biblioteca.webp" alt="Biblioteca de cenas">

</td>
<td valign="top">

**Upscale e legendar vídeo pronto**<br>
Para um MP4 que já existe, direto da tela inicial, fora de qualquer projeto.

<img src="docs/readme/09-ferramentas.webp" alt="Upscale e legendar vídeo pronto">

</td>
</tr>
</table>

**Etapa de Áudio.** Solte a gravação crua e ela abre numa linha do tempo com faixas (A1, A2...),
antes de tudo: cortar, apagar fechando o vão, cortar silêncios e encaixar uma correção regravada.
Os efeitos vêm na ordem: isolar a voz, nivelar, EQ, compressor, plugins VST3 e normalizar. A velocidade
muda sem mudar o tom.

**Thumbnail.** Um módulo próprio (Configurações > Módulos) para a capa 1080x1920: uma ou duas imagens,
rosto enquadrado fora da área proibida do TikTok, estilos prontos de texto, contorno, degradê, fontes do
seu PC, seta, divisor e a cor da camada de ajuste do projeto. Aceita imagem colada com Ctrl+V.
Dois controles de texto: **Brilho fora** (um halo que sai do contorno da palavra) e **Entre linhas**
(aproxima ou afasta as linhas; útil com Ç e Ã, que deixam um espaço maior, e no negativo encosta uma
palavra na outra).

**Mangá na Biblioteca.** Uma pasta por obra e uma por capítulo: os quadrinhos são recortados sozinhos e
ficam disponíveis como as cenas, sem entrar na montagem automática.

**Preview em 2x.** Aperte **L** para ver o vídeo em 2x (aparece um "2x" no canto); **L** de novo volta
a 1x. A narração e os sons acompanham. O render não muda. Os atalhos são configuráveis em
Configurações > Atalhos.

**Salva sozinho.** O projeto nasce com nome em Documentos > Dangai > Projetos e cada mudança é gravada no
próprio arquivo.

Com uma chave de IA configurada (Gemini, grátis, ou Anthropic), a distribuição das cenas passa a ser decidida
pelo conteúdo da narração. Sem chave, tudo continua funcionando, só com os
cortes pela pontuação.

## Gerar recap

Um módulo que leva **do episódio ao vídeo pronto**. Vem desligado. Para ligar:
**Configurações > Módulos**.

| | Etapa | O que acontece |
| :-: | --- | --- |
| 1 | **Episódio** | Corta o episódio em cenas e reconhece os personagens. |
| 2 | **Roteiro** | Escreve com o Gemini (plano grátis serve), no seu estilo, e um revisor confere. |
| 3 | **Voz** | Narração pelo ElevenLabs ou pelo Fish, ou importe a sua. |
| 4 | **Cenas** | Sugere as cenas de cada frase. Dá para montar grid ou escolher a cena na mão. Pode usar cenas de **episódios extras** (um flashback, por exemplo), filtrar por episódio e por minuto ("Perto do minuto"). |
| 5 | **Editor** | Abre no editor do Dangai, com a Edição rápida já aplicada. |
| 6 | **Vídeo pronto** | Depois do render: títulos, texto da thumb, descrição e hashtags. |

Se a IA não consegue ligar uma frase do roteiro ao momento do episódio (o Gemini às vezes falha), o
Dangai liga pelas palavras em comum, sem IA. Ele só usa a ligação quando há palavra forte em comum, e não
altera o roteiro salvo.

<details open>
<summary><b>Passo a passo com imagens</b></summary>

<br>

**1. Episódio.** Solte o `.mkv`. Ele corta em cenas, lê a legenda e reconhece os
personagens. Abertura e encerramento ficam fora do recap.

<img src="docs/readme/10-recap-episodio.webp" alt="Gerar recap: episódio">

**2. Roteiro.** O Gemini escreve no estilo que você ensinou, com regras fixas de
segurança do YouTube e do TikTok. Um revisor aponta o que melhorar.

<img src="docs/readme/11-recap-roteiro.webp" alt="Gerar recap: roteiro">

**3. Voz.** ElevenLabs, Fish ou um áudio seu. Antes de gerar, ele mostra quantos
caracteres vai gastar.

<img src="docs/readme/12-recap-voz.webp" alt="Gerar recap: voz">

**4. Cenas.** Sugestões para cada frase, perto do momento certo do episódio. Grid
de duas cenas, ou a cena escolhida na mão.

<img src="docs/readme/13-recap-cenas.webp" alt="Gerar recap: cenas com grid">

**5. Editor.** O projeto abre montado, com a Edição rápida: sons, música, recorte
no rosto, legenda e cor de uma vez. Tudo continua editável, e Ctrl+Z desfaz.

<img src="docs/readme/14-recap-editor.webp" alt="Gerar recap: editor com Edição rápida">

**6. Vídeo pronto.** Assim que o render termina: o vídeo, títulos, texto da thumb,
descrição e hashtags para copiar.

<img src="docs/readme/15-video-pronto.webp" alt="Tela Vídeo pronto">

</details>

## Claude Code: a skill e o MCP

O módulo **Claude (MCP)** (Configurações > Módulos) sobe um servidor local no próprio Dangai, que só aceita
conexão do seu PC e pede senha. Na seção do módulo tem o comando para conectar o [Claude Code](https://claude.com/claude-code)
(**Copiar comando**). Com ele, o Claude enxerga o projeto aberto e o Gerar recap, e edita sem fechar o app.

A skill [dangai-edicao](https://github.com/leviclementino1-creator/dangai-edicao-skill) ensina o Claude a
editar no Dangai no estilo do canal: ritmo, gancho, enquadramento no rosto, legenda, som e um checklist antes
de entregar. Ela usa as ferramentas abaixo. Requer Dangai **2.18.9+**.

| Ferramenta | O que faz |
| --- | --- |
| `estado` | o projeto aberto, a duração, o nº de cenas, sons e imagens |
| `listar_cenas` | as cenas com início, duração, **a fala** de cada uma, clipe, entrada, enquadramento e efeito |
| `ver_cenas` | a imagem do 1º e do último quadro de cada cena no recorte 9:16 (grid: as duas metades) |
| `ver_clipe` / `ver_varios` | o clipe inteiro em 8 quadros, ou até 48 clipes lado a lado, para escolher o momento |
| `editar` | um lote com todas as mudanças (cenas, sons, imagens, legenda, textos); grava e reabre o projeto |
| `conferir` | o checklist antes de entregar: rosto cortado, congelado, close sem grid, gancho, música, volume |
| `dividir_cena` | divide uma cena no segundo ou numa palavra |
| `listar_faixas` / `desfazer` | os sons e imagens por cima / volta o último lote |
| `buscar_na_biblioteca` | clipes por texto, personagem, episódio ou favoritas; ordena por movimento |
| `buscar_fala` | acha o momento de uma fala nas legendas dos episódios |
| `presets_de_legenda` | os presets salvos e o que bate com o projeto |
| `reconhecer_personagens` | o reconhecimento de personagens, com as folhas dos grupos de rostos |
| `listar_episodios` / `episodios_extras` | os episódios do Gerar recap e os extras |
| `cenas_do_recap` / `escolher_cenas_do_recap` | as sugestões de cada frase, e gravar as cenas de várias frases num pedido |
| `abrir_projeto` | abre um `.dangai` |

Para gastar pouco token, o Claude junta as mudanças num pedido só, lê só o trecho que precisa e recebe os
caminhos relativos a uma pasta (que ele pode mandar de volta assim).

## Instalar

**[⬇ Baixar o Dangai para Windows](https://github.com/faahpla/dangai/releases/latest/download/Dangai-Instalador.exe)**

O link sempre entrega a versão mais nova. As anteriores ficam em
[Releases](https://github.com/faahpla/dangai/releases).

> [!NOTE]
> O instalador não é assinado. Na primeira execução o SmartScreen avisa:
> clique em **Mais informações → Executar assim mesmo**.

## Atualizar

O app se atualiza sozinho:

1. consulta as releases;
2. baixa a versão nova em segundo plano;
3. mostra um botão na barra de status quando ela está pronta.

Reiniciar é decisão sua.

## Desenvolver

```bash
npm install
npm run dev
```

| Comando | O que faz |
| --- | --- |
| `npm run dev` | abre o app com recarga automática |
| `npm run typecheck` | TypeScript nos três processos |
| `npm run build` | typecheck + bundles do Electron e do Remotion |
| `npm run dist` | gera o instalador em `release/` |
| `npm run icon -- caminho/logo.png` | regenera `build/icon.ico` |
| `npm run sfx` | sintetiza os SFX de exemplo |

### Onde as coisas ficam

```
electron/     processo main: whisper, ffmpeg, render, arquivos
shared/       o que main e renderer precisam concordar (planos, legendas, alinhamento)
src/          interface React
src/remotion/ a composição do vídeo, a mesma no preview e no render
modulos/      módulos opcionais (modulos/recap/ é o Gerar recap, modulos/thumb/ é a Thumbnail)
```

`shared/` existe porque o preview e o render precisam chegar exatamente ao mesmo
plano. Se divergirem, o preview mente.

Dados do usuário ficam em `%APPDATA%/dangai`: chave da API, modelo do Whisper,
pasta de SFX e o Chrome do render.

## Publicar uma versão

```bash
npm version minor        # patch, se for só correção
git push
git push origin vX.Y.Z
npm run release
```

> [!IMPORTANT]
> **O push vem ANTES do release**, e o script recusa publicar sem isso.
> A tag vai num push próprio porque `--follow-tags` só envia tags **anotadas**,
> e as deste projeto são leves. `git push --follow-tags` a deixaria para trás sem
> reclamar.

`npm run release` empacota e publica pelo `gh`. Precisa do `gh` autenticado.
Para ensaiar sem publicar:

```bash
npm run release -- --dry-run
```

Ele confere sozinho, e recusa em vez de publicar errado:

| Recusa quando | |
| --- | --- |
| tree sujo | há mudança sem commit |
| tag fora do remoto | ou apontando para outro commit |
| `latest.yml` de outra versão | sobra de uma publicação anterior |
| tamanho do `.exe` | diferente do que o `latest.yml` declara |

No fim pergunta ao endpoint `releases/latest` o que o **updater** vê, e não o que
está na tag. Os apps instalados percebem sozinhos em algumas horas, ou na
próxima abertura.

<details>
<summary><b>Por que não é <code>electron-builder --publish always</code></b></summary>

<br>

Porque isso falhou três vezes seguidas, e não por configuração. O
electron-builder abre **um publisher por artefato**, cada um com a release
cacheada numa instância própria. Com o `.exe` e o `.blockmap` são duas chamadas
concorrentes que leem "a release não existe" e criam as duas. Uma ganha, a outra
recebe `422 already_exists` e **aborta o processo**, levando junto o
`latest.yml`, que só seria gerado depois.

Foi assim que a v1.24.0 saiu com duas releases na mesma tag (o GitHub elegeu
como "latest" a que estava quase vazia) e a v1.25.0 saiu sem `latest.yml`.

</details>

> [!WARNING]
> **`release/` não é limpo entre publicações.** O `latest.yml` da versão anterior
> sobrevive ali com cara de novo. Subi-lo produz uma release completa na
> aparência que diz aos apps que a versão mais recente é a velha: ninguém
> atualiza, e o sintoma aparece dias depois. O script faz essa conferência antes
> de qualquer upload.

## Privacidade

Nenhum arquivo sai da sua máquina. O áudio é transcrito localmente e as imagens
nunca são enviadas. Quando a IA está ligada, só o texto da transcrição vai para
a API, mais nada.

<sub>O módulo Gerar recap, quando ligado, manda o que cada etapa precisa para os
serviços que você escolher (Gemini, ElevenLabs, Fish), cada um com a sua chave.</sub>
