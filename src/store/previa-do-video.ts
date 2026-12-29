import type { QuadroDaPrevia } from '@shared/channels'
import { VIDEO_FPS } from '@shared/contract'
import { instanteDe, type Onde } from '@shared/onde'
import { totalFrames } from '@shared/plan'
import { parallaxPronto } from './parallax'
import { useProject } from './project'
import { propsDoVideo } from './projeto/render'

/**
 * (2.33) VER O VIDEO sem mexer nele: os quadros finais de alguns instantes, do
 * jeito que saem no MP4 (electron/services/previa-do-video.ts). A agulha nao anda.
 */
export interface PedidoDeVer {
  /** Os pontos do video. */
  em?: readonly Onde[]
  /** O meio destas cenas (o numero do listar_cenas), ou de todas. */
  cenas?: readonly number[] | 'todas'
  /** Quantos quadros SEGUIDOS em volta de cada ponto (para conferir uma emenda). 1 = so ele. */
  seguidos?: number
  /** De quantos em quantos quadros, nos seguidos. */
  passo?: number
  /** 1 = o tamanho do MP4. */
  escala: number
}

export interface QuadroDoVideo extends QuadroDaPrevia {
  t: number
  /** A cena (contando de 1) e o que ele diz ali. */
  cena: number
  fala: string
}

const MAXIMO = 60

export async function verOVideo(p: PedidoDeVer): Promise<QuadroDoVideo[]> {
  await parallaxPronto()
  const s = useProject.getState()
  const { plan, audio } = s
  if (!audio || !plan) throw new Error('Nenhum vídeo montado no Dangai.')
  const total = totalFrames(audio.durationSec)
  const regua = { palavras: s.transcript?.words ?? [], cenas: plan.scenes, duracao: audio.durationSec }
  const meios = p.cenas === 'todas' ? plan.scenes.map((_, i) => i + 1) : (p.cenas ?? [])
  const pontos = [
    ...(p.em ?? []).map((o) => instanteDe(o, regua)),
    ...meios.map((n) => {
      const c = plan.scenes[n - 1]
      if (!c) throw new Error(`Não existe a cena ${n} (o vídeo tem ${plan.scenes.length}).`)
      return (c.start + c.end) / 2
    }),
  ]
  if (pontos.length === 0) throw new Error('Diga o que ver: "em" (pontos do vídeo) ou "cenas".')
  const n = Math.max(1, Math.round(p.seguidos ?? 1))
  const passo = Math.max(1, Math.round(p.passo ?? 1))
  // Um triz para dentro: o instante de um corte e o PRIMEIRO quadro da cena nova.
  const quadros = [...new Set(pontos.flatMap((t) => Array.from({ length: n }, (_, k) => Math.round(t * VIDEO_FPS) + (k - Math.floor(n / 2)) * passo)))].filter((q) => q >= 0 && q < total).sort((a, b) => a - b)
  if (quadros.length > MAXIMO) throw new Error(`São ${quadros.length} quadros: peça até ${MAXIMO} de cada vez.`)
  const r = await window.dangai.verPrevia({ props: propsDoVideo(s, s.images), quadros, durationInFrames: total, escala: p.escala })
  if (!r.ok) throw new Error(r.error)
  return r.value.map((v) => {
    const t = v.quadro / VIDEO_FPS
    const cena = plan.scenes.findIndex((c, i) => t < c.end - 1e-3 || i === plan.scenes.length - 1) + 1
    const palavra = regua.palavras.findLast((w) => w.start <= t + 0.02)
    return { ...v, t, cena, fala: palavra && palavra.end > t - 0.4 ? palavra.text : '' }
  })
}
