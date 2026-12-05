import { useEffect, useState } from 'react'
import { AbsoluteFill, cancelRender, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion'
import { ESCALA_DO_TAMANHO, opacidadeDoGrao, saltoDoGrao, type Grao } from '@shared/grao'

/**
 * (2.22) O GRAO DE FILME por cima da imagem (ver shared/grao.ts).
 *
 * Um ladrilho de ruido de 512 px, gerado UMA vez por aba e sempre igual (a
 * semente e fixa), repetido pelo quadro e misturado em "overlay": o cinza do
 * meio nao muda nada, o claro clareia e o escuro escurece -- e o grao some nas
 * areas chapadas de preto e branco, como no filme. A cada quadro o ladrilho
 * pula para outro lugar, e o grao "ferve". Nenhum calculo por pixel por
 * quadro: o preview continua leve e o render nao fica mais lento.
 */

const LADO = 512
let ladrilhoPronto: string | null = null

/** O ruido: soma de tres sorteios (quase gaussiano), sempre da mesma semente. */
function ladrilho(): string {
  if (ladrilhoPronto) return ladrilhoPronto
  const canvas = document.createElement('canvas')
  canvas.width = LADO
  canvas.height = LADO
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const img = ctx.createImageData(LADO, LADO)
  let s = 0x2f6b9a1d
  const sorteio = (): number => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  for (let i = 0; i < LADO * LADO; i++) {
    const g = (sorteio() + sorteio() + sorteio() - 1.5) / 1.5
    const v = Math.max(0, Math.min(255, Math.round(128 + g * 120)))
    const p = i * 4
    img.data[p] = v
    img.data[p + 1] = v
    img.data[p + 2] = v
    img.data[p + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  ladrilhoPronto = canvas.toDataURL('image/png')
  return ladrilhoPronto
}

/** Segura o render ate o ladrilho estar decodificado: o 1o quadro de cada pedaco tambem sai com grao. */
function useLadrilho(): string | null {
  const [url, setUrl] = useState<string | null>(ladrilhoPronto)
  useEffect(() => {
    if (url) return
    const handle = delayRender('preparando o grão')
    const pronto = ladrilho()
    const im = new Image()
    im.src = pronto
    im.decode()
      .then(() => {
        setUrl(pronto)
        continueRender(handle)
      })
      .catch((err: unknown) => cancelRender(err instanceof Error ? err : new Error(String(err))))
  }, [url])
  return url
}

export function GraoDeFilme({ grao }: { grao: Grao }) {
  const frame = useCurrentFrame()
  const { width: W, height: H } = useVideoConfig()
  const url = useLadrilho()
  if (!url || grao.intensidade <= 0) return null
  const k = Math.min(W, H) / 1080
  const lado = LADO * k * (ESCALA_DO_TAMANHO[grao.tamanho] ?? 1.7)
  const salto = saltoDoGrao(frame)
  return (
    <AbsoluteFill
      data-grao
      style={{
        pointerEvents: 'none',
        backgroundImage: `url(${url})`,
        backgroundRepeat: 'repeat',
        backgroundSize: `${lado}px ${lado}px`,
        backgroundPosition: `${Math.round(salto.x * lado)}px ${Math.round(salto.y * lado)}px`,
        mixBlendMode: 'overlay',
        opacity: opacidadeDoGrao(grao.intensidade),
      }}
    />
  )
}
