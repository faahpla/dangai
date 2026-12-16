import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import { VIDEO_FPS } from '@shared/contract'
import { caixaNoQuadro, poseDoCartao, transformDaPose, type Cartao } from '@shared/cartao'

/**
 * (2.24) O CARTAO (shared/cartao.ts): o print com cantos, sombra e perspectiva.
 *
 * O conteudo continua sendo o quadro inteiro -- a caixa so RECORTA a parte em
 * que o arquivo esta. Por isso a area de um marca-texto feita antes de virar
 * cartao continua em cima da mesma linha, e anda junto na perspectiva.
 *
 * As caixas sao as mesmas com e sem cartao: ligar e desligar nao remonta o
 * <video> de dentro.
 */
export function EmCartao({
  cartao: c,
  duracao,
  aspecto,
  children,
}: {
  cartao: Cartao | null
  duracao: number
  aspecto: number
  children: React.ReactNode
}) {
  const frame = useCurrentFrame()
  const { width: W, height: H } = useVideoConfig()
  const k = Math.min(W, H) / 1080
  const pose = c ? poseDoCartao(c, frame / VIDEO_FPS, duracao / VIDEO_FPS) : null
  const b = c ? caixaNoQuadro(aspecto, W, H) : { x: 0, y: 0, w: W, h: H }
  const s = c?.sombra ?? 0
  return (
    <AbsoluteFill
      style={pose ? { transform: transformDaPose(pose, k), transformOrigin: 'center center', opacity: pose.o } : undefined}
    >
      <div
        style={{
          position: 'absolute',
          left: b.x,
          top: b.y,
          width: b.w,
          height: b.h,
          overflow: c ? 'hidden' : undefined,
          borderRadius: c ? c.cantos * k : undefined,
          /*
           * DUAS SOMBRAS, como a luz faz: uma curta e escura que encosta o cartao,
           * e uma longa e solta que diz a que altura ele esta.
           */
          boxShadow:
            s > 0
              ? `0 ${6 * k}px ${16 * k}px rgba(0,0,0,${(0.5 * s).toFixed(3)}), 0 ${46 * k}px ${110 * k}px rgba(0,0,0,${(0.85 * s).toFixed(3)})`
              : undefined,
        }}
      >
        <div style={{ position: 'absolute', left: -b.x, top: -b.y, width: W, height: H }}>{children}</div>
        {/* O fio claro na quina, pegando luz. */}
        {c && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: c.cantos * k,
              boxShadow: `inset 0 0 0 ${Math.max(1, 1.5 * k)}px rgba(255,255,255,0.14)`,
              pointerEvents: 'none',
            }}
          />
        )}
      </div>
    </AbsoluteFill>
  )
}

/**
 * O video ATRAS do cartao, desfocado e mais escuro enquanto ele esta em cena.
 *
 * Embrulha a pilha de baixo, como a camada de ajuste. O `backdrop-filter`
 * faria isso sem embrulhar nada, mas o Chrome do render o desenha repetido em
 * ladrilhos (visto no MP4 de teste). O leve aumento esconde a borda que o
 * borrao puxa para dentro -- e a cena parece recuar quando o cartao chega.
 */
export function AtrasDoCartao({
  cartao: c,
  from,
  duracao,
  children,
}: {
  cartao: Cartao
  from: number
  duracao: number
  children: React.ReactNode
}) {
  const frame = useCurrentFrame() - from
  const { width: W, height: H } = useVideoConfig()
  const k = Math.min(W, H) / 1080
  const dentro = frame >= 0 && frame < duracao
  const q = dentro ? c.fundo * Math.max(0, poseDoCartao(c, frame / VIDEO_FPS, duracao / VIDEO_FPS).o) : 0
  const liga = q > 0.003
  return (
    <AbsoluteFill style={{ backgroundColor: '#000', overflow: 'hidden' }}>
      <AbsoluteFill
        style={
          liga
            ? { filter: `blur(${(22 * q * k).toFixed(2)}px) brightness(${(1 - 0.6 * q).toFixed(3)})`, transform: `scale(${(1 + 0.1 * q).toFixed(4)})` }
            : undefined
        }
      >
        {children}
      </AbsoluteFill>
    </AbsoluteFill>
  )
}
