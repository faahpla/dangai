import { useId, useMemo } from 'react'
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import { canaisDe, misturar, pose } from '@shared/anime'
import { sorteio } from '@shared/estilo-do-motion'
import { caminho, porEmLinha } from '@shared/letra-do-anime'
import { larguraAlta } from '@shared/letras-do-cartaz'
import { letrasDaPalavra } from '@shared/letra-gigante'
import type { MotionDoClipe } from '@shared/motion'
import { BATE, emManga, lugaresDoSpoiler, momentoDoSpoiler, pinceladasDaTela, tintaDoSpoiler } from '@shared/spoiler'
import { Tinta } from './Pincel'

/**
 * (2.32) O ALERTA DE SPOILER, desenhado (a conta em shared/spoiler.ts). Duas
 * metades, como no motion leve: `AtrasDoSpoiler` imprime o VIDEO em manga, ainda
 * andando, e `PecaSpoiler` poe por cima as linhas, a letra e a tinta.
 */

const PAPEL = '#fbf8f1'
const NANQUIM = '#0c0b0f'

/** O video de baixo, impresso em manga enquanto o alerta esta no ar. As caixas sao sempre as mesmas: o <video> nunca e remontado. */
export function AtrasDoSpoiler({ from, duracao, children }: { from: number; duracao: number; children: React.ReactNode }) {
  const frame = useCurrentFrame() - from
  const { width: W, height: H } = useVideoConfig()
  const id = `manga-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const m = frame >= 0 && frame < duracao ? momentoDoSpoiler(frame, duracao) : null
  const manga = m !== null && emManga(m)
  const k = Math.min(W, H) / 1080
  // A pancada sacode a pagina; depois ela so chega perto, devagar.
  const soco = manga ? pose(m.d - BATE, [0.05, -0.012, 0.006, 0]) ?? 0 : 0
  const camera = manga ? `scale(${(1.05 + soco + 0.05 * (m.d / m.n)).toFixed(5)})` : undefined
  return (
    <AbsoluteFill style={{ filter: manga ? `url(#imprime-${id})` : undefined, backgroundColor: manga ? PAPEL : undefined }}>
      <AbsoluteFill style={{ filter: manga ? `url(#traco-${id})` : undefined, transform: camera, transformOrigin: '50% 40%' }}>{children}</AbsoluteFill>
      {manga && (
        <>
          <Reticula k={k} />
          <Impressao id={id} k={k} />
        </>
      )}
    </AbsoluteFill>
  )
}

/** Os pontos da reticula, a meia forca por cima do cinza: o limiar do filtro de fora transforma o cinza em ponto maior ou menor. */
function Reticula({ k }: { k: number }) {
  const g = 11 * k
  const ponto = `radial-gradient(circle at 50% 50%, #000 0%, #fff 72%)`
  return (
    <div
      style={{
        position: 'absolute',
        inset: '-60%',
        transform: 'rotate(45deg)',
        backgroundImage: ponto,
        backgroundSize: `${g.toFixed(2)}px ${g.toFixed(2)}px`,
        opacity: 0.5,
      }}
    />
  )
}

function Impressao({ id, k }: { id: string; k: number }) {
  const cinza = '0.30 0.59 0.11 0 0  0.30 0.59 0.11 0 0  0.30 0.59 0.11 0 0  0 0 0 1 0'
  const comum = { x: '0%', y: '0%', width: '100%', height: '100%', colorInterpolationFilters: 'sRGB' } as const
  const canal = (Fn: 'feFuncR' | 'feFuncG' | 'feFuncB', i: number): React.ReactNode => {
    const a = canaisDe(NANQUIM)[i]!
    const b = canaisDe(PAPEL)[i]!
    return <Fn type="table" tableValues={`${a.toFixed(3)} ${b.toFixed(3)}`} />
  }
  return (
    <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
      <defs>
        {/* O cinza da cena, com o claro virando papel e o escuro virando nanquim, e o traco do desenho por cima. */}
        <filter id={`traco-${id}`} {...comum}>
          <feColorMatrix type="matrix" values={cinza} result="g" />
          <feGaussianBlur in="g" stdDeviation={6 * k} result="b" />
          <feColorMatrix in="g" type="matrix" values="-1 0 0 0 1  0 -1 0 0 1  0 0 -1 0 1  0 0 0 1 0" result="neg" />
          <feComposite in="b" in2="neg" operator="arithmetic" k1="0" k2="0.5" k3="0.5" k4="0" result="dif" />
          {/* 1 onde nao ha traco, 0 onde a cena e bem mais escura que em volta. */}
          <feColorMatrix in="dif" type="matrix" values="-26 0 0 0 14.1  -26 0 0 0 14.1  -26 0 0 0 14.1  0 0 0 1 0" result="linha" />
          <feComponentTransfer in="g" result="tons">
            <feFuncR type="table" tableValues="0 0 0.3 0.55 0.74 0.88 1 1" />
            <feFuncG type="table" tableValues="0 0 0.3 0.55 0.74 0.88 1 1" />
            <feFuncB type="table" tableValues="0 0 0.3 0.55 0.74 0.88 1 1" />
          </feComponentTransfer>
          <feBlend in="tons" in2="linha" mode="multiply" />
        </filter>
        <filter id={`imprime-${id}`} {...comum}>
          <feComponentTransfer>
            <feFuncR type="linear" slope={9} intercept={-4} />
            <feFuncG type="linear" slope={9} intercept={-4} />
            <feFuncB type="linear" slope={9} intercept={-4} />
          </feComponentTransfer>
          <feComponentTransfer>
            {canal('feFuncR', 0)}
            {canal('feFuncG', 1)}
            {canal('feFuncB', 2)}
          </feComponentTransfer>
        </filter>
      </defs>
    </svg>
  )
}

interface Tela {
  W: number
  H: number
  k: number
  d: number
  n: number
  /** Muda a cada 2 desenhos: a linha redesenhada, que treme como a mao. */
  linha: number
  deitado: boolean
  cor: string
  id: string
}

/** `y` = quanto ele subiu ou desceu a palavra (o lugar do clipe). */
export function PecaSpoiler({ motion, duracao, y }: { motion: MotionDoClipe; duracao: number; y: number }) {
  const frame = useCurrentFrame()
  const { width: W, height: H } = useVideoConfig()
  const id = `spoiler-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const m = momentoDoSpoiler(frame, duracao)
  const c: Tela = { W, H, k: Math.min(W, H) / 1080, d: m.d, n: m.n, linha: motion.semente + Math.floor(m.d / 2), deitado: W > H, cor: motion.corDeDestaque, id }
  const pinceladas = useMemo(() => pinceladasDaTela(W, H, motion.semente), [W, H, motion.semente])
  const tinta = tintaDoSpoiler(m)
  const palavra = motion.titulo.trim() || 'SPOILER'
  const linha2 = motion.apoio.trim()
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
        {m.fase === 'selo' ? (
          <Selo c={c} palavra={palavra} texto={linha2.replace(/^d[oa] /i, '')} realce={motion.extra.trim()} />
        ) : (
          <>
            {emManga(m) && m.d >= BATE && (
              <>
                <LinhasDeFoco c={c} />
                <Pagina c={c} />
                <Letras c={c} sobe={y} palavra={palavra} emCima="ALERTA DE" embaixo={linha2} capitulo={motion.extra.trim()} />
              </>
            )}
            {tinta && (
              <g>
                {tinta.cheia && <rect width={W} height={H} fill={tinta.volta ? c.cor : NANQUIM} />}
                {!tinta.cheia && pinceladas.map((p, i) => <Tinta key={i} p={p} cor={tinta.volta ? c.cor : NANQUIM} ate={tinta.ate} de={tinta.de} solta={0.36} />)}
              </g>
            )}
          </>
        )}
      </svg>
    </AbsoluteFill>
  )
}

/** As linhas de foco do manga: cunhas da beira para quem esta em cena, outro desenho a cada dois. */
function LinhasDeFoco({ c }: { c: Tela }) {
  const r = sorteio(c.linha * 31 + 5, 7)
  const raio = Math.hypot(c.W, c.H) * 0.62
  const [x, y] = [c.W / 2, c.H * (c.deitado ? 0.45 : 0.42)]
  const n = 120
  let d = ''
  for (let i = 0; i < n; i++) {
    const a = ((i + r() * 0.9) / n) * Math.PI * 2
    const grossa = 0.003 + r() ** 3 * 0.022
    const fim = 0.52 + r() * 0.34
    const p = (ang: number, l: number): string => `${(x + Math.cos(ang) * l * (c.deitado ? 1.15 : 0.78)).toFixed(0)} ${(y + Math.sin(ang) * l * (c.deitado ? 0.8 : 1.1)).toFixed(0)}`
    d += `M${p(a - grossa, raio * 1.6)}L${p(a, raio * fim)}L${p(a + grossa, raio * 1.6)}Z`
  }
  return <path d={d} fill={NANQUIM} stroke={PAPEL} strokeWidth={1.6 * c.k} style={{ paintOrder: 'stroke fill' }} />
}

/** A tela vira um quadrinho: a margem de papel e a borda de nanquim, tortas como a do manga. */
function Pagina({ c }: { c: Tela }) {
  const m = 34 * c.k
  const q: [number, number][] = [[m * 0.9, m * 1.5], [c.W - m * 1.1, m * 0.8], [c.W - m * 0.8, c.H - m * 1.5], [m * 1.3, c.H - m * 0.8]]
  const dentro = caminho([q], c.linha, 1.5 * c.k)
  return (
    <>
      <path d={`M0 0H${c.W}V${c.H}H0Z${dentro}`} fillRule="evenodd" fill={PAPEL} />
      <path d={dentro} fill="none" stroke={NANQUIM} strokeWidth={9 * c.k} strokeLinejoin="miter" />
    </>
  )
}

/** As letras de uma palavra na letra alta, num caminho so. */
const daPalavra = (palavra: string, h: number, semente = 0, treme = 0): string => {
  let x = 0
  let d = ''
  for (const p of palavra.split(/\s+/)) {
    d += caminho(letrasDaPalavra(p, h).flatMap((l) => l.formas.map((f) => f.map(([a, b]) => [a + l.x + x, b] as [number, number]))), semente, treme)
    x += larguraAlta(p) + 30
  }
  return d
}
const larguraDaFrase = (t: string): number => t.split(/\s+/).reduce((s, p) => s + larguraAlta(p) + 30, -30)

function Letras({ c, sobe, palavra, emCima, embaixo, capitulo }: { c: Tela; sobe: number; palavra: string; emCima: string; embaixo: string; capitulo: string }) {
  const l = useMemo(() => lugaresDoSpoiler(palavra, c.W, c.H, sobe), [palavra, c.W, c.H, sobe])
  const d = useMemo(() => daPalavra(palavra, l.h, c.linha, 0.9), [palavra, l.h, c.linha])
  // Enche a tela e assenta; no fim, fecha como uma persiana.
  const cai = pose(c.d - BATE, [1.55, 0.94, 1.03, 1]) ?? 1
  const w = l.largura * l.escala
  const h = l.h * l.escala
  const u = c.k / l.escala
  const pontos = useMemo(() => {
    // A sombra impressa do pe da letra: pontos que crescem para baixo.
    const g = 9
    let s = ''
    for (let j = 0; j * g * 0.5 < l.h; j++)
      for (let i = -1; i * g < l.largura + g; i++) {
        const y = j * g * 0.5
        const q = Math.max(0, (y / l.h - 0.42) / 0.58) * g * 0.46
        if (q < 0.7) continue
        const x = i * g + (j % 2 ? g / 2 : 0)
        s += `M${(x - q).toFixed(1)} ${y.toFixed(1)}a${q.toFixed(1)} ${q.toFixed(1)} 0 1 0 ${(2 * q).toFixed(1)} 0a${q.toFixed(1)} ${q.toFixed(1)} 0 1 0 ${(-2 * q).toFixed(1)} 0`
      }
    return s
  }, [l.h, l.largura])
  const tira = (c.deitado ? 84 : 100) * c.k
  return (
    <>
    <Katakana c={c} ate={l.y - h / 2 - Math.abs(Math.sin((l.gira * Math.PI) / 180)) * (w / 2)} lado={l.x + w / 2} />
    <g transform={`translate(${l.x} ${l.y}) rotate(${l.gira}) scale(${cai})`}>
      <g transform={`translate(${-w / 2} ${-h / 2}) scale(${l.escala})`} strokeLinejoin="round">
        <clipPath id={`letra-${c.id}`}><path d={d} /></clipPath>
        <path d={d} transform={`translate(${13 * u} ${15 * u})`} fill={NANQUIM} stroke={NANQUIM} strokeWidth={44 * u} />
        <path d={d} fill={PAPEL} stroke={PAPEL} strokeWidth={26 * u} />
        <path d={d} fill={c.cor} stroke={NANQUIM} strokeWidth={7 * u} style={{ paintOrder: 'stroke fill' }} />
        <path d={pontos} fill={misturar(c.cor, NANQUIM, 0.45)} clipPath={`url(#letra-${c.id})`} />
      </g>
      <Tarja c={c} texto={emCima} x={-w / 2 - 10 * c.k} y={-h / 2 - 36 * c.k} alta={tira} desde={BATE + 3} fundo={NANQUIM} letra={PAPEL} />
      {(embaixo || capitulo) && <Tarja c={c} texto={embaixo} realce={capitulo} x={w / 2 - (c.deitado ? 0 : 90) * c.k} y={h / 2 + 46 * c.k} alta={tira} desde={BATE + 5} fundo={PAPEL} letra={NANQUIM} direita />}
    </g>
    </>
  )
}

/** Uma tira de papel (ou de tinta) com a letra alta, que entra correndo. `x` = a ponta de fora; `y` = o meio dela. */
function Tarja({ c, texto, realce = '', x, y, alta, desde, fundo, letra, direita = false }: { c: Tela; texto: string; realce?: string; x: number; y: number; alta: number; desde: number; fundo: string; letra: string; direita?: boolean }) {
  const u = pose(c.d - desde, [0.4, 0.9, 1])
  if (u === null) return null
  const hu = 92
  const s = (alta * 0.6) / hu
  const folga = alta * 0.42
  const [a, b] = [texto ? larguraDaFrase(texto) * s : 0, realce ? larguraDaFrase(realce) * s : 0]
  const vao = a && b ? alta * 0.3 : 0
  const largura = a + vao + b + folga * 2
  const x0 = direita ? x - largura : x
  const beira = caminho([[[0, 0], [largura + alta * 0.1, 0], [largura - alta * 0.08, alta], [-alta * 0.12, alta]]], c.linha + 9, 1.6 * c.k)
  return (
    <g transform={`translate(${x0 + (direita ? 1 : -1) * (1 - u) * largura * 0.7} ${y - alta / 2})`}>
      <path d={beira} transform={`translate(${7 * c.k} ${8 * c.k})`} fill={NANQUIM} />
      <path d={beira} fill={fundo} stroke={NANQUIM} strokeWidth={6 * c.k} />
      <g transform={`translate(${folga} ${alta * 0.2}) scale(${s})`}><path d={daPalavra(texto, hu)} fill={letra} /></g>
      {realce && <g transform={`translate(${folga + a + vao} ${alta * 0.2}) scale(${s})`}><path d={daPalavra(realce, hu)} fill={c.cor} /></g>}
    </g>
  )
}

/** ネタバレ ("spoiler" em japones) como a onomatopeia do quadrinho, em pe na beira: comeca abaixo do que o app cobre e termina antes da palavra. */
function Katakana({ c, ate, lado }: { c: Tela; ate: number; lado: number }) {
  const { letras, altura } = useMemo(() => porEmLinha('ネタバレ', 10, true), [])
  // Em pe, no canto de cima; deitado, ao lado da palavra, onde sobra tela.
  const topo = (c.deitado ? 120 : 178) * c.k
  const s = c.deitado ? 1.7 * c.k : Math.max(0.6 * c.k, Math.min(1.5 * c.k, (ate - topo - 10 * c.k) / altura))
  const px = c.k / s
  const x = c.deitado ? Math.min(c.W - 250 * c.k, lado + 150 * c.k) : c.W - 100 * s - 34 * c.k
  return (
    <g transform={`translate(${x} ${topo}) rotate(8) scale(${s})`} strokeLinejoin="round">
      {letras.map((l, i) => {
        const u = pose(c.d - BATE - 4 - i, [1.5, 0.92, 1])
        if (u === null) return null
        const d = caminho(l.formas, c.linha + i, 1.4)
        return (
          <g key={i} transform={`translate(${l.x + 50 - i * 5} ${l.y + 50}) scale(${u}) translate(-50 -50)`}>
            <path d={d} fill={NANQUIM} stroke={PAPEL} strokeWidth={16 * px} style={{ paintOrder: 'stroke fill' }} />
          </g>
        )
      })}
    </g>
  )
}

/** O que fica no canto enquanto o assunto e do manga. */
function Selo({ c, palavra, texto, realce }: { c: Tela; palavra: string; texto: string; realce: string }) {
  const entra = pose(c.d, [0.25, 0.85, 1.05, 1]) ?? 1
  const falta = c.n - c.d
  const sai = falta <= 2 ? (falta === 2 ? 0.7 : 0.2) : 1
  const alta = 62 * c.k
  const hu = 92
  const s = (alta * 0.58) / hu
  const folga = alta * 0.36
  const a = larguraDaFrase(palavra) * s + folga * 2
  const t = texto ? larguraDaFrase(texto) * s : 0
  const r = realce ? larguraDaFrase(realce) * s : 0
  const vao = t && r ? alta * 0.26 : 0
  const b = t || r ? t + vao + r + folga * 2 : 0
  const x = 44 * c.k
  const y = (c.deitado ? 46 : 196) * c.k
  return (
    <g transform={`translate(${x - (1 - Math.min(entra, sai)) * (a + b + x)} ${y}) rotate(-2.5)`}>
      <rect x={6 * c.k} y={7 * c.k} width={a + b} height={alta} fill={NANQUIM} />
      <rect width={a} height={alta} fill={c.cor} stroke={NANQUIM} strokeWidth={5 * c.k} />
      <g transform={`translate(${folga} ${alta * 0.21}) scale(${s})`}><path d={daPalavra(palavra, hu)} fill={PAPEL} /></g>
      {b > 0 && (
        <>
          <rect x={a} width={b} height={alta} fill={PAPEL} stroke={NANQUIM} strokeWidth={5 * c.k} />
          <g transform={`translate(${a + folga} ${alta * 0.21}) scale(${s})`}><path d={daPalavra(texto, hu)} fill={NANQUIM} /></g>
          <g transform={`translate(${a + folga + t + vao} ${alta * 0.21}) scale(${s})`}><path d={daPalavra(realce, hu)} fill={c.cor} /></g>
        </>
      )}
    </g>
  )
}
