import { AbsoluteFill, useVideoConfig } from 'remotion'
import type { Acabamento } from '@shared/acabamento'

/**
 * (2.24) O ACABAMENTO DE CINEMA da camada de ajuste (shared/acabamento.ts):
 * o filtro (brilho e franja) e as camadas por cima (luz, vinheta, barras).
 * A camera na mao entra no transform da propria camada, em Ajuste.tsx.
 */

export function precisaDoFiltro(a: Acabamento): boolean {
  return a.brilho > 0.004 || a.aberracao > 0.004
}

export function FiltroDoAcabamento({ id, a }: { id: string; a: Acabamento }) {
  const { width: W, height: H } = useVideoConfig()
  const k = Math.min(W, H) / 1080
  const passos: React.ReactNode[] = []
  let atual = 'SourceGraphic'
  if (a.aberracao > 0.004) {
    // O vermelho para um lado, o azul para o outro; o verde, que da a nitidez, fica.
    const d = 9 * a.aberracao * k
    passos.push(
      <feColorMatrix key="r" in={atual} type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />,
      <feColorMatrix key="g" in={atual} type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />,
      <feColorMatrix key="b" in={atual} type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />,
      <feOffset key="ro" in="r" dx={d} dy={0} result="ro" />,
      <feOffset key="bo" in="b" dx={-d} dy={0} result="bo" />,
      <feComposite key="rg" in="ro" in2="g" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg" />,
      <feComposite key="rgb" in="rg" in2="bo" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rgb" />,
    )
    atual = 'rgb'
  }
  if (a.brilho > 0.004) {
    /*
     * O BRILHO: so o que e claro, espalhado, um pouco mais quente que a cena --
     * a halacao do filme --, e somado em "screen", que clareia sem estourar o
     * que ja e branco.
     */
    const q = String(a.brilho)
    passos.push(
      <feComponentTransfer key="cl" in={atual} result="claros">
        <feFuncR type="table" tableValues="0 0 0.08 0.45 1" />
        <feFuncG type="table" tableValues="0 0 0.04 0.38 0.92" />
        <feFuncB type="table" tableValues="0 0 0.02 0.32 0.84" />
      </feComponentTransfer>,
      <feGaussianBlur key="es" in="claros" stdDeviation={26 * k} result="espalha" />,
      <feComponentTransfer key="q" in="espalha" result="luz">
        <feFuncR type="linear" slope={q} />
        <feFuncG type="linear" slope={q} />
        <feFuncB type="linear" slope={q} />
      </feComponentTransfer>,
      <feBlend key="s" in="luz" in2={atual} mode="screen" result="brilho" />,
    )
    atual = 'brilho'
  }
  // O borrao e a franja puxam o vazio de fora do quadro: o alfa volta a ser inteiro.
  passos.push(
    <feComponentTransfer key="a" in={atual}>
      <feFuncA type="table" tableValues="1 1" />
    </feComponentTransfer>,
  )
  return (
    <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <filter id={id} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          {passos}
        </filter>
      </defs>
    </svg>
  )
}

/** As camadas por cima da imagem. `t` em segundos desde o comeco da camada. */
export function CamadasDoAcabamento({ a, t }: { a: Acabamento; t: number }) {
  const { width: W, height: H } = useVideoConfig()
  // As barras de cinema: 2,39:1 no deitado; no em pe, 9% de cada lado.
  const barra = a.barras * (W > H ? Math.max(0, (H - W / 2.39) / 2) : H * 0.09)
  const x1 = (8 + 14 * Math.sin(t * 0.42)).toFixed(2)
  const y1 = (22 + 18 * Math.sin(t * 0.31 + 1.1)).toFixed(2)
  const x2 = (96 + 10 * Math.sin(t * 0.36 + 2.4)).toFixed(2)
  const y2 = (74 + 16 * Math.sin(t * 0.27 + 0.4)).toFixed(2)
  const pulsa = 0.8 + 0.2 * Math.sin(t * 0.9 + 0.8)
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {a.luz > 0.004 && (
        <AbsoluteFill
          style={{
            mixBlendMode: 'screen',
            opacity: a.luz * pulsa,
            background: `radial-gradient(70% 46% at ${x1}% ${y1}%, rgba(255,138,52,0.85), rgba(255,74,34,0.32) 45%, transparent 75%), radial-gradient(52% 40% at ${x2}% ${y2}%, rgba(255,186,96,0.6), rgba(255,92,60,0.2) 50%, transparent 78%)`,
          }}
        />
      )}
      {a.vinheta > 0.004 && (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse 78% 72% at 50% 48%, transparent 42%, rgba(0,0,0,${(0.28 * a.vinheta).toFixed(3)}) 68%, rgba(0,0,0,${(0.88 * a.vinheta).toFixed(3)}) 118%)`,
          }}
        />
      )}
      {barra > 0.5 && (
        <>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: barra, backgroundColor: '#000' }} />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: barra, backgroundColor: '#000' }} />
        </>
      )}
    </AbsoluteFill>
  )
}
