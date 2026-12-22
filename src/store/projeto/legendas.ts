import { regrasDaLegendaSchema, VIDEO_FPS } from '@shared/contract'
import { cutCandidatesFrom } from '@shared/plan'
import { cenasNoQuadro, mapaDasPalavras } from '@shared/ataque-da-fala'
import { duracaoDoTrecho, type CaptionBlock } from '@shared/contract'
import { cortarLegenda } from '@shared/legenda-na-timeline'
import { corteNaPalavra, retemporizar } from '@shared/legendas'
import { avisar } from '../aviso'
import type { GetProjeto, ProjectState, SetProjeto } from '../project'
import { legendasDoPlano, palavrasDasLegendas } from './apoio'
import { projetoNosTemposNovos } from './escolha-de-cenas'

/** Do store do editor (ver ../project.ts): o roteiro e as legendas. */
export type FatiaDasLegendas = Pick<ProjectState, 'setScript' | 'openScript' | 'openCaptions' | 'mergeCaptions' | 'splitCaption' | 'editCaptionWord' | 'editCaptionText' | 'escolherLegenda' | 'trocarLegenda' | 'cortarLegendaNaAgulha' | 'apagarLegenda' | 'resetCaptions' | 'setCaptionRules' | 'ressincronizarLegendas'>

export const fatiaDasLegendas = (set: SetProjeto, get: GetProjeto): FatiaDasLegendas => ({

  setScript: async (script) => {
    const clean = script?.trim() ? script : null
    // Colado na etapa do Roteiro: um roteiro do Resumo de mangá traz os quadrinhos de cada frase.
    if (clean) await get().reconhecerRoteiroDeManga(clean)
    // Roteiro novo refaz as legendas do zero: manter as antigas seria misturar
    // texto de duas fontes.
    set({ script: clean, captionsEdited: false, scriptNote: null })
    await get().analyze()
  },

  openScript: (open) => set({ scriptOpen: open }),

  openCaptions: (open) => set(open ? { captionsOpen: true, binsOpen: false } : { captionsOpen: false }),

  /**
   * Junta blocos vizinhos. O bloco resultante vai do inicio do primeiro ao fim
   * do ultimo e carrega todas as palavras, cada uma com o proprio tempo -- o
   * realce palavra a palavra continua funcionando depois da mesclagem.
   */
  mergeCaptions: (indices) => {
    const ordered = [...new Set(indices)].sort((a, b) => a - b)
    if (ordered.length < 2) return

    const { captions } = get()
    const first = ordered[0]!
    const last = ordered.at(-1)!
    if (first < 0 || last >= captions.length) return
    // Mesclar blocos separados deixaria um buraco de tempo dentro do bloco.
    if (last - first + 1 !== ordered.length) return

    const group = captions.slice(first, last + 1)
    const merged: CaptionBlock = {
      from: group[0]!.from,
      durationInFrames: Math.max(
        group.at(-1)!.from + group.at(-1)!.durationInFrames - group[0]!.from,
        1,
      ),
      words: group.flatMap((block) => block.words),
    }

    set({
      captions: [...captions.slice(0, first), merged, ...captions.slice(last + 1)],
      captionsEdited: true,
    })
  },

  /**
   * Quebra um bloco em dois, com a palavra indicada abrindo o segundo. Os
   * tempos vem das proprias palavras, entao nenhuma legenda passa a aparecer
   * fora do momento em que e dita.
   */
  splitCaption: (index, wordIndex) => {
    const { captions } = get()
    const block = captions[index]
    if (!block) return
    if (wordIndex <= 0 || wordIndex >= block.words.length) return

    const head = block.words.slice(0, wordIndex)
    const tail = block.words.slice(wordIndex)
    const cut = tail[0]!.from

    const first: CaptionBlock = {
      from: block.from,
      durationInFrames: Math.max(cut - block.from, 1),
      words: head,
    }
    const second: CaptionBlock = {
      from: cut,
      durationInFrames: Math.max(block.from + block.durationInFrames - cut, 1),
      words: tail,
    }

    set({
      captions: [...captions.slice(0, index), first, second, ...captions.slice(index + 1)],
      captionsEdited: true,
    })
  },

  editCaptionWord: (index, wordIndex, text) => {
    const { captions } = get()
    const block = captions[index]
    if (!block || !block.words[wordIndex]) return

    const words = block.words.map((word, i) => (i === wordIndex ? { ...word, text } : word))
    set({
      captions: captions.map((item, i) => (i === index ? { ...item, words } : item)),
      captionsEdited: true,
    })
  },

  editCaptionText: (index, text) => {
    const { captions } = get()
    const block = captions[index]
    const tokens = text.trim().split(/\s+/).filter((t) => t.length > 0)
    if (!block || tokens.length === 0) return

    /*
     * Mesmo numero de palavras: so o texto muda, cada palavra no seu tempo.
     * Numero diferente: nao ha como saber qual palavra nova e qual velha, e o
     * tempo do bloco e repartido pelo tamanho de cada uma -- a mesma conta do
     * dividir do LegendAI. O bloco nao sai do lugar em nenhum dos casos.
     */
    let words: CaptionBlock['words']
    if (tokens.length === block.words.length) {
      words = block.words.map((w, i) => ({ ...w, text: tokens[i]! }))
    } else {
      const pesos = tokens.map((t) => Math.max(t.length, 1))
      const soma = pesos.reduce((a, b) => a + b, 0)
      const fim = block.from + block.durationInFrames
      let cursor = block.from
      let acumulado = 0
      words = tokens.map((t, i) => {
        acumulado += pesos[i]!
        const ate = i === tokens.length - 1 ? fim : Math.round(block.from + (block.durationInFrames * acumulado) / soma)
        const from = Math.min(cursor, fim - 1)
        const to = Math.max(Math.min(ate, fim), from + 1)
        cursor = to
        return { text: t, from, durationInFrames: to - from }
      })
    }
    set({
      captions: captions.map((item, i) => (i === index ? { ...item, words } : item)),
      captionsEdited: true,
    })
  },

  /*
   * A LEGENDA NA LINHA DO TEMPO: escolher, arrastar, cortar e apagar como um
   * clipe -- "deixa a legenda ser editada manualmente na timeline tambem". As
   * contas moram em shared/legenda-na-timeline.ts.
   */
  escolherLegenda: (index) =>
    // Escolher uma legenda solta o clipe escolhido: o C e o Delete passam a ser dela.
    set(index === null ? { legendaEscolhida: null } : { legendaEscolhida: index, clipeSelecionado: null, outrosClipes: [] }),

  trocarLegenda: (index, bloco) => {
    const { captions } = get()
    if (!captions[index]) return
    set({ captions: captions.map((item, i) => (i === index ? bloco : item)), captionsEdited: true })
  },

  cortarLegendaNaAgulha: () => {
    const { captions, legendaEscolhida, playhead } = get()
    const bloco = legendaEscolhida === null ? undefined : captions[legendaEscolhida]
    if (legendaEscolhida === null || !bloco) return
    const quadro = Math.round(playhead * VIDEO_FPS)
    const dentro = quadro > bloco.from && quadro < bloco.from + bloco.durationInFrames
    const partes = cortarLegenda(bloco, quadro)
    if (!partes) {
      avisar(
        !dentro
          ? 'Leve a agulha para dentro da legenda escolhida para cortar ali.'
          : bloco.words.length < 2
            ? 'Essa legenda tem uma palavra só: não há o que cortar. Puxe as pontas para mudar a duração.'
            : 'Perto demais da ponta: cada parte precisa ficar com uma palavra.',
      )
      return
    }
    set({
      captions: [...captions.slice(0, legendaEscolhida), ...partes, ...captions.slice(legendaEscolhida + 1)],
      captionsEdited: true,
      // A parte da direita fica escolhida: o proximo C continua cortando para a frente.
      legendaEscolhida: legendaEscolhida + 1,
    })
  },

  apagarLegenda: (index) => {
    const { captions } = get()
    if (!captions[index]) return
    set({ captions: captions.filter((_, i) => i !== index), captionsEdited: true, legendaEscolhida: null })
  },

  resetCaptions: () => {
    set({ captions: legendasDoPlano(get().transcript, get().captionRules, get().plan), captionsEdited: false })
  },

  setCaptionRules: (patch) => {
    const parsed = regrasDaLegendaSchema.safeParse({ ...get().captionRules, ...patch, noSom: true })
    if (!parsed.success) return
    const regras = parsed.data
    const { transcript, captions, captionsEdited } = get()
    /*
     * Legenda editada NAO e refeita: mesclar e dividir sao decisoes dele. Ela
     * so ganha os tempos pelas regras novas -- adiantar, fechar vaos, duracao.
     */
    const novas = !captionsEdited
      ? legendasDoPlano(transcript, regras, get().plan)
      : retemporizar(captions, palavrasDasLegendas(captions, transcript), regras)
    set({ captionRules: regras, captions: novas })
  },

  ressincronizarLegendas: async () => {
    const { audio, transcript } = get()
    if (!audio || !transcript || transcript.words.length === 0) return
    set({ busy: 'Sincronizando tudo com a narração...', error: null })
    /*
     * (2.30) Ja sincronizado antes: falta so encostar cada palavra na subida do
     * som, que leva menos de um segundo. Sem sincronia nenhuma, o modelo mede tudo
     * (e ja devolve encostado).
     */
    let tempos: readonly { start: number; end: number }[]
    if (transcript.noSom) {
      // As palavras ja estao no som: so os blocos e as legendas voltam para elas.
      tempos = transcript.words
    } else if (transcript.alinhado) {
      const r = await window.dangai.encostarNoSom(audio.path, transcript.words.map(({ start, end }) => ({ start, end })))
      if (!r.ok) {
        set({ busy: null, error: `Não deu para sincronizar: ${r.error}` })
        return
      }
      tempos = r.value
    } else {
      const r = await window.dangai.sincronizarLegendas(
        audio.path,
        transcript.words.map((w) => w.text),
      )
      if (!r.ok) {
        set({ busy: null, error: `Não deu para sincronizar: ${r.error}` })
        return
      }
      // O mesmo limite do LegendAI: abaixo disto o texto nao e o que se ouve.
      if (r.value.score < 0.35) {
        set({
          busy: null,
          error: 'A sincronia não reconheceu o texto na narração. Confira se o roteiro e deste áudio.',
        })
        return
      }
      tempos = r.value.tempos
    }
    // Trocou de projeto ou de narracao enquanto media: nao mexe no que esta aberto agora.
    if (get().audio?.path !== audio.path || get().transcript !== transcript) {
      set({ busy: null })
      return
    }
    const words = transcript.words.map((w, i) => ({
      ...w,
      start: tempos[i]!.start,
      end: Math.max(tempos[i]!.end, tempos[i]!.start),
    }))
    const novo = {
      ...transcript,
      words,
      cutCandidates: cutCandidatesFrom(words, transcript.segments),
      alinhado: true,
      noSom: true,
    }
    const { captions, captionsEdited, captionRules, plan } = get()
    /*
     * TUDO ANDA JUNTO (2.30): bloco, legenda, som e clipe de cima ficam em cima da
     * mesma palavra de antes. So a legenda andar era o que deixava a imagem trocando
     * num ponto e o texto noutro.
     */
    const levado = projetoNosTemposNovos(get(), mapaDasPalavras(transcript.words, words), audio.durationSec, novo)
    const scenes = levado.plan && cenasNoQuadro(levado.plan.scenes.map((c, i) => (i === 0 ? c : { ...c, start: corteNaPalavra(c.start, words) })))
    if (levado.plan && scenes) levado.plan = { ...levado.plan, scenes }
    const trilhas = levado.trilhas?.map((t) => {
      // Duas musicas coladas na mesma faixa continuam coladas, sem uma por cima da outra.
      const seguinte = levado.trilhas!.filter((o) => o.faixa === t.faixa && o.at > t.at).sort((a, b) => a.at - b.at)[0]
      const passa = seguinte ? t.at + duracaoDoTrecho(t) - seguinte.at : 0
      return passa > 0 && passa < 0.2 ? { ...t, usarSec: duracaoDoTrecho(t) - passa } : t
    })
    const mudaram = plan && levado.plan ? levado.plan.scenes.filter((c, i) => Math.abs(c.start - (plan.scenes[i]?.start ?? c.start)) > 0.02).length : 0
    set({
      ...levado,
      ...(trilhas ? { trilhas } : {}),
      captions: captionsEdited
        ? retemporizar(captions, palavrasDasLegendas(captions, novo), captionRules)
        : legendasDoPlano(novo, captionRules, levado.plan ?? null),
      busy: null,
      projectDirty: true,
    })
    avisar(
      mudaram > 0
        ? `Sincronizado: ${mudaram} ${mudaram === 1 ? 'bloco andou' : 'blocos andaram'} para o começo da fala, com a legenda e os sons junto.`
        : 'Já estava tudo no lugar: blocos e legendas começam junto com a fala.',
    )
  },
})
