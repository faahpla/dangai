import { VIDEO_FPS } from '@shared/contract'
import { cortarBlocoEm } from '@shared/cortar-bloco'
import type { GetProjeto, ProjectState, SetProjeto } from '../project'

/** Do store do editor (ver ../project.ts): cortes, limites e curva dos blocos. */
export type FatiaDosCortes = Pick<ProjectState, 'applyCurveToAll' | 'moveBoundary' | 'splitSceneAtPlayhead'>

export const fatiaDosCortes = (set: SetProjeto, get: GetProjeto): FatiaDosCortes => ({

  /**
   * A mesma curva em todas as cenas.
   *
   * Existe porque o projeto real dele tem 46 blocos: escolher o ritmo de camera
   * um a um seria 46 idas ao painel para uma decisao que quase sempre e do video
   * inteiro, nao de um bloco.
   */
  applyCurveToAll: (curve, pontos) => {
    const { plan } = get()
    if (!plan) return
    set({
      plan: {
        ...plan,
        scenes: plan.scenes.map((scene) => ({ ...scene, curve, curvePoints: pontos ?? null })),
      },
      planEdited: true,
    })
  },

  /**
   * Move a fronteira entre duas cenas, respeitando o minimo dos dois lados.
   *
   * So as duas cenas vizinhas mudam -- arrastar um limite nao pode empurrar o
   * resto da timeline em cascata, senao um ajuste pequeno reorganiza o video
   * inteiro.
   */
  moveBoundary: (index, seconds) => {
    if (get().cenasTrancadas) return
    const { plan } = get()
    if (!plan || index <= 0 || index >= plan.scenes.length) return

    const previous = plan.scenes[index - 1]!
    const next = plan.scenes[index]!

    /*
     * O ARRASTE E LIVRE. O piso de 0,6s vale na MONTAGEM, nao aqui.
     *
     * `MIN_SCENE_SEC` existe para nenhum bloco NASCER piscando, e nisso ele
     * continua mandando: e o planner, o snap e o sanitize que o respeitam. Mas
     * ele tambem barrava o ajuste a mao, e a fronteira entre dois blocos curtos
     * simplesmente nao andava -- ele arrastava e nada acontecia. Palavras dele:
     * "nao quero ser barrado quando quero expandir ou diminuir um clipe".
     *
     * Sobra o unico limite que nao e gosto e sim aritmetica: um bloco nao pode
     * ter duracao zero nem negativa, senao ele some do video e leva junto o
     * proprio meio de ser recuperado. Um frame de cada lado basta para isso, e
     * um frame e curto o suficiente para nao atrapalhar ninguem.
     */
    const umFrame = 1 / VIDEO_FPS
    const min = previous.start + umFrame
    const max = next.end - umFrame
    if (max <= min) return

    const clamped = Math.min(Math.max(seconds, min), max)

    const scenes = plan.scenes.map((scene, i) => {
      if (i === index - 1) return { ...scene, end: clamped }
      if (i === index) return { ...scene, start: clamped }
      return scene
    })

    set({ plan: { ...plan, scenes }, planEdited: true })
  },

  /**
   * Parte em dois o bloco que esta sob a agulha.
   *
   * UMA IMAGEM, UM BLOCO -- inclusive aqui. A regra vale contra o app repartir
   * sozinho, e quem aperta C esta pedindo o bloco a mais. Mas o bloco novo ganha
   * a PROPRIA entrada na lista de imagens, uma copia da que ele partiu, em vez
   * de as duas metades dividirem a mesma.
   *
   * Foi assim que a primeira versao errou. Ela deixava as duas metades com o
   * mesmo `imageIndex`, e o app inteiro conta com a igualdade "cena i usa imagem
   * i": `openLibraryToReplace` guarda o indice da CENA e depois escreve em
   * `images[indice]`. Depois de um corte, mandar trocar a segunda metade
   * trocava o clipe do bloco SEGUINTE -- que foi exatamente o que ele viu.
   *
   * Duplicar a imagem conserta isso na raiz, e de quebra faz o corte sobreviver
   * ao `sanitize`, que reconstroi o plano contando uma cena por imagem.
   */
  splitSceneAtPlayhead: () => {
    if (get().cenasTrancadas) {
      set({ error: 'A faixa de cenas está trancada. Clique no cadeado da faixa Cenas para mexer nos cortes.' })
      return
    }
    const { plan, playhead, images } = get()
    if (!plan) return
    const r = cortarBlocoEm(plan, images, playhead)
    if (!r) return
    set({
      images: r.images,
      plan: r.plan,
      planEdited: true,
      // A segunda metade fica selecionada: quem corta costuma querer mexer
      // justamente no pedaco novo.
      selectedScene: r.index + 1,
      selecionados: [],
    })
  },
})
