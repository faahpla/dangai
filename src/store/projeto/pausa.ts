import { MOTION_CURVE_DEFAULT, VIDEO_FPS } from '@shared/contract'
import { duracaoDoTrecho } from '@shared/contract'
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
export type FatiaDaPausa = Pick<ProjectState, 'inserirPausaParaMeme'>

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

    set({ busy: 'Abrindo a pausa na narração...' })
    const nova = await window.dangai.narracaoComPausa(inicio.audio.path, em, duracao)
    if (!nova.ok) {
      set({ busy: null, error: nova.error })
      return
    }
    const analise = await window.dangai.analyzeAudio(nova.value)
    if (!analise.ok) {
      set({ busy: null, error: analise.error })
      return
    }
    // O som do meme (video sem audio: so a imagem).
    const som = imagem ? null : await window.dangai.analyzeAudio(meme)

    /*
     * O rosto dele tambem espera o meme: o video e cortado de novo com a pausa.
     * A edicao de audio e quem sabe os cortes; narracao que nao e a dela nao tem
     * como, e ai a pausa nao entra (a boca ficaria atrasada ate o fim).
     */
    const daEdicao = inicio.edicaoDeAudio?.saida && mesmoCaminho(inicio.edicaoDeAudio.saida, inicio.audio.path) ? inicio.edicaoDeAudio : null
    let rosto = inicio.rosto
    if (rosto) {
      const doRosto = daEdicao
        ? await assarRosto(get, edicaoComPausa(daEdicao, em, duracao, nova.value), analise.value.durationSec)
        : { rosto: null, erro: 'a narração não é a da etapa de Áudio' }
      if (!doRosto.rosto) {
        set({ busy: null, error: `A pausa não entrou: não deu para cortar o vídeo do seu rosto (${doRosto.erro ?? 'sem vídeo'}).` })
        return
      }
      rosto = doRosto.rosto
    }

    // Daqui em diante, um passo so de Ctrl+Z: tudo num set.
    fecharPassoAgora()
    const s = get()
    if (!s.audio || !s.plan || s.audio.path !== inicio.audio.path) {
      // A narracao trocou enquanto preparava: nao mistura uma com a outra.
      set({ busy: null })
      return
    }
    // A fronteira de bloco colada no ponto vai para ele (ver alinharFronteira); o bloco que passa pelo ponto e cortado.
    const alinhado = { ...s.plan, scenes: alinharFronteira(s.plan.scenes, em) }
    const cortado = cortarBlocoEm(alinhado, s.images, em)
    // O que estava tocando no ponto (insert de video, som, musica) para e volta depois do meme, de onde parou.
    const base: ProjectState = {
      ...s,
      images: cortado?.images ?? s.images,
      plan: cortado?.plan ?? alinhado,
      sobreposicoes: cortarNoPonto(s.sobreposicoes, em, (o) => o.tipo === 'video'),
      trilhas: cortarNoPonto(s.trilhas, em),
      captions: s.captionsEdited ? dividirLegendasNoPonto(s.captions, Math.round(em * VIDEO_FPS)) : s.captions,
    }
    const mapa = mapaDaPausa(em, duracao)
    const transcricao = base.transcript ? transcricaoNosTemposNovos(base.transcript, mapa) : null
    const levado = projetoNosTemposNovos(base, mapa, analise.value.durationSec, transcricao)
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

    // A etapa de Audio tambem ganha a pausa, se a narracao do video e a dela.
    const edicao = s.edicaoDeAudio && s.edicaoDeAudio.saida && mesmoCaminho(s.edicaoDeAudio.saida, s.audio.path)
      ? edicaoComPausa(s.edicaoDeAudio, em, duracao, nova.value)
      : s.edicaoDeAudio

    set({
      images: base.images,
      ...levado,
      audio: analise.value,
      edicaoDeAudio: edicao,
      rosto,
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
})
