import { emLetraAlta, larguraAlta, temAcentoEmCima, type Forma } from './letras-do-cartaz'

/**
 * (2.31) O TEXTO GIGANTE: a letra que estica do Dangai enchendo o espaco pedido.
 * A largura manda na grossura do traco e a altura so estica a haste. Aqui esta
 * onde cada palavra cai; quem pinta e o Texto.tsx.
 */

/** A altura da letra, na medida dela (a largura comum e 48): menos fica gorda, mais vira palito. */
const BAIXA = 74
const ALTA = 270
/** A altura que mais agrada: e para ela que a quebra de linha puxa. */
const BOA = 150
const ESPACO = 9
const ENTRE_PALAVRAS = 20 + 2 * ESPACO
const ENTRE_LINHAS = 26
/** O que o acento ocupa em cima da letra. */
const ACENTO = 30

export interface PalavraNoGigante {
  /** O indice dela no texto. */
  i: number
  x: number
  /** O PE da palavra: ela cresce dali para cima. */
  y: number
}
export interface Gigante {
  /** O desenho, na medida da letra; vezes `escala` da os px do video. */
  largura: number
  altura: number
  escala: number
  h: number
  palavras: PalavraNoGigante[]
}

const soma = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0)

function montar(palavras: readonly string[], linhas: readonly number[][], larguraPx: number, alturaPx: number): Gigante {
  const larguras = palavras.map((p) => larguraAlta(p, ESPACO))
  const daLinha = linhas.map((l) => soma(l.map((i) => larguras[i]!)) + ENTRE_PALAVRAS * (l.length - 1))
  const largura = Math.max(1, ...daLinha)
  const topos = linhas.map((l) => (l.some((i) => temAcentoEmCima(palavras[i]!)) ? ACENTO : 0))
  const fixo = soma(topos) + ENTRE_LINHAS * (linhas.length - 1)
  const escala = Math.min(larguraPx / largura, alturaPx / (BAIXA * linhas.length + fixo))
  const h = Math.min(ALTA, (alturaPx / escala - fixo) / linhas.length)
  const saida: PalavraNoGigante[] = []
  let y = 0
  linhas.forEach((l, n) => {
    y += topos[n]! + h
    let x = (largura - daLinha[n]!) / 2
    for (const i of l) {
      saida.push({ i, x, y })
      x += larguras[i]! + ENTRE_PALAVRAS
    }
    y += ENTRE_LINHAS
  })
  return { largura, altura: y - ENTRE_LINHAS, escala, h, palavras: saida }
}

/** `linhas` = as quebras que ele escreveu (Enter); com uma linha so, a quebra que deixa a letra mais bonita. */
export function montarGigante(linhas: readonly (readonly string[])[], larguraPx: number, alturaPx: number): Gigante {
  const palavras = linhas.flat()
  let n = 0
  const escritas = linhas.map((l) => l.map(() => n++))
  if (palavras.length < 2 || escritas.length > 1) return montar(palavras, escritas, larguraPx, alturaPx)
  const livres = Math.min(palavras.length, 9)
  let melhor = montar(palavras, escritas, larguraPx, alturaPx)
  const larguras = palavras.map((p) => larguraAlta(p, ESPACO))
  /** Linhas de tamanho parecido, e nunca um "AS" sozinho em cima de "FORMAS DO ASTA". */
  const torta = (quebras: readonly number[][]): number => {
    const l = quebras.map((q) => soma(q.map((i) => larguras[i]!)))
    const solta = quebras.some((q) => q.every((i) => palavras[i]!.replace(/[^\p{L}\p{N}]/gu, '').length <= 2 && !/\d/.test(palavras[i]!)))
    return 0.3 * (1 - Math.min(...l) / Math.max(...l)) + (solta ? 0.6 : 0)
  }
  const nota = (g: Gigante): number => Math.abs(Math.log(g.h / BOA)) - 0.35 * Math.log(g.escala)
  let menor = nota(melhor)
  for (let m = 1; m < 1 << (livres - 1); m++) {
    const quebras: number[][] = [[0]]
    for (let i = 1; i < palavras.length; i++) {
      if (i < livres && m & (1 << (i - 1))) quebras.push([i])
      else quebras.at(-1)!.push(i)
    }
    const g = montar(palavras, quebras, larguraPx, alturaPx)
    const v = nota(g) + torta(quebras)
    if (v < menor) {
      menor = v
      melhor = g
    }
  }
  return melhor
}

/** As letras de uma palavra com `h` de altura, ja lado a lado, com o topo em zero. */
export const letrasDaPalavra = (p: string, h: number): { x: number; formas: Forma[] }[] => emLetraAlta(p, h, ESPACO).letras
