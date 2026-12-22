import { duracaoDoTrecho, MOTION_CURVE_DEFAULT, TEXTO_PADRAO, tocaDaSobreposicao, VIDEO_FPS, type Scene } from '@shared/contract'
import { cenasNoQuadro } from '@shared/ataque-da-fala'
import type { FalaDaCena } from '@shared/cena-fala'
import { abrirEspaco } from '@shared/indices'
import { ehMusica, musicaNaPausa } from '@shared/parar-musica'
import { faixaLivre } from '@shared/som-preso'
import {
  alinharFronteira,
  cortarNoPonto,
  dividirLegendasNoPonto,
  edicaoComPausa,
  mapaDaPausa,
  MENOR_PAUSA_SEC,
  mesmoCaminho,
  pontoDaPausa,
} from '@shared/pausa'
import { transcricaoNosTemposNovos } from '@shared/reajustar-tempos'
import type { GetProjeto, ProjectState, SetProjeto } from '../project'
import { avisar } from '../aviso'
import { fecharPassoAgora } from '../undo'
import { ondaDoTrecho } from './apoio'
import { assarRosto } from './rosto'
import { cortarBlocoEm } from '@shared/cortar-bloco'
import { projetoNosTemposNovos } from './escolha-de-cenas'

/**
 * A PAUSA PARA O MEME (02/12), no projeto: ver shared/pausa.ts.
 *
 * Com a agulha onde ele quer, escolhe o meme (video ou imagem):
 *  1. o ponto vai para a ponta da palavra mais perto (nunca corta uma fala);
 *  2. a narracao ganha um silencio do tamanho do meme ali (um arquivo novo ao
 *     lado; o de antes fica, para o Ctrl+Z);
 *  3. o bloco que tocava ali e cortado: a primeira metade fica embaixo do
 *     meme, a segunda continua o clipe de onde parou, depois do meme;
 *  4. legendas, palavras, cenas, sons, musica e inserts depois do ponto andam
 *     o tamanho do meme -- a legenda continua casada com a fala;
 *  5. o meme entra numa faixa de video nova, por cima de tudo, cobrindo a
 *     tela, e o som dele numa faixa de audio livre.
 * Tudo isso e UM passo de Ctrl+Z.
 */
export type FatiaDaPausa = Pick<ProjectState, 'inserirPausaParaMeme' | 'deixarACenaFalar'>

interface Aberta {
  audio: NonNullable<ProjectState['audio']>
  rosto: ProjectState['rosto']
}

/** A narracao com o silencio (um arquivo novo ao lado), e o rosto dele cortado de novo com ele. null = nao deu, e o motivo ja esta na tela. */
async function abrirNaNarracao(set: SetProjeto, get: GetProjeto, inicio: ProjectState, em: number, duracao: number): Promise<Aberta | null> {
  set({ busy: 'Abrindo a pausa na narração...' })
  const nova = await window.dangai.narracaoComPausa(inicio.audio!.path, em, duracao)
  if (!nova.ok) {
    set({ busy: null, error: nova.error })
    return null
  }
  const analise = await window.dangai.analyzeAudio(nova.value)
  if (!analise.ok) {
    set({ busy: null, error: analise.error })
    return null
  }
  /*
   * O rosto dele tambem espera: o video e cortado de novo com a pausa. A edicao
   * de audio e quem sabe os cortes; narracao que nao e a dela nao tem como, e ai
   * a pausa nao entra (a boca ficaria atrasada ate o fim).
   */
  let rosto = inicio.rosto
  if (rosto) {
    const daEdicao = inicio.edicaoDeAudio?.saida && mesmoCaminho(inicio.edicaoDeAudio.saida, inicio.audio!.path) ? inicio.edicaoDeAudio : null
    const doRosto = daEdicao
      ? await assarRosto(get, edicaoComPausa(daEdicao, em, duracao, nova.value), analise.value.durationSec)
      : { rosto: null, erro: 'a narração não é a da etapa de Áudio' }
    if (!doRosto.rosto) {
      set({ busy: null, error: `A pausa não entrou: não deu para cortar o vídeo do seu rosto (${doRosto.erro ?? 'sem vídeo'}).` })
      return null
    }
    rosto = doRosto.rosto
  }
  return { audio: analise.value, rosto }
}

/** A narracao nova, o rosto e a etapa de Audio (que tambem ganha a pausa, se a narracao do video e a dela). */
function edicaoCom(s: ProjectState, aberta: Aberta, em: number, duracao: number): Pick<ProjectState, 'audio' | 'rosto' | 'edicaoDeAudio'> {
  const dela = s.edicaoDeAudio?.saida && mesmoCaminho(s.edicaoDeAudio.saida, s.audio!.path)
  return { audio: aberta.audio, rosto: aberta.rosto, edicaoDeAudio: dela ? edicaoComPausa(s.edicaoDeAudio!, em, duracao, aberta.audio.path) : s.edicaoDeAudio }
}

/**
 * O PROJETO COM TUDO DEPOIS DE `em` ANDADO `duracao`. O bloco que toca no ponto
 * e cortado, e a primeira metade estica por baixo da pausa. `cortarSom`: quais
 * sons param no ponto e continuam depois (os outros acabam de tocar por cima).
 */
function levarParaDepois(
  s: ProjectState,
  em: number,
  duracao: number,
  duracaoNova: number,
  cortarSom?: (t: ProjectState['trilhas'][number]) => boolean,
): { base: ProjectState; levado: Partial<ProjectState> } {
  // A fronteira de bloco colada no ponto vai para ele (ver alinharFronteira); o bloco que passa pelo ponto e cortado.
  const alinhado = { ...s.plan!, scenes: alinharFronteira(s.plan!.scenes, em) }
  const cortado = cortarBlocoEm(alinhado, s.images, em)
  // O que estava tocando no ponto (insert de video, som, musica) para e volta depois da pausa, de onde parou.
  const base: ProjectState = {
    ...s,
    images: cortado?.images ?? s.images,
    plan: cortado?.plan ?? alinhado,
    sobreposicoes: cortarNoPonto(s.sobreposicoes, em, (o) => o.tipo === 'video'),
    trilhas: cortarNoPonto(s.trilhas, em, cortarSom),
    captions: s.captionsEdited ? dividirLegendasNoPonto(s.captions, Math.round(em * VIDEO_FPS)) : s.captions,
  }
  const mapa = mapaDaPausa(em, duracao)
  const transcricao = base.transcript ? transcricaoNosTemposNovos(base.transcript, mapa) : null
  const levado = projetoNosTemposNovos(base, mapa, duracaoNova, transcricao)
  /*
   * LEGENDA EDITADA A MAO que termina NO ponto: o bloco cuja fala ja acabou
   * antes da pausa para ali, e nao estica por cima do meme (a "da torre."
   * passava um quadro do ponto e ficava 2 s em cima dele). Os que comecam
   * depois andaram com o mapa.
   */
  if (base.captionsEdited && levado.captions) {
    const corte = Math.round(em * VIDEO_FPS)
    levado.captions = levado.captions.map((c, i) => {
      const antes = base.captions[i]
      if (!antes || antes.from >= corte || antes.words.some((w) => w.from >= corte)) return c
      const fim = Math.min(antes.from + antes.durationInFrames, corte)
      return {
        ...antes,
        durationInFrames: Math.max(1, fim - antes.from),
        words: antes.words.map((w) => ({ ...w, durationInFrames: Math.max(1, Math.min(w.from + w.durationInFrames, fim) - w.from) })),
      }
    })
  }
  return { base, levado }
}

export const fatiaDaPausa = (set: SetProjeto, get: GetProjeto): FatiaDaPausa => ({
  inserirPausaParaMeme: async (meme, trecho) => {
    const inicio = get()
    if (!inicio.audio || !inicio.plan) return
    if (inicio.cenasTrancadas) {
      set({ error: 'A faixa de cenas está trancada. Clique no cadeado da faixa Cenas para inserir a pausa.' })
      return
    }

    set({ busy: 'Preparando o meme...', error: null })
    const prep = await window.dangai.prepararSobreposicao(meme)
    if (!prep.ok || prep.value.tipo === 'som') {
      set({ busy: null, error: prep.ok ? 'Escolha um vídeo ou uma imagem para o meme (só som não dá).' : prep.error })
      return
    }
    const imagem = prep.value.tipo === 'image'
    /*
     * O TRECHO que ele escolheu na janela (TrechoDoMeme): a pausa tem o tamanho
     * dele, e a imagem e o som do meme comecam no mesmo ponto. Sem trecho: o
     * meme inteiro (imagem: 3 s).
     */
    const inicioDoMeme = !imagem && trecho ? Math.min(Math.max(trecho.inicioSec, 0), Math.max(prep.value.durationSec - MENOR_PAUSA_SEC, 0)) : 0
    const duracao = trecho
      ? Math.min(trecho.duracaoSec, imagem ? trecho.duracaoSec : prep.value.durationSec - inicioDoMeme)
      : imagem ? 3 : prep.value.durationSec
    if (!(duracao >= MENOR_PAUSA_SEC)) {
      set({ busy: null, error: 'O meme é curto demais para uma pausa.' })
      return
    }
    const em = pontoDaPausa(inicio.playhead, inicio.transcript?.words ?? [], inicio.audio.durationSec)

    const aberta = await abrirNaNarracao(set, get, inicio, em, duracao)
    if (!aberta) return
    // O som do meme (video sem audio: so a imagem).
    const som = imagem ? null : await window.dangai.analyzeAudio(meme)

    // Daqui em diante, um passo so de Ctrl+Z: tudo num set.
    fecharPassoAgora()
    const s = get()
    if (!s.audio || !s.plan || s.audio.path !== inicio.audio.path) {
      // A narracao trocou enquanto preparava: nao mistura uma com a outra.
      set({ busy: null })
      return
    }
    const { base, levado } = levarParaDepois(s, em, duracao, aberta.audio.durationSec)

    const sobreposicoes = levado.sobreposicoes ?? base.sobreposicoes
    const trilhas = levado.trilhas ?? base.trilhas
    // Por cima de tudo: uma faixa de video acima da mais alta.
    const faixaDoMeme = sobreposicoes.reduce((m, o) => Math.max(m, o.faixa + 1), 0)
    const agora = Date.now()
    const clipe = {
      id: `meme-${agora}-${Math.random().toString(36).slice(2, 7)}`,
      path: meme,
      fileName: meme.split(/[\\/]/).pop() ?? meme,
      tipo: prep.value.tipo,
      faixa: faixaDoMeme,
      at: em,
      durationSec: prep.value.durationSec,
      inicioSec: inicioDoMeme,
      // Sempre do tamanho da pausa: o meme acaba quando o video volta.
      usarSec: duracao,
      x: 0,
      y: 0,
      escala: 1,
      opacidade: 1,
      aspecto: prep.value.aspecto,
      espelhar: false,
      // Cobre a tela inteira: o video "pausa" atras dele.
      preencher: true,
      fadeInSec: 0,
      fadeOutSec: 0,
      rotacao: 0,
      efeito: 'nenhum' as const,
      intensidade: 0.1,
      curva: MOTION_CURVE_DEFAULT,
      pontosDaCurva: null,
      url: prep.value.url,
    }
    let somDoMeme: ProjectState['trilhas'][number] | null = null
    if (som && som.ok) {
      let faixa = 0
      while (trilhas.some((t) => t.faixa === faixa && em < t.at + duracaoDoTrecho(t) - 1e-3 && em + duracao > t.at + 1e-3)) faixa++
      somDoMeme = {
        id: `trilha-meme-${agora}-${Math.random().toString(36).slice(2, 7)}`,
        path: meme,
        fileName: som.value.fileName,
        faixa,
        at: em,
        durationSec: som.value.durationSec,
        inicioSec: inicioDoMeme,
        usarSec: Math.min(duracao, Math.max(som.value.durationSec - inicioDoMeme, 0.05)),
        gainDb: 0,
        fadeInSec: 0,
        fadeOutSec: 0,
        ...ondaDoTrecho(som.value),
        url: som.value.url,
      }
    }

    set({
      images: base.images,
      ...levado,
      ...edicaoCom(s, aberta, em, duracao),
      sobreposicoes: [...sobreposicoes, clipe],
      trilhas: somDoMeme ? [...trilhas, somDoMeme] : trilhas,
      planEdited: true,
      playhead: em,
      selectedScene: null,
      selecionados: [],
      busy: null,
      projectDirty: true,
    })
    fecharPassoAgora()
    const seg = (x: number): string => x.toFixed(1).replace('.', ',')
    avisar(`Pausa de ${seg(duracao)} s com o meme em ${seg(em)} s. A legenda e as cenas depois dela andaram junto. Ctrl+Z desfaz tudo.`, 9000)
  },

  /**
   * (2.31) DEIXAR A CENA FALAR: quando o bloco acaba, a narracao espera e o anime
   * continua com o som dele. Entra um BLOCO de verdade (com a cor, o
   * enquadramento e o corte de sempre), e nao um clipe por cima: a camada de cor
   * dele cobre a cena como cobre as outras. O som vai para uma faixa de audio, e
   * a fala, se ele quiser, vira texto. Um passo de Ctrl+Z.
   */
  deixarACenaFalar: async ({ indice, pedacos, falas, musica }) => {
    const inicio = get()
    const bloco = inicio.plan?.scenes[indice]
    if (!inicio.audio || !inicio.plan || !bloco) return
    if (inicio.cenasTrancadas) {
      set({ error: 'A faixa de cenas está trancada. Clique no cadeado da faixa Cenas para mexer nos cortes.' })
      return
    }
    set({ busy: 'Montando a cena com o som dela...', error: null })
    const montada = await window.dangai.montarCenaQueFala(inicio.audio.path, pedacos)
    if (!montada.ok) {
      set({ busy: null, error: montada.error })
      return
    }
    const arquivo = montada.value.path
    const [imagem, som] = await Promise.all([window.dangai.importImages([arquivo]), window.dangai.analyzeAudio(arquivo)])
    if (!imagem.ok || !imagem.value[0] || !som.ok) {
      set({ busy: null, error: !imagem.ok ? imagem.error : !som.ok ? som.error : 'Não deu para abrir a cena com som.' })
      return
    }
    // Um numero inteiro de quadros: a volta da narracao cai no mesmo quadro do corte.
    const duracao = Math.floor(montada.value.durationSec * VIDEO_FPS + 0.01) / VIDEO_FPS
    const palavras = inicio.transcript?.words ?? []
    const ultimo = indice === inicio.plan.scenes.length - 1
    // No ultimo bloco a cena fecha o video: entra logo depois da ultima palavra.
    const alvo = ultimo ? Math.max(bloco.start + 0.1, Math.min(bloco.end, (palavras.at(-1)?.end ?? bloco.end) + 0.15)) : bloco.end
    const em = pontoDaPausa(alvo, palavras, inicio.audio.durationSec)
    // O silencio que ja sobrava no fim da narracao toca por baixo dela: nada volta por meio segundo depois.
    const sobra = ultimo ? Math.max(0, inicio.audio.durationSec - em) : 0
    const espera = Math.max(0.2, Math.ceil((duracao - sobra) * VIDEO_FPS - 0.01) / VIDEO_FPS)

    const aberta = await abrirNaNarracao(set, get, inicio, em, espera)
    if (!aberta) return
    fecharPassoAgora()
    const s = get()
    if (!s.audio || !s.plan || s.audio.path !== inicio.audio.path) {
      set({ busy: null })
      return
    }
    const { base, levado } = levarParaDepois(s, em, espera, aberta.audio.durationSec, ehMusica)
    const cenas = levado.plan?.scenes ?? base.plan!.scenes
    // O bloco que esticou por baixo da pausa: ele acaba onde acabava, e a cena que fala fica com o resto.
    const i = cenas.findIndex((c) => c.start < em - 1e-3 && c.end > em + espera / 2)
    if (i < 0) {
      set({ busy: null, error: 'Não deu para abrir espaço para a cena neste ponto.' })
      return
    }
    const esticado = cenas[i]!
    const at = esticado.imageIndex + 1
    const fala: Scene = {
      imageIndex: at,
      imageIndexB: null,
      start: em,
      end: esticado.end,
      // Parada: quem se mexe agora e o anime.
      effect: 'nenhum',
      intensity: 0.12,
      effectB: null,
      intensityB: null,
      sourceStart: 0,
      sourceStartB: 0,
      curve: esticado.curve,
      curvePoints: null,
      camera: null,
      rotation: 0,
      transitionIn: 'cut',
    }
    // Fechando o video, nada vem depois dela.
    const resto = ultimo || aberta.audio.durationSec - fala.end < 0.4 ? [] : cenas.slice(i + 1)
    if (resto.length === 0) fala.end = aberta.audio.durationSec
    const scenes = cenasNoQuadro([...cenas.slice(0, i), { ...esticado, end: em }, fala, ...resto].map((c) => (c === fala ? c : abrirEspaco(c, at, 1))))
    const comeca = scenes[i + 1]!.start
    const images = [...base.images.slice(0, at), imagem.value[0], ...base.images.slice(at)]

    // ---------------------------------------------------------- os sons
    let trilhas = musicaNaPausa(levado.trilhas ?? base.trilhas, em, espera, musica, ultimo ? aberta.audio.durationSec : null)
    const toca = Math.min(duracao, som.value.durationSec)
    const somDaCena = {
      id: `trilha-cena-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      path: arquivo,
      fileName: som.value.fileName,
      faixa: faixaLivre(trilhas, comeca, toca, s.faixasMudas.audio),
      at: comeca,
      durationSec: som.value.durationSec,
      inicioSec: 0,
      usarSec: toca,
      // A altura ja vem certa de dentro do arquivo (cena-fala.ts): um pouco abaixo da voz dele.
      gainDb: 0,
      fadeInSec: 0,
      fadeOutSec: 0,
      ...ondaDoTrecho(som.value),
      url: som.value.url,
    }
    trilhas = [...trilhas, somDaCena]

    // -------------------------------------------- o que eles dizem, escrito
    const sobreposicoes = levado.sobreposicoes ?? base.sobreposicoes
    const cruzam = sobreposicoes.filter((o) => o.at < comeca + duracao && o.at + tocaDaSobreposicao(o) > comeca)
    const faixa = cruzam.reduce((m, o) => Math.max(m, o.faixa + 1), 0)
    const textos = falas.map((f, n) => textoDaFala(f, n, faixa, comeca, s.formato === 'long'))

    set({
      ...levado,
      images,
      plan: { ...(levado.plan ?? base.plan!), scenes },
      ...edicaoCom(s, aberta, em, espera),
      trilhas,
      sobreposicoes: [...sobreposicoes, ...textos],
      planEdited: true,
      playhead: comeca,
      selectedScene: i + 1,
      selecionados: [],
      clipeSelecionado: null,
      outrosClipes: [],
      busy: null,
      projectDirty: true,
    })
    fecharPassoAgora()
    avisar(`A cena fala por ${duracao.toFixed(1).replace('.', ',')} s ${ultimo ? 'e fecha o vídeo.' : 'e a narração volta sozinha. Tudo o que vem depois andou junto.'} Ctrl+Z desfaz.`, 9000)
  },
})

/** Uma fala do anime escrita embaixo da cena: a letra limpa, sem efeito nenhum. */
function textoDaFala(f: FalaDaCena, n: number, faixa: number, comeca: number, deitado: boolean): ProjectState['sobreposicoes'][number] {
  return {
    id: `texto-fala-${Date.now()}-${n}`,
    path: '',
    fileName: f.texto.slice(0, 40),
    tipo: 'texto',
    texto: { ...TEXTO_PADRAO, conteudo: f.texto, letra: 'limpa', negrito: true, tamanho: deitado ? 50 : 58, largura: deitado ? 0.72 : 0.84, contorno: 4, sombra: 0.7, entrelinha: 1.15 },
    faixa,
    at: comeca + f.inicio,
    durationSec: 3600,
    inicioSec: 0,
    usarSec: f.fim - f.inicio,
    x: 0,
    y: deitado ? 38 : 24,
    escala: 1,
    opacidade: 1,
    aspecto: 16 / 9,
    rotacao: 0,
    efeito: 'nenhum',
    intensidade: 0.1,
    curva: MOTION_CURVE_DEFAULT,
    pontosDaCurva: null,
    espelhar: false,
    fadeInSec: 0,
    fadeOutSec: 0,
    url: '',
  }
}
