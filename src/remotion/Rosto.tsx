import { createContext } from 'react'
import { AbsoluteFill, getRemotionEnvironment, Sequence, useCurrentFrame, useVideoConfig } from 'remotion'
import type { RenderProps } from '@shared/contract'
import { ehDividido, enquadramentoNoQuadro, imagemNaCaixa, lugaresNoQuadro, zoomNoQuadro, type LugarDoRosto, type LugaresNoQuadro } from '@shared/rosto'
import { ClipeDeVideo } from './ClipeDeVideo'

/**
 * (15/12) O ROSTO DELE E O ANIME dividindo a tela. A conta dos dois quadros e
 * uma so (shared/rosto.ts): aqui so se desenha. O video do rosto ja vem cortado
 * e do tamanho da narracao, entao o quadro N dele e o quadro N do video.
 */
type Rosto = NonNullable<RenderProps['rosto']>

/** A moldura da cena do anime: a tela toda, ou a parte que o rosto deixa. */
/** (2.33) O tamanho da moldura da cena AGORA, em pixels: ela muda durante a troca. null = a tela toda. */
export const TamanhoDaArea = createContext<{ w: number; h: number } | null>(null)

export function AreaDoAnime({
  rosto,
  from,
  lugar,
  children,
}: {
  rosto: Rosto
  /** Onde a cena comeca no video: os lugares sao contados no video inteiro. */
  from: number
  lugar: LugarDoRosto
  children: React.ReactNode
}) {
  const quadro = useCurrentFrame() + from
  const { width, height } = useVideoConfig()
  const l = lugaresNoQuadro(quadro, rosto.trechos, rosto, width / height)
  const w = l.anime.w * width
  const h = l.anime.h * height
  /*
   * A cena que divide a tela ENCHE a moldura enquanto ela muda de tamanho. A de
   * tela cheia nao encolhe: a moldura so descobre mais ou menos dela, pelo meio.
   */
  const dentro = ehDividido(lugar) ? { w: Math.max(w, 1), h: Math.max(h, 1) } : { w: width, h: height }
  return (
    <TamanhoDaArea.Provider value={ehDividido(lugar) ? dentro : null}>
    <div style={{ position: 'absolute', left: l.anime.x * width, top: l.anime.y * height, width: w, height: h, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: (w - dentro.w) / 2, top: (h - dentro.h) / 2, width: dentro.w, height: dentro.h }}>{children}</div>
    </div>
    </TamanhoDaArea.Provider>
  )
}

/** O rosto na moldura dele, neste quadro. `trim` = o quadro do video em que este elemento comeca. */
function RostoNaMoldura({ rosto, l, quadro, trim }: { rosto: Rosto; l: LugaresNoQuadro; quadro: number; trim: number }) {
  const { width, height } = useVideoConfig()
  const w = Math.max(1, l.rosto.w * width)
  const h = Math.max(1, l.rosto.h * height)
  const e = enquadramentoNoQuadro(l, rosto)
  // Na janelinha o plano nao muda: num quadro daquele tamanho, so treme.
  const extra = l.lugar === 'janela' ? 1 : zoomNoQuadro(quadro, rosto.cortes, rosto.zoomNosCortes, rosto.total)
  const img = imagemNaCaixa(w, h, rosto.largura, rosto.altura, rosto.espelhar ? { ...e, x: 1 - e.x } : e, extra)
  const solta = l.lugar === 'janela' || l.anterior === 'janela'
  const raio = l.rosto.raio * Math.min(w, h)
  const contorno = solta && rosto.linha > 0 ? Math.max(rosto.linha, 3) : 0
  return (
    <div
      style={{
        position: 'absolute',
        left: l.rosto.x * width,
        top: l.rosto.y * height,
        width: w,
        height: h,
        overflow: 'hidden',
        opacity: l.rosto.opacidade,
        borderRadius: raio,
        boxShadow: [
          contorno > 0 ? `0 0 0 ${contorno}px ${rosto.corDaLinha}` : '',
          solta ? `0 ${Math.round(height * 0.008)}px ${Math.round(height * 0.026)}px rgba(0,0,0,0.45)` : '',
        ]
          .filter(Boolean)
          .join(', ') || undefined,
      }}
    >
      <div style={{ position: 'absolute', inset: 0, transform: rosto.espelhar ? 'scaleX(-1)' : undefined }}>
        <ClipeDeVideo
          src={rosto.url}
          trimBefore={trim > 0 ? trim : undefined}
          style={{ position: 'absolute', left: img.left, top: img.top, width: img.width, height: img.height, maxWidth: 'none', maxHeight: 'none' }}
        />
      </div>
    </div>
  )
}

/** A linha entre as duas metades: anda com a emenda. */
function Emenda({ rosto, l }: { rosto: Rosto; l: LugaresNoQuadro }) {
  const { width, height } = useVideoConfig()
  const lado = ehDividido(l.lugar) ? l.lugar : ehDividido(l.anterior) ? l.anterior : null
  if (!lado || rosto.linha <= 0) return null
  const c = l.rosto
  const g = rosto.linha
  const deitada = lado === 'cima' || lado === 'baixo'
  const onde = lado === 'cima' ? (c.y + c.h) * height : lado === 'baixo' ? c.y * height : lado === 'esquerda' ? (c.x + c.w) * width : c.x * width
  // Na borda da tela a emenda ja nao existe: nada de meio risco sobrando.
  const limite = deitada ? height : width
  if (onde <= g / 2 || onde >= limite - g / 2) return null
  return (
    <div
      style={{
        position: 'absolute',
        background: rosto.corDaLinha,
        ...(deitada ? { left: 0, width, top: onde - g / 2, height: g } : { top: 0, height, left: onde - g / 2, width: g }),
      }}
    />
  )
}

function NoTrecho({ rosto, from }: { rosto: Rosto; from: number }) {
  const quadro = useCurrentFrame() + from
  const { width, height } = useVideoConfig()
  const l = lugaresNoQuadro(quadro, rosto.trechos, rosto, width / height)
  return (
    <AbsoluteFill>
      <RostoNaMoldura rosto={rosto} l={l} quadro={quadro} trim={from} />
      <Emenda rosto={rosto} l={l} />
    </AbsoluteFill>
  )
}

/** Quantos quadros antes o <video> do rosto nasce no preview (o mesmo das cenas: ver Video.tsx). */
const ANTES = 30

/** A CAMADA DO ROSTO, por cima das cenas. Um elemento por pedaco em que ele aparece. */
export function CamadaDoRosto({ rosto }: { rosto: Rosto }) {
  const frame = useCurrentFrame()
  const antes = getRemotionEnvironment().isRendering ? 0 : ANTES
  return (
    <>
      {rosto.presenca.map((p) =>
        frame < p.de - antes - 24 || frame > p.ate + 24 ? null : (
          <Sequence key={p.de} from={p.de} durationInFrames={p.ate - p.de} {...(antes > 0 ? { premountFor: antes } : {})}>
            <NoTrecho rosto={rosto} from={p.de} />
          </Sequence>
        ),
      )}
    </>
  )
}

/**
 * O bloco "so eu" desenhado NO LUGAR DA CENA: entre ele e o anime ha uma
 * transicao (zoom, luz, pan), e ela precisa pegar o rosto como pega uma cena.
 */
export function RostoNaCena({ rosto, from, duracao }: { rosto: Rosto; from: number; duracao: number }) {
  const quadro = useCurrentFrame() + from
  const { width, height } = useVideoConfig()
  const meio = from + duracao / 2
  const t = rosto.trechos.find((x) => meio < x.ate) ?? rosto.trechos.at(-1)
  // A transicao passa do corte para os dois lados; o LUGAR e sempre o deste bloco.
  const preso = t ? Math.min(Math.max(quadro, t.de), t.ate - 1) : quadro
  const l = lugaresNoQuadro(preso, rosto.trechos, rosto, width / height)
  return (
    <AbsoluteFill>
      <RostoNaMoldura rosto={rosto} l={l} quadro={quadro} trim={from} />
    </AbsoluteFill>
  )
}
