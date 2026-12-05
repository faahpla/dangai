import { z } from 'zod'

/**
 * (2.22) O GRAO DE FILME do video inteiro: um chuvisco fino por cima da
 * imagem, que tira o "liso de computador" do anime e da textura de cinema.
 *
 * Desenhado com UM ladrilho de ruido (gerado uma vez, sempre o mesmo) que pula
 * de lugar a cada quadro -- leve no preview e no render. Vai por cima das cenas
 * e dos inserts, e por baixo da legenda e da marca d'agua: o texto fica limpo.
 */
export const TAMANHOS_DO_GRAO = ['fino', 'medio', 'grosso'] as const
export type TamanhoDoGrao = (typeof TAMANHOS_DO_GRAO)[number]

export const NOME_DO_TAMANHO: Record<TamanhoDoGrao, string> = {
  fino: 'Fino',
  medio: 'Médio',
  grosso: 'Grosso',
}

export const graoSchema = z.object({
  /** 0 a 1: quanto o grao aparece. */
  intensidade: z.number().min(0).max(1),
  tamanho: z.enum(TAMANHOS_DO_GRAO).catch('medio').default('medio'),
})
export type Grao = z.output<typeof graoSchema>

export const GRAO_PADRAO: Grao = { intensidade: 0.35, tamanho: 'medio' }

/** Quanto o ladrilho cresce em cada tamanho (sobre a escala do video). */
export const ESCALA_DO_TAMANHO: Record<TamanhoDoGrao, number> = { fino: 1.15, medio: 1.8, grosso: 2.7 }

/** A opacidade da camada de grao para uma intensidade (calibrada a olho no MP4). */
export function opacidadeDoGrao(intensidade: number): number {
  return Math.min(Math.max(intensidade, 0), 1) * 0.75
}

/**
 * Onde o ladrilho cai neste quadro: um salto pseudo-aleatorio, mas sempre o
 * MESMO para o mesmo quadro -- o render em pedacos paralelos e o preview tem
 * de ver o mesmo grao no mesmo instante.
 */
export function saltoDoGrao(quadro: number): { x: number; y: number } {
  let t = (quadro + 1) * 0x9e3779b1
  t = Math.imul(t ^ (t >>> 16), 0x85ebca6b)
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35)
  t ^= t >>> 16
  const x = (t >>> 0) / 4294967296
  let u = (quadro + 7) * 0x27d4eb2f
  u = Math.imul(u ^ (u >>> 15), 0x165667b1)
  u ^= u >>> 13
  const y = (u >>> 0) / 4294967296
  return { x, y }
}
