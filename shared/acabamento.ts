import { z } from 'zod'
import type { AjusteDeCor } from './contract'

/**
 * (2.24) O ACABAMENTO DE CINEMA da camada de ajuste: vinheta, brilho que vaza
 * das luzes, franja de cor da lente, camera na mao, luz entrando e barras.
 * Vale para tudo o que esta embaixo da camada, no trecho dela, como a cor.
 *
 * O grao de filme (shared/grao.ts) e a outra metade disso, e e do video todo.
 */
const forca = z.number().min(0).max(1).catch(0).default(0)
export const acabamentoSchema = z.object({
  vinheta: forca,
  /** As luzes vazam para os lados (o "glow" de filme). */
  brilho: forca,
  /** A franja vermelha/azul das bordas, de lente. */
  aberracao: forca,
  /** A camera na mao: um balanco leve, nunca igual. */
  tremor: forca,
  /** Uma luz quente que passeia pela borda. */
  luz: forca,
  barras: forca,
})
export type Acabamento = z.infer<typeof acabamentoSchema>
export const ACABAMENTO_NEUTRO: Acabamento = acabamentoSchema.parse({})

export const CAMPOS_DO_ACABAMENTO: readonly { id: keyof Acabamento; nome: string; dica: string }[] = [
  { id: 'vinheta', nome: 'Vinheta', dica: 'Escurece os cantos e leva o olho para o meio' },
  { id: 'brilho', nome: 'Glow', dica: 'As partes claras vazam luz, como em filme' },
  { id: 'aberracao', nome: 'Franja', dica: 'A separação de cor nas bordas, de lente de verdade' },
  { id: 'tremor', nome: 'Câmera', dica: 'Um balanço leve, como se alguém segurasse a câmera' },
  { id: 'luz', nome: 'Luz', dica: 'Uma luz quente que passeia pela borda do quadro' },
  { id: 'barras', nome: 'Barras', dica: 'As faixas pretas de cinema em cima e embaixo' },
]

export interface Clima {
  nome: string
  dica: string
  acabamento: Acabamento
  /** A cor que combina: so entra numa camada que ainda nao foi corrigida. */
  cor: Partial<AjusteDeCor>
}

const com = (a: Partial<Acabamento>): Acabamento => ({ ...ACABAMENTO_NEUTRO, ...a })

export const CLIMAS: readonly Clima[] = [
  {
    nome: 'Cinema',
    dica: 'O acabamento discreto para o vídeo todo: cantos, um pouco de brilho e contraste',
    acabamento: com({ vinheta: 0.35, brilho: 0.22, aberracao: 0.08, tremor: 0.1 }),
    cor: { contraste: 0.08, vibrance: 0.1 },
  },
  {
    nome: 'Memória',
    dica: 'Para flashback: cor lavada, quente, luz passeando',
    acabamento: com({ vinheta: 0.55, brilho: 0.5, aberracao: 0.15, luz: 0.4, tremor: 0.2 }),
    cor: { saturacao: -0.45, temperatura: 0.22, pretos: 0.15 },
  },
  {
    nome: 'Tensão',
    dica: 'Cena pesada: frio, escuro nos cantos e a câmera nervosa',
    acabamento: com({ vinheta: 0.7, brilho: 0.1, aberracao: 0.3, tremor: 0.55 }),
    cor: { saturacao: -0.2, contraste: 0.18, temperatura: -0.15 },
  },
  {
    nome: 'Sonho',
    dica: 'Romance e cena bonita: luz vazando e cor suave',
    acabamento: com({ vinheta: 0.15, brilho: 0.75, luz: 0.3 }),
    cor: { contraste: -0.06, temperatura: 0.08 },
  },
  {
    nome: 'Impacto',
    dica: 'Para o golpe ou a revelação: um trecho curto, a câmera treme e a cor separa',
    acabamento: com({ vinheta: 0.4, brilho: 0.35, aberracao: 0.85, tremor: 1 }),
    cor: { contraste: 0.15 },
  },
]

export function acabamentoNeutro(a: Acabamento | null | undefined): boolean {
  return !a || Object.values(a).every((v) => v === 0)
}

/** O acabamento na intensidade `q` (o fade da camada entra e sai aos poucos). */
export function acabamentoCom(a: Acabamento, q: number): Acabamento {
  const k = Math.min(Math.max(q, 0), 1)
  return Object.fromEntries(Object.entries(a).map(([c, v]) => [c, v * k])) as Acabamento
}

/**
 * A CAMERA NA MAO no instante `t`: ondas de frequencias que nunca se alinham,
 * lentas embaixo (o corpo) e curtas em cima (a mao). Nada sorteado: o mesmo
 * segundo da sempre a mesma pose, no preview e em cada pedaco do render.
 * Devolve % do quadro, graus e a escala que esconde a borda.
 */
export function cameraNaMao(t: number, quanto: number): { x: number; y: number; giro: number; escala: number } {
  if (quanto <= 0) return { x: 0, y: 0, giro: 0, escala: 1 }
  const onda = (f: number, fase: number): number => Math.sin(2 * Math.PI * f * t + fase)
  const x = 0.55 * onda(0.31, 0.4) + 0.28 * onda(0.83, 2.1) + 0.17 * onda(2.3, 4.7)
  const y = 0.5 * onda(0.37, 3.3) + 0.3 * onda(0.97, 0.9) + 0.2 * onda(2.7, 1.6)
  const g = 0.6 * onda(0.23, 5.1) + 0.4 * onda(0.71, 1.2)
  // Pouco quase nao se nota; muito e um terremoto de 2,2% da tela.
  const a = quanto ** 1.3
  return { x: x * 2.2 * a, y: y * 1.6 * a, giro: g * 0.9 * a, escala: 1 + 0.075 * a }
}
