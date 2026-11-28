import { spawn } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ffmpegPath } from '../../../electron/services/ffmpeg-path'

/**
 * [claude] O MOVIMENTO DE UM PLANO (28/11, Black Clover S02E09: as 3 cenas que
 * o Levi achou -- "cena boa pra krl q tu n usou" -- estavam no topo do ranking de
 * movimento e eu nao usei).
 *
 * A medida e a do `scripts/ranking-animacao.py` da skill dangai-edicao: o quadro
 * inteiro em cinza 160x90, um quadro sim outro nao, a diferenca media entre
 * quadros vizinhos, e a MEDIANA disso no plano. > 25 = muito animado; < 10 =
 * parado. Aqui pelo ffmpeg (o mesmo do app), sem cv2.
 *
 * Cache por arquivo (caminho + tamanho + data) e trecho, num JSON no userData do
 * modulo -- NUNCA dentro da pasta da Biblioteca, que e so leitura.
 */

const L = 160
const A = 90

function rodar(args: string[], teto = 90_000): Promise<Buffer> {
  return new Promise((resolve) => {
    const p = spawn(ffmpegPath, args, { windowsHide: true })
    const partes: Buffer[] = []
    const t = setTimeout(() => p.kill(), teto)
    p.stdout.on('data', (b: Buffer) => partes.push(b))
    p.stderr.on('data', () => undefined)
    p.on('error', () => {
      clearTimeout(t)
      resolve(Buffer.alloc(0))
    })
    p.on('close', () => {
      clearTimeout(t)
      resolve(Buffer.concat(partes))
    })
  })
}

/** A mediana das diferencas entre quadros (cinza 0-255). null = nao deu para ler. */
export function movimentoDosQuadros(bruto: Buffer, largura = L, altura = A): number | null {
  const n = Math.floor(bruto.length / (largura * altura))
  if (n < 2) return null
  const px = largura * altura
  const difs: number[] = []
  for (let q = 1; q < n; q++) {
    let soma = 0
    const a = (q - 1) * px
    const b = q * px
    for (let i = 0; i < px; i++) soma += Math.abs(bruto[b + i]! - bruto[a + i]!)
    difs.push(soma / px)
  }
  difs.sort((x, y) => x - y)
  const m = difs.length >> 1
  const mediana = difs.length % 2 ? difs[m]! : (difs[m - 1]! + difs[m]!) / 2
  return Math.round(mediana * 10) / 10
}

/** RGB24 -> cinza com os pesos do cv2 (BGR2GRAY). */
export function cinza(rgb: Buffer): Buffer {
  const g = Buffer.alloc(Math.floor(rgb.length / 3))
  for (let i = 0; i < g.length; i++) g[i] = Math.round(0.299 * rgb[3 * i]! + 0.587 * rgb[3 * i + 1]! + 0.114 * rgb[3 * i + 2]!)
  return g
}

/** Mede um clipe (ou o trecho [de, de + dur] dele). */
export async function medirMovimento(caminho: string, de?: number, dur?: number): Promise<number | null> {
  const args = ['-v', 'error']
  if (de !== undefined && de > 0) args.push('-ss', de.toFixed(3))
  if (dur !== undefined) args.push('-t', Math.max(0.2, dur).toFixed(3))
  // RGB e o cinza na mao (os pesos do cv2): o `gray` do ffmpeg sai em faixa de TV (16-235) e
  // achata a diferenca ~14%. fast_bilinear = o resize do cv2 (medido em 10 planos do Black
  // Clover E09 contra o ranking-animacao.py: +-0,5 na maioria, 2 no pior).
  args.push('-i', caminho, '-an', '-vf', `select=not(mod(n\\,2)),scale=${L}:${A}:flags=fast_bilinear,format=rgb24`, '-vsync', '0', '-f', 'rawvideo', '-')
  return movimentoDosQuadros(cinza(await rodar(args)))
}

interface Entrada<T> {
  v: T | null
}

/**
 * Um cache de MEDIDA por arquivo, num JSON no userData do modulo (o movimento,
 * o volume): chave = caminho|tamanho|data|trecho. Arquivo mudou (outro corte com
 * o mesmo nome) = outra chave. Nunca grava ao lado do arquivo medido.
 */
export class CacheDeMedidas<T> {
  private dados: Record<string, Entrada<T>> | null = null
  private sujo = false
  private timer: NodeJS.Timeout | null = null

  constructor(
    private readonly arquivo: string,
    private readonly medirUm: (caminho: string, de?: number, dur?: number) => Promise<T | null>,
  ) {}

  private carregar(): Record<string, Entrada<T>> {
    if (this.dados) return this.dados
    try {
      this.dados = existsSync(this.arquivo) ? (JSON.parse(readFileSync(this.arquivo, 'utf8')) as Record<string, Entrada<T>>) : {}
    } catch {
      this.dados = {}
    }
    return this.dados
  }

  private chave(caminho: string, de?: number, dur?: number): string | null {
    try {
      const s = statSync(caminho)
      const trecho = de === undefined && dur === undefined ? '' : `|${(de ?? 0).toFixed(2)}+${(dur ?? 0).toFixed(2)}`
      return `${caminho.replace(/\\/g, '/').toLowerCase()}|${s.size}|${Math.round(s.mtimeMs)}${trecho}`
    } catch {
      return null
    }
  }

  gravar(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (!this.sujo || !this.dados) return
    try {
      writeFileSync(this.arquivo, JSON.stringify(this.dados))
      this.sujo = false
    } catch {
      /* cache: perder nao quebra nada */
    }
  }

  /** A medida de cada pedido, medindo so o que falta (`paralelo` de cada vez). */
  async medir(pedidos: readonly { caminho: string; de?: number; dur?: number }[], paralelo = 4): Promise<(T | null)[]> {
    const dados = this.carregar()
    const saida: (T | null)[] = new Array(pedidos.length).fill(null)
    const faltam: number[] = []
    pedidos.forEach((p, i) => {
      const k = this.chave(p.caminho, p.de, p.dur)
      if (k && dados[k]) saida[i] = dados[k]!.v
      else if (k) faltam.push(i)
    })
    let proxima = 0
    await Promise.all(
      Array.from({ length: paralelo }, async () => {
        while (proxima < faltam.length) {
          const i = faltam[proxima++]!
          const p = pedidos[i]!
          const v = await this.medirUm(p.caminho, p.de, p.dur)
          saida[i] = v
          const k = this.chave(p.caminho, p.de, p.dur)
          if (k) {
            dados[k] = { v }
            this.sujo = true
          }
        }
      }),
    )
    if (this.sujo && !this.timer) this.timer = setTimeout(() => this.gravar(), 2000)
    return saida
  }
}

/** O movimento dos planos: `<pasta>/movimento.json`. */
export class CacheDeMovimento extends CacheDeMedidas<number> {
  static na(pasta: string): CacheDeMovimento {
    return new CacheDeMovimento(join(pasta, 'movimento.json'), medirMovimento)
  }
}
