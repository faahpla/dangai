import { openBrowser, renderFrames, selectComposition } from '@remotion/renderer'
import type { PedidoDaPrevia, QuadroDaPrevia } from '@shared/channels'
import { VIDEO_FPS } from '@shared/contract'
import { clipesProntos } from './assets'
import { baseDoRender, estaRenderizando } from './render'

/**
 * (2.33) O QUADRO FINAL de um instante, desenhado pelo MESMO Chrome e pela mesma
 * composicao do MP4: legenda, transicao, cartao, motion e cor. Nao passa pela
 * janela: a agulha dele nao anda e nada vem para a frente.
 *
 * O Chrome fica aberto um pouco depois do pedido (abrir leva mais que desenhar) e
 * sai antes de qualquer render: os dois juntos disputariam a maquina.
 */

type Navegador = Awaited<ReturnType<typeof openBrowser>>
let navegador: Promise<Navegador> | null = null
let sozinho: NodeJS.Timeout | null = null
const OCIOSO_MS = 45_000

export async function fecharPrevia(): Promise<void> {
  if (sozinho) clearTimeout(sozinho)
  sozinho = null
  const n = navegador
  navegador = null
  await n?.then((b) => b.close({ silent: true })).catch(() => {})
}

let vez: Promise<unknown> = Promise.resolve()

/** Os quadros pedidos, em ordem. Um pedido de cada vez: dois juntos dividiriam o mesmo Chrome. */
export function verPrevia(pedido: PedidoDaPrevia): Promise<QuadroDaPrevia[]> {
  const r = vez.catch(() => {}).then(async () => {
    const reaproveitado = navegador !== null
    try {
      return await fotografar(pedido)
    } catch (err) {
      // O faxineiro dos Chromes perdidos pode ter levado o que ficou aberto: com um novo, uma vez.
      if (!reaproveitado || estaRenderizando()) throw err
      return fotografar(pedido)
    }
  })
  vez = r
  return r
}

async function fotografar(p: PedidoDaPrevia): Promise<QuadroDaPrevia[]> {
  if (estaRenderizando()) throw new Error('O Dangai está renderizando: peça os quadros quando terminar.')
  const quadros = [...new Set(p.quadros.map((q) => Math.min(Math.max(0, Math.round(q)), p.durationInFrames - 1)))].sort((a, b) => a - b)
  if (quadros.length === 0) return []
  const props = await clipesProntos(p.props, () => false, () => {})
  const { serveUrl, browserExecutable, binariesDirectory, id } = await baseDoRender()
  const vistos = new Map<number, Uint8Array>()
  if (sozinho) clearTimeout(sozinho)
  sozinho = null
  try {
    navegador ??= openBrowser('chrome', { browserExecutable, chromiumOptions: { gl: 'angle' } })
    const comum = { serveUrl, inputProps: props as unknown as Record<string, unknown>, puppeteerInstance: await navegador, browserExecutable, binariesDirectory }
    const composition = await selectComposition({ ...comum, id })
    await renderFrames({
      ...comum,
      composition: { ...composition, durationInFrames: p.durationInFrames, fps: VIDEO_FPS },
      frames: quadros,
      imageFormat: 'jpeg',
      jpegQuality: 92,
      scale: p.escala,
      muted: true,
      // Duas abas: com zoom e cor juntos cada uma pede memoria de verdade.
      concurrency: Math.min(2, quadros.length),
      chromiumOptions: { gl: 'angle' },
      timeoutInMilliseconds: 30_000,
      outputDir: null,
      onStart: () => undefined,
      onFrameUpdate: () => undefined,
      onFrameBuffer: (buffer, frame) => void vistos.set(frame, new Uint8Array(buffer)),
    })
  } catch (err) {
    await fecharPrevia()
    throw err
  } finally {
    if (navegador) {
      sozinho = setTimeout(() => void fecharPrevia(), OCIOSO_MS)
      sozinho.unref()
    }
  }
  return quadros.flatMap((q) => (vistos.has(q) ? [{ quadro: q, jpeg: vistos.get(q)! }] : []))
}
