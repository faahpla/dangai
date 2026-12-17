import { segundosDoClipe, VIDEO_FPS, type Scene, type ScenePlan } from './contract'
import { abrirEspaco } from './indices'

/**
 * CORTA O BLOCO que contem `playhead` em dois (o C da linha do tempo, e a
 * pausa para o meme). A segunda metade continua o clipe de onde a primeira
 * parou. null = nao ha bloco ali, ou o corte cairia a menos de um quadro da
 * ponta.
 */
export function cortarBlocoEm<I extends { id: string }>(
  plan: ScenePlan,
  images: readonly I[],
  playhead: number,
  /** O que entra no id da copia: quem cortou (o C dele, ou a dinamica do rosto). */
  marca = 'corte',
): { images: I[]; plan: ScenePlan; index: number } | null {

    const index = plan.scenes.findIndex(
      (scene) => playhead > scene.start && playhead < scene.end,
    )
    if (index === -1) return null

    const scene = plan.scenes[index]!
    /*
     * O CORTE TAMBEM E LIVRE, pelo mesmo motivo do arraste.
     *
     * Exigia 0,6s de cada lado, com o argumento de que as metades precisavam
     * nascer utilizaveis. Mas quem aperta C escolheu o ponto, e o bloco curto
     * que sai dali pode ser esticado na linha do tempo -- que agora tambem nao
     * barra ninguem. A regra so atrapalhava quem queria um quadro isolado no
     * fim de um bloco.
     *
     * Fica o limite aritmetico: um frame de cada lado, senao o corte produziria
     * um bloco de duracao zero, que some do video.
     */
    const umFrame = 1 / VIDEO_FPS
    if (playhead - scene.start < umFrame) return null
    if (scene.end - playhead < umFrame) return null

    const original = images[scene.imageIndex]
    if (!original) return null
    const originalB = scene.imageIndexB === null ? undefined : images[scene.imageIndexB]

    /*
     * Tela dividida ganha copia das DUAS metades.
     *
     * Copiar so a de cima deixava as duas metades do corte com a mesma imagem
     * de baixo -- e trocar a de baixo de uma trocava a da outra, o mesmo
     * defeito que a copia existe para evitar.
     *
     * As copias entram logo DEPOIS da original: na fita da Biblioteca as
     * imagens aparecem na ordem dos blocos, e mandar a copia para o fim da
     * lista poria na tela uma ordem que nao existe na linha do tempo.
     */
    const sufixo = `+${marca}${Math.round(playhead * 1000)}`
    const copias = [
      { ...original, id: `${original.id}${sufixo}` },
      ...(originalB ? [{ ...originalB, id: `${originalB.id}${sufixo}` }] : []),
    ]
    const at = Math.max(scene.imageIndex, scene.imageIndexB ?? -1) + 1
    const reindexar = (alvo: Scene): Scene => abrirEspaco(alvo, at, copias.length)
    // Em segundos DO CLIPE: com a velocidade (2.21), o clipe anda mais ou menos que a agulha.
    const andou = segundosDoClipe(scene, playhead - scene.start)

    const scenes = [
      ...plan.scenes.slice(0, index).map(reindexar),
      { ...reindexar(scene), end: playhead },
      {
        ...reindexar(scene),
        imageIndex: at,
        imageIndexB: originalB ? at + 1 : null,
        start: playhead,
        /*
         * O clipe CONTINUA de onde parou, em vez de rebobinar.
         *
         * Um print ignora este campo. Num clipe, herdar o sourceStart do bloco
         * inteiro faria a segunda metade repetir o mesmo trecho que a primeira
         * acabou de mostrar -- que e o oposto de cortar. Vale para as duas
         * metades da tela dividida.
         */
        sourceStart: scene.sourceStart + andou,
        sourceStartB: (scene.sourceStartB ?? 0) + andou,
        // Corte seco entre as metades: uma transicao aqui inventaria um efeito
        // que ele nao pediu, bem no ponto onde ele mandou cortar.
        transitionIn: 'cut' as const,
      },
      ...plan.scenes.slice(index + 1).map(reindexar),
    ]

    return { images: [...images.slice(0, at), ...copias, ...images.slice(at)], plan: { ...plan, scenes }, index }
}
