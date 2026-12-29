import { Img } from 'remotion'
import type { RenderProps } from '@shared/contract'
import type { Retangulo } from '@shared/lugar-do-personagem'
import { lugarDoParallax } from '@shared/parallax'

type ParallaxPronto = NonNullable<RenderProps['scenes'][number]['parallax']>

/**
 * (2.33) As duas camadas do parallax numa caixa de `w` x `h` (a tela, ou uma
 * metade). Quem anda e o transform, em fracao da caixa: posicao em pixel
 * inteiro faria o movimento lento tremer.
 */
export function CenaEmParallax({ parallax, w, h, focoX, focoY, u }: { parallax: ParallaxPronto; w: number; h: number; focoX: number; focoY: number; u: number }) {
  const { camadas } = parallax
  const caber = (altura: number): ReturnType<typeof lugarDoParallax> => lugarDoParallax(camadas.imagem, { w, h: altura, focoX, focoY }, parallax, u)
  /*
   * O plano ja conferiu que cabe. So a moldura mudando de tamanho (a troca com o
   * rosto dele) pode pedir uma medida em que nao cabe: ali vale a medida mais
   * perto em que cabe, esticada pelos poucos quadros da troca.
   */
  let alto = h
  let l = caber(h)
  for (const k of [0.9, 1.1, 0.8, 1.25, 0.65, 1.5, 0.5, 2, 3]) {
    if (l) break
    alto = h * k
    l = caber(alto)
  }
  if (!l) return null
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <Camada src={camadas.fundo} r={l.fundo} w={w} h={alto} />
      <Camada src={camadas.pessoa} r={l.pessoa} w={w} h={alto} />
    </div>
  )
}

function Camada({ src, r, w, h }: { src: string; r: Retangulo; w: number; h: number }) {
  const n = (v: number, casas: number): string => v.toFixed(casas)
  return (
    <Img
      src={src}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: '100%',
        height: '100%',
        maxWidth: 'none',
        transformOrigin: '0 0',
        transform: `translate(${n((r.x / w) * 100, 4)}%, ${n((r.y / h) * 100, 4)}%) scale(${n(r.w / w, 6)}, ${n(r.h / h, 6)})`,
      }}
    />
  )
}
