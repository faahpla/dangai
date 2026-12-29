import { amostrarCamera, coberturaDaFonte, janelaDaCamera, motionFor } from './camera'
import type { RenderProps } from './contract'
import { ehDividido, lugaresNoQuadro, type Caixa } from './rosto'
import { bezierNoTempo, curvaNoTempo } from './transform'

/**
 * (2.33) ONDE UM PONTO DO CLIPE CAI NA TELA, num quadro do video: a mesma conta
 * da Scene (o corte do quadro pelo foco, o movimento, a camera, o zoom, o
 * espelho, a metade da tela dividida e o rosto), para um desenho grudar em quem
 * anda. A transicao e o motion por cima da cena ficam de fora.
 */

type CenaDoRender = RenderProps['scenes'][number]
export interface Ponto {
  x: number
  y: number
}
type Metade = 'cima' | 'baixo'

/** Em que quadro do video cada cena comeca: a emenda com transicao sobrepoe as duas (Video.tsx). */
export function iniciosDasCenas(cenas: readonly Pick<CenaDoRender, 'durationInFrames' | 'transitionInFrames'>[]): number[] {
  let t = 0
  return cenas.map((c, i) => {
    if (i > 0) t -= c.transitionInFrames
    const de = t
    t += c.durationInFrames
    return de
  })
}

/** Que cena esta por cima neste quadro do video, e o quadro dela. */
export function cenaNoQuadro(cenas: readonly CenaDoRender[], quadro: number): { indice: number; local: number } | null {
  const ini = iniciosDasCenas(cenas)
  for (let i = cenas.length - 1; i >= 0; i--) if (quadro >= ini[i]!) return { indice: i, local: quadro - ini[i]! }
  return null
}

/** O instante do ARQUIVO que a cena mostra no quadro dela (com a velocidade, e parado depois que o clipe acaba). */
export function instanteDoArquivo(cena: CenaDoRender, local: number, metade: Metade, fps: number): number {
  const m = metade === 'baixo' && cena.abaixo ? cena.abaixo : cena
  const ate = m.sourceDurationInFrames === null ? local : Math.min(local, m.sourceDurationInFrames - 1)
  return (m.sourceStartFrames + Math.max(0, ate) * cena.velocidade) / fps
}

const TELA = { x: 0, y: 0, w: 1, h: 1 }

/** O pedaco da tela onde o anime aparece: a tela toda, ou o que o rosto dele deixa. */
function areaDoAnime(cena: CenaDoRender, rosto: RenderProps['rosto'], quadro: number, aspecto: number): Pick<Caixa, 'x' | 'y' | 'w' | 'h'> {
  if (!rosto || !ehDividido(cena.lugar)) return TELA
  return lugaresNoQuadro(quadro, rosto.trechos, rosto, aspecto).anime
}

/**
 * O ponto (fracao do arquivo ORIGINAL) no quadro final (fracao da tela). Fora
 * de 0..1 = ficou fora do quadro. null = esta cena nao tem conta (sem aspecto).
 */
export function pontoNaTela(
  cena: CenaDoRender,
  quadro: number,
  local: number,
  ponto: Ponto,
  a: { largura: number; altura: number; metade?: Metade; aspectoDaFonte: number; rosto?: RenderProps['rosto'] },
): Ponto {
  const { largura: W, altura: H, metade = 'cima', aspectoDaFonte } = a
  const area = areaDoAnime(cena, a.rosto ?? null, quadro, W / H)
  const partida = cena.abaixo !== null
  const embaixo = metade === 'baixo' && cena.abaixo !== null
  const m = embaixo ? cena.abaixo! : cena
  // A caixa em que o desenho e recortado, em pixels da tela.
  const cw = area.w * W
  const ch = (area.h * H) / (partida ? 2 : 1)
  const topo = area.y * H + (embaixo ? ch : 0)
  const giro = partida || ehDividido(cena.lugar) ? 0 : cena.rotation
  const quarto = giro === 90 || giro === 270
  const bw = quarto ? ch : cw
  const bh = quarto ? cw : ch
  const q = bw / bh

  const f = Math.min(1, Math.max(0, local / Math.max(cena.durationInFrames - 1, 1)))
  const ritmo = cena.curvePoints ? bezierNoTempo(cena.curvePoints, f) : curvaNoTempo(cena.curve, f)

  // 1. O corte do arquivo para a caixa: a camera, ou o foco com o movimento pronto.
  let p: Ponto
  const camera = quarto ? null : m.camera
  const cheia = coberturaDaFonte(aspectoDaFonte, q)
  const noFoco = (o: Ponto): Ponto => ({ x: (o.x - m.focusX * (1 - cheia.largura)) / cheia.largura, y: (o.y - m.focusY * (1 - cheia.altura)) / cheia.altura })
  if (camera) {
    // Camera antiga vale no recorte ja feito; a nova, no arquivo original.
    const noOriginal = camera.source || partida || ehDividido(cena.lugar)
    const v = janelaDaCamera(amostrarCamera(camera, ritmo), noOriginal ? aspectoDaFonte : q, q)
    const o = noOriginal ? ponto : noFoco(ponto)
    p = { x: (o.x - v.left) / v.width, y: (o.y - v.top) / v.height }
  } else {
    const e = m.effect === 'nenhum' ? { scale: 1, x: 0, y: 0 } : motionFor(m.effect, m.intensity, ritmo)
    const o = noFoco(ponto)
    p = { x: 0.5 + e.scale * (o.x - 0.5 + e.x / 100), y: 0.5 + e.scale * (o.y - 0.5 + e.y / 100) }
  }

  // 2. O giro, em volta do meio.
  let dx = (p.x - 0.5) * bw
  let dy = (p.y - 0.5) * bh
  if (giro) {
    const r = (giro * Math.PI) / 180
    ;[dx, dy] = [dx * Math.cos(r) - dy * Math.sin(r), dx * Math.sin(r) + dy * Math.cos(r)]
  }
  // 3. O zoom fixo, no ponto que ele escolheu, e o espelho por fora.
  let x = 0.5 + dx / cw
  let y = 0.5 + dy / ch
  if (m.escala > 1) {
    x = m.escalaOrigem.x + m.escala * (x - m.escalaOrigem.x)
    y = m.escalaOrigem.y + m.escala * (y - m.escalaOrigem.y)
  }
  if (m.espelhar) x = 1 - x
  return { x: area.x + (x * cw) / W, y: (topo + y * ch) / H }
}

/** O caminho de volta: que ponto do arquivo esta embaixo deste ponto da tela. */
export function pontoDoArquivo(...[cena, quadro, local, naTela, a]: Parameters<typeof pontoNaTela>): Ponto {
  // Tudo e reta (escala, giro, deslocamento): tres pontos dizem a conta inteira.
  const ver = (x: number, y: number): Ponto => pontoNaTela(cena, quadro, local, { x, y }, a)
  const o = ver(0, 0)
  const u = ver(1, 0)
  const v = ver(0, 1)
  const [ax, ay, bx, by] = [u.x - o.x, u.y - o.y, v.x - o.x, v.y - o.y]
  const det = ax * by - ay * bx
  const [dx, dy] = [naTela.x - o.x, naTela.y - o.y]
  return { x: (dx * by - dy * bx) / det, y: (ax * dy - ay * dx) / det }
}
