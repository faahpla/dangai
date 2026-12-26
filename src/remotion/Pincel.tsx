import type { Pincelada } from '@shared/pincel'

const limita = (v: number): number => Math.min(1, Math.max(0, v))

/**
 * (2.26) Uma pincelada (shared/pincel.ts) na tela, dentro de um <svg>. `ate` =
 * ate onde a mao ja foi; `de` = de onde a tinta ja saiu (para ir embora pelo
 * mesmo caminho em que entrou). `solta` = quanto umas cerdas vao na frente das
 * outras: numa pincelada do tamanho da tela, a ponta reta vira degrau.
 */
export function Tinta({ p, cor, ate, de = 0, solta = 0 }: { p: Pincelada; cor: string; ate: number; de?: number; solta?: number }) {
  if (ate <= 0.001 || de >= 0.999) return null
  return (
    <g fill="none" stroke={cor} strokeLinecap="butt" strokeLinejoin="round">
      {p.cerdas.map((c, i) => {
        const dura = c.ate - c.de
        // Cada cerda com o seu tanto; na ponta (0 e 1) todas chegam juntas.
        const seu = solta > 0 ? (((i * 0.618034) % 1) - 0.5) * solta : 0
        const a = limita((de + (de > 0 ? seu : 0) - c.de) / dura)
        const b = limita((ate + (ate < 1 ? seu : 0) - c.de) / dura)
        if (b - a <= 0.001) return null
        const inteira = a <= 0 && b >= 1
        return <path key={i} d={c.d} strokeWidth={c.w} {...(inteira ? {} : { pathLength: 1, strokeDasharray: `${(b - a).toFixed(4)} 3`, strokeDashoffset: -a })} />
      })}
      {p.pingos.map((g, i) => (g.em <= ate && g.em >= de ? <circle key={`p${i}`} cx={g.x} cy={g.y} r={g.r} fill={cor} stroke="none" /> : null))}
    </g>
  )
}
