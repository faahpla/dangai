import { sorteio } from './estilo-do-motion'

/**
 * (2.26) O PINCEL: "esse circulo nao ta circulo... tinha que parecer aqueles
 * circulos de brush, saca?". Um traco de tinta de verdade nao e uma linha
 * grossa: sao CERDAS. Elas andam juntas no comeco, carregadas, e vao se
 * separando e falhando ate secar no fim. Aqui cada cerda e um fio com o pedaco
 * do caminho em que ela ainda tem tinta; quem desenha (src/remotion/Pincel.tsx)
 * so os faz crescer com a mao.
 *
 * Tudo sai da semente: a mesma pincelada em todo quadro e em todo render.
 */
export type Ponto = readonly [number, number]
export interface Cerda {
  d: string
  /** A grossura do fio, na unidade do desenho. */
  w: number
  /** O pedaco da pincelada (0 a 1) em que esta cerda pinta. */
  de: number
  ate: number
}
export interface Pingo {
  x: number
  y: number
  r: number
  /** Em que altura da pincelada ele cai. */
  em: number
}
export interface Pincelada {
  cerdas: Cerda[]
  pingos: Pingo[]
}

/** Um vai e vem macio: soma de ondas com fase sorteada, entre -1 e 1. */
function onda(r: () => number, quantas: readonly number[]): (s: number) => number {
  const ondas = quantas.map((f) => ({ f: f * (0.8 + r() * 0.4), fase: r() * Math.PI * 2, a: 1 / Math.sqrt(f) }))
  const soma = ondas.reduce((t, o) => t + o.a, 0)
  return (s) => ondas.reduce((t, o) => t + Math.sin(s * o.f * Math.PI * 2 + o.fase) * o.a, 0) / soma
}

/** Uma curva macia pelos pontos (o meio de cada par e o ponto, e o ponto vira a alca). */
export function curvaPor(p: readonly Ponto[]): string {
  if (p.length < 2) return ''
  const n = (v: number): string => v.toFixed(2)
  let d = `M${n(p[0]![0])} ${n(p[0]![1])}`
  for (let i = 1; i < p.length - 1; i++) {
    const [x, y] = p[i]!
    const [u, v] = p[i + 1]!
    d += `Q${n(x)} ${n(y)} ${n((x + u) / 2)} ${n((y + v) / 2)}`
  }
  const [x, y] = p.at(-1)!
  return `${d}L${n(x)} ${n(y)}`
}

/**
 * A pincelada por um caminho. `grossura` na unidade dos pontos; `secura` de 0
 * (tinta de sobra) a 1 (pincel seco, todo falhado). `quantas` cerdas: pincel
 * largo tem mais, senao cada fio vira uma tripa.
 */
export function pincelar(caminho: readonly Ponto[], grossura: number, semente: number, secura = 0.5, quantas = 34): Pincelada {
  const r = sorteio(semente, 71)
  const N = caminho.length
  const normal = caminho.map((_, i) => {
    const [ax, ay] = caminho[Math.max(0, i - 1)]!
    const [bx, by] = caminho[Math.min(N - 1, i + 1)]!
    const l = Math.hypot(bx - ax, by - ay) || 1
    return [-(by - ay) / l, (bx - ax) / l] as const
  })
  const aperto = onda(r, [1, 2.3, 4])
  // Encosta com forca, corre e vai levantando: e o que afina o fim.
  const pressao = (s: number): number => {
    const chega = Math.min(1, 0.62 + (s / 0.07) * 0.38)
    const levanta = s > 0.7 ? 1 - ((s - 0.7) / 0.3) ** 1.6 * 0.42 : 1
    return chega * levanta * (1 + aperto(s) * 0.13)
  }
  const cerdas: Cerda[] = []
  for (let j = 0; j < quantas; j++) {
    const lado = (j / (quantas - 1)) * 2 - 1
    const beirada = Math.abs(lado)
    const treme = onda(r, [1.1, 2.4])
    // Cerdas vizinhas andam juntas: soltas demais, a tinta vira macarrao.
    const solta = (0.35 + beirada * 1.1) / quantas
    const w = (grossura / quantas) * (1.5 + r() * 1.1) * (1 - beirada * 0.25)
    // A tinta acaba antes nas beiradas, e numa cerda ou outra do meio.
    const comeca = r() ** 2 * 0.03 + beirada * 0.012
    const acaba = 1 - (r() ** 1.5 * (0.1 + 0.34 * secura) + beirada ** 3 * 0.1)
    // As falhas: riscos sem tinta que ficam mais comuns conforme o pincel seca.
    const trechos: [number, number][] = []
    let s = comeca
    while (s < acaba) {
      const molhado = 0.12 + r() * 0.5 * (1.25 - secura * 0.6)
      const ate = Math.min(acaba, s + molhado)
      trechos.push([s, ate])
      const seca = ate < 0.35 ? 0.15 : 1
      s = ate + (r() < 0.35 + secura * 0.5 ? (0.008 + r() * 0.075 * secura) * seca : 0)
      if (s === ate) break
    }
    if (trechos.length > 0 && trechos.at(-1)![1] < acaba && trechos.length === 1 && r() < 0.6) trechos[0]![1] = acaba
    for (const [de, ate] of trechos) {
      if (ate - de < 0.004) continue
      const a = Math.floor(de * (N - 1))
      const b = Math.max(a + 2, Math.ceil(ate * (N - 1)))
      const pts: Ponto[] = []
      for (let i = a; i <= Math.min(N - 1, b); i++) {
        const t = i / (N - 1)
        const fora = (lado * 0.5 * pressao(t) + treme(t) * solta) * grossura
        pts.push([caminho[i]![0] + normal[i]![0] * fora, caminho[i]![1] + normal[i]![1] * fora])
      }
      if (pts.length > 1) cerdas.push({ d: curvaPor(pts), w, de, ate })
    }
  }
  const pingos: Pingo[] = Array.from({ length: 5 }, () => {
    const em = r() < 0.5 ? r() * 0.12 : 0.6 + r() * 0.4
    const i = Math.round(em * (N - 1))
    const longe = (0.62 + r() * 0.75) * (r() < 0.5 ? -1 : 1) * grossura
    return { x: caminho[i]![0] + normal[i]![0] * longe, y: caminho[i]![1] + normal[i]![1] * longe, r: grossura * (0.012 + r() ** 2 * 0.05), em }
  })
  return { cerdas, pingos }
}

/** O circulo de pincel em volta de (0, 0), com raios `rx` e `ry`: a mao passa do ponto em que comecou e sai por fora. */
export function circuloDePincel(semente: number, grossura = 0.13, rx = 1, ry = 1): Pincelada {
  const r = sorteio(semente, 73)
  const inicio = -2.35 + (r() - 0.5) * 0.9
  const volta = Math.PI * 2 * (1.07 + r() * 0.07)
  const torto = (r() - 0.5) * 0.7
  const achata = 0.03 + r() * 0.035
  const abre = 0.07 + r() * 0.05
  const N = 110
  const pontos: Ponto[] = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N
    const a = inicio + volta * t
    const raio = 1 + (t - 0.5) * abre + achata * Math.cos(2 * (a - torto))
    return [Math.cos(a) * raio * rx, Math.sin(a) * raio * ry]
  })
  return pincelar(pontos, grossura, semente, 0.55)
}
