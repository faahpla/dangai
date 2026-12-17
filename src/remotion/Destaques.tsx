import { useMemo } from 'react'
import { AbsoluteFill, useVideoConfig } from 'remotion'
import { assenta } from '@shared/motion'
import { areaNoQuadro, ehDestaque, progressoDaLinha, progressoDoDestaque, type EfeitoDoClipe } from '@shared/efeitos'
import { circuloDePincel } from '@shared/pincel'
import { Tinta } from './Pincel'

/**
 * (2.24) OS DESTAQUES: o marca-texto que corre a frase, o circulo e o risco
 * feitos a mao, e o holofote que escurece o resto (shared/efeitos.ts).
 *
 * Desenhados por cima da imagem e dentro da mesma caixa dela: num cartao
 * inclinado, a tinta inclina junto.
 */

/** Um sorteio fixo por traco: a mao treme, mas sempre do mesmo jeito. */
function tremido(semente: string): () => number {
  let h = 2166136261
  for (const x of semente) h = Math.imul(h ^ x.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A mao comeca e termina o traco sem tranco. */
const mao = (p: number): number => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2)

interface Caixa {
  x: number
  y: number
  w: number
  h: number
}

export function Destaques({ efeitos, segundos }: { efeitos: readonly EfeitoDoClipe[]; segundos: number }) {
  const { width: W, height: H } = useVideoConfig()
  const k = Math.min(W, H) / 1080
  return (
    <>
      {efeitos.map((e) => {
        if (!ehDestaque(e.tipo)) return null
        const p = progressoDoDestaque(e, segundos)
        if (p <= 0) return null
        const a = areaNoQuadro(e.area)
        const r: Caixa = { x: a.x * W, y: a.y * H, w: a.w * W, h: a.h * H }
        if (e.tipo === 'holofote') return <Holofote key={e.id} r={r} p={p} forca={e.forca} k={k} W={W} H={H} />
        const cor = e.cor ?? '#ffe14d'
        if (e.tipo === 'marca-texto') return <MarcaTexto key={e.id} e={e} r={r} p={p} cor={cor} W={W} H={H} />
        if (e.tipo === 'circulo') return <CirculoDePincel key={e.id} e={e} r={r} p={p} cor={cor} k={k} W={W} H={H} />
        const sorteio = tremido(e.id)
        return (
          <svg key={e.id} width={W} height={H} style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }}>
            <path
              d={caminhoDoRisco(r, sorteio)}
              fill="none"
              stroke={cor}
              strokeWidth={(4 + 14 * e.forca) * k}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              strokeDasharray="1 2"
              strokeDashoffset={(1 - mao(p)).toFixed(4)}
              style={{ filter: `drop-shadow(0 ${2 * k}px ${5 * k}px rgba(0,0,0,0.45))` }}
            />
          </svg>
        )
      })}
    </>
  )
}

/**
 * A tinta, linha por linha. As pontas sao tortas e a borda ondula de leve: um
 * retangulo perfeito parece selecao de computador, e nao caneta.
 */
function MarcaTexto({ e, r, p, cor, W, H }: { e: EfeitoDoClipe; r: Caixa; p: number; cor: string; W: number; H: number }) {
  const n = e.linhas ?? 1
  const alto = r.h / n
  const folga = n > 1 ? alto * 0.06 : 0
  const PASSOS = 8
  return (
    <svg
      width={W}
      height={H}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'visible',
        pointerEvents: 'none',
        // Papel claro: a tinta multiplica, e a letra preta continua preta. Tela escura: ela clareia.
        mixBlendMode: e.escuro ? 'screen' : 'multiply',
        opacity: e.escuro ? 0.25 + e.forca * 0.5 : 0.45 + e.forca * 0.55,
      }}
    >
      {Array.from({ length: n }, (_, i) => {
        const feito = mao(progressoDaLinha(p, i, n))
        if (feito <= 0) return null
        const sorteio = tremido(`${e.id}-${i}`)
        const onda = Array.from({ length: (PASSOS + 1) * 2 }, () => sorteio() - 0.5)
        const y = r.y + i * alto + folga
        const h = alto - folga * 2
        const largura = r.w * feito
        const topo: string[] = []
        const base: string[] = []
        for (let s = 0; s <= PASSOS; s++) {
          const x = r.x + (largura * s) / PASSOS
          const ponta = s === 0 || s === PASSOS ? h * 0.12 : 0
          topo.push(`${x.toFixed(1)},${(y + onda[s]! * h * 0.07).toFixed(1)}`)
          base.unshift(`${(x - ponta).toFixed(1)},${(y + h + onda[PASSOS + 1 + s]! * h * 0.07).toFixed(1)}`)
        }
        return <polygon key={i} points={[...topo, ...base].join(' ')} fill={cor} stroke={cor} strokeWidth={h * 0.08} strokeLinejoin="round" />
      })}
    </svg>
  )
}

/** O circulo de tinta (shared/pincel.ts): nao fecha certinho, passa do comeco e sai falhando. */
function CirculoDePincel({ e, r, p, cor, k, W, H }: { e: EfeitoDoClipe; r: Caixa; p: number; cor: string; k: number; W: number; H: number }) {
  const grossura = (7 + 24 * e.forca) * k
  const tinta = useMemo(() => circuloDePincel(Math.floor(tremido(e.id)() * 9999), grossura, r.w / 2, r.h / 2), [e.id, grossura, r.w, r.h])
  return (
    <svg width={W} height={H} style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }}>
      <g transform={`translate(${(r.x + r.w / 2).toFixed(2)} ${(r.y + r.h / 2).toFixed(2)})`}>
        <Tinta p={tinta} cor={cor} ate={mao(p)} />
      </g>
    </svg>
  )
}

/** O risco embaixo: vai, e volta um pouco mais curto. */
function caminhoDoRisco(r: Caixa, sorteio: () => number): string {
  const y = r.y + r.h
  const s = r.h * 0.12
  const onda = (): number => (sorteio() - 0.5) * s
  return curvaPor([
    [r.x, y + onda()],
    [r.x + r.w * 0.35, y - s * 0.6 + onda()],
    [r.x + r.w * 0.7, y - s * 0.3 + onda()],
    [r.x + r.w, y - s + onda()],
    [r.x + r.w * 0.94, y + s * 0.9],
    [r.x + r.w * 0.55, y + s * 1.5 + onda()],
    [r.x + r.w * 0.22, y + s * 2.1 + onda()],
  ])
}

/** Uma curva lisa passando por todos os pontos (Catmull-Rom em cubicas). */
function curvaPor(p: readonly (readonly [number, number])[]): string {
  const f = (v: number): string => v.toFixed(1)
  let d = `M${f(p[0]![0])} ${f(p[0]![1])}`
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)]!
    const b = p[i]!
    const c = p[i + 1]!
    const e = p[Math.min(p.length - 1, i + 2)]!
    d += ` C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`
  }
  return d
}

/** O resto escurece, e a luz fecha em cima da area. */
function Holofote({ r, p, forca, k, W, H }: { r: Caixa; p: number; forca: number; k: number; W: number; H: number }) {
  const q = assenta(p)
  const abre = (1 - q) * 0.5
  const h = r.h + abre * (H - r.h)
  return (
    <AbsoluteFill style={{ overflow: 'hidden', pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute',
          left: r.x - abre * r.x,
          top: r.y - abre * r.y,
          width: r.w + abre * (W - r.w),
          height: h,
          borderRadius: Math.min(26 * k, h / 2),
          boxShadow: `0 0 ${26 * k}px ${2 * Math.max(W, H)}px rgba(0,0,0,${(forca * q).toFixed(3)})`,
        }}
      />
    </AbsoluteFill>
  )
}
