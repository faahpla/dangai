/**
 * ONDE CORTAR O VIDEO EM TRECHOS para o render (electron/services/render.ts).
 *
 * O render desenha varios trechos ao mesmo tempo, cada um num Chrome que fecha
 * no fim dele. O que enche a memoria de um Chrome nao e o tempo do trecho: e
 * quantos CLIPES diferentes ele abre -- o decodificador de cada clipe fica
 * vivo ate o Chrome fechar (medido em 04/12: ~100 MB por clipe 1080p; um
 * trecho de 20 s do Long Form, um clipe por segundo, chegava a 3 GB, e seis
 * deles deixaram a maquina com 0,6 GB livres). Por isso o trecho fecha no que
 * vier primeiro: o teto de quadros ou o teto de clipes.
 *
 * Puro de proposito: o teste (scripts/teste/v-trechos.ts) confere sem Remotion.
 */

/**
 * Quantos Chromes desenham ao mesmo tempo: o que couber no processador, na
 * memoria e na placa de video (null = nao deu para ler, nao limita).
 *
 * Medido na maquina do Faah: ~2,5 threads e ~2 GB cada um. Na placa, um trecho
 * comum usa 0,25 GB e um quadro de zoom ou glitch chega a 1,3 GB; cinco juntos
 * num short cheio de transicao deram 0,75 GB cada. So aperta em placa pequena.
 */
export function quantosChromes({ processadores, memoriaLivreGB, placaLivreGB }: { processadores: number; memoriaLivreGB: number; placaLivreGB: number | null }): number {
  const porProcessador = Math.floor(processadores / 2.5)
  const porMemoria = Math.floor((memoriaLivreGB - 2) / 2.2)
  const porPlaca = placaLivreGB === null ? Infinity : Math.floor((placaLivreGB - 1) / 0.75)
  return Math.max(1, Math.min(6, porProcessador, porMemoria, porPlaca))
}

/** Um uso de clipe de video: do quadro `de` ao `ate`, inclusive. */
export interface UsoDeClipe {
  url: string
  de: number
  ate: number
}

/** O minimo das props do render para saber onde cada clipe toca. */
export interface CenasParaTrechos {
  scenes: readonly {
    url: string
    kind: 'image' | 'video'
    durationInFrames: number
    transitionInFrames: number
    abaixo?: { url: string; kind: 'image' | 'video' } | null
  }[]
  rosto?: { url: string; presenca: readonly { de: number; ate: number }[] } | null | undefined
  sobreposicoes?: readonly { url: string; tipo: string; from: number; durationInFrames: number }[]
}

/** Onde cada clipe de video toca, com a mesma conta de inicio do Video.tsx. */
export function usosDeClipe(props: CenasParaTrechos): UsoDeClipe[] {
  const usos: UsoDeClipe[] = []
  let t = 0
  props.scenes.forEach((cena, i) => {
    if (i > 0) t -= cena.transitionInFrames
    const de = t
    const ate = t + cena.durationInFrames - 1
    if (cena.kind === 'video') usos.push({ url: cena.url, de, ate })
    if (cena.abaixo?.kind === 'video') usos.push({ url: cena.abaixo.url, de, ate })
    t += cena.durationInFrames
  })
  for (const o of props.sobreposicoes ?? []) {
    if (o.tipo === 'video') usos.push({ url: o.url, de: o.from, ate: o.from + o.durationInFrames - 1 })
  }
  // O video do rosto e um arquivo so: conta como um clipe enquanto esta na tela.
  for (const p of props.rosto?.presenca ?? []) usos.push({ url: props.rosto!.url, de: p.de, ate: p.ate - 1 })
  return usos.sort((a, b) => a.de - b.de)
}

export interface TetosDoTrecho {
  /** Quadros no maximo. */
  quadros: number
  /** Quadros no minimo (menos que isso gasta mais abrindo o Chrome que desenhando). */
  minimo: number
  /** Clipes diferentes no maximo. */
  clipes: number
  /** Quantos Chromes vao trabalhar: video curto vira um trecho para cada. */
  aoMesmoTempo: number
}

/** Os trechos [de, ate] (inclusive) que cobrem [inicio, fim] sem buraco nem sobra. */
export function trechosDoRender(
  usos: readonly UsoDeClipe[],
  [inicio, fim]: readonly [number, number],
  tetos: TetosDoTrecho,
): [number, number][] {
  const total = fim - inicio + 1
  const minimo = Math.max(1, Math.round(tetos.minimo))
  // Video curto: dividir igual entre os Chromes, para nenhum ficar parado.
  const alvo = Math.max(minimo, Math.min(Math.round(tetos.quadros), Math.ceil(total / Math.max(1, tetos.aoMesmoTempo))))
  const trechos: [number, number][] = []
  let de = inicio
  while (de <= fim) {
    let ate = Math.min(fim, de + alvo - 1)
    // Os clipes que ja estao tocando quando o trecho comeca.
    const abertos = new Set(usos.filter((u) => u.de <= de && u.ate >= de).map((u) => u.url))
    for (const u of usos) {
      if (u.de <= de) continue
      if (u.de > ate) break
      if (abertos.has(u.url)) continue
      if (abertos.size >= tetos.clipes) {
        // Fecha logo antes do clipe que passaria do teto -- mas nunca menor que o minimo.
        ate = Math.max(Math.min(fim, de + minimo - 1), u.de - 1)
        break
      }
      abertos.add(u.url)
    }
    // Sobra curta no fim: entra no trecho atual em vez de virar um trecho minusculo.
    if (fim - ate < minimo / 2) ate = fim
    trechos.push([de, ate])
    de = ate + 1
  }
  return trechos
}
