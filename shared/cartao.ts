import { z } from 'zod'
import { assenta, escapa } from './motion'

/**
 * (2.24) O CARTAO: um print, uma imagem ou um video por cima da cena deixa de
 * ser um retangulo colado e vira um objeto -- cantos redondos, sombra, um pouco
 * de perspectiva, e um balanco lento que segura o olho enquanto ele fala.
 *
 * So a pose, em conta pura; quem desenha e src/remotion/Cartao.tsx, e a caixa
 * de arrastar a area no preview usa a mesma conta.
 */

export const ENTRADAS_DO_CARTAO = ['subir', 'girar', 'aproximar', 'nenhuma'] as const
export type EntradaDoCartao = (typeof ENTRADAS_DO_CARTAO)[number]

export const cartaoSchema = z.object({
  /** Canto redondo, em px de um video de 1080. */
  cantos: z.number().min(0).max(200).catch(28).default(28),
  sombra: z.number().min(0).max(1).catch(0.6).default(0.6),
  /** Perspectiva: de lado (esquerda/direita) e para tras, em graus. */
  inclinar: z.number().min(-45).max(45).catch(-9).default(-9),
  tombar: z.number().min(-45).max(45).catch(5).default(5),
  /** O balanco lento. Zero = parado. */
  flutuar: z.number().min(0).max(1).catch(0.5).default(0.5),
  entrada: z.enum(ENTRADAS_DO_CARTAO).catch('subir').default('subir'),
  sair: z.boolean().catch(true).default(true),
  /** Desfoca e escurece o video atras, para o cartao saltar. */
  fundo: z.number().min(0).max(1).catch(0.4).default(0.4),
})
export type Cartao = z.infer<typeof cartaoSchema>
export const CARTAO_PADRAO: Cartao = cartaoSchema.parse({})

/** O cartao nasce um pouco menor que a tela, para a borda e a sombra aparecerem. */
export const ESCALA_DO_CARTAO = 0.84

export interface PoseDoCartao {
  /** Deslocamento em % do quadro. */
  x: number
  y: number
  /** Giros em graus (X = tombar, Y = de lado, Z = no plano). */
  rx: number
  ry: number
  rz: number
  s: number
  /** Quanto do cartao ja esta em cena (opacidade, e a forca do fundo). */
  o: number
}

const SEG_ENTRADA = 0.95
const SEG_SAIDA = 0.4

/** A pose em `t` segundos de um clipe de `total` segundos. */
export function poseDoCartao(c: Cartao, t: number, total: number): PoseDoCartao {
  const tempoDeSair = c.sair ? Math.min(SEG_SAIDA, total * 0.25) : 0
  const tempoDeEntrar = Math.min(SEG_ENTRADA, Math.max(0.1, total - tempoDeSair))
  const e = c.entrada === 'nenhuma' ? 1 : assenta(t / tempoDeEntrar)
  const s = tempoDeSair > 0 ? escapa((t - (total - tempoDeSair)) / tempoDeSair) : 0
  // O balanco: tres ondas lentas que nao se alinham, para nao parecer pendulo.
  const f = c.flutuar
  const pose: PoseDoCartao = {
    x: 0,
    y: Math.sin(t * 1.1) * 0.35 * f,
    rx: c.tombar + Math.sin(t * 0.83 + 1.7) * 1.6 * f,
    ry: c.inclinar + Math.sin(t * 0.61) * 3.2 * f,
    rz: Math.sin(t * 0.47 + 0.6) * 0.5 * f,
    s: 1 + 0.035 * f * Math.min(t / 6, 1.5),
    o: Math.min(1, e * 1.6),
  }
  const falta = 1 - e
  if (c.entrada === 'subir') {
    pose.y += falta * 62
    pose.rx += falta * 34
    pose.s *= 1 - falta * 0.08
  } else if (c.entrada === 'girar') {
    const lado = c.inclinar > 0 ? -1 : 1
    pose.ry += falta * 78 * lado
    pose.x += falta * -22 * lado
    pose.s *= 1 - falta * 0.12
  } else if (c.entrada === 'aproximar') {
    pose.s *= 1 - falta * 0.45
    pose.rx += falta * 10
  }
  if (s > 0) {
    pose.y -= s * 22
    pose.rx -= s * 18
    pose.s *= 1 - s * 0.06
    pose.o *= 1 - s
  }
  return pose
}

/** O CSS da pose. `k` = lado menor do video / 1080. */
export function transformDaPose(p: PoseDoCartao, k: number): string {
  return `perspective(${Math.round(1900 * k)}px) translate(${p.x.toFixed(3)}%, ${p.y.toFixed(3)}%) rotateX(${p.rx.toFixed(3)}deg) rotateY(${p.ry.toFixed(3)}deg) rotateZ(${p.rz.toFixed(3)}deg) scale(${p.s.toFixed(4)})`
}

/** A caixa de um arquivo de aspecto `a` inteiro dentro do quadro W x H. */
export function caixaNoQuadro(a: number, W: number, H: number): { x: number; y: number; w: number; h: number } {
  const w = Math.min(W, H * a)
  const h = w / a
  return { x: (W - w) / 2, y: (H - h) / 2, w, h }
}
