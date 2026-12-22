import { existsSync } from 'node:fs'
import type { InferenceSession } from 'onnxruntime-node'
import sharp from 'sharp'
import type { Cabeca } from '@shared/plano-da-cena'

/**
 * O DETECTOR DE CABECA (2.30): onde esta cada personagem num quadro de anime --
 * de frente, de perfil, de costas, ou so o olho tomando a tela.
 *
 * O cascade (faces.ts) so ve rosto de frente: medido em 160 cenas da Biblioteca
 * dele, este achou 85 dos 87 rostos que o motor de cortes tinha marcado, mais 25
 * que nem ele viu. E o mesmo modelo que o motor usa (deepghs/anime_head_detection,
 * MIT), em ONNX de meia precisao: 22 MB, dentro do instalador, sem baixar nada.
 *
 * ~35 ms por quadro na placa, ~70 ms no processador.
 */

let modelo: string | null = null
export function configureCabecas(caminho: string): void {
  modelo = caminho
}

export const temDetector = (): boolean => modelo !== null && existsSync(modelo)

let sessao: Promise<InferenceSession> | null = null
let soltar: NodeJS.Timeout | null = null

function abrir(): Promise<InferenceSession> {
  sessao ??= (async () => {
    if (!modelo || !existsSync(modelo)) throw new Error('sem o detector de cabeca')
    const ort = await import('onnxruntime-node')
    // logSeverityLevel 3: o DirectML avisa a cada abertura que as contas de forma ficam no processador.
    const opcoes = { graphOptimizationLevel: 'all', logSeverityLevel: 3 } as const
    try {
      return await ort.InferenceSession.create(modelo, { ...opcoes, executionProviders: ['dml', 'cpu'] })
    } catch {
      return ort.InferenceSession.create(modelo, { ...opcoes, executionProviders: ['cpu'] })
    }
  })().catch((e: unknown) => {
    sessao = null
    throw e
  })
  return sessao
}

/** Um minuto sem pedido, sai da memoria da placa: ela e do render. */
function soltarDepois(): void {
  if (soltar) clearTimeout(soltar)
  soltar = setTimeout(() => {
    const s = sessao
    sessao = null
    void s?.then((x) => x.release()).catch(() => undefined)
  }, 60_000)
  soltar.unref()
}

/** Um de cada vez: a placa de video e uma so. */
let fila: Promise<unknown> = Promise.resolve()
function naVez<T>(fazer: () => Promise<T>): Promise<T> {
  const p = fila.then(fazer, fazer)
  fila = p.catch(() => undefined)
  return p
}

const LADO = 640
const CERTEZA = 0.4
const LOTE = 8

interface Entrada {
  dados: Buffer
  W: number
  H: number
  /** Quanto do quadro (em px) e imagem: o resto e enchimento. */
  w: number
  h: number
}

async function preparar(fonte: string | Buffer): Promise<Entrada | null> {
  try {
    const { data, info } = await sharp(fonte)
      .rotate()
      .resize(LADO, LADO, { fit: 'inside' })
      .flatten({ background: '#000' })
      .toColourspace('srgb')
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    if (info.channels !== 3) return null
    // A rede anda em passos de 32: o que falta entra em cinza, embaixo e a direita.
    const W = Math.ceil(info.width / 32) * 32
    const H = Math.ceil(info.height / 32) * 32
    const cheio = Buffer.alloc(W * H * 3, 114)
    for (let y = 0; y < info.height; y++) data.copy(cheio, y * W * 3, y * info.width * 3, (y + 1) * info.width * 3)
    return { dados: cheio, W, H, w: info.width, h: info.height }
  } catch {
    return null
  }
}

const sobrepoe = (a: Cabeca, b: Cabeca): number => {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const i = x * y
  return i / (a.w * a.h + b.w * b.h - i || 1)
}

function lerSaida(dados: Float32Array, de: number, n: number, e: Entrada): Cabeca[] {
  const brutas: Cabeca[] = []
  for (let i = 0; i < n; i++) {
    const k = de + i * 5
    const c = dados[k + 4]!
    if (c < CERTEZA) continue
    const x0 = Math.max(0, dados[k]! - dados[k + 2]! / 2) / e.w
    const y0 = Math.max(0, dados[k + 1]! - dados[k + 3]! / 2) / e.h
    const x1 = Math.min(e.w, dados[k]! + dados[k + 2]! / 2) / e.w
    const y1 = Math.min(e.h, dados[k + 1]! + dados[k + 3]! / 2) / e.h
    // Caixa do tamanho do quadro inteiro: simbolo ou mao em tela cheia, e nao cabeca.
    if (x1 - x0 > 0.96 && y1 - y0 > 0.96) continue
    if (x1 > x0 && y1 > y0) brutas.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, c })
  }
  brutas.sort((a, b) => b.c - a.c)
  const ficam: Cabeca[] = []
  for (const b of brutas) if (!ficam.some((f) => sobrepoe(f, b) > 0.5)) ficam.push(b)
  return ficam
}

/**
 * As cabecas de cada quadro (caminho ou imagem), na ordem pedida. null = nao deu
 * para olhar (arquivo que nao abre, ou sem o detector) -- diferente de [], que e
 * "olhou e nao tem ninguem".
 */
export async function acharCabecas(fontes: readonly (string | Buffer)[]): Promise<(Cabeca[] | null)[]> {
  if (!temDetector()) return fontes.map(() => null)
  const saida: (Cabeca[] | null)[] = fontes.map(() => null)
  for (let k = 0; k < fontes.length; k += LOTE) {
    const entradas = await Promise.all(fontes.slice(k, k + LOTE).map(preparar))
    // Um lote so aceita quadros do mesmo tamanho.
    const grupos = new Map<string, number[]>()
    entradas.forEach((e, i) => e && grupos.set(`${e.W}x${e.H}`, [...(grupos.get(`${e.W}x${e.H}`) ?? []), i]))
    for (const quais of grupos.values()) {
      const { W, H } = entradas[quais[0]!]!
      try {
        const r = await naVez(async () => {
          const s = await abrir()
          const ort = await import('onnxruntime-node')
          const junto = Buffer.concat(quais.map((i) => entradas[i]!.dados))
          return s.run({ [s.inputNames[0]!]: new ort.Tensor('uint8', junto, [quais.length, H, W, 3]) })
        })
        const t = Object.values(r)[0]!
        const n = t.dims[1]!
        quais.forEach((i, j) => (saida[k + i] = lerSaida(t.data as Float32Array, j * n * 5, n, entradas[i]!)))
      } catch (e) {
        console.error('[cabecas]', e)
      }
    }
  }
  soltarDepois()
  return saida
}
