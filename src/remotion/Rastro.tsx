import { useId } from 'react'
import { AbsoluteFill } from 'remotion'
import { desvioDoRastro } from '@shared/motion'

/**
 * (2.24) O RASTRO DE MOVIMENTO, em qualquer direcao: o que corre borra na
 * direcao em que corre, como numa camera de verdade.
 *
 * O gaussiano do SVG so borra na horizontal ou na vertical. Para a diagonal, o
 * quadro e girado ate a direcao do movimento, borrado na horizontal, e girado
 * de volta -- tres caixas, sempre as mesmas: so o estilo muda, e o <video> de
 * dentro nunca e remontado.
 */
export function Rastro({ vx, vy, children }: { vx: number; vy: number; children: React.ReactNode }) {
  const id = `rastro-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const desvio = desvioDoRastro(Math.hypot(vx, vy))
  const graus = desvio > 0 ? (Math.atan2(vy, vx) * 180) / Math.PI : 0
  const gira = desvio > 0 && Math.abs(graus) > 0.01
  return (
    <AbsoluteFill style={{ transform: gira ? `rotate(${graus.toFixed(3)}deg)` : undefined }}>
      {desvio > 0 && <FiltroDoRastro id={id} x={desvio} y={0} />}
      <AbsoluteFill style={{ filter: desvio > 0 ? `url(#${id})` : undefined }}>
        <AbsoluteFill style={{ transform: gira ? `rotate(${(-graus).toFixed(3)}deg)` : undefined }}>{children}</AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

/** O filtro de borrao num eixo (ou nos dois), com folga para o rastro nao ser cortado. */
export function FiltroDoRastro({ id, x, y }: { id: string; x: number; y: number }) {
  return (
    <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <filter id={id} x="-100%" y="-100%" width="300%" height="300%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation={`${x.toFixed(2)} ${y.toFixed(2)}`} />
        </filter>
      </defs>
    </svg>
  )
}
